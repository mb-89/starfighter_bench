// timeline.ts — the title, warp out and warp in, as pure functions of time.
//
// Every number that shapes the warp lives in the PHASES tables below, in
// seconds. Frames are 120 per second: frame 17 of warp out is t = 0.142 s.
// The dev overlay shows the phase name next to the frame number, so a note
// like "warpout 240, open: start the ring smaller" maps straight to a line here.
//
// Coordinates: the ship sits at the origin facing -z. In the void there is no
// world to move through, so "the ship flies past the camera" is the camera
// sliding back past the ship.

import type { View } from "../../render/view.ts";
import type { V3 } from "../../core/math.ts";
import type { World } from "../../sim/world.ts";
import { clamp, lerp, smooth, smoother, easeIn, bump, invLerp, vlerp, vnorm, wobble } from "../../core/math.ts";
import { T } from "../../sim/tuning.ts";
import { register } from "../../core/variants.ts";

register("warp", "Warp camera", [
  { id: "swing", label: "Swing", note: "camera whips round after the ship and catches up behind it" },
  { id: "cut", label: "Cut", note: "camera holds still as the ship passes, then cuts to behind it" },
]);

const PI = Math.PI;
const FWD: V3 = [0, 0, -1];
const BACK: V3 = [0, 0, 1];
const WARP_SPEED = 9000; // units/s inside warp, as seen in the streaks

/** Seconds. Warp out = title → training. */
export const OUT = {
  pass: [0, 0.8], // ship surges forward and passes the camera
  flip: [0.8, 1.1], // camera gets behind the ship
  hold: [1.1, 2.0], // behind the ship in the void; the point ahead brightens
  open: [2.0, 2.45], // the point ahead opens into a ring that flicks over you
  loom: [2.45, 2.95], // out in real space: streaks slow down, the planet rushes up
  settle: [2.95, 3.5], // pull up, camera settles into the chase position
} as const;

/** Seconds. Warp in = training → title. */
export const IN = {
  center: [0, 0.5], // ship eases to the middle
  accel: [0, 1.1], // speed climbs, stars stretch to lines
  close: [0.7, 1.1], // a black point ahead grows and flicks over you
  collapse: [1.1, 2.3], // real space shrinks into the point behind
  turn: [1.2, 2.1], // camera swings round to the front of the ship
  settle: [2.1, 3.2], // title pose
} as const;

/** The planet: ahead, low on the right. You drop out of warp flying straight at it, so it
 *  only grows, along this one direction; it never slides. theta = its angular radius. */
export const PLANET_FINAL = { dir: vnorm([0.45, -0.6, -1]), theta: 0.62 };
/** How the planet closes in: distance (in planet radii) falls off with the same decay as the
 *  streaks' speed, so it rushes up and stops just short. */
const PLANET_APPROACH = { far: 18.8, tau: 0.16 };

// The title camera: in front of the ship, a little to the side, Dutch angle.
const TITLE_CAM: V3 = [5.2, 0.9, -10.5];
const TITLE_TARGET: V3 = [0.6, 0.3, 1.0];
const TITLE_ROLL = 0.27;
// Behind the ship in the void.
const CHASE_CAM: V3 = [0, 3.0, 12.5];
const CHASE_TARGET: V3 = [0, 0.6, -40];
// The training ground's resting chase camera.
const TRAIN_CAM: V3 = [0, T.camHeight, T.camDistance];
const TRAIN_TARGET: V3 = [0, 0, -40];

const phaseOf = (table: Record<string, readonly [number, number]>, t: number) => {
  let name = "";
  for (const [k, [a, b]] of Object.entries(table)) if (t >= a && t < b) name = name ? name + "+" + k : k;
  return name || "end";
};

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
  v.cap = { dir: BACK, theta: 0, rim: 0 };
  v.points = { front: 0.35, behind: 1 };
  v.voidLight = 1;
  v.speed = 0;
  v.title = 1;
  return v;
}

