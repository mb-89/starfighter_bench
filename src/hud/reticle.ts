// reticle.ts — the gunsight: two rings on the nose line, and the three weapons
// read off the far one.
//
// Every shot follows the nose, so the sight is simply two points on that line
// (T.reticleNearDist and T.reticleFarDist ahead) projected to the screen: put
// the far ring on a target, bring the near one into line, and the shot is true.
// Around the far ring sits a split collar — left half the gatling's heat, right
// half the artillery's reload — with the rocket rack hanging underneath. So the
// eye never has to leave the target to know what the trigger will do.
import "./reticle.css";
import type { GameEvent, World } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";
import type { Engine, ScreenPoint } from "../render/scene.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, svg, attrWriter, opacityWriter, placeWriter, shownWriter, textWriter } from "./dom.ts";
import { NEVER, blink, easeOut, jolt, lerp, phase, within } from "./motion.ts";

const COLLAR = 24; // radius of the split collar, in sight units (10 = one layout unit)
const MAX_PIPS = 6;
/** Why the trigger did nothing, in two words. */
const REFUSED = { reload: "RELOADING", nolock: "NO LOCK", empty: "RACK EMPTY" } as const;

/** A point on a circle by clock angle (0° = up, clockwise), as "x y". */
function onClock(r: number, deg: number): string {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
}

function arc(r: number, from: number, to: number): string {
  return `M ${onClock(r, from)} A ${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${onClock(r, to)}`;
}

/** A stroke that draws 0..1 of its path (the path is normalised to length 100). */
function sweepWriter(path: SVGPathElement): (v: number) => void {
  path.setAttribute("pathLength", "100");
  path.setAttribute("stroke-dasharray", "100 100");
  let cur = -1;
  return (v) => {
    const q = Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * 300);
    if (q === cur) return;
    cur = q;
    path.setAttribute("stroke-dashoffset", String(100 - q / 3));
  };
}

function transformWriter(node: SVGElement): (x: number, scale: number) => void {
  let cx = NaN, cs = NaN;
  return (x, scale) => {
    const qx = Math.round(x * 20), qs = Math.round(scale * 400);
    if (qx === cx && qs === cs) return;
    cx = qx; cs = qs;
    node.setAttribute("transform", `translate(${qx / 20} 0) scale(${qs / 400})`);
  };
}

