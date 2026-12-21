// util.ts — small shared pieces of the mission: seeded chance, effects, tables along the way.
import type { Mission, Fx } from "./types.ts";
export const DT = 1 / 120;
/** The mission's own random numbers: part of the world, so a replay rolls the same dice. */
export function rnd(m: Mission): number {
  m.seed = (m.seed + 0x6d2b79f5) >>> 0;
  let t = m.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rs = (m: Mission) => rnd(m) * 2 - 1;
/** Seconds each effect is kept (longer than it is seen); heard-only ones go quickly. */
const LIFE: Record<number, number> = { 0: 2.2, 1: 4.2, 2: 0.35, 3: 1.3, 4: 0.5, 5: 0.8, 6: 0.7, 7: 0.5, 8: 1, 9: 3.5, 10: 5, 11: 5.5, 12: 0.5, 13: 0.8, 14: 0.3 };
export const lifeOf = (k: number) => LIFE[k] ?? 0.25;
export function emit(m: Mission, k: number, x: number, y: number, d: number, o: Partial<Fx> = {}) {
  m.fx.push({ id: ++m.ids, k, x, y, d, vx: 0, vy: 0, vd: 0, t: m.t, s: 1, a: 0, b: 0, c: 0, ...o });
  if (m.fx.length > 110) m.fx.shift();
}
/** Read a table [[d, a, b…], …] at d, straight lines between its rows. */
export function along(table: number[][], d: number): number[] {
  if (d <= table[0][0]) return table[0].slice(1);
  for (let i = 1; i < table.length; i++) if (d <= table[i][0]) {
    const a = table[i - 1], b = table[i], t = (d - a[0]) / (b[0] - a[0] || 1);
    return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
  }
  return table[table.length - 1].slice(1);
}
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const near = (a: number, b: number, k: number) => a + (b - a) * k;
