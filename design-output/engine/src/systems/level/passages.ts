// passages.ts — the reactor's side chambers as shapes: a small builder for things that follow a way (skins you are inside of,
// solid bars and slabs that bend with it), and with it the four passages, their gates and halls, the great portals in the
// chamber's wall, and the pylons. Each way has its own cross-section, its own light and its own sign (docs/REACTOR.md):
//   0 the Cooler  two tall blades | |    1 the Weir  two long bars =    2 the Press  a ring O    3 the Knot  a square on its corner <>
// All places come from sim/mission/room.ts. In the picture: x to the right, y up, −z along your way in.
import * as THREE from "three";
import { rng } from "../../core/math.ts";
import { ARMS, MAIN, at, crown, place, roof, type Gate, type Spot } from "../../sim/mission/room.ts";

type V = [number, number, number]; type P2 = [number, number];
export type Fin = "paint" | "plate" | "stripe" | "metal" | "dark" | "lamp" | "warn" | "hot" | /** the digging engine: the yellow of such things, and its deeper parts */ "coat" | "coat2";
/** The light of each way. */
export const LIGHT: V[] = [[0.5, 0.88, 1], [1, 0.3, 0.02], [0.62, 0.2, 1], [0.16, 1, 0.36], [0.75, 0.62, 0.45]];
const hsl = (h: number, s: number, l: number): V => { const c = new THREE.Color().setHSL(h, s, l); return [c.r, c.g, c.b]; };
const COL: Record<string, V> = { paint: hsl(0.47, 0.09, 0.2), plate: hsl(0.115, 0.17, 0.6), stripe: hsl(0.115, 0.85, 0.42), metal: hsl(0.58, 0.05, 0.3), dark: hsl(0.55, 0.1, 0.045), warn: [0.62, 0.035, 0.015], coat: hsl(0.105, 0.92, 0.36), coat2: hsl(0.075, 0.9, 0.24), hot: hsl(0.045, 1, 0.56) };
const SURF: Record<string, V> = { paint: [0.25, 0.6, 0], plate: [0.12, 0.58, 0], stripe: [0.1, 0.55, 0], metal: [0.85, 0.4, 0], dark: [0.6, 0.85, 0], lamp: [0, 1, 1.25], warn: [0, 1, 1.25], coat: [0.1, 0.55, 0], coat2: [0.12, 0.6, 0], hot: [0, 1, 1] };

/** Geometry the hull material can draw (fleet/hull.ts), made face by face. */
export class Shape {
  /** 17 numbers a corner: place, normal, colour, surface, distance to its triangle's edges. */ private a = new Float32Array(17 * 3 * 6000); private n = 0;
  lamp: V; constructor(lamp: V = [1, 0.7, 0.4], dim = 0.5) { this.lamp = lamp.map((c) => c * dim) as V; }
  tri(a: V, b: V, c: V, f: Fin, e0: boolean, e1: boolean, e2: boolean) { // e0: side a–b is an edge …
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, A = Math.hypot(nx, ny, nz); if (A < 1e-7) return;
    const C = f === "lamp" ? this.lamp : COL[f], S = SURF[f], l0 = Math.hypot(ux, uy, uz) || 1e-9, l1 = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) || 1e-9, l2 = Math.hypot(vx, vy, vz) || 1e-9;
    if ((this.n + 3) * 17 > this.a.length) { const q = new Float32Array(this.a.length * 2); q.set(this.a); this.a = q; } const o = this.a;
    for (let k = 0; k < 3; k++) { const p = k === 0 ? a : k === 1 ? b : c, i = this.n++ * 17; o[i] = p[0]; o[i + 1] = p[1]; o[i + 2] = p[2]; o[i + 3] = nx / A; o[i + 4] = ny / A; o[i + 5] = nz / A; o[i + 6] = C[0]; o[i + 7] = C[1]; o[i + 8] = C[2]; o[i + 9] = 0; o[i + 10] = S[0]; o[i + 11] = S[1]; o[i + 12] = S[2]; o[i + 13] = 0; o[i + 14] = e0 ? (k === 2 ? A / l0 : 0) : 1e4; o[i + 15] = e1 ? (k === 0 ? A / l1 : 0) : 1e4; o[i + 16] = e2 ? (k === 1 ? A / l2 : 0) : 1e4; }
  }
  /** a b c d round the face, against the clock as you look at it; which of its sides are edges of the thing. */
  quad(a: V, b: V, c: V, d: V, f: Fin, e: [boolean, boolean, boolean, boolean] = [true, true, true, true]) { this.tri(a, b, c, f, e[0], e[1], false); this.tri(a, c, d, f, false, e[2], e[3]); }
  /** Between two outlines with as many corners (each against the clock seen from the b end): sides, and lids. */
  hull(a: V[], b: V[], f: Fin, lids = true, ends = true) { const n = a.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(a[i], a[j], b[j], b[i], f, [ends, true, ends, true]); } if (lids) { this.lid(b, f); this.lid([...a].reverse(), f); } }
  lid(p: V[], f: Fin) { for (let i = 1; i < p.length - 1; i++) this.tri(p[0], p[i], p[i + 1], f, i === 1, true, i === p.length - 2); }
  /** A box: middle, half its size along three directions (right, up, and towards you: a right-handed three). */
  box(c: V, x: V, y: V, z: V, f: Fin, k = 1) { const q = (s: number, t: number, w: number, m = 1): V => [c[0] + (x[0] * s + y[0] * t) * m + z[0] * w, c[1] + (x[1] * s + y[1] * t) * m + z[1] * w, c[2] + (x[2] * s + y[2] * t) * m + z[2] * w]; const O: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; this.hull(O.map(([s, t]) => q(s, t, -1)), O.map(([s, t]) => q(s, t, 1, k)), f); }
  get tris() { return this.n / 3; }
  done() {
    const g = new THREE.BufferGeometry(), n = this.n; for (const [name, at, k] of [["position", 0, 3], ["normal", 3, 3], ["color", 6, 3], ["surf", 9, 4], ["edge3", 14, 3]] as const) { const q = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) q[i * k + j] = this.a[i * 17 + at + j]; g.setAttribute(name, new THREE.BufferAttribute(q, k)); } g.computeBoundingSphere(); return g;
  }
}

