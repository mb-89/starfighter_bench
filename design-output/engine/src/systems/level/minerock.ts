// minerock.ts — the rock of the mine: the great asteroid from outside with its mouth, the shafts through it, and the cavern. All of it
// one skin without gaps, broken in facets, laid in the world (the carrier's frame) in stretches, so that only what is near is drawn.
// How wide the way is: sim/mission/mine.ts (room). The rock stands 11 m and more outside of that.
import * as THREE from "three";
import { frameAt } from "../../sim/mission/rail.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { CAVE, PLACE, SKIPS, tubeAt } from "../../sim/mission/mine.ts";
import { FOLDS, HOLES, NEST, SHOWS, SLAB, SLABS } from "../../sim/mission/deep.ts";
import { bake, type Lamp } from "./minelight.ts";
import { f, grownAt, noise, ringNoise, smooth, world, type V } from "./mineplace.ts";

const A = MINE.at;
/** How far out the rock begins from the middle of the way, over the room there is: half as wide, half as high. */
export const skin = (s: number): [number, number, number] => { const [w, lo, hi] = tubeAt(s); return [w + 11, (hi - lo) / 2 + 11, (hi + lo) / 2]; };
/** A round box: out to where, in the direction q. */
export const outline = (q: number, W: number, H: number): [number, number] => { const c = Math.cos(q), n = Math.sin(q), k = 1 / (Math.abs(c / W) ** 3.4 + Math.abs(n / H) ** 3.4) ** (1 / 3.4); return [c * k, n * k]; };

/** How rough it is, and how clearly bored: by place. */
function kind(s: number): [number, number] {
  const near = (a: number, b: number, e = 40) => smooth(a - e, a, s) * (1 - smooth(b, b + e, s)), wide = near(2620, 2880), hall = near(3960, 4500), out = near(PLACE.shaft + 90, PLACE.exit + 90, 60), slabs = near(7900, 9200, 60), dark = near(9240, 10400, 60), deep = near(10480, NEST.at, 60), bored = 1 - Math.max(wide, hall, out * 0.75, slabs * 0.7, dark, deep);
  return [3 + 13 * wide + 24 * hall + 8 * out + 5 * slabs + 16 * dark + 6 * deep, 1.9 * bored];
}
/** One place of the shafts' skin: q round it. */
export function tube(s: number, q: number): V {
  const [W, H, cy] = skin(s), [x, y] = outline(q, W, H), p = world(s, x, cy + y), L = Math.hypot(x, y), [rough, bored] = kind(s), calm = 1 - Math.max(smooth(5270, 5296, s) * (1 - smooth(6418, 6446, s)), 1 - smooth(PLACE.mouth - 30, PLACE.mouth + 14, s) + smooth(PLACE.exit - 20, PLACE.exit, s) + smooth(NEST.at + 90, NEST.at + 118, s));
  let out = (noise(p[0] / 26, p[1] / 26, p[2] / 26) ** 1.5 * rough * 1.5 + noise(p[0] / 9 + 7, p[1] / 9, p[2] / 9) * (1.6 + rough * 0.28) + bored * ((s / 12.5 + q * 0.16) % 1)) * calm;
  // where the skips come out of the side and go into it: holes, deep and dark
  for (const [S, , sy, , , ] of SKIPS) { const k = (1 - smooth(9, 13.5, Math.abs(s - S))) * (1 - smooth(7, 11, Math.abs(cy + y - sy))) * smooth(0.55, 0.8, Math.abs(x) / W); if (k > 0) out += 58 * k; }
  const k = (L + out) / L; return world(s, x * k, cy + y * k);
}

