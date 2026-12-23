// view.ts — everything the renderer needs for one frame, as plain numbers.
// Scenes and the warp timeline produce a View; the renderer only draws it.
// A View is a pure function of (world, alpha, variants), so a paused frame
// always looks the same, and the frame tool can render any frame headless.

import { cruise } from "../sim/mission/flight.ts";
import { GATE, groundAt } from "../sim/mission/terrain.ts";
import { inDuct } from "../sim/mission/course.ts";
import { TRAIN } from "../sim/mission/ground.ts";
import { camUp } from "../sim/mission/player.ts";
import type { V3 } from "../core/math.ts";
import { lerp, lerpAngle, clamp, wobble } from "../core/math.ts";
import type { World, SceneId } from "../sim/world.ts";
import type { Mission } from "../sim/mission/types.ts";
import { T } from "../sim/tuning.ts";
import { spin, toShip, turned, wring } from "../sim/mission/attitude.ts";
import { chaseRest, keepIn } from "../sim/camera.ts";
import { EXIT, insideAt } from "../sim/mission/level1.ts";
import { END } from "../sim/mission/index.ts";
import { leaps } from "../sim/mission/saucer.ts";
import { frameAt, headingAt, lookAt, PLANET, START } from "../sim/mission/rail.ts";
import { drift } from "../sim/mission/see.ts";
import { swung } from "../sim/mission/descent.ts";
import { outTimes } from "../sim/warp.ts";
import * as P from "../core/params.ts";
import { titleView, warpOutView, warpInView, physics, planetFrom } from "../systems/warp/timeline.ts";

/** The ship's acceleration in its own frame (right, up, back): of its middle (units/s²), and turning (radians/s²). */
export interface Push { move: V3; turn: V3 }
export interface View {
  scene: SceneId;
  frame: number; // sceneTick shown on screen
  t: number; // seconds into the scene (interpolated)
  phase: string; // name of the timeline phase, for talking about it
  cam: { pos: V3; target: V3; roll: number; fov: number };
  /** back: how far it is turned round from where you look (to the left); swung: its guns, round to its tail (0…1). */
  ship: { pos: V3; pitch: number; yaw: number; roll: number; glow: number; back?: number; swung?: number };
  /** Window of real space in the void: everything within `theta` of `dir` is real. π = all real. */
  cap: { dir: V3; theta: number; rim: number; seed: number };
  points: { front: number; behind: number }; // the two lights in the void
  voidLight: number; // 0 = sun lighting, 1 = the void's fluorescent light
  speed: number; // units/s for dust and streaks
  travel: number; // distance, drives dust positions
  planet: { dir: V3; theta: number; spin: number; axis: V3 }; // spin: radians round the orbit, about axis
  sky: { x: number; y: number; travel: number }; // parallax drivers
  title: number; // title text opacity
  warp: number; // the ship's switchover: 0 = battle, 1 = warp (guns in, flaps up, iris open)
  burn: number; // afterburner 0…1 (boost; leaving for the warp)
  throttle: number; // how hard the drives push, 0…1
  /** The mission and how far between its last two ticks we are; null when there is none to see. */
  level: { m: Mission; a: number; d: number; push: Push | null;
    /** where the ship is beside the rail, and where in the picture; how far you look to the left of where the rail heads */
    x: number; y: number; pic: number; look: number;
    /** a barrel roll drags the barrels off their line, by this per unit ahead (sim/mission/attitude.ts, wring) */ wr: [number, number] } | null;
  turn: number; // how far you have turned since the drop (to the left): sky, planet and sun stay where they are
  inside: number; // a roof overhead: no sun
  /** The way down to the planet (systems/air): k = 0 in space … 1 close over the water; dist = metres flown since it began;
   *  back = from the picture's −z to the direction of flight, round y (π: you look straight back). null: no air. */
  air: { k: number; dist: number; back: number } | null;
  fade: number; hurt: number; ab: number; // black, red at the edges, colour split
  wake: [number, number, number]; // where the exhaust goes in the world: back (+z), slanted by sideways speed
}

