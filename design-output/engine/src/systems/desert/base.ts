// base.ts — a forward base of an air force that comes from the stars, and the lagoon beside it. Every house has its job:
// a hall one flies through, shelters for the ships on alert, pads, a freighter being unloaded, a rocket over its flame
// trench, missiles, power, water, barracks. All standing things are five meshes (one for each side of the base) made of a
// few shapes: a footprint carried up a profile, a cross-section carried along z, boxes, pipes, loose faces, with a colour
// and four numbers per vertex that tell the shader what it is made of. What lies flat on the sand is one see-through mesh,
// drawn in the order it is built in, so its layers cannot flicker. sim/mission/base.ts has the boxes one can fly into, and
// must fit this. The canyon uses the palms and the two waters as well.
import * as THREE from "three";
import { clamp, lerp, rng, smooth } from "../../core/math.ts";

/** Colour, light it gives off, roughness, metalness, kind (see the shader: 0 plain, 1 concrete, 2 armour in plates, 3 pad (e: half its size, m: its number), 4 glass (e: how many panes are lit), 5 blinking, 6 radar face, 8 rock, 10 earth, 11 slats (e: soot), 12 a number (m)). */
interface Look { c: number[]; e: number; r: number; m: number; k: number }
const look = (hex: number, k = 0, r = 0.85, m = 0, e = 0): Look => { const c = new THREE.Color(hex); return { c: [c.r, c.g, c.b], e, r, m, k }; };
const CONCRETE = look(0xaea390, 1, 0.92), PALE = look(0xc2b8a6, 1, 0.9), SLAB = look(0x968c7c, 1, 0.92), ARMOUR = look(0xa39d92, 2, 0.62, 0.25), SANDY = look(0xb5a78c, 2, 0.7, 0.15), GREY = look(0x7e7b76, 2, 0.58, 0.3), EDGE = look(0xc9c1b2, 0, 0.6, 0.2), WORN = look(0xcbbfa9, 0, 0.9), WHITE = look(0xd8d4ca, 2, 0.5, 0.1), PIPE = look(0xc6bfb1, 0, 0.6, 0.1),
  DARK = look(0x35373a, 0, 0.6, 0.35), STEEL = look(0x65676a, 0, 0.5, 0.5), OCHRE = look(0xb9792f, 0, 0.7), GLASS = look(0x0d161b, 4, 0.12), LIT = look(0x0d161b, 4, 0.12, 0, 0.3), TYRE = look(0x1d1c1b, 0, 0.95), INSIDE = look(0x86888a, 1, 0.8), LAMP = look(0xe6f1ff, 0, 0.6, 0, 2.6), BEACON = look(0xff3a22, 5, 0.6, 0, 4),
  ROCK = look(0xc07a45, 8, 0.95), EARTH = look(0xc08a52, 10, 0.98), SLATS = look(0x5d5f60, 11, 0.6, 0.35), ARRAY = look(0x3b4246, 6, 0.45, 0.2), HULL = look(0x5d6066, 2, 0.5, 0.35);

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
    // its pattern: metres along the level, and up the slope
    const H = Math.hypot(A[0], A[2]), F = Math.hypot(H, A[1]) || 1, flat = H < 0.05 * F, U = flat ? 1 : A[2] / H, V = flat ? 0 : -A[0] / H, W = flat ? 0 : 1 / Math.max(0.2, H / F);
    for (let i = 0; i < k; i++) { const q = p[i]; this.vert(q, (one ? n : n[i]) as P3, uv ? uv[i][0] : q[0] * U + q[2] * V, uv ? uv[i][1] : flat ? q[2] : q[1] * W, l, e ? e[i] : l.e); }
    for (let i = 1; i < k - 1; i++) { this.idx[this.i++] = b; this.idx[this.i++] = b + (f ? i : i + 1); this.idx[this.i++] = b + (f ? i + 1 : i); }
  }
  /** A flat face, seen from the side away from `inside`. */
  face(p: P3[], inside: P3, l: Look) {
    let x = 0, y = 0, z = 0, a = 0, b = 0, c = 0; for (let i = 0; i < p.length; i++) { const s = p[i], t = p[(i + 1) % p.length]; x += (s[1] - t[1]) * (s[2] + t[2]); y += (s[2] - t[2]) * (s[0] + t[0]); z += (s[0] - t[0]) * (s[1] + t[1]); a += s[0]; b += s[1]; c += s[2]; }
    const n = p.length, k = x * (a / n - inside[0]) + y * (b / n - inside[1]) + z * (c / n - inside[2]) < 0 ? -1 : 1, h = Math.hypot(x, y, z); if (h > 1e-5) this.quad(p, [x * k / h, y * k / h, z * k / h], l);
  }
  /** A footprint carried up a profile of [inset, height, look of the stretch that ends here]; closed at the top. */
  loft(s: Shape, prof: [number, number, Look?][], l: Look, o: { smooth?: boolean; cap?: Look | false } = {}) {
    const R = prof.map((q) => s(q[0])), n = R[0].length, S = prof.slice(1).map((q, j) => { const di = q[0] - prof[j][0], dy = q[1] - prof[j][1], h = Math.hypot(di, dy) || 1; return [dy / h, di / h]; });
    const mid = (a: number[], b?: number[]) => (o.smooth && b ? [a[0] + b[0], a[1] + b[1]] : a), len = [0]; for (let i = 0; i < n; i++) { const a = R[0][i], b = R[0][(i + 1) % n]; len.push(len[i] + Math.hypot(a.x - b.x, a.z - b.z)); }
    let v = prof[0][1];
    for (let j = 1; j < prof.length; j++) {
      const lo = mid(S[j - 1], S[j - 2]), hi = mid(S[j - 1], S[j]), y0 = prof[j - 1][1], y1 = prof[j][1], v1 = v + Math.hypot(y1 - y0, prof[j][0] - prof[j - 1][0]), L = prof[j][2] ?? l;
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n, c = R[j][k], d = R[j][i]; let a = R[j - 1][i], b = R[j - 1][k]; if (n < 9 && !o.smooth) { const x = a.nx + b.nx, z = a.nz + b.nz, h = Math.hypot(x, z) || 1; a = { ...a, nx: x / h, nz: z / h }; b = { ...b, nx: x / h, nz: z / h }; } // few sides: flat ones
        if (Math.hypot(a.x - b.x, a.z - b.z) + Math.hypot(c.x - d.x, c.z - d.z) < 0.07) continue;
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
const HALL = { l: 100 }, PADS = [{ x: 75, z: 110 }, { x: 130, z: 110 }, { x: 75, z: 165 }, { x: 130, z: 165 }], TOWER = { x: -62, z: 5 }, SEARCH = { x: -94, z: -104, y: 10.4 }, GUNS = [[-37, 197], [374, 180], [374, -176], [-132, -186]], ROCKET = { x: 290, z: -40 }, TRENCH = { x0: 215, x1: 375, z: -40, w: 28 };
const SHELTERS: [z: number, open: number][] = [[92, 1], [130, 0.6], [168, 0]], FREIGHTER = { x: 150, z: 14 }, CRANE = { x: 70, z: 40 }, SILOS = [[24, -133], [70, -157], [116, -133], [162, -157]], COOLING = [[-55, -150], [-115, -150]], MISSILES = [[212, -150], [238, -176], [262, -150], [288, -176], [312, -150]];
/** The wall around it all, from the gate in the south eastward and back; the lagoon stays outside. */
const WALL: [number, number][] = [[24, 205], [385, 205], [398, 192], [398, -192], [385, -205], [-138, -205], [-150, -193], [-150, 14], [-138, 20], [-84, 20], [-50, 46], [-63.5, 70], [-63.5, 196], [-54, 205], [-24, 205]];
const POND = { x: -102, z: 72 }, CRAG = { x: -142, z: 71 }, FOOT = { x: -127, z: 71 };
const pond = (a: number) => 25 * (1 + 0.17 * Math.sin(2 * a + 0.2) + 0.1 * Math.sin(3 * a + 2.2) + 0.05 * Math.sin(5 * a + 1) + 0.035 * Math.sin(7 * a + 2) + 0.022 * Math.sin(12 * a + 5) + 0.012 * Math.sin(19 * a)), wide = (x: number) => (x > 0 ? 1.1 : 1.25);
/** The lagoon's edge (s = 1) or a line around it, `add` metres further out. */
const shore = (a: number, s = 1, add = 0): [number, number] => { const r = pond(a) * s + add, c = Math.cos(a); return [POND.x + c * r * wide(c), POND.z + Math.sin(a) * r * 0.92]; };
/** Metres from the water's edge, roughly; below 0 in the water. */
const dry = (x: number, z: number) => { const X = (x - POND.x) / wide(x - POND.x), Z = (z - POND.z) / 0.92; return Math.hypot(X, Z) - pond(Math.atan2(Z, X)); };
/** Inside the wall. */
const within = (x: number, z: number) => { let c = false; for (let i = 0, j = WALL.length - 1; i < WALL.length; j = i++) { const [a, b] = WALL[i], [p, q] = WALL[j]; if (b > z !== q > z && x < ((p - a) * (z - b)) / (q - b) + a) c = !c; } return c; };
/** Taken by the rock or the pump house, or by the base. */
const taken = (x: number, z: number) => Math.hypot(x - CRAG.x, z - CRAG.z) < 15.5 || Math.hypot(x + 143, z - 87) < 9 || Math.hypot(x + 146, z - 57) < 9 || Math.hypot(x + 113, z - 40) < 6 || within(x, z) || within(x + 4, z) || within(x, z - 4) || within(x + 3, z - 3);
const mul = (M: THREE.Matrix4, x: number, y: number, z: number, yaw = 0, rx = 0, rz = 0) => M.clone().multiply(at(x, y, z, yaw, rx, rz));

// —— small things ——
/** What stands on a flat roof: coolers, ducts, hatches, a thin mast. */
function clutter(b: Build, M: THREE.Matrix4, w: number, d: number, y: number, r: () => number, n: number) {
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * (w - 4), z = (r() - 0.5) * (d - 3.5), k = r(); b.m = mul(M, x, y, z, r() < 0.5 ? 0 : Math.PI / 2);
    if (k < 0.4) { b.box(0, 0, 0, 2.6, 1.3, 1.7, SLATS, GREY); b.box(0, 1.3, 0, 1.2, 0.25, 1.2, DARK); } else if (k < 0.65) { b.box(0, 0.35, 0, 0.9, 0.7, 4.2, STEEL); b.box(0, 0, 1.6, 0.7, 0.4, 0.5, DARK); b.box(0, 0, -1.6, 0.7, 0.4, 0.5, DARK); } else if (k < 0.85) b.loft(rect(1.9, 1.9, 0.4), [[0, 0], [0, 0.6], [0.25, 0.8]], GREY); else b.pipe([[0, 0, 0], [0, 3 + r() * 2.5, 0]], 0.07, STEEL, 4);
  }
}
/** A plain hard building: a concrete foot, walls of plates that lean in, slits of windows set back into them, worn edges, a rim round the roof. */
function block(b: Build, M: THREE.Matrix4, w: number, d: number, h: number, r: () => number, o: { slits?: number[]; l?: Look; glass?: Look; door?: boolean; n?: number } = {}) {
  const l = o.l ?? ARMOUR, lean = (y: number) => (y - 1.2) * 0.06, p: [number, number, Look?][] = [[-0.5, 0], [-0.5, 0.9, SLAB], [-0.1, 1.2, WORN]]; b.m = M;
  for (const y of o.slits ?? []) p.push([lean(y), y], [lean(y) + 0.55, y + 0.12, EDGE], [lean(y) + 0.5, y + 1.05, o.glass ?? GLASS], [lean(y) - 0.12, y + 1.15, DARK]);
  p.push([lean(h) - 0.1, h - 0.5], [lean(h) + 0.25, h, EDGE], [lean(h) + 0.8, h, SLAB], [lean(h) + 0.8, h - 0.6, SLAB]); b.loft(rect(w, d, 1.3), p, l, { cap: SLAB });
  for (const y of o.slits ?? []) for (let x = -w / 2 + 2.4; x < w / 2 - 1.6; x += 3.6) for (const k of [-1, 1]) b.box(x, y, k * (d / 2 - lean(y) - 0.3), 0.35, 1.1, 0.5, l);
  if (o.door !== false) { b.box(w * 0.18, 0, d / 2 + 0.25, 3.4, 3.4, 1.3, GREY, EDGE); b.box(w * 0.18, 0, d / 2 + 0.92, 2.2, 2.7, 0.12, DARK); b.box(w * 0.18, 3.05, d / 2 + 0.95, 1.6, 0.14, 0.14, LAMP, LAMP, true); }
  for (const k of [-1, 1]) { b.m = mul(M, k * (w / 2 + 0.05), 1.3, d * 0.12 * k); b.box(0, 0, 0, 0.9, Math.min(4, h * 0.5), 2.4, SLATS, EDGE); }
  clutter(b, M, w, d, h - 0.6, r, o.n ?? 5);
}
/** A craft of the fighters' size, nose to local +z, on its three legs. */
function fighter(b: Build, M: THREE.Matrix4, e = 0) {
  const h = { ...HULL, e }, dk = { ...DARK, e }, C: P3 = [0, 0.2, -0.5]; b.m = mul(M, 0, 1.55, 0);
  for (const k of [-1, 1]) {
    const q = (x: number, y: number, z: number): P3 => [x * k, y, z], N = q(0, 0, 5), T = q(0, 0.9, 1.4), B = q(0, 0.95, -3), S = q(1.15, 0.15, 1.6), Sb = q(1.5, 0.25, -3.3), Y = q(0, -0.55, 0.5), Yb = q(0, -0.5, -3.3);
    b.face([N, T, S], C, h); b.face([T, B, Sb, S], C, h); b.face([N, S, Y], C, h); b.face([S, Sb, Yb, Y], C, h); b.face([B, Sb, Yb], C, dk);
    const w = [q(1.1, 0.12, 1.2), q(4.2, -0.2, -2.1), q(4.2, -0.2, -3.5), q(1.4, 0.2, -3.2)]; b.quad(w, [0, 1, 0], h); b.quad(w, [0, -1, 0], h); b.box(k * 4.2, -0.5, -2.8, 0.35, 0.7, 2.4, dk);
    const f = [q(1.35, 0.35, -1.7), q(1.35, 0.35, -3.4), q(2.1, 2.1, -3.9), q(2.1, 2.1, -3)]; b.quad(f, [k, 0.4, 0], h); b.quad(f, [-k, -0.4, 0], h);
    b.pipe([[k * 0.62, 0.15, -2.6], [k * 0.62, 0.15, -3.9]], 0.5, dk, 7); b.pipe([[k * 1.1, -0.2, -2], [k * 1.3, -1.5, -2]], 0.1, STEEL, 4);
  }
  b.pipe([[0, -0.3, 2.4], [0, -1.5, 2.6]], 0.1, STEEL, 4); b.m = mul(M, 0, 2.25, 1.2); b.loft(rect(0.95, 2.5, 0.4), [[0, 0], [0.22, 0.42]], GLASS);
}
/** kind 0: lorry with a box, 1: with a tank, 2: small and open, 3: a flat tractor. Drives toward local +z. */
function car(b: Build, x: number, z: number, yaw: number, kind: number, l = SANDY) {
  const M = at(x, 0.1, z, yaw), small = kind > 1, L = small ? 5 : 9.8, W = small ? 2.5 : 3, r = small ? 0.62 : 0.78; b.m = M; b.box(0, r * 0.9, 0, W * 0.74, 0.55, L, DARK, DARK, true);
  for (const k of [-1, 1]) for (const q of small ? [-0.32, 0.32] : [-0.36, -0.17, 0.34]) { b.m = mul(M, k * (W / 2 - 0.55), r, q * L, 0, 0, -k * Math.PI / 2); b.loft(round(r, 9), [[0, 0], [0, 0.56], [0.26, 0.6]], TYRE, { cap: DARK }); }
  const f = L / 2; b.m = mul(M, 0, 1.05, 0);
  if (kind === 3) { b.loft(rect(W, L, 0.5), [[0, 0], [0, 0.5], [0.2, 0.7, EDGE]], OCHRE, { cap: GREY }); b.box(0, 0.7, -1.2, 1.7, 0.9, 1.6, GREY); return; }
  if (kind === 2) { b.loft(rect(W, L, 0.6), [[0, 0], [0, 0.6], [0.25, 0.85, EDGE]], l); b.m = mul(M, 0, 1.85, -0.3); b.loft(rect(2, 2.4, 0.3), [[0, 0], [0.35, 0.75, GLASS], [0.4, 0.9, EDGE]], l); return; }
  b.m = mul(M, 0, 1.1, f - 1.4); b.loft(rect(W, 2.9, 0.5), [[0.1, 0], [0, 0.3], [0.05, 1.1], [0.45, 2, GLASS], [0.6, 2.2, EDGE]], l); b.m = M; b.box(0, 0.6, f, W * 0.9, 0.5, 0.4, DARK);
  if (kind === 1) { b.m = mul(M, 0, 2.4, -1.5).multiply(LIE).multiply(at(0, -3.1, 0)); b.loft(round(1.35, 10), [[0.6, 0], [0, 0.4], [0, 3, l], [0, 3.2, OCHRE], [0, 5.8, l], [0.6, 6.2]], l, { cap: l }); } else { b.box(0, 1.25, -1.6, W, 2.6, 6.2, l, SLAB); b.box(0, 1.6, -4.75, W * 0.8, 1.9, 0.12, GREY); }
}
const BOXES = [SANDY, ARMOUR, GREY, look(0x74735f, 2, 0.7, 0.2), look(0x8b6a45, 2, 0.75, 0.15)];
/** Containers and crates in rows, some two high. */
function stores(b: Build, x: number, z: number, yaw: number, r: () => number, n: number, row = 3, full = 0.68) {
  for (let i = 0; i < n; i++) { b.m = mul(at(x, 0, z, yaw), ((i % row) - (row - 1) / 2) * 7.2, 0.1, Math.floor(i / row) * 3.4); if (r() < full) { b.box(0, 0, 0, 6.2, 2.6, 2.5, BOXES[Math.floor(r() * 5)], SLAB); if (r() < 0.45) b.box(0.3, 2.62, 0, 6.2, 2.6, 2.5, BOXES[Math.floor(r() * 5)], SLAB); } else if (r() < 0.8) for (let j = 0; j < 3; j++) b.box(-2 + j * 2, 0, (r() - 0.5) * 0.6, 1.5, 1 + r() * 0.7, 1.5, j ? GREY : OCHRE); }
}
/** A lattice from height y0 to y1: four posts, half its width w0 below and w1 above, crossed. */
function truss(b: Build, M: THREE.Matrix4, w0: number, w1: number, y0: number, y1: number, n: number, r: number, l: Look, thin = r * 0.45) {
  b.m = M; const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]], q = (t: number) => lerp(w0, w1, t), Y = (t: number) => lerp(y0, y1, t); for (const [i, k] of c) b.pipe([[i * w0, y0, k * w0], [i * w1, y1, k * w1]], r, l, 4);
  for (let j = 0; j < n; j++) { const s = j / n, e = (j + 1) / n, a = q(s), d = q(e); c.forEach((p, i) => { const o = c[(i + 1) % 4], f = (j + i) % 2, u = f ? p : o, v = f ? o : p; b.pipe([[u[0] * a, Y(s), u[1] * a], [v[0] * d, Y(e), v[1] * d]], thin, l, 3); if (j) b.pipe([[p[0] * a, Y(s), p[1] * a], [o[0] * a, Y(s), o[1] * a]], thin, l, 3); }); }
}
function mast(b: Build, lights: number[], x: number, z: number, h: number, w: number) {
  const M = at(x, 0, z); b.m = M; b.box(0, 0, 0, w + 1.6, 0.7, w + 1.6, SLAB, WORN); truss(b, M, w / 2, 0.35, 0, h, Math.round(h / 4.6), 0.16, STEEL);
  for (let i = 0; i < 3; i++) { b.m = at(x, h * 0.86, z, i * 2.094 + 0.4); b.box(0, 0, 1.1, 0.7, 2.6, 0.25, PALE); } b.m = at(x, h * 0.62, z + 1.1).multiply(LIE); b.loft(round(1.5, 12), [[1.2, -0.5], [0.4, -0.2], [0, 0.35], [0.12, 0.35], [0.6, -0.05], [1.4, -0.3]], PALE); b.m = M; b.box(w * 0.5 + 2.6, 0, 0, 3, 2.4, 4, GREY, SLAB);
  b.box(0, h, 0, 0.6, 0.7, 0.6, BEACON, BEACON); b.pipe([[0, h, 0], [0, h + 4, 0]], 0.07, STEEL, 4); lights.push(x, h + 0.3, z, 0, 0.8);
}
function flood(b: Build, x: number, z: number, yaw: number) {
  b.m = at(x, 0, z, yaw); b.box(0, 0, 0, 1.7, 0.9, 1.7, SLAB, WORN); b.pipe([[0, 0.6, 0], [0, 8, 0]], 0.27, STEEL, 6); b.pipe([[0, 8, 0], [0, 16.6, 0]], 0.19, STEEL, 6); b.box(0, 16, 0, 4.4, 0.25, 1.1, DARK, DARK, true); for (const k of [-1.6, -0.55, 0.55, 1.6]) { b.m = mul(at(x, 16.7, z, yaw), k, 0, 0.3, 0, 0.75); b.box(0, 0, 0, 0.85, 0.75, 0.5, DARK, DARK, true); b.box(0, 0.06, 0.27, 0.72, 0.62, 0.06, LAMP); }
}
/** A post at the wall: a leaning shaft, an armoured cabin with a slit all round. */
function watch(b: Build, lights: number[], x: number, z: number, yaw: number, h = 8.5) {
  b.m = at(x, 0, z, yaw); b.loft(rect(4.4, 4.4, 0.9), [[-0.5, 0], [-0.5, 0.8, SLAB], [0, 1.1, WORN], [0.7, h - 3.4, CONCRETE], [-0.3, h - 2.6, GREY], [-0.3, h - 1.5, ARMOUR], [0.1, h - 1.5], [0.1, h - 0.8, GLASS], [-0.45, h - 0.8, DARK], [-0.45, h - 0.4, ARMOUR], [0.3, h, EDGE]], CONCRETE, { cap: SLAB }); b.box(1.2, h, 0.6, 0.7, 0.6, 0.9, DARK); b.pipe([[-1.2, h, -1], [-1.2, h + 3, -1]], 0.07, STEEL, 4); b.box(0, 0, 2.5, 1.4, 2.4, 0.3, DARK); lights.push(x, h + 0.9, z, 2, 0.6);
}
/** Pipes side by side on posts. */
function rack(b: Build, x0: number, z0: number, x1: number, z1: number, y: number, n: number) {
  b.m = new THREE.Matrix4(); const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, w = n * 0.9 + 0.6;
  for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.95, r = [0.34, 0.24, 0.42][i % 3]; b.pipe([[x0 - dz * o, y + r, z0 + dx * o], [x1 - dz * o, y + r, z1 + dx * o]], r, [PIPE, STEEL, PIPE, OCHRE][i % 4], 7); }
  for (let s = 2; s < L; s += 9) { b.m = at(x0 + dx * s, 0, z0 + dz * s, Math.atan2(dx, dz)); b.box(0, y - 0.35, 0, w, 0.35, 0.4, STEEL, STEEL, true); if (y > 2) for (const k of [-1, 1]) b.box(k * (w / 2 - 0.2), 0, 0, 0.35, y - 0.35, 0.35, STEEL); else b.box(0, 0, 0, w * 0.7, y - 0.35, 0.8, SLAB); }
}
/** Flat skins between cross-sections (each: z, then points from the lower left over the top to the lower right). */
function skin(b: Build, s: [number, number[][]][], looks: (i: number, j: number) => Look, ends?: Look) {
  const mid = (q: [number, number[][]]): P3 => [0, q[1].reduce((a, p) => a + p[1], 0) / q[1].length, q[0]], P = (q: [number, number[][]], j: number): P3 => { const p = q[1][j % q[1].length]; return [p[0], p[1], q[0]]; };
  for (let i = 1; i < s.length; i++) { const c = mid(s[i - 1]), d = mid(s[i]), C: P3 = [0, (c[1] + d[1]) / 2, (c[2] + d[2]) / 2]; for (let j = 0; j < s[0][1].length; j++) b.face([P(s[i - 1], j), P(s[i - 1], j + 1), P(s[i], j + 1), P(s[i], j)], C, looks(i, j)); }
  if (ends) for (const q of [s[0], s[s.length - 1]]) b.face(q[1].map((_, j) => P(q, j)), mid(q === s[0] ? s[1] : s[s.length - 2]), ends);
}
/** A flat band between two open outlines with as many points, facing along z. */
function band(b: Build, p: number[][], q: number[][], z: number, k: number, l: Look) { for (let i = 1; i < p.length; i++) b.quad([[p[i - 1][0], p[i - 1][1], z], [p[i][0], p[i][1], z], [q[i][0], q[i][1], z], [q[i - 1][0], q[i - 1][1], z]], [0, 0, k], l); }

