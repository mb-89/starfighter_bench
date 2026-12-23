// weak.ts — the weak points of the ships between a fighter and a cruiser. In the hull sit drums with an armoured panel over
// them (hatch); under each lies the ship's heart (vital). A steady stream of rounds takes a panel off; then the heart is
// bare, the guns help you onto it, missiles can lock it, and when it goes the whole ship goes. Rail and missiles on the
// hull work as ever: this is the way for the guns alone, for who holds the aim.
// A hatch and its heart follow each other in the list of enemies; `mi` says which of the ship's places they have.
// hatch.n: 1 once it has come off (`shot`: when); vital.s: 1 while it is covered (`shot`: when it was bared; what tore the panel off does not reach the heart).
import type { World } from "../world.ts";
import { type Mission, type Enemy, K, F } from "./types.ts";
import { emit } from "./util.ts";
import { foe } from "./foes.ts";
import { lie } from "./lie.ts";

type V = [number, number, number];
/** Where they sit, in the ship's own frame and in world units (x right, y up, z towards its stern), which way they look,
 *  and how large they are across the drum's radius. */
export const WEAK: Record<number, { at: V; n: V; r: number }[]> = {
  // two in the trench of each flank: you pass a frigate on one side
  [K.frigate]: [{ at: [9.2, 0, 44], n: [0.98, 0, 0.2], r: 3.6 }, { at: [9.2, 0, -8], n: [0.98, 0, 0.2], r: 3.6 }, { at: [-9.2, 0, 44], n: [-0.98, 0, 0.2], r: 3.6 }, { at: [-9.2, 0, -8], n: [-0.98, 0, 0.2], r: 3.6 }],
  // one on its back that looks aft (you fly behind it), one under its chin that looks ahead (it flies after you)
  [K.gunship]: [{ at: [0, 6.2, 21.5], n: [0, 0.22, 0.975], r: 2.5 }, { at: [0, -7.6, -8], n: [0, -0.3, -0.954], r: 2.5 }],
  // over and under the gap, towards you
  [K.platform]: [{ at: [0, 8.2, 3.9], n: [0, 0.25, 0.968], r: 2.3 }, { at: [0, -8.2, 3.9], n: [0, -0.25, 0.968], r: 2.3 }],
};
/** What panel and heart stand, in the damage of a round (0.04 with the power even, 0.13 with it in the guns). Together always
 *  less than the hull (foes.ts, HP), or nobody would bother. On the way down your guns are far stronger. */
export const TOUGH: Record<number, [number, number]> = { [K.platform]: [14, 12], [K.gunship]: [14, 11], [K.frigate]: [19, 22] };
export const DIVE = 2;
/** Seconds a panel that came off is seen. */
export const FLIES = 3.2;

export const weak = (e: Enemy) => e.k === K.hatch || e.k === K.vital;
/** Fit a ship with them. `by`: how much more they stand (your guns are stronger on the way down). */
export function fit(m: Mission, e: Enemy, by = 1) {
  WEAK[e.k].forEach((_, i) => { for (const [k, hp] of [[K.hatch, TOUGH[e.k][0]], [K.vital, TOUGH[e.k][1]]] as const) place(e, foe(m, k, e.x, e.y, e.d, { par: e.id, mi: i, hp: hp * by, max: hp * by, s: k === K.vital ? 1 : 0 })); });
}

const r = { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; } };
/** From the ship's frame, as it lies now, to (x, y, d). */
function turned(p: Enemy, v: V): V {
  lie(r, { k: p.k, id: p.id, ex: p.vx, ey: p.vy, yaw: p.yaw, ox: p.ox, free: 0 }, 0);
  let [x, y, z] = v, a = Math.cos(r.z), b = Math.sin(r.z); [x, y] = [x * a - y * b, x * b + y * a];
  a = Math.cos(r.x); b = Math.sin(r.x); [y, z] = [y * a - z * b, y * b + z * a];
  a = Math.cos(r.y); b = Math.sin(r.y); [x, z] = [x * a + z * b, z * a - x * b]; return [x, y, -z];
}
function place(p: Enemy, e: Enemy) { const q = turned(p, WEAK[p.k][e.mi].at); e.x = p.x + q[0]; e.y = p.y + q[1]; e.d = p.d + q[2]; e.vx = p.vx; e.vy = p.vy; e.vd = p.vd; }

