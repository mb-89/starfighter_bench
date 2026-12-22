// track.ts — the racing track of the training ground (docs/TRAINING.md), as numbers: a closed ribbon in the world, for the
// glider (glide.ts) and for the picture (systems/desert/track.ts) alike. From the straight on the plain through a gate into
// the eastern massif, down through a cavern, out again, through the rim into the slit canyon, round its lake, and back up.
// x, z, y as in terrain.ts; s: metres along it from the gate; u: metres to the right of its middle.
import { CELL, clamp, HALF, N, smooth } from "./shape.ts";

// What it asks of you, one thing after the other, and less time each time; after each lot a stretch where you can breathe and
// there is something to look at (how fast a bend can be taken: glide.ts):
//   the cave      a long wide bend: just steer; let go of the trigger, and look at the hall
//   the plain     straight on, breathe; then the short tunnel: steer the other way
//   into the slit canyon: lean in, or you do not get round
//   over its lake long bends, then one to lean in; up out of the canyon, straight, over a crest: breathe
//   the field     lean right; a straight to gather speed, and a hairpin: brake; and at once lean the other way: the gate
/** The places it goes through: x, z, y, half its width. The first one is the gate. */
const POINTS: [number, number, number, number][] = [
  [1500, 290, -14, 26], [1640, 290, -20, 24], [1770, 262, -38, 24], [1868, 180, -58, 26], [1912, 60, -68, 28], [1890, -65, -62, 26], [1800, -150, -42, 24], [1670, -172, -22, 24], [1500, -135, -19, 24], [1340, -85, -21, 22], [1195, -112, -22, 22], [1092, -225, -32, 24], [1125, -365, -50, 24], [1255, -450, -64, 22], [1370, -570, -72, 21], [1396, -730, -74, 21],
  [1328, -900, -72, 21], [1190, -1000, -76, 22], [1020, -960, -79, 24], [905, -830, -76, 22], [800, -700, -62, 21], [672, -590, -36, 22], [540, -485, -12, 24], [455, -370, -27, 24], [462, -275, -29, 24], [535, -212, -29, 24], [655, -212, -28, 25], [770, -222, -25, 26], [862, -186, -22, 27], [880, -112, -22, 27], [815, -52, -24, 26], [715, -44, -26, 24], [612, -40, -28, 24], [553, 20, -29, 24], [556, 105, -27, 24], [598, 180, -23, 25], [680, 242, -19, 26], [800, 286, -15, 28], [1000, 291, -14, 30], [1250, 290, -14, 30],
];
export const STEP = 4;
/** One place of it: the middle, the way it goes (level), its slope, its bank (radians; + : the right side is lower), half its width, how it bends (1/m, + to the left). */
export interface Bit { x: number; z: number; y: number; fx: number; fz: number; up: number; bank: number; w: number; bend: number }
export const TRACK: Bit[] = [];
{
  const n = POINTS.length, raw: number[][] = [];
  for (let i = 0; i < n; i++) { const a = POINTS[(i + n - 1) % n], b = POINTS[i], c = POINTS[(i + 1) % n], d = POINTS[(i + 2) % n]; for (let j = 0; j < 40; j++) { const u = j / 40; raw.push([0, 1, 2, 3].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u ** 3))); } }
  const at = [0]; for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = at[raw.length], m = Math.round(L / STEP); let k = 0;
  for (let i = 0; i < m; i++) { const s = (i / m) * L; while (at[k + 1] <= s) k++; const t = (s - at[k]) / (at[k + 1] - at[k]), a = raw[k], b = raw[(k + 1) % raw.length], q = a.map((v, j) => v + (b[j] - v) * t); TRACK.push({ x: q[0], z: q[1], y: q[2], w: q[3], fx: 0, fz: 0, up: 0, bank: 0, bend: 0 }); }
  // (evened out: the bends come and go softly, or the glider would feel every place above)
  const even = (key: "x" | "z" | "y" | "bend" | "bank", r: number, times: number) => { for (let t = 0; t < times; t++) { const v = TRACK.map((q) => q[key]); TRACK.forEach((q, i) => { let a = 0; for (let d = -r; d <= r; d++) a += v[(i + d + m) % m]; q[key] = a / (2 * r + 1); }); } };
  even("x", 5, 3); even("z", 5, 3); even("y", 6, 3);
  TRACK.forEach((q, i) => { const a = TRACK[(i + m - 1) % m], b = TRACK[(i + 1) % m], D = Math.hypot(b.x - a.x, b.z - a.z); q.fx = (b.x - a.x) / D; q.fz = (b.z - a.z) / D; q.up = (b.y - a.y) / D; });
  TRACK.forEach((q, i) => { const a = TRACK[(i + m - 1) % m], b = TRACK[(i + 1) % m]; q.bend = (a.fx * b.fz - a.fz * b.fx) / Math.hypot(b.x - a.x, b.z - a.z); });
  even("bend", 4, 2); TRACK.forEach((q) => { q.bank = clamp(-q.bend * 95, -0.55, 0.55); }); even("bank", 6, 2);
}
export const LAP = TRACK.length * STEP;
export const near = (s: number) => TRACK[((Math.round(s / STEP) % TRACK.length) + TRACK.length) % TRACK.length];
/** A place on it, between its bits. */
export function bit(s: number): Bit {
  const n = TRACK.length, q = ((s / STEP) % n + n) % n, i = Math.floor(q), t = q - i, a = TRACK[i], b = TRACK[(i + 1) % n], o = {} as Bit;
  for (const k of ["x", "z", "y", "fx", "fz", "up", "bank", "w", "bend"] as const) o[k] = a[k] + (b[k] - a[k]) * t; return o;
}
/** Where a place in the world is on it: s and u; from = where it was a moment ago (else it looks everywhere). */
export function along(x: number, z: number, from?: number): { s: number; u: number } {
  const n = TRACK.length; let best = 0, D = 1e18; const look = (i: number) => { const k = ((i % n) + n) % n, q = TRACK[k], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < D) { D = d; best = k; } };
  if (from === undefined) for (let i = 0; i < n; i++) look(i); else { const c = Math.round(from / STEP); for (let i = -12; i <= 12; i++) look(c + i); }
  const q = TRACK[best], dx = x - q.x, dz = z - q.z, t = dx * q.fx + dz * q.fz, s = best * STEP + t, p = bit(s); return { s: ((s % LAP) + LAP) % LAP, u: (x - p.x) * p.fz - (z - p.z) * p.fx };
}
/** How high its surface is, so far beside its middle. */
export const surface = (b: Bit, u: number) => b.y - Math.sin(b.bank) * u;