// —— the houses ——
/** The hall: portal frames, a skin of plates over them, open at both ends (36 × 18 free); bays with craft along its inner sides. */
function hall(b: Build, r: () => number) {
  const f = HALL.l / 2, S = [[-29, 0], [-28.2, 15], [-19.6, 23.7], [-7, 24.6], [7, 24.6], [19.6, 23.7], [28.2, 15], [29, 0]], I = [[-27.5, 0], [-26.8, 14.4], [-18.8, 21.6], [-6.6, 22.4], [6.6, 22.4], [18.8, 21.6], [26.8, 14.4], [27.5, 0]], M = new THREE.Matrix4(), off = (s: number[][], t: number) => s.map(([x, y]) => [x + Math.sign(x) * t * (y ? 0.8 : 1), y ? y + (y > 20 ? t * 0.9 : t * 0.35) : 0]), on = (l: Look, e: number) => ({ ...l, e });
  b.m = M;
  // the skin in five lengths, and the frames, that stand out both ways
  for (let i = 0; i < 5; i++) { const z = -f + 2 + i * 19.2; b.sweep(S, z, z + 19.2, i % 2 ? ARMOUR : SANDY); b.sweep(I, z, z + 19.2, on(INSIDE, 0.26), { inside: true }); }
  for (let i = 0; i < 11; i++) { const end = i % 10 === 0, w = end ? 1.4 : 0.5, O = off(S, end ? 0.9 : i % 2 ? 0.4 : 0.65), N = off(I, end ? -0.7 : -0.6), z = clamp(-f + i * 10, -f + 1.4, f - 1.4); b.sweep(O, z - w, z + w, end ? CONCRETE : GREY); b.sweep(N, z - w, z + w, end ? CONCRETE : on(STEEL, 0.12), { inside: true }); for (const k of [-1, 1]) { band(b, S, O, z + k * w, k, end ? CONCRETE : DARK); band(b, I, N, z + k * w, k, end ? CONCRETE : on(DARK, 0.1)); if (end) band(b, I, S, z + k * w, k, CONCRETE); } if (end) band(b, off(I, 0.45), off(I, 0.8), z + (i ? 1.46 : -1.46), i ? 1 : -1, OCHRE); }
  for (let i = 0; i < 4; i++) { const z = -33 + i * 22; b.box(0, 24.5, z, 6, 1, 14, SLATS, GREY); for (const k of [-1, 1]) { b.box(k * 17, 23.6, z, 3, 1.5, 4.5, SLATS, GREY); b.box(k * 17, 25.1, z, 1.6, 0.3, 1.6, DARK); } } for (const k of [-1, 1]) b.pipe([[k * 11, 24.8, -f + 4], [k * 11, 24.8, f - 4]], 0.35, STEEL, 6);
  // doors: three leaves, one behind the other, run out to both sides on a rail
  for (const e of [-1, 1]) for (const k of [-1, 1]) {
    for (let i = 0; i < 3; i++) { b.box(k * (34 + i * 1.6), 0.2, e * (f - 1.2 - i * 1.1), 12, 21 - i * 0.6, 0.8, i % 2 ? ARMOUR : GREY, EDGE); if (!i) for (const y of [4.5, 8.5, 17.5]) b.box(k * 34, y, e * (f - 0.65), 11.6, 0.6, 0.3, SLAB); }
    b.box(k * 37, 21.2, e * (f - 2.2), 19, 1.2, 4.2, GREY, EDGE, true); b.pipe([[k * 45.6, 21.2, e * (f - 2.2)], [k * 45.6, 0, e * (f - 2.2)]], 0.45, STEEL, 6); b.pipe([[k * 45.6, 21, e * (f - 2.2)], [k * 45.6, 0, e * (f - 9)]], 0.3, STEEL, 6); b.box(k * 37, 0, e * (f - 2.2), 19, 0.2, 4, SLAB);
    b.quad([[k * 34 - 3, 11, e * (f - 0.72)], [k * 34 + 3, 11, e * (f - 0.72)], [k * 34 + 3, 14.6, e * (f - 0.72)], [k * 34 - 3, 14.6, e * (f - 0.72)]], [0, 0, e], { ...PALE, k: 12, m: k * e > 0 ? 1 : 2 }, [[-1.15 * e, -0.68], [1.15 * e, -0.68], [1.15 * e, 0.68], [-1.15 * e, 0.68]]);
  }
  // workshops against both sides
  for (const k of [-1, 1]) { const N = at(k * 33.4, 0, 0, k * Math.PI / 2); block(b, N, 72, 10, 8.4, r, { slits: [4.6], glass: LIT, n: 12, door: false }); b.m = N; for (let i = 0; i < 5; i++) b.box(-30 + i * 15, 0, 5.1, 5, 4.2, 0.6, SLATS, EDGE); }
  for (const k of [-1, 1]) {
    b.m = M; // lamps along the knees and over the bays; a gallery behind them
    for (let i = 0; i < 10; i++) { const z = -f + 5 + i * 10; b.box(k * 14.5, 21.2, z, 0.6, 0.25, 7, LAMP, LAMP, true); b.box(k * 25, 12.4, z, 0.4, 0.3, 6.5, LAMP, LAMP, true); }
    b.box(k * 25.6, 9.3, 0, 2.6, 0.35, f * 2 - 8, on(STEEL, 0.12), on(SLAB, 0.2), true); b.pipe([[k * 24.4, 10.5, -f + 5], [k * 24.4, 10.5, f - 5]], 0.06, OCHRE, 4);
    for (let i = 0; i < 6; i++) {
      const z = -40 + i * 16; b.m = M; if ((i + (k > 0 ? 1 : 0)) % 3 !== 2) { fighter(b, at(k * 22.9, 0.1, z, -k * Math.PI / 2 + (r() - 0.5) * 0.1), 0.18); b.m = M; b.box(k * 20.6, 0.1, z + 6, 2.2, 1.1, 1.4, on(OCHRE, 0.2)); b.box(k * 25.6, 0.1, z - 5.8, 1.4, 2.2, 2.4, on(GREY, 0.2)); continue; }
      b.box(k * 23, 0.1, z, 6, 0.9, 9, on(GREY, 0.2)); for (const q of [-4, 4]) b.pipe([[k * 19.6, 0, z + q], [k * 19.6, 6.4, z + q], [k * 26, 6.4, z + q]], 0.22, on(OCHRE, 0.2), 4); b.m = at(k * 23, 2.4, z).multiply(LIE); const H = on(HULL, 0.2), prof: [number, number, Look?][] = [[0.4, -3.4], [0, -2.6], [0, 1.6, H], [0.3, 2.4, on(DARK, 0.2)], [0.1, 3.6, on(STEEL, 0.2)]]; b.loft(round(1.1, 12), prof, H);
    }
  }
  b.m = M; // two cranes under the roof, above where one flies
  for (const z of [-22, 24]) { for (const q of [-1, 1]) b.box(0, 19.2, z + q * 1.3, 40, 1.4, 0.7, on(OCHRE, 0.2), on(OCHRE, 0.1), true); b.box(9 * Math.sign(z), 18.8, z, 3, 2.2, 3.6, on(DARK, 0.1), DARK, true); } for (const k of [-1, 1]) b.box(k * 20.2, 19.2, 0, 0.7, 0.9, f * 2 - 6, on(STEEL, 0.12), STEEL, true);
}

