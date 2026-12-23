// minegear.ts — what was built into the rock of the mine: frames that hold the shafts, lamps, pipes, the collar of its mouth, props,
// steel walls with a slit, the machines of the ore hall, the station in the cavern, what has come down in the way out. All that stands
// still is laid in the world like the rock (minerock.ts), in stretches of one shape each, with the lamps' light in it (minelight.ts);
// what moves (crushers, skips, cutters' heads, gates) is made here once, round its own middle, and set by mineway.ts.
import * as THREE from "three";
import { rng } from "../../core/math.ts";
import { frameAt } from "../../sim/mission/rail.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { SOLIDS } from "../../sim/mission/level1.ts";
import { CAVE, CURTAINS, FENCES, GUNS, JAW, PLACE, SKIPS, SLITS, gunY, tubeAt } from "../../sim/mission/mine.ts";
import { Shape, type Fin } from "./passages.ts";
import { COLD, LAMPS, RIBS, bake, type Lamp } from "./minelight.ts";
import { outline, piece, skin, type Piece } from "./minerock.ts";
import { f, grownAt, noise, type V } from "./mineplace.ts";
import { DEEP, NEST, VEILS } from "../../sim/mission/deep.ts";

const A = MINE.at, TAU = Math.PI * 2, LONG = 240;
type P2 = [number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const ringOf = (n: number, r: number, turn = 0.5): P2[] => Array.from({ length: n }, (_, i) => { const a = ((i + turn) / n) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
export const rect = (w: number, h: number, x = 0, y = 0): P2[] => [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]];

/** A frame of axes to build in: right, up, on; and how to put something there. Shapes made in the world, or round a thing's own middle. */
export class Build {
  s!: Shape; constructor(private place: (s: number, x: number, y: number) => V, private pick: (s: number) => Shape) {}
  p(s: number, x: number, y: number): V { return this.place(s, x, y); }
  axes(s: number): [V, V, V] { const o = this.p(s, 0, 0); return [add(this.p(s, 1, 0), o, -1), [0, 1, 0], add(this.p(s - 0.5, 0, 0), this.p(s + 0.5, 0, 0), -1)]; }
  /** Half as wide, as high, as long. k: its near end smaller by this. */
  box(s: number, x: number, y: number, w: number, h: number, l: number, fin: Fin, k = 1, lamp?: V) { const S = this.pick(s), [X, , Z] = this.axes(s); if (lamp) S.lamp = lamp.map((c) => c * 0.75) as V; S.box(this.p(s, x, y), [X[0] * w, 0, X[2] * w], [0, h, 0], [Z[0] * l, 0, Z[2] * l], fin, k); }
  /** Something with this outline (against the clock, as you fly), from a to b along the way. */
  bar(a: number, b: number, out: P2[] | ((s: number) => P2[]), fin: Fin, step = 12, lids = true) { const n = Math.max(1, Math.round((b - a) / step)), R = Array.from({ length: n + 1 }, (_, i) => { const s = a + ((b - a) * i) / n; return (typeof out === "function" ? out(s) : out).map(([x, y]) => this.p(s, x, y)); }); for (let j = 1; j <= n; j++) { const S = this.pick(a + ((b - a) * (j - 0.5)) / n); S.hull(R[j], R[j - 1], fin, false, false); } if (lids) { this.pick(a).lid(R[0], fin); this.pick(b).lid([...R[n]].reverse(), fin); } }
  /** From one place to another, square, half as thick as r; u: what stays up. */
  beam(a: V, b: V, r: number, fin: Fin, s: number, r2 = r) { const z = unit(add(a, b, -1)), X = unit(cross(Math.abs(z[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], z)), Y = cross(z, X), c = add(a, b).map((v) => v / 2) as V, l = Math.hypot(...add(a, b, -1)) / 2; this.pick(s).box(c, X.map((v) => v * r) as V, Y.map((v) => v * r2) as V, z.map((v) => v * l) as V, fin); }
  /** A ladder of steel between two places: four rails and what crosses between them. w: half as wide. */
  truss(a: V, b: V, w: number, fin: Fin, s: number, every = w * 3.2, r = w * 0.16) {
    const z = unit(add(a, b, -1)), X = unit(cross(Math.abs(z[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], z)), Y = cross(z, X), L = Math.hypot(...add(a, b, -1)), n = Math.max(1, Math.round(L / every)), c = (t: number, i: number): V => { const [u, v] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i & 3], q = add(a, z, -L * t); return add(add(q, X, u * w), Y, v * w); };
    for (let i = 0; i < 4; i++) { this.beam(c(0, i), c(1, i), r, fin, s); for (let j = 0; j < n; j++) this.beam(c(j / n, (i + j) & 3), c((j + 1) / n, (i + j + 1) & 3), r * 0.6, "metal", s); }
  }
  /** A frame round the way: from a to b, its outer edge o, its inner edge that much further in (or outlines). */
  frame(a: number, b: number, o: P2[], i: P2[], fin: Fin) {
    const S = this.pick((a + b) / 2), n = o.length, q = (s: number, l: P2[]) => l.map(([x, y]) => this.p(s, x, y)), oa = q(a, o), ob = q(b, o), ia = q(a, i), ib = q(b, i);
    for (let k = 0; k < n; k++) { const l = (k + 1) % n; S.quad(ia[k], ia[l], ib[l], ib[k], fin, [true, false, true, false]); S.quad(oa[k], oa[l], ia[l], ia[k], fin, [false, false, true, false]); S.quad(ob[l], ob[k], ib[k], ib[l], fin, [false, false, true, false]); S.quad(oa[l], oa[k], ob[k], ob[l], fin, [true, false, true, false]); }
  }
}
const oval = (W: number, H: number, cy: number, n = 14): P2[] => Array.from({ length: n }, (_, k) => { const [x, y] = outline(((k + 0.5) / n) * TAU, W, H); return [x, cy + y]; });

/** All that stands still in the shafts (mat) and the cavern (cave). */
export function createGear(mat: THREE.Material, cave: THREE.Material): { shafts: Piece[]; cavern: Piece[] } {
  const parts = new Map<number, Shape>(), place = (s: number, x: number, y: number): V => { frameAt(A + s, f); return [f.x + x * Math.cos(f.h), y, f.z - x * Math.sin(f.h)]; };
  const B = new Build(place, (s) => { const k = Math.floor(s / LONG); let q = parts.get(k); if (!q) parts.set(k, (q = new Shape())); return q; }), r = rng(9120);

  // ── the lamps: a dark box, and the face that shines ──
  const cavern = new Shape(), C = CAVE.d - A, K = new Build(place, () => cavern);
  for (const l of LAMPS) {
    const G = l.set ? K : B, [X, , Z] = G.axes(l.s), n = unit(add(add([0, l.n[1], 0], X, l.n[0]), Z, -l.n[2])), u = unit(cross(Math.abs(n[1]) > 0.9 ? X : [0, 1, 0], n)), v = cross(n, u), o = G.p(l.s, l.x, l.y), S = l.set ? cavern : parts.get(Math.floor(l.s / LONG)) ?? (B.box(l.s, l.x, l.y, 0.01, 0.01, 0.01, "dark"), parts.get(Math.floor(l.s / LONG))!), w = l.w, t = (a: V, k: number) => a.map((q) => q * k) as V;
    S.box(add(o, n, -w * 0.42), t(u, w), t(v, w * 0.62), t(n, w * 0.42), "dark", 1.12); S.lamp = l.c.map((c) => c * 0.95 + 0.05) as V; S.box(add(o, n, 0.02), t(u, w * 0.86), t(v, w * 0.48), t(n, 0.05), "lamp"); S.box(add(o, n, -w * 0.9), t(u, w * 0.3), t(v, w * 0.3), t(n, w * 0.3), "metal");
  }
  // ── the frames that hold the shafts ──
  RIBS.forEach((s, k) => {
    const [W, H, cy] = skin(s), a = W < 34 ? 1 : 1.3; if (s > DEEP.at && k % 5 === 2) return; // (some have come down)
    B.frame(s - a, s + a, oval(W + 3, H + 3, cy), oval(W - 3.2, H - 3.2, cy), k % 3 ? "paint" : "metal"); B.frame(s - a * 0.45, s + a * 0.45, oval(W - 3, H - 3, cy), oval(W - 4, H - 4, cy), "plate");
    for (const q of [-1, 1]) { B.box(s, q * (W - 3.6), cy, 0.9, 5, a + 0.5, k % 2 ? "stripe" : "plate"); B.box(s, q * (W - 4), cy - H * 0.62, 2, 2.2, a + 0.9, "metal"); }
  });
  // ── pipes and a cable tray, that run with you ──
  const stretch: [number, number][] = [[PLACE.mouth + 6, 2600], [2905, 3634], [3856, 3925], [4530, PLACE.neck + 130], [DEEP.at + 4, 7230], [7290, DEEP.slabs - 40], [PLACE.shaft + 6, PLACE.exit - 14]];
  for (const [a, b] of stretch) for (const [q, dy, R, fin] of [[1, 0.6, 1.5, "metal"], [1, 0.72, 0.9, "stripe"], [-1, 0.64, 1.1, "plate"]] as [number, number, number, Fin][]) B.bar(a, b, (s) => { const [W, H, cy] = skin(s), [x, y] = outline(-dy, W - 1.5, H - 1.5); return ringOf(7, R).map(([u, v]) => [q * x + u, cy + y + v]); }, fin, 14);
  for (const [a, b] of stretch) B.bar(a, b, (s) => { const [W, H, cy] = skin(s), [x, y] = outline(1.05, W - 1.4, H - 1.4); return rect(1.6, 0.35, -x, cy + y); }, "dark", 14);

  // ── the mouth: a collar in the rock, with arms that stand out from it ──
  {
    const s = PLACE.mouth, [W, H, cy] = skin(s), n = 20; B.frame(s - 13, s + 3, oval(W + 22, H + 20, cy, n), oval(W + 0.6, H + 0.6, cy, n), "paint"); B.frame(s - 15, s - 12.4, oval(W + 16, H + 14.5, cy, n), oval(W - 0.4, H - 0.4, cy, n), "plate"); B.frame(s - 16.2, s - 14.6, oval(W + 4, H + 4, cy, n), oval(W - 1.4, H - 1.4, cy, n), "stripe"); B.frame(s - 3, s + 9, oval(W + 5, H + 5, cy, n), oval(W - 2.4, H - 2.4, cy, n), "metal");
    for (let k = 0; k < 20; k++) { const [x, y] = outline(((k + 0.5) / 20) * TAU, W + 9, H + 8); B.box(s - 16, x, cy + y, 1.5 + r() * 2.4, 1.5 + r() * 2.2, 1 + r() * 2.6, k % 4 === 0 ? "stripe" : k % 2 ? "metal" : "paint"); }
    for (const [q, L] of [[0.42, 96], [2.6, 120], [3.92, 84], [5.6, 104]] as P2[]) { // booms: out over the rock and forward, with a lamp at the end
      const [x0, y0] = outline(q, W + 18, H + 16), x1 = x0 + Math.cos(q) * L * 0.62, y1 = cy + y0 + Math.sin(q) * L * 0.62; B.truss(B.p(s - 6, x0, cy + y0), B.p(s - 24 - L * 0.62, x1, y1), 3.2, "paint", s - 30); B.box(s - 26 - L * 0.62, x1, y1, 4.4, 4.4, 4, "plate"); B.box(s - 31 - L * 0.62, x1, y1, 1, 1, 1.4, "warn");
    }
    for (const [x, y] of [[-95, 40], [105, 52], [70, -80], [-120, -64], [16, 112]]) { B.beam(B.p(s - 25, x, y), B.p(s + 40, x * 1.02, y * 1.02), 1.1, "metal", s); B.box(s - 6, x + 9, y - 3, 6, 4, 9, "paint"); B.box(s - 8, x + 9, y - 3, 6.4, 1.2, 9.4, "stripe"); }
  }
  // ── props in the way, and towers in the hall: posts with what crosses between them ──
  for (const q of SOLIDS) if (q.mine === "strut") {
    const s = q.d - A, [, H, cy] = skin(s), lo = cy - H - 14, hi = cy + H + (q.hw > 2 ? 26 : 8), w = q.hw * 0.86; B.truss(B.p(s, q.x, hi), B.p(s, q.x, lo), w, "paint", s, w * 2.3, w * 0.17);
    for (let y = lo + 4; y < hi; y += 15) B.box(s, q.x, y, q.hw * 1.02, 1.1, q.hd * 1.02, "stripe"); B.box(s, q.x, cy, q.hw * 0.5, H, q.hd * 0.5, "dark"); for (const y of [cy - 9, cy + 9]) B.box(s - q.hd - 0.2, q.x, y, q.hw * 0.7, 0.35, 0.25, "lamp", 1, COLD);
  }
  // ── the slits: a wall of plates, its edges lit ──
  for (const Z of SLITS) {
    const [W, H, cy] = skin(Z.s), a = Z.s - Z.len / 2, b = Z.s + Z.len / 2, T = H + 6; for (const k of [-1, 1]) {
      const e = Z.x + k * Z.half, far = k * (W + 10), w = Math.abs(far - e) / 2, m = (far + e) / 2; B.box(Z.s, m, cy, w, T, Z.len / 2 - 0.6, "paint"); B.box(Z.s, e + k * 1.6, cy, 1.6, T, Z.len / 2, "plate");
      B.box(a - 0.25, e + k * 1.1, cy, 0.55, H * 0.94, 0.3, "lamp", 1, [1, 0.62, 0.22]); for (let y = -4; y <= 4; y++) { B.box(a - 0.1, e + k * 4.3, cy + y * 6.4, 0.9, 2.1, 0.5, "stripe"); B.box(a - 0.3, e + k * (9 + (y & 1) * 3), cy + y * 6.4, 2.6, 2.4, 0.8, y % 3 ? "metal" : "paint"); }
      for (let l = a + 3; l < b; l += 6) B.box(l, e + k * 0.12, cy, 0.14, H * 0.9, 0.3, "lamp", 1, [1, 0.62, 0.22]);
    }
  }
  // ── the curtains' frames ──
  for (const q of CURTAINS) { const [W, H, cy] = skin(q.s); B.frame(q.s - 1.6, q.s + 1.6, oval(W + 4, H + 4, cy), oval(W - 4.6, H - 4.6, cy), "metal"); B.frame(q.s - 0.6, q.s + 0.6, oval(W - 4.5, H - 4.5, cy), oval(W - 5.4, H - 5.4, cy), "plate"); for (let k = 0; k < 10; k++) { const [x, y] = outline(((k + 0.5) / 10) * TAU, W - 5, H - 5); B.box(q.s, x, cy + y, 1.2, 1.2, 2.2, "lamp", 1, q.pol ? [0.62, 0.2, 1] : [0.2, 0.62, 1]); } }
  // ── the crushers' guides, and the cutters' rails ──
  for (const s of [3650, 3745, 3840]) { const [W, H, cy] = skin(s); for (const k of [-1, 1]) { B.frame(s + k * 7.4 - 1.4, s + k * 7.4 + 1.4, oval(W + 4, H + 4, cy), oval(W - 3.6, H - 3.6, cy), "paint"); B.frame(s + k * 9 - 0.3, s + k * 9 + 0.3, oval(W + 1, H + 1, cy), oval(W - 2.8, H - 2.8, cy), "stripe"); for (const q of [-1, 1]) B.box(s, q * (W - 2), cy, 1.6, H + 5, 5.8, "metal"); } }
  for (const F of FENCES) { const s1 = F.s + (F.n - 1) * F.step; B.bar(F.s - 6, s1 + 6, (s) => { const [w, lo, hi] = tubeAt(s), x = (w + 8.6) * Math.cos(F.a), y = (lo + hi) / 2 + ((hi - lo) / 2 + 8.6) * Math.sin(F.a), c = Math.cos(F.a), n = Math.sin(F.a), q = (u: number, v: number): P2 => [x + c * u - n * v, y + n * u + c * v]; return [q(-1, -2.6), q(5, -2.6), q(5, 2.6), q(-1, 2.6)]; }, "paint", 9); }
  // ── the guns' feet ──
  for (const [s, x, up] of GUNS) { const y = gunY(s, up), [, H, cy] = skin(s), e = cy - up * (H + 16), m = (y - up * 2.2 + e) / 2; B.box(s, x, m, 3.2, Math.abs(y - up * 2.2 - e) / 2, 3.2, "paint"); B.box(s, x, y - up * 1.8, 5.4, 0.9, 5.4, "plate"); B.box(s, x, y - up * 3.6, 4.4, 0.9, 4.4, "stripe"); }
  // ── the holes the skips go through, and their cables ──
  for (const [s, , y] of SKIPS) {
    const [W] = skin(s); for (const k of [-1, 1]) { const x = k * (W - 2); for (const q of [-1, 1]) { B.box(s + q * 14.5, x, y, 3.4, 13.5, 1.7, "paint"); B.box(s, x, y + q * 11.8, 3.4, 1.7, 14, q > 0 ? "stripe" : "metal"); B.box(s + q * 12.4, x - k * 3.5, y, 0.25, 9, 0.35, "lamp", 1, [1, 0.62, 0.22]); } for (let d = 14; d < 50; d += 17) { B.box(s, k * (W + d), y + 9.8, 0.8, 1, 13, "metal"); B.box(s, k * (W + d), y + 9, 0.7, 0.3, 4, "lamp", 1, [1, 0.5, 0.16]); } }
    B.box(s, 0, y + 9.4, W + 54, 0.16, 0.16, "metal"); B.box(s, 0, y + 8.6, W + 54, 0.12, 0.12, "dark");
  }
  // ── the gallery's and the hall's machines, along both walls ──
  for (let s = 2618; s < 2905; s += 41) { const [W, H, cy] = skin(s); B.box(s, 0, cy + H - 1, W * 0.8, 1.6, 1.6, "paint"); B.box(s, 0, cy + H + 5, 2, 6, 1.6, "metal"); for (const q of [-1, 1]) B.beam(B.p(s, q * W * 0.8, cy + H - 1), B.p(s, q * (W + 8), cy + H * 0.45), 1.3, "paint", s); }
  for (let s = 3950; s < 4530; s += 47.5) {
    const [W, H, cy] = skin(s), top = cy + H + 3; B.truss(B.p(s, -W * 0.95, top), B.p(s, W * 0.95, top), 2.4, "paint", s, 9); for (const q of [-1, 1]) { B.beam(B.p(s, q * W * 0.95, top + 2), B.p(s, q * (W + 14), cy + 6), 2, "paint", s); B.box(s, q * (W * 0.42), top - 3.4, 1.4, 1.2, 9, "stripe"); }
    for (const q of [-1, 1]) {
      const x = q * (W - 1), y = cy - H + 4, k = Math.floor(r() * 4), S = s + 22 + r() * 6; if (k === 0) { B.bar(S - 13, S + 13, ringOf(10, 8).map(([u, v]) => [x + u + q * 3, y + 7 + v] as P2), "plate", 30); for (const l of [-9, 0, 9]) B.bar(S + l - 1, S + l + 1, ringOf(10, 8.5).map(([u, v]) => [x + u + q * 3, y + 7 + v] as P2), "stripe", 30); B.box(S, x, y - 4, 6, 4, 11, "metal"); } // a tank
      else if (k === 1) { B.box(S, x + q * 2, y + 18, 9, 5, 9, "paint"); B.box(S, x + q * 2, y + 8, 5, 6, 5, "metal"); B.box(S, x + q * 2, y + 23.5, 9.6, 0.9, 9.6, "stripe"); for (const l of [-7, 7]) B.box(S + l, x - q * 5, y + 5, 0.9, 14, 0.9, "metal"); B.box(S, x - q * 7.2, y + 18, 0.3, 1.2, 5, "lamp", 1, [1, 0.5, 0.16]); } // a hopper
      else if (k === 2) { for (let j = 0; j < 5; j++) B.box(S - 10 + j * 5, x + q * 3, y + 6 + 4 * r(), 5 + r() * 3, 9 + r() * 7, 1.9, j % 2 ? "metal" : "paint"); B.box(S, x + q * 1, y - 2, 8, 3.5, 13, "plate"); } // its drive
      else { B.box(S, x, y + 9, 6, 12, 8, "paint"); B.box(S, x - q * 6.2, y + 13, 0.4, 5, 6, "dark"); B.box(S, x - q * 6.6, y + 9.6, 0.3, 0.5, 6, "lamp", 1, [0.62, 0.86, 1]); B.box(S + 11, x, y + 2, 5, 6, 3, "stripe"); }
    }
  }
  for (const q of [-1, 1]) { B.bar(3938, 4520, (s) => rect(3.4, 0.7, q * (skin(s)[0] - 11), skin(s)[2] - skin(s)[1] + 5), "dark", 30); B.bar(3938, 4520, (s) => rect(0.5, 1.4, q * (skin(s)[0] - 7.2), skin(s)[2] - skin(s)[1] + 5.4), "stripe", 30); for (let s = 3950; s < 4520; s += 24) B.box(s, q * (skin(s)[0] - 11), skin(s)[2] - skin(s)[1] - 2, 2.6, 7, 0.9, "metal"); } // two belts
  // ── what has come down in the way out: girders right across, gates that stuck half shut ──
  for (const q of SOLIDS) if (q.mine === "fallen" || q.mine === "gate") {
    const s = q.d - A; if (q.mine === "fallen") { B.box(s, q.x, q.y, q.hw, q.hh * 0.42, q.hd * 0.42, "dark"); for (const k of [-1, 1]) { B.box(s, 0, q.y + k * q.hh * 0.86, q.hw, q.hh * 0.14, q.hd, "paint"); } for (let x = -q.hw; x < q.hw - 5; x += 8) { B.box(s, x + 4, q.y, 0.55, q.hh * 0.8, q.hd * 0.9, "metal"); } for (const x of [-14, 0, 14]) B.box(s - q.hd - 0.15, x, q.y, 2.2, 0.5, 0.2, "lamp", 1, [1, 0.12, 0.03]); }
    else { B.box(s, q.x, q.y, q.hw, q.hh, q.hd * 0.8, "paint"); const up = q.rot === 0 || q.rot === 2, e = q.rot === 0 ? 1 : q.rot === 2 ? -1 : q.rot === 1 ? -1 : 1, n = 9; for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * 2 - 1; if (up) B.box(s, q.x + t * q.hw, q.y + e * (q.hh - 1.3), (q.hw / n) * 0.96, 1.35, q.hd, i % 2 ? "stripe" : "dark"); else B.box(s, q.x + e * (q.hw - 1.3), q.y + t * q.hh, 1.35, (q.hh / n) * 0.96, q.hd, i % 2 ? "stripe" : "dark"); } if (up) B.box(s - q.hd - 0.1, q.x, q.y + e * (q.hh - 4), q.hw * 0.8, 0.45, 0.2, "lamp", 1, [1, 0.12, 0.03]); else B.box(s - q.hd - 0.1, q.x + e * (q.hw - 4), q.y, 0.45, q.hh * 0.8, 0.2, "lamp", 1, [1, 0.12, 0.03]); }
  }
  { const s = NEST.at + 120, [W, H, cy] = skin(s); B.frame(s - 7, s + 7, oval(W + 60, H + 60, cy, 20), oval(W - 3.4, H - 3.4, cy, 20), "paint"); B.frame(s - 8.4, s - 6.6, oval(W + 2, H + 2, cy, 20), oval(W - 4.6, H - 4.6, cy, 20), "stripe"); for (let i = 0; i < 20; i++) { const [x, y] = outline(((i + 0.5) / 20) * TAU, W - 1, H - 1); B.box(s - 8, x, cy + y, 1.6, 1.6, 1.4, i % 2 ? "metal" : "plate"); } }
  { const s = PLACE.exit, [W, H, cy] = skin(s - 4); B.frame(s - 6, s + 12, oval(W + 24, H + 22, cy, 20), oval(W - 1, H - 1, cy, 20), "paint"); B.frame(s - 9, s - 5, oval(W + 4, H + 4, cy, 20), oval(W - 2.4, H - 2.4, cy, 20), "stripe"); }

  // ── the cavern: a frame round each of its two holes, and the station in the middle ──
  for (const [s, k] of [[5300, 1], [6420, -1]]) { const [W, H, cy] = skin(s); K.frame(s - 9, s + 9, oval(W + 24, H + 22, cy, 20), oval(W - 0.8, H - 0.8, cy, 20), "paint"); K.frame(s + k * 8 - 1.4, s + k * 8 + 2.4, oval(W + 9, H + 9, cy, 20), oval(W - 2, H - 2, cy, 20), "stripe"); for (let i = 0; i < 12; i++) { const [x, y] = outline(((i + 0.5) / 12) * TAU, W + 16, H + 15); K.box(s + k * 10, x, cy + y, 2.4, 2.4, 1.6, i % 3 ? "metal" : "plate"); K.box(s + k * 11.8, x, cy + y, 0.8, 0.8, 0.3, "lamp", 1, [1, 0.5, 0.16]); } }
  const at = (a: number, R: number, y: number): V => K.p(C + Math.cos(a) * R, Math.sin(a) * R, y), S = cavern;
  const drum = (y0: number, y1: number, r0: number, r1: number, fin: Fin, n = 16, turn = 0.5) => { const o = (R: number, y: number) => Array.from({ length: n }, (_, i) => at(((i + turn) / n) * TAU, R, y)); S.hull(o(r0, y0), o(r1, y1), fin); };
  drum(-170, 230, 21, 21, "dark", 12); // its shaft: down to the ore, up through the roof
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; K.beam(at(a, 24, -170), at(a, 24, 228), i % 3 ? 1.6 : 2.6, i % 3 ? "metal" : "paint", C); }
  // decks where you fly: not wider than its body may be
  for (let y = -92, i = 0; y < 126; y += 15.5, i++) { const R = [36, 33, 38, 31][i % 4]; drum(y, y + 2.2, R, R, i % 2 ? "paint" : "plate"); if (i % 4 === 0) { drum(y + 2.2, y + 12, 31, 31, "paint"); for (let k = 0; k < 16; k++) { if ((k * 7 + i) % 5 === 0) continue; const a = (k / 16) * TAU, p = at(a, 31, y + 7.5), q = at(a, 32, y + 7.5), n = unit(add(q, p, -1)), u = cross([0, 1, 0], n); S.lamp = [0.9, 0.66, 0.34]; S.box(p, u.map((v) => v * 3.4) as V, [0, 0.9, 0], n.map((v) => v * 0.35) as V, "lamp"); } } else if (i % 4 === 2) { drum(y + 2.2, y + 8, 28, 26, "metal", 8); for (let k = 0; k < 8; k++) { const a = ((k + 0.5) / 8) * TAU; K.beam(at(a, 36, y + 2), at(a, 27, y + 14), 0.9, "stripe", C); } } else for (let k = 0; k < 6; k++) { const a = ((k + r()) / 6) * TAU, w = 2 + r() * 3; K.beam(at(a, 27, y + 2), at(a, 27, y + 6 + r() * 6), w, k % 2 ? "plate" : "paint", C, 3 + r() * 2); } }
  // over it, out of your reach: the hall where the ore is melted, held by arms from the rock
  drum(138, 148, 44, 74, "paint"); drum(148, 176, 78, 78, "paint", 16); drum(176, 184, 82, 60, "plate"); drum(150, 153, 81, 81, "stripe"); drum(170, 172, 81, 81, "metal");
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, p = at(a, 79, 161), n = unit(add(at(a, 80, 161), p, -1)), u = cross([0, 1, 0], n); S.lamp = [1, 0.5, 0.16]; if (i % 4 !== 1) S.box(p, u.map((v) => v * 9) as V, [0, 3, 0], n.map((v) => v * 0.6) as V, i % 2 ? "lamp" : "dark"); }
  for (let i = 0; i < 6; i++) { const a = ((i + 0.3) / 6) * TAU; K.truss(at(a, 76, 163), at(a, 540, 150 + 12 * (i % 2)), 5.5, "paint", C, 26); for (let q = 150; q < 520; q += 95) { const p = at(a, q, 150 + (12 * (i % 2) * q) / 540); K.beam(p, add(p, [0, 1, 0], -9), 0.5, "metal", C); } }
  // under it: its feet on the floor, a deck with silos, belts to it from all sides
  drum(-120, -112, 96, 100, "paint", 20); drum(-112, -110.6, 101, 101, "stripe", 20); drum(-108, -100, 40, 34, "metal");
  for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * TAU; K.beam(at(a, 92, -116), at(a, 150, -178), 4, "paint", C); const R = 66 + 12 * (i % 2); if (i % 3) { const o = (R1: number, y: number): V[] => ringOf(10, R1, 0.5).map(([u, v]) => K.p(C + Math.cos(a) * R + v, Math.sin(a) * R + u, y)); S.hull(o(8, -112), o(8, -106), "paint"); } else for (let k = 0; k < 3; k++) K.box(C + Math.cos(a) * R, Math.sin(a) * R + k * 5 - 5, -109, 2.2, 3, 6, k % 2 ? "stripe" : "metal"); }
  for (let i = 0; i < 5; i++) { const a = ((i + 0.62) / 5) * TAU; K.truss(at(a, 98, -122), at(a, 470, -141), 5, "paint", C, 24); K.beam(at(a, 98, -116.2), at(a, 470, -135.2), 4.4, "dark", C, 0.6); for (let q = 150; q < 470; q += 80) K.beam(at(a, q, -124), at(a, q, -186), 2.4, "metal", C); }
  // on the ledges: masts for the floods, sheds, a drill rig now and then
  for (const l of LAMPS) if (l.set && Math.hypot(l.x, l.s - C) > 300) { const a = Math.atan2(l.x, l.s - C); K.beam(at(a, 530, l.y), at(a, 600, l.y - 6), 1.6, "metal", C); K.beam(at(a, 533, l.y + 3), at(a, 533, l.y - 13), 1.4, "paint", C); }
  for (let i = 0; i < 22; i++) { const a = ((i + r() * 0.7) / 22) * TAU, j = i % 3, R = [488, 522, 505][j], y = [-146, -127, -131][j], w = 6 + r() * 9, h = 5 + r() * 8, c = at(a, R, y + h), n = unit(add(at(a, R + 1, 0), at(a, R, 0), -1)), u = cross([0, 1, 0], n); S.box(c, u.map((v) => v * w) as V, [0, h, 0], n.map((v) => v * 6) as V, i % 2 ? "paint" : "plate"); S.box(add(c, [0, 1, 0], h), u.map((v) => v * w * 1.04) as V, [0, 0.8, 0], n.map((v) => v * 6.3) as V, "stripe"); S.lamp = [0.9, 0.62, 0.3]; for (const k of [-0.5, 0.2, 0.6]) S.box(add(add(c, n, -6.1), u, k * w), u.map((v) => v * 1.3) as V, [0, 0.8, 0], n.map((v) => v * 0.15) as V, "lamp"); }

  return { shafts: [...parts].map(([k, q]) => piece(mat, k * LONG - 60, (k + 1) * LONG + 60, () => bake(q.done(), [0, 0, 0]))), cavern: [piece(cave, C - CAVE.r, C + CAVE.r, () => bake(cavern.done(), [0, 0, 0]))] };
}