/** Things along way i. off, up: beside its middle and over it. */
export class Along {
  q: Spot = { x: 0, z: 0, y: 0, h: 0, k: 0, w: 0, t: 0 };
  constructor(public s: Shape, public i: number) {}
  /** A place there, in the picture. */
  p(s: number, off: number, up: number): V { const [x, y, z] = place(this.i, s, off, up); return [x, y, -z]; }
  spot(s: number) { return at(this.i, s, this.q); }
  /** Where to cut something long so it bends with the way and with how wide it is. */
  cuts(a: number, b: number, step = 8) { const o = [a]; for (let s = Math.ceil((a + 0.5) / step) * step; s < b - 0.5; s += step) o.push(s); o.push(b); return o; }
  /** The inside of a tube round the way. ring: its corners at s, against the clock as you fly in. */
  skin(a: number, b: number, ring: (w: number, t: number) => P2[], f: (k: number, n: number) => Fin, step = 8) {
    const S = this.cuts(a, b, step), R = S.map((s) => { const q = this.spot(s), w = q.w, t = q.t; return ring(w, t).map(([o, u]) => this.p(s, o, u)); });
    for (let j = 1; j < R.length; j++) for (let k = 0, n = R[0].length; k < n; k++) { const l = (k + 1) % n; this.s.quad(R[j - 1][k], R[j - 1][l], R[j][l], R[j][k], f(k, n), [false, false, false, false]); }
  }
  /** A bar along the way: its outline at s (against the clock as you fly in). */
  bar(a: number, b: number, out: P2[] | ((q: Spot, s: number) => P2[]), f: Fin, lids = true, step = 8) {
    const S = this.cuts(a, b, step), R = S.map((s) => { const o = typeof out === "function" ? out({ ...this.spot(s) }, s) : out; return o.map(([x, y]) => this.p(s, x, y)); });
    for (let j = 1; j < R.length; j++) this.s.hull(R[j], R[j - 1], f, false, false); if (lids) { this.s.lid(R[0], f); this.s.lid([...R[R.length - 1]].reverse(), f); }
  }
  /** A rib: a frame round the way, from its skin inwards. */
  rib(a: number, b: number, ring: (w: number, t: number) => P2[], deep: number, f: Fin) {
    const E = [a, b].map((s) => { const q = this.spot(s), w = q.w, t = q.t, o = ring(w, t); return { o: o.map(([x, y]) => this.p(s, x, y)), i: o.map(([x, y]) => { const L = Math.hypot(x, y); return this.p(s, x - (x / L) * deep, y - (y / L) * deep); }) }; }), n = E[0].o.length;
    for (let k = 0; k < n; k++) { const l = (k + 1) % n; this.s.quad(E[0].i[k], E[0].i[l], E[1].i[l], E[1].i[k], f, [true, false, true, false]); this.s.quad(E[0].o[k], E[0].o[l], E[0].i[l], E[0].i[k], f, [false, false, true, false]); this.s.quad(E[1].o[l], E[1].o[k], E[1].i[k], E[1].i[l], f, [false, false, true, false]); }
  }
  /** A box on the way: from s − l to s + l. */
  box(s: number, off: number, up: number, w: number, h: number, l: number, f: Fin) { const q = this.spot(s), c = Math.cos(q.h), n = Math.sin(q.h); this.s.box(this.p(s, off, up), [c * w, 0, -n * w], [0, h, 0], [n * l, 0, c * l], f); }
}
export const rect = (x0: number, x1: number, y0: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const eight = (w: number, t: number, c: number): P2[] => [[-w + c, -t], [w - c, -t], [w, -t + c], [w, t - c], [w - c, t], [-w + c, t], [-w, t - c], [-w, -t + c]];
export const round = (r: number, n = 16): P2[] => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2, R = r / Math.cos(Math.PI / n); return [Math.cos(a) * R, Math.sin(a) * R]; });
/** The cross-section of each way, over the room there is to fly in. */
const RING: ((w: number, t: number) => P2[])[] = [(w, t) => eight(w + 0.35, t + 0.5, 0.9), (w, t) => eight(w + 0.4, t + 0.4, 1.7), (w) => round(w + 0.35), (w, t) => eight(w + 0.4, t + 0.4, 2.3), (w, t) => eight(w + 0.35, t + 0.35, 2.6)];