/** Hardened shelter, its door to local +z: three thick shells, each a little lower than the one before it, earth against its sides, two heavy leaves on a rail. */
function shelter(b: Build, M: THREE.Matrix4, no: number, open: number) {
  const S = [[-14, 0], [-12.6, 5.2], [-8.2, 9.3], [8.2, 9.3], [12.6, 5.2], [14, 0]], of = (k: number, t = 0) => S.map(([x, y]) => [x * k + Math.sign(x) * (y > 0 ? t : 0), y ? y * k + t * 0.8 : 0]), D = 16; b.m = M;
  [[D, 5, 1], [5, -5.5, 0.94], [-5.5, -D, 0.87]].forEach(([z1, z0, k], i) => { const n = of(k * 0.988, -0.06); b.sweep(of(k), z0 + 0.35, z1 - 0.35, i ? ARMOUR : SANDY); b.sweep(n, z0, z0 + 0.35, EDGE); b.sweep(n, z1 - 0.35, z1, EDGE); band(b, of(k * 0.8), n, z0, -1, CONCRETE); if (i) band(b, of(k * 0.9), n, z1, 1, SLAB); });
  b.quad(of(0.87).map(([x, y]) => [x, y, -D] as P3), [0, 0, -1], CONCRETE); b.box(0, 0, -D - 0.6, 5, 4.6, 2.4, CONCRETE, EDGE); b.box(0, 0.6, -D - 1.85, 3.6, 3.2, 0.2, SLATS);
  for (const z of [10.5, -0.5, -11]) { const k = z > 5 ? 1 : z > -5.5 ? 0.94 : 0.87; b.sweep(of(k, 0.35), z - 0.45, z + 0.45, GREY); band(b, of(k), of(k, 0.35), z + 0.45, 1, DARK); band(b, of(k), of(k, 0.35), z - 0.45, -1, DARK); }
  for (const [x, z, y] of [[-3.8, 7.6, 9.3], [3.8, 7.6, 9.3], [0, -3.2, 8.74]]) b.box(x, y - 0.1, z, 2.6, 0.9, 2.2, SLATS, GREY); b.box(5.4, 8.6, -5, 0.6, 0.55, 20, STEEL); b.pipe([[-5, 8, -13], [-5, 12.5, -13]], 0.08, STEEL, 4);
  // the front, set back under the shell; the door's frame and rail
  const F = D - 1.4, top = (x: number) => { const a = Math.abs(x); return a < 8.2 ? 9.1 : a < 12.6 ? lerp(9.1, 5, (a - 8.2) / 4.4) : lerp(5, 0, (a - 12.6) / 1.4); }, xs = [-13.9, -12.6, -8.2, -7.2, 7.2, 8.2, 12.6, 13.9];
  for (let i = 1; i < xs.length; i++) { const p = xs[i - 1], q = xs[i], y = i === 4 ? 7.3 : 0; b.quad([[p, y, F], [q, y, F], [q, top(q), F], [p, top(p), F]], [0, 0, 1], CONCRETE); }
  b.sweep(of(0.985), F, D, SLAB, { inside: true }); for (const k of [-1, 1]) { b.box(k * 7.5, 0, F + 0.35, 0.9, 7.6, 1, GREY, EDGE); b.quad([[k * 7.05, 0, F - 2], [k * 7.05, 7.3, F - 2], [k * 7.05, 7.3, F], [k * 7.05, 0, F]], [-k, 0, 0], SLAB); }
  b.box(0, 7.3, F + 0.75, 29, 0.9, 1.7, GREY, EDGE, true); b.box(0, 7.55, F + 1.62, 28.6, 0.16, 0.06, OCHRE); b.box(0, 0.02, F + 0.9, 29, 0.14, 1.1, STEEL);
  for (const k of [-1, 1]) { // a leaf: a slab with beams across it
    b.m = mul(M, k * lerp(3.62, 10.9, open), 0.16, F + 1); b.box(0, 0, 0, 7.2, 7.1, 0.8, GREY, EDGE); for (const y of [0.5, 2.5, 4.5, 6.3]) b.box(0, y, 0.55, 7, 0.5, 0.4, ARMOUR, EDGE); for (const q of [-3.3, 0, 3.3]) b.box(q, 0.2, 0.5, 0.4, 6.7, 0.3, ARMOUR);
    if (k < 0) b.quad([[-2.9, 3.05, 0.86], [-0.6, 3.05, 0.86], [-0.6, 4.4, 0.86], [-2.9, 4.4, 0.86]], [0, 0, 1], { ...PALE, k: 12, m: no }, [[-1.15, -0.68], [1.15, -0.68], [1.15, 0.68], [-1.15, 0.68]]);
  }
  b.m = M;
  if (open > 0) { // inside: concrete, cool lamps, benches along the walls
    const n = of(0.85, -0.3); for (let i = 0; i < 2; i++) b.sweep(n, i ? -D + 1.5 : 0, i ? 0 : F - 0.05, INSIDE, { inside: true, e: i ? [0.62, 0.42] : [0.42, 0.14] }); b.quad(n.map(([x, y]) => [x, y, -D + 1.5] as P3), [0, 0, 1], INSIDE, undefined, n.map(() => 0.5)); b.quad([[-12, 0.14, -D + 1.5], [12, 0.14, -D + 1.5], [12, 0.14, D + 1], [-12, 0.14, D + 1]], [0, 1, 0], look(0x6f6d68, 1, 0.6), undefined, [0.4, 0.4, 0, 0]);
    for (const x of [-4.5, 4.5]) for (const z of [-11, -4, 3]) b.box(x, 6.9, z, 0.45, 0.2, 4.6, LAMP, LAMP, true); for (const [x, z, w, h, d] of [[-9.6, -8, 1.6, 2.4, 6], [-9.8, 0, 1.4, 1.2, 4], [9.6, -9, 1.8, 3, 4], [9.8, -2, 1.4, 1.6, 3]]) b.box(x, 0.14, z, w, h, d, { ...GREY, e: 0.12 }); fighter(b, mul(M, 0, 0.14, open > 0.9 ? 3 : -1), 0.1);
  }
  b.m = M; for (const k of [-1, 1]) { const g = (z: number, t: number): P3[] => [[k * (18.4 - t), 0, z], [k * (14.6 - t * 0.3), 3.2 - t * 0.9, z], [k * 11.6, 4 - t, z]], a = [g(D - 2.5, 1.6), g(D - 7, 0.2), g(-2, 0), g(-D + 3, 0.4), g(-D - 2, 2.6)], c: P3 = [0, -30, 0]; for (let i = 1; i < 5; i++) for (let j = 0; j < 2; j++) b.face([a[i - 1][j], a[i][j], a[i][j + 1], a[i - 1][j + 1]], c, EARTH); b.face(a[0], [k * 13, 0, -20], EARTH); }
}
/** A bunker under earth, its door to local +z. */
function bunker(b: Build, M: THREE.Matrix4, w: number, d: number, h: number, r: () => number) {
  b.m = M; const f = d / 2; b.loft(rect(w + 7, d + 4, 5, 3), [[-1.6, 0], [0.6, h * 0.3], [2.6, h * 0.72], [4.6, h * 0.95], [6.2, h]], EARTH, { smooth: true });
  b.box(0, 0, f + 0.8, w * 0.72, h + 0.5, 3.4, CONCRETE, WORN); for (const k of [-1, 1]) { const q: P3[] = [[k * w * 0.36, h + 0.3, f + 2.4], [k * (w * 0.36 + 4.6), 0.9, f + 3.2]]; b.face([[k * w * 0.36, 0, f + 2.4], q[0], q[1], [k * (w * 0.36 + 4.6), 0, f + 3.2]], [0, 0, 0], CONCRETE); b.face([q[0], q[1], [k * (w * 0.36 + 4.6), 0.9, f + 2.4], [k * w * 0.36, h + 0.3, f + 1.6]], [0, -9, f], WORN); }
  b.box(0, 0, f + 2.55, 5.2, 3.9, 0.5, GREY, EDGE); b.box(0, 0.2, f + 2.85, 0.3, 3.4, 0.2, DARK); b.box(0, 4.05, f + 2.7, 5.2, 0.14, 0.3, OCHRE); b.box(0, 4.5, f + 2.75, 1.4, 0.2, 0.4, LAMP, LAMP, true);
  for (let i = 0; i < 3; i++) { b.m = mul(M, (r() - 0.5) * w * 0.5, h - 0.3, -f * 0.7 + i * f * 0.55); b.loft(round(0.55, 8), [[0, 0], [0, 1.2], [-0.35, 1.2, DARK], [-0.35, 1.5, STEEL], [0.3, 1.9, STEEL]], STEEL); }
}
/** A wall that throws the jets' blast upward: slats that lean back, props behind them, blackened. Faces local +z. */
function deflector(b: Build, M: THREE.Matrix4, w: number) {
  const n = Math.round(w / 3.7), H = 4.2; b.m = M; b.box(0, 0, -1.2, w + 1, 0.4, 6.4, SLAB, CONCRETE);
  for (let i = 0; i < n; i++) { const a = -w / 2 + i * w / n + 0.1, c = a + w / n - 0.2, q: P3[] = [[a, 0.4, 1.6], [c, 0.4, 1.6], [c, H * 0.62, -0.7], [a, H * 0.62, -0.7]], p: P3[] = [q[3], q[2], [c, H, -1.1], [a, H, -1.1]], S = { ...SLATS, e: 0.85 }; b.quad(q, [0, 0.7, 0.7], S, [[a, 0], [c, 0], [c, 3], [a, 3]]); b.quad(p, [0, 0.25, 1], S, [[a, 3], [c, 3], [c, 4.7], [a, 4.7]]); b.quad([[a, H, -1.1], [c, H, -1.1], [c, H, -1.5], [a, H, -1.5]], [0, 1, 0], EDGE); b.quad([[a, 0.4, 1.1], [c, 0.4, 1.1], [c, H, -1.5], [a, H, -1.5]], [0, -0.3, -1], DARK); }
  for (let i = 0; i <= n; i++) { const x = -w / 2 + i * w / n, c: P3[] = [[x, 0.4, 1.6], [x, H * 0.62, -0.7], [x, H, -1.1], [x, H, -1.5], [x, 0.4, -3.8]]; for (const k of [-1, 1]) b.quad(c.map((p) => [p[0] + k * 0.12, p[1], p[2]] as P3), [k, 0, 0], STEEL); b.quad([[x - 0.12, H, -1.5], [x + 0.12, H, -1.5], [x + 0.12, 0.4, -3.8], [x - 0.12, 0.4, -3.8]], [0, 0.5, -1], STEEL); }
}
/** The control tower: a leaning shaft, a cab of eight sides whose glass leans out, a heavy roof 44 m up. */
function tower(b: Build) {
  const M = at(TOWER.x, 0, TOWER.z), X = (y: number) => 2.7 * Math.pow(clamp((y - 1) / 32), 0.8), T = 11; b.m = M;
  b.loft(rect(13, 13, 3), [[-1.4, 0], [-1.4, 1.4, SLAB], [-0.8, 1.9, WORN], [X(5) - 0.7, 5, CONCRETE], [X(5), 5.6, EDGE], ...[10, 15, 20, 25, 32.4].map((y) => [X(y), y] as [number, number]), [1.4, 35, CONCRETE], [0.6, 35.8, CONCRETE]], CONCRETE, { cap: false });
  for (let i = 0; i < 4; i++) { b.m = mul(M, 0, 0, 0, i * Math.PI / 2); const z = (y: number) => 6.5 - X(y) + 0.1; b.quad([[-0.8, 6, z(6)], [0.8, 6, z(6)], [0.8, 32, z(32)], [-0.8, 32, z(32)]], [0, 0.1, 1], DARK); for (const k of [-1, 1]) { b.quad([[k * 0.9, 5.8, z(6) - 0.1], [k * 0.9, 5.8, z(6) + 0.7], [k * 0.9, 32.2, z(32) + 0.7], [k * 0.9, 32.2, z(32) - 0.1]], [-k, 0, 0], GREY); b.quad([[k * 0.9, 5.8, z(6) + 0.7], [k * 1.6, 5.8, z(6)], [k * 1.6, 32.2, z(32)], [k * 0.9, 32.2, z(32) + 0.7]], [k * 0.6, 0.1, 1], ARMOUR); } for (let y = 9; y < 32; y += 3.6) b.box(0, y, z(y) + 0.1, 1.7, 0.4, 0.5, i === 0 ? LIT : STEEL); }
  b.m = mul(M, 0, T, 0); b.loft(rect(15, 15, 4.4), [[2.6, 24], [0.3, 25.2, GREY], [0, 25.6, EDGE], [0, 26.6, ARMOUR], [0.2, 26.6], [0.2, 27.6, STEEL], [0.32, 27.6], [0.32, 26.7, STEEL], [1.9, 26.7, SLAB], [1.9, 27.6, ARMOUR], [0.95, 31, LIT], [0.5, 31.2, DARK], [0.1, 31.4, EDGE], [0.1, 32.2, ARMOUR], [0.7, 32.8, EDGE], [3, 32.9, SLAB]], ARMOUR, { cap: SLAB });
  for (const s of rect(15, 15, 4.4)(0)) { const f = (i: number, y: number): P3 => [s.x - (s.x / 7.5) * i, y, s.z - (s.z / 7.5) * i]; b.pipe([f(1.9, 27.5), f(0.9, 31.2)], 0.18, ARMOUR, 4); } for (let i = 0; i < 4; i++) { b.m = mul(M, 0, T, 0, i * Math.PI / 2); for (const x of [-1.2, 1.2]) b.pipe([[x * 0.92, 27.5, 5.62], [x, 31.2, 6.6]], 0.1, ARMOUR, 4); }
  b.m = mul(M, 0, T, 0); b.loft(rect(6, 6, 1.6), [[0, 32.7], [0.3, 34.2], [0.7, 34.6, EDGE]], GREY, { cap: SLAB }); b.pipe([[0, 34.4, 0], [0, 41, 0]], 0.15, STEEL, 6); b.box(0, 41, 0, 0.5, 0.6, 0.5, BEACON, BEACON); b.box(0, 37, 0, 2.8, 0.14, 0.14, STEEL); b.box(0, 38.8, 0, 0.14, 0.14, 2.2, STEEL); for (const [x, z, h] of [[4.4, 2, 4.6], [-4, -3.6, 3.6], [3.4, -4.4, 3]]) b.pipe([[x, 32.7, z], [x, 32.7 + h, z]], 0.07, STEEL, 4); b.m = mul(M, -4, T + 32.9, 3.4); b.loft(round(1.2, 12), [[0.3, 0], [0, 0.6], [0.1, 1.2], [0.5, 1.8], [1, 2]], PALE, { smooth: true });
}
/** A radar that looks without turning: a leaning block with a face on each side. */
function array(b: Build, M: THREE.Matrix4) {
  b.m = M; b.loft(rect(23, 23, 3), [[-1.4, 0], [-1.4, 1.6, SLAB], [-0.9, 2, WORN], [0.6, 6.2, CONCRETE], [0.9, 6.2, EDGE], [4.7, 17.2, ARMOUR], [5.2, 17.7, EDGE], [6, 17.7, SLAB], [6, 17.1, SLAB]], ARMOUR, { cap: SLAB });
  for (let i = 0; i < 4; i++) { const N = mul(M, 0, 0, 0, i * Math.PI / 2); b.m = mul(N, 0, 11.6, 8.8, 0, -0.333).multiply(LIE); b.loft(rect(9.4, 9.4, 2.9), [[-0.5, -0.6], [-0.5, 0.3, GREY], [-0.1, 0.55, EDGE], [0.25, 0.55, DARK], [0.25, 0.35, DARK]], GREY, { cap: ARRAY }); b.m = N; b.box(-7, 1.6, 11.3, 2.4, 3, 0.9, SLATS, EDGE); if (i !== 1) b.box(6.5, 0, 12, 2.2, 3, 0.9, DARK); }
  b.m = mul(M, 0, 17, 0); b.box(-2, 0, 1, 3, 1.5, 4, SLATS, GREY); b.box(2.6, 0, -1.5, 2, 1, 2, GREY); b.pipe([[3, 0, 3], [3, 7, 3]], 0.1, STEEL, 4);
}
/** The gantry crane over the container yard, 36 clear between its legs, 20 under its beam; and the yard. */
function crane(b: Build, r: () => number) {
  const M = at(CRANE.x, 0, CRANE.z); b.m = M;
  for (const k of [-1, 1]) { b.box(k * 19.4, 0, 0, 1.4, 0.25, 70, STEEL); b.box(k * 19.4, 0.25, 0, 2.2, 1.5, 17, GREY, EDGE, true); for (const q of [-1, 1]) { b.pipe([[k * 19.4, 1.6, q * 7.4], [k * 19.4, 20.4, q * 4]], 0.95, OCHRE, 4); b.box(k * 19.4, 0.25, q * 7, 1.2, 1, 2.2, DARK); } b.pipe([[k * 19.4, 11, 5.6], [k * 19.4, 11, -5.6]], 0.45, OCHRE, 4); b.box(k * 19.4, 20, 0, 2.4, 1.6, 10, OCHRE, EDGE, true); }
  for (const q of [-1, 1]) { b.box(2, 20.4, q * 3.2, 54, 2.6, 1.3, OCHRE, EDGE, true); b.box(2, 21.4, q * 3.88, 53.4, 0.18, 0.06, DARK); } b.box(27, 20.8, 0, 1.4, 1.8, 5.4, OCHRE, EDGE, true); b.box(-22.6, 20.8, 0, 1.4, 1.8, 5.4, OCHRE, EDGE, true); b.pipe([[19.4, 23, 0], [6, 29, 0], [-19.4, 23, 0]], 0.25, STEEL, 4); b.pipe([[6, 23, 0], [6, 29, 0]], 0.3, STEEL, 4);
  b.box(23.4, 22.6, 0, 5, 2.2, 5, ARMOUR, EDGE, true); b.box(23.4, 17.9, 3.2, 2.4, 2.5, 2.4, LIT, GREY, true);
  for (const [z, n, row] of [[-33, 9, 3], [-20, 6, 3], [22, 9, 3]]) stores(b, CRANE.x, CRANE.z + z, 0, r, n, row, 0.85);
}
/** The freighter on its legs, nose to the south, 110 long; under it 36 wide and 17.5 high. */
function freighter(b: Build, r: () => number) {
  const X = FREIGHTER.x, Z = FREIGHTER.z, M = at(X, 0, Z), W = look(0xb9bab6, 2, 0.5, 0.2), G = look(0x8b8e90, 2, 0.5, 0.3), win = { ...LIT, e: 0.22 }; b.m = M;
  // along it: z, half its width, then the heights of belly, chine, shoulder and back
  const H = [[-55, 15, 22, 25, 33, 37], [-53, 17, 20.5, 24, 34, 38], [-30, 21, 18.4, 22.6, 34, 39], [-29, 20, 18.6, 22.6, 33.4, 38.2], [14, 20, 18.6, 22.6, 33, 37.4], [15, 21, 18.4, 22.6, 33.4, 38], [30, 19.4, 18.8, 23, 31.8, 36], [46, 13, 21.4, 24.6, 29, 32], [54, 8, 23.6, 25.2, 27.8, 29.6], [58, 4.6, 24.8, 25.7, 27, 27.8]];
  const cut = (z: number, i = 0): [number, number[][]] => { let k = 1; while (k < H.length - 1 && H[k][0] < z) k++; const p = H[k - 1], q = H[k], t = (z - p[0]) / (q[0] - p[0]), [w0, y0, y1, y2, y3] = [1, 2, 3, 4, 5].map((n) => lerp(p[n], q[n], t)), w = w0 - i, m = (y1 + y2) / 2, h = Math.min(1.1, (y2 - y1) * 0.36), l = [[w * 0.72, y0 + i], [w, y1], [w, m - h], [w - h / 2, m - h / 2], [w - h / 2, m + h / 2], [w, m + h], [w, y2], [w * 0.62, y3 - i]]; return [z, [...l.map(([x, y]) => [-x, y]), ...l.reverse()]]; };
  const S: [number, number[][]][] = [], dark = new Set<number>(); for (const z of [-55, -53, -45, -30, -29, 14, 15, 22, 30, 38, 46, 54, 58]) { if (z === -45 || z === 22 || z === 30 || z === 38 || z === 46) { S.push(cut(z - 0.5)); for (const [o, n] of [[-0.3, 0.55], [0.3, 0.55], [0.5, 0]]) { dark.add(S.length); S.push(cut(z + o, n)); } } else S.push(cut(z)); }
  skin(b, S, (i, j) => { const J = j > 7 ? 14 - j : j; return dark.has(i) ? DARK : j === 15 ? GREY : J === 3 ? (S[i][0] > 15 && S[i][0] < 47 ? win : DARK) : J === 2 || J === 4 ? DARK : J === 0 ? G : J < 7 && (i % 3 === 1) ? G : W; }, G);
  // its belly: two long hatches with lamps, pipes between them
  for (const z of [-14, 6]) { b.box(0, 17.8, z, 15, 1, 17, GREY, GREY, true); for (const k of [-1, 1]) { b.box(k * 3.7, 17.66, z, 6.8, 0.3, 15.6, SLATS, SLATS, true); b.box(k * 7.7, 17.75, z, 0.4, 0.5, 17, OCHRE, OCHRE, true); b.box(k * 9.4, 18.1, z, 0.5, 0.3, 5, LAMP, LAMP, true); } } for (const k of [-1, 1]) b.pipe([[k * 11, 18.2, -30], [k * 11, 18.2, 24]], 0.32, STEEL, 6);
  // holds along both sides, a spine on top, the bridge, engines
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -23.5 + i * 10.6; b.box(k * 20.4, 23.4, z, 2.2, 9, 9, i % 2 ? GREY : G, EDGE, true); if (i === 0) b.quad([[k * 21.8, 25.4, z - 1.9], [k * 21.8, 25.4, z + 1.9], [k * 21.8, 27.8, z + 1.9], [k * 21.8, 27.8, z - 1.9]], [k, 0, 0], { ...PALE, k: 12, m: 7 }, [[1.1 * k, -0.7], [-1.1 * k, -0.7], [-1.1 * k, 0.7], [1.1 * k, 0.7]]); if (!(k < 0 && i === 1)) b.box(k * 21.55, 24.4, z, 0.3, 7, 6.6, SLATS, EDGE, true); }
  for (let i = 0; i < 5; i++) { b.box(0, 37, -24 + i * 9.4, 9, 2.6, 7, i % 2 ? SLATS : GREY, EDGE); b.box(9.5, 36.6, -24 + i * 9.4, 3, 1.4, 3, GREY); } b.pipe([[-7, 38.4, -30], [-7, 38.4, 16]], 0.4, STEEL, 6);
  b.m = mul(M, 0, 37, -40); b.loft(rect(20, 16, 3), [[0, 0], [0.8, 4.6], [1.4, 5, EDGE], [3.2, 5.2, SLAB], [3.6, 6.4], [4.2, 7.8, LIT], [3.8, 8, DARK], [3.8, 9], [4.6, 9.4, EDGE]], ARMOUR, { cap: SLAB }); b.pipe([[-3, 9, -2], [-3, 15, -2]], 0.14, STEEL, 4); b.pipe([[3.4, 9, 0], [3.4, 12.5, 0]], 0.1, STEEL, 4); b.box(0, 9.2, -3, 3, 1.6, 2, GREY);
  b.m = M; b.m = mul(M, 0, 30.2, 46.5, 0, 0.27); b.loft(rect(11, 5, 1.6), [[-0.4, 0], [0, 0.7, G], [0.9, 2.1, LIT], [0.7, 2.3, DARK], [0.9, 2.8, W]], W); b.m = M; for (const k of [-1, 1]) b.quad([[k * 21.75, 31.9, -28], [k * 21.75, 31.9, 12.8], [k * 21.75, 32.3, 12.8], [k * 21.75, 32.3, -28]], [k, 0, 0], OCHRE);
  for (const [x, y, R] of [[-9.4, 29, 4.2], [0, 29.6, 5], [9.4, 29, 4.2]]) { b.m = mul(M, x, y, -54.5).multiply(LIE).multiply(at(0, 0, 0, 0, Math.PI)); b.loft(round(R, 20), [[0.8, -1], [0.2, 1.4, GREY], [0, 3.4, STEEL], [0.35, 5.6, DARK], [0.9, 5.6, DARK], [1.6, 1, DARK]], STEEL, { cap: DARK }); }
  // legs: three on each side, with a brace and a wide foot
  b.m = M; for (const z of [-40, 4, 36]) for (const k of [-1, 1]) { const x = z > 30 ? 16 : z < 0 ? 17 : 18.6, F = z > 30 ? 19.6 : 21; b.box(k * x, z < 0 ? 19.6 : 18.6, z, 4.6, 6, 7, GREY, EDGE, true); b.pipe([[k * x, 20, z], [k * F, 9, z]], 1.25, ARMOUR, 8); b.pipe([[k * (x + (F - x) * 0.9), 10, z], [k * F, 1, z]], 0.8, STEEL, 8); b.pipe([[k * x, 19.6, z + 6], [k * (F - 0.3), 8, z + 0.4]], 0.4, STEEL, 6); b.m = mul(M, k * (F + 0.6), 0, z); b.loft(rect(5.4, 7.4, 1.5), [[0, 0], [0, 0.7], [1.2, 1.4, EDGE]], GREY); b.m = M; }
  // the ramp down to the west
  const z = -12.9, q = (x: number, y: number, k: number): P3 => [x, y, z + k * 3.8]; b.box(-21.4, 22.9, z, 0.6, 7.6, 7.4, { ...INSIDE, e: 0.5 }, GREY); b.box(-21.7, 30.2, z, 0.5, 0.2, 6, LAMP, LAMP, true); b.quad([q(-20.6, 22.8, -1), q(-20.6, 22.8, 1), q(-58, 0.5, 1), q(-58, 0.5, -1)], [-0.5, 1, 0], SLATS, [[0, 0], [0, 7.6], [43, 7.6], [43, 0]]); b.quad([q(-20.6, 21.6, -1), q(-20.6, 21.6, 1), q(-56.6, 0, 1), q(-56.6, 0, -1)], [0.5, -1, 0], DARK);
  for (const k of [-1, 1]) { for (const n of [-1, 1]) b.quad([q(-20.6, 21.6, k), q(-20.6, 23.6, k), q(-58, 1.2, k), q(-56.6, 0, k)], [0, 0, n], OCHRE); b.pipe([[-38, 11.6, z + k * 3.4], [-38, 0, z + k * 3.4]], 0.4, STEEL, 6); }
  stores(b, X - 36, Z + 30, 0.1, r, 6); stores(b, X + 36, Z - 12, Math.PI / 2, r, 9); stores(b, X + 36, Z + 32, 0, r, 4, 2); car(b, X - 66, Z - 13, -Math.PI / 2, 0); car(b, X - 34, Z - 4, 0.4, 3); car(b, X + 30, Z + 8, 0.2, 0, ARMOUR); car(b, X - 34, Z + 14, 2.6, 1); car(b, X + 6, Z + 20, 1.9, 3); car(b, X - 8, Z - 22, 0.3, 2);
}
/** The rocket over its trench, the platform it stands on, the tower beside it with its two arms, the trench's concrete. */
function launch(b: Build, lights: number[], r: () => number) {
  const T = TRENCH, L = T.x1 - T.x0, xm = (T.x0 + T.x1) / 2, h = T.w / 2 + 0.4, Z = ROCKET.z, X = ROCKET.x; b.m = new THREE.Matrix4();
  for (const k of [-1, 1]) {
    const z = T.z + k * h; for (let i = 0; i < 8; i++) { const x0 = T.x0 + i * L / 8, x1 = x0 + L / 8, near = 1 - Math.min(1, Math.abs((x0 + x1) / 2 - X) / 70); b.quad([[x0, -13, z], [x1, -13, z], [x1, 0.5, z], [x0, 0.5, z]], [0, 0, -k], { ...SLATS, c: SLAB.c, e: 0.1 + 0.75 * near * near }, [[x0, 0], [x1, 0], [x1, 13.5], [x0, 13.5]]); }
    b.box(xm, -0.6, z + k * 3.1, L + 3, 1.1, 6.2, CONCRETE, CONCRETE); b.box(xm, 0.5, z + k * 0.4, L + 3, 0.5, 0.8, GREY, EDGE); for (let i = 0; i <= 10; i++) b.box(T.x0 + i * L / 10, 0.5, z + k * 5, 0.8, 0.9, 0.8, i % 2 ? SLAB : OCHRE);
  }
  // the platform: a slab with a hole under the engines
  for (const k of [-1, 1]) { b.box(X + k * 9.75, -2.4, Z, 6.5, 3.4, 44, GREY, SLAB, true); b.box(X, -2.4, Z + k * 14.25, 13, 3.4, 15.5, GREY, SLAB, true); b.box(X + k * 12.6, 1, Z, 0.5, 0.5, 44, OCHRE); b.quad([[X + k * 6.5, -2.4, Z - 6.5], [X + k * 6.5, 1, Z - 6.5], [X + k * 6.5, 1, Z + 6.5], [X + k * 6.5, -2.4, Z + 6.5]], [-k, 0, 0], DARK); b.quad([[X - 6.5, -2.4, Z + k * 6.5], [X - 6.5, 1, Z + k * 6.5], [X + 6.5, 1, Z + k * 6.5], [X + 6.5, -2.4, Z + k * 6.5]], [0, 0, -k], DARK); }
  for (let i = 0; i < 4; i++) { b.m = at(X, 1, Z, i * Math.PI / 2 + Math.PI / 4); b.box(0, 0, 9.6, 2.2, 3.4, 3.2, GREY, EDGE); b.pipe([[0, 3, 9], [0, 5.2, 6.6]], 0.6, STEEL, 6); } for (const [x, z] of [[-9, 17], [9, -17], [9, 17]]) { b.m = at(X + x, 1, Z + z); b.box(0, 0, 0, 3.4, 2.6, 4, SLATS, GREY); }
  // the rocket: 75 m, two stages and what they carry, four boosters
  const B = 4.6, w = WHITE, fr = look(0xcfd2d2, 2, 0.6, 0.05); b.m = at(X, 0, Z);
  b.loft(round(4.6, 28), [[1.2, B - 2], [0.2, B - 0.4, DARK], [0, B, STEEL], [0, B + 3.2, GREY], [0, B + 14, w], [0, B + 14.6, DARK], [0, B + 28, fr], [0, B + 28.5, OCHRE], [0, B + 33, w], [0.05, B + 36, DARK], [0.6, B + 37.4, GREY], [0.6, B + 50, w], [0.6, B + 50.6, DARK], [0.6, B + 52, GREY], [-0.1, B + 54, GREY], [-0.1, B + 61.5, w], [0.5, B + 64.5, w], [1.6, B + 67.4, w], [2.9, B + 69.4, w], [3.9, B + 70.4, GREY]], w, { smooth: true, cap: GREY });
  for (const [x, z] of [[0, 0], [1.9, 1.9], [-1.9, 1.9], [1.9, -1.9], [-1.9, -1.9]]) { b.m = at(X + x, 0, Z + z); b.loft(round(1.3, 12), [[0, -0.4], [0.35, 1.6], [0.8, 3]], DARK, { cap: false }); }
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; b.m = at(X + Math.cos(a) * 6.6, 0, Z + Math.sin(a) * 6.6); b.loft(round(1.9, 14), [[0.2, 1], [0.5, 3, DARK], [0, 3.6, STEEL], [0, 6, GREY], [0, 27, w], [0, 27.6, OCHRE], [0, 30, w], [0.7, 33, w], [1.6, 35, GREY]], w, { smooth: true }); b.m = at(X, 0, Z, -a); for (const y of [7, 25]) b.box(4.9, y, 0, 1.2, 0.8, 1, STEEL, STEEL, true); b.m = at(X, 0, Z, -a + Math.PI / 4); for (const k of [-1, 1]) b.quad([[4.5, B + 1, k * 0.12], [8.4, B - 0.5, k * 0.12], [8.4, B + 3, k * 0.12], [4.5, B + 8, k * 0.12]], [0, 0, k], GREY); } b.m = at(X, 0, Z); b.box(4.5, 9, 0, 0.7, 44, 0.9, STEEL);
  // the tower: a lattice around a lift, a floor every nine metres, a crane on top; two arms high up
  const N = at(X, 0, -82); b.m = N; b.box(0, 0, 0, 15, 1.4, 15, SLAB, CONCRETE); truss(b, N, 5, 5, 1, 86, 10, 0.55, STEEL, 0.22); b.box(-1.6, 1, -1.4, 3.6, 87, 3.8, GREY, EDGE); for (let i = 1; i <= 10; i++) { b.box(0, 1 + i * 8.5 - 0.3, 0, 11, 0.4, 11, STEEL, SLAB, true); if (i % 3 === 0) b.box(4.4, 1 + i * 8.5, 2.6, 0.3, 0.3, 3, LAMP, LAMP); } b.box(0, 86.4, 0, 12.4, 1.4, 12.4, GREY, EDGE, true); b.box(2.4, 87.8, -1, 5, 3, 5, ARMOUR, EDGE); b.box(-1, 92, 8, 1.4, 1.2, 28, OCHRE, EDGE, true); b.pipe([[-1, 87.6, -3], [-1, 97, 0], [-1, 93, 20]], 0.25, STEEL, 4); b.pipe([[-1, 97, 0], [-1, 87.6, 3]], 0.3, STEEL, 4); b.pipe([[-1, 97, 0], [-1, 101, 0]], 0.08, STEEL, 4); b.box(-1, 101, 0, 0.6, 0.7, 0.6, BEACON, BEACON); lights.push(X - 1, 101.3, -82, 0, 1.4, X + 5, 46, -77, 0, 0.7);
  for (const y of [47, 62]) { const e = 36.2, l = e - 5, A = (x: number, yy: number, z: number): P3 => [x, y + yy, z + 5]; for (const x of [-1.5, 1.5]) for (const yy of [0, 3]) b.pipe([A(x, yy, 0), A(x, yy, l)], 0.26, OCHRE, 4); for (let i = 0; i < 8; i++) { const z = i * l / 8, n = z + l / 8; for (const x of [-1.5, 1.5]) b.pipe([A(x, i % 2 ? 3 : 0, z), A(x, i % 2 ? 0 : 3, n)], 0.12, STEEL, 3); b.pipe([A(-1.5, 0, z), A(1.5, 0, n)], 0.12, STEEL, 3); } b.box(0, y + 0.1, 5 + l / 2, 2.6, 0.15, l, STEEL, SLAB, true); b.box(0, y - 0.3, e, 4.6, 4, 2.2, GREY, EDGE, true); b.pipe([A(0.8, 0.8, 0), A(0.8, 0.8, l)], 0.35, PIPE, 6); }
  // the water that is let into the fire; the men who look on from under earth
  const V = at(338, 0, -84); truss(b, V, 6, 3.6, 0, 26, 4, 0.5, STEEL, 0.2); b.loft(round(7, 22), [[5.6, 24], [1.6, 26.4], [0, 29.4], [0, 34.6], [0.05, 35.2, OCHRE], [0, 35.4, OCHRE], [1.8, 37.8], [5.4, 39, EDGE]], PALE, { smooth: true, cap: GREY }); b.pipe([[0, 25, 0], [0, 1, 0]], 0.8, STEEL, 8); rack(b, 332, -78, 304, -64, 1, 2);
  bunker(b, at(232, 0, 20, Math.PI / 2), 18, 16, 5, r); car(b, 262, -4, 1.3, 1); car(b, 318, -6, -1.2, 0, ARMOUR); car(b, 268, -84, 0.4, 2);
}
/** Spheres and tanks within low walls, a rack of pipes to the rocket. */
function farm(b: Build, r: () => number) {
  for (const z of [92, 120]) { b.m = at(297, 0, z); for (const k of [-1, 1]) { b.box(0, 0, k * 12.6, 82, 1.7, 0.8, CONCRETE, WORN); b.box(k * 41, 0, 0, 0.8, 1.7, 26, CONCRETE, WORN); } }
  for (const x of [270, 297, 324]) {
    b.m = at(x, 0, 92); const R = 8, p: [number, number][] = Array.from({ length: 11 }, (_, i) => { const a = (i / 10 - 0.5) * Math.PI; return [R - R * Math.cos(a) + 0.02, 10.5 + R * Math.sin(a)]; }); b.loft(round(R, 24), p, WHITE, { smooth: true, cap: false }); b.loft(round(R + 0.12, 24), [[0.3, 10.2], [0, 10.3], [0, 10.9], [0.3, 11]], STEEL, { cap: false });
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, c = a + 0.785; b.pipe([[Math.cos(a) * 7.7, 0, Math.sin(a) * 7.7], [Math.cos(a) * 7.7, 10.4, Math.sin(a) * 7.7]], 0.32, STEEL, 6); if (i % 2) b.pipe([[Math.cos(a) * 7.7, 0.5, Math.sin(a) * 7.7], [Math.cos(c) * 7.7, 9, Math.sin(c) * 7.7]], 0.1, STEEL, 3); } b.box(0, 18.3, 0, 2.6, 0.9, 2.6, GREY, EDGE); b.pipe([[0, 3, 0], [0, 1.2, 0], [0, 1.2, -13]], 0.35, STEEL, 6);
  }
  for (const x of [266, 283, 300, 317]) { b.m = at(x, 0, 120); b.loft(round(6.2, 24), [[-0.5, 0], [-0.5, 0.8, SLAB], [0, 0.8, SLAB], [0, 5], [-0.12, 5, STEEL], [-0.12, 5.4, STEEL], [0, 5.4], [0, 12.6], [0.2, 13.2, EDGE], [4.8, 14.6]], x === 283 ? PALE : WHITE, { cap: STEEL }); b.pipe([[6.6, 0, 0], [6.6, 14, 0], [4.6, 14.3, 0]], 0.2, STEEL, 5); b.box(0, 14.5, 0, 1.4, 0.8, 1.4, GREY); }
  block(b, at(332, 0, 120), 8, 12, 4.6, r, { n: 2 }); rack(b, 290, 78, 290, -16, 5.4, 4); rack(b, 255, 106, 172, 106, 1.2, 3); block(b, at(167, 0, 106, Math.PI / 2), 9, 8, 4.6, r, { slits: [2.6], n: 2 }); car(b, 246, 92, 0, 1);
}
/** Missiles under flush lids, one of them open; a fence. */
function missiles(b: Build, lights: number[], r: () => number) {
  MISSILES.forEach(([x, z], i) => {
    const open = i === 2; b.m = at(x, 0, z); b.loft(rect(19, 19, 5.4), [[0, 0], [0, 0.4], [0.3, 0.5, WORN]], CONCRETE, { cap: SLAB }); b.loft(round(5.8, 28), [[0, 0.4], [0, 1.2, CONCRETE], [0.35, 1.45, WORN], [1.7, 1.45, SLAB], [1.7, 0.9, DARK]], CONCRETE, { cap: open ? DARK : GREY });
    if (open) { b.loft(round(2.2, 18), [[0, 0.9], [0, 3, WHITE], [0, 3.3, OCHRE], [0.3, 4.6, WHITE], [1.1, 6.6, WHITE], [1.9, 7.7, GREY]], WHITE, { smooth: true }); for (const k of [-1, 1]) { b.m = at(x + k * 5.6, 1.3, z, 0, 0, k * 1.2); b.box(k * 2.2, 0, 0, 4.4, 0.9, 8, GREY, EDGE, true); b.m = at(x, 0, z); b.pipe([[k * 4.4, 1.2, 2.6], [k * 6.2, 3.6, 2.6]], 0.2, STEEL, 5); } } else { b.loft(round(4, 28), [[0, 0.9], [0, 1.6, GREY], [0.4, 1.8, EDGE]], GREY, { cap: ARMOUR }); b.box(0, 1.8, 0, 0.3, 0.12, 7.2, DARK); for (const k of [-1, 1]) b.box(k * 1.6, 1.8, 0, 0.7, 0.3, 1.6, STEEL); }
    b.m = at(x, 0, z); for (const k of [-1, 1]) b.box(k * 7.6, 0.4, k * 5, 1.8, 1.6, 2.6, SLATS, GREY); b.box(-6.8, 0.4, 6.8, 2.4, 1.9, 1.8, GREY, SLAB);
  });
  const F = [[196, -134], [330, -134], [330, -192], [196, -192]]; for (let i = 0; i < 4; i++) { const [x, z] = F[i], [X, Z] = F[(i + 1) % 4], L = Math.hypot(X - x, Z - z), n = Math.round(L / 7), yaw = Math.atan2(X - x, Z - z); for (let j = 0; j < n; j++) { b.m = at(lerp(x, X, j / n), 0, lerp(z, Z, j / n), yaw); b.box(0, 0, 0, 0.18, 3, 0.18, STEEL); } b.m = at(x, 0, z, yaw); for (const y of [1, 1.9, 2.8]) b.box(0, y, L / 2, 0.05, 0.07, L, STEEL); }
  watch(b, lights, 203, -128, 0, 9.5); block(b, at(222, 0, -124), 14, 7, 4.4, r, { slits: [2.4], n: 3 }); car(b, 242, -124, 1.5, 0);
}
/** Four tall silos to weave between; what they hold comes and goes by lorry. */
function silos(b: Build, lights: number[]) {
  SILOS.forEach(([x, z], i) => {
    const M = at(x, 0, z), N = at(x, 0, z, i % 2 ? 2.4 : 0.6); b.m = M; b.loft(round(8, 32), [[-0.9, 0], [-0.9, 1.2, SLAB], [0, 1.6, WORN], [0, 12, CONCRETE], [-0.15, 12, SLAB], [-0.15, 12.5, SLAB], [0, 12.5], [0, 23, CONCRETE], [-0.15, 23, SLAB], [-0.15, 23.5, SLAB], [0, 23.5], [0, 31.4, CONCRETE], [0, 32, OCHRE], [0, 34, CONCRETE], [-0.3, 34.2, EDGE], [-0.3, 34.9, GREY], [0.3, 35.2, EDGE], [5, 37.4, GREY]], CONCRETE, { cap: SLAB }); b.box(0, 37.2, 0, 3, 1.6, 3, GREY, EDGE); b.box(0, 38.8, 0, 0.5, 0.5, 0.5, BEACON, BEACON); lights.push(x, 39, z, 0, 0.8);
    b.quad([[-2.6, 25.6, 8.25], [2.6, 25.6, 8.25], [2.6, 28.8, 8.25], [-2.6, 28.8, 8.25]], [0, 0, 1], { ...PALE, k: 12, m: i + 1 }, [[-1.15, -0.7], [1.15, -0.7], [1.15, 0.7], [-1.15, 0.7]]); b.box(0, 25.4, 7.9, 5.6, 3.6, 0.6, PALE);
    b.m = N; b.box(0, 0, 8.4, 2.6, 35.6, 1.5, GREY, EDGE); for (let y = 4; y < 34; y += 5) b.box(0, y, 9.4, 3, 0.25, 0.9, STEEL, STEEL, true); b.m = mul(N, 0, 0, 0, 1.4); b.pipe([[0, 1, 8.7], [0, 35, 8.7], [0, 37.4, 4]], 0.45, STEEL, 7); b.m = mul(N, 0, 0, 0, 2.6); b.box(0, 0, 9.4, 7, 5, 5, ARMOUR, SLAB); b.box(0, 0, 12, 4.4, 4, 0.3, DARK);
  });
  car(b, 47, -140, 0.4, 0); car(b, 92, -146, 2.4, 1, ARMOUR);
}
/** Power: the reactor's house between two cooling towers, radiators, the yard where the lines begin; the radars. */
function power(b: Build, lights: number[], r: () => number) {
  for (const [x, z] of COOLING) {
    b.m = at(x, 0, z); const R = (t: number) => 11 + 6 * Math.pow(Math.abs(1 - t / 0.72), 1.7) * (t > 0.72 ? 1.9 : 1), p: [number, number, Look?][] = Array.from({ length: 13 }, (_, i) => [17 - R(i / 12), 4.6 + (i / 12) * 37.4]), e = p[12][0]; b.loft(round(17, 40), [...p, [e + 0.7, 42, EDGE], [6.6, 34, DARK], [7.4, 26, DARK]], CONCRETE, { smooth: true, cap: DARK }); b.loft(round(17.2, 40), [[0, 4.2], [-0.2, 4.4], [-0.2, 5.4], [0.2, 5.6]], SLAB, { cap: false }); b.loft(round(18.6, 40), [[0, 0], [0, 1.1], [0.6, 1.1, WORN]], SLAB, { cap: DARK });
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, c = (i + (i % 2 ? 1 : -1) * 0.8) / 24 * 6.283; b.pipe([[Math.cos(a) * 17.8, 1, Math.sin(a) * 17.8], [Math.cos(c) * 16.9, 4.8, Math.sin(c) * 16.9]], 0.35, SLAB, 4); } lights.push(x + R(1), 42.6, z, 0, 0.7); for (let i = 0; i < 9; i++) lights.push(x + (r() - 0.5) * 12, 40, z + (r() - 0.5) * 12, 3, 9 + r() * 5);
  }
  const M = at(-85, 0, -128); block(b, M, 24, 15, 8.8, r, { l: SANDY, slits: [5.8], n: 6 }); b.m = mul(M, -4, 8.2, -1); b.loft(round(5.4, 24), [[0, 0], [0, 4, CONCRETE], [0.5, 5.6], [2, 7.2], [4.2, 8, WORN]], CONCRETE, { smooth: true, cap: GREY }); b.m = new THREE.Matrix4(); for (const k of [-1, 1]) b.pipe([[-85 + k * 11, 2.2, -134], [-85 + k * 14.5, 2.2, -140]], 0.9, STEEL, 9);
  for (let i = 0; i < 6; i++) { b.m = mul(M, -16.5 + i * 6.6, 0, 14.4, 0, -0.5); b.box(0, 1, 0, 5.6, 5.4, 0.35, SLATS, EDGE, true); b.m = mul(M, -16.5 + i * 6.6, 0, 14); for (const x of [-2, 2]) b.pipe([[x, 0, 0.8], [x, 4.4, -2.4], [x, 0, -3]], 0.14, STEEL, 4); } b.m = M; b.pipe([[-18, 0.9, 11], [18, 0.9, 11]], 0.34, STEEL, 7); b.pipe([[-18, 1.7, 10.6], [18, 1.7, 10.6]], 0.26, STEEL, 6);
  // the yard: transformers, portals, wires to the hall
  const Y = at(-32, 0, -122); b.m = Y; b.box(0, 0, 0, 24, 0.35, 20, SLAB, look(0x8f8371, 1)); for (let i = 0; i < 3; i++) { const N = mul(Y, -7.6 + i * 7.6, 0.35, -5); b.m = N; b.box(0, 0, 0, 4.4, 3.4, 3, GREY, EDGE); for (const k of [-1, 1]) b.box(k * 2.7, 0.3, 0, 0.8, 2.6, 2.6, SLATS, EDGE); for (const k of [-1.3, 0, 1.3]) { b.m = mul(N, k, 0, 0); b.loft(round(0.24, 6), [[0, 3.4], [0, 5.2]], PALE); } }
  for (const z of [2, 8]) { b.m = mul(Y, 0, 0.35, z); for (const x of [-10, 0, 10]) b.pipe([[x, 0, 0], [x, 9, 0]], 0.28, STEEL, 5); b.box(0, 8.6, 0, 21, 0.5, 0.5, STEEL, STEEL, true); for (let i = 0; i < 6; i++) b.box(-8.6 + i * 3.4, 7.4, 0, 0.22, 1.2, 0.22, PALE); } b.m = new THREE.Matrix4(); for (let i = 0; i < 3; i++) b.pipe([[-39 + i * 6, 7.6, -114], [-37 + i * 4, 5.8, -75], [-35.5 + i * 2, 8.4, -35.5]], 0.05, DARK, 3);
  array(b, at(-60, 0, -84)); block(b, at(SEARCH.x, 0, SEARCH.z), 13, 13, 7, r, { n: 0, slits: [4] }); b.m = at(SEARCH.x, 6.4, SEARCH.z); b.loft(rect(6.4, 6.4, 1.6), [[0, 0], [1.2, 3.2], [1, 3.6, EDGE], [1, 4, STEEL]], CONCRETE, { cap: GREY }); mast(b, lights, -78, -186, 44, 4); mast(b, lights, -130, -84, 24, 2.8);
}
/** Where they live: three barracks alike, the mess, the sick bay, water. */
function quarters(b: Build, r: () => number) {
  for (const z of [-66, -46, -26]) { const M = at(-104, 0, z); block(b, M, 34, 11, 7.8, r, { l: CONCRETE, slits: [2.2, 5.2], glass: LIT, n: 7 }); b.m = M; for (const k of [-1, 1]) b.box(k * 17.9, 0, -1.6, 1.6, 7, 3.2, GREY, EDGE); b.box(-6, 4.3, 5.6, 16, 0.2, 1.3, SLAB, SLAB, true); }
  block(b, at(-133, 0, -40, Math.PI / 2), 34, 15, 5.4, r, { l: SANDY, slits: [2.6], glass: LIT, n: 8 }); b.m = at(-133, 4.7, -40); b.box(0, 0, 0, 7, 2, 18, LIT, GREY);
  for (const z of [-12, 3]) { b.m = at(-139, 0, z); b.loft(round(5.6, 26), [[-0.4, 0], [-0.4, 0.5, SLAB], [0, 0.5], [0, 2.6, CONCRETE], [0.45, 2.7, WORN], [0.45, 1.9, SLAB]], CONCRETE, { cap: look(0x2c5a58, 0, 0.1) }); b.box(0, 2.7, 0, 0.8, 0.25, 11, STEEL, SLAB, true); b.box(0, 1.8, 0, 1.6, 1.6, 1.6, GREY); } block(b, at(-128, 0, -4), 8, 8, 4.4, r, { slits: [2.4], n: 2 }); rack(b, -124, 2, -114, 17, 1, 2);
  // the pump house at the lagoon, the only thing they built there
  b.m = at(-113, 0, 40, 0.2); b.loft(rect(6.5, 5, 0.8), [[-0.3, 0], [-0.3, 0.7, SLAB], [0, 0.9, WORN], [0.2, 3], [0.6, 3.4, EDGE]], CONCRETE, { cap: SLAB }); b.box(0, 0, -2.5, 1.4, 2.2, 0.4, DARK); b.box(2, 3.2, 0, 1.6, 0.8, 1.6, SLATS, GREY); b.m = new THREE.Matrix4(); b.pipe([[-113, 0.9, 42], [-112, 0.7, 47], [-111.5, -0.4, 51]], 0.35, STEEL, 7); b.pipe([[-114, 0.8, 38], [-114, 0.8, 17]], 0.35, STEEL, 7);
  car(b, -84, -36, 1.57, 2); car(b, -84, -56, 1.57, 0); car(b, -121, -74, 0.1, 2);
}
/** The wall along its line, a post every sixteen metres; watch posts and the gate. */
function rampart(b: Build, lights: number[]) {
  const S = [[-1.5, 0], [-1, 0.7], [-0.45, 1.1], [-0.38, 3.3], [0.38, 3.3], [0.45, 1.1], [1, 0.7], [1.5, 0]];
  for (let i = 1; i < WALL.length; i++) { const [x, z] = WALL[i - 1], [X, Z] = WALL[i], L = Math.hypot(X - x, Z - z), n = Math.max(1, Math.round(L / 16)); b.m = at(x, 0, z, Math.atan2(X - x, Z - z)); b.sweep(S, 0, L, CONCRETE); b.box(0, 3.3, L / 2, 0.8, 0.16, L, WORN); for (let j = 0; j <= n; j++) b.box(0, 0, L * j / n, 1.5, 3.8, 1.1, SLAB, WORN); }
  for (const k of [-1, 1]) { b.m = at(k * 27, 0, 205); b.loft(rect(6.5, 7, 1), [[-0.3, 0], [-0.3, 0.8, SLAB], [0, 1.1, WORN], [0.3, 3.2], [0.8, 3.3, EDGE], [0.8, 4.2, LIT], [0, 4.3, DARK], [0, 5], [0.5, 5.4, EDGE]], ARMOUR, { cap: SLAB }); lights.push(k * 24, 5.8, 205, 2, 0.8); }
  for (const [x, z, y] of WATCH) watch(b, lights, x, z, y);
  for (const [x, z] of GUNS) { b.m = at(x, 0, z); b.loft(rect(12, 12, 3.2), [[-0.8, 0], [0.6, 2.6, CONCRETE], [0.9, 2.9, EDGE], [2.2, 2.9, SLAB], [2.2, 3.2, STEEL]], CONCRETE, { cap: DARK }); b.box(0, 0, z > 0 ? -6.6 : 6.6, 3, 2.2, 2.6, GREY, SLAB); }
}
const WATCH = [[200, 200, 3.14], [391, 199, 4], [393, 10, 4.7], [391, -198, 5.5], [196, -200, 0], [20, -200, 0], [-144, -198, 0.8], [-145, -62, 1.57], [-55, 60, 1], [306, 200, 3.14]];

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