/** Triangles, and what every corner of them has: how much has grown over it, and how far along the way it is. */
export class Skin {
  private a: number[] = []; private g: number[] = []; /** for the corners to come */ grown = 0; s = 0;
  tri(a: V, b: V, c: V) { for (const p of [a, b, c]) { this.a.push(p[0], p[1], p[2]); this.g.push(this.grown, this.s); } }
  /** Seen from where a b c d goes round against the clock. */
  quad(a: V, b: V, c: V, d: V) { const l = (p: V, q: V) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (l(a, c) < l(b, d)) { this.tri(a, b, c); this.tri(a, c, d); } else { this.tri(a, b, d); this.tri(b, c, d); } }
  /** Sharp where the faces turn, smooth where they hardly do (rocks.ts does the same). own: only these lamps shine on it; more: is asked at every corner how much has grown there */
  done(own?: Lamp[], more?: (p: V) => number, flat = 0.955): THREE.BufferGeometry {
    const n = this.a.length / 3, pos = new Float32Array(this.a), nor = new Float32Array(n * 3), F = new Float32Array(n), at = new Map<string, number[]>(), key: string[] = [];
    for (let i = 0; i < n; i += 3) {
      const o = i * 3, ux = pos[o + 3] - pos[o], uy = pos[o + 4] - pos[o + 1], uz = pos[o + 5] - pos[o + 2], vx = pos[o + 6] - pos[o], vy = pos[o + 7] - pos[o + 1], vz = pos[o + 8] - pos[o + 2]; F[i] = uy * vz - uz * vy; F[i + 1] = uz * vx - ux * vz; F[i + 2] = ux * vy - uy * vx;
      for (let j = 0; j < 3; j++) { const q = o + j * 3, k = `${Math.round(pos[q] * 100)},${Math.round(pos[q + 1] * 100)},${Math.round(pos[q + 2] * 100)}`; key.push(k); const l = at.get(k); if (l) l.push(i); else at.set(k, [i]); }
    }
    for (let i = 0; i < n; i++) { const t0 = i - (i % 3), x = F[t0], y = F[t0 + 1], z = F[t0 + 2], L = Math.hypot(x, y, z) || 1; let sx = 0, sy = 0, sz = 0; for (const t of at.get(key[i])!) { const a = F[t], b = F[t + 1], c = F[t + 2]; if (a * x + b * y + c * z > flat * L * Math.hypot(a, b, c)) { sx += a; sy += b; sz += c; } } const l = Math.hypot(sx, sy, sz) || 1; nor[i * 3] = sx / l; nor[i * 3 + 1] = sy / l; nor[i * 3 + 2] = sz / l; }
    if (more) for (let i = 0; i < n; i++) this.g[i * 2] = more([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("grown", new THREE.BufferAttribute(new Float32Array(this.g), 2)); g.computeBoundingSphere(); return bake(g, [0, 0, 0], own);
  }
}
/** A stretch of it: there from the beginning as a mesh, its shape made when there is time for it, or when it is needed. */
export interface Piece { mesh: THREE.Mesh; from: number; to: number; make?: () => THREE.BufferGeometry }
export function need(p: Piece) { if (p.make) { const old = p.mesh.geometry; p.mesh.geometry = p.make(); old.dispose(); p.make = undefined; } }
export function piece(mat: THREE.Material, from: number, to: number, make: () => THREE.BufferGeometry): Piece { const g = new THREE.BufferGeometry(); for (const [k, n] of [["position", 3], ["normal", 3], ["grown", 2], ["bake", 3], ["color", 3], ["surf", 4], ["edge3", 3]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), n)); return { mesh: new THREE.Mesh(g, mat), from, to, make }; }

const ROUND = 40, STEP = 5.6, TAU = Math.PI * 2;
/** Cracks where they worked, that something looks out of: [s, angle]. One may miss them. */
const CRACKS: [number, number][] = [[2210, 0.4], [3075, 2.7], [3570, 4.1], [4712, 0.9], [4860, 3.6], [5215, 1.4]];
/** The shafts, from s0 to s1, in stretches. */
function shaft(s0: number, s1: number, mat: THREE.Material, out: Piece[], step = STEP, round = ROUND) {
  const n = Math.round((s1 - s0) / step), at = (j: number) => s0 + ((s1 - s0) * j) / n, each = 34, turn = (k: number, j: number) => ((k + (j % 2 ? 0.5 : 0)) / round) * TAU, ring = (j: number) => Array.from({ length: round }, (_, k) => tube(at(j), turn(k, j)));
  for (let j0 = 0; j0 < n; j0 += each) {
    const j1 = Math.min(n, j0 + each), cr = CRACKS.filter((c) => c[0] > at(j0) - 30 && c[0] < at(j1) + 30).map(([s, q]) => { const p = tube(s, q); return p; });
    out.push(piece(mat, at(j0), at(j1), () => {
      const S = new Skin(); let R = ring(j0); for (let j = j0 + 1; j <= j1; j++) {
        const Q = ring(j), odd = j % 2; S.s = at(j); S.grown = grownAt(at(j)); // each ring half a step round from the one before: triangles without a long straight line in them
        for (let k = 0; k < round; k++) { const l = (k + 1) % round; if (odd) { S.tri(R[k], R[l], Q[k]); S.tri(R[l], Q[l], Q[k]); } else { S.tri(R[k], R[l], Q[l]); S.tri(R[k], Q[l], Q[k]); } }
        R = Q;
      }
      return S.done(undefined, cr.length ? (p) => Math.max(...cr.map((c) => 0.42 * (1 - smooth(3, 15, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))))) : undefined);
    }));
  }
}
/** One stretch of the hall at the bottom, round its own beginning (x to the right, y up, −z on): the next one fits to it, for it is the same. */
export function hallPiece(mat: THREE.Material, own: Lamp[]): Piece {
  const L = NEST.period, n = 56, round = 46, [w, lo, hi] = tubeAt(NEST.at + 800), W = w + 12, H = (hi - lo) / 2 + 12, cy = (hi + lo) / 2;
  const at = (j: number, k: number): V => { const J = ((j % n) + n) % n, q = ((k + (j % 2 ? 0.5 : 0)) / round) * TAU, z = (J / n) * L, [x, y] = outline(q, W, H), big = ringNoise(x / 38, y / 38, (z / L) * 13, 13), fine = ringNoise(x / 13 + 7, y / 13, (z / L) * 38, 38), rib = Math.max(0, Math.cos((z / L) * TAU * 5)) ** 6, out = (big ** 1.4 * 30 + fine * 8 - rib * 7), r = Math.hypot(x, y), m = (r + out) / r; return [x * m, cy + y * m, (-j / n) * L]; };
  return piece(mat, 0, 0, () => { const S = new Skin(); for (let j = 1; j <= n; j++) { S.s = (j / n) * 340; S.grown = 0.3 * SHOWS; for (let k = 0; k < round; k++) { const a = at(j - 1, k), b = at(j - 1, k + 1), c = at(j, k), d = at(j, k + 1); if (j % 2) { S.tri(a, b, c); S.tri(b, d, c); } else { S.tri(a, b, d); S.tri(a, d, c); } } } return S.done(own); });
}
/** The slab that turns, round its own middle: two pieces of rock with the slot between them, `off` over the middle. Along the cut something has grown. */
export function slabShape(half: number, off: number, seed: number): THREE.BufferGeometry {
  const S = new Skin(), R = 52, T = SLAB.thick, step = 4.4; for (const side of [1, -1]) {
    const e = off + side * half, far = side * R, rows = Math.max(3, Math.round(Math.abs(far - e) / step)), cols = Math.round((2 * R) / step), P = (i: number, j: number, z: number): V => { const v = i / rows, y = e + (far - e) * v, x = -R + (j / cols) * 2 * R, edge = 1 - smooth(0, 0.16, v), n = noise(x / 11 + seed, y / 11, z + 3), n2 = noise(x / 5, y / 5 + seed, z); return [x, y + (1 - edge) * (n2 - 0.5) * 2, z * (T - 0.8 * edge * 2) + Math.sign(z) * (n * 5.5 + n2 * 2) * (1 - edge)]; };
    for (const z of [1, -1]) for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = P(i, j, z), b = P(i, j + 1, z), c = P(i + 1, j + 1, z), d = P(i + 1, j, z), [p, q] = [a, b]; void p; void q; if (side * z > 0) S.quad(a, b, c, d); else S.quad(b, a, d, c); }
    for (let j = 0; j < cols; j++) { const a = P(0, j, 1), b = P(0, j + 1, 1), c = P(0, j + 1, -1), d = P(0, j, -1); if (side > 0) S.quad(d, c, b, a); else S.quad(a, b, c, d); }
  }
  return S.done([], (p) => { const v = Math.min(Math.abs(p[1] - off - half), Math.abs(p[1] - off + half)); return 0.28 + 0.72 * (1 - smooth(1, 9, v)); });
}
/** The rock that ends the way, but for its three holes; z towards you. */
export function endWall(): THREE.BufferGeometry {
  const S = new Skin(), step = 2.6, X = 46, Y = 38, nx = Math.round((2 * X) / step), ny = Math.round((2 * Y) / step), at = (i: number, j: number): [V, number] => { let x = -X + i * step, y = -Y + j * step + 1, z = (noise(x / 17, y / 17, 5) ** 1.4 - 0.2) * 11 + noise(x / 6, y / 6, 9) * 3.4, near = 99; for (let h = 0; h < 3; h++) { const dx = x - HOLES.x[h], dy = y - HOLES.y[h], r = Math.hypot(dx, dy) || 0.01, d = r - HOLES.r; if (d < near) near = d; if (Math.abs(d) < step * 0.62) { x = HOLES.x[h] + (dx / r) * HOLES.r; y = HOLES.y[h] + (dy / r) * HOLES.r; near = 0; } } z *= smooth(0, 7, Math.max(0, near)); return [[x, y, z + 1.5 * Math.exp(-Math.abs(near - 1.5))], near]; };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], inn = q.filter((c) => c[1] < -0.01).length; if (inn === 4 || (inn > 0 && q.every((c) => c[1] <= 0.01))) continue; if (inn) { const p = q.filter((c) => c[1] >= -0.01); if (p.length === 3) S.tri(p[0][0], p[1][0], p[2][0]); continue; } S.quad(q[0][0], q[1][0], q[2][0], q[3][0]); }
  return S.done([], (p) => { let v = 99; for (let h = 0; h < 3; h++) v = Math.min(v, Math.hypot(p[0] - HOLES.x[h], p[1] - HOLES.y[h]) - HOLES.r); return 0.45 + 0.55 * (1 - smooth(0, 8, v)); });
}
void FOLDS; void SLABS;