// ── what moves: each round its own middle, x to the right, y up, −z on along the way ──
export const own = () => { const S = new Shape(); return { S, B: new Build((s, x, y) => [x, y, -s], () => S) }; };
/** A crusher's jaw, its teeth down. w: half as wide, h: half as high. */
export function jaw(w: number, h: number): THREE.BufferGeometry {
  const { S, B } = own(), T = JAW.thick / 2; B.box(0, 0, 2, w, h - 2, T - 0.5, "paint"); B.box(0, 0, -h + 5.2, w, 1.3, T + 0.3, "stripe"); B.box(0, 0, -h + 2.6, w, 1.7, T, "metal");
  const n = 13; for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n) * 2 * w - w, q = w / n, a: V[] = [[x - q, -h + 1.4, T - 0.2], [x + q, -h + 1.4, T - 0.2], [x + q, -h + 1.4, -T + 0.2], [x - q, -h + 1.4, -T + 0.2]], b: V[] = [[x - q * 0.25, -h, 0.5], [x + q * 0.25, -h, 0.5], [x + q * 0.25, -h, -0.5], [x - q * 0.25, -h, -0.5]]; S.hull(b, a, "metal"); }
  for (const x of [-0.62, 0, 0.62]) { B.box(0, x * w, 8, 3.6, h - 9, T + 1, "plate"); B.box(-T - 1.2, x * w, -h + 9.4, 2.4, 0.5, 0.2, "lamp", 1, [1, 0.4, 0.08]); } for (const x of [-0.31, 0.31]) B.box(0, x * w, 10, 2, h - 10, T + 0.6, "metal"); return S.done();
}
/** A skip, full: a trough with a hanger over it. */
export function skipCar(): THREE.BufferGeometry {
  const { S, B } = own(), out = (y: number, w: number, l: number): V[] => [[-w, y, l], [w, y, l], [w, y, -l], [-w, y, -l]]; S.hull(out(-5, 4.6, 5.4), out(1.6, 7, 8), "paint"); B.box(0, 0, 1.9, 7.2, 0.7, 8.2, "stripe"); for (const k of [-1, 1]) { B.box(k * 5, 0, 5.4, 0.6, 4, 0.6, "metal"); B.box(k * 5, 0, 9.4, 1.6, 0.8, 1, "plate"); B.box(k * 8.3, 0, -1.2, 1.6, 0.6, 0.2, "lamp", 1, [1, 0.5, 0.16]); for (const x of [-1, 1]) B.box(k * 4, x * 6.1, -1.4, 0.4, 2.6, 0.6, "metal"); } return S.done();
}
/** The machine that feeds a fence of light: it looks away from the wall, along +y. */
export function cutterBox(): THREE.BufferGeometry { const { S, B } = own(); B.box(0, 0, -2, 4.2, 2.4, 4.4, "plate"); B.box(0, 0, 1, 3, 1.4, 3.2, "paint"); B.box(0, 0, 0.2, 4.5, 0.5, 4.7, "stripe"); for (const k of [-1, 1]) { B.box(0, k * 4.6, -2, 0.7, 1.6, 3, "metal"); B.box(k * 3.6, 0, 1.6, 2, 1, 0.5, "metal"); } B.box(0, 0, 2.6, 1.7, 0.6, 1.7, "hot"); return S.done(); }
/** One of its nozzles, that turns with its beam: along +y. */
export function nozzle(): THREE.BufferGeometry { const { S, B } = own(); const q = (y: number, R: number): V[] => ringOf(8, R).map(([a, b]) => [a, y, -b]); S.hull(q(-2.4, 1.7), q(0.6, 1.5), "paint"); S.hull(q(0.6, 1.1), q(3.4, 0.7), "metal"); S.hull(q(3.4, 0.5), q(3.8, 0.4), "hot"); B.box(0, 0, -1, 2, 0.4, 2, "stripe"); return S.done(); }
/** Half a gate, as wide as the hole: it comes from above (turned over: from below). */
export function gateLeaf(W: number, H: number): THREE.BufferGeometry { const { S, B } = own(); B.box(0, 0, H / 2 + 1, W, H / 2 + 2, 1.7, "paint"); for (let i = 0; i < 8; i++) B.box(0, ((i + 0.5) / 8) * 2 * W - W, 0.7, (W / 8) * 0.97, 1.5, 2.1, i % 2 ? "stripe" : "dark"); for (const x of [-0.6, 0, 0.6]) B.box(0, x * W, H * 0.6, 2.6, H * 0.34, 2.4, "plate"); for (const k of [-1, 1]) B.box(k * 2.2, 0, 3.4, W * 0.7, 0.4, 0.15, "lamp", 1, [1, 0.12, 0.03]); return S.done(); }

