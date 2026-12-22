// terrain.ts — the training ground's desert as heights: worked out once, on a grid, for the flight and for the picture
// alike (systems/desert), so what you see is what you hit. x to the right (east), z ahead at the start (north), y up as in
// the level; the plain lies at FLOOR. Deterministic: the noise is made of integers.
import { type Box, BASE_BOXES } from "./base.ts";

export const FLOOR = -34;
/** The water lies at one level everywhere: wherever the ground goes below it, there is a lake or a stream. */
export const WATER = FLOOR - 58;
/** The grid: N × N squares of CELL metres. */
export const N = 1200, CELL = 4, HALF = (N * CELL) / 2;
/** Up to where you fly; and up to where the fine ground goes (beyond it, only looked at: systems/desert). */
export const EDGE = 2150, FAR = 2340;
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

/** The big gorges: smooth lines through these places (x, z), and how wide the bottom is there (half). They start level with
 *  the plain and go down below the water in between. */
type Bend = [number, number, number];
const BENDS: Bend[][] = [
  // the red canyon, west of the base: out, round, and back from the south
  [[-330, 130, 64], [-560, 190, 52], [-850, 300, 46], [-1130, 260, 44], [-1270, 10, 42], [-1180, -270, 38], [-930, -360, 36], [-700, -430, 34], [-660, -650, 32], [-740, -880, 32], [-620, -1070, 30], [-420, -1090, 32], [-270, -920, 36], [-225, -700, 42], [-170, -470, 60]],
  // the great gorge, through the mountains in the north, with a lake in a cauldron
  [[-60, 640, 110], [-90, 900, 74], [60, 1130, 60], [150, 1330, 54], [40, 1530, 72], [120, 1740, 160], [420, 1790, 84], [700, 1660, 58], [980, 1640, 56], [1180, 1430, 62], [1100, 1190, 74], [960, 980, 100]],
  // the slit in the south-east, with a round hole in it
  [[520, -470, 70], [700, -600, 40], [860, -760, 34], [1010, -900, 118], [1190, -1010, 34], [1330, -900, 30], [1400, -680, 36], [1290, -450, 48], [1120, -260, 80]],
];
const smoothed = (B: Bend[]): Bend[] => {
  const o: Bend[] = [];
  for (let i = 0; i + 1 < B.length; i++) {
    const a = B[Math.max(0, i - 1)], b = B[i], c = B[i + 1], d = B[Math.min(B.length - 1, i + 2)];
    for (let j = 0; j < 14; j++) { const u = j / 14; o.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u ** 3)) as Bend); }
  }
  o.push(B[B.length - 1]); return o;
};
export const GORGES = BENDS.map(smoothed), CANYON = GORGES[0];
const REACH = 420, AREA = GORGES.map((g) => [Math.min(...g.map((q) => q[0])) - REACH, Math.max(...g.map((q) => q[0])) + REACH, Math.min(...g.map((q) => q[1])) - REACH, Math.max(...g.map((q) => q[1])) + REACH]);
/** How far outside a gorge's bottom (below 0: over it; up to about REACH), how far along it (0 … 1), and how far from its middle. */
function gorge(k: number, x: number, z: number): [number, number, number] {
  const A = AREA[k]; if (x < A[0] || x > A[1] || z < A[2] || z > A[3]) return [REACH, 0, REACH + 60];
  const L = GORGES[k]; let D = 1e9, w = 40, at = 0;
  for (let i = 0; i + 1 < L.length; i++) {
    const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), q = (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2;
    if (q < D) { D = q; w = a[2] + (b[2] - a[2]) * t; at = (i + t) / (L.length - 1); }
  }
  D = Math.sqrt(D); return [D - w, at, D];
}

