// timeline.ts — the title, warp out and warp in: the parts that are direction,
// not physics (the void's window and the camera). Physics (speeds, the planet
// approach) is simulated in sim/warp.ts and read from the world here.
//
// Phase times come from outTimes() / inTimes() in sim/warp.ts, which read the
// "Warp timing" sliders. The dev overlay shows the phase name next to the frame.
//
// Coordinates: the ship sits at the origin facing -z. In the void there is no
// world to move through, so "the ship flies past the camera" is the camera
// sliding back past the ship.

import type { View } from "../../render/view.ts";
import type { V3 } from "../../core/math.ts";
import type { World } from "../../sim/world.ts";
import { lerp, smooth, smoother, easeIn, bump, invLerp, vlerp, vnorm, wobble } from "../../core/math.ts";
import { T } from "../../sim/tuning.ts";
import { register } from "../../core/variants.ts";
import * as P from "../../core/params.ts";
import { outTimes, inTimes, ORBIT_SIDE, approachSpeed, type Approach } from "../../sim/warp.ts";
import { chaseRest } from "../../sim/camera.ts";

register("warp", "Warp camera", [
  { id: "swing", label: "Swing", note: "the tear opens in the title's view; in real space the camera swings round behind the ship" },
  { id: "cut", label: "Cut", note: "the tear opens in the title's view; in real space the camera cuts to behind the ship" },
]);

const PI = Math.PI;
const FWD: V3 = [0, 0, -1];
const BACK: V3 = [0, 0, 1];

// The title camera: behind the ship, to its left and a little above, Dutch angle. The
// ship sits in the middle and flies up and left, toward the bright point ahead in the
// top left (where it is going). Sliders: "Title camera".
P.group("title", "Title camera", [
  { id: "title.x", label: "Side (− left of the ship)", min: -12, max: 12, step: 0.05, def: -4.9 },
  { id: "title.y", label: "Height", min: -6, max: 8, step: 0.05, def: 4.15 },
  { id: "title.z", label: "Distance behind", min: 3, max: 25, step: 0.05, def: 8.65 },
  { id: "title.ax", label: "Aim sideways", min: -6, max: 6, step: 0.05, def: -1.05 },
  { id: "title.ay", label: "Aim up / down", min: -4, max: 4, step: 0.05, def: 0.7 },
  { id: "title.roll", label: "Tilt (Dutch angle)", min: -0.6, max: 0.6, step: 0.01, def: -0.02 },
  { id: "title.dist", label: "Distance (1 = as placed above, 0.8 = 20 % closer)", min: 0.3, max: 2, step: 0.01, def: 0.8 },
], { under: "warp" });
const titleTarget = (): V3 => [P.get("title.ax"), P.get("title.ay"), 0];
/** The title camera, moved along its line of sight: "Distance" scales how far it is from where it looks. */
const titleCam = (): V3 => {
  const tg = titleTarget(), k = P.get("title.dist");
  return [tg[0] + (P.get("title.x") - tg[0]) * k, tg[1] + (P.get("title.y") - tg[1]) * k, tg[2] + (P.get("title.z") - tg[2]) * k];
};
/** Seconds the camera takes to swing behind the ship once real space is there ("swing"). */
const SWING = 0.75;

const phaseOf = (table: Record<string, [number, number]>, t: number) => {
  let name = "";
  for (const [k, [a, b]] of Object.entries(table)) if (t >= a && t < b) name = name ? name + "+" + k : k;
  return name || "end";
};

/** Where the planet is, L radii before the point where your orbit begins: its centre
 *  is below you and a little right, and L ahead. */
export function planetFrom(L: number, spin: number): View["planet"] {
  const r = 1 + P.get("planet.alt");
  const c: V3 = [Math.sin(ORBIT_SIDE) * r, -Math.cos(ORBIT_SIDE) * r, -L];
  const d = Math.hypot(c[0], c[1], c[2]);
  const axis = vnorm([-c[1], c[0], 0]); // across your path: the orbit turns about it
  return { dir: [c[0] / d, c[1] / d, c[2] / d], theta: Math.asin(Math.min(1, 1 / d)), spin, axis };
}

/** Planet and dust speed for any world, interpolated between ticks. */
export function physics(v: View, w: World, a: number) {
  v.planet = planetFrom(lerp(w.ap.pL, w.ap.L, a), lerp(w.pspin, w.spin, a));
  v.travel = lerp(w.pdist, w.dist, a);
  v.speed = w.speed + approachSpeed(w.ap as Approach);
  v.sky = { x: v.sky.x, y: v.sky.y, travel: v.travel };
}

