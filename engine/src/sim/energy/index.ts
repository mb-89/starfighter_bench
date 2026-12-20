// sim/energy — the power triangle and the energy rules (DESIGN.md, "The power triangle",
// "Energy rules"). Plain JSON state, stepped by the sim at 120 Hz.
//
// The split `pt` is a point in a ternary plot: [drives, shields, weapons], summing to 1,
// no axis above CAP (0.8) except at a tip (1.0, only where the level allows it).
// Each bar keeps its RELATIVE charge (0…1) when the split changes; recharge is a fixed
// ABSOLUTE rate, so a bar with a small share refills fast relative to its size: flicking
// pays ("free energy", intended).
//
// Interface: newEnergy(), powerStep() (the power button), energyStep() (recharge and
// drain), share()/over(), takeHit(), payDrone(). Nothing here knows about enemies.

export const DRIVES = 0, SHIELDS = 1, WEAPONS = 2;
export type Split = [number, number, number];

export const CAP = 0.8; // no axis above this, except a tip
export const OVER = 0.7; // above this an axis is in overload and behaves differently
export const FULL = 100; // absolute capacity of a bar at share 1
const TAP = 30; // ticks: a shorter press of the power button is a tap
const STEER = 40; // ticks: holding longer, steering moves the point
const STEER_RATE = 0.9; // ternary units per second

/** Recharge (drives, shields) and cooling (weapons), absolute units per second. */
export const RATE = { drives: 10, shields: 6.5, cool: 17 };

export interface Energy {
  pt: Split;
  last: Split; // a tap flicks between the centre and this
  back: Split; // a corner flick returns here
  corner: number; // -1, or the corner we flicked to
  hold: number; // ticks the power button has been held (0 = up)
  used: boolean; // this hold already did something (corner or steering)
  /** Relative bars, 0…1: drives = boost charge, shields = shield charge, weapons = heat. */
  bar: Split;
  locked: boolean; // overheated: the guns wait until the heat is gone
  shown: number; // ticks left to show the point and its lines
  tip: number; // -1, or the axis at 100 %
}

const CENTRE: Split = [1 / 3, 1 / 3, 1 / 3];
export const newEnergy = (): Energy => ({
  pt: [...CENTRE], last: [...CENTRE], back: [...CENTRE], corner: -1, hold: 0, used: false,
  bar: [1, 1, 0], locked: false, shown: 0, tip: -1,
});

export const share = (e: Energy, i: number) => e.pt[i];
export const over = (e: Energy, i: number) => e.pt[i] > OVER;
const cap = (e: Energy, i: number) => e.pt[i] * FULL;
const near = (a: Split, b: Split) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 0.03;

/** The corner point for axis i: 80 %, or the tip (100 %) where the level allows it. */
export function corner(i: number, tip: boolean): Split {
  const p: Split = tip ? [0, 0, 0] : [0.1, 0.1, 0.1];
  p[i] = tip ? 1 : CAP;
  return p;
}

/** Clamp a split into the triangle with its corners cut at CAP. */
export function fix(p: Split): Split {
  const q = p.map((x) => Math.max(0, x)) as Split;
  let s = q[0] + q[1] + q[2] || 1;
  for (let i = 0; i < 3; i++) q[i] /= s;
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 3; i++) {
      if (q[i] <= CAP) continue;
      const ex = q[i] - CAP, j = (i + 1) % 3, l = (i + 2) % 3, rest = q[j] + q[l];
      q[i] = CAP;
      if (rest < 1e-6) { q[j] += ex / 2; q[l] += ex / 2; } else { q[j] += ex * q[j] / rest; q[l] += ex * q[l] / rest; }
    }
  }
  s = q[0] + q[1] + q[2];
  for (let i = 0; i < 3; i++) q[i] = Math.round((q[i] / s) * 1e6) / 1e6;
  return q;
}

/** The ternary plot in 2D: weapons at the top, shields bottom left, drives bottom right. */
export const CORNERS_2D: [number, number][] = [[0.866, -0.5], [-0.866, -0.5], [0, 1]];
export function to2d(p: Split): [number, number] {
  return [p[0] * 0.866 - p[1] * 0.866, -0.5 * p[0] - 0.5 * p[1] + p[2]];
}
export function from2d(x: number, y: number): Split {
  const w = (y + 0.5) / 1.5;
  const d = (1 - w + x / 0.866) / 2, s = (1 - w - x / 0.866) / 2;
  return [d, s, w];
}

function setPt(e: Energy, p: Split) {
  e.pt = p;
  e.shown = 150;
  e.tip = p[0] === 1 ? 0 : p[1] === 1 ? 1 : p[2] === 1 ? 2 : -1;
}

export interface PowerIn {
  power: boolean;
  /** presses (edges) of fire, boost, shield this tick: [drives(boost), shields, weapons(fire)] */
  press: [boolean, boolean, boolean];
  mx: number; my: number; // steering, −1…1
  tipAxis: number; // the axis that may go to 100 % here, or −1
}

