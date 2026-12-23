// main.ts — boot, the fixed-tick loop, and the controller the dev panel drives.
//
// The loop: sample input once per frame → run whole 120 Hz ticks → draw the
// View, interpolated between the last two ticks. Every live tick goes through
// the recorder first, so the last minute can be stepped, scrubbed and replayed.

import { note } from "./core/best.ts";
import { note as noteEnd } from "./core/ends.ts";
import { groundAt } from "./sim/mission/terrain.ts";
import { bit } from "./sim/mission/track.ts";
import "@fontsource/saira/latin-300.css";
import "@fontsource/saira/latin-500.css";
import { boot, keepState, put, onClaude } from "./core/host.ts";
import { initInput, sampleInput, held, active, setMission, keyNames, NEUTRAL, BTN, type Packed } from "./core/input.ts";
import { binds, type KeyAction } from "./core/binds.ts";
import * as pads from "./core/pad.ts";
import { createMenu } from "./core/menu.ts";
import { createTitle } from "./core/title.ts";
import { createHud } from "./systems/hud/index.ts";
import { createAudio } from "./systems/audio/index.ts";
import { Recorder, type RecorderJSON } from "./core/recorder.ts";
import * as variants from "./core/variants.ts";
import * as params from "./core/params.ts";
import { createDev, type Ctl } from "./core/dev.ts";
import { takeShot } from "./core/shot.ts";
import { DT } from "./sim/tuning.ts";
import { type World, type SceneId, SCENES, WORLD_V, newWorld } from "./sim/world.ts";
import { step, worldAt } from "./sim/step.ts";
import { TRAIN } from "./sim/mission/ground.ts";
import { jumpTo, newTraining, PLACES, progress } from "./sim/mission/index.ts";
import { choose } from "./sim/mission/handling.ts";
import { createPilot } from "./sim/mission/pilot.ts";
import { createRenderer } from "./render/renderer.ts";
import { viewOf, type View } from "./render/view.ts";

const SPEEDS = [0.05, 0.1, 0.25, 0.5, 1, 2];
const EDGE_BITS = BTN.dash | BTN.start | BTN.back | BTN.game | BTN.quit | BTN.toggle | BTN.training | BTN.fire | BTN.shield | BTN.missile | BTN.power;

interface Saved {
  world?: World;
  rec?: RecorderJSON<World>;
  clock?: { paused: boolean; scale: number };
  variants?: Record<string, string>;
  params?: Record<string, number>;
  panel?: boolean;
}

function parseGo(s: string): { scene: SceneId; frame: number } | null {
  const m = /^#?([a-z]+)(?:-(\d+))?$/.exec(s);
  if (!m || !SCENES.includes(m[1] as SceneId)) return null;
  return { scene: m[1] as SceneId, frame: +(m[2] ?? 0) };
}

