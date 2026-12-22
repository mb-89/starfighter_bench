// base.ts — the base in the middle of the desert and the lagoon beside it: round, bright, with awnings and pennants. All
// standing things are one mesh: a few shapes (a footprint carried up a profile, a cross-section carried along z, boxes,
// pipes) with a colour and four numbers per vertex that tell the shader what it is made of. What lies flat on the sand is
// one see-through mesh, drawn in the order it is built in, so its layers cannot flicker. sim/mission/base.ts has the
// boxes one can fly into. Players come from the south over x = 0: nothing there is higher than 20 m.
import * as THREE from "three";
import { clamp, lerp, rng, smooth } from "../../core/math.ts";

/** Colour, light it gives off, roughness, metalness, kind (see the shader: 0 plain, 1 plaster, 2 sheet metal, 3 pad, 4 glass, 5 blinking, 6 solar cells, 7 cloth, 8 rock, 9 striped cloth). */
interface Look { c: number[]; e: number; r: number; m: number; k: number }
const look = (hex: number, k = 0, r = 0.85, m = 0, e = 0): Look => { const c = new THREE.Color(hex); return { c: [c.r, c.g, c.b], e, r, m, k }; };
const CREAM = 0xf6e6c6, RED_ = 0xcf3527, TURQ_ = 0x24aaa6, ORANGE_ = 0xe07a2c, SUN_ = 0xf3bd45;
const PLASTER = look(CREAM, 1), PEACH = look(0xf0b683, 1), WARM = look(0xdcc7a2, 1), CONCRETE = look(0xbcae98, 1, 0.92), GREY = look(0x8f8678, 1, 0.8), DARK = look(0x3a3632, 0, 0.7, 0.2), STEEL = look(0x9c9a94, 0, 0.45, 0.5),
  ORANGE = look(ORANGE_, 0, 0.6), RED = look(RED_, 0, 0.55), TURQ = look(TURQ_, 0, 0.55), SUNNY = look(SUN_, 0, 0.6), WHITE = look(CREAM, 0, 0.6), ROOFS = { red: look(RED_, 2, 0.55), turq: look(TURQ_, 2, 0.55), orange: look(ORANGE_, 2, 0.55), cream: look(CREAM, 2, 0.6) },
  GLASS = look(0x0f1c22, 4, 0.12), TYRE = look(0x1d1c1b, 0, 0.95), INSIDE = look(0x86765f, 0, 0.8), LAMP = look(0xfff0d2, 0, 0.6, 0, 2.6), BEACON = look(0xff4a2a, 5, 0.6, 0, 4), ROCK = look(0xc07a45, 8, 0.95), SOLAR = look(0x16233a, 6, 0.18, 0.2);

type P3 = [number, number, number];
interface Ring { x: number; z: number; nx: number; nz: number }
type Shape = (inset: number) => Ring[];
/** A rectangle with round corners; seg 1 and a small radius: a sharp one. */
const rect = (w: number, d: number, r = 0.02, seg = 1): Shape => (i) => {
  const q = Math.max(r - i, 0.01), hw = w / 2 - i - q, hd = d / 2 - i - q, o: Ring[] = [];
  for (let c = 0; c < 4; c++) for (let s = 0; s <= seg; s++) { const a = (c + s / seg) * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a); o.push({ x: (c === 0 || c === 3 ? hw : -hw) + nx * q, z: (c < 2 ? hd : -hd) + nz * q, nx, nz }); }
  return o;
};
const round = (r: number, n: number, turn = 0): Shape => (i) => Array.from({ length: n }, (_, k) => { const a = turn + k / n * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a); return { x: nx * (r - i), z: nz * (r - i), nx, nz }; });

const at = (x: number, y: number, z: number, yaw = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, yaw, rz, "YXZ")), new THREE.Vector3(s, s, s));
const LIE = new THREE.Matrix4().makeRotationX(Math.PI / 2);

class Build {
  /** Vertices and indices so far; the arrays are cut to length at the end. */
  n = 0; i = 0; m = new THREE.Matrix4();
  private pos: Float32Array; private nor: Float32Array; private uv: Float32Array; private col: Float32Array; private fx: Float32Array; private idx: Uint32Array;
  constructor(size: number) { const f = (k: number) => new Float32Array(size * k); this.pos = f(3); this.nor = f(3); this.uv = f(2); this.col = f(3); this.fx = f(4); this.idx = new Uint32Array(size * 2); }
  private vert(p: P3, n: P3, u: number, v: number, l: Look, e = l.e) {
    const M = this.m.elements, x = p[0], y = p[1], z = p[2], a = n[0], b = n[1], c = n[2], nx = M[0] * a + M[4] * b + M[8] * c, ny = M[1] * a + M[5] * b + M[9] * c, nz = M[2] * a + M[6] * b + M[10] * c, q = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), i = this.n++, t = i * 3, P = this.pos, N = this.nor, C = this.col, F = this.fx;
    P[t] = M[0] * x + M[4] * y + M[8] * z + M[12]; P[t + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; P[t + 2] = M[2] * x + M[6] * y + M[10] * z + M[14]; N[t] = nx * q; N[t + 1] = ny * q; N[t + 2] = nz * q;
    C[t] = l.c[0]; C[t + 1] = l.c[1]; C[t + 2] = l.c[2]; this.uv[i * 2] = u; this.uv[i * 2 + 1] = v; F[i * 4] = e; F[i * 4 + 1] = l.r; F[i * 4 + 2] = l.m; F[i * 4 + 3] = l.k;
  }
  /** Three or more corners in order around; the side that shows is the one its normals point to. e: light given off at each corner. */
  quad(p: P3[], n: P3 | P3[], l: Look, uv?: number[][], e?: number[]) {
    const one = typeof n[0] === "number", k = p.length, A = (one ? n : n[0]) as P3, Z = (one ? n : n[k - 1]) as P3, b = this.n; let wx = 0, wy = 0, wz = 0;
    for (let i = 0; i < k; i++) { const a = p[i], c = p[i + 1 < k ? i + 1 : 0]; wx += (a[1] - c[1]) * (a[2] + c[2]); wy += (a[2] - c[2]) * (a[0] + c[0]); wz += (a[0] - c[0]) * (a[1] + c[1]); }
    const f = wx * (A[0] + Z[0]) + wy * (A[1] + Z[1]) + wz * (A[2] + Z[2]) > 0;
    for (let i = 0; i < k; i++) { const q = p[i]; this.vert(q, (one ? n : n[i]) as P3, uv ? uv[i][0] : q[0] + q[2], uv ? uv[i][1] : q[1], l, e ? e[i] : l.e); }
    for (let i = 1; i < k - 1; i++) { this.idx[this.i++] = b; this.idx[this.i++] = b + (f ? i : i + 1); this.idx[this.i++] = b + (f ? i + 1 : i); }
  }
  /** Thin cloth: both sides. */
  cloth(p: P3[], n: P3, l: Look, uv?: number[][]) { this.quad(p, n, l, uv); this.quad(p, [-n[0], -n[1], -n[2]], l, uv); }
  /** A footprint carried up a profile of [inset, height, look of the stretch that ends here]; closed at the top. */
  loft(s: Shape, prof: [number, number, Look?][], l: Look, o: { smooth?: boolean; cap?: Look | false } = {}) {
    const R = prof.map((q) => s(q[0])), n = R[0].length, S = prof.slice(1).map((q, j) => { const di = q[0] - prof[j][0], dy = q[1] - prof[j][1], h = Math.hypot(di, dy) || 1; return [dy / h, di / h]; });
    const mid = (a: number[], b?: number[]) => (o.smooth && b ? [a[0] + b[0], a[1] + b[1]] : a), len = [0]; for (let i = 0; i < n; i++) { const a = R[0][i], b = R[0][(i + 1) % n]; len.push(len[i] + Math.hypot(a.x - b.x, a.z - b.z)); }
    let v = prof[0][1];
    for (let j = 1; j < prof.length; j++) {
      const lo = mid(S[j - 1], S[j - 2]), hi = mid(S[j - 1], S[j]), y0 = prof[j - 1][1], y1 = prof[j][1], v1 = v + Math.hypot(y1 - y0, prof[j][0] - prof[j - 1][0]), L = prof[j][2] ?? l;
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n, a = R[j - 1][i], b = R[j - 1][k], c = R[j][k], d = R[j][i]; if (Math.hypot(a.x - b.x, a.z - b.z) + Math.hypot(c.x - d.x, c.z - d.z) < 0.07) continue;
        this.quad([[a.x, y0, a.z], [b.x, y0, b.z], [c.x, y1, c.z], [d.x, y1, d.z]], [[a.nx * lo[0], lo[1], a.nz * lo[0]], [b.nx * lo[0], lo[1], b.nz * lo[0]], [b.nx * hi[0], hi[1], b.nz * hi[0]], [a.nx * hi[0], hi[1], a.nz * hi[0]]], L, [[len[i], v], [len[i + 1], v], [len[i + 1], v1], [len[i], v1]]);
      }
      v = v1;
    }
    if (o.cap !== false) { const e = R[R.length - 1], y = prof[prof.length - 1][1]; if (Math.abs(e[0].x) + Math.abs(e[0].z) > 0.05) this.quad(e.map((q) => [q.x, y, q.z] as P3), [0, 1, 0], o.cap ?? l, e.map((q) => [q.x, q.z])); }
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, l: Look, top = l, under = false) {
    const X = [x - w / 2, x + w / 2], Z = [z - d / 2, z + d / 2], q: P3[] = [[X[0], y, Z[0]], [X[1], y, Z[0]], [X[1], y, Z[1]], [X[0], y, Z[1]]], u = [0, w, w + d, 2 * w + d], N: P3[] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], L = i % 2 ? d : w; this.quad([a, b, [b[0], y + h, b[2]], [a[0], y + h, a[2]]], N[i], l, [[u[i], 0], [u[i] + L, 0], [u[i] + L, h], [u[i], h]]); }
    this.quad(q.map((a) => [a[0], y + h, a[2]] as P3), [0, 1, 0], top, q.map((a) => [a[0], a[2]])); if (under) this.quad(q, [0, -1, 0], l);
  }
  /** A cross-section (x, y; from left to right over the top) carried from z0 to z1. */
  sweep(s: number[][], z0: number, z1: number, l: Look, o: { smooth?: boolean; inside?: boolean; e?: number[] } = {}) {
    const k = o.inside ? -1 : 1, N = s.slice(1).map((b, i) => { const a = s[i], h = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / h * k, (b[0] - a[0]) / h * k]; }); let u = 0;
    for (let i = 0; i < N.length; i++) {
      const j = (q: number[] | undefined) => (o.smooth && q && q[0] * N[i][0] + q[1] * N[i][1] > 0.8 ? [N[i][0] + q[0], N[i][1] + q[1], 0] : [N[i][0], N[i][1], 0]) as P3, a = s[i], b = s[i + 1], n0 = j(N[i - 1]), n1 = j(N[i + 1]), h = Math.hypot(b[0] - a[0], b[1] - a[1]), e = o.e;
      this.quad([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], [n0, n1, n1, n0], l, [[z0, u], [z0, u + h], [z1, u + h], [z1, u]], e && [e[0], e[0], e[1], e[1]]); u += h;
    }
  }
  /** A pipe or a beam (n = 4) along points. */
  pipe(p: P3[], r: number, l: Look, n = 8) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i < p.length - 1; i++) {
      a.set(...p[i]); b.set(...p[i + 1]); d.subVectors(b, a).normalize(); if (i) a.addScaledVector(d, -r * 0.8); if (i < p.length - 2) b.addScaledVector(d, r * 0.8);
      s.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(); t.crossVectors(d, s); const L = a.distanceTo(b);
      const q = (o: THREE.Vector3, c: number): [P3, P3] => { const A = (c + 0.5) / n * Math.PI * 2, x = Math.cos(A), y = Math.sin(A), v: P3 = [s.x * x + t.x * y, s.y * x + t.y * y, s.z * x + t.z * y]; return [[o.x + v[0] * r, o.y + v[1] * r, o.z + v[2] * r], v]; };
      for (let c = 0; c < n; c++) { const A = q(a, c), B = q(a, c + 1), C = q(b, c + 1), D = q(b, c), u = c / n * 6.283 * r, w = (c + 1) / n * 6.283 * r; this.quad([A[0], B[0], C[0], D[0]], [A[1], B[1], C[1], D[1]], l, [[u, 0], [w, 0], [w, L], [u, L]]); }
    }
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (n: string, a: Float32Array, k: number) => g.setAttribute(n, new THREE.BufferAttribute(a.slice(0, this.n * k), k));
    f("position", this.pos, 3); f("normal", this.nor, 3); f("uv", this.uv, 2); f("color", this.col, 3); f("aFx", this.fx, 4); g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.i), 1)); g.computeBoundingSphere(); return g;
  }
}