/** The idle drift of the title: slow, slightly wrong. */
function bob(t: number) {
  return {
    y: Math.sin(t * 0.9) * 0.14,
    roll: Math.sin(t * 0.55) * 0.07,
    pitch: Math.sin(t * 0.7) * 0.03,
    camRoll: P.get("title.roll") + Math.sin(t * 0.13) * 0.04,
  };
}

/** The void's light hums and dips now and then, like a tired tube. */
export function flicker(t: number) {
  const dip = Math.max(0, Math.sin(t * 2.3) * Math.sin(t * 0.71 + 1.3) - 0.82) * 4; // rare
  return 1 - dip * (0.5 + 0.5 * Math.sin(t * 90));
}

export function titleView(v: View, t: number): View {
  const b = bob(t);
  v.phase = "title";
  v.cam = { pos: titleCam(), target: titleTarget(), roll: b.camRoll, fov: 50 };
  v.ship = { pos: [0, b.y, 0], pitch: b.pitch, yaw: 0, roll: b.roll, glow: 1.2 };
  v.cap = { dir: BACK, theta: 0, rim: 0, seed: 0 };
  v.points = { front: 1, behind: 0.3 };
  v.voidLight = 1;
  v.speed = 0;
  v.title = 1;
  v.warp = 1;
  v.throttle = 0.45; // idling in the void
  v.burn = 0;
  return v;
}

export function warpOutView(v: View, t: number, variant: string, w: World, a: number): View {
  const O = outTimes(w.tear.seed);
  const drop = O.drop;
  v.phase = phaseOf(O.phases, t);
  physics(v, w, a);
  const b = bob(w.from.titleT + t);
  const calm = 1 - smooth(t / 0.6); // the title's drift fades out
  v.ship = { pos: [0, b.y * calm, 0], pitch: b.pitch * calm, yaw: 0, roll: b.roll * calm, glow: 0 };
  v.ship.glow = lerp(1.2, 4, smooth(t / 0.5)) - 2.3 * smooth(invLerp(drop - 0.05, drop + 0.9, t)) + 0.9 * bump(t, O.openAt - 0.05, drop + 0.05);
  v.title = 1 - smooth(t / 0.25);
  v.warp = lerp(w.pfold, w.fold, a); // unfolds after the drop, once slowed down (sim/warp.ts)
  v.burn = smooth(t / 0.3) * (1 - smooth(invLerp(drop - 0.1, drop + 0.25, t))); // pushing into the tear
  v.throttle = lerp(0.45, 1, smooth(t / 0.3)) - 0.2 * smooth(invLerp(drop, drop + 0.4, t));

  const tc = titleCam();
  // ── camera: the title's view while the tear opens; behind the ship in real space ──
  const push = smooth(invLerp(0, drop, t)); // a slow push toward the point ahead
  let pos: V3 = [tc[0] * (1 - 0.12 * push), tc[1], tc[2] - 2.2 * push];
  let target: V3 = titleTarget();
  let roll = lerp(b.camRoll, P.get("title.roll"), smooth(t / 0.6));
  let fov = lerp(50, 54, push);
  if (t >= drop) {
    const rest = chaseRest(0, 0);
    const s = variant === "cut" ? 1 : smoother(invLerp(drop, drop + SWING, t));
    // swing round the ship in cylinder coordinates, so it never clips the ship
    const a0 = Math.atan2(pos[0], pos[2]), r0 = Math.hypot(pos[0], pos[2]), r1 = Math.hypot(rest.pos[0], rest.pos[2]);
    const ang = lerp(a0, 0, s), r = lerp(r0, r1, s);
    pos = [Math.sin(ang) * r, lerp(pos[1], rest.pos[1], s), Math.cos(ang) * r];
    target = vlerp(titleTarget(), rest.target, s);
    roll = lerp(roll, 0, s);
    fov = lerp(fov, T.fovBase, s);
  }
  // shake from the braking: proportional to the deceleration, capped
  const tau = P.get("planet.tau"), decel = w.ap.v / tau, ref = (P.get("planet.drop") / (tau * tau)) * Math.exp(-1.5);
  const amp = t >= drop ? 0.6 * P.get("planet.shake") * Math.min(1, decel / ref) : 0;
  target = [target[0] + wobble(t, 1) * amp, target[1] + wobble(t, 2) * amp, target[2]];
  roll += wobble(t, 3) * amp * 0.06;
  fov += 24 * bump(t, drop - 0.25, drop + 0.3); // the flick
  v.cam = { pos, target, roll, fov };

  // ── the void and the tear (simulated in sim/warp.ts) ──
  const open = t >= drop ? PI : lerp(w.tear.pr, w.tear.r, a);
  v.cap = { dir: FWD, theta: open, rim: open > 0 && open < PI ? 1 - smooth(invLerp(2.3, PI, open)) : 0, seed: w.tear.seed };
  v.points = {
    behind: 0.3 * (1 - smooth(invLerp(0.2, 0.7, t))),
    front: (1 - smooth(open / 0.05)) * (0.9 + 0.1 * Math.sin(t * 23)),
  };
  v.voidLight = 1 - smooth(invLerp(drop - 0.15, drop + 0.1, t));
  return v;
}

