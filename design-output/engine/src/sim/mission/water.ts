// water.ts — the training ground's water as tools/terrain left it: rain and springs run together to rivers, rivers go over
// edges as falls and fill lakes, until as much is lost to sun and sand as comes in, or until they run over. Numbers only.
import { CELL, clamp, HALF, N } from "./shape.ts";
import { bytes, Coder } from "./pack.ts";
import { type Fall } from "./falling.ts";
import { WATERS } from "./data.ts";

/** One place of a river: x, z, the height of its surface, how wide it is, how deep, how fast (m/s). */
export type Place = [number, number, number, number, number, number];
export interface Waters { /** which lake lies at each place of the grid (0: none) */ id: Uint8Array; /** the height of each */ level: number[]; /** rivers, from one fall or lake to the next */ reaches: Place[][]; falls: Fall[] }
const S = N + 1, FINE: Place = [4, 4, 16, 8, 32, 16], FALLS = ["x", "y", "z", "dx", "dz", "v", "wide", "q", "ex", "ey", "ez"] as const;
/** Writes or reads all of it with the same code. */
export function waters(c: Coder, from?: Waters): Waters {
  const w: Waters = { id: new Uint8Array(S * S), level: [], reaches: [], falls: [] }, id = w.id, n = c.num(0, from?.level.length); let old = 0;
  for (let i = 0; i < n; i++) { old += c.num(1, from ? Math.round(from.level[i] * 16) - old : 0); w.level.push(old / 16); }
  for (let k = 0; k < id.length; k++) {
    const v = from?.id[k] ?? 0, a = k % S ? id[k - 1] : 0, b = k >= S ? id[k - S] : 0, d = k >= S - 1 ? id[k - S + 1] : 0, e = k > S ? id[k - S - 1] : 0, x = 8000 + (a ? 1 : 0) + (b ? 2 : 0) + (d ? 4 : 0) + (e ? 8 : 0);
    if (!c.bit(x, v === a ? 0 : 1)) id[k] = a; else if (!c.bit(x + 16, v === b ? 0 : 1)) id[k] = b; else if (!c.bit(x + 32, v === d ? 0 : 1)) id[k] = d; else id[k] = c.num(2, v);
  }
  const m = c.num(3, from?.reaches.length);
  for (let r = 0; r < m; r++) { const o = from?.reaches[r], l = c.num(3, o?.length), p: Place[] = [], a = [0, 0, 0, 0, 0, 0], go = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < l; i++) { for (let q = 0; q < 6; q++) { const d = c.num(4 + q + (i > 1 ? 6 : 0), o ? Math.round(o[i][q] * FINE[q]) - a[q] - go[q] : 0) + go[q]; a[q] += d; go[q] = i && q < 3 ? d : 0; } p.push(a.map((v, q) => v / FINE[q]) as Place); } w.reaches.push(p); }
  const f = c.num(3, from?.falls.length); for (let i = 0; i < f; i++) { const o = {} as Fall; for (const q of FALLS) o[q] = c.num(20, from ? Math.round(from.falls[i][q] * 64) : 0) / 64; w.falls.push(o); }
  return w;
}
let all: Waters | null = null;
export const allWaters = (): Waters => (all ??= waters(new Coder(bytes(WATERS))));
/** The height of the lake at a place; far below everything where there is none. */
export function lakeAt(x: number, z: number): number {
  const w = allWaters(), i = Math.floor(clamp((x + HALF) / CELL, 0, N - 0.001)), j = Math.floor(clamp((z + HALF) / CELL, 0, N - 0.001)), k = j * S + i, L = w.level, d = w.id, a = d[k] || d[k + 1] || d[k + S] || d[k + S + 1]; return a ? L[a - 1] : -1e4;
}
let near: { M: number; run: Float32Array; any: Float32Array; y: Float32Array } | null = null; const C = 8;
/** How far the next water is: m to a river or a fall, m to any water, and how high that one stands. (To about 6 m.) */
export function waterBy(x: number, z: number): [number, number, number] {
  if (!near) {
    const w = allWaters(), M = Math.round((N * CELL) / C) + 1, run = new Float32Array(M * M).fill(1e4), any = new Float32Array(M * M).fill(1e4), y = new Float32Array(M * M).fill(-1e4), put = (px: number, pz: number, r: number, h: number) => { for (let j = Math.floor((pz - r + HALF) / C); j <= (pz + r + HALF) / C + 1; j++) for (let i = Math.floor((px - r + HALF) / C); i <= (px + r + HALF) / C + 1; i++) if (i >= 0 && j >= 0 && i < M && j < M) { const k = j * M + i, d = Math.max(0, Math.hypot(i * C - HALF - px, j * C - HALF - pz) - r); if (d < run[k]) run[k] = d; if (d < any[k]) { any[k] = d; y[k] = h; } } };
    for (const r of w.reaches) for (const p of r) put(p[0], p[1], p[3] / 2, p[2]); for (const f of w.falls) for (let t = 0; t <= 1; t += 0.1) put(f.x + (f.ex - f.x) * t, f.z + (f.ez - f.z) * t, f.wide * 0.7 + 3, f.ey);
    for (let k = 0; k < w.id.length; k++) if (w.id[k]) { const m = Math.round(((k / S) | 0) * CELL / C) * M + Math.round((k % S) * CELL / C); any[m] = 0; y[m] = w.level[w.id[k] - 1]; }
    // the distance spreads over the grid, there and back
    for (const s of [1, -1]) for (let k = s > 0 ? 0 : M * M - 1; k >= 0 && k < M * M; k += s) { const i = k % M; for (const [o, d, side] of [[1, C, -1], [M, C, 0], [M + 1, C * 1.414, -1], [M - 1, C * 1.414, 1]]) { const q = k - s * o, a = i + s * side; if (q < 0 || q >= M * M || a < 0 || a >= M) continue; if (run[q] + d < run[k]) run[k] = run[q] + d; if (any[q] + d < any[k]) { any[k] = any[q] + d; y[k] = y[q]; } } }
    near = { M, run, any, y };
  }
  const k = clamp(Math.round((z + HALF) / C), 0, near.M - 1) * near.M + clamp(Math.round((x + HALF) / C), 0, near.M - 1); return [near.run[k], near.any[k], near.y[k]];
}