/** The asteroid's outside, seen from where you come: rings round the mouth, wider and wider, over its bulge. */
export const GIANT = { r: 1500, n: 120 };
function outside(mat: THREE.Material): Piece { return piece(mat, -9999, PLACE.mouth, () => {
  const S = new Skin(), s0 = PLACE.mouth, [, , cy] = skin(s0), first: V[] = []; for (let k = 0; k < GIANT.n; k++) first.push(tube(s0, (k / GIANT.n) * TAU));
  frameAt(A + s0, f); const X = Math.cos(f.h), Z = -Math.sin(f.h), dx = -Math.sin(f.h), dz = -Math.cos(f.h), o: V = [f.x, cy, f.z];
  const at = (l: number, k: number): V => { // l: how far over the bulge from the mouth's middle
    const q = (k / GIANT.n) * TAU, a = l / GIANT.r, r = Math.sin(a) * GIANT.r, deep = (1 - Math.cos(a)) * GIANT.r, c = Math.cos(q), n = Math.sin(q), p: V = [o[0] + X * c * r + dx * deep, o[1] + n * r, o[2] + Z * c * r + dz * deep];
    const g = smooth(45, 260, l), big = (noise(p[0] / 520, p[1] / 520, p[2] / 520) - 0.5) * 760 * g + (noise(p[0] / 170 + 9, p[1] / 170, p[2] / 170) - 0.5) * 230 * g + (noise(p[0] / 48, p[1] / 48 + 3, p[2] / 48) - 0.5) * (10 + 50 * g) + (noise(p[0] / 15, p[1] / 15 + 5, p[2] / 15) - 0.5) * (6 + 10 * g);
    const cut = -Math.abs(noise(p[0] / 330 + 4, p[1] / 330, p[2] / 330 + 2) - 0.5) * 260 * g + 30 * g, h = big + cut, m = 1 - smooth(1500, 3200, l) * 0.3; // (pushed out and in along the bulge's own up)
    return [p[0] * 1 + (X * c * Math.sin(a) - dx * Math.cos(a)) * h * m, p[1] + n * Math.sin(a) * h * m, p[2] + (Z * c * Math.sin(a) - dz * Math.cos(a)) * h * m];
  };
  let R = first, l = 46; for (let j = 0; l < GIANT.r * 2.2; j++) { const Q = Array.from({ length: GIANT.n }, (_, k) => at(l, k + (j % 2 ? 0 : 0.5))); for (let k = 0; k < GIANT.n; k++) { const n = (k + 1) % GIANT.n; if (j % 2 === 0) { S.tri(R[k], Q[k], R[n]); S.tri(R[n], Q[k], Q[n]); } else { S.tri(R[k], Q[k], Q[n]); S.tri(R[k], Q[n], R[n]); } } R = Q; l += Math.max(9, l * 0.062); }
  return S.done(); });
}

