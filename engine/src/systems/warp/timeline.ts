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
import { outTimes, inTimes, PASS_END, FLIP_END, ORBIT_SIDE, approachSpeed, type Approach } from "../../sim/warp.ts";

register("warp", "Warp camera", [
  { id: "swing", label: "Swing", note: "camera whips round after the ship and catches up behind it" },
  { id: "cut", label: "Cut", note: "camera holds still as the ship passes, then cuts to behind it" },
]);

const PI = Math.PI;
const FWD: V3 = [0, 0, -1];
const BACK: V3 = [0, 0, 1];

// The title camera: in front of the ship, a little to the side, Dutch angle.
const TITLE_CAM: V3 = [5.2, 0.9, -10.5];
const TITLE_TARGET: V3 = [0.6, 0.3, 1.0];
const TITLE_ROLL = 0.27;
// Behind the ship in the void.
const CHASE_CAM: V3 = [0, 3.0, 12.5];
const CHASE_TARGET: V3 = [0, 0, -40];
// The training ground's resting chase camera.
const TRAIN_CAM: V3 = [0, T.camHeight, T.camDistance];
const TRAIN_TARGET: V3 = [0, 0, -40];

const phaseOf = (table: Record<string, [number, number]>, t: number) => {
  let name = "";
  for (const [k, [a, b]] of Object.entries(table)) if (t >= a && t < b) name = name ? name + "+" + k : k;
  return name || "end";
};

/** Where the planet is, from the simulated approach. L = distance to the orbit point, in radii. */
export function planetFrom(L: number, spin: number): View["planet"] {
  const r = 1 + P.get("planet.alt");
  const c: V3 = [Math.sin(ORBIT_SIDE) * r, -Math.cos(ORBIT_SIDE) * r, -L];
  const d = Math.hypot(c[0], c[1], c[2]);
  const axis = vnorm([-c[1], c[0], 0]); // across your path: the orbit turns about it
  return { dir: [c[0] / d, c[1] / d, c[2] / d], theta: Math.asin(Math.min(1, 1 / d)), spin, axis };
}

/** Planet and dust speed for any world, interpolated between ticks. */
export function physics(v: View, w: World, a: number) {
  const L = lerp(w.ap.pL, w.ap.L, a);
  v.planet = planetFrom(L, lerp(w.pspin, w.spin, a));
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
    camRoll: TITLE_ROLL + Math.sin(t * 0.13) * 0.04,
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
  v.cam = { pos: TITLE_CAM, target: TITLE_TARGET, roll: b.camRoll, fov: 50 };
  v.ship = { pos: [0, b.y, 0], pitch: b.pitch, yaw: 0, roll: b.roll, glow: 1.2 };
  v.cap = { dir: BACK, theta: 0, rim: 0, slit: 0 };
  v.points = { front: 0.35, behind: 1 };
  v.voidLight = 1;
  v.speed = 0;
  v.title = 1;
  return v;
}

export function warpOutView(v: View, t: number, variant: string, w: World, a: number): View {
  const O = outTimes();
  const drop = O.drop;
  v.phase = phaseOf(O.phases, t);
  physics(v, w, a);
  const b = bob(w.from.titleT + t);
  const calm = 1 - smooth(t / 0.6); // the title's drift fades out
  v.ship = { pos: [0, b.y * calm, 0], pitch: b.pitch * calm, yaw: 0, roll: b.roll * calm, glow: 0 };
  v.ship.glow = lerp(1.2, 4, smooth(t / 0.5)) - 2.3 * smooth(invLerp(drop - 0.05, drop + 0.9, t)) + 0.9 * bump(t, O.openAt - 0.05, drop + 0.05);
  v.title = 1 - smooth(t / 0.25);

  // ── camera ──
  const u = Math.min(1, t / PASS_END);
  const passPos: V3 = [TITLE_CAM[0], TITLE_CAM[1], TITLE_CAM[2] + 32 * Math.pow(u, 2.4)]; // the ship slides past
  const shipAt: V3 = [0, 0.2, 0];
  const titleTarget = vlerp(TITLE_TARGET, shipAt, smooth(t / 0.2));
  let pos: V3, target: V3, roll: number;
  if (t < PASS_END) {
    pos = passPos;
    if (variant === "cut") {
      // hold the look direction once the ship is about level, let it leave frame
      const freeze = 0.46;
      const tz = TITLE_CAM[2] + 32 * Math.pow(Math.min(u, freeze / PASS_END), 2.4);
      const look: V3 = [shipAt[0] - TITLE_CAM[0], shipAt[1] - TITLE_CAM[1], shipAt[2] - tz];
      target = t < freeze ? titleTarget : [pos[0] + look[0], pos[1] + look[1], pos[2] + look[2]];
    } else target = titleTarget;
    roll = b.camRoll;
  } else if (t < FLIP_END) {
    const e = smoother(invLerp(PASS_END, FLIP_END, t));
    if (variant === "cut") {
      pos = vlerp([CHASE_CAM[0], CHASE_CAM[1] + 0.6, CHASE_CAM[2] + 2.5], CHASE_CAM, e); // hard cut, short push in
      target = CHASE_TARGET;
      roll = 0.16;
    } else {
      pos = vlerp([TITLE_CAM[0], TITLE_CAM[1], TITLE_CAM[2] + 32], CHASE_CAM, e);
      target = vlerp(shipAt, CHASE_TARGET, smoother(Math.min(1, invLerp(PASS_END, FLIP_END, t) * 1.4)));
      roll = lerp(bob(w.from.titleT + PASS_END).camRoll, 0.16, e);
    }
  } else {
    // behind the ship in the void, then ease into the chase camera after the drop
    const s = smoother(invLerp(drop + 0.1, O.end, t));
    pos = vlerp(CHASE_CAM, TRAIN_CAM, s);
    target = vlerp(CHASE_TARGET, TRAIN_TARGET, s);
    roll = 0.16 + Math.sin(t * 0.4) * 0.02;
  }
  roll *= 1 - smooth(invLerp(drop - 0.25, drop + 0.15, t)); // level out as real space arrives
  // shake from the braking: proportional to the deceleration, capped
  const tau = P.get("planet.tau"), decel = w.ap.v / tau, ref = (P.get("planet.drop") / (tau * tau)) * Math.exp(-1.5);
  const amp = t >= drop ? 0.6 * P.get("planet.shake") * Math.min(1, decel / ref) : 0;
  target = [target[0] + wobble(t, 1) * amp, target[1] + wobble(t, 2) * amp, target[2]];
  roll += wobble(t, 3) * amp * 0.06;
  let fov = t < PASS_END ? lerp(50, 62, smooth(t / PASS_END)) : lerp(62, T.fovBase, smooth(invLerp(FLIP_END, FLIP_END + 0.5, t)));
  fov += 24 * bump(t, drop - 0.25, drop + 0.3); // the flick
  v.cam = { pos, target, roll, fov };

  // ── the void and the tear (simulated in sim/warp.ts) ──
  const open = t >= drop ? PI : lerp(w.tear.pr, w.tear.r, a);
  v.cap = { dir: FWD, theta: open, rim: open > 0 && open < PI ? 1 - smooth(invLerp(2.3, PI, open)) : 0, slit: 1 - smooth(invLerp(0.02, 0.7, open)) };
  v.points = {
    behind: 1 - smooth(invLerp(0.4, 0.9, t)),
    front: (0.35 + 0.65 * smooth(invLerp(FLIP_END, O.openAt, t))) * (1 - smooth(open / 0.05)) * (0.9 + 0.1 * Math.sin(t * 23)),
  };
  v.voidLight = 1 - smooth(invLerp(drop - 0.15, drop + 0.1, t));
  return v;
}