/**
 * The power button. Tap: centre ↔ last point. Hold + boost / shield / fire: flick to that
 * corner; the same again flicks back. Hold longer: steering moves the point.
 * Returns true while the power button is held: the other buttons then select, not act,
 * and steering does not steer the ship.
 */
export function powerStep(e: Energy, i: PowerIn, dt: number): boolean {
  if (e.shown > 0) e.shown--;
  // a tip ends where the level no longer allows it: back to the 80 % corner
  if (e.tip >= 0 && e.tip !== i.tipAxis) setPt(e, corner(e.tip, false));
  if (!i.power) {
    if (e.hold > 0 && !e.used && e.hold < TAP) {
      if (near(e.pt, CENTRE)) { if (!near(e.last, CENTRE)) setPt(e, [...e.last]); }
      else { e.last = [...e.pt]; setPt(e, [...CENTRE]); }
      e.corner = -1;
    }
    e.hold = 0;
    e.used = false;
    return false;
  }
  e.hold++;
  e.shown = 150;
  for (let c = 0; c < 3; c++) {
    if (!i.press[c]) continue;
    e.used = true;
    if (e.corner === c) { setPt(e, [...e.back]); e.corner = -1; }
    else {
      if (e.corner < 0) e.back = [...e.pt];
      setPt(e, corner(c, i.tipAxis === c));
      e.corner = c;
    }
  }
  if (e.hold > STEER && (i.mx || i.my)) {
    e.used = true;
    e.corner = -1;
    const [x, y] = to2d(e.pt);
    setPt(e, fix(from2d(x + i.mx * STEER_RATE * dt, y - i.my * STEER_RATE * dt)));
  }
  return true;
}

/** Recharge and drain, one tick. `boosting`: the drives spend boost energy. */
export function energyStep(e: Energy, boosting: boolean, dt: number) {
  const cd = cap(e, DRIVES), cs = cap(e, SHIELDS), cw = cap(e, WEAPONS);
  if (cd > 0) e.bar[0] = Math.min(1, Math.max(0, e.bar[0] + ((boosting ? -30 * (over(e, DRIVES) ? 0.5 : 1) : RATE.drives) * dt) / cd));
  if (cs > 0) e.bar[1] = Math.min(1, e.bar[1] + (RATE.shields * dt) / cs);
  if (cw > 0) e.bar[2] = Math.max(0, e.bar[2] - (RATE.cool * dt) / cw);
  if (e.locked && e.bar[2] <= 0.02) e.locked = false;
}

/** Can the drives boost now? */
export const canBoost = (e: Energy) => e.pt[DRIVES] > 0 && e.bar[0] > 0.01;

/** Add heat for a volley (absolute units). Overheating locks the guns. */
export function addHeat(e: Energy, h: number) {
  const cw = cap(e, WEAPONS);
  if (cw <= 0) return;
  e.bar[2] = Math.min(1, e.bar[2] + h / cw);
  if (e.bar[2] >= 1) e.locked = true;
}

/** Shield charge in absolute units. */
export const shieldAbs = (e: Energy) => e.bar[1] * cap(e, SHIELDS);
export function spendShield(e: Energy, abs: number) {
  const cs = cap(e, SHIELDS);
  if (cs > 0) e.bar[1] = Math.max(0, e.bar[1] - abs / cs);
}

/** Kinds of hit: small arms, charged (polarity 1 or 2), heavy (rams, boss guns). */
export const SMALL = 0, BLUE = 1, VIOLET = 2, HEAVY = 3;

/**
 * A hit on the ship. Returns the damage that got through to the hull.
 * Shields above 70 %: immune to small arms. Charged shots: matching polarity
 * recharges the shield, the wrong one does double damage.
 */
export function takeHit(e: Energy, dmg: number, kind: number, polarity: number): number {
  const cs = cap(e, SHIELDS);
  if (kind === BLUE || kind === VIOLET) {
    if (cs > 0 && polarity === kind) { e.bar[1] = Math.min(1, e.bar[1] + dmg / cs); return 0; }
    dmg *= 2;
  } else if (kind === SMALL && over(e, SHIELDS)) {
    return 0;
  }
  // the shield stops at most half of a heavy blow
  const stop = Math.min(shieldAbs(e), kind === HEAVY ? dmg * 0.5 : dmg);
  spendShield(e, stop);
  return dmg - stop;
}

/** A salvage drone comes back: `abs` energy, split by the point it was launched with. */
export function payDrone(e: Energy, abs: number, split: Split) {
  const cd = cap(e, DRIVES), cs = cap(e, SHIELDS), cw = cap(e, WEAPONS);
  if (cd > 0) e.bar[0] = Math.min(1, e.bar[0] + (abs * split[0]) / cd);
  if (cs > 0) e.bar[1] = Math.min(1, e.bar[1] + (abs * split[1]) / cs);
  if (cw > 0) e.bar[2] = Math.max(0, e.bar[2] - (abs * split[2]) / cw);
}