/** All that stands, in five parts. */
const PARTS: ((lights: number[]) => THREE.BufferGeometry)[] = [
  (lights) => { const b = new Build(60000), r = rng(5); hall(b, r); for (const [x, z, a] of [[26, 72, -2.4], [-26, 66, 2.4], [48, -62, 0.6], [-46, -62, -0.6]]) flood(b, x, z, a); for (const [x, z] of [[-29, 50], [29, 50], [-29, -50], [29, -50]]) lights.push(x, 24, z, 0, 0.8); return b.done(); },
  (lights) => {
    const b = new Build(70000), r = rng(8); SHELTERS.forEach(([z, o], i) => shelter(b, at(-43, 0, z, Math.PI / 2), i + 1, o)); tower(b); lights.push(TOWER.x, 52.4, TOWER.z, 0, 1.2); bunker(b, at(-62, 0, -26, Math.PI / 2), 22, 20, 5, r);
    for (const [x, z, a] of [[-24, 111, 1.57], [-24, 149, 1.57], [-80, -92, 0.6], [-120, -84, 0.3], [-84, 8, 2.6]]) flood(b, x, z, a); car(b, -24, 73, 0.1, 2); car(b, -23, 188, 3.1, 1); car(b, -44, 56, 1.8, 0); car(b, -46, -44, 0.2, 2, ARMOUR); quarters(b, r); stores(b, -38, -76, 0.1, r, 6); return b.done();
  },
  () => {
    const b = new Build(30000), r = rng(2); crag(b, CRAG.x, CRAG.z, 10.8, 17.6, 3, 0.98); crag(b, -143, 87, 8, 11.5, 8); crag(b, -146, 57, 7.6, 8.5, 14); crag(b, -134.5, 91, 4, 4.4, 5); crag(b, -137.5, 55, 3.4, 3.4, 6);
    for (let i = 0; i < 40; i++) { const a = i < 12 ? 2.7 + r() * 0.9 : r() * 6.283, [x, z] = shore(a, 1, i < 12 ? -3 + r() * 3 : (r() - 0.4) * 6), s = 0.4 + r() * r() * 2.3; if (Math.hypot(x - FOOT.x, z - FOOT.z) < 4 || Math.hypot(x + 112, z - 45) < 5) continue; b.m = at(x, -0.25 * s, z, r() * 6, r() * 0.5, r() * 0.5); b.loft(round(s, 7, r()), [[0.1 * s, 0], [0, 0.35 * s], [0.25 * s, 0.8 * s], [0.62 * s, (0.95 + r() * 0.2) * s]], ROCK); }
    return b.done();
  },
  (lights) => {
    const b = new Build(60000), r = rng(11); PADS.forEach((p, i) => { const S = i < 2, yaw = S ? 0 : Math.PI; b.m = at(p.x, 0, p.z, yaw); b.loft(rect(30, 30, 6), [[-0.6, 0], [0, 0.32, WORN]], SLAB, { cap: look(0x9a9184, 3, 0.9, i + 1, 15) }); deflector(b, at(p.x, 0, p.z + (S ? -20 : 20), yaw), 18); if (i === 1 || i === 2) fighter(b, at(p.x, 0.35, p.z, yaw)); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * 6.283, q = 14.2 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)), (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))) / 1.8); lights.push(p.x + Math.cos(a) * q, 0.5, p.z + Math.sin(a) * q, 2, 0.35); } });
    for (let z = 72; z <= 232; z += 16) for (const k of [-1, 1]) lights.push(k * 20.4, 0.4, z, 2, 0.35);
    crane(b, r); freighter(b, r); for (const x of [196, 224, 252]) bunker(b, at(x, 0, 176, Math.PI), 15, 16, 5, r); for (const [x, z, a] of [[102, 88, 0], [102, 187, 3.14], [160, 148, -1.57], [30, 137, 1.57], [102, 60, 2.6], [196, -62, -0.8], [200, 64, 2.6]]) flood(b, x, z, a);
    car(b, 92, 124, 0.8, 1); car(b, 112, 148, 2, 3); car(b, 56, 150, 1, 2); car(b, 238, 156, 1.4, 0); car(b, 152, 82, 0.3, 0); stores(b, 180, 190, 0, r, 5, 5); mast(b, lights, 192, -80, 40, 4); return b.done();
  },
  (lights) => { const b = new Build(90000), r = rng(14); launch(b, lights, r); farm(b, r); missiles(b, lights, r); for (const [x, z, a] of [[250, 8, 2.2], [332, 4, -2.4], [246, -92, 0.8], [250, 70, 0.4], [326, -112, 3]]) flood(b, x, z, a); return b.done(); },
  (lights) => { const b = new Build(80000), r = rng(17); silos(b, lights); power(b, lights, r); rampart(b, lights); return b.done(); },
];