/** The cavern's profile: how wide it is at a height; from the floor's middle to the roof's. */
const PROFILE: [number, number][] = (() => { const r = CAVE.r, o: [number, number][] = []; for (let i = 0; i <= 16; i++) o.push([(i / 16) * (r - 96), CAVE.floor]); for (const [x, y] of [[-94, -150], [-64, -146], [-62, -131], [-34, -127], [-32, -112], [-6, -108], [-2, -90], [0, -72], [2, -54], [3, -36], [3, -18], [3, 0], [3, 18], [2, 36], [0, 54], [0, 72], [0, 90], [-4, 108], [-12, 126], [-26, 143], [-44, 159], [-66, 174]]) o.push([r + x, y]); for (let i = 15; i >= 0; i--) { const x = (i / 16) * (r - 80); o.push([x, CAVE.top + 42 * (1 - (x / r) ** 2) - (i === 15 ? 12 : 0)]); } return o; })();
/** Where the cavern's skin is, on row j, at angle a (0: on along the way, to the right). */
function cave(j: number, a: number): V {
  const [r, y] = PROFILE[j], x = Math.sin(a) * r, z = Math.cos(a) * r, p = world(CAVE.d - A, 0, 0), q: V = [x, y, z], N = PROFILE.length, floor = y <= CAVE.floor + 1, roof = j > N - 17;
  const far = Math.hypot(x, y - 1), open = Math.abs(z) > CAVE.r * 0.9 ? smooth(40, 110, far) : 1; void p;
  const big = noise(x / 95 + 3, y / 95, z / 95), mid = noise(x / 34, y / 34 + 8, z / 34), fine = noise(x / 13, y / 13, z / 13 + 4);
  if (floor || roof) { const k = smooth(30, 90, r), up = (big ** 2 * 46 + mid * 20 + fine * 7) * (0.35 + 0.65 * k); q[1] += floor ? -up * 0.8 + 6 : up * 1.15 - (mid > 0.72 ? (mid - 0.72) * 90 : 0); return q; }
  const out = (big * big * 60 + mid * 20 + fine * 8) * open * smooth(-128, -96, y + (y > 0 ? 200 : 0)) + (y < -100 ? (mid * 9 + fine * 5) : 0), k = (r + out) / r; q[0] *= k; q[2] *= k; return q;
}
/** The hole the shafts come in by: half as wide, half as high as what is left out. */
const HOLE = [33, 29];
function cavern(mat: THREE.Material, out: Piece[]) {
  const N = 144, C = world(CAVE.d - A, 0, 0); frameAt(CAVE.d, f); const c = Math.cos(f.h), n = Math.sin(f.h), put = (p: V): V => [C[0] + p[0] * c - p[2] * n, p[1], C[2] - p[0] * n - p[2] * c]; // (x to the right, z on along the way)
  let G: V[][] | null = null; const grid = () => (G ??= PROFILE.map((_, j) => Array.from({ length: N }, (_, k) => cave(j, ((k + (j % 2 ? 0.5 : 0)) / N) * TAU))));
  for (let part = 0; part < 6; part++) out.push(piece(mat, CAVE.d - A - CAVE.r, CAVE.d - A + CAVE.r, () => { const S = new Skin(), G = grid(); for (let j = 1; j < G.length; j++) for (let k = (part * N) / 6; k < ((part + 1) * N) / 6; k++) {
    const l = (k + 1) % N, R = G[j - 1], Q = G[j], tris: [V, V, V][] = j % 2 ? [[R[k], R[l], Q[k]], [R[l], Q[l], Q[k]]] : [[R[k], R[l], Q[l]], [R[k], Q[l], Q[k]]];
    for (const t of tris) { const m = [0, 1, 2].map((i) => (t[0][i] + t[1][i] + t[2][i]) / 3); if (Math.abs(m[2]) > CAVE.r * 0.85 && Math.abs(m[0]) < HOLE[0] - 4 && Math.abs(m[1]) < HOLE[1] - 4) continue; S.tri(put(t[0]), put(t[1]), put(t[2])); } // (which way round: checked by looking at it from inside)
  } return S.done(); }));
}
/** wall: the shafts' stone, hall: the cavern's (its light goes out by itself). */
export function createRock(wall: THREE.Material, hall: THREE.Material) {
  const pieces: Piece[] = []; shaft(PLACE.mouth, 5302, wall, pieces); shaft(6418, NEST.at + 120, wall, pieces, 6.8, 36); shaft(PLACE.shaft - 60, PLACE.exit, wall, pieces); const cav: Piece[] = []; cavern(hall, cav); const giant = outside(wall);
  return { shafts: pieces, cavern: cav, giant };
}