/** The caves it goes through: from s to s, and how far the rock is from the middle (half width; the roof is `high` over it). */
export const CAVES = [{ from: 0, to: 0, wide: 34, high: 30, hall: 92, tall: 88 }, { from: 0, to: 0, wide: 30, high: 26, hall: 30, tall: 26 }];
{ const s = (x: number, z: number) => along(x, z).s; CAVES[0].to = s(1690, -170); CAVES[1].from = s(1330, -84); CAVES[1].to = s(1165, -130); }
/** The cave at s: how wide (half) and how high it is there, or null. */
export function cave(s: number): { w: number; h: number } | null {
  for (const c of CAVES) if (s >= c.from && s <= c.to) { const t = (s - c.from) / (c.to - c.from), k = smooth(0.24, 0.46, t) * (1 - smooth(0.62, 0.84, t)); return { w: c.wide + (c.hall - c.wide) * k, h: c.high + (c.tall - c.high) * k }; }
  return null;
}
/** Two gates: A at s = 0, in the mountain, straight ahead when you come in; and B, out on the plain, where a lap ends. It can be
 *  driven the other way round, too. From B on to A it lies open: no rail, you may leave it there (up to just before A). */
export const GATE_B = Math.round(along(555, 92).s / STEP) * STEP;
export const OPEN = { from: GATE_B, to: along(1330, 290).s };
{ const n = TRACK.length, k = GATE_B / STEP; for (let i = k; i < n; i++) TRACK[i].bank *= 1 - 0.8 * smooth(0, 12, i - k) * (1 - smooth(n - 14, n, i)); } // (nearly level there: no wall for who comes from the side)
/** Between the gates, on the outside. */
export const outside = (s: number) => s >= GATE_B;
export const railed = (s: number) => s < OPEN.from || s > OPEN.to;

/** The ground is made to fit it, once (g: the heights, as in terrain.ts): cut away where it would stand in the way; brought up to
 *  its edge between the gates, so that you can drive onto it from anywhere; and kept over the roofs of the caves. */
export function* bed(g: Float32Array): Generator<void, void> {
  const S = N + 1, low = new Float32Array(S * S).fill(1e9), high = new Float32Array(S * S).fill(-1e9), flat = new Float32Array(S * S), to = new Float32Array(S * S); let c = 0;
  for (let i = 0; i < TRACK.length; i++) {
    const s = i * STEP, b = TRACK[i], k = cave(s), in_ = k && cave(s - 24) && cave(s + 24), deep = k && cave(s - 52) && cave(s + 52), open = outside(s), R = deep ? k.w + 40 : open ? 110 : 60; if (in_ && !deep) continue;
    const i0 = Math.ceil((b.x - R + HALF) / CELL), i1 = Math.floor((b.x + R + HALF) / CELL), j0 = Math.ceil((b.z - R + HALF) / CELL), j1 = Math.floor((b.z + R + HALF) / CELL);
    for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) {
      const x = q * CELL - HALF - b.x, z = j * CELL - HALF - b.z; if (Math.abs(x * b.fx + z * b.fz) > STEP) continue; // (every place by the bit beside it)
      const u = x * b.fz - z * b.fx, e = Math.abs(u), n = j * S + q;
      if (deep) { const r = e / (k.w + 6), t = b.y + k.h * Math.sqrt(Math.max(0, 1 - r * r)) + 9 - Math.max(0, e - k.w - 6) * 1.6; if (t > high[n]) high[n] = t; continue; }
      const top = surface(b, clamp(u, -b.w, b.w));
      if (open) { const w = 1 - smooth(b.w + 6, R, e); if (w > flat[n]) { flat[n] = w; to[n] = top - 0.7; } }
      else low[n] = Math.min(low[n], top - 3 + Math.max(0, e - b.w - 7) * 2.4);
    }
    if (++c % 30 === 0) yield;
  }
  for (let k = 0; k < g.length; k++) { if (g[k] < high[k]) g[k] = high[k]; if (flat[k]) g[k] += (Math.min(to[k], low[k]) - g[k]) * flat[k]; if (g[k] > low[k]) g[k] = low[k]; }
}