/** The radar that turns: a curved face, a truss behind it. */
function searchParts(): THREE.BufferGeometry {
  const b = new Build(6000); b.loft(round(1.7, 14), [[0, 0], [0, 0.8], [0.6, 1.4], [0.6, 2.6]], STEEL); b.box(0, 2.2, 0.2, 2.6, 1.6, 3, GREY, EDGE, true); const n = 10, q = (i: number, y: number, o: number): P3 => { const t = i / n * 2 - 1, u = y / 2.4; return [t * 7.6, 5 + y, 1.6 * t * t + 0.35 * u * u - 1.4 - o]; };
  for (let i = 0; i < n; i++) for (const [y0, y1] of [[-2.2, 0], [0, 2.2]]) { b.quad([q(i, y0, 0), q(i + 1, y0, 0), q(i + 1, y1, 0), q(i, y1, 0)], [0, 0, 1], SLATS); b.quad([q(i, y0, 0.2), q(i + 1, y0, 0.2), q(i + 1, y1, 0.2), q(i, y1, 0.2)], [0, 0, -1], ARMOUR); }
  for (const y of [-2.2, 2.2]) b.pipe(Array.from({ length: 6 }, (_, i) => q(i * 2, y, 0.1)), 0.16, EDGE, 4); for (const i of [0, 3, 7, 10]) b.pipe([q(i, -2.2, 0.3), q(i, 2.2, 0.3)], 0.14, STEEL, 4); for (const k of [-1, 1]) { b.pipe([[k * 0.8, 3, -0.6], [k * 4.6, 5.6, -1.2]], 0.16, STEEL, 4); b.pipe([[k * 0.8, 2.6, 1.4], [k * 0.4, 4.4, 5]], 0.12, STEEL, 4); } b.box(0, 4, 5, 2.4, 0.9, 0.8, DARK, DARK, true); b.box(0, 3.4, -2.4, 3, 1.4, 1.2, GREY, EDGE, true); return b.done();
}
/** A gun: an armoured house, two long barrels, its own small radar. Looks to local +z. */
function gunParts(): THREE.BufferGeometry {
  const b = new Build(4000), P = [[-2.4, 0.5], [-2.6, 1.4], [-1.7, 3], [1.7, 3], [2.6, 1.4], [2.4, 0.5]]; b.loft(round(2.9, 16), [[0, 0], [0, 0.5]], STEEL, { cap: DARK }); skin(b, [[-3.2, P.map(([x, y]) => [x * 0.8, y * 0.9 + 0.1])], [-2, P], [1.4, P], [3.2, P.map(([x, y]) => [x * 0.72, 0.6 + (y - 0.5) * 0.62])]], (i, j) => (j === 2 ? SANDY : i === 3 ? GREY : ARMOUR), GREY);
  for (const k of [-1, 1]) { b.box(k * 0.85, 1.2, 3, 0.9, 1, 1.6, DARK, EDGE, true); b.pipe([[k * 0.85, 1.8, 3], [k * 0.85, 3, 7.4]], 0.22, STEEL, 7); b.pipe([[k * 0.85, 3, 7.4], [k * 0.85, 3.4, 8.8]], 0.15, DARK, 7); b.box(k * 2.6, 1, -0.6, 0.7, 1.3, 2.4, SLATS, EDGE, true); } b.box(-0.8, 3, -1, 1.5, 1.1, 1.3, GREY, EDGE); b.m = at(1, 3.5, -0.6).multiply(LIE); b.loft(round(0.7, 10), [[0, -0.3], [0, 0.3]], PALE, { cap: DARK }); return b.done();
}