export function createReticle(slots: Slots, env: HudEnv): Instrument {
  const root = slots.world.appendChild(h("div", "fi-reticle"));
  const setShown = shownWriter(root);

  // ── near ring: four arcs on the diagonals, open at the top so the far ring can sit in it ──
  const near = root.appendChild(h("div", "fi-sight fi-sight--near"));
  const nearSvg = near.appendChild(svg("svg", { viewBox: "-40 -40 80 80" }));
  const nearPath = [45, 135, 225, 315].map((c) => arc(27, c - 24, c + 24)).join(" ");
  nearSvg.append(svg("path", { class: "under", d: nearPath }), svg("path", { class: "line", d: nearPath }));
  const placeNear = placeWriter(near);
  const showNear = shownWriter(near);

  // ── far ring + collar ──
  const far = root.appendChild(h("div", "fi-sight fi-sight--far"));
  const farSvg = far.appendChild(svg("svg", { viewBox: "-60 -60 120 120" }));
  const placeFar = placeWriter(far);
  const showFar = shownWriter(far);
  const setSight = attrWriter(far, "data-tone");

  const ring = farSvg.appendChild(svg("g"));
  ring.append(svg("circle", { class: "under", r: 15 }), svg("circle", { class: "line", r: 15 }), svg("circle", { class: "dot", r: 1.5 }));
  const kickRing = transformWriter(ring);

  // hit confirmation: four ticks that flick out from the ring
  const hit = farSvg.appendChild(svg("g", { class: "hit" }));
  hit.appendChild(svg("path", { d: [45, 135, 225, 315].map((c) => `M ${onClock(17.5, c)} L ${onClock(22.5, c)}`).join(" ") }));
  const fadeHit = opacityWriter(hit);
  const growHit = transformWriter(hit);
  const setHit = attrWriter(hit, "data-tone");

  // gatling heat: the left half, filling from the bottom up
  const heat = farSvg.appendChild(svg("g", { class: "heat" }));
  const heatPath = arc(COLLAR, 195, 345);
  const heatMark = svg("path", { class: "mark" });
  const heatValue = svg("path", { class: "value", d: heatPath });
  heat.append(svg("path", { class: "under", d: heatPath }), svg("path", { class: "track", d: heatPath }), heatMark, heatValue);
  const sweepHeat = sweepWriter(heatValue);
  const setHeatTone = attrWriter(heat, "data-tone");
  const fadeHeat = opacityWriter(heat);
  const shakeHeat = transformWriter(heat);
  let markAt = -1;

  // artillery reload: the right half, sweeping closed; a tick at the top when it is ready
  const reload = farSvg.appendChild(svg("g", { class: "reload" }));
  const reloadPath = arc(COLLAR, 165, 15);
  const reloadValue = svg("path", { class: "value", d: reloadPath });
  const readyTick = svg("path", { class: "ready", d: `M ${onClock(20.5, 15)} L ${onClock(29, 15)}` });
  const readyFlash = svg("circle", { class: "flash", r: COLLAR });
  reload.append(svg("path", { class: "under", d: reloadPath }), svg("path", { class: "track", d: reloadPath }), reloadValue, readyTick, readyFlash);
  const sweepReload = sweepWriter(reloadValue);
  const setReloadTone = attrWriter(reload, "data-tone");
  const shakeReload = transformWriter(reload);
  const fadeFlash = opacityWriter(readyFlash);
  const growFlash = transformWriter(readyFlash);

  // rocket rack: one diamond per round, the next one charging
  const rack = farSvg.appendChild(svg("g", { class: "rack" }));
  const shakeRack = transformWriter(rack);
  const setRackTone = attrWriter(rack, "data-tone");
  const pips: { setState: (v: string) => void; charge: (x: number, scale: number) => void }[] = [];
  let pipCount = 0;
  const buildRack = (count: number) => {
    pipCount = count;
    pips.length = 0;
    rack.replaceChildren();
    for (let i = 0; i < count; i++) {
      const g = rack.appendChild(svg("g", { transform: `translate(${(i - (count - 1) / 2) * 10} 34)` }));
      const diamond = "M 0 -3.8 L 3.8 0 L 0 3.8 L -3.8 0 Z";
      const fill = svg("path", { class: "charge", d: diamond });
      g.append(svg("path", { class: "under", d: diamond }), svg("path", { class: "cell", d: diamond }), fill);
      pips.push({ setState: attrWriter(g, "data-state"), charge: transformWriter(fill) });
    }
  };

  // one line of text under the sight: why a press was refused, or OVERHEAT
  const note = far.appendChild(h("div", "fi-sight-note"));
  const setNote = textWriter(note);
  const setNoteTone = attrWriter(note, "data-tone");
  const fadeNote = opacityWriter(note);

  const pt: ScreenPoint = { x: 0, y: 0, visible: false };
  let shotAt = NEVER, shellAt = NEVER, readyAt = NEVER, overheatAt = NEVER, cooledAt = NEVER;
  let hitAt = NEVER, killAt = NEVER;
  let deniedAt = NEVER, deniedWhy: keyof typeof REFUSED = "reload";

  return {
    name: "reticle",

    event(ev: GameEvent, w: World) {
      switch (ev.kind) {
        case "gatlingFire": shotAt = w.time; break;
        case "artyLaunch": shellAt = w.time; break;
        case "artyReady": readyAt = w.time; break;
        case "overheat": overheatAt = w.time; break;
        case "gatlingReady": cooledAt = w.time; break;
        case "hit": if (!ev.armored) hitAt = w.time; break;
        case "kill": killAt = w.time; break;
        case "artyDenied": deniedAt = w.time; deniedWhy = "reload"; break;
        case "rocketDenied": deniedAt = w.time; deniedWhy = ev.reason === "nolock" ? "nolock" : "empty"; break;
        default: break;
      }
    },

    reset() {
      shotAt = shellAt = readyAt = overheatAt = cooledAt = hitAt = killAt = deniedAt = NEVER;
    },

    frame(view: FrameView, engine: Engine | null) {
      if (!env.flying) return;
      const { w, T } = view;
      const ship = w.ship;
      const live = engine !== null && ship.alive;
      setShown(live);
      if (!live || !engine) return;
      const now = view.simTime;
      const still = env.calm;

      // ── the two rings, on the interpolated nose line ──
      const a = view.alpha;
      const sx = lerp(ship.prevPos.x, ship.pos.x, a), sy = lerp(ship.prevPos.y, ship.pos.y, a);
      const yaw = lerp(ship.prevAim.x, ship.aim.x, a), pitch = lerp(ship.prevAim.y, ship.aim.y, a);
      const cp = Math.cos(pitch);
      const dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp;
      engine.project(sx + dx * T.reticleNearDist, sy + dy * T.reticleNearDist, dz * T.reticleNearDist, pt);
      showNear(pt.visible);
      placeNear(pt.x, pt.y);
      engine.project(sx + dx * T.reticleFarDist, sy + dy * T.reticleFarDist, dz * T.reticleFarDist, pt);
      showFar(pt.visible);
      placeFar(pt.x, pt.y);

      const g = w.weapons;
      setSight(g.overheated ? "danger" : "nominal");

      // recoil: each round nudges the ring open, the shell throws it wide
      const shotAge = now - shotAt;
      const round = shotAge >= 0 && shotAge < 0.25 ? Math.exp(-shotAge * 24) * 0.09 : 0;
      const shell = (1 - easeOut(phase(now, shellAt, 0.45))) * 0.5;
      kickRing(0, still ? 1 : 1 + Math.max(round, shell));

      // hit confirmation
      const killed = within(now, killAt, 0.32);
      const struck = within(now, hitAt, 0.1);
      if (killed) {
        const t = phase(now, killAt, 0.32);
        setHit("ink");
        fadeHit(1 - t * t);
        growHit(0, 1.25 + 0.5 * easeOut(t));
      } else if (struck) {
        setHit("nominal");
        fadeHit(1 - phase(now, hitAt, 0.1));
        growHit(0, 1);
      } else {
        fadeHit(0);
      }

      // ── gatling heat ──
      if (markAt !== T.hudHeatCaution) {
        markAt = T.hudHeatCaution;
        const at = 195 + 150 * markAt;
        heatMark.setAttribute("d", `M ${onClock(COLLAR + 2.5, at)} L ${onClock(COLLAR + 5.5, at)}`);
      }
      const back = phase(now, cooledAt, 0.35);
      if (back < 1) {
        // fully cool, the lock-out lifts: the whole arc answers once in mint
        sweepHeat(1);
        setHeatTone("ready");
        fadeHeat(1 - back * back);
      } else {
        sweepHeat(g.heat);
        setHeatTone(g.overheated ? "danger" : g.heat >= T.hudHeatCaution ? "caution" : "nominal");
        fadeHeat(g.overheated ? (blink(now, 5) ? 1 : 0.55) : 0.35 + 0.65 * Math.min(1, g.heat * 8));
      }
      shakeHeat(still ? 0 : jolt(now, overheatAt, 0.4, 4) * 3, 1);

      // ── artillery reload ──
      const ready = g.artilleryReload <= 0;
      sweepReload(ready ? 1 : 1 - g.artilleryReload / Math.max(0.01, T.artilleryReloadTime));
      setReloadTone(ready ? "ready" : "caution");
      const refusedReload = deniedWhy === "reload" ? jolt(now, deniedAt, 0.3, 3) : 0;
      shakeReload(still ? 0 : refusedReload * 3, 1);
      const flash = phase(now, readyAt, 0.4);
      fadeFlash(flash < 1 ? (1 - flash) * 0.9 : 0);
      growFlash(0, 1 + 0.45 * easeOut(flash));

      // ── rocket rack ──
      const max = Math.min(MAX_PIPS, Math.max(0, Math.round(T.rocketMax)));
      if (max !== pipCount) buildRack(max);
      const charging = g.rockets < max ? g.rocketRegen / Math.max(0.01, T.rocketRegenTime) : 0;
      for (let i = 0; i < pipCount; i++) {
        const p = pips[i];
        if (i < g.rockets) { p.setState("full"); p.charge(0, 1); }
        else if (i === g.rockets) { p.setState("charging"); p.charge(0, Math.sqrt(charging)); }
        else { p.setState("empty"); p.charge(0, 0); }
      }
      setRackTone(g.rockets <= 0 ? "off" : w.lock.locked ? "lock" : "nominal");
      const refusedRack = deniedWhy !== "reload" ? jolt(now, deniedAt, 0.3, 3) : 0;
      shakeRack(still ? 0 : refusedRack * 3, 1);

      // ── the note: a refusal for as long as its reason still holds, else OVERHEAT ──
      const stillSo = deniedWhy === "reload" ? !ready : deniedWhy === "nolock" ? !w.lock.locked : g.rockets <= 0;
      if (stillSo && within(now, deniedAt, 0.9)) {
        setNote(REFUSED[deniedWhy]);
        setNoteTone(deniedWhy === "reload" ? "caution" : "danger");
        fadeNote(1 - easeOut(phase(now, deniedAt, 0.9)) * 0.7);
      } else if (g.overheated) {
        setNote("OVERHEAT");
        setNoteTone("danger");
        fadeNote(blink(now, 5) ? 1 : 0.5);
      } else {
        fadeNote(0);
      }
    },

    dispose() {
      root.remove();
    },
  };
}