export function warpOutView(v: View, t: number, variant: string, titleT: number): View {
  v.phase = phaseOf(OUT, t);
  const b = bob(titleT + t);
  const calm = 1 - smooth(t / 0.6); // the title's drift fades out
  const shipPitch = 0.22 * bump(t, 2.7, 3.3); // pull up from the planet
  v.ship = { pos: [0, b.y * calm, 0], pitch: b.pitch * calm + shipPitch, yaw: 0, roll: b.roll * calm, glow: 0 };
  v.ship.glow = lerp(1.2, 4, smooth(t / 0.5)) - 1.4 * smooth(invLerp(2.4, 3.3, t)) - 0.9 * smooth(invLerp(2.9, 3.5, t)) + 0.9 * bump(t, 1.95, 2.5);
  v.title = 1 - smooth(t / 0.25);

  // ── camera ──
  const u = clamp(t / OUT.pass[1]);
  const passZ = TITLE_CAM[2] + 32 * Math.pow(u, 2.4); // the ship slides past
  const passPos: V3 = [TITLE_CAM[0], TITLE_CAM[1], passZ];
  const shipAt: V3 = [0, 0.2, 0];
  const titleTarget = vlerp(TITLE_TARGET, shipAt, smooth(t / 0.2));
  let pos: V3, target: V3, roll: number;
  const fovPass = lerp(50, 62, smooth(t / 0.8));

  if (t < OUT.flip[0]) {
    pos = passPos;
    if (variant === "cut") {
      // hold the look direction once the ship is about level, let it leave frame
      const freeze = 0.46;
      const tz = TITLE_CAM[2] + 32 * Math.pow(Math.min(u, freeze / OUT.pass[1]), 2.4);
      const look: V3 = [shipAt[0] - TITLE_CAM[0], shipAt[1] - TITLE_CAM[1], shipAt[2] - tz];
      target = t < freeze ? titleTarget : [pos[0] + look[0], pos[1] + look[1], pos[2] + look[2]];
    } else target = titleTarget;
    roll = b.camRoll;
  } else {
    const f = invLerp(OUT.flip[0], OUT.flip[1], t);
    if (variant === "cut") {
      // hard cut, then a short push in
      const e = smoother(f);
      pos = vlerp([CHASE_CAM[0], CHASE_CAM[1] + 0.6, CHASE_CAM[2] + 2.5], CHASE_CAM, e);
      target = CHASE_TARGET;
      roll = 0.16;
    } else {
      const e = smoother(f);
      const endPass: V3 = [TITLE_CAM[0], TITLE_CAM[1], TITLE_CAM[2] + 32];
      pos = vlerp(endPass, CHASE_CAM, e);
      target = vlerp(shipAt, CHASE_TARGET, smoother(Math.min(1, f * 1.4)));
      roll = lerp(bob(titleT + OUT.flip[0]).camRoll, 0.16, e);
    }
  }
  // drift in the void, then level out as real space arrives
  if (t >= OUT.flip[1]) roll = 0.16 + Math.sin(t * 0.4) * 0.02;
  roll *= 1 - smooth(invLerp(2.2, 2.6, t));
  // settle into the training camera
  const s = smoother(invLerp(2.6, OUT.settle[1], t));
  if (t >= OUT.flip[1]) {
    pos = vlerp(CHASE_CAM, TRAIN_CAM, s);
    target = vlerp(CHASE_TARGET, TRAIN_TARGET, s);
  }
  // near-crash shake
  const amp = 0.45 * smooth(invLerp(2.5, 2.8, t)) * Math.exp(-Math.max(0, t - 2.85) / 0.15);
  target = [target[0] + wobble(t, 1) * amp, target[1] + wobble(t, 2) * amp, target[2]];
  roll += wobble(t, 3) * amp * 0.06;
  let fov = t < OUT.flip[0] ? fovPass : lerp(62, T.fovBase, smooth(invLerp(1.1, 1.6, t)));
  fov += 24 * bump(t, 2.2, 2.75); // the flick
  v.cam = { pos, target, roll, fov };

  // ── the void and the opening ──
  const open = t < OUT.open[0] ? 0 : Math.min(PI, 0.003 * Math.exp(15.45 * (t - OUT.open[0])));
  v.cap = { dir: FWD, theta: open, rim: open > 0 && open < PI ? 1 - smooth(invLerp(2.3, PI, open)) : 0 };
  v.points = {
    behind: 1 - smooth(invLerp(0.4, 0.9, t)),
    front: (0.35 + 0.65 * smooth(invLerp(1.1, 2.0, t))) * (1 - smooth(open / 0.05)) * (0.9 + 0.1 * Math.sin(t * 23)),
  };
  v.voidLight = 1 - smooth(invLerp(2.3, 2.55, t));

  // ── real space: streaks slow from warp speed, the planet rushes up ──
  const t0 = OUT.open[0], t1 = OUT.loom[0], tau = 0.16;
  if (t < t1) {
    v.speed = WARP_SPEED + T.cruiseSpeed;
    v.travel = (WARP_SPEED + T.cruiseSpeed) * Math.max(0, t - t0);
  } else {
    const d = t - t1;
    v.speed = T.cruiseSpeed + WARP_SPEED * Math.exp(-d / tau);
    v.travel = (WARP_SPEED + T.cruiseSpeed) * (t1 - t0) + T.cruiseSpeed * d + WARP_SPEED * tau * (1 - Math.exp(-d / tau));
  }
  const dStop = 1 / Math.sin(PLANET_FINAL.theta);
  const dist = dStop + PLANET_APPROACH.far * Math.exp(-(t - OUT.loom[0]) / PLANET_APPROACH.tau);
  v.planet = { dir: PLANET_FINAL.dir, theta: Math.asin(Math.min(1, 1 / dist)), spin: 0 };
  return v;
}

