// light.ts — the sun and the sky on the desert's ground, worked out once. No three here: it also runs in the worker.
import { clamp, vnorm, type V3 } from "../../core/math.ts";
import { alpine, CELL, FLOOR, HALF, landAt, N, noise, roofAt } from "../../sim/mission/terrain.ts";
import { waterBy } from "../../sim/mission/water.ts";

/** Towards the sun, in the desert's own frame: x right, y up, z back (north is −z). */
export const SUN: V3 = vnorm([0.72, 0.5, 0.34]);
/** Places in a row. */
export const LS = N / 2 + 1;

const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** What it is made of at a place: pale mountain rock (1) or the desert's red one (0); and how green it may be where it is flat enough. */
export function kinds(x: number, z: number, y: number): [number, number] {
  const n = noise(x / 170 + 4, z / 170), a = smooth(0.24, 0.6, alpine(x, z) + 0.16 * noise(x / 420, z / 420 + 6) + 0.05 * n), [, by, level] = waterBy(x, z), wet = 1 - smooth(8, 52, by + 1.4 * Math.max(0, y - level) + 14 * n), high = a * smooth(FLOOR + 14, FLOOR + 60, y) * (1 - smooth(FLOOR + 560, FLOOR + 800, y + 90 * n));
  return [a, clamp(Math.max(wet, high * (0.75 + 0.5 * n), a * 0.35 * smooth(0.0, 0.5, n)))];
}

/** The overhang's surroundings (terrain.ts, roof): there light is followed ray by ray. */
const CAVE = { x: 200, z0: -925, z1: -640 }, near = (x: number, z: number) => x > -CAVE.x && x < CAVE.x && z > CAVE.z0 && z < CAVE.z1;
const RAYS: V3[] = Array.from({ length: 34 }, (_, i) => { const y = 1 - (i + 0.5) / 34, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
/** What meets a ray first: 0 nothing, 1 rock, 2 the ground out in the sun. */
function meets(x: number, y: number, z: number, d: V3, far: number): number { let s = 2.5; while (s < far) { const a = x + d[0] * s, b = y + d[1] * s, c = z + d[2] * s; if (b < landAt(a, c)) return b < FLOOR + 6 && c > -690 ? 2 : 1; const r = roofAt(a, c); if (r && b > r[0] && b < r[1]) return 1; s += 2.5 + s * 0.06; } return 0; }
/** Whether the sun reaches a place in the air (0 … 1). */
export function sunAt(x: number, y: number, z: number): number { let s = 0; for (const e of [-0.02, 0.02]) if (!meets(x, y, z, vnorm([SUN[0] + e, SUN[1] - e, -SUN[2]]), 1200)) s += 0.5; return s; }
/** How much sun and how much sky a surface at the overhang gets that looks along n (x right, y up, z ahead). */
export function under(x: number, y: number, z: number, n: V3): [number, number] {
  let k = 0, all = 0; for (const [a, b, c] of RAYS) for (const e of [1, -1]) { const d: V3 = [a, b * e, c], q = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (q <= 0.05) continue; all += q; const m = meets(x + n[0], y + n[1], z + n[2], d, 420); k += m === 0 ? (d[1] > 0 ? q : 0) : m === 2 ? q * 0.4 : q * 0.05; }
  let sun = 0; if (n[0] * SUN[0] + n[1] * SUN[1] - n[2] * SUN[2] > 0) for (let i = 0; i < 6; i++) if (!meets(x + n[0], y + n[1], z + n[2], vnorm([SUN[0] + 0.05 * Math.cos(i * 1.047), SUN[1] + 0.05 * Math.sin(i * 1.047), -SUN[2]]), 900)) sun += 1 / 6;
  return [sun, k / all];
}

/** How much sun and how much sky reach every second place of the grid, both ways (the sun does not move here): four bytes each,
 *  the other two: how much it is the pale rock of the high mountains, and how green it may be. */
export function* light(g: Float32Array, out: Uint8Array): Generator<void, void> {
  const S = N + 1, step = 1.35, sx = (SUN[0] / Math.hypot(SUN[0], SUN[2])) * step, sz = (-SUN[2] / Math.hypot(SUN[0], SUN[2])) * step, rise = (SUN[1] / Math.hypot(SUN[0], SUN[2])) * step * CELL;
  // the sky: how far the ground around stands over this place, near and far
  const dirs = Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.7854 + 0.2), Math.sin(i * 0.7854 + 0.2)]);
  for (let j = 0; j < S; j += 2) {
    for (let i = 0; i < S; i += 2) {
      const k = j * S + i, o = (j / 2) * LS + i / 2, h = g[k] + 0.6; let soft = 1;
      for (let n = 1, q = 1, a = i + sx, b = j + sz, y = h + rise; q < 330 && y < FLOOR + 1050; n *= 1.03, q += n, a = i + sx * q, b = j + sz * q, y = h + rise * q) {
        if (a < 0 || b < 0 || a >= N || b >= N) break; const ia = a | 0, ib = b | 0, u = a - ia, v = b - ib, c = ib * S + ia, G = (g[c] * (1 - u) + g[c + 1] * u) * (1 - v) + (g[c + S] * (1 - u) + g[c + S + 1] * u) * v;
        soft = Math.min(soft, 0.5 + (y - G) / (q * 0.1 * CELL + 1)); if (soft <= 0) break;
      }
      let sky = 0; for (const d of dirs) { let m = 0; for (const D of [3, 9, 26, 60]) { const a = clamp(Math.round(i + d[0] * D), 0, N), b = clamp(Math.round(j + d[1] * D), 0, N); m = Math.max(m, (g[b * S + a] - h) / (D * CELL)); } sky += 1 - m / Math.sqrt(1 + m * m); }
      const kind = kinds(i * CELL - HALF, j * CELL - HALF, g[k]); const x = i * CELL - HALF, z = j * CELL - HALF; if (near(x, z)) { const p = (g[k + (i < N ? 1 : 0)] - g[k - (i ? 1 : 0)]) / (2 * CELL), q = (g[k + (j < N ? S : 0)] - g[k - (j ? S : 0)]) / (2 * CELL), L = Math.sqrt(1 + p * p + q * q), u = under(x, g[k], z, [-p / L, 1 / L, -q / L]); soft = Math.min(soft, u[0]); sky = u[1] * 8; }
      out[o * 4] = clamp(soft) * 255; out[o * 4 + 1] = clamp(sky / 8) * 255; out[o * 4 + 2] = kind[0] * 255; out[o * 4 + 3] = kind[1] * 255;
    }
    if (j % 8 === 0) yield;
  }
}
