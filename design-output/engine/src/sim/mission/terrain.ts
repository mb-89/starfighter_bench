// terrain.ts — the training ground's desert as heights: worked out once, on a grid, for the flight and for the picture
// alike (systems/desert), so what you see is what you hit. x to the right (east), z ahead at the start (north), y up as in
// the level; the plain lies at FLOOR. Deterministic: the noise is made of integers.
import { type Box, BASE_BOXES } from "./base.ts";

export const FLOOR = -34;
/** The grid: N × N squares of CELL metres. */
export const N = 960, CELL = 3.5, HALF = (N * CELL) / 2;
/** Up to where you fly; and up to where the fine ground goes (beyond it, only looked at: systems/desert). */
export const EDGE = 1500, FAR = 1640;
/** The warp gate south of the base: a ring that stands upright, its middle at y = 0. You come out of it going north. */
export const GATE = { z: -262, R: 25, r: 3.1 };
/** Its two feet: x, z (= −GATE.z) and size, as the base's boxes. */
const FEET: Box[] = [-1, 1].map((s) => ({ x: s * 24, y: 15, z: -GATE.z, w: 11, h: 30, d: 13, yaw: 0 }));

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (x: number, z: number) => { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
/** Smooth noise, −1 … 1, about one hump per unit. */
export function noise(x: number, z: number): number {
  const i = Math.floor(x), k = Math.floor(z), u = x - i, v = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return mix(mix(hash(i, k), hash(i + 1, k), a), mix(hash(i, k + 1), hash(i + 1, k + 1), a), b) * 2 - 1;
}
const fbm = (x: number, z: number, n: number) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += noise(x, z) * a; x = x * 2.03 + 17.3; z = z * 2.03 - 9.1; a *= 0.5; } return s; };

/** The canyon's middle: a smooth line through these places, and how wide it is there (half). It leaves the plain west of the
 *  base and comes back to it from the south. */
