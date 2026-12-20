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

import * as P from "../core/params.ts";

P.group("warp", "Warp timing", [
  { id: "warp.hold", label: "Point ahead, before the tear", min: 0.2, max: 2, step: 0.05, def: 0.6, unit: "s" },
  { id: "warp.rip1", label: "First rip: size", min: 0.01, max: 0.5, step: 0.005, def: 0.09, unit: "rad" },
  { id: "warp.contract", label: "First rip: pulls back by", min: 0, max: 0.9, step: 0.05, def: 0.45 },
  { id: "warp.gap", label: "First rip → full tear", min: 0.1, max: 2, step: 0.05, def: 0.45, unit: "s" },
  { id: "warp.open", label: "Full tear opens over you", min: 0.2, max: 2.5, step: 0.05, def: 0.8, unit: "s" },
  { id: "warp.close", label: "Void swallows you (in)", min: 0.2, max: 2.5, step: 0.05, def: 0.8, unit: "s" },
  { id: "warp.collapse", label: "Space shrinks behind you (in)", min: 0.3, max: 3, step: 0.05, def: 1.2, unit: "s" },
]);
P.group("planet", "Planet approach", [
  { id: "planet.drop", label: "Distance at the drop", min: 1, max: 200, step: 1, def: 12, unit: "radii" },
  { id: "planet.tau", label: "Braking time constant", min: 0.04, max: 1.5, step: 0.01, def: 0.18, unit: "s" },
  { id: "planet.alt", label: "Orbit altitude", min: 0.01, max: 0.5, step: 0.005, def: 0.05, unit: "radii" },
  { id: "planet.shake", label: "Shake from braking", min: 0, max: 1, step: 0.05, def: 0.5 },
]);

export const PASS_END = 0.8; // ship has passed the camera
export const FLIP_END = 1.1; // camera is behind the ship
const SETTLE = 0.9; // camera eases into the chase position after the drop

/** Warp out, in seconds. The drop is when the tear has passed over you. */
export function outTimes() {
  const openAt = FLIP_END + P.get("warp.hold");
  const ripAt = openAt + P.get("warp.gap");
  const drop = ripAt + P.get("warp.open");
  const end = drop + 0.1 + SETTLE;
  return {
    phases: { pass: [0, PASS_END], flip: [PASS_END, FLIP_END], hold: [FLIP_END, openAt], rip: [openAt, ripAt], tear: [ripAt, drop], settle: [drop + 0.1, end] } as Record<string, [number, number]>,
    openAt, ripAt, drop, end,
  };
}

// ── the tear: the window of real space you drop through (angular radius r) ──
// First rip: a damped spring kicked to "rip1", then pulled back to rip1·(1 − contract):
//     r'' = −K (r − target) − C r'
// Full tear: the edge gives and it runs away until it is all of space:
//     dr/dt = g r,   g chosen so r reaches π at the drop.
export interface Tear { r: number; pr: number; v: number; g: number }
export const noTear = (): Tear => ({ r: 0, pr: 0, v: 0, g: 0 });
const K = 420, C = 2 * 0.35 * Math.sqrt(420); // stiff, underdamped: it shudders as it pulls back

export function tearStep(tr: Tear, t: number, dt: number) {
  const O = outTimes();
  tr.pr = tr.r;
  if (t < O.openAt) { tr.r = tr.v = tr.g = 0; return; }
  if (t >= O.drop) { tr.r = Math.PI; return; }
  if (t < O.ripAt) {
    const rip = P.get("warp.rip1");
    const target = t - O.openAt < 0.07 ? rip : rip * (1 - P.get("warp.contract"));
    if (tr.r === 0) tr.r = 0.003;
    tr.v += (-K * (tr.r - target) - C * tr.v) * dt;
    tr.r = Math.max(0.002, tr.r + tr.v * dt);
    return;
  }
  if (tr.g === 0) tr.g = Math.log(Math.PI / Math.max(tr.r, 0.002)) / Math.max(0.05, O.drop - t);
  tr.r = Math.min(Math.PI, tr.r * Math.exp(tr.g * dt));
}

/** Warp in, in seconds. */
export function inTimes() {
  const c0 = 0.7, c1 = c0 + P.get("warp.close"), col = c1 + P.get("warp.collapse");
  const turn0 = c1 + 0.1, turn1 = turn0 + 0.9;
  const end = Math.max(col + 0.3, turn1 + 1.1);
  return {
    phases: { center: [0, 0.5], accel: [0, c1], close: [c0, c1], collapse: [c1, col], turn: [turn0, turn1], settle: [turn1, end] } as Record<string, [number, number]>,
    c0, c1, col, turn0, turn1, end,
  };
}

P.setSceneLength("warpout", () => outTimes().end);
P.setSceneLength("warpin", () => inTimes().end);

export const PLANET_R = 20000; // world units per planet radius (dust, orbit spin)
export const WARP_VIS = 9000; // fastest the dust streaks are drawn (units/s)
export const WARP_ACCEL_TAU = 0.2; // warp in: speed grows e-fold every 0.2 s
export const ORBIT_SIDE = 0.3; // planet centre sits this far (rad) right of straight down

export interface Approach { L: number; pL: number; v: number }
export const settled = (): Approach => ({ L: 0, pL: 0, v: 0 });

/** Arriving: coast at warp speed until the drop, then brake (exact step of the ODE). */
export function approachStep(ap: Approach, sceneT: number, dt: number) {
  ap.pL = ap.L;
  if (sceneT < outTimes().drop) {
    ap.L -= ap.v * dt;
    return;
  }
  const tau = P.get("planet.tau");
  const k = Math.exp(-dt / tau);
  ap.L -= ap.v * tau * (1 - k);
  ap.v *= k;
}

/** Start of a warp out: placed so that L = drop at the moment of the drop. */
export function approachStart(): Approach {
  const drop = P.get("planet.drop"), tau = P.get("planet.tau");
  const v = drop / tau;
  const L = drop + v * outTimes().drop;
  return { L, pL: L, v };
}

/** Extra speed from the approach, for dust streaks (units/s, capped for the eye). */
export const approachSpeed = (ap: Approach) => Math.min(ap.v * PLANET_R, WARP_VIS);
