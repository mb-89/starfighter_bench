// main.ts — boot, the fixed-tick loop, and the controller the dev panel drives.
//
// The loop: sample input once per frame → run whole 120 Hz ticks → draw the
// View, interpolated between the last two ticks. Every live tick goes through
// the recorder first, so the last minute can be stepped, scrubbed and replayed.

import { boot, keepState, put, onClaude } from "./core/host.ts";
import { initInput, sampleInput, held, active, NEUTRAL, type Packed } from "./core/input.ts";
import { Recorder, type RecorderJSON } from "./core/recorder.ts";
import * as variants from "./core/variants.ts";
import * as params from "./core/params.ts";
import { createDev, type Ctl } from "./core/dev.ts";
import { takeShot } from "./core/shot.ts";
import { DT } from "./sim/tuning.ts";
import { type World, type SceneId, SCENES, WORLD_V, newWorld } from "./sim/world.ts";
import { step, worldAt } from "./sim/step.ts";
import { createRenderer } from "./render/renderer.ts";
import { viewOf, type View } from "./render/view.ts";
import { createGarage, GARAGE_VIEWS, type Garage, type GarageView } from "./forge/garage.ts";

const SPEEDS = [0.05, 0.1, 0.25, 0.5, 1, 2];
const EDGE_BITS = 0xff;

interface Saved {
  world?: World;
  rec?: RecorderJSON<World>;
  clock?: { paused: boolean; scale: number };
  variants?: Record<string, string>;
  params?: Record<string, number>;
  panel?: boolean;
  garage?: { open: boolean; view?: GarageView };
}

function parseGo(s: string): { scene: SceneId; frame: number } | null {
  const m = /^#?([a-z]+)(?:-(\d+))?$/.exec(s);
  if (!m || !SCENES.includes(m[1] as SceneId)) return null;
  return { scene: m[1] as SceneId, frame: +(m[2] ?? 0) };
}

