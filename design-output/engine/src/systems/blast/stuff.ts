// stuff.ts — what the drawing needs besides the fluid table, computed once: a block of billows (3D, repeats in every
// direction, with its slope), and the colours of hot things from Planck's law. No three.js, no DOM.
import { rng } from "../../core/math.ts";

export const NOISE = 48;
/** rgb: the slope, a: the height. Round lumps in three sizes (how far to the nearest of scattered points, turned over). */
export function billows(): Uint8Array {
  const n = NOISE, f = new Float32Array(n * n * n), die = rng(99);
  for (const [cells, amp] of [[4, 0.56], [8, 0.28], [16, 0.16]]) {
    const pts = new Float32Array(cells ** 3 * 3); for (let i = 0; i < pts.length; i++) pts[i] = die();
    const s = n / cells;
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const X = (x + 0.5) / s, Y = (y + 0.5) / s, Z = (z + 0.5) / s, ix = Math.floor(X), iy = Math.floor(Y), iz = Math.floor(Z); let best = 9;
      for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const k = (((iz + c + cells) % cells) * cells + ((iy + b + cells) % cells)) * cells * 3 + ((ix + a + cells) % cells) * 3, dx = ix + a + pts[k] - X, dy = iy + b + pts[k + 1] - Y, dz = iz + c + pts[k + 2] - Z, d = dx * dx + dy * dy + dz * dz; if (d < best) best = d;
      }
      f[(z * n + y) * n + x] += amp * (1 - Math.min(1, Math.sqrt(best)));
    }
  }
  let lo = 9, hi = -9; for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const at = (x: number, y: number, z: number) => (f[(((z + n) % n) * n + ((y + n) % n)) * n + ((x + n) % n)] - lo) / (hi - lo), o = new Uint8Array(n * n * n * 4);
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = ((z * n + y) * n + x) * 4, g = [at(x + 1, y, z) - at(x - 1, y, z), at(x, y + 1, z) - at(x, y - 1, z), at(x, y, z + 1) - at(x, y, z - 1)];
    for (let k = 0; k < 3; k++) o[i + k] = Math.max(0, Math.min(255, 128 + g[k] * 420)); o[i + 3] = at(x, y, z) * 255;
  }
  return o;
}

/** Numbers as the graphics card's half floats. */
export function halves(a: Float32Array): Uint16Array {
  const o = new Uint16Array(a.length), f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let i = 0; i < a.length; i++) { f[0] = a[i]; const x = u[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112; o[i] = e >= 31 ? s | 0x7bff : e > 0 ? s | (e << 10) | ((x >>> 13) & 1023) : s; }
  return o;
}

export const HOT0 = 700, HOT1 = 9000, HOTS = 256;
let BRIGHT = 0; // how bright 2000 K is: a little over white on the screen
/** What a body of this temperature shines like, linear sRGB. The eye's three curves after Wyman, Sloan and Shirley (2013). The true
 *  brightness grows by a million times over this range, which no screen shows: it is squeezed, the colour is left alone. */
export function hot(K: number): [number, number, number] {
  const g = (x: number, m: number, a: number, b: number) => { const q = (x - m) * (x < m ? a : b); return Math.exp(-0.5 * q * q); }; let X = 0, Y = 0, Z = 0;
  for (let l = 380; l <= 780; l += 10) {
    const B = 1 / (l ** 5 * 1e-14 * (Math.exp(1.4388e7 / (l * K)) - 1));
    X += B * (1.056 * g(l, 599.8, 0.0264, 0.0323) + 0.362 * g(l, 442, 0.0624, 0.0374) - 0.065 * g(l, 501.1, 0.049, 0.0382)); Y += B * (0.821 * g(l, 568.8, 0.0213, 0.0247) + 0.286 * g(l, 530.9, 0.0613, 0.0322)); Z += B * (1.217 * g(l, 437, 0.0845, 0.0278) + 0.681 * g(l, 459, 0.0385, 0.0725));
  }
  let r = (3.2406 * X - 1.5372 * Y - 0.4986 * Z) / Y, G = (-0.9689 * X + 1.8758 * Y + 0.0415 * Z) / Y, b = (0.0557 * X - 0.204 * Y + 1.057 * Z) / Y;
  if (!BRIGHT) { BRIGHT = K === 2000 ? Y : 1; if (K !== 2000) { BRIGHT = 0; hot(2000); } }
  // redder than a screen can show: as red as it can
  r = Math.max(0, r); G = Math.max(0, G); b = Math.max(0, b); const m = 0.2126 * r + 0.7152 * G + 0.0722 * b, L = 1.3 * (Y / BRIGHT) ** 0.38;
  return [(r / m) * L, (G / m) * L, (b / m) * L];
}
export function heatRamp(): Float32Array { const o = new Float32Array(HOTS * 4); for (let i = 0; i < HOTS; i++) { const c = hot(HOT0 + ((HOT1 - HOT0) * i) / (HOTS - 1)); o[i * 4] = c[0]; o[i * 4 + 1] = c[1]; o[i * 4 + 2] = c[2]; o[i * 4 + 3] = 1; } return o; }