/** One way, from the wall and back to it: skin, ribs, light, gates, hall. */
export function inner(i: number): Shape {
  const S = new Shape(LIGHT[i], 0.36), W = new Along(S, i), A = ARMS[i], ring = RING[i], r = rng(77 + i * 13), mid = (A.hall[0] + A.hall[1]) / 2;
  const hall = (s: number) => s > A.hall[0] - 14 && s < A.hall[1] + 14, gate = (s: number, by = 3) => A.gates.some((g) => Math.abs(s - g.s) < g.len / 2 + by), free = (a: number, b: number) => !A.gates.some((g) => a < g.s + g.len / 2 + 1 && b > g.s - g.len / 2 - 1);
  W.skin(-2, A.len + 2, ring, (k, n) => (i === 2 ? (k % 4 === 1 ? "dark" : k % 4 === 3 ? "plate" : "paint") : i === 3 ? (k % 2 ? "dark" : "paint") : i === 1 ? (k === 0 || k === 4 ? "paint" : k % 2 ? "dark" : "plate") : k % 2 ? "dark" : "paint"), 6);
  const step = [8, 12, 12, 14][i]; let n = 0;
  for (let s = 6; s < A.len - 4; s += step, n++) {
    const q = { ...W.spot(s) }, w = q.w, t = q.t, H = hall(s), out = s > A.hall[1], big = H ? 2.2 : 1;
    if (!gate(s, 1.5)) W.rib(s - 0.5 * big, s + 0.5 * big, ring, i === 0 && !H && !out ? 0.55 : 0.5 * big, n % 2 ? "plate" : "metal");
    const l = s + step / 2; if (!free(l - 1.2, l + 1.2)) continue;
    if (i === 0) { // cold plates: thin fins on both sides, and between every other pair a tall lamp
      for (const k of [-1, 1]) { if (n % 2 === (k > 0 ? 1 : 0)) W.box(l, k * (w + 0.2), 0, 0.14, t * 0.72, 0.32, "lamp"); else for (const v of [-0.62, 0, 0.62]) W.box(l, k * (w + 0.1), v * t, 0.32, t * 0.26, 1.5, v ? "plate" : "metal"); }
    } else if (i === 1) { // light across floor and ceiling: it shows how the way goes up and down
      for (const k of [-1, 1]) { W.box(l, 0, k * (t + 0.26), w * 0.62, 0.12, 0.3, "lamp"); for (const v of [-1, 1]) W.box(l, v * w * 0.82, k * (t + 0.2), w * 0.1, 0.35, 2, "plate"); }
    } else if (i === 2) { // rings of light
      if (n % 2 === 0) W.rib(l - 0.25, l + 0.25, (a) => round(a + 0.25), 0.2, "lamp"); else for (let k = 0; k < 4; k++) { const b = (k + 0.5) * (Math.PI / 2), R = q.w + 0.1; W.box(l, Math.cos(b) * R, Math.sin(b) * R, 1.6, 0.4, 2.4, "plate"); }
    } else { // light in the corners, now two, now the other two: it winds
      const c = 1.15; for (const k of [-1, 1]) W.bar(l - 4, l + 4, (z) => { const x = k * (z.w - c + 0.12), y = (n % 2 ? k : -k) * (z.t - c + 0.12); return rect(x - 0.42, x + 0.42, y - 0.42, y + 0.42); }, "lamp"); for (const k of [-1, 1]) W.box(l, k * (w + 0.2), 0, 0.3, t * 0.34, 2.6, n % 2 ? "plate" : "metal");
    }
    if (H) { // the hall: lamps high on its sides, boxes and pipes along the floor
      for (const k of [-1, 1]) { const R = i === 2 ? 0.7 : 1; for (let v = 0; v < (i === 2 ? 0 : 4); v++) { const hh = 0.8 + r() * 2.2, x = k * (w * R - 0.4), y = -t * R + 1 + v * 3.4 + r(); W.box(s + r() * 3, x, i === 2 ? y * 0.6 : y, 0.5 + r() * 0.9, hh * 0.5, 1 + r() * 1.6, r() < 0.3 ? "plate" : "metal"); } W.box(l, k * w * 0.62 * R, t * (i === 2 ? 0.72 : 1) - 0.1, 1.8, 0.25, step * 0.3, "lamp"); }
    }
  }
  // pipes that run with you: on the floor's edges of the low way, along the crack's foot, round the bore
  const pipe = (off: (q: Spot) => P2, R: number, f: Fin, a = 2, b = A.len - 2) => { const S = [a, ...A.gates.flatMap((g) => [g.s - g.len / 2, g.s + g.len / 2]).filter((s) => s > a && s < b), b]; for (let j = 0; j < S.length; j += 2) W.bar(S[j], S[j + 1], (q) => { const [x, y] = off(q); return round(R, 6).map(([u, v]) => [x + u, y + v] as P2); }, f, false, 8); };
  if (i === 1) for (const k of [-1, 1]) pipe((q) => [k * (q.w - 0.7), -q.t + 0.9], 0.75, "metal");
  if (i === 0) { pipe((q) => [0, -q.t + 0.2], 0.7, "metal"); pipe((q) => [q.w * 0.55, q.t + 0.1], 0.45, "metal"); }
  if (i === 2) for (const k of [0.8, 2.2]) pipe((q) => [Math.cos(k) * (q.w - 0.2), Math.sin(k) * (q.w - 0.2)], 0.4, "metal");
  // the gates: slabs with a hole of one shape, its edges lit, stripes on the side you come from
  for (const g of A.gates) if (g.kind !== "shutter") slab(W, g); else { const a = g.s - g.len / 2 - 0.9, b = g.s + g.len / 2 + 0.9; for (const s of [a, b]) { W.rib(s - 0.7, s + 0.7, ring, 1.1, "stripe"); W.rib(s - (s === a ? 1 : -0.7), s - (s === a ? 0.7 : -1), ring, 0.8, "warn"); } } // (its leaves move: arms.ts)
  // the door's frame at the way out, and a sill of light before the hall
  W.rib(A.door - 4.4, A.door - 3.1, ring, 0.9, "stripe"); W.rib(A.door + 3.1, A.door + 4.4, ring, 0.9, "stripe"); W.rib(A.hall[0] - 1, A.hall[0] + 1, ring, 0.9, "stripe"); void mid;
  return S;
}
function slab(W: Along, g: Gate) {
  const q = W.spot(g.s), w = q.w + 0.4, t = q.t + 0.5, a = g.s - g.len / 2, b = g.s + g.len / 2, up = g.kind === "slot", hw = 1.3, hh = 1.9;
  const parts = up ? [rect(-w, g.at - hw, -t, t), rect(g.at + hw, w, -t, t)] : [rect(-w, w, -t, g.at - hh), rect(-w, w, g.at + hh, t)];
  parts.forEach((o, k) => {
    if (o[1][0] - o[0][0] < 0.1 || o[2][1] - o[1][1] < 0.1) return; W.bar(a, b, o, "paint");
    for (const s of [a, b]) { const m = s === a ? -1 : 1; // on both faces: stripes that point at the hole, a line of light round it
      if (up) { const x = k ? g.at + hw : g.at - hw, d = k ? 1 : -1; W.box(s + m * 0.15, x + d * 0.2, 0, 0.2, t, 0.3, "lamp"); W.box(s + m * 0.1, x + d * 0.75, 0, 0.3, t, 0.2, "stripe"); const v = Math.abs((k ? w : -w) - x) - 1.3; if (v > 0.5) for (let y = -t + 2; y < t - 1; y += 3.4) W.box(s + m * 0.1, x + d * (1.3 + v / 2), y, v / 2 - 0.1, 1.2, 0.28, y % 2 ? "plate" : "metal"); }
      else { const y = k ? g.at + hh : g.at - hh, d = k ? 1 : -1; W.box(s + m * 0.15, 0, y + d * 0.2, w, 0.2, 0.3, "lamp"); W.box(s + m * 0.1, 0, y + d * 0.75, w, 0.3, 0.2, "stripe"); const v = Math.abs((k ? t : -t) - y) - 1.3; if (v > 0.5) for (let x = -w + 2.2; x < w - 1; x += 4.4) W.box(s + m * 0.1, x, y + d * (1.3 + v / 2), 1.8, v / 2 - 0.1, 0.28, Math.round(x) % 2 ? "plate" : "metal"); }
    }
    if (g.len > 20) for (let s = a + 6; s < b - 2; s += 8) W.box(s, k ? g.at + hw + 0.05 : g.at - hw - 0.05, 0, 0.12, t * 0.7, 0.25, "lamp"); // a long one: lamps on both sides of it
  });
}