export function base(): View {
  return {
    scene: "training", frame: 0, t: 0, phase: "",
    cam: { ...chaseRest(0, 0), roll: 0, fov: T.fovBase },
    ship: { pos: [0, 0, 0], pitch: 0, yaw: 0, roll: 0, glow: 1.6, back: 0, swung: 0 },
    cap: { dir: [0, 0, -1], theta: Math.PI, rim: 0, seed: 0 },
    points: { front: 0, behind: 0 },
    voidLight: 0,
    speed: T.cruiseSpeed, travel: 0,
    planet: planetFrom(0, 0),
    sky: { x: 0, y: 0, travel: 0 },
    title: 0,
    warp: 0, burn: 0, throttle: 0.8, wake: [0, 0, 1],
    level: null, air: null, turn: 0, inside: 0, fade: 0, hurt: 0, ab: 0,
  };
}

export function viewOf(w: World, alpha: number, warpVariant: string): View {
  // frame N is the state after N ticks; between ticks we interpolate
  const t = Math.max(0, (w.sceneTick - 1 + alpha) / 120);
  let v: View;
  switch (w.scene) {
    case "title": v = titleView(base(), t); break;
    case "warpout": v = warpOutView(base(), t, warpVariant, w, alpha); break;
    case "warpin": v = warpInView(base(), t, warpVariant, w, alpha); break;
    case "level": v = levelView(base(), w, alpha); break;
    default: v = trainingView(base(), w, alpha);
  }
  if (w.m && w.scene === "warpout") {
    // The place you drop into is there from the first moment the void opens: what eats the void is that place, not an
    // empty sky. You are still coming in fast, and slow down into it.
    const come = 600 * Math.exp(-Math.max(0, t - outTimes(w.tear.seed).openAt) / 0.5);
    const d = lerp(w.m.pd, w.m.d, alpha);
    // On the training ground you come out of its gate: the hole is the gate's ring, seen from where the camera is, and gone once it is through.
    if (w.m.train) {
      const O = outTimes(w.tear.seed);
      if (t >= O.drop) { // from here on you fly; the camera still comes round behind you
        const L = levelView(base(), w, alpha), r = chaseRest(0, 0), C = v.cam, D = L.cam, k = ease(clamp((t - O.drop) / 0.6)); D.pos = C.pos.map((q, i) => q + (D.pos[i] - r.pos[i]) * k) as V3; D.target = C.target.map((q, i) => q + (D.target[i] - r.target[i]) * k) as V3; D.roll = C.roll + D.roll * k; D.fov = C.fov + (D.fov - T.fovBase) * k;
        v = { ...L, phase: v.phase, title: v.title, warp: v.warp, cap: v.cap, points: v.points, voidLight: v.voidLight, burn: Math.max(v.burn, L.burn) };
      }
      const far = TRAIN.d + GATE.z - d + v.cam.pos[2]; v.cap.theta = t < O.openAt ? 0 : far < -2 ? Math.PI : Math.atan2(GATE.R * ease(clamp((t - O.openAt) / 0.3)), far);
      if (v.cap.theta > 0 && t < O.drop) place(v, w.m, alpha, d, 0, 0, 0);
    }
    else if (v.cap.theta > 0) place(v, w.m, alpha, d - come);
  }
  if (w.m?.leave && w.scene === "warpin" && Math.abs(lerp(w.m.pd, w.m.d, alpha) - TRAIN.d - GATE.z) > (v.cam.pos[2] - 1.5) * Math.abs(Math.cos(w.m.look))) v.cap.theta = 0; // through the gate: you are in the warp as soon as the camera is
  if (w.m?.train && w.scene === "warpin") { // the camera was where flying had it: from there it goes over, not in a jump
    const k = 1 - ease(clamp(t / 0.8)); if (k > 0) { const L = levelView(base(), w, 1).cam, O = warpInView(base(), 0, warpVariant, w, 1).cam, C = v.cam; C.pos = C.pos.map((q, i) => q + (L.pos[i] - O.pos[i]) * k) as V3; C.target = C.target.map((q, i) => q + (L.target[i] - O.target[i]) * k) as V3; C.roll += (L.roll - O.roll) * k; C.fov += (L.fov - O.fov) * k; }
  }
  if (w.m && w.scene === "warpin" && v.cap.theta > 0) place(v, w.m, alpha, lerp(w.m.pd, w.m.d, alpha), w.m.look, w.ship.x); // and it stays until it is eaten
  v.scene = w.scene;
  v.frame = w.sceneTick;
  v.t = w.sceneTick === 0 ? 0 : t;
  return v;
}