const start = (data: Saved) => {
  const qs = new URLSearchParams(location.search);
  const ui = qs.get("ui") !== "0";
  initInput();
  variants.restore(data.variants);
  params.restore(data.params);
  for (const kv of (qs.get("p") ?? "").split(",").filter(Boolean)) {
    const [k, v] = kv.split(":");
    params.set(k, +v);
  }
  for (const sys of ["sky", "warp", "border", "ship"]) {
    const v = qs.get(sys);
    if (v) variants.set(sys, v);
  }

  const fresh = !data.world || data.world.v !== WORLD_V;
  let world: World = fresh ? newWorld("title") : data.world!;
  const rec = new Recorder<World>(step, world, fresh ? null : data.rec);
  const clock = { paused: !!data.clock?.paused, scale: data.clock?.scale ?? 1 };

  const renderer = createRenderer(document.getElementById("app")!);
  const W = +(qs.get("w") ?? 0), H = +(qs.get("h") ?? 0);
  if (W && H) renderer.resize(W, H);

  let view: View = viewOf(world, 1, variants.active("warp"));
  let draws = 0;

  // ── controller ──
  function liveTick(p: Packed) {
    rec.record(world, p);
    step(world, p);
  }
  function stepBy(n: number) {
    clock.paused = true;
    if (n < 0) world = rec.seek(rec.cursor + n);
    else for (let i = 0; i < n; i++) {
      const w = rec.forward(world);
      if (w) world = w;
      else liveTick(held(sampleInput()));
    }
    changed();
  }
  function goto(scene: SceneId, frame: number) {
    const w = worldAt(scene, frame);
    rec.cut(w);
    world = w;
    clock.paused = true;
    changed();
  }
  const ref = () =>
    `${world.scene} ${String(world.sceneTick).padStart(3, "0")} (${view.phase}) · tick ${world.tick} · ` +
    Object.entries(variants.summary()).map(([a, b]) => `${a}=${b}`).join(" ");

  // where the owner is: a db doc Claude can read, and the page's hash
  let changeTimer = 0;
  function changed() {
    if (garage?.isOpen) return; // the garage writes its own state
    clearTimeout(changeTimer);
    changeTimer = window.setTimeout(() => {
      const doc = {
        scene: world.scene, frame: world.sceneTick, phase: view.phase, tick: world.tick,
        paused: clock.paused, scale: clock.scale, variants: variants.summary(), params: params.summary(), ref: ref(), at: Date.now(),
      };
      put("state/current", doc).catch(() => {});
      try {
        const h = clock.paused ? `#${world.scene}-${world.sceneTick}` : "";
        if (location.hash !== h) history.replaceState(null, "", h || location.pathname + location.search);
      } catch { /* sandboxed */ }
    }, 400);
  }
  variants.onChange(changed);
  params.onChange(changed);

  const ctl: Ctl = {
    scenes: SCENES,
    scene: () => world.scene, frame: () => world.sceneTick, phase: () => view.phase, tick: () => world.tick,
    paused: () => clock.paused, scale: () => clock.scale, live: () => rec.live,
    tape: () => ({ oldest: rec.oldest, head: rec.head, cursor: rec.cursor, seconds: rec.seconds }),
    togglePause: () => { clock.paused = !clock.paused; changed(); },
    step: stepBy,
    seek: (t) => { clock.paused = true; world = rec.seek(t); changed(); },
    speed: (d) => {
      let i = SPEEDS.indexOf(clock.scale);
      if (i < 0) i = 4;
      clock.scale = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i + d))];
      changed();
    },
    realtime: () => { clock.scale = 1; clock.paused = false; changed(); },
    goto,
    shot: (note) => {
      if (garage?.isOpen) {
        const st = garage.state();
        takeShot(garage.canvas, { scene: "garage", frame: 0, phase: `view ${st.view}`, tick: 0, variants: { design: "draft A" }, note }, (s) => dev?.say(s));
        return;
      }
      takeShot(renderer.canvas, {
        scene: world.scene, frame: world.sceneTick, phase: view.phase, tick: world.tick, variants: variants.summary(), note,
      }, (s) => dev?.say(s));
      changed();
    },
    ref,
    garage: (o) => setGarage(o),
    inGarage: () => !!garage?.isOpen,
  };

  // ── the garage: the ship as a parametric model (no flight, no warp) ──
  let garage: Garage | null = null;
  let garageView: GarageView = "34";
  let pausedBefore = false;
  function setGarage(o: boolean, v?: GarageView) {
    if (o) {
      garage ??= createGarage(document.body, () => setGarage(false), (s) => dev?.say(s));
      if (!garage.isOpen) pausedBefore = clock.paused;
      clock.paused = true;
      garage.open();
      if (v) garage.view(v);
      try { history.replaceState(null, "", "#garage"); } catch { /* sandboxed */ }
    } else if (garage?.isOpen) {
      garage.close();
      clock.paused = pausedBefore;
      try { history.replaceState(null, "", location.pathname + location.search); } catch { /* sandboxed */ }
      changed();
    }
    dev?.redraw();
  }

  let open = true;
  try { open = (localStorage.getItem("sf-engine.panel") ?? "1") === "1"; } catch { /* ignore */ }
  const dev = ui ? createDev(ctl, data.panel ?? open) : null;
  document.body.classList.toggle("noui", !ui);

  // a link to a frame: ?scene=warpout&frame=17 locally, #warpout-17 on claude.ai
  const qScene = qs.get("scene");
  const go = qScene ? parseGo(`${qScene}-${qs.get("frame") ?? 0}`) : fresh ? parseGo(location.hash) : null;
  if (go) goto(go.scene, go.frame);
  const qTool = qs.get("tool"), qView = qs.get("view") as GarageView | null;
  const vOk = qView && GARAGE_VIEWS.includes(qView) ? qView : undefined;
  if (qTool === "garage" || location.hash === "#garage" || data.garage?.open) setGarage(true, vOk ?? data.garage?.view);

  keepState(() => ({
    world, rec: rec.toJSON(), clock: garage?.isOpen ? { ...clock, paused: pausedBefore } : clock,
    variants: variants.summary(), params: params.summary(), panel: dev?.open,
    garage: { open: !!garage?.isOpen, view: (garage?.state().view as GarageView | undefined) ?? garageView },
  }));

  // ── loop ──
  const titleEl = document.getElementById("title")!;
  let last = performance.now(), acc = 0, carry = 0;
  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const input = sampleInput();
    if (garage?.isOpen) { requestAnimationFrame(frame); return; } // presses in the garage are dropped
    input[4] |= carry;
    carry = 0;
    let alpha = 1;
    if (!clock.paused) {
      acc += dt * clock.scale;
      let first = true, n = 0;
      while (acc >= DT && n < 30) {
        acc -= DT;
        n++;
        if (!rec.live) {
          if (active(input)) rec.truncate(); // take over from the replay
          else { world = rec.forward(world) ?? world; continue; }
        }
        liveTick(first ? input : held(input));
        first = false;
      }
      if (n >= 30) acc = 0;
      if (first) carry = input[4] & EDGE_BITS; // no tick this frame: keep the presses
      alpha = acc / DT;
    }
    dev?.update(now);
    view = viewOf(world, alpha, variants.active("warp"));
    renderer.draw(view, world.tick);
    titleEl.style.opacity = String(view.title);
    draws++;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // handle for the headless frame tool and for poking from the console
  Object.assign(window, {
    __engine: {
      get draws() { return draws; },
      get view() { return view; },
      get world() { return world; },
      goto, set: variants.set, ref,
      garage: (v?: GarageView) => setGarage(true, v),
      get garageDraws() { return garage?.draws ?? 0; },
      onClaude,
      neutral: NEUTRAL,
    },
  });
};

// #cadtest: the CAD test page instead of the game (loads the CAD only there)
if (location.hash === "#cadtest" || new URLSearchParams(location.search).get("tool") === "cadtest") {
  import("./cad/page.ts").then((m) => m.runCadTest());
} else boot(start);