// —— the ground plan ——
const PAD = { x: 2, z: 36, r: 28 }, POND = { x: -102, z: 72 }, TOWER = { x: -34, z: -24 }, DISH = { x: -84, z: -58 }, CRAG = { x: -142, z: 71 }, FOOT = { x: -127, z: 71 };
const pond = (a: number) => 25 * (1 + 0.17 * Math.sin(2 * a + 0.7) + 0.1 * Math.sin(3 * a + 2.2) + 0.05 * Math.sin(5 * a + 1));
/** The lagoon's edge (s = 1) or a line around it, `add` metres further out. */
const shore = (a: number, s = 1, add = 0): [number, number] => { const r = pond(a) * s + add; return [POND.x + Math.cos(a) * r * 1.25, POND.z + Math.sin(a) * r * 0.92]; };
/** Metres from the water's edge, roughly; below 0 in the water. */
const dry = (x: number, z: number) => { const X = (x - POND.x) / 1.25, Z = (z - POND.z) / 0.92; return Math.hypot(X, Z) - pond(Math.atan2(Z, X)); };
/** Taken by the rock, the jetty or the pump house. */
const taken = (x: number, z: number) => Math.hypot(x - CRAG.x, z - CRAG.z) < 15.5 || Math.hypot(x + 143, z - 87) < 9 || Math.hypot(x + 146, z - 57) < 9 || Math.hypot(x + 84, z - 78) < 8 || Math.hypot(x + 72, z - 56) < 6;

/** A striped awning over a door or windows, in the plane of the wall (z), w wide, falling outward. */
function awning(b: Build, x: number, y: number, z: number, w: number, d: number, l: Look) {
  const c = { ...l, k: 9 }, D = z + d, h = d * 0.42;
  b.cloth([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y - h, D], [x - w / 2, y - h, D]], [0, 1, 0.42], c, [[0, 0], [w, 0], [w, d], [0, d]]);
  b.cloth([[x - w / 2, y - h, D], [x + w / 2, y - h, D], [x + w / 2, y - h - 0.55, D], [x - w / 2, y - h - 0.55, D]], [0, 0, 1], c, [[0, 0], [w, 0], [w, 1], [0, 1]]);
  for (const s of [-1, 1]) { b.cloth([[x + s * w / 2, y, z], [x + s * w / 2, y - h, D], [x + s * w / 2, y - h - 0.55, D]], [s, 0, 0], { ...l, k: 0 }); b.pipe([[x + s * (w / 2 - 0.15), y - h, D], [x + s * (w / 2 - 0.15), y - h - 1.6, z]], 0.07, WHITE, 4); }
}
const FLAGS = [RED, SUNNY, TURQ, WHITE, ORANGE];
/** Pennants on a line that sags between two points. */
function bunting(b: Build, p: P3, q: P3, sag: number, big = 1.5) {
  b.m = new THREE.Matrix4(); const L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.max(3, Math.round(L / (big * 1.55))), f = (t: number): P3 => [lerp(p[0], q[0], t), lerp(p[1], q[1], t) - sag * 4 * t * (1 - t), lerp(p[2], q[2], t)], dx = (q[0] - p[0]) / L, dz = (q[2] - p[2]) / L, line: P3[] = [];
  for (let i = 0; i <= 6; i++) line.push(f(i / 6)); b.pipe(line, 0.05, WHITE, 3);
  for (let i = 0; i < n; i++) { const a = f((i + 0.16) / n), c = f((i + 0.84) / n), l = { ...FLAGS[i % 5], k: 7 }; b.cloth([a, c, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - big * 1.25, (a[2] + c[2]) / 2]], [-dz, 0.15, dx], l, [[0, 0], [1, 0], [0.5, 1]]); }
}
/** A pole in stripes, a ball on top. */
function pole(b: Build, x: number, z: number, h: number, l: Look, r = 0.28) {
  b.m = at(x, 0, z); const p: [number, number, Look?][] = [[-0.5, 0], [-0.5, 0.7, CONCRETE], [0, 0.7, CONCRETE]], n = Math.round(h / 1.9); for (let i = 1; i <= n; i++) p.push([0, 0.7 + (h - 0.7) * i / n, i % 2 ? l : WHITE]);
  b.loft(round(r, 6), p, l, { cap: false }); b.m = at(x, h - 0.1, z); b.loft(round(0.62, 7), [[0.45, 0], [0.02, 0.35], [0.06, 0.8], [0.45, 1.15]], SUNNY, { smooth: true });
}

/** Hangar, its door to local +z. s: the roof's cross-section from the ground on the left to the ground on the right. */
function hangar(b: Build, M: THREE.Matrix4, s: number[][], D: number, n: number, smoothRoof: boolean, roof: Look, accent: Look) {
  b.m = M; const f = D / 2, F = f - 1, W = s[s.length - 1][0], DW = 7, DH = 7.2, big = s.map(([x, y]) => [x * 1.045, y ? y + 0.6 : 0]);
  b.sweep(s, -f, f, roof, { smooth: smoothRoof });
  for (let i = 0; i < 5; i++) { const w = i === 4 ? 2 : 1.6, z = lerp(-f, f - 1.4, i / 4), r = WHITE; b.sweep(big, z, z + w, r, { smooth: smoothRoof }); for (const [q, k] of [[z, -1], [z + w, 1]]) for (let j = 1; j < s.length; j++) b.quad([[s[j - 1][0] * 0.98, s[j - 1][1] * 0.98, q], [s[j][0] * 0.98, s[j][1] * 0.98, q], [big[j][0], big[j][1], q], [big[j - 1][0], big[j - 1][1], q]], [0, 0, k], i === 4 && k > 0 ? accent : r); }
  const top = (x: number) => { let y = 0; for (let j = 1; j < s.length; j++) { const a = s[j - 1], c = s[j]; if (x >= a[0] - 1e-6 && x <= c[0] + 1e-6) y = Math.max(y, c[0] - a[0] < 1e-6 ? Math.max(a[1], c[1]) : lerp(a[1], c[1], (x - a[0]) / (c[0] - a[0]))); } return y; };
  const door = (x: number) => (Math.abs(x) >= DW - 1e-6 ? 0 : DH - Math.max(0, Math.abs(x) - (DW - 1.6))), xs = [...new Set([...s.map((q) => q[0]), -DW, -DW + 1.6, DW - 1.6, DW])].sort((p, q) => p - q);
  for (const [z, k] of [[F, 1], [-F, -1]]) for (let i = 1; i < xs.length; i++) {
    const p = xs[i - 1], q = xs[i], open = k > 0 && Math.abs((p + q) / 2) < DW, y = (x: number) => (open ? Math.max(door(x), DH - 1.6) : 0), e = Math.min(top(p), top(q)); if (q - p < 1e-4) continue;
    // a band of windows over the door, set back into the wall
    if (open && e > 10.4) { b.quad([[p, y(p), z], [q, y(q), z], [q, 8.6, z], [p, 8.6, z]], [0, 0, k], PLASTER); b.quad([[p, 8.6, z - 0.5], [q, 8.6, z - 0.5], [q, 9.9, z - 0.5], [p, 9.9, z - 0.5]], [0, 0, k], GLASS); b.quad([[p, 8.6, z - 0.5], [q, 8.6, z - 0.5], [q, 8.6, z], [p, 8.6, z]], [0, 1, 0], PLASTER); b.quad([[p, 9.9, z], [q, 9.9, z], [q, top(q), z], [p, top(p), z]], [0, 0, k], PLASTER); }
    else b.quad([[p, y(p), z], [q, y(q), z], [q, top(q), z], [p, top(p), z]], [0, 0, k], PLASTER);
  }
  b.sweep(s.map(([x, y]) => [x * 0.98, y * 0.98]), F - 0.1, f + 0.6, accent, { smooth: smoothRoof, inside: true });
  // the door's frame, its two leaves pushed aside, the hangar's number as bars
  const fr = [[-DW, 0], [-DW, DH - 1.6], [-DW + 1.6, DH], [DW - 1.6, DH], [DW, DH - 1.6], [DW, 0]], fo = [[-DW - 0.8, 0], [-DW - 0.8, DH - 1.25], [-DW + 1.25, DH + 0.8], [DW - 1.25, DH + 0.8], [DW + 0.8, DH - 1.25], [DW + 0.8, 0]];
  b.sweep(fo, F - 0.2, F + 0.8, accent); b.sweep(fr, F - 1, F + 0.8, DARK, { inside: true }); for (let j = 1; j < 6; j++) b.quad([[fr[j - 1][0], fr[j - 1][1], F + 0.8], [fr[j][0], fr[j][1], F + 0.8], [fo[j][0], fo[j][1], F + 0.8], [fo[j - 1][0], fo[j - 1][1], F + 0.8]], [0, 0, 1], accent);
  for (const k of [-1, 1]) { const w = Math.min(6, W - DW - 2), x = k * (DW + 1 + w / 2), h = Math.min(DH, top(k * (DW + 1 + w)) - 0.9); b.box(x, 0, F + 0.35, w, h, 0.5, { ...roof, m: 0.1 }); b.box(x, 0, F + 0.4, w, 1, 0.7, WHITE); }
  for (let i = 0; i < n; i++) b.box(DW - 0.6 - i * 1.3, 10.4, F + 0.15, 0.7, Math.min(1.5, top(DW) - 9.5), 0.6, accent);
  // inside: walls that get lighter toward the lamps at the back, two rows of lamps, things that stand about
  const inn = s.map(([x, y]) => [x * 0.95, y ? y - 0.6 : 0]), c = D / 3; for (let i = 0; i < 3; i++) b.sweep(inn, F - (i + 1) * c + (i > 1 ? 2 : 0), F - i * c - 0.02, INSIDE, { inside: true, e: [[0.55, 0.2], [0.85, 0.55], [0.95, 0.85]][i] });
  const back = -F + 0.9; b.quad(inn.map(([x, y]) => [x, y, back] as P3), [0, 0, 1], look(0xa8957c, 1, 0.9, 0, 0.75)); b.quad([[-W * 0.95, 0.12, back], [W * 0.95, 0.12, back], [W * 0.95, 0.12, f + 3], [-W * 0.95, 0.12, f + 3]], [0, 1, 0], look(0x7c7060, 1, 0.7), undefined, [0.75, 0.75, 0, 0]);
  for (const x of [-4.6, 4.6]) for (let i = 0; i < 4; i++) b.box(x, 6.7, back + 5 + i * (D - 10) / 4, 0.7, 0.3, 5.5, LAMP, LAMP, true);
  b.box(0, 0.1, back + 0.4, 9, 5.2, 0.8, look(0x2b2926)); b.box(0, 5.3, back + 0.5, 9, 0.3, 0.8, LAMP); for (const [x, z, w, h, l] of [[-9, 6, 4, 3, ORANGE], [-9.5, 12, 3, 2.4, TURQ], [9, 8, 4, 4, SUNNY], [9.5, 15, 3, 2, RED]] as [number, number, number, number, Look][]) b.box(x, 0.1, back + z, w, h, w, { ...l, e: 0.25 });
  // a craft on its stand
  b.m = M.clone().multiply(at(0, 2.2, 0)); const hull = { ...WHITE, e: 0.18 }, wing = { ...accent, e: 0.18 }; b.quad([[0, 1.1, -3], [0, 0.5, 9], [4.6, 0, -4]], [0.25, 1, 0.1], hull); b.quad([[0, 1.1, -3], [0, 0.5, 9], [-4.6, 0, -4]], [-0.25, 1, 0.1], hull); b.quad([[0, -0.5, -3], [0, 0.2, 9], [4.6, 0, -4]], [0.1, -1, 0], wing); b.quad([[0, -0.5, -3], [0, 0.2, 9], [-4.6, 0, -4]], [-0.1, -1, 0], wing); b.quad([[0, 1.1, -3], [4.6, 0, -4], [0, -0.5, -3], [-4.6, 0, -4]], [0, 0, -1], DARK); b.box(0, 0.6, -1, 1.2, 0.9, 3, GLASS); for (const k of [-1, 1]) b.quad([[k * 3.6, 0, -4], [k * 4.6, 3, -5], [k * 4.6, 0, -4], [k * 3.9, 0.1, -1.8]], [0, 0.3, 1], wing); b.box(0, -2.1, -2, 2, 1.9, 3, DARK);
  // on the roof
  b.m = M; const m = Math.max(...s.map((q) => q[1])), mx = smoothRoof ? 0 : 5; for (let i = 0; i < 3; i++) { b.m = M.clone().multiply(at(mx, m - 0.5, -11.5 + i * 8.6)); b.loft(round(1.7, 12), [[0, 0], [0, 1.6, WHITE], [-0.35, 1.6], [-0.35, 2.1], [0.4, 2.7], [1.2, 2.95]], accent, { cap: accent }); }
}