/** Where in the level you are, and what that does to the sky. */
function place(v: View, m: Mission, a: number, d: number, look = lookAt(d), x = v.ship.pos[0], y = v.ship.pos[1]) {
  v.level = { m, a, d, push: null, x, y, pic: v.ship.pos[0], look, wr: [0, 0] }; v.inside = insideAt(d); v.turn = headingAt(d) + look - START;
  // the planet stands in the world: its direction, seen from here, in the sky's own frame
  const f = frameAt(d), px = PLANET.x - f.x, py = PLANET.y, pz = PLANET.z - f.z, D = Math.hypot(px, py, pz), c = Math.cos(START), s = Math.sin(START);
  v.planet = { ...v.planet, dir: [(px * c - pz * s) / D, py / D, (px * s + pz * c) / D], theta: Math.asin(PLANET.r / D) };
}

function levelView(v: View, w: World, a: number): View {
  const m = w.m!, s = w.ship;
  trainingView(v, w, a);
  const d = lerp(m.pd, m.d, a), T = (m.t - 1 + a) / 120;
  const X = lerp(s.px, s.x, a), Y = lerp(s.py, s.y, a), look = lerp(m.plook, m.look, a);
  place(v, m, a, d, look, X, Y);
  v.phase = m.mode === 1 ? "lost" : m.mode === 2 ? `reactor ${m.boss.phase}` : m.mode === 6 ? "training" : m.mode === 3 ? "escape" : m.mode === 4 ? "over the ground" : m.mode === 5 ? (m.dv.phase === 2 ? `hunter ${m.hn.stage}` : `down ${m.dv.phase}/${m.dv.wave}`) : `level ${Math.round(m.d)}`;
  const N = m.nose, lie = { yaw: lerp(N.pyaw, N.yaw, a), pitch: lerp(N.ppitch, N.pitch, a), roll: v.ship.roll };
  v.level!.wr = wring(s.rolling, s.rollT, v.ship.roll);
  v.ship.yaw = lie.yaw; v.ship.pitch = -lie.pitch; // (the ship systems turn it the other way round)
  const A = m.acc.map((q, i) => lerp(m.pacc[i], q, a)); // the acceleration it has, in its own frame
  A[0] -= m.arena ? w.speed * m.wy : w.speed * w.speed * (headingAt(d + 4) - headingAt(d - 4)) / 8; // where the way turns, something has to push it round
  if (m.mode !== 1 && m.mode !== 4) v.level!.push = { move: toShip([A[0], A[1], m.br * (m.mode === 5 ? 0 : 60)], lie), turn: spin(A[2], A[3], A[4], lie) };
  const gun = m.mode === 5 ? clamp((m.shape[2] - 0.75) / 0.25) : 0; // a turret: everything else is off
  const boost = m.mode === 5 ? 0 : m.gl ? clamp((w.speed - 165) / 70) * 0.5 : m.train ? clamp((w.speed - 1.04 * cruise(m)) / (0.35 * cruise(m))) : clamp((w.speed - 66) / 60); // (on the ground you look over the ship at the road: less fire before your eyes)
  v.burn = m.mode === 1 ? 0 : boost;
  v.throttle = (0.75 + 0.25 * boost) * (1 - 0.92 * gun);
  { const q = drift(w), c = Math.cos(look), n = Math.sin(look), V = Math.max(20, Math.hypot(q[0], q[2])); v.wake = [-(q[0] * c + q[2] * n) / V, -q[1] / V, -(q[0] * n - q[2] * c) / V]; }
  v.ship.glow = 1.6 + boost * 2.4;
  // shake: from hits, blasts, the ship coming apart round you
  const k = m.shake * 0.62;
  v.cam.pos = [v.cam.pos[0] + wobble(T * 1.3, 1) * k * 0.6, v.cam.pos[1] + wobble(T * 1.3, 2) * k * 0.6, v.cam.pos[2]];
  v.cam.target = [v.cam.target[0] + wobble(T * 1.3, 4) * k * 2.2 + (m.eye ? lerp(m.eye[5], m.eye[4], a) : lerp(m.aim.pcx, m.aim.cx, a)) * 5, v.cam.target[1] + wobble(T * 1.3, 5) * k * 2.2 + (m.eye ? lerp(m.eye[8], m.eye[7], a) : lerp(m.aim.pcy, m.aim.cy, a)) * camUp(m), v.cam.target[2]];
  v.cam.roll = -(m.eye ? lerp(m.eye[2], m.eye[1], a) : s.roll - (s.rolling ? s.rollDir * turned(s.rollT) * Math.PI * 2 : 0)) * (m.arena ? P.get("fly.horizon") : 0.05) + wobble(T, 3) * k * 0.05;
  if (m.arena) { const q = lerp(m.psway, m.sway, a); v.cam.pos[0] -= q; v.cam.target[0] -= q * 0.8; } // in a turn the ship goes ahead of the camera
  if (m.arena) { // speeding up, the ship draws away; climbing, you look up with it
    const rest = chaseRest(0, Y, true).pos[1], lead = clamp((Math.asin(clamp(s.vy / Math.max(1, w.speed), -1, 1)) - m.tilt) * P.get("fly.sway"), -0.6, 1.4); v.cam.pos[1] = rest - lead + wobble(T * 1.3, 2) * k * 0.6; v.cam.target[1] -= lead * 0.8;
    v.cam.pos[2] += P.get("fly.far") * (clamp((w.speed / cruise(m) - 1), 0, 1.2) * 2.4 - clamp((74 - w.speed) / 42) * m.br * 0.4) + clamp(lerp(m.psurge, m.surge, a) * P.get("fly.surge"), -0.6, 2.6);
    const t = lerp(m.ptilt, m.tilt, a), S = v.ship.pos, c = Math.cos(t), n = Math.sin(t); for (const q of [v.cam.pos, v.cam.target]) { const y = q[1] - S[1], z = q[2] - S[2]; q[1] = S[1] + y * c - z * n; q[2] = S[2] + y * n + z * c; }
  }
  const hq = m.train ? lerp(m.phug, m.hug, a) : 0, hug = hq * hq * (3 - 2 * hq), fast = clamp((w.speed - 60) / 180);
  if (hug) { // on the ground: closer behind it and higher over it, looking down a little, so that the road lies open before you
    const S = v.ship.pos, C = v.cam.pos, up = P.get("glide.up") * hug; C[2] = S[2] + (C[2] - S[2]) * lerp(1, P.get("glide.far") * (1 - 0.22 * fast), hug); C[1] += up; v.cam.target[1] -= up * P.get("glide.down");
    v.cam.roll = lerp(v.cam.roll, lerp(m.pcant, m.cant, a) * 0.85 - m.lean * 0.14 + wobble(T, 3) * k * 0.05, hug);
  }
  if (m.train && m.gl !== 2) { // the camera stays out of the ground, too
    const c = Math.cos(look), n = Math.sin(look), C = v.cam.pos, up = groundAt(X + (C[0] - v.ship.pos[0]) * c + C[2] * n, d - TRAIN.d + (C[0] - v.ship.pos[0]) * n - C[2] * c) + 2.6; if (C[1] < up) { v.cam.target[1] += (up - C[1]) * 0.5; C[1] = up; }
    if (m.co && m.co.duct >= 0) { const Z = d - TRAIN.d, dx = C[0] - v.ship.pos[0], q = inDuct(m, X + dx * c + C[2] * n, C[1], Z + dx * n - C[2] * c), x = q[0] - X, z = q[2] - Z; C[0] = v.ship.pos[0] + x * c + z * n; C[2] = x * n - z * c; v.cam.target[1] += (q[1] - C[1]) * 0.5; C[1] = q[1]; } // (and within the walls of a duct)
  }
  if (m.mode !== 5) v.cam.fov += lerp(m.train ? fast * P.get("glide.wide") : clamp((w.speed - 115) / 70) * 14, fast * P.get("glide.wide"), hug);
  if (m.mode === 5) {
    // it flies on down, and you look back over it: from just above its nose, so that it lies low in the picture, always in the middle
    v.ship.back = -look; const k = v.ship.swung = swung(m, a), S = v.ship.pos, C = v.cam.pos, near = (i: 0 | 1, o: number) => S[i] + o + (C[i] - S[i] - (i ? P.get("cam.height") : 0)) * 0.2;
    v.cam.pos = [lerp(C[0], near(0, 0), k), lerp(C[1], near(1, 1.9), k), lerp(C[2], 2.5, k)];
    v.cam.target = [lerp(v.cam.target[0], S[0], k), lerp(v.cam.target[1], S[1] + 1.9 + lerp(m.aim.pcy, m.aim.cy, a) * 16, k), -40];
  }
  if (!m.route && (m.mode === 4 || m.mode === 5)) v.air = { k: lerp(m.dv.pk, m.dv.k, a), dist: d - EXIT, back: -look };
  const hit = m.mode !== 4 ? m.red / 42 : 0; // only what went through to the hull
  v.hurt = Math.min(0.9, hit * 0.5) + (m.mode === 1 ? 0.6 : 0) + (m.hull < 0.31 && m.mode !== 4 ? 0.22 + 0.1 * Math.sin(T * 7) : 0);
  v.ab = Math.min(1, Math.max(0, m.shake - 0.25) * 0.5); // only when something really hits: the picture stays sharp
  if (leaps(m) && m.sp) after(v, m, a, T);
  if (m.mode === 4) v.fade = m.route === 2 ? 0 : clamp((m.mt / 120 - END.all + 1.2) / 1);
  else if (m.mode === 1) v.fade = clamp((m.mt / 120 - (m.train ? 1.2 : 1.75)) / (m.train ? 0.3 : 0.45));
  else if (m.deaths > 0 && m.mt < 50 && m.mode !== 4 && m.inv > 0) v.fade = 1 - clamp((m.mt + a) / 45);
  return v;
}
/** Through the tear the saucer left. While you fly at it the picture is the level's; once the camera is through, there is nothing but the
 *  warp round you, and while the result is read it comes round to the title's view, which goes on from there. */