// —— flat on the sand ——
/** One mesh; what comes later lies on top. aG: how much noise eats its edge, what it is (0 earth, 1 concrete, 2 road, 3 green, 4 soot). */
function ground(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], g: number[] = [], uv: number[] = [], idx: number[] = [];
  const v = (x: number, z: number, c: number[], a: number, n: number, k: number, u = 0, w = 0) => { pos.push(x, 0.08, z); col.push(c[0], c[1], c[2], a); g.push(n, k); uv.push(u, w); return pos.length / 3 - 1; };
  const face = (a: number, b: number, c: number, d: number) => { const X = (i: number) => pos[i * 3], Z = (i: number) => pos[i * 3 + 2], up = (i: number, j: number, k: number) => ((Z(j) - Z(i)) * (X(k) - X(i)) - (X(j) - X(i)) * (Z(k) - Z(i)) > 0 ? idx.push(i, j, k) : idx.push(i, k, j)); up(a, b, c); up(a, c, d); };
  const C = (h: number) => look(h).c, DIM = [0.05, 0.035, 0.025], SOOT = [0.03, 0.027, 0.025];
  const rings = (n: number, R: { p: (a: number) => [number, number]; c: number[]; a: number }[], nz: number, k: number) => { const f = R.map((q) => Array.from({ length: n }, (_, i) => { const [x, z] = q.p(i / n * Math.PI * 2); return v(x, z, q.c, q.a, nz, k, x, z); })); for (let j = 1; j < f.length; j++) for (let i = 0; i < n; i++) face(f[j - 1][i], f[j - 1][(i + 1) % n], f[j][(i + 1) % n], f[j][i]); };
  // the base's own ground: trodden, paler and greyer than the desert
  const worn = (x: number, z: number, w: number, d: number, a = 0.78) => rings(28, [[0, a], [0.6, a], [0.85, a * 0.7], [1, 0]].map(([t, o]) => ({ p: (q: number): [number, number] => { const c = Math.cos(q), s = Math.sin(q), k = Math.pow(Math.abs(c) ** 5 + Math.abs(s) ** 5, -0.2) * t; return [x + c * k * w, z + s * k * d]; }, c: C(0xc3a680), a: o })), 0.5, 0);
  worn(10, 0, 84, 96); worn(110, 120, 130, 92); worn(-98, -40, 60, 72, 0.66); worn(150, 0, 74, 84); worn(290, -30, 94, 80); worn(290, 104, 74, 50); worn(262, -160, 82, 48, 0.7); worn(92, -146, 100, 40); worn(-82, -140, 72, 56, 0.7); worn(-28, 130, 50, 90);
  // green around the lagoon, then its beach and its bed of pale sand
  const far = (a: number, t: number) => t * (23 + 5 * Math.sin(a * 3 + 1) + 4 * Math.sin(a * 5 + 4) + 3 * Math.sin(a * 9) + 5 * Math.cos(a + 2.6)) * (Math.cos(a) > 0 ? 1 - 0.45 * Math.cos(a) : 1);
  rings(72, [[0, 0x4d7a2a, 1], [0.35, 0x5f8f30, 1], [0.6, 0x7f9c3c, 0.9], [0.85, 0xa9a048, 0.55], [1.15, 0xcf9f58, 0]].map(([t, h, a]) => ({ p: (q: number) => shore(q, 1, far(q, t)), c: C(h), a })), 0.8, 3);
  const beach = (a: number) => 2.4 + 1.5 * Math.sin(a * 2 + 5) + 1.2 * Math.sin(a * 5 + 1) + 0.8 * Math.sin(a * 11 + 2); rings(96, [[-30, 0xf2dcae, 1], [-1.5, 0xe9cd98, 1], [0.35, 0xd9b782, 1], [0.6, 0xf4dfb4, 1], [1, 0xefd6a4, 0.75], [1.5, 0xe6c88f, 0]].map(([t, h, a]) => ({ p: (q: number): [number, number] => (t < -9 ? [POND.x, POND.z] : shore(q, 1, t < 0 ? t : Math.max(0.5, beach(q)) * t)), c: C(h), a })), 0.35, 0);
  const road = (p: number[][], w: number, fade = 0.04, n = 16) => { const cv = new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "catmullrom", 0.3), L = cv.getLength(); let last: number[] = []; for (let i = 0; i <= n; i++) { const t = i / n, q = cv.getPoint(t), d = cv.getTangent(t), a = 0.95 * (1 - smooth((t - 1 + fade) / fade)), row = [-1.25, -0.8, 0.8, 1.25].map((s) => v(q.x - d.z * s * w / 2, q.z + d.x * s * w / 2, C(0xa08d74), Math.abs(s) > 1 ? 0 : a, 0.6, 2, s * w / 2, t * L)); if (i) for (let j = 0; j < 3; j++) face(last[j], last[j + 1], row[j + 1], row[j]); last = row; } };
  road([[20, -70], [120, -78], [200, -100], [262, -118], [262, -140]], 9); road([[20, 68], [48, 80], [110, 78], [190, 76], [236, 50], [262, 6], [282, -14]], 9); road([[262, 6], [330, 20], [352, 70], [346, 130], [300, 142]], 8); road([[-20, 60], [-40, 56], [-46, 30], [-44, -40], [-60, -58], [-80, -72], [-108, -100], [-108, -116]], 7); road([[-46, -56], [-82, -56], [-82, -16], [-122, -14]], 6); road([[14, -56], [16, -100], [46, -146], [92, -144], [138, -146], [176, -120], [190, -96]], 9); road([[205, 137], [224, 152], [258, 154], [290, 142]], 8);
  // concrete: the strip from the gate, the hall's apron, taxiways, yards
  const slab = (x: number, z: number, w: number, d: number, h = 0xb3a792) => { const c = C(h), q = (f: number, a: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const X = i * (w / 2 + f), Z = j * (d / 2 + f); return v(x + X, z + Z, c, a, 0.5, 1, X, Z); }), A = q(-1.6, 1), B = q(0.8, 0); face(A[0], A[1], A[2], A[3]); for (let i = 0; i < 4; i++) face(A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]); };
  slab(0, 0, 96, 134, 0xa79c88); slab(0, 153, 42, 176); slab(114, 137.5, 190, 15); for (const p of PADS) slab(p.x, p.z < 137 ? 128 : 147, 12, 10); slab(-27, 130, 20, 112); slab(CRANE.x, CRANE.z, 46, 74, 0xa0947f); slab(152, 16, 74, 124, 0xa0947f); slab(290, -7, 90, 20); slab(290, -78, 78, 26); slab(-104, 1, 38, 21, 0x8d9078); slab(-85, -114, 40, 10); road([[0, 234], [0, 262]], 38, 0.3, 4);
  const line = (x0: number, z0: number, x1: number, z1: number, w: number, h = 0xd9d2c2, a = 0.8) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), X = -dz / l * w / 2, Z = dx / l * w / 2, c = C(h), q = [[x0 + X, z0 + Z], [x1 + X, z1 + Z], [x1 - X, z1 - Z], [x0 - X, z0 - Z]].map(([A, B]) => v(A, B, c, a, 0.3, 0, A, B)); face(q[0], q[1], q[2], q[3]); }, YEL = 0xc08a34;
  // thin lines: the middle of the strip through the hall, its edges, the ways to the pads and the shelters
  for (let z = 70; z < 236; z += 12) line(0, z, 0, z + 7, 0.5); for (const k of [-1, 1]) { line(k * 19, 66, k * 19, 238, 0.3); line(k * 17.6, -64, k * 17.6, 64, 0.35, YEL); for (let i = 0; i < 4; i++) line(k * (4 + i * 3.6), 226, k * (4 + i * 3.6), 236, 1.5); line(20, 137.5 + k * 7, 207, 137.5 + k * 7, 0.2); } line(0, -64, 0, 64, 0.35, YEL); line(0, 137.5, 205, 137.5, 0.35, YEL); for (const p of PADS) line(p.x, p.z < 137 ? 124 : 151, p.x, 137.5, 0.35, YEL); for (const [z] of SHELTERS) line(-28, z, 0, z, 0.35, YEL);
  // the field to play on
  for (const [a, b, c, d] of [[-121, -8, -87, -8], [-121, 10, -87, 10], [-121, -8, -121, 10], [-87, -8, -87, 10], [-104, -8, -104, 10]]) line(a, b, c, d, 0.2, 0xe4ddcc, 0.75);
  // soot: behind the pads, along the trench
  const burn = (x: number, z: number, w: number, d: number, a: number) => rings(18, [[0, a], [0.45, a * 0.8], [1, 0]].map(([t, o]) => ({ p: (q: number): [number, number] => [x + Math.cos(q) * w * t, z + Math.sin(q) * d * t], c: SOOT, a: o })), 0.5, 4); for (const p of PADS) burn(p.x, p.z + (p.z < 137 ? -16 : 16), 9, 6, 0.55); burn(210, -40, 26, 20, 0.6); burn(382, -40, 20, 20, 0.6); burn(290, -14, 30, 10, 0.4); burn(290, -66, 30, 10, 0.4); burn(150, -50, 16, 12, 0.45);
  // the dark where a wall meets the ground
  const shade = (x: number, z: number, w: number, d: number, yaw = 0, o = 3.5) => { const s = Math.sin(yaw), k = Math.cos(yaw), q = (f: number, a: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const X = i * (w / 2 + f), Z = j * (d / 2 + f); return v(x + X * k + Z * s, z - X * s + Z * k, DIM, a, 0, 0); }), A = q(-0.6, 0.5), B = q(o * 0.35, 0.2), D = q(o, 0); for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; face(A[i], A[n], B[n], B[i]); face(B[i], B[n], D[n], D[i]); } };
  const feet = [-40, 4, 36].flatMap((z) => [-1, 1].map((k) => [FREIGHTER.x + k * (z > 30 ? 20.2 : 21.6), FREIGHTER.z + z, 5.4, 7.4]));
  for (const [x, z, w, d, y] of [[-33.6, 0, 10, 72], [33.6, 0, 10, 72], [TOWER.x, TOWER.z, 14, 14], [-104, -66, 34, 11], [-104, -46, 34, 11], [-104, -26, 34, 11], [-133, -40, 15, 34], [-60, -84, 24, 24], [SEARCH.x, SEARCH.z, 13, 13], [-85, -128, 24, 15], [290, -82, 15, 15], [332, 120, 8, 12], ...feet, ...SHELTERS.map(([q]) => [-43, q, 32, 36])]) shade(x, z, w, d, y);
  for (let i = 1; i < WALL.length; i++) { const [x, z] = WALL[i - 1], [X, Z] = WALL[i]; shade((x + X) / 2, (z + Z) / 2, 2.6, Math.hypot(X - x, Z - z), Math.atan2(X - x, Z - z), 2.6); }
  for (const [x, z, r] of [...SILOS.map(([x, z]) => [x, z, 9]), ...COOLING.map(([x, z]) => [x, z, 18.6]), ...[270, 297, 324].map((x) => [x, 92, 7]), ...[266, 283, 300, 317].map((x) => [x, 120, 6.6]), [CRAG.x, CRAG.z, 12], [-143, 87, 9], [-146, 57, 8.6], ...GUNS.map(([x, z]) => [x, z, 7])]) rings(24, [[r - 0.6, 0.5], [r + 1.2, 0.2], [r + 3.6, 0]].map(([R, a]) => ({ p: (q: number): [number, number] => [x + Math.cos(q) * R, z + Math.sin(q) * R], c: DIM, a })), 0, 0);
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); o.setAttribute("aG", new THREE.Float32BufferAttribute(g, 2)); o.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(idx); return o;
}

