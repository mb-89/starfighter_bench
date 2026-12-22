// light.ts — the sun and the sky on the desert's ground, worked out once. No three here: it also runs in the worker.
import { clamp, vnorm, type V3 } from "../../core/math.ts";
import { alpine, CELL, FLOOR, HALF, N, noise, WATER } from "../../sim/mission/terrain.ts";

/** Towards the sun, in the desert's own frame: x right, y up, z back (north is −z). */
export const SUN: V3 = vnorm([0.72, 0.5, 0.34]);
/** Places in a row. */
export const LS = N / 2 + 1;

const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** What it is made of at a place: pale mountain rock (1) or the desert's red one (0); and how green it may be where it is flat enough. */
export function kinds(x: number, z: number, y: number): [number, number] {
  const n = noise(x / 170 + 4, z / 170), a = smooth(0.24, 0.6, alpine(x, z) + 0.16 * noise(x / 420, z / 420 + 6) + 0.05 * n), wet = 1 - smooth(6, 46, y - WATER + 14 * n), high = a * smooth(FLOOR + 14, FLOOR + 60, y) * (1 - smooth(FLOOR + 560, FLOOR + 800, y + 90 * n));
  return [a, clamp(Math.max(wet, high * (0.75 + 0.5 * n), a * 0.35 * smooth(0.0, 0.5, n)))];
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
      const kind = kinds(i * CELL - HALF, j * CELL - HALF, g[k]); out[o * 4] = clamp(soft) * 255; out[o * 4 + 1] = clamp(sky / 8) * 255; out[o * 4 + 2] = kind[0] * 255; out[o * 4 + 3] = kind[1] * 255;
    }
    if (j % 8 === 0) yield;
  }
}