export function warpInView(v: View, t: number, variant: string, w: World, a: number): View {
  const I = inTimes(w.tear.seed);
  v.phase = phaseOf(I.phases, t);
  physics(v, w, a);
  const f = w.from;
  // The ship keeps its course and the tear opens ahead of it; the camera stays where
  // it was, behind the ship as in flight. Only once the void is all round you does
  // the camera cut or swing to the title's view. In the void there is nothing to see
  // a move by, so the ship is put back at the centre at that moment, unseen.
  const inside = t >= I.full;
  v.warp = lerp(w.pfold, w.fold, a); // folds up first, while still in real space (sim/warp.ts)
  const go = invLerp(I.go, I.full, t); // folded: now it pushes into the warp
  v.burn = smooth(invLerp(I.go, I.go + 0.4, t)) * (1 - smooth(invLerp(I.full, I.turn1, t)));
  v.throttle = lerp(0.8, 1, smooth(go)) - 0.55 * smooth(invLerp(I.full, I.end, t));
  const settle = smoother(invLerp(I.turn1, I.end, t));
  const b = bob(t - I.end); // lands on the title's drift at the end
  const level = smoother(invLerp(0, 0.7, t)); // the bank and pitch from flying level out
  // the ship coasts on its sideways speed, which fades (it does not stop dead)
  const drift = 0.35 * (1 - Math.exp(-Math.min(t, I.full) / 0.35));
  const sx = inside ? 0 : f.x + f.vx * drift, sy = inside ? 0 : f.y + f.vy * drift;
  v.ship = {
    pos: [sx, sy + b.y * settle, 0],
    pitch: lerp(f.pitch, 0, level) + b.pitch * settle,
    yaw: 0,
    roll: lerp(f.roll, 0, level) + b.roll * settle,
    glow: lerp(1.6, 4.2, easeIn(go, 2)) - 3 * smooth(invLerp(I.full, I.turn1 + 0.5, t)),
  };

  // the camera keeps its place relative to the ship, exactly as it was when you jumped
  const rest = chaseRest(f.x, f.y);
  const off: V3 = [f.cx, f.cy, f.cz];
  const tOff: V3 = [rest.target[0] - f.x, rest.target[1] - f.y, rest.target[2]];
  let pos: V3 = [sx + off[0], sy + off[1], off[2]];
  let target: V3 = [sx + tOff[0], sy + tOff[1], tOff[2]];
  let roll = lerp(0, 0.16, smooth(invLerp(I.c0 + 0.1, I.full, t)));
  let fov = lerp(f.fov, 100, easeIn(go, 2.2));
  if (inside) {
    const tc = titleCam();
    const s = variant === "cut" ? 1 : smoother(invLerp(I.turn0, I.turn1, t));
    // swing round the ship in cylinder coordinates, so the camera never clips it
    const a0 = Math.atan2(off[0], off[2]), a1 = Math.atan2(tc[0], tc[2]);
    const r = lerp(Math.hypot(off[0], off[2]), Math.hypot(tc[0], tc[2]), s), ang = lerp(a0, a1, s);
    pos = [Math.sin(ang) * r, lerp(off[1], tc[1], s), Math.cos(ang) * r];
    target = vlerp(tOff, titleTarget(), s);
    roll = lerp(0.16, b.camRoll, s);
    fov = lerp(100, 50, s);
  }
  v.cam = { pos, target, roll, fov };

  // The same opening as leaving the warp, the other way round: the void opens ahead,
  // rips, pulls back, then runs away round you. What is left of real space is the cap
  // behind you, theta = π − r (simulated in sim/warp.ts).
  const r = t >= I.full ? PI : lerp(w.tear.pr, w.tear.r, a);
  const theta = PI - r;
  v.cap = { dir: BACK, theta, rim: r > 0 && r < PI ? 1 - smooth(invLerp(2.3, PI, r)) : 0, seed: w.tear.seed };
  // the target (the bright point ahead) is the centre of the rift: it shows as soon as the rift opens
  v.points = { front: smooth(invLerp(0, 0.12, r)), behind: 0.3 * smooth(invLerp(I.full - 0.2, I.full + 0.3, t)) };
  v.voidLight = smooth(invLerp(0.02, 1.6, r)); // the void's light rises as it opens
  v.title = smooth(invLerp(I.end - 0.8, I.end, t));
  return v;
}