/** The great portals of a way in the chamber's wall, its sign over the way in, small over the way out, and the lit tracks over floor and roof that lead there. */
export function portal(i: number): Shape {
  const S = new Shape(LIGHT[i], 0.75), A = ARMS[i], half = MAIN.r * Math.tan(Math.PI / 36) + 0.5, sg = crown(i)[1] > A.y[0] ? 1 : -1;
  for (const out of [false, true]) {
    const s0 = out ? A.len : 0, q = at(i, s0), dir = out ? -1 : 1, W = new Along(S, i), w = q.w + 0.4, t = q.t + 0.45, y0 = q.y, far = (z: number) => s0 - dir * z; // z: into the chamber
    // the wall round it (one of the 36 pieces of the chamber's wall)
    const slabs = [rect(-half, -w, -MAIN.tall - y0, MAIN.tall - y0), rect(w, half, -MAIN.tall - y0, MAIN.tall - y0), rect(-w, w, -MAIN.tall - y0, -t), rect(-w, w, t, MAIN.tall - y0)], B = (z0: number, z1: number, o: P2[], f: Fin) => W.bar(Math.min(far(z0), far(z1)), Math.max(far(z0), far(z1)), o, f, true, 99);
    for (const o of slabs) B(-11, 0, o, "paint");
    for (const k of [-1, 1]) { B(0, 9, rect(k * half - 7, k * half + 7, -MAIN.tall - y0, MAIN.tall - y0), "paint"); B(9, 10, rect(k * half - 1, k * half + 1, -MAIN.tall * 0.95 - y0, MAIN.tall * 0.95 - y0), "lamp"); for (const y of [-160, -70, 0, 70, 160]) B(8, 12, rect(k * half - 8.4, k * half + 8.4, y - y0 - 17, y - y0 + 17), "plate"); }
    const r = rng(9 + i * 2 + (out ? 1 : 0)); for (let n = 0; n < 60; n++) { const x = (r() - 0.5) * 84, y = (r() - 0.5) * 380 - y0, a = 3 + r() * 9, b = 3 + r() * 9; if (Math.abs(y) < 62 + b && Math.abs(x) < 58) continue; B(0, 1.5 + r() * 6, rect(x - a, x + a, y - b, y + b), r() < 0.35 ? "plate" : r() < 0.4 ? "metal" : "paint"); if (r() < 0.3) B(0, 8, rect(x - a * 0.7, x + a * 0.7, y - 0.5, y + 0.5), "hot"); }
    // the throat: from as wide as you need to as narrow as it is
    const R = RING[i], ring = (m: number) => (a: number, b: number) => R(a + m, b + m), Z = [[0, 0], [7, 1.2], [15, 4.4]]; for (let j = 1; j < 3; j++) { const [z0, m0] = Z[j - 1], [z1, m1] = Z[j], a = ring(m0)(q.w, q.t).map(([x, y]) => W.p(far(z0), x, y)), b = ring(m1)(q.w, q.t).map(([x, y]) => W.p(far(z1), x, y)), n = a.length; for (let k = 0; k < n; k++) { const l = (k + 1) % n; if (out) S.quad(a[k], a[l], b[l], b[k], j === 2 ? "plate" : "metal"); else S.quad(b[k], b[l], a[l], a[k], j === 2 ? "plate" : "metal"); } }
    // round it a collar, and the sign
    const k = out ? 0.62 : 1.55, collar = (z0: number, z1: number, a: (m: number) => P2[], m0: number, m1: number, f: Fin) => { const I = a(m0), O = a(m1), n = I.length; for (let e = 0; e < n; e++) { const l = (e + 1) % n; B(z0, z1, [I[e], O[e], O[l], I[l]], f); } };
    const G = (m: number): P2[] => (i === 2 ? round(q.w + 4.8 + m) : R(q.w + 4.4 + m, q.t + 4.4 + m)); collar(0, 15, G, 0, 5 * k, "paint"); collar(15, 16.2, G, 0.4, 1.5, "lamp"); collar(8, 16, G, 5 * k, 6.4 * k, "stripe");
    const lamp = (o: P2[]) => { B(17 * k, 19 * k, o, "lamp"); };
    if (i === 0) for (const x of [-1, 1]) { const X = x * (out ? 14 : 27), H = 62 * k; B(0, 14 * k, rect(X - 5 * k, X + 5 * k, -H, H), "paint"); B(14 * k, 17 * k, rect(X - 3.4 * k, X + 3.4 * k, -H * 0.94, H * 0.94), "plate"); lamp(rect(X - 2.2 * k, X + 2.2 * k, -H * 0.88, H * 0.88)); }
    if (i === 1) for (const y of [-1, 1]) { const Y = y * (out ? 16 : 27), H = 56 * k; B(0, 14 * k, rect(-H, H, Y - 5 * k, Y + 5 * k), "paint"); B(14 * k, 17 * k, rect(-H * 0.94, H * 0.94, Y - 3.4 * k, Y + 3.4 * k), "plate"); lamp(rect(-H * 0.88, H * 0.88, Y - 2.2 * k, Y + 2.2 * k)); }
    if (i === 2) { const Q = (m: number) => round(m, 24); collar(0, 14 * k, Q, 34 * k, 44 * k, "paint"); collar(14 * k, 17 * k, Q, 35.5 * k, 42.5 * k, "plate"); collar(17 * k, 19 * k, Q, 36.8 * k, 41.4 * k, "lamp"); }
    if (i === 3) { const Q = (m: number): P2[] => [[0, -m], [m, 0], [0, m], [-m, 0]]; collar(0, 14 * k, Q, 37 * k, 50 * k, "paint"); collar(14 * k, 17 * k, Q, 39 * k, 48 * k, "plate"); collar(17 * k, 19 * k, Q, 40.8 * k, 46.6 * k, "lamp"); }
    if (out) continue;
    // the head that feeds the shield stands on an arm of its own over the way in
    const c = sg * (q.t + 30); B(0, 17, rect(-7, 7, c - 6, c + 6), "paint"); B(0, 12, rect(-3, 3, Math.min(sg * (q.t + 9), c), Math.max(sg * (q.t + 9), c)), "metal"); B(17, 19, rect(-4.5, 4.5, c - 4.5, c + 4.5), "plate");
    // tracks of light: over the roof's slope and the floor's, from the middle to it
    const az = Math.atan2(A.x[6], A.z[6]), e: V = [Math.sin(az), 0, -Math.cos(az)], n: V = [Math.cos(az), 0, Math.sin(az)];
    for (const v of [-1, 1]) for (let d = 190; d < MAIN.r - 14; d += 26) for (const x of [-1, 1]) { const L = 9, y0 = v * (roof(d - L) - 4.5), y1 = v * (roof(d + L) - 4.5), m = (y1 - y0) / (2 * L), X = x * 11; S.box([e[0] * d + n[0] * X, (y0 + y1) / 2, e[2] * d + n[2] * X], [n[0] * 2, 0, n[2] * 2], [0, 0.5, 0], [-e[0] * L, -m * L, -e[2] * L], "lamp"); }
  }
  return S;
}