function after(v: View, m: Mission, a: number, T: number) {
  const far = m.sp!.jd - v.level!.d, back = v.cam.pos[2]; v.points = { front: 1, behind: 0.3 }; v.voidLight = clamp(1 - (far + back) / 120); v.burn = m.mode === 4 ? 1 - ease(clamp(m.mt / 120 / 1.5)) : 1; v.warp = Math.max(v.warp, 0);
  if (m.mode !== 4 || far + back > 1.5) return;
  const t = (m.mt - 1 + a) / 120, k = ease(clamp((t - END.all + 3.4) / 3.2)), up = ease(clamp((t - 0.5) / 2.6)) * (1 - k), q = titleView(base(), 0), C = v.cam, mix = (x: V3, y: V3) => x.map((c, i) => c + (y[i] - c) * k) as V3; void T;
  // (while the result is read the ship flies over it)
  C.target = [C.target[0], C.target[1] - up * 0.42 * Math.abs(C.target[2] - C.pos[2]), C.target[2]];
  v.cam = { pos: mix(C.pos, q.cam.pos), target: mix(C.target, q.cam.target), roll: C.roll + (q.cam.roll - C.roll) * k, fov: C.fov + (q.cam.fov - C.fov) * k };
  v.ship = { ...v.ship, pos: mix(v.ship.pos, q.ship.pos), pitch: v.ship.pitch * (1 - k), yaw: v.ship.yaw * (1 - k), roll: v.ship.roll * (1 - k), glow: v.ship.glow + (q.ship.glow - v.ship.glow) * k }; v.throttle += (q.throttle - v.throttle) * k; v.speed *= 1 - k;
  v.cap = { ...q.cap }; v.voidLight = 1; v.level = null; v.inside = 0;
}
const ease = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