const BENDS: [number, number, number][] = [[-330, 130, 64], [-560, 190, 52], [-850, 300, 46], [-1130, 260, 44], [-1270, 10, 42], [-1180, -270, 38], [-930, -360, 36], [-700, -430, 34], [-660, -650, 32], [-740, -880, 32], [-620, -1070, 30], [-420, -1090, 32], [-270, -920, 36], [-225, -700, 42], [-170, -470, 60]];
export const CANYON: [number, number, number][] = (() => {
  const o: [number, number, number][] = [];
  for (let i = 0; i + 1 < BENDS.length; i++) {
    const a = BENDS[Math.max(0, i - 1)], b = BENDS[i], c = BENDS[i + 1], d = BENDS[Math.min(BENDS.length - 1, i + 2)];
    for (let j = 0; j < 14; j++) { const u = j / 14; o.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u ** 3)) as [number, number, number]); }
  }
  o.push(BENDS[BENDS.length - 1]); return o;
})();
/** How far from the canyon's middle, and how wide it is there. */
function canyon(x: number, z: number): [number, number] {
  let D = 1e9, w = 40; if (x > 330 || z > 700) return [1e3, w];
  for (let i = 0; i + 1 < CANYON.length; i++) {
    const a = CANYON[i], b = CANYON[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), q = (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2;
    if (q < D) { D = q; w = a[2] + (b[2] - a[2]) * t; }
  }
  return [Math.sqrt(D), w];
}

/** Rock needles: x, z, how thick, how high. */
export const NEEDLES: [number, number, number, number][] = [[-470, 640, 26, 150], [-600, 760, 21, 118], [-720, 690, 30, 176], [-560, 900, 18, 96], [-840, 820, 24, 140], [-700, 960, 28, 160], [-420, 860, 20, 126], [-880, 1010, 20, 108], [-560, 1080, 24, 134], [-960, 700, 22, 122], [-350, 730, 15, 84], [-760, 830, 16, 92],
  // and buttes, broad ones, on the plain
  [360, 600, 52, 74], [610, 470, 36, 96], [930, 610, 60, 88], [680, 70, 58, 66], [900, 20, 74, 104], [300, 930, 40, 58], [250, -640, 44, 70], [780, -900, 50, 92], [330, -1010, 34, 60], [1190, 430, 44, 80], [-170, 1130, 56, 84]];
/** Places that stay open: x, z, how far. */
const OPEN: [number, number, number][] = [[0, 0, 520], [40, 760, 330], [150, 1120, 300], [840, 800, 420], [1080, 330, 420], [520, -780, 330], [520, -1180, 280], [700, -250, 420], [-650, 850, 420], [60, -700, 300], [40, -480, 260], [350, -60, 260]];
/** Stone arches: x, z, how it is turned (0: you fly through going north), the opening's half width, how thick; and how high its middle stands. */
export const ARCHES: { x: number; z: number; yaw: number; R: number; r: number; up: number }[] = [
  { x: 0, z: 520, yaw: 0.1, R: 46, r: 13, up: 2 }, { x: -640, z: 640, yaw: -0.7, R: 34, r: 10, up: 6 }, { x: 420, z: 330, yaw: 1.0, R: 38, r: 11, up: 0 }, { x: 640, z: -520, yaw: 2.2, R: 40, r: 12, up: 3 }, { x: -790, z: 900, yaw: 0.5, R: 30, r: 9, up: 8 },
];

/** An arch is thicker at its feet: by how much, at this height (the sine of the angle). */
export const foot = (s: number) => 1 + 0.35 * Math.max(0, 0.6 - s);

/** A mesa's side, from its foot (0) to its top (1): rubble, a cliff, a ledge, a cliff. */
const steps = (t: number) => 0.2 * smooth(0, 0.42, t) + 0.44 * smooth(0.4, 0.52, t) + 0.05 * smooth(0.52, 0.72, t) + 0.31 * smooth(0.72, 0.84, t);

/** The height over the plain, worked out in full. */
export function rise(x: number, z: number): number {
  const r = Math.hypot(x, z), calm = smooth(215, 460, r) * smooth(60, 160, Math.hypot(x, z - GATE.z));
  let h = calm * (9 + 11 * fbm(x / 310, z / 310, 4) + 3.5 * (1 - Math.abs(noise(x / 95 + z / 260, z / 120)))) ;
  // mesas, where nothing asks for room
  let open = 0; for (const o of OPEN) open = Math.max(open, 1 - smooth(o[2] * 0.62, o[2], Math.hypot(x - o[0], z - o[1]) + 34 * noise(x / 90, z / 90)));
  const wx = x + 60 * noise(x / 210, z / 210 + 5), wz = z + 60 * noise(x / 210 + 9, z / 210), rough = 7 * noise(x / 26, z / 26) + 3.2 * noise(x / 11, z / 11);
  let t = smooth(0.02, 0.2, fbm(wx / 520 + 3.7, wz / 520 + 1.2, 3) + rough * 0.0016) * (1 - open);
  t = Math.max(t, smooth(EDGE + 10, EDGE + 105, r + 60 * noise(x / 130, z / 130) + rough) * (0.55 + 0.45 * smooth(-0.3, 0.3, noise(x / 300 + 40, z / 300))));
  let top = 78 + 62 * (0.5 + 0.5 * noise(x / 640 + 11, z / 640)) + 26 * noise(x / 230, z / 230 + 30) + 4 * fbm(x / 60, z / 60, 3);
  // the canyon lies in a high plain of its own
  const [D, w] = canyon(x, z), base = 1 - smooth(220, 340, r), slim = smooth(-330, -215, x), high = (1 - smooth(100 - 55 * slim, 190 - 95 * slim, D + 40 * noise(x / 120 + 3, z / 120) + rough)) * smooth(300, 520, r); t = Math.max(t, high); top = mix(top, 104 + 9 * fbm(x / 140, z / 140, 3), high);
  h += Math.max(0, top - h) * steps(t);
  for (const n of NEEDLES) { const d = Math.hypot(x - n[0], z - n[1]); if (d < n[2] * 2.6) { const a = d + rough * 0.45 + 2 * noise(x / 7, z / 7), up = n[3] * (0.86 * (1 - smooth(n[2] * 0.62, n[2] * 0.98, a)) + 0.14 * (1 - smooth(n[2] * 0.9, n[2] * 2.4, a))); h = Math.max(h, h + up * (1 + 0.02 * rough)); } }
  if (D < w + 70) { const cut = steps(clamp((D + rough * 0.8 - w) / 34)), floor = 2 + 3 * noise(x / 40, z / 40) + 0.02 * D; h = mix(Math.min(h, floor), h, cut); }
  return mix(h, 0, base);
}

/** How high the middle of each arch lies: they stand on the ground. */
export const ARCH_Y = ARCHES.map((a) => FLOOR + Math.min(rise(a.x, a.z), rise(a.x + Math.cos(a.yaw) * a.R, a.z - Math.sin(a.yaw) * a.R) + 6, rise(a.x - Math.cos(a.yaw) * a.R, a.z + Math.sin(a.yaw) * a.R) + 6) + a.up);

const S = N + 1;
let grid: Float32Array | null = null, work: Generator<void, void> | null = null;
/** Works the grid out, a few rows at a time. */
export function* bake(): Generator<void, void> {
  const g = new Float32Array(S * S);
  for (let j = 0; j < S; j++) { for (let i = 0; i < S; i++) g[j * S + i] = FLOOR + rise(i * CELL - HALF, j * CELL - HALF); if (j % 4 === 3) yield; }
  grid = g;
}
/** The heights: [j · (N + 1) + i] is at x = i · CELL − HALF, z = j · CELL − HALF. Works them out if nobody has yet. */
export function heights(): Float32Array { if (!grid) { work ??= bake(); while (!work.next().done); work = null; } return grid!; }
/** Somebody else has worked them out (systems/desert/worker.ts). */
export function given(g: Float32Array): void { if (!grid) { grid = g; work = null; } }
/** Goes on with it for so many milliseconds; true when it is done. */
export function ahead(ms: number): boolean { if (grid) return true; work ??= bake(); const t = performance.now(); while (performance.now() - t < ms) if (work.next().done) { work = null; return true; } return false; }

/** The ground's height at a place. */
export function groundAt(x: number, z: number): number {
  const g = heights(), u = clamp((x + HALF) / CELL, 0, N - 0.001), v = clamp((z + HALF) / CELL, 0, N - 0.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * S + i;
  return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + S] * (1 - a) + g[k + S + 1] * a) * b;
}
/** How steep it is there: 1 flat, 0 a wall. */
export function flatness(x: number, z: number, e = CELL): number { const a = (groundAt(x + e, z) - groundAt(x - e, z)) / (2 * e), b = (groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e); return 1 / Math.sqrt(1 + a * a + b * b); }