/** Rock needles: x, z, how thick, how high. */
export const NEEDLES: [number, number, number, number][] = [[-470, 640, 30, 250], [-600, 760, 25, 190], [-720, 690, 36, 310], [-560, 900, 22, 160], [-840, 820, 28, 240], [-700, 960, 34, 340], [-420, 860, 24, 210], [-880, 1010, 24, 180], [-560, 1080, 30, 280], [-960, 700, 26, 200], [-350, 730, 17, 120], [-760, 830, 18, 150],
  // and buttes, broad ones, on the plain
  [360, 640, 52, 110], [640, 470, 38, 170], [960, 610, 62, 150], [720, 90, 58, 96], [1010, 20, 78, 190], [330, 930, 44, 130], [250, -640, 46, 120], [700, -960, 54, 170], [330, -1010, 36, 105], [1230, 430, 46, 140], [-230, 1000, 40, 160], [120, -1350, 60, 180], [520, -1420, 40, 240]];
/** Places that stay open: x, z, how far. */
const OPEN: [number, number, number][] = [[-650, 850, 420], [760, 800, 440], [1080, 330, 420], [420, -1100, 420]];
/** Stone arches: x, z, how it is turned (0: you fly through going north), the opening's half width, how thick; and how high its middle stands. */
export const ARCHES: { x: number; z: number; yaw: number; R: number; r: number; up: number }[] = [
  { x: 0, z: 520, yaw: 0.1, R: 46, r: 13, up: 2 }, { x: -640, z: 640, yaw: -0.7, R: 34, r: 10, up: 6 }, { x: 420, z: 330, yaw: 1.0, R: 38, r: 11, up: 0 }, { x: 640, z: -520, yaw: 2.2, R: 40, r: 12, up: 3 }, { x: -790, z: 900, yaw: 0.5, R: 30, r: 9, up: 8 },
];

/** An arch is thicker at its feet: by how much, at this height (the sine of the angle). */
export const foot = (s: number) => 1 + 0.35 * Math.max(0, 0.6 - s);

/** How high the rock stands, so far inside its edge (m): a wall, a ledge, a wall, a ledge, a last wall. */
const wall = (d: number, H: number) => 0.44 * H * smooth(-3, 34, d) + 12 * smooth(30, 96, d) + 0.34 * H * smooth(90, 122, d) + 10 * smooth(120, 180, d) + 0.22 * H * smooth(170, 196, d);
/** Rubble at the foot of a wall. */
const rubble = (d: number, wide: number, high: number) => high * smooth(-wide, 6, d) ** 1.6;
/** Towers: one in each square, some high, some not. */
function towers(x: number, z: number, size: number, rough: number): number {
  const i = Math.floor(x / size), k = Math.floor(z / size); let m = 0;
  for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const p = i + a, q = k + b, h = hash(p + 311, q - 97), X = (p + 0.2 + 0.6 * hash(p, q + 7)) * size, Z = (q + 0.2 + 0.6 * hash(p - 5, q)) * size, r = size * (0.22 + 0.26 * hash(p + 9, q + 3)); m = Math.max(m, h * h * (1 - smooth(r * 0.45, r * 1.15, Math.hypot(x - X, z - Z) + rough * 0.7))); }
  return m;
}
/** How much of the high mountains there is in this direction: 1 in the north, 0 in the south. */
export const alpine = (x: number, z: number) => { const r = Math.hypot(x, z) || 1; return ((1 + (z * 0.985 - x * 0.17) / r) / 2) ** 2 * smooth(300, 900, r); };