/** Can it be hit from where you are: is it there, bare, and does it look your way? */
export function shown(w: World, e: Enemy): boolean {
  if (e.hp <= 0 || e.s) return false; const m = w.m!, p = m.e.find((q) => q.id === e.par); if (!p || p.hp <= 0) return false;
  const n = turned(p, WEAK[p.k][e.mi].n), x = e.x - w.ship.x, y = e.y - w.ship.y, d = e.d - m.d;
  return n[0] * x + n[1] * y + n[2] * d < -0.08 * Math.hypot(x, y, d);
}

/** Every tick, after the ships have moved. */
export function weakStep(w: World) {
  const m = w.m!; let any = false; for (const e of m.e) if (weak(e)) { any = true; break; } if (!any) return;
  const ship = new Map<number, Enemy>(); for (const e of m.e) if (WEAK[e.k]) ship.set(e.id, e);
  m.e = m.e.filter((e) => { if (!weak(e)) return true; const p = ship.get(e.par); if (e.n) return m.t - e.shot! < FLIES * 120 && !(p && p.hp <= 0); return !!p && p.hp > 0; });
  for (const e of m.e) if (weak(e) && !e.n) { const p = ship.get(e.par)!; e.t = p.t; place(p, e); }
}

/** One of them has been shot to pieces. Gives the ship that goes with it, if it was the heart. */
export function broken(m: Mission, e: Enemy): Enemy | null {
  const p = m.e.find((q) => q.id === e.par);
  if (e.k === K.vital) return p ?? null;
  e.n = 1; e.shot = m.t; const n = p ? turned(p, WEAK[p.k][e.mi].n) : [0, 1, 0]; e.vx = (p?.vx ?? 0) + n[0] * 22; e.vy = (p?.vy ?? 0) + n[1] * 22 + 3; e.vd = (p?.vd ?? 0) + n[2] * 22; // from here on it flies by itself
  emit(m, F.boom, e.x, e.y, e.d, { vx: p?.vx ?? 0, vy: p?.vy ?? 0, vd: p?.vd ?? 0, s: 0.7, a: K.plate });
  const v = m.e.find((q) => q.k === K.vital && q.par === e.par && q.mi === e.mi); if (v) { v.s = 0; v.shot = m.t; emit(m, F.armour, v.x, v.y, v.d, { vd: v.vd }); }
  return null;
}

/** A round has met the hull of `p`. Hulls are met as boxes a little larger than the ship, and a weak point lies deeper than
 *  that: if the round is on its way to one that looks towards it, it flies on. (Other parts of a ship: add their test here.) */
export function flysOn(m: Mission, p: Enemy, b: { x: number; y: number; d: number; vx: number; vy: number; vd: number }, wide: number): boolean {
  if (!WEAK[p.k]) return false; const L = Math.hypot(b.vx, b.vy, b.vd) || 1, u = [b.vx / L, b.vy / L, b.vd / L];
  for (const e of m.e) {
    if (e.par !== p.id || !weak(e) || e.hp <= 0 || e.s) continue; const x = e.x - b.x, y = e.y - b.y, d = e.d - b.d, t = x * u[0] + y * u[1] + d * u[2]; if (t < -wide || t > 60) continue;
    if (Math.hypot(x - u[0] * t, y - u[1] * t, d - u[2] * t) > wide) continue; const n = turned(p, WEAK[p.k][e.mi].n); if (n[0] * u[0] + n[1] * u[1] + n[2] * u[2] < 0) return true;
  }
  return false;
}