function water(): THREE.BufferGeometry {
  const N = 96, S = [1.04, 0.97, 0.88, 0.72, 0.45, 0], pos: number[] = [], d: number[] = [], idx: number[] = [];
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
/** One clock for everything that moves here: water, falls, leaves. */
const clock = { value: 0 };
export function tick(sec: number): void { clock.value = sec; }
const NOISE = /* glsl */ `
  float bh(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
  float bn(vec2 p){ vec2 i = floor(p), f = p - i; f *= f*(3. - 2.*f); return mix(mix(bh(i), bh(i + vec2(1,0)), f.x), mix(bh(i + vec2(0,1)), bh(i + vec2(1,1)), f.x), f.y); }
  float bf(vec2 p, float px){ float s = 0., a = .5, w = 0.; for (int i = 0; i < 4; i++){ float v = clamp(1.6 - px*2.2, 0., 1.); s += mix(.5, bn(p), v)*a; w += a; p = p*2.13 + 7.7; px *= 2.13; a *= .5; } return s/w; }
  // a line of half width w at 0, never thinner than a pixel, paler instead
  float ln(float d, float w, float f){ f = max(f, 1e-4); return (1. - smoothstep(w, w + f, abs(d)))*min(1., w*2./f); }
  float rep(float x, float s){ return (fract(x/s + .5) - .5)*s; }
  vec2 rep2(vec2 x, vec2 s){ return (fract(x/s + .5) - .5)*s; }
  // 0 and 1 in turn, each s long; grey where they are finer than a pixel
  float alt(float x, float s, float f){ f = max(f, 1e-4); return mix(smoothstep(-f*.5, f*.5, abs(rep(x, 2.*s)) - s*.5), .5, clamp(f/s - .5, 0., 1.)); }`;
const SAND = "vec3(.66,.37,.135)";

function solid(time: THREE.IUniform<number>): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aFx; varying vec4 vFx; varying vec2 vU; varying vec3 vP, vG;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFx = aFx; vU = uv; vP = position; vG = normal;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec4 vFx; varying vec2 vU; varying vec3 vP, vG; uniform float uTime; float gL, gR;\n${NOISE}
  // a figure of seven strokes with gaps, as a stencil leaves them; about 1 wide, 1.4 high, its middle at 0
  float digit(vec2 p, float n, float f){ int i = int(n + .5), b = i == 1 ? 6 : i == 2 ? 91 : i == 3 ? 79 : i == 4 ? 102 : i == 5 ? 109 : i == 6 ? 125 : i == 7 ? 7 : i == 8 ? 127 : i == 9 ? 111 : 63; float o = 0.;
    for (int s = 0; s < 7; s++) { if ((b >> s & 1) == 0) continue; vec2 c = s == 0 ? vec2(0., .62) : s == 1 ? vec2(.36, .31) : s == 2 ? vec2(.36, -.31) : s == 3 ? vec2(0., -.62) : s == 4 ? vec2(-.36, -.31) : s == 5 ? vec2(-.36, .31) : vec2(0.), h = s == 0 || s == 3 || s == 6 ? vec2(.25, .075) : vec2(.075, .25), d = abs(p - c) - h; o = max(o, 1. - smoothstep(-f*.5, f*.5, max(d.x, d.y))); } return o; }`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        float kd = floor(vFx.w + .5), up = normalize(vG).y; vec2 fu = fwidth(vU); float fm = max(fu.x, fu.y) + 1e-5; vec2 wp = vP.xz + vP.y*.37; float fp = length(fwidth(wp)); gL = vFx.x; gR = 0.; vec3 dc = diffuseColor.rgb; const vec3 OCH = vec3(.50,.20,.030), INK = vec3(.80,.77,.70);
        if (kd == 1. || kd == 12.) { // concrete: poured in slabs, their seams, the holes of the forms, streaks
          vec2 cell = up > .7 ? vec2(5.) : vec2(4.2, 3.1), id = floor(vU/cell + .5), q = rep2(vU + cell*.5, cell); float seam = max(ln(q.x, .035, fu.x), ln(q.y, .035, fu.y)), vis = clamp(2. - fm*1.2, 0., 1.); if (kd == 12.) seam = vis = 0.;
          dc *= 1. + (bh(id + floor(dc.r*90.)) - .5)*.13*vis; dc *= 1. - seam*.36; if (up < .7) { vec2 h = rep2(vU, cell*.5); dc *= 1. - .3*(1. - smoothstep(.05, .05 + fm, length(h)))*clamp(1.4 - fm*6., 0., 1.)*step(kd, 1.);
          dc *= 1. - .2*smoothstep(.45, .85, bn(vec2(vU.x*1.7, vP.y*.13)))*clamp(1.5 - fu.x*1.7, 0., 1.); }
          dc *= .86 + .28*bf(wp*.35, fp*.35); if (kd == 12.) dc = mix(dc*1.05, vec3(.075), digit(vU, vFx.z, fm)*.9);
        } else if (kd == 2.) { // armour: plates of several sizes, each a little different, a light edge under each seam; some are hatches, some have slats
          float row = floor(vU.y/2.6); vec2 g = vec2(vU.x + bh(vec2(row, 3.))*3.6, vU.y), id = vec2(floor(g.x/3.6), row), s = vec2(3.6, 2.6), q = vec2(g.x - id.x*3.6, g.y - row*2.6); float h = bh(id + 17.); if (h < .34) { float t = step(1.8, q.x); id.x += t*.5; q.x -= t*1.8; s.x = 1.8; } else if (h > .74) { float t = step(1.3, q.y); id.y += t*.5; q.y -= t*1.3; s.y = 1.3; }
          vec2 e = min(q, s - q); float d = min(e.x, e.y), vis = clamp(1.7 - fm*1.3, 0., 1.), w = bh(id*7.3 + 2.); dc *= 1. + (w - .5)*.26*vis; dc *= 1. - .55*ln(d, .028, fm); dc *= 1. + .22*ln(s.y - q.y - .085, .03, fu.y)*clamp(1.4 - fm*4., 0., 1.); gR = (w - .5)*.18*vis;
          float in2 = clamp(1.5 - fm*4., 0., 1.); if (w > .84) dc *= 1. - .4*ln(d - .32, .02, fm)*in2; else if (w < .1) dc *= mix(1., .45 + .55*alt(q.y, .1, fu.y), step(.4, d)*in2);
          dc *= .88 + .24*bf(wp*.4, fp*.4); if (up < .6) dc *= 1. - .16*smoothstep(.5, .85, bn(vec2(vU.x*2.1, vP.y*.12 + 4.)))*clamp(1.5 - fu.x*2., 0., 1.); }
        else if (kd == 3.) { // a pad: slabs, thin lines, corners, its number, black in the middle
          float S = vFx.x, f = fm; vec2 a = abs(vU); gL = 0.; vec2 cell = vec2(5.), id = floor(vU/cell + .5), q = rep2(vU + 2.5, cell); dc *= 1. + (bh(id) - .5)*.14; dc *= 1. - .4*max(ln(q.x, .04, f), ln(q.y, .04, f)); dc *= .84 + .32*bf(vU*.4, f*.4);
          float r = length(vU), wear = 1. - .6*smoothstep(.6, .8, bf(vU*.7 + 5., f*.7)), D = S - max(max(a.x, a.y), (a.x + a.y - S*2. + 6.)*.7071 + S), m = ln(D - 1., .16, f); m = max(m, ln(r - 7.2, .15, f)*step(.12, abs(fract(atan(vU.y, vU.x)/1.5708 + .5) - .5)));
          m = max(m, max(ln(vU.x, .16, f)*step(9., a.y)*step(a.y, 13.), ln(vU.y, .16, f)*step(9., a.x)*step(a.x, 13.))); m = max(m, digit((vU - vec2(-8.4, 8.6))/vec2(3.4, -3.4), vFx.z, f/3.4));
          dc = mix(dc, INK, m*wear*.85); dc = mix(dc, OCH, wear*.9*ln(D - .45, .16, f)); float n = bf(vU*.22 + 3., f*.22); dc = mix(dc, vec3(.035,.032,.03), .62*smoothstep(11., 1., r + (n - .5)*9.)); dc = mix(dc, vec3(.05,.045,.04), .3*smoothstep(.55, .8, n)); }
        else if (kd == 4.) { vec2 id = floor(vU/vec2(1.7, 1.2)); dc *= .8 + .5*bh(id); gL = step(1. - vFx.x, bh(id + 5.)); }
        else if (kd == 5.) gL *= smoothstep(.55, .95, sin(uTime*2.2 + vP.x*.07));
        else if (kd == 6.) { vec2 q = rep2(vU, vec2(.62)); float v = clamp(1.5 - fm*3., 0., 1.); dc *= 1. + .35*(bh(floor(vU/3.1 + .5)) - .5); dc *= 1. - .5*v*smoothstep(.2, .26, max(abs(q.x), abs(q.y))); dc *= 1. - .5*max(ln(rep(vU.x + 1.55, 3.1), .05, fu.x), ln(rep(vU.y + 1.55, 3.1), .05, fu.y)); }
        else if (kd == 8.) { // rock in layers of red, orange and yellow, as the desert's
          float w = bf(vP.xz*.16, fp*.16), y = vP.y + w*2.2 + vP.x*.03, fy = fwidth(y), L = bn(vec2(y*1.05, 3.)), t = bn(vec2(y*4.3, 9.)); dc = mix(vec3(.47,.075,.030), vec3(.66,.17,.05), smoothstep(.1, .35, L)); dc = mix(dc, vec3(.78,.37,.095), smoothstep(.35, .62, L)); dc = mix(dc, vec3(.84,.60,.31), smoothstep(.66, .85, L)); dc *= mix(1., .78 + .4*t, clamp(1.5 - fy*3., 0., 1.)); dc *= .74 + .52*bf(wp*.8 + vP.y*.6, fp*.9);
          dc = mix(dc, vec3(.69,.38,.15), .6*smoothstep(.75, .97, up)); dc *= mix(.6, 1., smoothstep(0., 1.6, vP.y)); }
        else if (kd == 10.) { dc = ${SAND}*(.78 + .3*bf(vP.xz*.5, fp*.5) + .16*bf(vP.xz*2.6 + vP.y, fp*2.6)); dc = mix(dc, dc*vec3(.8,.72,.68), smoothstep(.5, .7, bf(vP.xz*.13 + 5., fp*.13))); }
        else if (kd == 11.) { dc *= mix(1., .42 + .75*alt(vU.y, .17, fu.y), .9); dc *= 1. - .35*ln(rep(vU.x, 2.4), .05, fu.x); dc = mix(dc, vec3(.022,.020,.019), min(1., vFx.x*(.45 + .9*bf(vU*.45, fm*.45)))); gL = 0.; }
        // sand: blown against the foot of things and left lying on top of them
        if (kd != 3. && kd != 4. && kd != 5. && kd != 8. && kd != 10. && vFx.x < .05) { float n = bf(wp*.5, fp*.5), low = smoothstep(1.7, 0., abs(vP.y) + (n - .5)*2.6)*.55; low = max(low, smoothstep(.75, .95, up)*smoothstep(.52, .76, bf(vP.xz*.11, fp*.11))*.5*step(.5, kd)); dc = mix(dc, ${SAND}*(.85 + n*.3), low); }
        diffuseColor.rgb = dc;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(vFx.y + gR, .05, 1.);").replace("#include <metalnessmap_fragment>", "float metalnessFactor = kd == 3. || kd == 12. ? 0. : vFx.z;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += kd == 4. ? vec3(.16, .62, .72)*gL : diffuseColor.rgb*gL*(vFx.x < 1. ? vec3(1.29, 1.45, 1.65) : vec3(1.));")
      // panes show the sky
      .replace("#include <opaque_fragment>", "if (kd == 4.) { vec3 v = normalize(vViewPosition), R = reflect(-v, normal); float y = dot(R, normalize((viewMatrix*vec4(0., 1., 0., 0.)).xyz)), F = .07 + .8*pow(1. - clamp(dot(normal, v), 0., 1.), 4.); outgoingLight += mix(mix(vec3(.62,.46,.30), vec3(.72,.70,.66), smoothstep(-.12, .04, y)), vec3(.13,.28,.55), smoothstep(.02, .7, y))*F; }\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "base-solid-v4"; return m;
}

function flat(): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aG; varying vec2 vK, vU; varying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvK = aG; vU = uv; vP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vK, vU; varying vec3 vP;\n${NOISE}`).replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
      float fp = length(fwidth(vP.xz)), n = bf(vP.xz*.22, fp*.22), n2 = bf(vP.xz*1.3 + 40., fp*1.3), a = diffuseColor.a; vec2 fu = fwidth(vU);
      if (abs(vP.z - ${TRENCH.z.toFixed(1)}) < ${(TRENCH.w / 2 + 6).toFixed(1)} && vP.x > ${(TRENCH.x0 - 1.5).toFixed(1)} && vP.x < ${(TRENCH.x1 + 1.5).toFixed(1)}) discard; // the trench is open
      if (vK.x > 0.) { a = smoothstep(.5 - .22, .5 + .22, a + ((n*.65 + n2*.35) - .5)*vK.x*2.4*(1. - abs(a*2. - 1.)*.55))*min(1., a*1.6 + .1)*step(.001, a); if (vK.y < 3.5) diffuseColor.rgb *= .78 + .3*n2 + .16*n; }
      if (vK.y > 3.5) a = diffuseColor.a*(.35 + 1.3*n);
      else if (vK.y > 2.5) { diffuseColor.rgb *= .72 + .6*bn(vP.xz*.31 + 9.); diffuseColor.rgb = mix(diffuseColor.rgb, ${SAND}, smoothstep(.62, .8, n)*.5); } // tufts, bare spots
      else if (vK.y > 1.5) { float t = abs(abs(vU.x) - 1.5); diffuseColor.rgb *= 1. - .2*(1. - smoothstep(.25, .7, t)); diffuseColor.rgb = mix(diffuseColor.rgb, ${SAND}, .45*smoothstep(.45, .7, n)); }
      else if (vK.y > .5) { diffuseColor.rgb *= 1. + (bh(floor(vU/6. + .5)) - .5)*.13; diffuseColor.rgb *= 1. - .34*max(ln(rep(vU.x + 3., 6.), .05, fu.x), ln(rep(vU.y + 3., 6.), .05, fu.y)); diffuseColor.rgb *= 1. - .22*smoothstep(.55, .75, bf(vP.xz*.17 + 30., fp*.17)); diffuseColor.rgb = mix(diffuseColor.rgb, ${SAND}, .42*smoothstep(.55, .8, bf(vP.xz*.08, fp*.08))); }
      diffuseColor.a = a;`);
  };
  m.customProgramCacheKey = () => "base-flat-v4"; return m;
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

/** Points that face the eye. x, y, z, kind, size each. Kind 0: red lamps that blink, never smaller than a few pixels; 1: mist at the foot of the fall; 2: white lamps; 3: steam that rises. */
function sparks(l: number[], time: THREE.IUniform<number>): THREE.Points {
  const g = new THREE.BufferGeometry(), n = l.length / 5, p = new Float32Array(n * 3), a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p.set(l.slice(i * 5, i * 5 + 3), i * 3); a.set(l.slice(i * 5 + 3, i * 5 + 5), i * 2); }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("aB", new THREE.BufferAttribute(a, 2)); g.computeBoundingSphere();
  return new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uTime: time }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec2 aB; uniform float uTime; varying float vI, vM; void main(){ vec3 o = position; vM = aB.x; float ph = 0.;
      if (vM > 2.5) { ph = fract(uTime*.07 + position.x*3.7 + position.z*1.9); o += vec3(ph*ph*14., ph*34., -ph*ph*9.); } else if (vM > .5 && vM < 1.5) { ph = fract(uTime*.35 + position.x*3.7 + position.z*1.9); o += vec3(ph*2.6, ph*2.2, (fract(position.z*7.3) - .5)*ph*3.); }
      vec4 p = modelViewMatrix*vec4(o, 1.); p.xyz *= 1. - 1.2/max(length(p.xyz), 3.); gl_Position = projectionMatrix*p; float s = aB.y*2600./-p.z;
      if (vM > 2.5) { gl_PointSize = min(s*(.5 + ph)*.55, 500.); vI = .30*smoothstep(0., .15, ph)*(1. - ph)*(1. - ph); }
      else if (vM > 1.5) { gl_PointSize = clamp(s, 3., 50.); vI = .8*clamp(1. + p.z/1200., .1, 1.); }
      else if (vM > .5) { gl_PointSize = min(s*(.5 + ph)*.36, 400.); vI = .34*sin(ph*3.14); } else { gl_PointSize = clamp(s, 5., 60.); vI = smoothstep(.55, .95, sin(uTime*2.2 + position.x*.07))*clamp(1.25 + p.z/2600., .15, 1.); } }`,
    fragmentShader: "varying float vI, vM; void main(){ float r = length(gl_PointCoord - .5)*2., k = max(0., 1. - r); if (vM > 2.5 || (vM > .5 && vM < 1.5)) { float a = k*k*(3. - 2.*k)*vI; gl_FragColor = vec4(vec3(.95, .95, .94)*a, a); } else gl_FragColor = vec4((vM > 1.5 ? vec3(.82, .95, 1.) : vec3(1., .26, .12))*(k*k*.55 + (1. - smoothstep(.1, .35, r))*1.2)*vI, 0.); }" }));
}

