// mineplace.ts — small pieces the mine's drawing shares: places of its way in the world, and noise.
import { SHOWS } from "../../sim/mission/deep.ts";
import { frameAt } from "../../sim/mission/rail.ts";
import { MINE } from "../../sim/mission/spurs.ts";
export type V = [number, number, number];
export const f = { x: 0, z: 0, h: 0 };
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-9))); return t * t * (3 - 2 * t); };
/** A place beside the way, s metres along it, in the world. */
export function world(s: number, x: number, y: number): V { frameAt(MINE.at + s, f); return [f.x + x * Math.cos(f.h), y, f.z - x * Math.sin(f.h)]; }
const hash = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1540483477); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** How much of her has grown over the rock at s: nothing where they worked, but for a crack here and there; all of it at the bottom. */
export function grownAt(s: number): number { return Math.min(1, grown(s) * SHOWS); }
function grown(s: number): number { const D: [number, number][] = [[6450, 0.03], [7900, 0.10], [9200, 0.16], [10450, 0.24], [11700, 0.28], [11960, 0.32], [13500, 0.4], [14700, 0.5], [15300, 0.74], [15640, 0.3], [21300, 0.3], [21360, 0]]; if (s < 6450) return 0; for (let i = 1; i < D.length; i++) if (s < D[i][0]) { const a = D[i - 1], b = D[i]; return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]); } return 0; }
/** Noise that comes round again every P along z. */ let P = 0;
export function ringNoise(x: number, y: number, z: number, p: number): number { P = p; const v = noise(x, y, z - Math.floor(z / p) * p); P = 0; return v; }
/** Noise, 0 … 1, the same at the same place of the world. */
export function noise(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), Z1 = P && Z + 1 >= P ? 0 : Z + 1, u = x - X, v = y - Y, w = z - Z, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w), L = (p: number, q: number, t: number) => p + (q - p) * t;
  return L(L(L(hash(X, Y, Z), hash(X + 1, Y, Z), a), L(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), a), b), L(L(hash(X, Y, Z1), hash(X + 1, Y, Z1), a), L(hash(X, Y + 1, Z1), hash(X + 1, Y + 1, Z1), a), b), c);
}