export function warpInView(v: View, t: number, w: World): View {
  v.phase = phaseOf(IN, t);
  const f = w.from;
  const c = smoother(invLerp(IN.center[0], IN.center[1], t));
  const b = bob(t - IN.settle[1]); // lands on the title's drift at t = 0
  const settle = smoother(invLerp(IN.settle[0], IN.settle[1], t));
  v.ship = {
    pos: [lerp(f.x, 0, c), lerp(f.y, 0, c) + b.y * settle, 0],
    pitch: lerp(f.pitch, 0, c) + b.pitch * settle,
    yaw: 0,
    roll: lerp(f.roll, 0, c) + b.roll * settle,
    glow: lerp(1.6, 4.2, easeIn(invLerp(0, 1.0, t), 2)) - 3 * smooth(invLerp(1.3, 2.6, t)),
  };

  // camera: training chase → void chase → orbit round to the front
  const startPos: V3 = [-f.x * T.camLateralLead, T.camHeight + f.y * 0.15, T.camDistance];
  const startTarget: V3 = [f.x * 0.25, f.y * 0.25, -40];
  const toChase = smoother(invLerp(0, 0.9, t));
  let pos = vlerp(startPos, CHASE_CAM, toChase);
  let target = vlerp(startTarget, CHASE_TARGET, toChase);
  const turn = smoother(invLerp(IN.turn[0], IN.turn[1], t));
  if (turn > 0) {
    // orbit in cylinder coordinates round the ship, so the camera never clips it
    const a0 = 0, a1 = Math.atan2(TITLE_CAM[0], TITLE_CAM[2]);
    const r0 = Math.hypot(CHASE_CAM[0], CHASE_CAM[2]), r1 = Math.hypot(TITLE_CAM[0], TITLE_CAM[2]);
    const a = lerp(a0, a1, turn), r = lerp(r0, r1, turn);
    pos = [Math.sin(a) * r, lerp(CHASE_CAM[1], TITLE_CAM[1], turn), Math.cos(a) * r];
    target = vlerp(CHASE_TARGET, TITLE_TARGET, smoother(invLerp(IN.turn[0], IN.turn[1] - 0.2, t)));
  }
  const roll = lerp(0, 0.16, smooth(invLerp(0.8, 1.3, t))) * (1 - turn) + b.camRoll * turn;
  const fov = lerp(T.fovBase, 100, easeIn(invLerp(0, 1.1, t), 2.2)) * (1 - turn) + 50 * turn;
  v.cam = { pos, target, roll, fov };

  // speed: exponential climb to warp speed
  const s0 = Math.max(1, f.speed), tau = 0.2;
  const tc = tau * Math.log(WARP_SPEED / s0);
  if (t < tc) {
    v.speed = s0 * Math.exp(t / tau);
    v.travel = w.dist + s0 * tau * (Math.exp(t / tau) - 1);
  } else {
    v.speed = WARP_SPEED;
    v.travel = w.dist + s0 * tau * (WARP_SPEED / s0 - 1) + WARP_SPEED * (t - tc);
  }
  v.planet.spin = w.dist * 0.00004;
  v.sky = { x: 0, y: 0, travel: w.dist };

  // real space: a cap behind you that shrinks to nothing
  let theta = PI;
  if (t >= IN.close[0] && t < IN.close[1]) theta = PI - 0.003 * Math.exp(15.65 * (t - IN.close[0]));
  else if (t >= IN.collapse[0]) theta = (PI / 2) * Math.exp(-5.22 * (t - IN.collapse[0]));
  if (theta < 0.0035) theta = 0;
  v.cap = { dir: BACK, theta, rim: theta > 0 && theta < PI ? 1 : 0 };
  v.points = { front: 0.35 * smooth(invLerp(1.0, 1.6, t)), behind: smooth(invLerp(2.0, 2.5, t)) };
  v.voidLight = smooth(invLerp(0.8, 1.15, t));
  v.title = smooth(invLerp(2.4, 3.2, t));
  return v;
}