export function warpInView(v: View, t: number, w: World, a: number): View {
  const I = inTimes();
  v.phase = phaseOf(I.phases, t);
  physics(v, w, a);
  const f = w.from;
  const c = smoother(invLerp(0, 0.5, t));
  const settle = smoother(invLerp(I.turn1, I.end, t));
  const b = bob(t - I.end); // lands on the title's drift at the end
  v.ship = {
    pos: [lerp(f.x, 0, c), lerp(f.y, 0, c) + b.y * settle, 0],
    pitch: lerp(f.pitch, 0, c) + b.pitch * settle,
    yaw: 0,
    roll: lerp(f.roll, 0, c) + b.roll * settle,
    glow: lerp(1.6, 4.2, easeIn(invLerp(0, I.c1, t), 2)) - 3 * smooth(invLerp(I.c1 + 0.2, I.turn1 + 0.5, t)),
  };

  // camera: training chase → void chase → orbit round to the front
  const startPos: V3 = [-f.x * T.camLateralLead, T.camHeight + f.y * 0.15, T.camDistance];
  const startTarget: V3 = [f.x * 0.25, f.y * 0.25, -40];
  const toChase = smoother(invLerp(0, 0.9, t));
  let pos = vlerp(startPos, CHASE_CAM, toChase);
  let target = vlerp(startTarget, CHASE_TARGET, toChase);
  const turn = smoother(invLerp(I.turn0, I.turn1, t));
  if (turn > 0) {
    // orbit in cylinder coordinates round the ship, so the camera never clips it
    const a1 = Math.atan2(TITLE_CAM[0], TITLE_CAM[2]);
    const r0 = Math.hypot(CHASE_CAM[0], CHASE_CAM[2]), r1 = Math.hypot(TITLE_CAM[0], TITLE_CAM[2]);
    const ang = lerp(0, a1, turn), r = lerp(r0, r1, turn);
    pos = [Math.sin(ang) * r, lerp(CHASE_CAM[1], TITLE_CAM[1], turn), Math.cos(ang) * r];
    target = vlerp(CHASE_TARGET, TITLE_TARGET, smoother(invLerp(I.turn0, I.turn1 - 0.2, t)));
  }
  const roll = lerp(0, 0.16, smooth(invLerp(I.c0 + 0.1, I.c1 + 0.2, t))) * (1 - turn) + b.camRoll * turn;
  const fov = lerp(T.fovBase, 100, easeIn(invLerp(0, I.c1, t), 2.2)) * (1 - turn) + 50 * turn;
  v.cam = { pos, target, roll, fov };

  // real space: a cap behind you. The void grows from a point ahead until its edge
  // passes you (theta π → π/2), then real space shrinks into the point behind.
  const k1 = Math.log((PI / 2) / 0.003) / (I.c1 - I.c0);
  const k2 = Math.log((PI / 2) / 0.003) / (I.col - I.c1);
  let theta = PI;
  if (t >= I.c0 && t < I.c1) theta = PI - 0.003 * Math.exp(k1 * (t - I.c0));
  else if (t >= I.c1) theta = (PI / 2) * Math.exp(-k2 * (t - I.c1));
  if (theta < 0.0035) theta = 0;
  v.cap = { dir: BACK, theta, rim: theta > 0 && theta < PI ? 1 : 0, slit: 0 };
  v.points = { front: 0.35 * smooth(invLerp(I.c1 - 0.1, I.c1 + 0.5, t)), behind: smooth(invLerp(I.col - 0.3, I.col + 0.2, t)) };
  v.voidLight = smooth(invLerp(I.c0 + 0.1, I.c1 + 0.05, t));
  v.title = smooth(invLerp(I.end - 0.8, I.end, t));
  return v;
}