// ── what they left in the deep shaft, and at its bottom ──
/** The hall's frames and scaffolds, for one stretch of it, round its own beginning (as hallPiece, minerock.ts); its lamps: which burn, and where. */
export const HALL_LAMPS: Lamp[] = []; for (const [s, x, y, c, on] of [[60, -52, 44, 0, 1], [60, 52, 44, 0, 0], [160, 0, 55, 1, 1], [260, 52, 44, 0, 1], [260, -52, 44, 0, 0], [360, -58, -30, 0, 1], [360, 0, 55, 1, 0], [460, 56, -30, 0, 1]] as [number, number, number, number, number][]) HALL_LAMPS.push({ s, x, y, c: c ? COLD : [1, 0.5, 0.16], i: on ? 6.5 : 0, r: 34, n: [Math.abs(x) > 40 ? -Math.sign(x) : 0, y > 0 ? -1 : 0.4, 0], w: 3, set: 0, p: [x, y, -s] });
for (const L of [-500, 500]) for (const l of HALL_LAMPS.slice(0, 8)) HALL_LAMPS.push({ ...l, p: [l.p[0], l.p[1], l.p[2] + L] }); // (the next stretches' shine in, too)
export function hallGear(): Shape {
  const { S, B } = own(), [w, lo, hi] = tubeAt(NEST.at + 800), W = w + 9, H = (hi - lo) / 2 + 9, cy = (lo + hi) / 2, r = rng(77);
  for (let s = 50; s < 500; s += 100) {
    B.frame(s - 1.6, s + 1.6, oval(W + 12, H + 12, cy, 18), oval(W - 1.5, H - 1.5, cy, 18), "paint"); B.frame(s - 0.7, s + 0.7, oval(W - 1.4, H - 1.4, cy, 18), oval(W - 2.6, H - 2.6, cy, 18), "plate");
    for (const q of [-1, 1]) { // a tower of scaffold on each side, not the same twice
      const x = q * (w + 1.5), y0 = lo - 8, y1 = y0 + 26 + r() * 34; if (r() < 0.25) continue; for (const a of [-7, 7]) for (const b of [0, 9]) B.beam([x + q * b, y0, -(s + 50 + a)], [x + q * b, y1, -(s + 50 + a)], 0.55, "metal", s); for (let y = y0 + 8; y < y1; y += 10) { B.box(s + 50, x + q * 4.5, y, 5.4, 0.35, 8, r() < 0.3 ? "stripe" : "plate"); B.beam([x, y - 8, -(s + 43)], [x, y, -(s + 57)], 0.3, "metal", s); B.beam([x, y + 3, -(s + 43)], [x, y + 3, -(s + 57)], 0.2, "stripe", s); if (r() < 0.6) B.box(s + 46 + r() * 8, x + q * 5, y + 1.8, 1.4 + r(), 1.5, 1.6 + r(), r() < 0.5 ? "paint" : "metal"); }
    }
  }
  for (const [q, y] of [[-1, hi + 2], [1, hi + 6]]) B.bar(0, 500, ringOf(6, 1).map(([u, v]) => [q * 30 + u, y + v] as P2), "dark", 50, false);
  HALL_LAMPS.slice(0, 8).forEach((l) => { const [x, y, z] = l.p; S.lamp = l.c.map((c) => c * (l.i ? 0.95 : 0.02) + (l.i ? 0.05 : 0.01)) as V; const d = y > 0 ? -1 : 1; S.box([x, y - d * 1.4, z], [3.2, 0, 0], [0, 1.3, 0], [0, 0, 2], "dark"); S.box([x, y, z], [2.7, 0, 0], [0, 0.12, 0], [0, 0, 1.6], "lamp"); S.box([x, y - d * 5, z], [0.4, 0, 0], [0, 4, 0], [0, 0, 0.4], "metal"); });
  return S;
}
/** The ring they had built round her, open in the middle, with lamps that look at her; its own middle where she lies. */
export function cradle(): Shape {
  const { S, B } = own(), [w, lo, hi] = tubeAt(NEST.at + 800), cy = (lo + hi) / 2, W = w + 9, H = (hi - lo) / 2 + 9, n = 18; for (const s of [-34, 0, 30]) { B.frame(s - 2.4, s + 2.4, oval(W + 14, H + 14, cy, n), oval(W - 3, H - 3, cy, n), "paint"); B.frame(s - 1.4, s + 1.4, oval(W - 2.8, H - 2.8, cy, n), oval(W - 4.6, H - 4.6, cy, n), "stripe"); }
  for (let k = 0; k < n; k++) { const [x, y] = outline(((k + 0.5) / n) * TAU, W - 2, H - 2); B.beam([x, cy + y, 34], [x, cy + y, -30], 1.1, k % 3 ? "metal" : "paint", 0); if (k % 3 === 0) { S.lamp = COLD.map((c) => c * 0.95) as V; const l = Math.hypot(x, y); S.box([x * 0.93, cy + y * 0.93, 40], [(-y / l) * 4, (x / l) * 4, 0], [(x / l) * 1.6, (y / l) * 1.6, 0], [0, 0, 1.6], "dark"); S.box([x * 0.93, cy + y * 0.93, 38.2], [(-y / l) * 3.4, (x / l) * 3.4, 0], [(x / l) * 1.1, (y / l) * 1.1, 0], [0, 0, 0.2], "lamp"); } }
  B.box(0, 0, lo - 12, 34, 3, 26, "plate"); B.box(-20, 0, lo - 8.6, 34, 0.6, 1, "stripe"); for (const k of [-1, 1]) for (let i = 0; i < 4; i++) B.box(-18 + i * 13, k * (18 + (i & 1) * 9), lo - 6, 3.4, 3.4, 3.8, i % 2 ? "paint" : "metal"); return S;
}
/** One of the clamps that held her: from its foot on the ring (0, 0, 0) inwards, +y, 40 m. */
export function clampArm(): Shape {
  const { S, B } = own(); B.box(0, 0, 0, 4.6, 4, 4.6, "plate"); B.truss([0, 3, 0], [0, 30, 0], 2.1, "paint", 0, 6, 0.5); B.beam([0, 3, 3.4], [0, 26, 3.4], 0.9, "metal", 0); B.beam([0, 3, 3.4], [0, 14, 3.4], 1.5, "stripe", 0); B.box(0, 0, 32, 5.4, 2.4, 4, "plate"); for (const k of [-1, 1]) { B.beam([k * 4.6, 33, 0], [k * 6.4, 41, 0], 1.5, "metal", 0); B.beam([k * 6.4, 41, 0], [k * 3, 46, 0], 1.2, "stripe", 0); } return S;
}
void DEEP; void VEILS; void grownAt; void noise;