/** A house: round corners, a set-back band of windows on each floor, a coloured hem on top, awnings. */
function house(b: Build, M: THREE.Matrix4, w: number, d: number, h: number, r: number, bands: number[], l = PLASTER, accent = RED) {
  b.m = M; const p: [number, number, Look?][] = [[-0.4, 0], [-0.4, 0.9, accent], [0, 1.2, accent]];
  for (const y of bands) p.push([0, y], [0.5, y], [0.5, y + 1.6, GLASS], [0, y + 1.6]);
  p.push([0, h - 0.9], [-0.35, h - 0.8, accent], [-0.35, h, accent], [0.1, h + 0.25, accent], [0.8, h + 0.25, accent], [0.8, h - 0.7]); b.loft(rect(w, d, r, 3), p, l, { cap: ROOFS.cream });
  for (const y of bands) for (let x = -w / 2 + r + 1; x <= w / 2 - r - 0.5; x += 4.3) for (const k of [-1, 1]) b.box(x, y, k * (d / 2 - 0.25), 0.4, 1.6, 0.5, l);
  b.box(w * 0.22, h - 0.7, -d * 0.12, 3.4, 2, 2.6, WHITE, accent); b.m = M.clone().multiply(at(-w * 0.2, h - 0.7, d * 0.1)); b.loft(round(1.4, 12), [[0, 0], [0, 1.9], [0.5, 2.4]], TURQ, { cap: TURQ }); b.m = M;
  b.box(0, 0, d / 2 + 0.2, 2.6, 3, 0.7, DARK); awning(b, 0, 4.3, d / 2, 5.5, 2.6, accent); if (w > 18) for (const k of [-1, 1]) awning(b, k * w * 0.3, bands[0] + 2.1, d / 2, w * 0.2, 1.8, accent === RED ? TURQ : RED);
}

function dome(b: Build, x: number, z: number, r: number, l: Look) {
  b.m = at(x, 0, z); const h = r * 0.72;
  b.loft(round(r + 0.7, 24), [[0, 0], [0, 1.2], [0.7, 1.6]], WHITE, { cap: false }); b.loft(round(r, 24), Array.from({ length: 7 }, (_, i) => { const a = i / 6 * 1.45; return [r - r * Math.cos(a), 1.6 + Math.sin(a) * h, i < 3 ? PLASTER : l] as [number, number, Look]; }), l, { smooth: true });
  b.m = at(x, 1.6 + h - 0.7, z); b.loft(round(2, 14), [[0, 0], [0, 1.1], [0.35, 1.1], [0.35, 2, GLASS], [-0.3, 2], [-0.3, 2.4], [0.6, 3], [1.6, 3.3]], WHITE);
  for (let i = 0; i < 6; i++) { b.m = at(x, 0, z, i / 6 * Math.PI * 2 + 0.4); const o: P3[] = []; for (let j = 0; j <= 4; j++) { const a = j / 4 * 1.25; o.push([0, 1.6 + Math.sin(a) * (h + 0.1), Math.cos(a) * r]); } b.pipe(o, 0.42, WHITE, 4); }
}

function tower(b: Build) {
  const M = at(TOWER.x, 0, TOWER.z); house(b, M, 24, 18, 6.4, 3.5, [3], PEACH, TURQ); b.m = M; const q: [number, number, Look?][] = [[0, 5.4]], X = (y: number) => 1.5 * smooth((y - 5.4) / 14);
  for (let i = 1; i <= 7; i++) q.push([X(5.4 + i * 2.4), 5.4 + i * 2.4, i % 2 ? PLASTER : look(RED_, 1, 0.6)]); q.push([0.4, 24.6, PLASTER]); b.loft(round(4.7, 18), q, PLASTER, { cap: false }); // stripes, like a lighthouse
  for (let i = 0; i < 4; i++) { b.m = M.clone().multiply(at(0, 0, 0, i * Math.PI / 2 + Math.PI / 4)); const o: P3[] = []; for (let j = 0; j <= 6; j++) { const t = j / 6; o.push([0, 5.6 + t * 10.5, 3.3 + 4.6 * (1 - t) * (1 - t)]); } b.pipe(o, 0.6, SUNNY, 6); } // four braces
  b.m = M; b.loft(round(7, 28), [[3.5, 23.6], [1.1, 25.2], [0, 25.8], [0, 26.8, TURQ], [0.3, 26.8], [0.3, 27.5, WHITE], [0.55, 27.5], [0.55, 26.9], [1.6, 26.9, GREY], [1.6, 27.7], [0.9, 30.9, GLASS], [-0.7, 30.8, WHITE], [-0.7, 31.5, WHITE], [0.4, 32.3, RED], [2.1, 33.3, RED], [4.2, 34, RED], [5.4, 34.2, RED], [5.4, 34.9, WHITE], [6, 35.3, SUNNY]], PLASTER, { cap: SUNNY });
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); b.pipe([[c * 5.45, 27.5, s * 5.45], [c * 6.15, 31, s * 6.15]], 0.14, WHITE, 4); }
  b.pipe([[0, 35, 0], [0, 40, 0]], 0.16, WHITE, 6); b.box(0, 37, 0, 2.6, 0.16, 0.16, WHITE); b.box(0, 38.4, 0, 0.16, 0.16, 1.9, WHITE);
  house(b, at(TOWER.x - 17, 0, TOWER.z + 3), 13, 12, 4.8, 2, [2.2], PLASTER, ORANGE); // the wing beside it
}

/** Tank with a rounded top, a coloured band. */
function tank(b: Build, x: number, z: number, r: number, h: number, l: Look) {
  b.m = at(x, 0, z); b.loft(round(r, 24), [[-0.5, 0], [-0.5, 0.8, CONCRETE], [0, 0.8, CONCRETE], [0, h * 0.36], [-0.2, h * 0.36, l], [-0.2, h * 0.72, l], [0, h * 0.72], [0, h - 0.6], [0.25, h], [1.2, h + 0.7, l], [r * 0.5, h + 1.4, l], [r - 1, h + 1.6, l]], PLASTER, { cap: STEEL });
  b.pipe([[r + 0.4, 0, 0], [r + 0.4, h + 1.4, 0], [r - 1.4, h + 1.4, 0]], 0.24, STEEL, 6); b.box(0, h + 1.5, 0, 1.2, 0.8, 1.2, WHITE);
}
function capsule(b: Build, x: number, z: number, yaw: number, r: number, L: number, l: Look) {
  b.m = at(x, r + 1, z, yaw).multiply(LIE).multiply(at(0, -L / 2, 0)); const p: [number, number, Look?][] = []; for (let i = 0; i <= 3; i++) { const a = i / 3 * Math.PI / 2; p.push([r * (1 - Math.sin(a)), r * 0.8 * (1 - Math.cos(a)), l]); } for (let i = 3; i >= 0; i--) { const a = i / 3 * Math.PI / 2; p.push([r * (1 - Math.sin(a)), L - r * 0.8 * (1 - Math.cos(a)), i === 3 ? WHITE : l]); }
  b.loft(round(r, 16), p, WHITE, { smooth: true, cap: false }); b.m = at(x, 0, z, yaw); for (const k of [-0.28, 0.28]) b.box(0, 0, L * k, r * 1.7, r + 0.5, 0.9, CONCRETE);
}

function mast(b: Build, lights: number[], x: number, z: number, h: number, w: number) {
  b.m = at(x, 0, z); b.box(0, 0, 0, w + 1.6, 0.6, w + 1.6, CONCRETE); const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]], q = (y: number) => lerp(w / 2, 0.3, y / h), n = Math.round(h / 4.4);
  for (let j = 0; j < n; j++) { const y0 = j / n * h, y1 = (j + 1) / n * h, a = q(y0), d = q(y1), l = j % 2 ? WHITE : RED; c.forEach((p, i) => { const o = c[(i + 1) % 4]; b.pipe([[p[0] * a, y0, p[1] * a], [p[0] * d, y1, p[1] * d]], 0.17, l, 3); b.pipe([[p[0] * a, y0, p[1] * a], [o[0] * d, y1, o[1] * d]], 0.07, l, 3); if (j) b.pipe([[p[0] * a, y0, p[1] * a], [o[0] * a, y0, o[1] * a]], 0.07, l, 3); }); }
  b.box(0, h, 0, 0.6, 0.7, 0.6, BEACON, BEACON); lights.push(x, h + 0.3, z, 0, 1);
}
function flood(b: Build, x: number, z: number, yaw: number) {
  b.m = at(x, 0, z, yaw); b.box(0, 0, 0, 1.8, 0.9, 1.8, SUNNY); b.pipe([[0, 0.6, 0], [0, 14, 0], [0, 15.2, 1], [0, 15.4, 2]], 0.26, WHITE, 6); b.m = at(x, 15.4, z, yaw, 0.6).multiply(at(0, 0, 2.2)); b.loft(rect(4.6, 1.9, 0.6, 2), [[0, -0.2], [0, 0.4], [0.4, 0.8]], TURQ); b.box(0, -0.3, 0, 4, 0.2, 1.3, LAMP, LAMP, true);
}

/** kind 0: lorry with a box, 1: with a tank, 2: small and open. Drives toward local +z. */
function car(b: Build, x: number, z: number, yaw: number, kind: number, l = WHITE, l2 = RED) {
  const M = at(x, 0.1, z, yaw), L = kind === 2 ? 4.6 : 9.6, W = kind === 2 ? 2.4 : 2.9, r = kind === 2 ? 0.68 : 0.74; l = { ...l, k: 0, r: 0.5 };
  b.m = M; b.box(0, r * 0.9, 0, W * 0.72, 0.5, L, DARK, DARK, true);
  for (const k of [-1, 1]) for (const q of kind === 2 ? [-0.32, 0.32] : [-0.36, -0.18, 0.34]) { b.m = M.clone().multiply(at(k * (W / 2 - 0.5), r, q * L, 0, 0, -k * Math.PI / 2)); b.loft(round(r, 8), [[0, 0], [0, 0.56], [0.28, 0.62]], TYRE, { cap: SUNNY }); }
  b.m = M; const f = L / 2;
  if (kind === 2) { b.m = M.clone().multiply(at(0, 1, 0)); b.loft(rect(W, L, 0.7, 2), [[0.2, 0], [0, 0.2], [0, 0.55], [0.25, 0.8]], l); b.m = M.clone().multiply(at(0, 1.75, -0.3)); b.loft(rect(1.9, 2.3, 0.4, 2), [[0, 0], [0.3, 0.8, GLASS], [0.35, 1, l2]], l2); return; }
  b.m = M.clone().multiply(at(0, 1.1, f - 1.3)); b.loft(rect(W, 2.8, 0.5, 2), [[0, 0], [0, 1], [0.3, 1.9, GLASS], [0.2, 1.95], [0.55, 2.35]], l); b.m = M;
  if (kind === 1) { b.m = M.clone().multiply(at(0, 2.45, -1.5)).multiply(LIE).multiply(at(0, -3.1, 0)); b.loft(round(1.4, 12), [[0.7, 0], [0.15, 0.25], [0, 0.6], [0, 2.4, l2], [0, 3.8, WHITE], [0, 5.6, l2], [0.15, 5.95], [0.7, 6.2]], l2, { cap: l2 }); }
  else { b.box(0, 1.25, -1.5, W, 2.5, 6.1, l2, WHITE); b.box(0, 2.1, -1.5, W + 0.24, 0.7, 6.24, WHITE); }
}
function crates(b: Build, x: number, z: number, yaw: number, r: () => number, n: number) {
  for (let i = 0; i < n; i++) { const big = r() < 0.55, w = big ? 6 : 2.2, h = big ? 2.6 : 1.4 + r() * 0.8, d = big ? 2.5 : 2.2, p = [WHITE, RED, TURQ, ORANGE, SUNNY], c = p[Math.floor(r() * 5)]; b.m = at(x, 0, z, yaw + (r() - 0.5) * 0.12).multiply(at((i % 3) * 7 - 7 + r(), 0.1, Math.floor(i / 3) * 3.6)); b.box(0, 0, 0, w, h, d, { ...c, k: big ? 2 : 0 }, c); if (big && r() < 0.5) { const e = p[Math.floor(r() * 5)]; b.box(0.4, h, 0, w, 2.6, d, { ...e, k: 2 }, e); } }
}

