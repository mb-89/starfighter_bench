// sim/warp.ts — the warp's numbers and the physics around it.
//
// Rule (owner, 2026-12-20): what can be simulated is simulated, with equations,
// and tuned by their parameters. Want something unrealistic? Put unrealistic
// parameters in the equation. Only what is not physics (the void's window, the
// camera's direction) is a timeline.
//
// The planet approach: you drop out of warp flying straight at the point where
// a low orbit begins, distance L (in planet radii), speed v, and brake:
//     dv/dt = -v / tau      dL/dt = -v
// v at the drop is drop / tau, so L reaches 0 exactly. The braking carries on
// after you take control. The planet's size and place on screen follow from L.

import type { Mission } from "./mission/types.ts";
import { leaps } from "./mission/saucer.ts";
import * as P from "../core/params.ts";

P.group("warp", "Warp timing", [
  { id: "warp.hold", label: "Point ahead, before it opens", min: 0.2, max: 2, step: 0.05, def: 0.6, unit: "s" },
  { id: "warp.rip1", label: "First rip: size", min: 0.01, max: 0.5, step: 0.005, def: 0.09, unit: "rad" },
  { id: "warp.contract", label: "First rip: pulls back by", min: 0, max: 0.9, step: 0.05, def: 0.05 },
  { id: "warp.gap", label: "First rip → full opening", min: 0.1, max: 2, step: 0.05, def: 0.6, unit: "s" },
  { id: "warp.open", label: "Opens fully, wraps round you", min: 0.2, max: 2.5, step: 0.05, def: 1.7, unit: "s" },
  { id: "warp.grow", label: "Growth: steady ↔ runs away at the end", min: 0, max: 1, step: 0.05, def: 0.8 },
  { id: "warp.vary", label: "Variation per warp", min: 0, max: 0.5, step: 0.05, def: 0.15 },
  { id: "warp.switch", label: "Switchover: guns and flaps in / out", min: 0.3, max: 4, step: 0.05, def: 1.5, unit: "s" },
  { id: "warp.slow", label: "After the drop: slow down first for", min: 0, max: 2, step: 0.05, def: 0.4, unit: "s" },
]);
P.group("planet", "Planet approach", [
  { id: "planet.drop", label: "Distance at the drop", min: 2, max: 200, step: 1, def: 15, unit: "radii" },
  { id: "planet.tau", label: "Braking time constant", min: 0.04, max: 1.5, step: 0.01, def: 0.13, unit: "s" },
  { id: "planet.alt", label: "Orbit altitude (air ends at 0.006)", min: 0.01, max: 0.5, step: 0.005, def: 0.04, unit: "radii" },
  { id: "planet.shake", label: "Shake from braking", min: 0, max: 1, step: 0.05, def: 0.5 },
]);

export const LAUNCH_END = 0.6; // the ship lights up; then it holds on the point ahead
const SETTLE = 0.9; // camera eases into the chase position after the drop

/** Warp out, in seconds. The drop is when the opening has passed over you. */
export function outTimes(seed = 0) {
  const openAt = LAUNCH_END + P.get("warp.hold");
  const { ripAt, full: drop } = openTimes(openAt, seed);
  const end = drop + 0.1 + SETTLE;
  return {
    phases: { launch: [0, LAUNCH_END], hold: [LAUNCH_END, openAt], rip: [openAt, ripAt], open: [ripAt, drop], settle: [drop + 0.1, end] } as Record<string, [number, number]>,
    openAt, ripAt, drop, end,
  };
}

// ── the opening: one process for both directions ──
// Leaving the warp, real space opens in the void ahead; entering it, the void opens in
// real space ahead. Either way a window of angular radius r grows from a point to all of
// space (π), wrapping round you:
//   First rip: a damped spring kicked to "rip1", then pulled back to rip1·(1 − contract):
//       r'' = −K (r − target) − C r'
//   Full opening: the edge gives and it runs away until it is all of space:
//       dr/dt = g r^k,   g chosen so r reaches π at the end (k = 0 steady, 1 exponential).
// Every warp gets a small seeded variation (size, timing, the edge's shape).
export interface Tear { r: number; pr: number; v: number; g: number; seed: number }
export const noTear = (seed = 0): Tear => ({ r: 0, pr: 0, v: 0, g: 0, seed });
const K = 420, C = 2 * 0.35 * Math.sqrt(420); // stiff, underdamped: it shudders as it pulls back

/** A number in [-1, 1] that is the same for the same warp. */
export const jitter = (seed: number, salt: number) => {
  let x = (seed * 2654435761 + salt * 40503) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 2246822507) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 3266489909) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 2147483648 - 1;
};

/** The opening's times in a scene, with this warp's variation. */
export function openTimes(start: number, seed: number) {
  const vary = P.get("warp.vary");
  const ripAt = start + P.get("warp.gap") * (1 + vary * jitter(seed, 1));
  const full = ripAt + P.get("warp.open") * (1 + vary * 0.6 * jitter(seed, 2));
  return { start, ripAt, full };
}