const ALL = [...BASE_BOXES, ...FEET];
/** How far it is from here to anything solid (about; below 0: inside it). */
export function room(x: number, y: number, z: number): number {
  let d = (y - groundAt(x, z)) * flatness(x, z);
  for (let i = 0; i < ARCHES.length; i++) {
    const a = ARCHES[i];
    const dx = x - a.x, dz = z - a.z; if (Math.abs(dx) > 80 || Math.abs(dz) > 80) continue;
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw), u = dx * c - dz * s, v = dx * s + dz * c, h = y - ARCH_Y[i]; const L = Math.hypot(u, h) || 1; d = Math.min(d, Math.hypot(L - a.R, v) - a.r * foot(h / L));
  }
  if (Math.abs(z - GATE.z) < 60 && Math.abs(x) < 90) d = Math.min(d, Math.hypot(Math.hypot(x, y) - GATE.R - GATE.r, z - GATE.z) - GATE.r);
  if (Math.abs(x) < 260 && Math.abs(z) < 330 && y < FLOOR + 90) for (const b of ALL) {
    // (the picture's z looks back: three's)
    const dx = x - b.x, dz = -z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = Math.abs(dx * c - dz * s) - b.w / 2, v = Math.abs(dx * s + dz * c) - b.d / 2, h = Math.abs(y - FLOOR - b.y) - b.h / 2;
    d = Math.min(d, Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(h, 0)) + Math.min(0, Math.max(u, v, h)));
  }
  return d;
}
/** The way out of what is solid there. */
export function outward(x: number, y: number, z: number): [number, number, number] {
  const e = 0.8, a = room(x + e, y, z) - room(x - e, y, z), b = room(x, y + e, z) - room(x, y - e, z), c = room(x, y, z + e) - room(x, y, z - e), L = Math.hypot(a, b, c) || 1; return [a / L, b / L, c / L];
}
/** Whether something solid stands between two places. */
export function hidden(x: number, y: number, z: number, X: number, Y: number, Z: number): boolean {
  const L = Math.hypot(X - x, Y - y, Z - z), n = Math.min(60, Math.ceil(L / 9)); for (let i = 1; i < n; i++) { const t = i / n; if (y + (Y - y) * t < groundAt(x + (X - x) * t, z + (Z - z) * t)) return true; } return false;
}
