// mineplace.ts — small pieces the mine's drawing shares: places of its way in the world, and noise.
import { frameAt } from "../../sim/mission/rail.ts";
import { MINE } from "../../sim/mission/spurs.ts";
export type V = [number, number, number];
export const f = { x: 0, z: 0, h: 0 };
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-9))); return t * t * (3 - 2 * t); };
/** A place beside the way, s metres along it, in the world. */
export function world(s: number, x: number, y: number): V { frameAt(MINE.at + s, f); return [f.x + x * Math.cos(f.h), y, f.z - x * Math.sin(f.h)]; }
const hash = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1540483477); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Noise, 0 … 1, the same at the same place of the world. */
export function noise(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, v = y - Y, w = z - Z, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w), L = (p: number, q: number, t: number) => p + (q - p) * t;
  return L(L(L(hash(X, Y, Z), hash(X + 1, Y, Z), a), L(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), a), b), L(L(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), a), L(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), a), b), c);
}