const cut = (v: number) => v - Math.floor(v);
let crown: { geo: THREE.BufferGeometry[]; mat: THREE.Material } | undefined;
/** Palms where you want them (two shapes, one draw call each; about 220 triangles a palm). s 1: 10 m high; their tint is a little different each. */
export function palms(at: { x: number; y: number; z: number; s: number; yaw: number }[]): THREE.InstancedMesh[] {
  crown ??= { geo: [palm(3, 10, 1.1), palm(8, 12, -2.1)], mat: leafy(0.0016) }; const half = [0, 1].map((k) => at.filter((_, i) => (cut(Math.sin(i * 12.99 + 1) * 437.58) < 0.55 ? 0 : 1) === k)), C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  return half.flatMap((l, k) => { if (!l.length) return []; const q = new THREE.InstancedMesh(crown!.geo[k], crown!.mat, l.length); l.forEach((p, i) => { const h = cut(Math.sin(p.x * 3.7 + p.z * 1.3) * 91.7), t = 0.85 + h * 0.3; q.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, p.y, p.z), Q.setFromEuler(E.set((h - 0.5) * 0.14, p.yaw, (cut(h * 7.7) - 0.5) * 0.14, "YXZ")), new THREE.Vector3(p.s, p.s, p.s))); q.setColorAt(i, C.setRGB(t * (0.95 + cut(h * 3.3) * 0.25), t, t * 0.9)); }); q.castShadow = q.receiveShadow = true; q.computeBoundingSphere(); return [q]; });
}

/** The base, a part at a time: it stops after each, a few milliseconds of work apart. */
export function* buildBase(): Generator<void, { group: THREE.Group; update(sec: number): void }> {
  const group = new THREE.Group(), add = <T extends THREE.Object3D>(o: T, cast = true, order = 0) => { o.castShadow = cast; o.receiveShadow = true; o.renderOrder = order; group.add(o); return o; }, sm = solid(clock), lights: number[] = [];
  for (const p of PARTS) { add(new THREE.Mesh(p(lights), sm)); yield; }
  const dish = add(new THREE.Mesh(searchParts(), sm)), guns = add(new THREE.InstancedMesh(gunParts(), sm, GUNS.length)), M = new THREE.Matrix4(); dish.position.set(SEARCH.x, SEARCH.y, SEARCH.z); guns.frustumCulled = false; yield;
  add(new THREE.Mesh(ground(), flat()), false, -2); yield;
  add(new THREE.Mesh(water(), waterMaterial({ feet: [FOOT], trees: { ...POND, rx: 33, rz: 25 } })), false, -1); add(new THREE.Mesh(falls(), fallMaterial()), false, 1);
  // palms in clumps around the lagoon, some on the rock, a few where people live
  const r = rng(41), P: { x: number; y: number; z: number; s: number; yaw: number }[] = [], trees: [number, number][] = [], set = (x: number, z: number, h: number, y = -0.1) => { trees.push([x, z]); P.push({ x, y, z, s: h / 10, yaw: r() * 6.283 }); };
  for (const [a, n, far] of [[0.45, 3, 4], [0.95, 6, 6], [1.5, 5, 12], [2.05, 6, 6], [2.5, 4, 10], [3.75, 5, 14], [4.1, 4, 6], [4.45, 4, 9], [4.8, 4, 5], [5.4, 4, 5], [1.2, 4, 17], [1.9, 4, 18]]) { const c = shore(a, 1, far); for (let i = 0, t = 0; i < n && t < 60; t++) { const q = r() * 6.283, d = 1 + Math.sqrt(r()) * (3 + n * 0.75), x = c[0] + Math.cos(q) * d * 1.3, z = c[1] + Math.sin(q) * d; if (dry(x, z) < 2 || taken(x, z) || trees.some(([p, s]) => Math.hypot(p - x, s - z) < 2.4)) continue; set(x, z, 8 + r() * 6); i++; } }
  for (const [x, z, h, y] of [[-84, -46, 8.5], [-124, -16, 9.5], [-84, -20, 9], [-125, -70, 10], [-124, 13, 9], [-145, 88, 8, 11], [-141.5, 85, 9, 11], [-147, 57, 8.5, 8], [-146, 74, 8, 17.2]]) set(x, z, h, y);
  group.add(...palms(P)); yield;
  // reeds at the water, grass and bushes under the palms and on the rock, a few thorns out in the sand
  const plants = (g: THREE.BufferGeometry, m: THREE.Material, l: THREE.Matrix4[], v: number) => { const q = add(new THREE.InstancedMesh(g, m, l.length)), c = new THREE.Color(); l.forEach((o, i) => { q.setMatrixAt(i, o); const k = 1 - v / 2 + r() * v; q.setColorAt(i, c.setRGB(k * (0.95 + r() * 0.25), k, k * 0.9)); }); q.computeBoundingSphere(); };
  const low = leafy(0.02), T: THREE.Matrix4[] = [], B: THREE.Matrix4[] = [], here = (x: number, z: number, s: number, y = 0) => at(x, y, z, r() * 6.28, 0, 0, s);
  for (let i = 0; i < 165; i++) { const a = r() * 6.283, reed = i < 70, [x, z] = shore(a, 1, reed ? -0.6 + r() * 2.2 : 4 + r() * r() * 22); if (taken(x, z) || (reed && Math.sin(a * 3 + 1) + Math.sin(a * 7) * 0.6 < 0.1)) continue; T.push(here(x, z, reed ? 1.3 + r() * 1.1 : 0.8 + r() * 0.9)); }
  for (let i = 0; i < 80; i++) { const [x, z] = i < 52 ? shore(r() * 6.283, 1, 5 + r() * 16) : trees[Math.floor(r() * (trees.length - 9))].map((v) => v + (r() - 0.5) * 5); if (taken(x, z) || dry(x, z) < 3) continue; B.push(here(x, z, 0.8 + r() * r() * 1.6)); }
  for (const [x, z, y, s] of [[-147, 68, 17.3, 1.4], [-143, 78, 17.2, 1.1], [-139, 64.6, 17.2, 1.2], [-139, 89, 11.4, 1.1], [-147, 84, 11.4, 1.3], [-143, 58, 8.3, 1.2], [-149, 54, 8.3, 1], [-135, 91, 4.4, 1]]) B.push(here(x, z, s, y));
  for (let i = 0; i < 60; i++) { const x = -205 + r() * 140, z = 24 + r() * 170; if (dry(x, z) > 20 && !taken(x, z)) (i % 3 ? T : B).push(here(x, z, 0.7 + r() * 0.7)); }
  plants(tuft(), low, T, 0.4); plants(bush(), low, B, 0.4);
  for (let i = 0; i < 18; i++) lights.push(FOOT.x - 1 + r() * 2, 0.3 + r() * 1.4, FOOT.z + (r() - 0.5) * 6, 1, 2 + r() * 1.6);
  const lamps = sparks(lights, clock); lamps.renderOrder = 3; group.add(lamps);
  return { group, update(sec) {
    tick(sec); dish.rotation.y = sec * 0.45;
    // the guns look out over the wall, slowly from side to side, and stop at each end
    GUNS.forEach(([x, z], i) => { const t = sec * 0.22 + i * 1.9, w = Math.sin(t) + 0.16 * Math.sin(3 * t); guns.setMatrixAt(i, M.makeRotationY(Math.atan2(x - 120, z) + 0.9 * w).setPosition(x, 3.2, z)); }); guns.instanceMatrix.needsUpdate = true;
  } };
}
/** All of it at once. */
export function createBase(): { group: THREE.Group; update(sec: number): void } { const g = buildBase(); for (;;) { const s = g.next(); if (s.done) return s.value; } }