/** A stump of layered rock, steps and ledges. notch: how far it draws back to the east, where the water falls (0: no fall). */
function crag(b: Build, x: number, z: number, R: number, H: number, seed: number, notch = 0) {
  const r = rng(seed), n = R > 10 ? 30 : R > 6 ? 21 : 14, lev: number[][] = [[1.14, -0.5]], wave = Array.from({ length: 7 }, (_, i) => [i < 3 ? 2 + i : Math.floor(5 + i * 1.5), (i < 3 ? 0.055 : 0.028) * (0.7 + r()), r() * 6.28]); let y = 0, k = 1.1;
  while (y < H - 2) { const h = 1.6 + r() * 2.2; lev.push([k, y + 0.4 * h]); y = Math.min(H - 0.8, y + h); lev.push([k + 0.02, y - 0.35]); k -= 0.028 + r() * 0.05; lev.push([k, y]); }
  lev.push([k - 0.1, H - 0.2], [k * 0.6, H + 0.15], [0.01, H + 0.3]); b.m = at(x, 0, z);
  const g = lev.map(([s, h], j) => Array.from({ length: n }, (_, i) => {
    const a = i / n * Math.PI * 2, east = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), t = Math.min(1, s * 1.4); let q = s; for (const [f, m, ph] of wave) q += m * t * Math.sin(a * f + ph + h * 0.11);
    q += (((i * 7919 + j * 104729 + seed * 31) % 97) / 97 - 0.5) * 0.05 * t; const e = Math.max(0, 1 - east / 0.36); if (notch) q = lerp(q, s * notch, smooth(e)) + 0.12 * t * Math.max(0, 1 - Math.abs(east - 0.52) / 0.24); return [Math.cos(a) * q * R, h + (notch && h > H - 1 ? -0.95 * smooth(e) : 0), Math.sin(a) * q * R] as P3; }));
  for (let j = 1; j < g.length; j++) for (let i = 0; i < n; i++) { const o = (i + 1) % n; for (const t of [[g[j - 1][i], g[j - 1][o], g[j][o]], [g[j - 1][i], g[j][o], g[j][i]]]) { const u = t[0].map((v, c) => t[1][c] - v), w = t[0].map((v, c) => t[2][c] - v), N: P3 = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]; if (Math.hypot(...N) > 1e-4) b.quad(t, N, ROCK); } }
}

function standing(): { geo: THREE.BufferGeometry; lights: number[] } {
  const b = new Build(70000), r = rng(5), lights: number[] = [];
  // the pad: a step all around, then the plate; the shader paints it
  b.m = at(PAD.x, 0, PAD.z); b.loft(round(PAD.r, 64), [[-2.4, 0], [-1.8, 0.35, WHITE], [-0.5, 0.35, WARM], [-0.2, 0.6, RED], [0, 0.6]], PLASTER, { cap: look(0xd9c6a4, 3, 0.8) });
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2; b.m = at(PAD.x + Math.cos(a) * 29.1, 0.35, PAD.z + Math.sin(a) * 29.1, -a); b.box(0, 0, 0, 0.7, 0.5, 1, DARK); b.box(-0.05, 0.5, 0, 0.45, 0.2, 0.7, LAMP); }
  // two blast walls bent around it, leaning outward, in fields of two colours
  for (const mid of [-0.4, Math.PI - 0.35]) for (let i = 0; i < 9; i++) {
    const A = mid + (i - 4.5) * 0.085, Z = A + 0.085, p = (a: number, d: number, y: number): P3 => [PAD.x + Math.cos(a) * d, y, PAD.z - Math.sin(a) * d], n = (a: number, k: number, y: number): P3 => [Math.cos(a) * k, y, -Math.sin(a) * k], c = i % 2 ? WHITE : RED; b.m = new THREE.Matrix4();
    b.quad([p(A, 33, 0), p(Z, 33, 0), p(Z, 35, 4.6), p(A, 35, 4.6)], [n(A, -1, 0.4), n(Z, -1, 0.4), n(Z, -1, 0.4), n(A, -1, 0.4)], c); b.quad([p(A, 37, 0), p(Z, 37, 0), p(Z, 35.9, 4.6), p(A, 35.9, 4.6)], [n(A, 1, 0.3), n(Z, 1, 0.3), n(Z, 1, 0.3), n(A, 1, 0.3)], c);
    b.quad([p(A, 35, 4.6), p(Z, 35, 4.6), p(Z, 35.9, 4.6), p(A, 35.9, 4.6)], [0, 1, 0], SUNNY); for (const [a, k, on] of [[A, 1, i === 0], [Z, -1, i === 8]] as [number, number, boolean][]) if (on) b.quad([p(a, 33, 0), p(a, 37, 0), p(a, 35.9, 4.6), p(a, 35, 4.6)], [Math.sin(a) * k, 0, Math.cos(a) * k], WARM);
  }
  // striped poles around it with pennants from one to the next; open to the north and the south, where one flies in
  const P = [0.42, 0.75, 1.08].flatMap((a) => [a, Math.PI - a, Math.PI + a, -a]).map((a) => [PAD.x + Math.cos(a) * 41, PAD.z + Math.sin(a) * 41]); P.forEach(([x, z], i) => pole(b, x, z, 9, [RED, TURQ, ORANGE][Math.floor(i / 4)]));
  for (let i = 0; i < 8; i++) bunting(b, [P[i][0], 9, P[i][1]], [P[i + 4][0], 9, P[i + 4][1]], 1.7);
  // hangars
  const vault = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 - i / 12), k = Math.cos(a); return [15 * Math.sign(k) * Math.pow(Math.abs(k), 0.9), 4 + 9 * Math.pow(Math.max(0, Math.sin(a)), 0.85)]; }); vault.unshift([-15, 0]); vault.push([15, 0]);
  hangar(b, at(6, 0, -54), vault, 44, 1, true, ROOFS.red, SUNNY); hangar(b, at(43, 0, -54), vault, 44, 2, true, ROOFS.turq, ORANGE);
  hangar(b, at(96, 0, -16, -Math.PI / 4), [[-20, 0], [-19.4, 7], [-16.5, 11.6], [-12, 13.6], [9, 15.8], [14, 14.6], [18.4, 10], [20, 0]], 36, 3, false, ROOFS.orange, TURQ);
  b.m = at(24.5, 0, -52); b.box(0, 0, 0, 7, 7.5, 30, PEACH, ROOFS.cream); b.box(0, 7.5, -6, 3, 1.4, 8, WHITE, TURQ); b.box(0, 0, 15.2, 2.6, 3.2, 0.7, DARK); awning(b, 0, 4.9, 15, 6, 2.6, RED);
  tower(b);
  // quarters and domes, joined by covered ways
  house(b, at(-58, 0, 28, 0.14), 30, 15, 8.8, 3.5, [2.2, 5.6]); house(b, at(-66, 0, 8, 0.14), 20, 13, 5.4, 3, [2.4], PEACH, TURQ); b.m = at(-54, 0, 28, 0.14); b.loft(rect(14, 10, 3, 4), [[0, 7.7], [0, 9.4], [0.4, 9.4], [0.4, 10.8, GLASS], [-0.4, 10.8, WHITE], [-0.4, 11.4, WHITE], [0.4, 12.1], [2, 12.6]], ROOFS.orange);
  dome(b, -72, -22, 9.5, TURQ); dome(b, -56, -48, 7, ORANGE); b.m = new THREE.Matrix4();
  for (const [p, q] of [[[-68, 1.5, 1], [-71, 1.5, -13]], [[-68, 1.5, -29], [-60, 1.5, -43]], [[-63, 1.5, -21], [-50, 1.5, -21]]] as P3[][]) { b.pipe([p, q], 1.9, PLASTER, 12); for (const t of [0.25, 0.5, 0.75]) b.pipe([[lerp(p[0], q[0], t - 0.04), 1.5, lerp(p[2], q[2], t - 0.04)], [lerp(p[0], q[0], t + 0.04), 1.5, lerp(p[2], q[2], t + 0.04)]], 2.2, SUNNY, 12); }
  // under the dish
  house(b, at(DISH.x, 0, DISH.z, -0.2), 19, 16, 6.8, 3, [3.2], PLASTER, ORANGE); b.m = at(DISH.x, 0, DISH.z); b.loft(round(3.8, 16), [[0, 5.6], [0.9, 8.4, PLASTER], [1.2, 10.4, RED], [0.6, 10.4, WHITE], [0.6, 11.3, WHITE]], PLASTER);
  // fuel: a wall around it, three tanks, two lying ones, the pump house, pipes to the pad and the hangars
  b.m = at(82, 0, 66); for (const [x, z, w, d] of [[0, -21, 48, 0.9], [0, 21, 48, 0.9], [-23.6, 0, 0.9, 41], [23.6, 0, 0.9, 41]]) b.box(x, 0, z, w, 1.6, d, WARM, WHITE);
  tank(b, 70, 76, 7.2, 11, RED); tank(b, 88, 76, 7.2, 11, TURQ); tank(b, 98, 60, 5, 15, ORANGE); capsule(b, 66, 56, 0, 2.5, 15, SUNNY); capsule(b, 73.5, 56, 0, 2.5, 15, RED); house(b, at(85, 0, 53, 0), 9, 8, 4.6, 1.5, [2.2], PEACH, TURQ);
  b.m = new THREE.Matrix4(); for (const [k, l] of [[0, RED], [0.95, SUNNY], [1.9, TURQ]] as [number, Look][]) { b.pipe([[79.2 + k, 0.4, 72], [79.2 + k, 2.4, 72], [79.2 + k, 2.4, 41 - k], [50 - k, 2.4, 41 - k], [50 - k, 2.4, 36 - k]], 0.34, l, 7); b.pipe([[79.2 + k, 2.4, 42 - k], [79.2 + k, 2.4, 10]], 0.34, l, 7); }
  for (let z = 12; z < 70; z += 8) b.box(80.1, 0, z, 3, 2.1, 0.5, WARM); for (let x = 53; x < 78; x += 7) b.box(x, 0, 40.1, 0.5, 2.1, 3, WARM); b.box(49.1, 0, 35, 4.5, 2.8, 4, PEACH, RED); b.box(80.1, 0, 8, 5, 3, 4.5, PEACH, TURQ);
  // solar panels to the south
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = 124 + j * 9.4, z = -34 + i * 11; if (i === 3 && j > 2) continue; b.m = at(x, 0, z); b.pipe([[0, 0, 0], [0, 2.4, 0]], 0.24, WHITE, 6); b.m = at(x, 2.6, z, 0, 0.6); b.box(0, 0, 0, 8.6, 0.3, 5.6, WHITE, SOLAR, true); }
  // the rock at the lagoon
  crag(b, CRAG.x, CRAG.z, 10.8, 17.6, 3, 0.98); crag(b, -143, 87, 8, 11.5, 8); crag(b, -146, 57, 7.6, 8.5, 14); crag(b, -134.5, 91, 4, 4.4, 5); crag(b, -137.5, 55, 3.4, 3.4, 6);
  // pump house at the water, its pipe to the quarters, a jetty with a sunshade
  b.m = at(-72, 0, 56, 0.5); b.loft(rect(6, 5, 1.4, 3), [[0, 0], [0, 3], [-0.5, 3, RED], [-0.5, 3.5, RED], [1, 4.4, RED]], PLASTER, { cap: RED }); b.box(0, 0, 2.6, 1.6, 2.2, 0.5, DARK); b.m = new THREE.Matrix4(); b.pipe([[-86, 0.1, 65], [-83, 1, 62.5], [-74, 1, 57]], 0.4, TURQ, 8); b.pipe([[-70, 0.9, 54], [-64, 0.9, 48], [-63, 0.9, 36]], 0.4, TURQ, 8);
  b.m = at(-82, 0, 80, 0.3); const plank = look(0xc09a6a, 0, 0.9); b.box(-5, 0.6, 0, 15, 0.3, 2.8, plank, plank, true); b.box(-13.5, 0.6, 0, 6, 0.3, 6.5, plank, plank, true); for (const x of [-16, -11, -6, 0.5]) for (const z of [-1.2, 1.2]) b.box(x, -0.2, z, 0.35, 1.7, 0.35, WHITE);
  b.pipe([[-13.8, 0.8, 0.4], [-13.8, 4.4, 0.4]], 0.12, WHITE, 6); for (let i = 0; i < 10; i++) { const p = (k: number): P3 => [-13.8 + Math.cos(k / 10 * 6.283) * 2.7, 3.5, 0.4 + Math.sin(k / 10 * 6.283) * 2.7]; b.cloth([p(i), p(i + 1), [-13.8, 4.6, 0.4]], [0, 1, 0], i % 2 ? WHITE : RED); }
  // masts, floodlights, lamps on roofs
  mast(b, lights, -26, -104, 30, 3.4); mast(b, lights, 118, -74, 25, 3); mast(b, lights, -122, -14, 21, 2.8); mast(b, lights, 126, 76, 19, 2.6);
  for (const [x, z, a] of [[-28, 3, 0.9], [62, 2, -0.7], [-37, 62, 2.3], [52, 78, -2.4], [66, -30, 0.3]]) flood(b, x, z, a);
  lights.push(TOWER.x, 40.1, TOWER.z, 0, 1.3); b.m = at(TOWER.x, 39.9, TOWER.z); b.box(0, 0, 0, 0.5, 0.5, 0.5, BEACON, BEACON); b.m = new THREE.Matrix4();
  for (const [x, y, z] of [[6, 15.4, -33.5], [43, 15.4, -33.5], [DISH.x + 7.5, 8.4, DISH.z + 6], [70, 14.6, 76], [88, 14.6, 76], [98, 18.6, 60]]) { b.box(x, y - 1.8, z, 0.2, 1.8, 0.2, WHITE); b.box(x, y, z, 0.4, 0.4, 0.4, BEACON, BEACON); lights.push(x, y + 0.2, z, 0, 0.7); }
  // pennants from the tower to the roofs and across to the quarters
  bunting(b, [TOWER.x + 6, 26, TOWER.z], [-9, 9, -32], 1.5, 1.9); bunting(b, [TOWER.x + 4, 26, TOWER.z + 5], [-28, 15.6, 3], 2, 1.9); bunting(b, [TOWER.x - 2, 26, TOWER.z + 7], [-54, 12.6, 24], 4, 1.9); bunting(b, [15.5, 11, -32], [33.5, 11, -32], 1.6, 1.5); bunting(b, [-37, 14, 62], [P[1][0], 9, P[1][1]], 1);
  // windsocks
  for (const [x, z] of [[-34, 76], [50, -10]]) { pole(b, x, z, 8, RED, 0.2); b.m = at(x, 7.4, z, 2.2).multiply(at(0, 0, 0, 0, 0.12)).multiply(LIE); b.loft(round(0.85, 10), [[0, 0.3], [0.08, 1.2, ORANGE], [0.16, 2.1, WHITE], [0.26, 3, ORANGE], [0.36, 3.9, WHITE], [0.48, 4.8, ORANGE]], ORANGE); }
  // the wall around the base: low slabs, open where the roads leave and wide open to the south; a coloured post now and then
  for (let i = 0; i < 52; i++) { const a = -2.75 + i * 0.0735, R = 152 + 5 * Math.sin(i * 0.4); if ((a > -1.83 && a < -1.66) || (a > 0.8 && a < 1.02) || a > 1.02 || r() < 0.06) continue; b.m = at(Math.cos(a) * R + 4, 0, Math.sin(a) * R, -a + Math.PI / 2); b.loft(rect(9.8, 1.8), [[0, -0.2], [0, 1.9], [0.25, 2.4, WHITE], [0.6, 2.6, WHITE]], WARM, { cap: WHITE }); if (i % 4 === 0) { b.m = b.m.clone().multiply(at(5.4, 0, 0)); b.loft(rect(1.9, 1.9, 0.5, 2), [[0, 0], [0, 3.2], [-0.25, 3.2, WHITE], [-0.25, 3.7, WHITE], [0.4, 4.3, WHITE]], FLAGS[(i / 4) % 3]); } }
  // knee-high posts along the road from the south
  for (let i = 0; i < 9; i++) for (const k of [-1, 1]) { b.m = at(k * 7.4, 0, 84 + i * 20); b.loft(round(0.5, 7), [[0, 0], [0, 0.8, WHITE], [0, 1.5, i % 2 ? RED : TURQ]], WHITE); }
  // what stands about
  car(b, 30, -4, 1.2, 0, WHITE, RED); car(b, 36, -12, 1.35, 0, SUNNY, TURQ); car(b, 57, 22, 0.2, 1, RED, SUNNY); car(b, -14, -10, 2.6, 2, ORANGE); car(b, -20, -14, 0.5, 2, TURQ, WHITE); car(b, 74, 6, -0.75, 2, RED, WHITE); car(b, 106, 104, 0.62, 1, WHITE, ORANGE); car(b, -50, 45, 1.7, 0, TURQ, WHITE); car(b, -78, 44, 2.2, 2, SUNNY);
  crates(b, 72, -4, -0.78, r, 6); crates(b, 64, -84, 0, r, 5); crates(b, -14, -80, 0.2, r, 4); crates(b, -50, 58, 0.3, r, 4);
  // stones at the water
  for (let i = 0; i < 18; i++) { const a = i < 8 ? 2.7 + r() * 0.9 : r() * 6.283, [x, z] = shore(a, 1, i < 8 ? -3 + r() * 3 : (r() - 0.35) * 5), s = 0.5 + r() * r() * 1.9; if (Math.hypot(x + 84, z - 78) < 8 || Math.hypot(x - FOOT.x, z - FOOT.z) < 4) continue; b.m = at(x, -0.25 * s, z, r() * 6, r() * 0.5, r() * 0.5); b.loft(round(s, 7, r()), [[0.1 * s, 0], [0, 0.35 * s], [0.25 * s, 0.8 * s], [0.62 * s, (0.95 + r() * 0.2) * s]], ROCK); }
  return { geo: b.done(), lights };
}

