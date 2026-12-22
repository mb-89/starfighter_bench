// light.ts — the sun and the sky on the desert's ground, worked out once. No three here: it also runs in the worker.
import { clamp, vnorm, type V3 } from "../../core/math.ts";
import { CELL, FLOOR, N } from "../../sim/mission/terrain.ts";

/** Towards the sun, in the desert's own frame: x right, y up, z back (north is −z). */
export const SUN: V3 = vnorm([0.72, 0.5, 0.34]);
/** Places in a row. */
export const LS = N / 2 + 1;

/** How much sun and how much sky reach every second place of the grid, both ways (the sun does not move here): two bytes each. */
export function* light(g: Float32Array, out: Uint8Array): Generator<void, void> {
  const S = N + 1, step = 1.35, sx = (SUN[0] / Math.hypot(SUN[0], SUN[2])) * step, sz = (-SUN[2] / Math.hypot(SUN[0], SUN[2])) * step, rise = (SUN[1] / Math.hypot(SUN[0], SUN[2])) * step * CELL;
  // the sky: how far the ground around stands over this place, near and far
  const dirs = Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.7854 + 0.2), Math.sin(i * 0.7854 + 0.2)]);
  for (let j = 0; j < S; j += 2) {
    for (let i = 0; i < S; i += 2) {
      const k = j * S + i, o = (j / 2) * LS + i / 2, h = g[k] + 0.6; let soft = 1;
      for (let n = 1, a = i + sx, b = j + sz, y = h + rise; n < 150 && y < FLOOR + 205; n++, a += sx, b += sz, y += rise) {
        if (a < 0 || b < 0 || a >= N || b >= N) break; const ia = a | 0, ib = b | 0, u = a - ia, v = b - ib, q = ib * S + ia, G = (g[q] * (1 - u) + g[q + 1] * u) * (1 - v) + (g[q + S] * (1 - u) + g[q + S + 1] * u) * v;
        soft = Math.min(soft, 0.5 + (y - G) / (n * 0.16 * CELL + 1)); if (soft <= 0) break;
      }
      let sky = 0; for (const d of dirs) { let m = 0; for (const D of [3, 8, 18]) { const a = clamp(Math.round(i + d[0] * D), 0, N), b = clamp(Math.round(j + d[1] * D), 0, N); m = Math.max(m, (g[b * S + a] - h) / (D * CELL)); } sky += 1 - m / Math.sqrt(1 + m * m); }
      out[o * 2] = clamp(soft) * 255; out[o * 2 + 1] = clamp(sky / 8) * 255;
    }
    if (j % 8 === 0) yield;
  }
}