function trainingView(v: View, w: World, a: number): View {
  const s = w.ship, c = w.cam;
  const x = w.m?.arena ? 0 : lerp(s.px, s.x, a), y = lerp(s.py, s.y, a); // (flying freely, the picture goes with the ship)
  v.phase = "free flight";
  v.ship.pos = [x, y, 0];
  v.ship.roll = lerpAngle(s.proll, s.roll, a);
  v.ship.pitch = lerp(s.ppitch, s.pitch, a);
  const boostF = clamp((w.speed - T.cruiseSpeed) / (T.boostSpeed - T.cruiseSpeed));
  v.ship.glow = 1.6 + boostF * 2.4;
  v.burn = boostF;
  v.throttle = 0.8 + 0.2 * boostF;
  // the gas stays where the ship was: sideways speed against forward speed slants the trail
  v.wake = [-s.vx / w.speed, -s.vy / w.speed, 1];
  v.cam.pos = [...keepIn(x, y, lerp(c.px, c.x, a), lerp(c.py, c.y, a)), lerp(c.pz, c.z, a)];
  v.cam.target = chaseRest(x, y, w.m?.arena === 1).target;
  v.cam.fov = lerp(c.pfov, c.fov, a);
  v.warp = lerp(w.pfold, w.fold, a);
  v.sky = { x: v.cam.pos[0], y: v.cam.pos[1] - P.get("cam.height"), travel: 0 };
  physics(v, w, a);
  return v;
}