function dishParts(): THREE.BufferGeometry {
  const b = new Build(4000); b.loft(round(2.8, 14), [[0, 0], [0, 0.7], [0.5, 1]], TURQ); for (const k of [-1, 1]) b.box(k * 2.1, 0.6, -0.4, 0.7, 3.8, 2, WHITE); b.pipe([[-2.5, 3.6, -0.4], [2.5, 3.6, -0.4]], 0.45, TURQ, 8);
  const M = at(0, 3.6, 0.2, 0, -0.42).multiply(LIE), R = 8.4, y = (r: number) => 0.6 + r * r * 0.042; b.m = M;
  const p = [0.4, 2.4, 4.6, 7.1, R]; b.loft(round(R, 30), p.map((r, i) => [R - r, y(r) - 0.3, i > 3 ? RED : undefined] as [number, number, Look?]), WHITE, { smooth: true, cap: false }); b.loft(round(R, 30), [...p].reverse().map((r, i) => [R - r, y(r), i === 1 ? RED : undefined] as [number, number, Look?]), WHITE, { smooth: true, cap: false }); b.loft(round(R, 30), [[0, y(R) - 0.3], [0, y(R)]], RED, { cap: false });
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; b.pipe([1.2, 4, 7.6].map((r) => [Math.cos(a) * r, y(r) - 0.5, Math.sin(a) * r] as P3), 0.2, SUNNY, 4); }
  for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + 0.5; b.pipe([[Math.cos(a) * 5.6, y(5.6), Math.sin(a) * 5.6], [0, 6.2, 0]], 0.13, WHITE, 4); } b.m = M.clone().multiply(at(0, 5.5, 0)); b.loft(round(0.8, 10), [[0.35, 0], [0, 0.4], [0, 1.2], [0.4, 1.5]], ORANGE); b.m = M; b.box(0, -0.8, 0, 2.6, 1.7, 2.6, GREY);
  return b.done();
}

// —— flat on the sand ——
/** One mesh; what comes later lies on top. aG: how much noise eats its edge, what it is (0 earth, 1 concrete, 2 road, 3 green). */
function ground(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], g: number[] = [], uv: number[] = [], idx: number[] = [];
  const v = (x: number, z: number, c: number[], a: number, n: number, k: number, u = 0, w = 0) => { pos.push(x, 0.08, z); col.push(c[0], c[1], c[2], a); g.push(n, k); uv.push(u, w); return pos.length / 3 - 1; };
  const face = (a: number, b: number, c: number, d: number) => { const X = (i: number) => pos[i * 3], Z = (i: number) => pos[i * 3 + 2], up = (i: number, j: number, k: number) => ((Z(j) - Z(i)) * (X(k) - X(i)) - (X(j) - X(i)) * (Z(k) - Z(i)) > 0 ? idx.push(i, j, k) : idx.push(i, k, j)); up(a, b, c); up(a, c, d); };
  const C = (h: number) => look(h).c, DIM = [0.05, 0.03, 0.02];
  const rings = (n: number, R: { p: (a: number) => [number, number]; c: number[]; a: number }[], nz: number, k: number) => { const f = R.map((q) => Array.from({ length: n }, (_, i) => { const [x, z] = q.p(i / n * Math.PI * 2); return v(x, z, q.c, q.a, nz, k, x, z); })); for (let j = 1; j < f.length; j++) for (let i = 0; i < n; i++) face(f[j - 1][i], f[j - 1][(i + 1) % n], f[j][(i + 1) % n], f[j][i]); };
  // the base's own ground: trodden, a little paler than the desert
  rings(36, [[0, 0.5], [0.55, 0.5], [0.8, 0.36], [1, 0]].map(([t, a]) => ({ p: (q: number) => [22 + Math.cos(q) * 128 * t, 4 + Math.sin(q) * 112 * t] as [number, number], c: C(0xdcb688), a })), 0.5, 0);
  // green around the lagoon, then its beach and its bed of pale sand
  const far = (a: number, t: number) => t * (25 + 6 * Math.sin(a * 3 + 1) + 4 * Math.sin(a * 5 + 4) + 5 * Math.cos(a + 2.6));
  rings(56, [[0, 0x55812c, 1], [0.35, 0x5f8f30, 1], [0.6, 0x7f9c3c, 0.9], [0.85, 0xa9a048, 0.55], [1.15, 0xcf9f58, 0]].map(([t, h, a]) => ({ p: (q: number) => shore(q, 1, far(q, t)), c: C(h), a })), 0.8, 3);
  const beach = (a: number) => 2.6 + 1.6 * Math.sin(a * 2 + 5) + 1.1 * Math.sin(a * 5 + 1); rings(64, [[-30, 0xf2dcae, 1], [-1.5, 0xe9cd98, 1], [0.35, 0xd9b782, 1], [0.6, 0xf4dfb4, 1], [1, 0xefd6a4, 0.75], [1.5, 0xe6c88f, 0]].map(([t, h, a]) => ({ p: (q: number) => (t < -9 ? [POND.x, POND.z] as [number, number] : shore(q, 1, t < 0 ? t : beach(q) * t)), c: C(h), a })), 0.3, 0);
  // roads: from the warp gate in the south to the pad, a branch to the south-east, from the hangars to the north-west, a path to the water, one to the panels
  const road = (p: number[][], w: number, c: number, fade: number, k = 2) => { const cv = new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z))), n = 18; let last: number[] = []; const L = cv.getLength(); for (let i = 0; i <= n; i++) { const t = i / n, q = cv.getPoint(t), d = cv.getTangent(t), a = 0.95 * (1 - smooth((t - 1 + fade) / fade)), row = [-1.25, -0.8, 0.8, 1.25].map((s) => v(q.x - d.z * s * w / 2, q.z + d.x * s * w / 2, C(c), Math.abs(s) > 1 ? 0 : a, 0.7, k, s * w / 2, t * L)); if (i) for (let j = 0; j < 3; j++) face(last[j], last[j + 1], row[j + 1], row[j]); last = row; } };
  road([[2, 86], [34, 92], [76, 106], [112, 134], [142, 186]], 10, 0xbfa27c, 0.55); road([[0, 58], [0, 120], [0, 190], [0, 258]], 9.4, 0xbfa27c, 0.05); road([[-12, -20], [-14, -72], [-22, -120], [-20, -186]], 10, 0xbfa27c, 0.5); road([[-30, 50], [-42, 51], [-62, 48], [-76, 60], [-80, 78]], 5, 0xe0bd86, 0.1, 0); road([[60, 6], [92, 34], [112, 44], [122, 20], [122, -20]], 6, 0xcaa878, 0.2, 2);
  // concrete between the pad and the hangars
  const slab = (x: number, z: number, w: number, d: number, yaw: number) => { const c = C(0xc4b59c), s = Math.sin(yaw), k = Math.cos(yaw), q = (f: number, a: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const X = i * (w / 2 + f), Z = j * (d / 2 + f); return v(x + X * k + Z * s, z - X * s + Z * k, c, a, 0.55, 1, X, Z); }), A = q(-2, 1), B = q(1, 0); face(A[0], A[1], A[2], A[3]); for (let i = 0; i < 4; i++) face(A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]); };
  slab(19, -10, 86, 48, 0); slab(80, 2, 34, 34, -Math.PI / 4); slab(-38, -8, 40, 18, 0);
  // lines that lead from the doors to the pad, each in its hangar's colour
  const line = (x0: number, z0: number, x1: number, z1: number, w: number, h: number) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), X = -dz / l * w / 2, Z = dx / l * w / 2, c = C(h), q = [[x0 + X, z0 + Z], [x1 + X, z1 + Z], [x1 - X, z1 - Z], [x0 - X, z0 - Z]].map(([a, b]) => v(a, b, c, 0.9, 0.35, 0, a, b)); face(q[0], q[1], q[2], q[3]); };
  line(6, -31, 6, 7, 1, RED_); line(43, -31, 43, -5, 1, TURQ_); line(43.35, -5.35, 22, 15, 1, TURQ_); line(83, -3, 62, 18, 1, ORANGE_); line(62.4, 17.8, 32, 28, 1, ORANGE_); for (const x of [-12, 24.5, 60]) line(x, -31, x, -14, 0.5, 0xfff4dc);
  // the dark where a wall meets the ground
  const shade = (x: number, z: number, w: number, d: number, yaw = 0, o = 3.5) => { const s = Math.sin(yaw), k = Math.cos(yaw), q = (f: number, a: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const X = i * (w / 2 + f), Z = j * (d / 2 + f); return v(x + X * k + Z * s, z - X * s + Z * k, DIM, a, 0, 0); }), A = q(-0.6, 0.5), B = q(o * 0.35, 0.2), D = q(o, 0); for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; face(A[i], A[n], B[n], B[i]); face(B[i], B[n], D[n], D[i]); } };
  for (const [x, z, w, d, y] of [[6, -54, 31, 44], [43, -54, 31, 44], [96, -16, 40, 36, -Math.PI / 4], [24.5, -52, 7, 30], [TOWER.x, TOWER.z, 24, 18], [TOWER.x - 17, TOWER.z + 3, 13, 12], [-58, 28, 30, 15, 0.14], [-66, 8, 20, 13, 0.14], [DISH.x, DISH.z, 19, 16, -0.2], [66, 56, 5, 15], [73.5, 56, 5, 15], [85, 53, 9, 8], [-72, 56, 6, 5, 0.5], [82, 45, 48, 1], [82, 87, 48, 1], [58.4, 66, 1, 41], [105.6, 66, 1, 41]] as number[][]) shade(x, z, w, d, y);
  for (const [x, z, r] of [[-72, -22, 10], [-56, -48, 7.6], [70, 76, 7.6], [88, 76, 7.6], [98, 60, 5.4], [PAD.x, PAD.z, 30.2], [CRAG.x, CRAG.z, 12], [-143, 87, 9], [-146, 57, 8.6]]) rings(24, [[r - 0.6, 0.5], [r + 1.2, 0.2], [r + 3.6, 0]].map(([R, a]) => ({ p: (q: number) => [x + Math.cos(q) * R, z + Math.sin(q) * R] as [number, number], c: DIM, a })), 0, 0);
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); o.setAttribute("aG", new THREE.Float32BufferAttribute(g, 2)); o.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(idx); return o;
}

