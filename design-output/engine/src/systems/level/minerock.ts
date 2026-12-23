// minerock.ts — the rock of the mine: the great asteroid from outside with its mouth, the shafts through it, and the cavern. All of it
// one skin without gaps, broken in facets, laid in the world (the carrier's frame) in stretches, so that only what is near is drawn.
// How wide the way is: sim/mission/mine.ts (room). The rock stands 11 m and more outside of that.
import * as THREE from "three";
import { frameAt } from "../../sim/mission/rail.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { CAVE, PLACE, SKIPS, tubeAt } from "../../sim/mission/mine.ts";
import { bake } from "./minelight.ts";
import { f, noise, smooth, world, type V } from "./mineplace.ts";

const A = MINE.at;
/** How far out the rock begins from the middle of the way, over the room there is: half as wide, half as high. */
export const skin = (s: number): [number, number, number] => { const [w, lo, hi] = tubeAt(s); return [w + 11, (hi - lo) / 2 + 11, (hi + lo) / 2]; };
/** A round box: out to where, in the direction q. */
export const outline = (q: number, W: number, H: number): [number, number] => { const c = Math.cos(q), n = Math.sin(q), k = 1 / (Math.abs(c / W) ** 3.4 + Math.abs(n / H) ** 3.4) ** (1 / 3.4); return [c * k, n * k]; };

/** How rough it is, and how clearly bored: by place. */
function kind(s: number): [number, number] {
  const near = (a: number, b: number, e = 40) => smooth(a - e, a, s) * (1 - smooth(b, b + e, s)), wide = near(2620, 2880), hall = near(3960, 4500), out = near(PLACE.shaft + 90, 8300, 60), bored = 1 - Math.max(wide, hall, out * 0.75);
  return [3 + 13 * wide + 24 * hall + 8 * out, 1.9 * bored];
}
/** One place of the shafts' skin: q round it. */
export function tube(s: number, q: number): V {
  const [W, H, cy] = skin(s), [x, y] = outline(q, W, H), p = world(s, x, cy + y), L = Math.hypot(x, y), [rough, bored] = kind(s), calm = 1 - Math.max(smooth(5270, 5296, s) * (1 - smooth(6418, 6446, s)), 1 - smooth(PLACE.mouth - 30, PLACE.mouth + 14, s) + smooth(PLACE.exit - 20, PLACE.exit, s));
  let out = (noise(p[0] / 26, p[1] / 26, p[2] / 26) ** 1.5 * rough * 1.5 + noise(p[0] / 9 + 7, p[1] / 9, p[2] / 9) * (1.6 + rough * 0.28) + bored * ((s / 12.5 + q * 0.16) % 1)) * calm;
  // where the skips come out of the side and go into it: holes, deep and dark
  for (const [S, , sy, , , ] of SKIPS) { const k = (1 - smooth(9, 13.5, Math.abs(s - S))) * (1 - smooth(7, 11, Math.abs(cy + y - sy))) * smooth(0.55, 0.8, Math.abs(x) / W); if (k > 0) out += 58 * k; }
  const k = (L + out) / L; return world(s, x * k, cy + y * k);
}

class Skin {
  private a: number[] = [];
  tri(a: V, b: V, c: V) { for (const p of [a, b, c]) this.a.push(p[0], p[1], p[2]); }
  /** Seen from where a b c d goes round against the clock. */
  quad(a: V, b: V, c: V, d: V) { const l = (p: V, q: V) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (l(a, c) < l(b, d)) { this.tri(a, b, c); this.tri(a, c, d); } else { this.tri(a, b, d); this.tri(b, c, d); } }
  /** Sharp where the faces turn, smooth where they hardly do (rocks.ts does the same). */
  done(mat: THREE.Material): Piece {
    const n = this.a.length / 3, pos = new Float32Array(this.a), nor = new Float32Array(n * 3), F: V[] = [], at = new Map<string, number[]>(), key: string[] = [];
    for (let i = 0; i < n; i += 3) {
      const p = (k: number): V => [pos[(i + k) * 3], pos[(i + k) * 3 + 1], pos[(i + k) * 3 + 2]], a = p(0), b = p(1), c = p(2), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], N: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], t = i / 3; F.push(N);
      for (const q of [a, b, c]) { const k = `${q[0].toFixed(2)},${q[1].toFixed(2)},${q[2].toFixed(2)}`; key.push(k); const l = at.get(k); if (l) l.push(t); else at.set(k, [t]); }
    }
    for (let i = 0; i < n; i++) { const N = F[(i / 3) | 0], L = Math.hypot(...N) || 1, s = [0, 0, 0]; for (const t of at.get(key[i])!) { const M = F[t], l = Math.hypot(...M) || 1; if ((M[0] * N[0] + M[1] * N[1] + M[2] * N[2]) / (L * l) > 0.955) { s[0] += M[0]; s[1] += M[1]; s[2] += M[2]; } } const l = Math.hypot(s[0], s[1], s[2]) || 1; nor[i * 3] = s[0] / l; nor[i * 3 + 1] = s[1] / l; nor[i * 3 + 2] = s[2] / l; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.computeBoundingSphere(); bake(g, [0, 0, 0]);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = false; m.castShadow = false; return { mesh: m, from: 0, to: 0 };
  }
}
export interface Piece { mesh: THREE.Mesh; from: number; to: number }