const start = (data: Saved) => {
  const qs = new URLSearchParams(location.search);
  // ?dev: the workbench panel is open and the page remembers where you were. ?demo: it plays itself.
  const ui = qs.get("ui") !== "0", devMode = qs.has("dev"), demo = qs.has("demo");
  if (!devMode && !onClaude) data = { variants: data.variants, params: data.params };
  initInput();
  variants.restore(data.variants);
  params.restore(data.params);
  choose(devMode, data.variants?.handling, data.variants?.climb);
  for (const kv of (qs.get("p") ?? "").split(",").filter(Boolean)) {
    const [k, v] = kv.split(":");
    params.set(k, +v);
  }
  for (const sys of ["sky", "warp", "border", "ship", "planet", "display"]) {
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
  function goto(scene: SceneId, frame: number, game = false) {
    const w = worldAt(scene, frame, game);
    rec.cut(w);
    world = w;
    clock.paused = true;
    changed();
  }
  /** Stand at distance d of the level and let the pilot fly for some ticks (for looking at it). */
  function jump(d: number, ticks = 0, phase = 1) {
    const w = worldAt("level", 0), pilot = createPilot(4);
    jumpTo(w, d, phase);
    for (let i = 0; i < ticks; i++) step(w, pilot(w));
    rec.cut(w); world = w; clock.paused = true; changed();
  }
  /** The workbench's warp points: there at once, all three ships, and you fly. */
  function warpTo(i: number) {
    const w = worldAt("level", 0, true); jumpTo(w, PLACES[i].d);
    rec.cut(w); world = w; clock.scale = 1; clock.paused = false; changed();
  }
  const ref = () =>
    `${world.scene} ${String(world.sceneTick).padStart(3, "0")} (${view.phase}) · tick ${world.tick} · ` +
    Object.entries(variants.summary()).map(([a, b]) => `${a}=${b}`).join(" ");

  // where the owner is: a db doc Claude can read, and the page's hash
  let changeTimer = 0;
  function changed() {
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
    goto, places: PLACES, warp: warpTo,
    shot: (note) => {
      takeShot(renderer.canvas, {
        scene: world.scene, frame: world.sceneTick, phase: view.phase, tick: world.tick, variants: variants.summary(), note,
      }, (s) => dev?.say(s));
      changed();
    },
    ref,
    passes: renderer.passes,
  };

  const dev = ui ? createDev(ctl, data.panel ?? devMode) : null;
  document.body.classList.toggle("noui", !ui);

  // a link to a frame: ?scene=warpout&frame=17 locally, #warpout-17 on claude.ai
  const qScene = qs.get("scene");
  const go = qScene ? parseGo(`${qScene}-${qs.get("frame") ?? 0}`) : fresh ? parseGo(location.hash) : null;
  if (go) goto(go.scene, go.frame);

  keepState(() => ({
    world, rec: rec.toJSON(), clock,
    variants: variants.summary(), params: params.summary(), panel: dev?.open,
  }));

  // ── the game round the engine: pause, HUD, sound, the pilot of ?demo ──
  const hud = createHud(document.body), audio = createAudio({ mute: !qs.has("sound") });
  const pilot = demo ? createPilot(+(qs.get("seed") ?? 1)) : null;
  let send = 0; // buttons the menu presses
  const menu = createMenu({
    resume: () => pause(false),
    quit: () => { pause(false); send |= BTN.quit; },
    train: () => { pause(false); warpTo(PLACES.findIndex((q) => q.d === TRAIN.d)); },
    restart: () => { pause(false); const w = worldAt("level", 0); if (world.m?.train) newTraining(w); rec.cut(w); world = w; },
  });
  function pause(on: boolean) { if (!on) pads.muteHeld(); menu.show(on); document.body.classList.toggle("menu", on); }
  // hints name the button of what is in your hands
  const HINTS: Record<string, KeyAction> = { Space: "fire", ShiftLeft: "boost", KeyJ: "shield", KeyK: "missile", KeyL: "power", Bank: "bank", Brake: "brake", Lock: "lock", Lift: "lift" };
  let nameOf = (c: string) => c;
  const names = (f: (c: string) => string) => {
    hud.key(nameOf = (c) => {
      if (c === "Stick") return pads.triLabel();
      if (c === "Click") return pads.label("choose");
      const a = HINTS[c]; if (!a) return f(c);
      return pads.pad.using && a !== "power" ? pads.label(a) : f(binds.keys[a][0] ?? binds.keys[a][1] ?? c);
    });
    menu.names(f);
  };
  names((c) => ({ Bank: "E", Brake: "Q" })[c] ?? c.replace("Key", "")); keyNames().then(names);
  let asked = false;
  const title = createTitle({ start: () => { send |= BTN.start; } });
  const size = () => { const a = document.getElementById("app")!; hud.resize(W || a.clientWidth, H || a.clientHeight); };
  size(); addEventListener("resize", size);
  addEventListener("keydown", (e) => {
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    if ((e.code === "Escape" || binds.keys.pause.includes(e.code)) && world.scene === "level" && world.m!.mode !== 4 && !e.repeat) { pause(!menu.open); e.preventDefault(); }
    if (binds.keys.feel.includes(e.code) && inLevel() && !menu.open && !demo && !e.repeat) feel();
    if (e.code === "KeyT" && world.scene === "title" && dev?.open) freeFlight = true;
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && world.scene === "level" && !demo) pause(true); });
  let freeFlight = false, tellTill = 0;
  /** The next way to handle, at once, without stopping: so that two can be compared in the same bend. */
  function feel() {
    const s = variants.all().find((q) => q.id === "handling")!, v = s.variants[(s.variants.findIndex((q) => q.id === s.active) + 1) % s.variants.length], el = document.getElementById("told")!;
    variants.set("handling", v.id); el.innerHTML = `<b>${v.label}</b><br>${v.note ?? ""}`; el.classList.add("on"); const till = (tellTill = performance.now() + 3200); setTimeout(() => { if (tellTill === till) el.classList.remove("on"); }, 3200);
  }
  const inLevel = () => world.scene === "level" && world.m!.mode !== 4;
  /** The controller, once per frame: pause, the pause menu, and what the title asks for. */
  function hands(now: number) {
    pads.poll();
    const p = pads.pad;
    document.body.classList.toggle("pad", p.using);
    title.hands(now, world.scene === "title" && !menu.open);
    if (p.lost && inLevel() && !demo) pause(true); // it fell asleep or its cable came out
    if (menu.open) menu.pad(now);
    else if (pads.hit("pause") && inLevel()) pause(true);
    else if (pads.hit("feel") && inLevel() && !demo) feel();
  }

  // ── loop ──
  let last = performance.now(), acc = 0, carry = 0, lastDraw = last;
  function frame(now: number) {
    requestAnimationFrame(frame); // (first of all: if something below throws, that frame is lost, not the game)
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    setMission(world.scene === "level");
    hands(now);
    const input = sampleInput();
    input[4] |= carry | send;
    carry = send = 0;
    if (world.scene === "title" && input[4] & BTN.start) { if (!freeFlight) input[4] |= title.btn; freeFlight = false; }
    // the training ground is worked out while the title shows: pressed before that, it waits here for the rest
    if (world.scene !== "title" || !(title.btn & BTN.training)) asked = false; else if (input[4] & BTN.training) asked = true;
    if (asked) { if (renderer.trainable) { input[4] |= BTN.start | title.btn; asked = false; } else input[4] &= ~(BTN.start | title.btn); } title.wait(asked);
    if (menu.open) acc = 0;
    let alpha = 1;
    if (!clock.paused && !menu.open) {
      acc += dt * clock.scale;
      let first = true, n = 0;
      while (acc >= DT && n < 30) {
        acc -= DT;
        n++;
        if (!rec.live) {
          if (active(input)) rec.truncate(); // take over from the replay
          else { world = rec.forward(world) ?? world; continue; }
        }
        liveTick(pilot ? pilot(world) : first ? input : held(input));
        first = false;
      }
      if (n >= 30) acc = 0;
      if (first) carry = input[4] & EDGE_BITS; // no tick this frame: keep the presses
      alpha = acc / DT;
    }
    dev?.update(now);
    view = viewOf(world, alpha, variants.active("warp"));
    { const q = pads.pad.using; renderer.labels({ bank: nameOf("Bank"), brake: nameOf("Brake"), stick: q ? "L" : "", round: q }); } // (the screens over the track show them)
    renderer.draw(view, world.tick);
    hud.stick = pads.pad.using; hud.choice = menu.open ? null : pads.showing(); hud.off = menu.open;
    hud.draw(view, world, renderer.camera, dt);
    if (world.m?.co && rec.live && !pilot) note(world.m);
    if (world.m && rec.live && !pilot) noteEnd(world.m);
    audio.update(world, view, dt, menu.open || clock.paused);
    renderer.pace(now - lastDraw); lastDraw = now;
    document.body.classList.toggle("flying", world.scene !== "title" && !clock.paused);
    title.draw(now, view.title, world.scene === "title" ? renderer.silhouette() : null);
    draws++;
  }
  requestAnimationFrame(frame);

  // what the benchmark reads
  Object.assign(window, {
    __bench: {
      state: () => {
        const m = world.m, lv = world.scene === "level" && !!m;
        return { mode: world.scene === "title" ? "title" : lv ? (m!.mode === 4 ? "won" : m!.mode === 1 ? "dead" : "play") : world.scene, missionTime: m ? m.t / 120 : 0, score: m?.kills ?? 0, health: m ? m.hull : 1, progress: m ? progress(m) : 0, won: !!m && m.mode === 4, lost: false };
      },
    },
  });
  // handle for the headless frame tool and for poking from the console
  Object.assign(window, {
    __engine: {
      ground: groundAt, bit, // (the track: sim/mission/track.ts)
      get draws() { return draws; },
      get view() { return view; },
      get world() { return world; },
      param: params.set,
      get passes() { return renderer.passes.costs(); },
      get ready() { return renderer.ready; },
      get trainable() { return renderer.trainable; },
      /** Go on by n ticks with these buttons held, standing still in between (for pictures). */
      hold: (n: number, buttons: number, x = 0, y = 0, boost = 0, brake = 0) => { clock.paused = true; for (let i = 0; i < n; i++) step(world, [x, y, boost, brake, i ? buttons & ~3 : buttons]); },
      get info() { return renderer.info; },
      /** The simulated explosions, once they can be drawn: how many just now. */
      get blasts() { return renderer.blasts; },
      goto, jump, places: PLACES, set: variants.set, ref, audio, choice: () => hud.choice, run: () => { clock.paused = false; },
      onClaude,
      neutral: NEUTRAL,
    },
  });
};

boot(start);