function water(): THREE.BufferGeometry {
  const N = 64, S = [1.04, 0.97, 0.88, 0.72, 0.45, 0], pos: number[] = [], d: number[] = [], idx: number[] = [];
  S.forEach((s, j) => { for (let i = 0; i < N; i++) { const [x, z] = shore(i / N * Math.PI * 2, s); pos.push(x, 0.14, z); d.push(j / (S.length - 1)); if (j) { const a = (j - 1) * N + i, b = (j - 1) * N + (i + 1) % N; idx.push(a, a + N, b, b, a + N, b + N); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute("aD", new THREE.Float32BufferAttribute(d, 1)); g.setIndex(idx); return g;
}
/** The waterfall: two sheets, from a pool on the rock over its edge; uv: across 0..1 (+3 for the second), metres along the way. */
function falls(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], N = 14, W = 6, way = (t: number): [number, number] => { const f = (t - 0.18) / 0.82; return f < 0 ? [lerp(CRAG.x + 4, CRAG.x + 9.4, t / 0.18), 17.3 - 0.45 * t / 0.18] : [CRAG.x + 9.4 + 4.9 * Math.pow(f, 0.68), 16.75 * (1 - Math.pow(f, 1.45)) + 0.1]; };
  for (const [k, w, o] of [[0, 2.6, 0], [1, 1.7, 0.55]]) { const b = pos.length / 3; let L = 0, last = way(0); for (let j = 0; j <= N; j++) { const t = j / N, [x, y] = way(t), h = w * (0.8 + 0.45 * t); L += Math.hypot(x - last[0], y - last[1]); last = [x, y]; for (let i = 0; i <= W; i++) { const s = i / W * 2 - 1; pos.push(x + o + 0.7 * (1 - s * s) * Math.min(1, t * 3), y, CRAG.z + s * h + k * 0.5); uv.push(i / W + k * 3, L); nor.push(0.8, 0.45, s * 0.4); if (j && i) { const a = b + j * (W + 1) + i, c = a - W - 1; idx.push(a, a - 1, c, c, a - 1, c - 1); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

// —— what grows ——
function plant() {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], C = (h: number) => look(h).c;
  const tri = (p: P3[], n: P3[], c: number[][]) => p.forEach((q, i) => { pos.push(...q); const l = 1 / Math.hypot(...n[i]); nor.push(n[i][0] * l, n[i][1] * l, n[i][2] * l); col.push(...c[i]); });
  return { tri, C, done() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return g; } };
}
/** 10 m high, its foot at the origin: a bent trunk, a beard of dry leaves, a crown of fronds with toothed edges. */
function palm(seed: number, fronds: number, bend: number): THREE.BufferGeometry {
  const r = rng(seed), g = plant(), H = 10, n = 5, m = 5, bark = [g.C(0x7d6040), g.C(0xa88458)], X = (t: number) => bend * t * t, R = (t: number) => 0.34 - 0.14 * t + 0.24 * Math.max(0, 1 - t * 9) + (t > 0.93 ? 0.08 : 0);
  const p = (t: number, a: number): [P3, P3] => { const A = a / n * Math.PI * 2, x = Math.cos(A), z = Math.sin(A); return [[X(t) + x * R(t), t * H, z * R(t)], [x, 0, z]]; };
  for (let j = 0; j < m; j++) for (let a = 0; a < n; a++) { const q = [p(j / m, a), p(j / m, a + 1), p((j + 1) / m, a + 1), p((j + 1) / m, a)], c = bark[j % 2]; g.tri([q[0][0], q[2][0], q[1][0]], [q[0][1], q[2][1], q[1][1]], [c, c, c]); g.tri([q[0][0], q[3][0], q[2][0]], [q[0][1], q[3][1], q[2][1]], [c, c, c]); }
  const leaf = (az: number, up: number, L: number, droop: number, wide: number, base: number[], tip: number[], N: number, y0: number) => {
    const cx = Math.cos(az), cz = Math.sin(az), q = (t: number): P3 => { const o = L * (t - 0.18 * t * t * droop); return [bend + cx * o, H + y0 + L * (up * t - droop * 0.62 * t * t), cz * o]; };
    for (let i = 0; i < N; i++) for (const k of [-1, 1]) {
      const t0 = 0.06 + i / N * 0.94, t1 = 0.06 + (i + 1) / N * 0.94, a = q(t0), b = q(t1), w = wide * Math.pow(Math.sin(Math.PI * Math.min(1, 0.14 + t0 * 0.8)), 0.7) * (0.85 + r() * 0.3), e = q(Math.min(1.08, t1 + 0.1)), hang = 0.42 + 0.3 * t0, c = base.map((v, j) => lerp(v, tip[j], t0)), E: P3 = [e[0] - cz * k * w, e[1] - w * hang, e[2] + cx * k * w], N0: P3 = [-cz * k * 0.45 + cx * t0 * 0.6, 1, cx * k * 0.45 + cz * t0 * 0.6], T = tip.map((v) => v * 1.15);
      g.tri(k > 0 ? [a, E, b] : [b, E, a], [N0, [N0[0] * 1.6, 1, N0[2] * 1.6], N0], [c, T, c]);
    }
  };
  for (let i = 0; i < fronds; i++) { const a = i * 2.39996 + r() * 0.3, f = i / (fronds - 1); leaf(a, lerp(0.95, 0.22, f), 4.5 + r() * 1.1 - (1 - f) * 0.5, lerp(0.85, 1.25, f) + r() * 0.15, 1.15, g.C(0x3c6e24), g.C(f > 0.85 ? 0xb0b04c : 0x86b043), 7, 0.1); }
  for (let i = 0; i < 4; i++) leaf(i * 1.57 + 0.5, -0.35, 2 + r(), 1.5, 0.5, g.C(0x8d6c38), g.C(0xc09a55), 3, -0.15);
  return g.done();
}
/** Grass, reeds, thorny things: blades out of one root, about 1 m. */
function tuft(): THREE.BufferGeometry {
  const r = rng(9), g = plant(), a0 = g.C(0x4c7028), a1 = g.C(0xaebb55);
  for (let i = 0; i < 11; i++) { const a = i * 2.4 + r(), o = 0.25 + r() * 0.65, h = 1.15 - o * 0.55 + r() * 0.2, x = Math.cos(a), z = Math.sin(a), w = 0.115, s = 0.14 * r(), n: P3 = [x * 0.6, 1, z * 0.6], A: P3 = [x * s - z * w, 0, z * s + x * w], B: P3 = [x * s + z * w, 0, z * s - x * w], M0: P3 = [x * o * 0.5 - z * w, h * 0.7, z * o * 0.5 + x * w], M1: P3 = [x * o * 0.5 + z * w, h * 0.7, z * o * 0.5 - x * w], T: P3 = [x * o * 1.1, h * (1 - o * 0.35), z * o * 1.1], m = a0.map((v, j) => lerp(v, a1[j], 0.5)); g.tri([A, B, M1], [n, n, n], [a0, a0, m]); g.tri([A, M1, M0], [n, n, n], [a0, m, m]); g.tri([M0, M1, T], [n, n, n], [m, m, a1]); }
  return g.done();
}
/** A bush: a ball of crossed leaves, light on top. */
function bush(): THREE.BufferGeometry {
  const r = rng(21), g = plant(), d = g.C(0x2f5520), l = g.C(0x86a840);
  for (let i = 0; i < 46; i++) { const y = 1 - (i + 0.5) / 46 * 1.25, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, n: P3 = [Math.cos(a) * q, y, Math.sin(a) * q], k = 0.8 + r() * 0.3, c: P3 = [n[0] * k, 0.38 + n[1] * 0.68 * k, n[2] * k], t = r() * 6.28, s = 0.42 + r() * 0.18, A: P3[] = [0, 2.1, 4.2].map((o) => { const u = Math.cos(t + o) * s, v = Math.sin(t + o) * s; return [c[0] - Math.sin(a) * u - Math.cos(a) * y * v + n[0] * (o ? 0 : 0.2), Math.max(0, c[1] + q * v), c[2] + Math.cos(a) * u - Math.sin(a) * y * v + n[2] * (o ? 0 : 0.2)]; }), h = clamp(c[1]), cc = d.map((v, j) => lerp(v, l[j], h * (0.6 + r() * 0.4))), N: P3 = [n[0], n[1] + 0.5, n[2]]; g.tri(A, [N, N, N], [cc.map((v) => v * 1.25), cc, cc.map((v) => v * 0.75)]); }
  return g.done();
}

// —— materials ——
// The ground is moved and turned under the ship while one flies: every place and direction in here is in the mesh's own space.
/** One clock for everything that moves here: water, falls, leaves, cloth. */
const clock = { value: 0 };
export function tick(sec: number): void { clock.value = sec; }
const NOISE = /* glsl */ `
  float bh(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
  float bn(vec2 p){ vec2 i = floor(p), f = p - i; f *= f*(3. - 2.*f); return mix(mix(bh(i), bh(i + vec2(1,0)), f.x), mix(bh(i + vec2(0,1)), bh(i + vec2(1,1)), f.x), f.y); }
  float bf(vec2 p, float px){ float s = 0., a = .5, w = 0.; for (int i = 0; i < 4; i++){ float v = clamp(1.6 - px*2.2, 0., 1.); s += mix(.5, bn(p), v)*a; w += a; p = p*2.13 + 7.7; px *= 2.13; a *= .5; } return s/w; }
  // a line of half width w at 0, never thinner than a pixel, paler instead
  float ln(float d, float w, float f){ f = max(f, 1e-4); return (1. - smoothstep(w, w + f, abs(d)))*min(1., w*2./f); }
  float rep(float x, float s){ return (fract(x/s + .5) - .5)*s; }
  // 0 and 1 in turn, each s long; grey where they are finer than a pixel
  float alt(float x, float s, float f){ f = max(f, 1e-4); return mix(smoothstep(-f*.5, f*.5, abs(rep(x, 2.*s)) - s*.5), .5, clamp(f/s - .5, 0., 1.)); }`;
const SAND = "vec3(.66,.37,.135)", CREAMY = "vec3(.905,.775,.555)";

function solid(time: THREE.IUniform<number>): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    // cloth moves; both its sides (the one that looks up a little, and the other) the same way
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aFx; varying vec4 vFx; varying vec2 vU; varying vec3 vP, vG; uniform float uTime;").replace("#include <begin_vertex>", "#include <begin_vertex>\nif (aFx.w > 6.5 && aFx.w < 7.5) transformed += normal*(normal.y > 0. ? 1. : -1.)*uv.y*(.25 + .4*sin(uTime*2.6 + position.x*.9 + position.z*.7));\nvFx = aFx; vU = uv; vP = position; vG = normal;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec4 vFx; varying vec2 vU; varying vec3 vP, vG; uniform float uTime; float gL;\n${NOISE}`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        float kd = floor(vFx.w + .5), up = normalize(vG).y; vec2 fu = fwidth(vU); vec2 wp = vP.xz + vP.y*.37; float fp = length(fwidth(wp)); gL = vFx.x; vec3 dc = diffuseColor.rgb;
        if (kd == 1.) { // plaster and concrete: slabs, seams, a few streaks
          vec2 cell = up > .7 ? vec2(5.) : vec2(4.2, 3.1), id = floor(vU/cell + .5); float seam = max(ln(rep(vU.x + cell.x*.5, cell.x), .035, fu.x), ln(rep(vU.y + cell.y*.5, cell.y), .035, fu.y));
          float vis = clamp(2. - max(fu.x, fu.y)*1.2, 0., 1.); dc *= 1. + (bh(id + floor(dc.r*90.)) - .5)*.07*vis; dc *= 1. - seam*.26;
          if (up < .7) dc *= 1. - .1*smoothstep(.45, .85, bn(vec2(vU.x*1.7, vP.y*.16)))*clamp(1.5 - fu.x*1.7, 0., 1.);
          dc *= .93 + .14*bf(wp*.35, fp*.35);
        } else if (kd == 2.) { float s = rep(vU.x, .9), v = clamp(1.6 - fu.x*2.4, 0., 1.); dc *= 1. - .16*v*smoothstep(.24, .34, abs(s)); dc *= 1. - .22*ln(rep(vU.y, 4.6), .06, fu.y); dc *= .92 + .16*bf(wp*.3, fp*.3); }
        else if (kd == 3.) { // the pad: a chequered band, rings, chevrons that point north
          float r = length(vU), a = atan(vU.y, vU.x), f = max(fu.x, fu.y); vec3 white = vec3(.88,.80,.64), red = vec3(.60,.03,.018), dk = vec3(.05,.045,.045), tq = vec3(.02,.36,.35), yl = vec3(.88,.50,.06); float n = bf(vU*.45, f*.45), wear = 1. - .8*smoothstep(.68, .84, n), fa = f/max(r, .5);
          dc *= 1. + (bh(vec2(floor(a*24./6.2832), floor(r/5.8))) - .5)*.08; dc *= 1. - .3*max(ln(rep(a, 6.2832/24.)*r, .04, f), ln(rep(r + 2.9, 5.8), .04, f))*step(3., r);
          float q1 = alt(a, 6.2832/56., fa), q2 = alt(r - 21.75, 2.5, f), ck = q1 + q2 - 2.*q1*q2, bd = smoothstep(20.5, 20.5 + f, r)*(1. - smoothstep(25.5, 25.5 + f, r)); dc = mix(dc, mix(white, dk, ck), bd*mix(.75, 1., wear));
          dc = mix(dc, red, wear*max(ln(r - 26.1, .6, f), ln(r - 19.9, .6, f))); dc = mix(dc, tq, .92*wear*(1. - smoothstep(16.6, 16.6 + f, r))); dc = mix(dc, white, wear*ln(r - 16.2, .45, f));
          vec2 q = vec2(abs(vU.x), vU.y); for (int i = 0; i < 2; i++){ float d = (q.y - q.x*.8 + 8.6 - float(i)*7.4)*.78, w = ln(d - 1.5, 1.5, f)*(1. - smoothstep(8.6, 8.6 + f, q.x)); dc = mix(dc, i == 0 ? yl : white, wear*w); }
          dc = mix(dc, dk, .3*smoothstep(.5, .85, bf(vU*.16 + 3., f*.16))*(1. - smoothstep(6., 22., r)));
        } else if (kd == 4.) dc *= .8 + .5*bh(floor(vU/vec2(1.7, 1.5)));
        else if (kd == 5.) gL *= smoothstep(.55, .95, sin(uTime*2.2 + vP.x*.07));
        else if (kd == 6.) { dc *= 1. + .25*bh(floor(vU/1.4)); dc = mix(dc, vec3(.32,.33,.34), .8*max(ln(rep(vU.x, 1.4), .03, fu.x), ln(rep(vU.y, 1.4), .03, fu.y))); }
        else if (kd == 8.) { // rock in layers of red, orange and yellow
          float w = bf(vP.xz*.16, fp*.16), y = vP.y + w*2.2 + vP.x*.03, fy = fwidth(y), L = bn(vec2(y*1.05, 3.)), t = bn(vec2(y*4.3, 9.)); dc = mix(vec3(.45,.105,.035), vec3(.74,.36,.10), smoothstep(.25, .65, L)); dc = mix(dc, vec3(.86,.56,.24), smoothstep(.66, .85, L)); dc *= mix(1., .78 + .4*t, clamp(1.5 - fy*3., 0., 1.)); dc *= .74 + .52*bf(wp*.8 + vP.y*.6, fp*.9);
          dc = mix(dc, vec3(.72,.44,.17), .6*smoothstep(.75, .97, up)); dc *= mix(.6, 1., smoothstep(0., 1.6, vP.y)); }
        else if (kd == 9.) dc = mix(dc, ${CREAMY}, alt(vU.x + .25, .62, fu.x));
        // sand: blown against the foot of things and left lying on top of them
        if (kd < 3. && vFx.x < .05) { float n = bf(wp*.5, fp*.5), low = smoothstep(1.7, 0., vP.y + (n - .5)*2.6)*.5; low = max(low, smoothstep(.75, .95, up)*smoothstep(.58, .8, bf(vP.xz*.11, fp*.11))*.35*step(.5, kd)); dc = mix(dc, ${SAND}*(.85 + n*.3), low); }
        diffuseColor.rgb = dc;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vFx.y;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vFx.z;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb*gL*(vFx.x < 1. ? vec3(1.25, 1., .72)*1.6 : vec3(1.)) + (kd == 7. || kd == 9. ? diffuseColor.rgb*.16 : vec3(0.));")
      // panes and cells show the sky
      .replace("#include <opaque_fragment>", "if (kd == 4. || kd == 6.) { vec3 v = normalize(vViewPosition), R = reflect(-v, normal); float y = dot(R, normalize((viewMatrix*vec4(0., 1., 0., 0.)).xyz)), F = .07 + .8*pow(1. - max(dot(normal, v), 0.), 4.); outgoingLight += mix(mix(vec3(.62,.46,.30), vec3(.72,.70,.66), smoothstep(-.12, .04, y)), vec3(.13,.28,.55), smoothstep(.02, .7, y))*F; }\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "base-solid-v2"; return m;
}

function flat(): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aG; varying vec2 vK, vU; varying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvK = aG; vU = uv; vP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vK, vU; varying vec3 vP;\n${NOISE}`).replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
      float fp = length(fwidth(vP.xz)), n = bf(vP.xz*.22, fp*.22), n2 = bf(vP.xz*1.3 + 40., fp*1.3), a = diffuseColor.a;
      if (vK.x > 0.) { a = smoothstep(.5 - .22, .5 + .22, a + ((n*.65 + n2*.35) - .5)*vK.x*2.4*(1. - abs(a*2. - 1.)*.55))*min(1., a*1.6 + .1)*step(.001, a); diffuseColor.rgb *= .78 + .3*n2 + .16*n; }
      if (vK.y > 2.5) { diffuseColor.rgb *= .72 + .6*bn(vP.xz*.31 + 9.); diffuseColor.rgb = mix(diffuseColor.rgb, ${SAND}, smoothstep(.62, .8, n)*.5); } // tufts, bare spots
      else if (vK.y > 1.5) { float t = abs(abs(vU.x) - 1.5); diffuseColor.rgb *= 1. - .2*(1. - smoothstep(.25, .7, t)); diffuseColor.rgb = mix(diffuseColor.rgb, ${SAND}, .45*smoothstep(.45, .7, n)); }
      else if (vK.y > .5) { vec2 f = fwidth(vU); diffuseColor.rgb *= 1. + (bh(floor(vU/6. + .5)) - .5)*.1; diffuseColor.rgb *= 1. - .3*max(ln(rep(vU.x + 3., 6.), .05, f.x), ln(rep(vU.y + 3., 6.), .05, f.y)); diffuseColor.rgb = mix(diffuseColor.rgb, ${SAND}, .4*smoothstep(.55, .8, bf(vP.xz*.08, fp*.08))); }
      diffuseColor.a = a;`);
  };
  m.customProgramCacheKey = () => "base-flat-v2"; return m;
}

/**
 * Water, for flat meshes that lie on the sand or in a bed (transparent, writes no depth). The geometry has a float
 * attribute `aD`: 0 at the shore (there it fades out) to 1 where it is deepest; or give `depth` and it is that everywhere.
 * feet: where something falls in (foam and rings, at most a few). trees: an ellipse of palms around it that it mirrors.
 * flow: metres a second along x and z, for a stream.
 */
export function waterMaterial(o: { depth?: number; feet?: { x: number; z: number; r?: number }[]; trees?: { x: number; z: number; rx: number; rz: number }; flow?: [number, number] } = {}): THREE.Material {
  const time = clock, f1 = (v: number) => v.toFixed(3), feet = o.feet ?? [], T = o.trees, flow = o.flow ?? [0, 0];
  const m = new THREE.MeshStandardMaterial({ color: 0x0f3a3c, roughness: 0.09, metalness: 0, envMapIntensity: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -24 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aD; varying float vD; varying vec3 vP, vI;").replace("#include <begin_vertex>", `#include <begin_vertex>\nvD = ${o.depth === undefined ? "aD" : f1(o.depth)}; vP = position; vI = transpose(mat3(modelMatrix))*((modelMatrix*vec4(position, 1.)).xyz - cameraPosition);`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vD; varying vec3 vP, vI; uniform float uTime; uniform highp mat4 modelViewMatrix;\n${NOISE}`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        vec2 fl = vP.xz - uTime*vec2(${f1(flow[0])}, ${f1(flow[1])}); float wx = length(fwidth(vP.xz)), sh = vD + (bf(vP.xz*.12, wx*.12) - .5)*.3*smoothstep(0., .25, vD), dp = smoothstep(.1, .85, sh); diffuseColor.rgb = mix(vec3(.10,.66,.56), vec3(.006,.30,.36), dp); diffuseColor.a = smoothstep(0., .14, vD)*mix(.38, .92, smoothstep(.02, .7, sh));
        // light that the ripples gather on the bed
        vec2 cp = fl*.55; float ca = abs(bn(cp + uTime*.35) - bn(cp*1.3 + 7. - uTime*.3)); diffuseColor.rgb += vec3(.10,.22,.17)*(1. - smoothstep(0., .12, ca))*(1. - dp)*clamp(1.5 - wx*.9, 0., 1.);
        // foam: where the water falls in, in rings that move away, and a thin line at the beach
        float fd = 99.; ${feet.map((q) => `fd = min(fd, length((vP.xz - vec2(${f1(q.x)}, ${f1(q.z)}))*${f1(3.5 / (q.r ?? 3.5))}*vec2(1., .75)));`).join(" ")} float fz = bf(fl*1.5 + vec2(-uTime*.9, 0.), wx*1.5), foam = 1. - smoothstep(.8, 4.6, fd + (fz - .5)*5.); foam += .55*(1. - smoothstep(3., 13., fd))*smoothstep(.62, .9, sin(fd*1.7 - uTime*3.4 + fz*3.)*.5 + .5)*smoothstep(.4, .6, fz);
        foam = clamp(max(foam, .55*(1. - smoothstep(0., .035, abs(vD - .1 - .03*sin(uTime*.8 + vP.x*.3) - (fz - .5)*.08)))), 0., 1.);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92,.96,.95), foam); diffuseColor.a = max(diffuseColor.a, foam*.92);`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `vec2 gr = vec2(0.); { vec2 p = fl; float px = wx;
        for (int i = 0; i < 6; i++){ float k = float(i), A = k*2.4 + .5, f = 1.1*pow(1.55, k); vec2 d = vec2(cos(A), sin(A)); gr += d*cos(dot(p, d)*f + uTime*sqrt(f)*1.7 + 2.5*bn(p*.25 + k*3. + uTime*.07))*.016*clamp(1.5 - px*f*.5, 0., 1.); }
        gr *= .35 + 1.3*bn(p*.09 + uTime*.05) + 2.*(1. - smoothstep(2., 12., fd)); normal = normalize((modelViewMatrix*vec4(-gr.x, 1., -gr.y, 0.)).xyz); }`)
      // the sky, and before it the dark line of palms on the far shore
      .replace("#include <opaque_fragment>", /* glsl */ `{ vec3 I = normalize(vI), N = normalize(vec3(-gr.x, 1., -gr.y)), R = reflect(I, N); float F = .02 + .98*pow(1. - clamp(dot(-I, N), 0., 1.), 5.), y = max(R.y, 0.);
        vec3 sky = mix(vec3(.74,.68,.58), vec3(.10,.25,.54), pow(smoothstep(0., .8, y), .6)); ${T ? `vec2 el = vec2(${f1(T.rx)}, ${f1(T.rz)}), c = (vP.xz - vec2(${f1(T.x)}, ${f1(T.z)}))/el, d = normalize(R.xz + 1e-5)/el; float B = dot(c, d), A = dot(d, d), T = (-B + sqrt(max(0., B*B - A*(dot(c, c) - 1.))))/A; vec2 hit = c + d*T; float an = atan(hit.y, hit.x), h = (T + 4.)*R.y/max(length(R.xz), .05), tree = 1.5 + 11.*smoothstep(.45, .75, bn(vec2(an*4. + 20., 3.)))*(.5 + .8*bn(vec2(an*26. + 90., h*.5)));
        sky = mix(vec3(.05,.085,.022), sky, smoothstep(tree - 1., tree + 1., h));` : ""} outgoingLight = mix(outgoingLight, sky, (F*.95 + .02)*smoothstep(0., .1, vD)*(1. - foam)); }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "base-water-v4" + JSON.stringify(o); return m;
}

/** Falling water. uv: across 0..1, metres along the way (a second sheet in the same mesh: across 3..4). y0: height of its foot, h: how far it falls. */
export function fallMaterial(o: { y0?: number; h?: number } = {}): THREE.Material {
  const time = clock, y0 = o.y0 ?? 0, h = o.h ?? 17;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vU; varying float vH;").replace("#include <begin_vertex>", `#include <begin_vertex>\nvU = uv; vH = (position.y - ${y0.toFixed(2)})*${(17 / h).toFixed(4)};`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vU; varying float vH; uniform float uTime;\n${NOISE}`).replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
      float k = step(2., vU.x), s = vU.x - k*3., px = length(fwidth(vU*vec2(5., 1.))), go = vU.y*(k > .5 ? .30 : .24) - uTime*2.6, st = bf(vec2(s*13. + k, go), px*.5)*.6 + bf(vec2(s*34. + 5.*k, go*1.7), px)*.4, e = smoothstep(0., .22, s)*(1. - smoothstep(.78, 1., s)), low = 1. - smoothstep(1., 16., vH);
      diffuseColor.rgb = mix(vec3(.10,.55,.58), vec3(.93,.97,.96), smoothstep(.34, .6, st + low*.18)); diffuseColor.a = smoothstep(.12, .5, e*(.55 + st*.9) - (1. - e)*.3)*mix(.96, .7, low*low)*smoothstep(-.1, 1.2, vH);`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb*.18;");
  };
  m.customProgramCacheKey = () => `base-fall-v3 ${y0} ${h}`; return m;
}

function leafy(sway: number): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = clock;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", `#include <begin_vertex>\n{ float ph = instanceMatrix[3].x*.13 + instanceMatrix[3].z*.09, k = position.y*position.y*${sway.toFixed(5)}; transformed.x += k*(sin(uTime*.9 + ph) + .4*sin(uTime*2.3 + ph*3. + position.x)); transformed.z += k*.7*sin(uTime*1.1 + ph*1.7 + position.z*.4); }`);
    // light comes through leaves: seen from below they keep part of the light of their upper side
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb*vec3(.16, .15, .05); if (!gl_FrontFacing) diffuseColor.rgb *= vec3(.72, .78, .5);");
  };
  m.customProgramCacheKey = () => `base-leaf-${sway}`; return m;
}

/** Points that face the eye: the lamps on the masts, never smaller than a few pixels (kind 0), and the mist at the foot of the fall (kind 1). x, y, z, kind, size each. */
function sparks(l: number[], time: THREE.IUniform<number>): THREE.Points {
  const g = new THREE.BufferGeometry(), n = l.length / 5, p = new Float32Array(n * 3), a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p.set(l.slice(i * 5, i * 5 + 3), i * 3); a.set(l.slice(i * 5 + 3, i * 5 + 5), i * 2); }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("aB", new THREE.BufferAttribute(a, 2)); g.computeBoundingSphere();
  return new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uTime: time }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec2 aB; uniform float uTime; varying float vI, vM; void main(){ vec3 o = position; vM = aB.x; float ph = 0.;
      if (vM > .5) { ph = fract(uTime*.35 + position.x*3.7 + position.z*1.9); o += vec3(ph*2.6, ph*2.2, (fract(position.z*7.3) - .5)*ph*3.); }
      vec4 p = modelViewMatrix*vec4(o, 1.); p.xyz *= 1. - 1.2/max(length(p.xyz), 3.); gl_Position = projectionMatrix*p; float s = aB.y*2600./-p.z;
      if (vM > .5) { gl_PointSize = min(s*(.5 + ph)*.36, 400.); vI = .34*sin(ph*3.14); } else { gl_PointSize = clamp(s, 5., 60.); vI = smoothstep(.55, .95, sin(uTime*2.2 + position.x*.07))*clamp(1.25 + p.z/2600., .15, 1.); } }`,
    fragmentShader: "varying float vI, vM; void main(){ float r = length(gl_PointCoord - .5)*2., k = max(0., 1. - r); if (vM > .5) { float a = k*k*(3. - 2.*k)*vI; gl_FragColor = vec4(vec3(.97, .98, .97)*a, a); } else gl_FragColor = vec4(vec3(1., .26, .12)*(k*k*.55 + (1. - smoothstep(.1, .35, r))*1.2)*vI, 0.); }" }));
}

const cut = (v: number) => v - Math.floor(v);
let crown: { geo: THREE.BufferGeometry[]; mat: THREE.Material } | undefined;
/** Palms where you want them (two shapes, one draw call each; about 220 triangles a palm). s 1: 10 m high; their tint is a little different each. */
export function palms(at: { x: number; y: number; z: number; s: number; yaw: number }[]): THREE.InstancedMesh[] {
  crown ??= { geo: [palm(3, 10, 1.1), palm(8, 12, -2.1)], mat: leafy(0.0016) }; const half = [0, 1].map((k) => at.filter((_, i) => (cut(Math.sin(i * 12.99 + 1) * 437.58) < 0.55 ? 0 : 1) === k)), C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  return half.flatMap((l, k) => { if (!l.length) return []; const q = new THREE.InstancedMesh(crown!.geo[k], crown!.mat, l.length); l.forEach((p, i) => { const h = cut(Math.sin(p.x * 3.7 + p.z * 1.3) * 91.7), t = 0.85 + h * 0.3; q.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, p.y, p.z), Q.setFromEuler(E.set((h - 0.5) * 0.14, p.yaw, (cut(h * 7.7) - 0.5) * 0.14, "YXZ")), new THREE.Vector3(p.s, p.s, p.s))); q.setColorAt(i, C.setRGB(t * (0.95 + cut(h * 3.3) * 0.25), t, t * 0.9)); }); q.castShadow = q.receiveShadow = true; q.computeBoundingSphere(); return [q]; });
}

export function createBase(): { group: THREE.Group; update(sec: number): void } {
  const group = new THREE.Group(), time = clock, add = <T extends THREE.Object3D>(o: T, cast = true, order = 0) => { o.castShadow = cast; o.receiveShadow = true; o.renderOrder = order; group.add(o); return o; };
  const S = standing(), sm = solid(time); add(new THREE.Mesh(S.geo, sm)); const dish = add(new THREE.Mesh(dishParts(), sm)); dish.position.set(DISH.x, 11.2, DISH.z);
  add(new THREE.Mesh(ground(), flat()), false, -2); add(new THREE.Mesh(water(), waterMaterial({ feet: [FOOT], trees: { ...POND, rx: 33, rz: 25 } })), false, -1); add(new THREE.Mesh(falls(), fallMaterial()), false, 1);
  // palms in clumps around the lagoon, some on the rock, one or two at the houses
  const r = rng(41), P: { x: number; y: number; z: number; s: number; yaw: number }[] = [], trees: [number, number][] = [], set = (x: number, z: number, h: number, y = -0.1) => { trees.push([x, z]); P.push({ x, y, z, s: h / 10, yaw: r() * 6.283 }); };
  for (const [a, n, far] of [[0.25, 4, 6], [0.95, 6, 6], [1.5, 4, 12], [2.05, 6, 6], [2.5, 4, 10], [3.75, 5, 14], [4.1, 4, 6], [4.45, 4, 11], [4.8, 5, 5], [5.4, 5, 7], [5.85, 3, 15]]) { const c = shore(a, 1, far); for (let i = 0, t = 0; i < n && t < 60; t++) { const q = r() * 6.283, d = 1 + Math.sqrt(r()) * (3 + n * 0.75), x = c[0] + Math.cos(q) * d * 1.3, z = c[1] + Math.sin(q) * d; if (dry(x, z) < 2 || taken(x, z) || trees.some(([p, s]) => Math.hypot(p - x, s - z) < 2.4)) continue; set(x, z, 8 + r() * 6); i++; } }
  for (const [x, z, h, y] of [[-40, 40, 8.5], [-41.5, 36, 10], [-80, 20, 9], [-80, 30, 11], [-84, 27, 9], [-18, -38, 8.5], [-50, 13, 9.5], [-79, 4, 10], [-145, 88, 8, 11], [-141.5, 85, 9, 11], [-147, 57, 8.5, 8], [-146, 74, 8, 17.2]]) set(x, z, h, y);
  const plants = (g: THREE.BufferGeometry, m: THREE.Material, M: THREE.Matrix4[], v: number) => { const q = add(new THREE.InstancedMesh(g, m, M.length)), c = new THREE.Color(); M.forEach((o, i) => { q.setMatrixAt(i, o); const k = 1 - v / 2 + r() * v; q.setColorAt(i, c.setRGB(k * (0.95 + r() * 0.25), k, k * 0.9)); }); q.computeBoundingSphere(); };
  const low = leafy(0.02); group.add(...palms(P));
  // reeds at the water, grass and bushes under the palms and on the rock, a few thorns out in the sand
  const T: THREE.Matrix4[] = [], B: THREE.Matrix4[] = [], here = (x: number, z: number, s: number, y = 0) => at(x, y, z, r() * 6.28, 0, 0, s);
  for (let i = 0; i < 165; i++) { const a = r() * 6.283, reed = i < 70, [x, z] = shore(a, 1, reed ? -0.6 + r() * 2.2 : 4 + r() * r() * 22); if (taken(x, z) || (reed && Math.sin(a * 3 + 1) + Math.sin(a * 7) * 0.6 < 0.1)) continue; T.push(here(x, z, reed ? 1.3 + r() * 1.1 : 0.8 + r() * 0.9)); }
  for (let i = 0; i < 80; i++) { const [x, z] = i < 52 ? shore(r() * 6.283, 1, 5 + r() * 16) : trees[Math.floor(r() * (trees.length - 12))].map((v) => v + (r() - 0.5) * 5); if (taken(x, z) || dry(x, z) < 3) continue; B.push(here(x, z, 0.8 + r() * r() * 1.6)); }
  for (const [x, z, y, s] of [[-147, 68, 17.3, 1.4], [-143, 78, 17.2, 1.1], [-139, 64.6, 17.2, 1.2], [-139, 89, 11.4, 1.1], [-147, 84, 11.4, 1.3], [-143, 58, 8.3, 1.2], [-149, 54, 8.3, 1], [-135, 91, 4.4, 1]]) B.push(here(x, z, s, y));
  for (let i = 0; i < 60; i++) { const a = r() * 6.283, d = 110 + r() * 74, x = Math.cos(a) * d, z = Math.sin(a) * d; if (dry(x, z) > 25 && (z < 0 || Math.abs(x) > 14)) (i % 3 ? T : B).push(here(x, z, 0.7 + r() * 0.7)); }
  plants(tuft(), low, T, 0.4); plants(bush(), low, B, 0.4);
  for (let i = 0; i < 18; i++) S.lights.push(FOOT.x - 1 + r() * 2, 0.3 + r() * 1.4, FOOT.z + (r() - 0.5) * 6, 1, 2 + r() * 1.6);
  const lamps = sparks(S.lights, time); lamps.renderOrder = 3; group.add(lamps);
  return { group, update(sec) { tick(sec); dish.rotation.y = sec * 0.45; } };
}