const ROUND = 40, STEP = 5.6, TAU = Math.PI * 2, angle = (k: number, j: number) => ((k + (j % 2 ? 0.5 : 0)) / ROUND) * TAU;
/** The shafts, from s0 to s1, in stretches. */
function shaft(s0: number, s1: number, mat: THREE.Material, out: Piece[]) {
  const n = Math.round((s1 - s0) / STEP), at = (j: number) => s0 + ((s1 - s0) * j) / n, ring = (j: number) => Array.from({ length: ROUND }, (_, k) => tube(at(j), angle(k, j)));
  let R = ring(0), S = new Skin(), from = s0; for (let j = 1; j <= n; j++) {
    const Q = ring(j), odd = j % 2; // each ring half a step round from the one before: triangles without a long straight line in them
    for (let k = 0; k < ROUND; k++) { const l = (k + 1) % ROUND; if (odd) { S.tri(R[k], R[l], Q[k]); S.tri(R[l], Q[l], Q[k]); } else { S.tri(R[k], R[l], Q[l]); S.tri(R[k], Q[l], Q[k]); } }
    R = Q; if (j % 34 === 0 || j === n) { const p = S.done(mat); p.from = from; p.to = at(j); out.push(p); S = new Skin(); from = at(j); }
  }
}

/** The asteroid's outside, seen from where you come: rings round the mouth, wider and wider, over its bulge. */
export const GIANT = { r: 1500, n: 120 };
function outside(mat: THREE.Material): Piece {
  const S = new Skin(), s0 = PLACE.mouth, [, , cy] = skin(s0), first: V[] = []; for (let k = 0; k < GIANT.n; k++) first.push(tube(s0, (k / GIANT.n) * TAU));
  frameAt(A + s0, f); const X = Math.cos(f.h), Z = -Math.sin(f.h), dx = -Math.sin(f.h), dz = -Math.cos(f.h), o: V = [f.x, cy, f.z];
  const at = (l: number, k: number): V => { // l: how far over the bulge from the mouth's middle
    const q = (k / GIANT.n) * TAU, a = l / GIANT.r, r = Math.sin(a) * GIANT.r, deep = (1 - Math.cos(a)) * GIANT.r, c = Math.cos(q), n = Math.sin(q), p: V = [o[0] + X * c * r + dx * deep, o[1] + n * r, o[2] + Z * c * r + dz * deep];
    const g = smooth(45, 260, l), big = (noise(p[0] / 520, p[1] / 520, p[2] / 520) - 0.5) * 760 * g + (noise(p[0] / 170 + 9, p[1] / 170, p[2] / 170) - 0.5) * 230 * g + (noise(p[0] / 48, p[1] / 48 + 3, p[2] / 48) - 0.5) * (10 + 50 * g) + (noise(p[0] / 15, p[1] / 15 + 5, p[2] / 15) - 0.5) * (6 + 10 * g);
    const cut = -Math.abs(noise(p[0] / 330 + 4, p[1] / 330, p[2] / 330 + 2) - 0.5) * 260 * g + 30 * g, h = big + cut, m = 1 - smooth(1500, 3200, l) * 0.3; // (pushed out and in along the bulge's own up)
    return [p[0] * 1 + (X * c * Math.sin(a) - dx * Math.cos(a)) * h * m, p[1] + n * Math.sin(a) * h * m, p[2] + (Z * c * Math.sin(a) - dz * Math.cos(a)) * h * m];
  };
  let R = first, l = 46; for (let j = 0; l < GIANT.r * 2.2; j++) { const Q = Array.from({ length: GIANT.n }, (_, k) => at(l, k + (j % 2 ? 0 : 0.5))); for (let k = 0; k < GIANT.n; k++) { const n = (k + 1) % GIANT.n; if (j % 2 === 0) { S.tri(R[k], Q[k], R[n]); S.tri(R[n], Q[k], Q[n]); } else { S.tri(R[k], Q[k], Q[n]); S.tri(R[k], Q[n], R[n]); } } R = Q; l += Math.max(9, l * 0.062); }
  const p = S.done(mat); p.from = -9999; p.to = s0; return p;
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
  const G = PROFILE.map((_, j) => Array.from({ length: N }, (_, k) => cave(j, ((k + (j % 2 ? 0.5 : 0)) / N) * TAU)));
  for (let part = 0; part < 6; part++) { const S = new Skin(); for (let j = 1; j < G.length; j++) for (let k = (part * N) / 6; k < ((part + 1) * N) / 6; k++) {
    const l = (k + 1) % N, R = G[j - 1], Q = G[j], tris: [V, V, V][] = j % 2 ? [[R[k], R[l], Q[k]], [R[l], Q[l], Q[k]]] : [[R[k], R[l], Q[l]], [R[k], Q[l], Q[k]]];
    for (const t of tris) { const m = [0, 1, 2].map((i) => (t[0][i] + t[1][i] + t[2][i]) / 3); if (Math.abs(m[2]) > CAVE.r * 0.85 && Math.abs(m[0]) < HOLE[0] - 4 && Math.abs(m[1]) < HOLE[1] - 4) continue; S.tri(put(t[0]), put(t[1]), put(t[2])); } // (which way round: checked by looking at it from inside)
  } const p = S.done(mat); p.from = CAVE.d - A - CAVE.r; p.to = CAVE.d - A + CAVE.r; out.push(p); }
}
/** wall: the shafts' stone, hall: the cavern's (its light goes out by itself). */
export function createRock(wall: THREE.Material, hall: THREE.Material) {
  const pieces: Piece[] = []; shaft(PLACE.mouth, 5302, wall, pieces); shaft(6418, PLACE.exit, wall, pieces); const cav: Piece[] = []; cavern(hall, cav); const giant = outside(wall);
  return { shafts: pieces, cavern: cav, giant };
}