/** A pylon: the fork again, floor and roof each hold two prongs, and between them a crystal. Up is up; lo, hi: how far below and above it floor and roof are. half: 0 all of it, 1 what stands on the floor, −1 what hangs. */
export function pylon(r: number, lo: number, hi: number, half: 1 | -1): Shape {
  const S = new Shape([0.1, 0.45, 1.3]), k = half, T = k > 0 ? lo : hi, y = (v: number) => -k * v; // v: away from the crystal
  const flip = (x: V): V => (k > 0 ? x : [x[0], x[1], -x[2]]), B = (a: P2[], ya: number, b: P2[], yb: number, f: Fin) => S.hull(a.map(([x, z]) => flip([x, y(ya), -z])), b.map(([x, z]) => flip([x, y(yb), -z])), f);
  const ng = (R: number, n = 8): P2[] => round(R, n); B(ng(r * 1.5), T + 0.4, ng(r * 1.5), T - r * 0.35, "paint"); B(ng(r * 1.32), T - r * 0.35, ng(r * 0.9), T - r * 0.8, "plate"); B(ng(r * 1.38), T - r * 0.3, ng(r * 1.38), T - r * 0.42, "lamp");
  if (T > r * 2.2) B(ng(r * 0.62), T - r * 0.7, ng(r * 0.5), r * 1.25, "metal"); B(ng(r * 0.62), r * 1.5, ng(r * 0.34), r * 1.0, "dark");
  for (const a of k > 0 ? [0, Math.PI] : [Math.PI / 2, -Math.PI / 2]) { const c = Math.cos(a), s = Math.sin(a), at = (R: number, w: number, d: number): P2[] => rect(R - d, R + d, -w, w).map(([x, z]) => [c * x - s * z, s * x + c * z]);
    const P: [number, number, number, number][] = [[1.7, 0.6, 0.5, 0.42], [1.25, 1.08, 0.46, 0.34], [0.2, 1.3, 0.36, 0.24], [-0.7, 1.08, 0.2, 0.14]]; for (let j = 1; j < P.length; j++) { const [v0, R0, w0, d0] = P[j - 1], [v1, R1, w1, d1] = P[j]; B(at(R0 * r, w0 * r, d0 * r), v0 * r, at(R1 * r, w1 * r, d1 * r), v1 * r, j === 2 ? "plate" : "paint"); }
    B(at(1.1 * r, 0.1 * r, 0.06 * r), 1.0 * r, at(1.02 * r, 0.08 * r, 0.06 * r), -0.4 * r, "lamp"); }
  return S;
}
/** One leaf of a press or a door: 1 wide (from its edge at x = 0 outwards), 1 to each side in height and depth; it is scaled to fit. */
export function leaf(): Shape {
  const S = new Shape(), b = (x0: number, x1: number, y0: number, y1: number, z: number, f: Fin) => S.box([(x0 + x1) / 2, (y0 + y1) / 2, 0], [(x1 - x0) / 2, 0, 0], [0, (y1 - y0) / 2, 0], [0, 0, z], f);
  b(0.03, 1.1, -1, 1, 0.9, "paint"); b(0, 0.05, -0.96, 0.96, 1, "warn"); for (let i = 0; i < 6; i++) { const y = -0.83 + i * 0.333; b(0.09, 0.24, y - 0.09, y + 0.09, 0.96, "stripe"); b(0.32, 0.94, y - 0.13, y + 0.13, 0.98, i % 2 ? "plate" : "metal"); } return S;
}
/** The line that carries the shield's power: a tube along the way's roof or floor from the pylon to the crown. */
export function conduit(i: number): THREE.BufferGeometry {
  const A = ARMS[i], sg = crown(i)[1] > A.y[0] ? 1 : -1, end = A.cells[A.cells.length - 1][0], pts: THREE.Vector3[] = [], q: Spot = { x: 0, z: 0, y: 0, h: 0, k: 0, w: 0, t: 0 }, put = (s: number, off: number, up: number) => { const [x, y, z] = place(i, s, off, up); pts.push(new THREE.Vector3(x, y, -z)); };
  const c = A.cells[A.cells.length - 1]; { at(i, end, q); put(end, c[1], sg * (q.t - 0.6)); }
  for (let s = end - 10; s > 0; s -= 5) { at(i, s, q); const k = i === 2 ? 0.7 : 1, off = -0.72 * q.w * (i === 2 ? 0.97 : 1), up = sg * (i === 2 ? k * (q.w - 0.3) : q.t - 0.35); put(s, off, up); }
  at(i, 0, q); const u = sg * (q.t + 30); put(-4, -q.w - 1.5, sg * (q.t + 2)); put(-16.6, -q.w - 2, sg * (q.t + 5)); put(-17, -5, sg * (q.t + 14)); put(-18, -2, u);
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "centripetal"), pts.length * 2, 0.34, 6);
}