/** The height over the plain, worked out in full. */
export function rise(x: number, z: number): number {
  const r = Math.hypot(x, z), A = alpine(x, z), calm = smooth(240, 520, Math.hypot(x - clamp(x, -10, 200), z)) * smooth(60, 160, Math.hypot(x, z - GATE.z));
  // flutes and buttresses: they shift where a wall stands, the same at every height
  const n1 = noise(x / 74, z / 74), n2 = noise(x / 31 + 5, z / 31), n3 = noise(x / 12.5, z / 12.5 + 9), rough = 15 * (1 - 2 * Math.abs(n1)) + 7 * (1 - 2 * Math.abs(n2)) + 2.6 * n3;
  let h = calm * (9 + 11 * fbm(x / 310, z / 310, 4) + 3.5 * (1 - Math.abs(noise(x / 95 + z / 260, z / 120))));
  // the mountains' edge round the plain, near in the north and far in the south; and the gorges that wander through them
  let edge = r - (1880 - 860 * A) + 130 * noise(x / 340, z / 340 + 5) + 55 * noise(x / 130 + 9, z / 130);
  for (const o of OPEN) edge = Math.min(edge, Math.hypot(x - o[0], z - o[1]) - o[2] + 50 * noise(x / 110, z / 110));
  const vx = x + 150 * noise(x / 260, z / 260 + 4), vz = z + 150 * noise(x / 260 - 7, z / 260), a = 0.6, ux = vx * a - vz * 0.8, uz = vx * 0.8 + vz * a, vein = Math.abs(noise(ux / 520 + 2.4, uz / 520 - 6.1) + 0.3 * noise(ux / 210, uz / 210 + 3)) * 400 - 50;
  // the high plain the red canyon lies in
  const g0 = gorge(0, x, z), g1 = gorge(1, x, z), g2 = gorge(2, x, z), slim = smooth(-330, -215, x);
  const red = Math.min(215 - 130 * slim - g0[2] + 40 * noise(x / 120 + 3, z / 120), (r - 330) * 1.2, x < 0 ? 1e3 : -1e3), se = Math.min(190 - g2[2] + 40 * noise(x / 120, z / 120 + 8), (Math.hypot(x - 230, z) - 480) * 1.0, x > 0 ? 1e3 : -1e3);
  const path = Math.min(g0[0], g1[0], g2[0]), land = Math.max(Math.min(edge, vein), red, se), d = Math.min(land, path) + rough;
  const H = land === red && red > edge ? 215 + 30 * noise(x / 260, z / 260) : land === se && se > edge ? 190 + 50 * noise(x / 260, z / 260) : (150 + 600 * A) * (0.86 + 0.42 * noise(x / 390 + 7, z / 390));
  if (d > -130) {
    h += Math.min(rubble(Math.max(edge, red, se) + rough, 60 + 60 * A, 24 + 46 * A), rubble(path + rough, 30, 26), rubble(Math.max(vein, -edge, red, se) + rough, 34, 30));
    if (d > -4) { h += wall(d, H); const up = smooth(110, 230, d); if (up > 0) h += up * (A * (300 * towers(x, z, 150, rough) + 120 * towers(x + 70, z - 40, 62, rough)) + (1 - A) * 46 * towers(x, z, 210, rough) + 14 * n1); }
  }
  // the bottoms go down below the water
  const deep = (g: [number, number, number]) => smooth(0, 0.17, g[1]) * smooth(1, 0.83, g[1]) * (1 - smooth(-4, 50, g[0]));
  const D0 = deep(g0), D1 = deep(g1), D2 = deep(g2), D3 = smooth(-0.15, 0.25, noise(x / 800 + 3, z / 800)) * (1 - smooth(0, 60, vein)) * smooth(40, 260, edge), down = Math.max(D0, D1, D2, D3), g = D0 === down ? g0 : D1 === down ? g1 : g2;
  if (down > 0) h = h * (1 - 0.9 * down * (1 - smooth(-6, 14, d))) - (74 + 5 * n1 - 30 * (D3 === down ? 0.2 : Math.min(1, g[2] / Math.max(20, g[2] - g[0])) ** 2)) * down;
  for (const n of NEEDLES) { const D = Math.hypot(x - n[0], z - n[1]); if (D < n[2] * 2.8) { const a = D + rough * 0.42, up = n[3] * (0.62 * (1 - smooth(n[2] * 0.72, n[2] * 1.02, a)) + 0.28 * (1 - smooth(n[2] * 0.42, n[2] * 0.62, a)) + 0.1 * (1 - smooth(n[2] * 0.9, n[2] * 2.6, a))); h += up * (1 + 0.012 * rough); } }
  // flat where the base stands
  return h * smooth(222, 330, Math.max(Math.hypot(x - clamp(x, -10, 190), z), 0));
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

/** What lies under a place: the ground, or the water over it. */
export const groundAt = (x: number, z: number) => Math.max(WATER, landAt(x, z));
/** The ground's height at a place, under water too. */
export function landAt(x: number, z: number): number {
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