export function tearStep(tr: Tear, t: number, dt: number, start: number) {
  const O = openTimes(start, tr.seed);
  tr.pr = tr.r;
  if (t < O.start) { tr.r = tr.v = tr.g = 0; return; }
  if (t >= O.full) { tr.r = Math.PI; return; }
  if (t < O.ripAt) {
    const rip = P.get("warp.rip1") * (1 + P.get("warp.vary") * 1.5 * jitter(tr.seed, 3));
    const target = t - O.start < 0.07 ? rip : rip * (1 - P.get("warp.contract"));
    if (tr.r === 0) tr.r = 0.003;
    tr.v += (-K * (tr.r - target) - C * tr.v) * dt;
    tr.r = Math.max(0.002, tr.r + tr.v * dt);
    return;
  }
  // exact steps: for k < 1, r^(1−k) grows by the same amount every second
  const k = P.get("warp.grow"), left = Math.max(0.05, O.full - t), r0 = Math.max(tr.r, 0.002);
  if (k > 0.98) {
    if (tr.g === 0) tr.g = Math.log(Math.PI / r0) / left;
    tr.r = Math.min(Math.PI, r0 * Math.exp(tr.g * dt));
  } else {
    if (tr.g === 0) tr.g = (Math.PI ** (1 - k) - r0 ** (1 - k)) / left;
    tr.r = Math.min(Math.PI, (r0 ** (1 - k) + tr.g * dt) ** (1 / (1 - k)));
  }
}

/** The ship's switchover (0 = battle … 1 = warp), one tick: before a warp it folds up while still
 *  in real space; after the drop it first slows down, then unfolds. */
export function foldStep(w: { fold: number; pfold: number; scene: string; m?: Mission | null }, sceneT: number, seed: number) {
  w.pfold = w.fold;
  const target = w.scene === "level" && leaps(w.m) ? 1 : w.scene === "training" || w.scene === "level" ? 0 : w.scene === "warpout" && sceneT >= outTimes(seed).drop + P.get("warp.slow") ? 0 : 1;
  const d = 1 / (120 * P.get("warp.switch"));
  w.fold = target > w.fold ? Math.min(target, w.fold + d) : Math.max(target, w.fold - d);
}

/** Warp in, in seconds: the ship folds up first ("fold"), then the same opening, the void's this time. */
export function inTimes(seed = 0) {
  const go = P.get("warp.switch"); // folded up: now it accelerates
  const c0 = go + 0.15; // at once, so there is still a world to eat
  const { ripAt, full } = openTimes(c0, seed);
  // the camera keeps behind the ship until the void is all round you, then turns ("swing")
  const turn0 = full, turn1 = full + 0.75;
  const end = Math.max(full + 0.3, turn1 + 0.6);
  return {
    phases: { fold: [0, go], accel: [go, ripAt], rip: [c0, ripAt], open: [ripAt, full], turn: [turn0, turn1], settle: [turn1, end] } as Record<string, [number, number]>,
    go, c0, ripAt, full, turn0, turn1, end,
  };
}

// a scene's length can depend on its warp's seed, so the sim passes the world's
P.setSceneLength("warpout", (seed?: number) => outTimes(seed).end);
P.setSceneLength("warpin", (seed?: number) => inTimes(seed).end);

export const PLANET_R = 20000; // world units per planet radius (dust, orbit spin)
export const WARP_VIS = 9000; // fastest the dust streaks are drawn (units/s)
export const WARP_ACCEL_TAU = 0.34; // warp in: speed grows e-fold every 0.34 s
export const ORBIT_SIDE = 0.3; // in orbit, the planet centre sits this far (rad) right of straight down
export interface Approach { L: number; pL: number; v: number }
export const settled = (): Approach => ({ L: 0, pL: 0, v: 0 });

/** Arriving: coast at warp speed until the drop, then brake (exact step of the ODE). */
export function approachStep(ap: Approach, sceneT: number, dt: number, seed = 0) {
  ap.pL = ap.L;
  // coast at warp speed up to the drop (exactly, even when it falls inside this tick), then brake
  const coast = Math.min(dt, Math.max(0, outTimes(seed).drop - sceneT));
  ap.L -= ap.v * coast;
  const bt = dt - coast;
  if (bt <= 0) return;
  const tau = P.get("planet.tau");
  const k = Math.exp(-bt / tau);
  ap.L -= ap.v * tau * (1 - k);
  ap.v *= k;
}

/** Start of a warp out: placed so that L = drop at the moment of the drop. */
export function approachStart(seed = 0): Approach {
  const drop = P.get("planet.drop"), tau = P.get("planet.tau");
  const v = drop / tau;
  const L = drop + v * outTimes(seed).drop;
  return { L, pL: L, v };
}

/** Extra speed from the approach, for dust streaks (units/s, capped for the eye). */
export const approachSpeed = (ap: Approach) => Math.min(ap.v * PLANET_R, WARP_VIS);