/** The fifth way: a drain. Rusty rings, slabs one ducks under, one weak lamp here and there; its two mouths in the chamber's wall, and
 *  beside them others just like it with their bars still in (degrees from ahead, to the right). */
export const GRATES = [-70, -30, 20, 90, 150, -160];
export function drain(i = 4): Shape {
  const S = new Shape(LIGHT[i], 0.3), W = new Along(S, i), A = ARMS[i], ring = RING[i], r = rng(77 + i * 13);
  W.skin(-2, A.len + 2, ring, (k) => (k === 0 ? "dark" : k % 2 ? "metal" : "dark"), 6); let n = 0;
  for (let s = 8; s < A.len - 4; s += 13, n++) {
    if (A.gates.some((g) => Math.abs(s - g.s) < g.len / 2 + 2)) continue; const q = { ...W.spot(s) }, H = s > A.hall[0] && s < A.hall[1];
    W.rib(s - 0.7, s + 0.7, ring, H ? 1.2 : 0.55, n % 3 ? "metal" : "paint"); if (n % 4 === 1) W.box(s + 4, 0, q.t + 0.1, 0.9, 0.22, 2.2, "lamp"); if (n % 4 === 3) W.box(s + 4, (r() < 0.5 ? -1 : 1) * (q.w + 0.05), -q.t * 0.3, 0.2, 0.5, 0.5, "warn");
    if (r() < 0.6) W.box(s + 6, (r() - 0.5) * q.w * 1.2, -q.t - 0.1, 0.8 + r() * 1.6, 0.35 + r() * 0.5, 0.8 + r() * 2, "metal");
  }
  for (const k of [-1, 1]) W.bar(2, A.len - 2, (q) => { const x = k * (q.w - 0.55), y = q.t * 0.55; return round(0.42, 6).map(([u, v]) => [x + u, y + v] as P2); }, "metal", false, 8);
  for (const g of A.gates) slab(W, g);
  return S;
}
/** The wall round a mouth of it (and round its other end), and the frame. */
export function drainMouths(i = 4): Shape {
  const S = new Shape(LIGHT[i], 0.3), A = ARMS[i], half = MAIN.r * Math.tan(Math.PI / 36) + 0.5;
  for (const out of [false, true]) {
    const s0 = out ? A.len : 0, q = at(i, s0), dir = out ? -1 : 1, W = new Along(S, i), w = q.w + 0.35, t = q.t + 0.35, y0 = q.y, far = (z: number) => s0 - dir * z, B = (z0: number, z1: number, o: P2[], f: Fin) => W.bar(Math.min(far(z0), far(z1)), Math.max(far(z0), far(z1)), o, f, true, 99);
    for (const o of [rect(-half, -w, -MAIN.tall - y0, MAIN.tall - y0), rect(w, half, -MAIN.tall - y0, MAIN.tall - y0), rect(-w, w, -MAIN.tall - y0, -t), rect(-w, w, t, MAIN.tall - y0)]) B(-11, 0, o, "paint");
    for (const k of [-1, 1]) { B(0, 9, rect(k * half - 7, k * half + 7, -MAIN.tall - y0, MAIN.tall - y0), "paint"); B(9, 10, rect(k * half - 1, k * half + 1, -MAIN.tall * 0.95 - y0, MAIN.tall * 0.95 - y0), "lamp"); for (const y of [-160, -70, 0, 70, 160]) B(8, 12, rect(k * half - 8.4, k * half + 8.4, y - y0 - 17, y - y0 + 17), "plate"); }
    const r = rng(9 + i * 2 + (out ? 1 : 0)); for (let n = 0; n < 60; n++) { const x = (r() - 0.5) * 84, y = (r() - 0.5) * 380 - y0, a = 3 + r() * 9, b = 3 + r() * 9; if (Math.abs(y) < 20 + b && Math.abs(x) < 20 + a) continue; B(0, 1.5 + r() * 6, rect(x - a, x + a, y - b, y + b), r() < 0.35 ? "plate" : r() < 0.4 ? "metal" : "paint"); if (r() < 0.3) B(0, 8, rect(x - a * 0.7, x + a * 0.7, y - 0.5, y + 0.5), "hot"); }
    frame(B, w, t); for (const x of [-4.4, 4.1]) { B(9, 10.4, rect(x - 0.45, x + 0.45, t - 2.2 - (x > 0 ? 1.4 : 0), t), "metal"); B(9, 10.4, rect(x - 0.45, x + 0.45, -t, -t + 1.5), "metal"); } // what is left of its bars
  }
  return S;
}
const frame = (B: (z0: number, z1: number, o: P2[], f: Fin) => void, w: number, t: number) => { for (const o of [rect(-w - 4, -w, -t - 4, t + 4), rect(w, w + 4, -t - 4, t + 4), rect(-w, w, -t - 4, -t), rect(-w, w, t, t + 4)]) B(0, 11, o, "metal"); for (const k of [-1, 1]) B(11, 11.8, rect(k * (w + 2) - 1.1, k * (w + 2) + 1.1, -t - 2.4, t + 2.4), "plate"); };
/** Others like it, shut: x to the right, y up, z out of the wall. */
export function grate(): Shape {
  const S = new Shape([0.75, 0.62, 0.45], 0.3), w = 7.85, t = 6.35, B = (z0: number, z1: number, o: P2[], f: Fin) => S.box([(o[0][0] + o[1][0]) / 2, (o[1][1] + o[2][1]) / 2, (z0 + z1) / 2], [(o[1][0] - o[0][0]) / 2, 0, 0], [0, (o[2][1] - o[1][1]) / 2, 0], [0, 0, (z1 - z0) / 2], f);
  frame(B, w, t); B(0, 8.4, rect(-w, w, -t, t), "dark"); for (let x = -5.8; x < 7; x += 2.9) B(9, 10.4, rect(x - 0.45, x + 0.45, -t, t), "metal"); return S;
}
