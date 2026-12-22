// cavern.ts — the picture of the great cave under the eastern massif: the rock (cavernspace.ts has it as numbers), lakes, falling
// water, day through a slit, fungi as high as houses, crystals, glow-worms on the vault, and what is left of an old base. No sun
// reaches it: lamps, fungi and the slit give the light. It is worked out once per corner of the rock, and once more as a small
// map of light seen from above, which the haze, the water and the drifting spores read: so the air itself glows where there is
// light, and lakes carry its reflection, without one real light source. Everything in the desert's own frame: x east, y up, z south.
import * as THREE from "three";
import { rng } from "../../core/math.ts";
import { mobile } from "../../core/touch.ts";
import { bit } from "../../sim/mission/track.ts";
import { BOX, carve, clamp, ground, lakeBy, LAKES, mix, MOUTHS, n2, n3, ROADS, ROOMS, skin, SLIT, slitHalf, smooth, type Skin, type Space } from "./cavernspace.ts";
import type { Lamps } from "./trackkit.ts";
import { FALL, GLOW, MOTES, ROCK, SHEET, THING, U, WORMS } from "./cavernlook.ts";

type P3 = [number, number, number];
export interface Cavern { group: THREE.Group; update(sec: number, eye: THREE.Vector3): void }
const TAU = Math.PI * 2, CYAN = 0x54cfe4, GREEN = 0x8ef0a0, VIOLET = 0xb18cff, ICE = 0x9fdcff, DAY = 0xdcefff, AMBER = 0xffa63a;
const rgb = (hex: number): P3 => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

// ── where things are (from the plan alone, so that their light can be known before the rock is there) ──
interface Spot { x: number; y: number; z: number; h: number; hex: number; kind: "tower" | "bell" | "crystal" | "lantern"; seed: number; /** far from every road: made simpler */ far?: boolean }
interface Plan { spots: Spot[]; day: P3[]; falls: { x: number; z: number; dir: number; w: number }[] }
/** The nearest road's edge, and how high the road lies there. (z: the sim's) */
const roads = (() => { let l: number[] | null = null; return (x: number, z: number): [number, number] => { if (!l) { l = []; for (const [a, b] of ROADS) for (let s = a; s <= b + 60; s += 12) { const q = bit(s); l.push(q.x, q.z, q.w, q.y); } } let D = 1e9, y = 0; for (let i = 0; i < l.length; i += 4) { const d = Math.hypot(l[i] - x, l[i + 1] - z) - l[i + 2]; if (d < D) { D = d; y = l[i + 3]; } } return [D, y]; }; })();
/** How deep inside the halls a place is (1 in the middle of one, 0 at its wall). */
const deep = (x: number, z: number) => { let k = 0; for (const r of ROOMS) { const X = r.b[0] - r.a[0], Z = r.b[1] - r.a[1], t = clamp(((x - r.a[0]) * X + (z - r.a[1]) * Z) / (X * X + Z * Z)); k = Math.max(k, 1 - Math.hypot(x - r.a[0] - X * t, z - r.a[1] - Z * t) / r.R); } return k; };
const plan = (() => { let p: Plan | null = null; return (): Plan => {
  if (p) return p; const r = rng(90210), spots: Spot[] = [], day: P3[] = [], free = (x: number, z: number, R: number) => spots.every((q) => Math.hypot(q.x - x, q.z - z) > R);
  for (const [a, b] of ROADS) for (let s = a + 60; s < b - 20; s += 20) {
    const wood = s > 21470 && s < 22040, slit = s > SLIT.from - 60 && s < SLIT.to + 60; if (slit || r() > (wood ? 1 : 0.5 + 0.4 * n2(s / 160, 5))) continue;
    // in groups: one that stands out, smaller ones at its foot
    const q = bit(s), e = r() < 0.5 ? -1 : 1, u = e * (q.w + 15 + (wood ? 34 : 62) * r() ** 1.4), X = q.x + q.fz * u, Z = q.z - q.fx * u, tint = r(), hue = wood ? (tint < 0.4 ? VIOLET : CYAN) : tint < 0.62 ? CYAN : tint < 0.92 ? GREEN : VIOLET;
    for (let i = 0; i < (wood ? 4 : 2); i++) {
      const w = i ? 10 + 22 * r() : 0, A = r() * TAU, x = X + Math.cos(A) * w, z = Z + Math.sin(A) * w, y = ground(x, z), [D, R] = roads(x, z), lake = lakeBy(x, z)[0], stone = i > 0 && r() < (wood ? 0.45 : 0.16); if (D < 12 || deep(x, z) < 0.1 || lake > 45 || !free(x, z, 9)) continue;
      let h = (i ? 0.35 + 0.4 * r() : 0.85 + 0.45 * r()) * clamp(R - y + 26, 18, 96); if (D < 12 + h * 0.36) h = Math.min(h, R - y - 13); if (h < 8) continue; spots.push({ x, y, z, h: stone ? h * 0.7 : h, hex: stone ? (r() < 0.6 ? ICE : VIOLET) : hue, kind: stone ? "crystal" : r() < 0.7 ? "tower" : "bell", seed: r() * 100 });
    }
  }
  // and some far from any road, that the depth of the halls can be read
  for (let i = 0; i < 2600 && spots.length < 345; i++) { const x = mix(0, 2090, r()), z = mix(-2060, -480, r()), [D, R] = roads(x, z); if (D < 70 || deep(x, z) < 0.12 || lakeBy(x, z)[0] > 30 || !free(x, z, 40)) continue; const y = ground(x, z); spots.push({ x, y, z, h: (0.7 + 0.6 * r()) * clamp(R - y, 24, 62), hex: r() < 0.6 ? CYAN : r() < 0.6 ? GREEN : VIOLET, kind: r() < 0.8 ? "tower" : "bell", seed: r() * 100, far: true }); }
  // and great clusters of crystal that hang from the vault, so that the roof can be read too
  for (const [x, z, h, hex] of [[1760, -1090, 40, ICE], [1500, -930, 44, 0xffc890], [1290, -1075, 38, ICE], [1060, -1010, 46, VIOLET], [800, -960, 38, ICE], [520, -1050, 44, 0xffc890], [1990, -640, 34, ICE], [1850, -930, 42, VIOLET], [1960, -1330, 44, 0xffc890], [1930, -1720, 46, ICE], [830, -610, 38, 0xffc890], [120, -760, 38, ICE], [1500, -1720, 44, VIOLET], [1300, -1590, 36, ICE], [1640, -1960, 34, 0xffc890]]) spots.push({ x, z, h, hex, y: -132, kind: "lantern", seed: x % 97 });
  for (let s = SLIT.from + 25; s < SLIT.to; s += 36) { const q = bit(s); day.push([q.x, q.y, q.z]); }
  // water that falls: at the nave's far end, beside the slit, out of the hall's vault, about the great pillar
  const falls = [{ x: 1962, z: -2010, dir: 0, w: 46 }, { x: 1690, z: -1180, dir: 0, w: 22 }, { x: 1010, z: -1190, dir: 0, w: 16 }, { x: 690, z: -575, dir: 0.4, w: 20 }, { x: 60, z: -760, dir: Math.PI / 2, w: 20 }, { x: 1395, z: -1905, dir: 0.5, w: 24 }];
  for (const [s, e] of [[31010, 1], [31700, -1]]) { const q = bit(s), u = e * (q.w + 14); falls.push({ x: q.x + q.fz * u, z: q.z - q.fx * u, dir: Math.atan2(q.fz, q.fx), w: 13 }); }
  return (p = { spots, day, falls });
}; })();

/** The cave's own lights into the common list: before anybody works out what falls on his road or his masts. */
export function cavernLamps(l: Lamps): void {
  const { spots, day, falls } = plan();
  for (const q of spots) if (q.kind === "lantern") l.add([q.x, q.y - q.h * 1.15, -q.z], q.hex, 2.9, 215); else l.add([q.x, q.y + q.h * (q.kind === "crystal" ? 0.6 : 0.8), -q.z], q.hex, q.kind === "crystal" ? 1.1 : 1.0 + q.h / 60, 42 + q.h * 1.15);
  for (const [x, y, z] of day) { l.add([x, y + 175, -z], DAY, 1.7, 120); l.add([x, y + 95, -z], DAY, 1.15, 105); l.add([x, y + 22, -z], DAY, 0.95, 85); }
  for (const f of falls) for (const h of [18, 80, 150]) l.add([f.x, ground(f.x, f.z) + h, -f.z], 0xa8dcf0, f.w > 40 ? 3 : f.w / 22, f.w > 40 ? 230 : 74 + f.w);
  for (const k of LAKES) { const n = Math.max(1, Math.round(Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]) / 110)); for (let i = 0; i <= n; i++) l.add([mix(k.a[0], k.b[0], i / n), k.y + 4, -mix(k.a[1], k.b[1], i / n)], 0x1fa6b8, 0.45, 110); }
}

/** What the air is like at a place (in the group's own frame): for the ship, and for all that is drawn with three's own fog. */
export function cavernAir(eye: THREE.Vector3): { fog: P3; near: number; far: number; ambient: P3; ambientPower: number; sun: number; sunColor: P3; sunDir: P3 } {
  let d = 0; for (const [x, , z] of plan().day) d = Math.max(d, 1 - Math.hypot(eye.x - x, eye.z + z) / 130); d = smooth(0, 0.8, d);
  const wood = smooth(230, 90, Math.abs(eye.x - 1430) * 0.5 + Math.abs(eye.z - 700)) * 0.6, f = (a: P3, b: P3, t: number): P3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  return { fog: f(f([0.055, 0.15, 0.175], [0.10, 0.145, 0.22], wood), [0.21, 0.31, 0.35], d), near: 30, far: 1900, ambient: f([0.42, 0.72, 0.80], [0.72, 0.86, 0.95], d), ambientPower: 0.85 + 0.75 * d, sun: 0.25 + 1.9 * d, sunColor: f([0.55, 0.85, 0.90], [0.86, 0.95, 1], d), sunDir: [0.12, 0.985, 0.12] };
}

// ── a kit for what stands about ──
/** Collects corners with a normal, a colour and how much they glow; bakes the lamps' light into them. */
class Heap {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  add(p: P3, n: P3, c: P3, glow: number): number { this.pos.push(p[0], Math.min(p[1], -118.6), p[2]); this.nor.push(...n); this.col.push(c[0] * 255, c[1] * 255, c[2] * 255, clamp(glow / 3) * 255); return this.pos.length / 3 - 1; }
  mark(): [number, number] { return [this.pos.length, this.idx.length]; }
  /** Takes back what was added since if any of it stands where a road needs its room. */
  keep(S: Space, [p, i]: [number, number]): boolean { let ok = true; for (let q = p; q < this.pos.length && ok; q += 3) ok = S.road(this.pos[q], this.pos[q + 1], -this.pos[q + 2]) < -0.5; if (!ok) { this.pos.length = this.nor.length = p; this.col.length = (p / 3) * 4; this.idx.length = i; } return ok; }
  /** A flat face, corners in order round it, seen from the side `out` points to. */
  flat(q: P3[], c: P3, glow: number, out?: P3) { const [a, b, d] = q, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n: P3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const L = Math.hypot(...n) || 1, s = out && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? -1 : 1; n = [(n[0] / L) * s, (n[1] / L) * s, (n[2] / L) * s]; const o = q.map((p) => this.add(p, n, c, glow)); for (let i = 2; i < o.length; i++) s > 0 ? this.idx.push(o[0], o[i - 1], o[i]) : this.idx.push(o[0], o[i], o[i - 1]); }
  /** Rings of corners joined into a skin. turned: seen from the inside. */
  rings(rows: P3[][], mid: P3[], c: (j: number, i: number) => [P3, number], turned = false) {
    const M = rows[0].length, base = this.pos.length / 3; rows.forEach((row, j) => row.forEach((p, i) => { const a = rows[Math.max(0, j - 1)][i], b = rows[Math.min(rows.length - 1, j + 1)][i], d = row[(i + M - 1) % M], e = row[(i + 1) % M], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [e[0] - d[0], e[1] - d[1], e[2] - d[2]]; let n: P3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; let L = Math.hypot(...n); if (L < 1e-6) { n = [0, j ? 1 : -1, 0]; L = 1; } n = [n[0] / L, n[1] / L, n[2] / L]; if ((n[0] * (p[0] - mid[j][0]) + n[1] * (p[1] - mid[j][1]) + n[2] * (p[2] - mid[j][2]) < 0) !== turned) n = [-n[0], -n[1], -n[2]]; this.add(p, n, ...c(j, i)); }));
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < M; i++) { const a = base + j * M + i, b = base + j * M + ((i + 1) % M), d = a + M, e = b + M, N = this.nor, P = this.pos, u = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), w = [0, 1, 2].map((k) => P[d * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map((k) => P[e * 3 + k] - P[a * 3 + k]), s = (u[1] * v[2] - u[2] * v[1] + (v[1] * w[2] - v[2] * w[1])) * N[a * 3] + (u[2] * v[0] - u[0] * v[2] + (v[2] * w[0] - v[0] * w[2])) * N[a * 3 + 1] + (u[0] * v[1] - u[1] * v[0] + (v[0] * w[1] - v[1] * w[0])) * N[a * 3 + 2]; if (s > 0) this.idx.push(a, b, e, a, e, d); else this.idx.push(a, e, b, a, d, e); }
  }
  /** A beam with four sides. */
  beam(a: P3, b: P3, r: number, c: P3, glow = 0, r1 = r) {
    const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, up: P3 = Math.abs(d[1]) / L > 0.9 ? [1, 0, 0] : [0, 1, 0]; let s: P3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; const m = Math.hypot(...s); s = [s[0] / m, s[1] / m, s[2] / m]; const t: P3 = [(d[1] * s[2] - d[2] * s[1]) / L, (d[2] * s[0] - d[0] * s[2]) / L, (d[0] * s[1] - d[1] * s[0]) / L], at = (o: P3, k: number, R: number): P3 => { const A = (k + 0.5) * Math.PI * 0.5, C = Math.cos(A) * R * 1.414, D = Math.sin(A) * R * 1.414; return [o[0] + s[0] * C + t[0] * D, o[1] + s[1] * C + t[1] * D, o[2] + s[2] * C + t[2] * D]; };
    for (let k = 0; k < 4; k++) { const A = (k + 1) * Math.PI * 0.5; this.flat([at(a, k, r), at(a, k + 1, r), at(b, k + 1, r1), at(b, k, r1)], c, glow, [s[0] * Math.cos(A) + t[0] * Math.sin(A), s[1] * Math.cos(A) + t[1] * Math.sin(A), s[2] * Math.cos(A) + t[2] * Math.sin(A)]); }
  }
  *done(L: Lamps, S: Space): Generator<void, THREE.BufferGeometry> {
    const n = this.pos.length / 3, lit = new Uint8Array(n * 4), o = new Float32Array(6), P = this.pos, N = this.nor; for (let i = 0; i < n; i++) { if (i % 2500 === 2499) yield; L.on(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], o); for (let k = 0; k < 3; k++) lit[i * 4 + k] = Math.min(255, Math.sqrt(o[k] / 4) * 255); lit[i * 4 + 3] = shade(S, P[i * 3], P[i * 3 + 1], -P[i * 3 + 2], N[i * 3], N[i * 3 + 1], -N[i * 3 + 2]) * 255; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(Int8Array.from({ length: n * 4 }, (_, i) => (i % 4 < 3 ? N[(i >> 2) * 3 + (i % 4)] * 127 : 0)), 4, true)); g.setAttribute("aC", new THREE.BufferAttribute(Uint8Array.from(this.col), 4, true)); g.setAttribute("aL", new THREE.BufferAttribute(lit, 4, true)); g.setIndex(this.idx); g.computeBoundingSphere(); return g;
  }
}
/** How open it is before a surface (0 in a crack, 1 free): the sim's z. */
const shade = (S: Space, x: number, y: number, z: number, a: number, b: number, c: number) => { const f = (d: number) => clamp(S.at(x + a * d, y + b * d, z + c * d) / d); return 0.2 + 0.8 * clamp(0.45 * f(9) + 0.6 * f(24)); };

/** A fungus of the tall kind: a stem that leans and swells at its foot, one to three wide caps one under the other, light in the gills, threads that hang from the rim. */
function tower(k: Heap, q: Spot, small: boolean) {
  const r = rng(q.seed * 1000 + 7), M = small ? 8 : q.h > 34 ? 15 : 11, c = rgb(q.hex), stem: P3 = [0.30 + c[0] * 0.16, 0.40 + c[1] * 0.12, 0.42 + c[2] * 0.12], top: P3 = [0.10 + c[0] * 0.18, 0.17 + c[1] * 0.13, 0.22 + c[2] * 0.16], h = q.h, L = h * (0.10 + 0.16 * r()), A = r() * TAU, way = (t: number): P3 => [q.x + Math.cos(A) * L * t * t + Math.sin(t * 5 + q.seed) * h * 0.02, q.y - 5 + (h + 3) * t, -q.z + Math.sin(A) * L * t * t], r0 = h * 0.034 + 0.7;
  const rows: P3[][] = [], mid: P3[] = [], H = small ? 3 : 6; for (let j = 0; j <= H; j++) { const t = j / H, m = way(t), R = r0 * (1 + 1.6 * (1 - smooth(0, 0.3, t)) ** 2 + 0.9 * smooth(0.82, 1, t)); mid.push(m); rows.push(Array.from({ length: small ? 6 : 8 }, (_, i) => { const a = (i / (small ? 6 : 8)) * TAU, w = R * (1 + 0.16 * Math.sin(a * 3 + q.seed + t * 4)); return [m[0] + Math.cos(a) * w, m[1], m[2] + Math.sin(a) * w] as P3; })); }
  k.rings(rows, mid, (j) => [stem, 0.05 + 0.5 * smooth(0.6, 1, j / H)]);
  const caps = small ? 1 : 1 + Math.floor(r() * 2.6); for (let n = 0; n < caps; n++) {
    const t = 1 - n * (0.17 + 0.07 * r()), m = way(t), R = h * (0.27 + 0.10 * r()) * (1 - 0.24 * n) + 1.5, bulge = R * (0.30 + 0.24 * r()), tip = r() * TAU, slope = 0.10 + 0.16 * r(), ph = r() * 6, at = (a: number, e: number, y: number): P3 => { const w = R * e * (1 + 0.07 * Math.sin(a * 4 + ph) + 0.05 * Math.sin(a * 7 + ph * 2)); return [m[0] + Math.cos(a) * w, m[1] + y + Math.cos(a - tip) * w * slope, m[2] + Math.sin(a) * w]; }, ring = (e: number, y: number) => Array.from({ length: M }, (_, i) => at((i / M) * TAU, e, y));
    // over: a flat dome with a lip; under: gills, which are the lamp
    const over: [number, number][] = small ? [[0.02, 1], [0.6, 0.72], [1, -0.12]] : [[0.02, 1], [0.38, 0.9], [0.75, 0.5], [0.97, 0.05], [1, -0.16]], below: [number, number][] = [[1, -0.16], [0.80, 0.03], [0.5, 0.12], [0.14, -0.02]];
    k.rings(over.map(([e, y]) => ring(e, y * bulge)), over.map(() => [m[0], m[1] - bulge * 2, m[2]]), (j, i) => [j >= over.length - 2 ? [mix(top[0], c[0], 0.55), mix(top[1], c[1], 0.55), mix(top[2], c[2], 0.55)] : top, j >= over.length - 2 ? 0.95 : 0.12 + 0.3 * (j / over.length) + ((i * 7 + j * 3 + n) % 4 === 0 ? 0.5 : 0)]);
    k.rings(below.map(([e, y]) => ring(e, y * bulge)), below.map(() => [m[0], m[1] + bulge * 3, m[2]]), (j, i) => [j === 3 ? [mix(c[0], 1, 0.35), mix(c[1], 1, 0.35), mix(c[2], 1, 0.35)] : c, [1.0, i % 2 ? 0.35 : 0.8, i % 2 ? 0.6 : 0.95, 1.5][j]]);
    if (!small) for (let i = 0; i < 7; i++) { const a = r() * TAU, e = at(a, 0.93, -0.14 * bulge), l = R * (0.25 + 0.6 * r()), w = 0.12 + h * 0.003, C = -Math.sin(a) * w, D = Math.cos(a) * w, low: P3 = [e[0], e[1] - l, e[2]]; k.flat([[e[0] - C, e[1], e[2] - D], [e[0] + C, e[1], e[2] + D], low], c, 1.1, [Math.cos(a), 0, Math.sin(a)]); k.flat([[e[0] - C, e[1], e[2] - D], [e[0] + C, e[1], e[2] + D], low], c, 1.1, [-Math.cos(a), 0, -Math.sin(a)]); }
  }
}
/** The other kind: a crook with a long bell that hangs from it, lit from within. */
function bell(k: Heap, q: Spot) {
  const r = rng(q.seed * 1000 + 3), c = rgb(q.hex), h = q.h, A = r() * TAU, X = Math.cos(A), Z = Math.sin(A), R0 = h * 0.17, way = (t: number): P3 => { const a = Math.max(0, t - 0.62) / 0.38 * Math.PI * 0.82; return [q.x + X * (h * 0.05 * t + (1 - Math.cos(a)) * R0), q.y - 4 + h * 0.86 * Math.min(1, t / 0.62) + Math.sin(a) * R0, -q.z + Z * (h * 0.05 * t + (1 - Math.cos(a)) * R0)]; }, stem: P3 = [0.26, 0.40, 0.40];
  const rows: P3[][] = [], mid: P3[] = []; for (let j = 0; j <= 11; j++) { const t = j / 11, m = way(t), R = (h * 0.026 + 0.5) * (1.9 - 1.2 * t ** 0.5), f = way(Math.min(1, t + 0.02)), g = way(Math.max(0, t - 0.02)), d: P3 = [f[0] - g[0], f[1] - g[1], f[2] - g[2]], l = Math.hypot(...d), u: P3 = [-X * (d[1] / l), ((d[0] * X + d[2] * Z) / l), -Z * (d[1] / l)]; mid.push(m); rows.push(Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * TAU, C = Math.cos(a) * R, D = Math.sin(a) * R; return [m[0] + u[0] * C - Z * D, m[1] + u[1] * C, m[2] + u[2] * C + X * D] as P3; })); } k.rings(rows, mid, (j) => [stem, 0.05 + j * 0.03]);
  const e = way(1), l = h * 0.34, w = h * 0.15, M = 11, prof: [number, number][] = [[0.12, 0], [0.55, 0.10], [0.80, 0.34], [0.86, 0.68], [1.12, 1]], ring = (s: number, y: number) => Array.from({ length: M }, (_, i) => { const a = (i / M) * TAU; return [e[0] + Math.cos(a) * w * s, e[1] + 1 - y * l - (y === 1 && i % 2 ? w * 0.22 : 0), e[2] + Math.sin(a) * w * s] as P3; }), m = prof.map(([, y]) => [e[0], e[1] + 1 - y * l, e[2]] as P3);
  k.rings(prof.map(([s, y]) => ring(s, y)), m, (j) => [[c[0] * 0.55 + 0.1, c[1] * 0.55 + 0.1, c[2] * 0.6 + 0.1], [0.15, 0.25, 0.5, 0.8, 1.6][j]]); k.rings(prof.slice(1).map(([s, y]) => ring(s * 0.96, y)), m.slice(1), (j) => [c, [2.2, 1.8, 1.4, 1.2][j]], true); k.beam([e[0], e[1] - l * 0.2, e[2]], [e[0], e[1] - l * 1.25, e[2]], w * 0.07, c, 2.4, w * 0.16);
}
/** Crystals: a bunch of six-sided needles. n: the way they grow (three's frame). */
function needles(k: Heap, p: P3, n: P3, h: number, hex: number, seed: number, count = 6) {
  const r = rng(seed * 997 + 1), c = rgb(hex); for (let i = 0; i < count; i++) {
    const l = h * (i ? 0.3 + 0.55 * r() : 1), R = l * (0.07 + 0.04 * r()), s = i ? 1.1 : 0.35; let d: P3 = [n[0] + (r() - 0.5) * s, n[1] + (r() - 0.5) * s, n[2] + (r() - 0.5) * s]; const L = Math.hypot(...d); d = [d[0] / L, d[1] / L, d[2] / L]; let u: P3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; { const q = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = [u[0] - d[0] * q, u[1] - d[1] * q, u[2] - d[2] * q]; const m = Math.hypot(...u); u = [u[0] / m, u[1] / m, u[2] / m]; } const v: P3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], o: P3 = [p[0] + (r() - 0.5) * h * 0.34, p[1], p[2] + (r() - 0.5) * h * 0.34], at = (a: number, t: number, w: number): P3 => { const C = Math.cos(a) * R * w, D = Math.sin(a) * R * w; return [o[0] + d[0] * l * t + u[0] * C + v[0] * D, o[1] + d[1] * l * t + u[1] * C + v[1] * D, o[2] + d[2] * l * t + u[2] * C + v[2] * D]; }, tip = at(0, 1, 0);
    for (let j = 0; j < 6; j++) { const a = (j / 6) * TAU, b = ((j + 1) / 6) * TAU, m = (a + b) / 2, out: P3 = [u[0] * Math.cos(m) + v[0] * Math.sin(m), u[1] * Math.cos(m) + v[1] * Math.sin(m), u[2] * Math.cos(m) + v[2] * Math.sin(m)], g = 0.28 + 0.75 * r(); k.flat([at(a, -0.15, 0.8), at(b, -0.15, 0.8), at(b, 0.78, 1), at(a, 0.78, 1)], c, g, out); k.flat([at(a, 0.78, 1), at(b, 0.78, 1), tip], c, g + 0.5, out); }
  }
}

// ── what is left of a base ──
const RUST: P3 = [0.40, 0.27, 0.19], STEEL: P3 = [0.34, 0.38, 0.40], OLD: P3 = [0.50, 0.51, 0.48], SHUT: P3 = [0.22, 0.26, 0.28];
function ruins(k: Heap, S: Space, L: Lamps) {
  const r = rng(77), floor = (x: number, z: number) => { const t = S.cast(x, -300, z, 0, -1, 0, 120) ?? S.cast(x, -260, z, 0, -1, 0, 160); return t === null ? null : (S.at(x, -300, z) > 0 ? -300 : -260) - t; };
  // a row of pylons along the hall that once carried something: some lean, some have lost their heads
  let was: P3[] | null = null; for (let i = 0; i < 9; i++) {
    const x = 1640 - i * 132, z = -1071 - 8 * Math.sin(i * 0.9), y = floor(x, z), [D] = roads(x, z); if (y === null || D < 22) { was = null; continue; } const lean = i % 4 === 2 ? 0.28 : 0.03, h = i % 4 === 1 ? 58 : 104, up = (t: number): P3 => [x + lean * h * t, y - 3 + h * t, -z - lean * 0.6 * h * t], w = (t: number) => 7 * (1 - t) + 1.4, leg = (t: number, j: number): P3 => { const m = up(t); return [m[0] + (j & 1 ? 1 : -1) * w(t), m[1], m[2] + (j & 2 ? 1 : -1) * w(t)]; };
    for (let j = 0; j < 4; j++) k.beam(leg(0, j), leg(1, j), 0.62, RUST, 0, 0.36); for (let n = 0; n < 6; n++) for (const [p, q] of [[0, 1], [1, 3], [3, 2], [2, 0]]) { if (r() < 0.25) continue; k.beam(leg(n / 6, p), leg((n + 1) / 6, q), 0.3, RUST); if (n % 2) k.beam(leg(n / 6, p), leg(n / 6, q), 0.3, RUST); }
    if (h > 60) { const m = up(0.93), e: P3[] = [[m[0], m[1], m[2] - 17], [m[0], m[1], m[2] + 17]]; k.beam(e[0], e[1], 0.75, STEEL); k.beam(up(1), e[0], 0.18, STEEL); if (i % 4 !== 2) k.beam(up(1), e[1], 0.18, STEEL); if (was) for (const j of [0, 1]) { if ((i + j) % 3 === 0) continue; let o = was[j]; for (let n = 1; n <= 6; n++) { const t = n / 6, b: P3 = [mix(was[j][0], e[j][0], t), mix(was[j][1], e[j][1], t) - 15 * (1 - (2 * t - 1) ** 2), mix(was[j][2], e[j][2], t)]; k.beam(o, b, 0.17, SHUT); o = b; } } was = e; { const t = up(1.02); k.beam(up(1), [t[0], t[1] + 1.2, t[2]], 0.7, rgb(0xff5a30), 2.6); L.add([t[0], t[1] + 2, t[2]], 0xff5a30, 1.4, 60); } } else was = null;
  }
  // a dome, half of its panes gone, at the southern lake
  { const X = 1782, Z = -1585, y = (floor(X, Z) ?? -345) - 4, R = 52, at = (i: number, j: number): P3 => { const a = (i / 16) * TAU, b = (j / 6) * Math.PI * 0.47; return [X + Math.cos(a) * Math.cos(b) * R, y + 10 + Math.sin(b) * R * 0.86, -Z + Math.sin(a) * Math.cos(b) * R]; };
    for (let j = 0; j < 6; j++) for (let i = 0; i < 16; i++) { const gone = n2(i / 2.2, j / 1.7) > 0.05 && i % 16 > 2, a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); if (!(gone && n2(i / 1.3 + 4, j) > 0.35)) { k.beam(a, d, 0.55, STEEL); k.beam(a, b, 0.4, STEEL); } if (gone) { if ((i + j) % 4 === 0) k.beam(a, c, 0.22, RUST); continue; } const m: P3 = [(a[0] + c[0]) / 2 - X, 8, (a[2] + c[2]) / 2 + Z]; k.flat([a, b, c, d], OLD, 0, m); k.flat([a, b, c, d], SHUT, 0, [-m[0], -8, -m[2]]); }
    for (let i = 0; i < 16; i++) { const a = at(i, 0), b = at(i + 1, 0), o: P3 = [(a[0] + b[0]) / 2 - X, 0, (a[2] + b[2]) / 2 + Z]; k.flat([a, b, [b[0], y - 14, b[2]], [a[0], y - 14, a[2]]], OLD, 0, o); if (i % 5 === 1) k.flat([[mix(a[0], b[0], 0.3) + o[0] * 0.012, y + 6, mix(a[2], b[2], 0.3) + o[2] * 0.012], [mix(a[0], b[0], 0.7) + o[0] * 0.012, y + 6, mix(a[2], b[2], 0.7) + o[2] * 0.012], [mix(a[0], b[0], 0.7) + o[0] * 0.012, y + 8.5, mix(a[2], b[2], 0.7) + o[2] * 0.012], [mix(a[0], b[0], 0.3) + o[0] * 0.012, y + 8.5, mix(a[2], b[2], 0.3) + o[2] * 0.012]], rgb(AMBER), 1.8, o); }
    L.add([X, y + 22, -Z], AMBER, 2.2, 75); needles(k, [X + 8, y + 4, -Z], [0.1, 1, 0], 26, ICE, 5, 7); }
  // a hangar's door in the rock, one leaf pushed in
  { const x0 = 1990, z = -1395, y = -318, t = S.cast(x0, y + 20, z, 1, 0, 0, 260); if (t !== null) { const x = x0 + t - 2, q = (u: number, v: number, d = 0): P3 => [x + d, y + v, -z + u], W = 46, H = 44, out: P3 = [-1, 0, 0], slab = (u0: number, u1: number, v0: number, v1: number, d0: number, d1: number, c: P3) => { k.flat([q(u0, v0, d0), q(u1, v0, d0), q(u1, v1, d0), q(u0, v1, d0)], c, 0, out); k.flat([q(u0, v1, d0), q(u1, v1, d0), q(u1, v1, d1), q(u0, v1, d1)], c, 0, [0, 1, 0]); k.flat([q(u0, v0, d0), q(u1, v0, d0), q(u1, v0, d1), q(u0, v0, d1)], c, 0, [0, -1, 0]); k.flat([q(u0, v0, d0), q(u0, v1, d0), q(u0, v1, d1), q(u0, v0, d1)], c, 0, [0, 0, -1]); k.flat([q(u1, v0, d0), q(u1, v1, d0), q(u1, v1, d1), q(u1, v0, d1)], c, 0, [0, 0, 1]); };
    slab(-W - 9, -W, -40, H, -7, 40, OLD); slab(W, W + 9, -40, H, -7, 40, OLD); slab(-W - 9, W + 9, H, H + 9, -8, 40, OLD); slab(-W - 14, W + 14, -46, 0, -16, 40, OLD); for (let i = 0; i < 6; i++) if (i !== 3) slab(-W + (i * W) / 3 + 0.4, -W + ((i + 1) * W) / 3 - 0.4, i === 2 ? 9 : 0, H - (i === 4 ? 6 : 0), i === 4 ? 5 : 0, 7, i % 2 ? SHUT : STEEL); k.flat([q(-W, 0, 6), q(W, 0, 6), q(W, H, 6), q(-W, H, 6)], rgb(0xff9c4a), 0.55, out);
    for (const u of [-W + 4, W - 4]) { k.flat([q(u - 3, H + 3, -8.4), q(u + 3, H + 3, -8.4), q(u + 3, H + 5.5, -8.4), q(u - 3, H + 5.5, -8.4)], rgb(AMBER), 2, out); L.add(q(u, H - 4, -22), AMBER, 2, 70); } L.add(q(8, 14, -14), 0xff9c4a, 2.2, 80); } }
}
/** Round each mouth a frame of cast stone: it closes the gap between the tunnel's lining (34 wide, 30 high) and the raw rock. */
function frames(k: Heap, L: Lamps) {
  for (const { b, way } of MOUTHS) {
    const at = (u: number, h: number, d: number): P3 => [b.x + b.fz * u + b.fx * d * way, b.y + h + b.up * d * way, -(b.z - b.fx * u + b.fz * d * way)], ring = (w: number, h: number, low: number) => { const o: [number, number][] = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 - i / 14), c = Math.cos(a), s = Math.sin(a), q = 1 / (Math.abs(c) ** 3 + s ** 3) ** (1 / 3); o.push([c * q * w, s * q * h]); } o.push([w, low], [w * 0.4, low], [-w * 0.4, low], [-w, low]); return o; }, a = ring(34.6, 30.6, -3.2), m = ring(41, 37, -9), o = ring(74, Math.min(74, -121 - b.y), -44), f: P3 = [b.fx * way, 0, -b.fz * way];
    for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length, p = (r: [number, number][], n: number, d: number) => at(r[n][0], r[n][1], d), mid: P3 = [(a[i][0] + a[j][0]) / 2, (a[i][1] + a[j][1]) / 2, 0], inn: P3 = [-mid[0] * b.fz, 12 - mid[1], -mid[0] * b.fx]; k.flat([p(a, i, 5), p(a, j, 5), p(m, j, 5), p(m, i, 5)], OLD, 0, f); k.flat([p(a, i, -9), p(a, j, -9), p(a, j, 5), p(a, i, 5)], SHUT, 0, inn); k.flat([p(m, i, 5), p(m, j, 5), p(m, j, -4), p(m, i, -4)], OLD, 0, [-inn[0], -inn[1], -inn[2]]); k.flat([p(m, i, -4), p(m, j, -4), p(o, j, -7), p(o, i, -7)], STEEL, 0, f); if (i < 14 && i % 2 === 0) k.flat([0.3, 0.7, 0.7, 0.3].map((t, n) => { const e = n < 2 ? 0.35 : 0.6; return at(mix(mix(a[i][0], a[j][0], t), mix(m[i][0], m[j][0], t), e), mix(mix(a[i][1], a[j][1], t), mix(m[i][1], m[j][1], t), e), 5.2); }), rgb(AMBER), 2.4, f); }
    for (const u of [-30, 0, 30]) L.add(at(u, u ? 20 : 36, 14), AMBER, 1.9, 80);
  }
}

/** Hanging and standing stones: into the rock's own parts. */
function* spikes(S: Space, add: (x: number, z: number) => Skin): Generator<void, void> {
  const r = rng(515), N = mobile ? 450 : 800; let made = 0;
  for (let i = 0; i < N * 5 && made < N; i++) {
    if (i % 300 === 299) yield; const x = mix(BOX.x0 + 20, BOX.x1 - 20, r()), z = mix(BOX.z0 + 20, BOX.z1 - 20, r()), stand = r() < 0.3; if (n2(x / 60 + 40, z / 60) < (stand ? 0.05 : -0.12) || deep(x, z) < 0.06) continue; const y0 = S.at(x, -250, z) > 0 ? -250 : S.at(x, -300, z) > 0 ? -300 : 0; if (!y0) continue; const t = S.cast(x, y0, z, 0, stand ? -1 : 1, 0, 190); if (t === null) continue;
    let h = stand ? 6 + 30 * r() ** 2 : 7 + 48 * r() ** 2.4; const e = stand ? 1 : -1, y = y0 - e * t; if (y > -124.5) continue; while (h > 5 && (S.road(x, y + e * h * 0.6, z) > -9 || S.road(x, y + e * h, z) > -9)) h *= 0.7; if (h <= 5 || (stand && lakeBy(x, z)[0] > 20)) continue; made++;
    const k = add(x, z), M = h > 20 ? 6 : 5, H = h > 20 ? 4 : 2, R = (stand ? 0.20 : 0.115) * h + 1.1, base = k.pos.length / 3, sd = r() * 50, X = (r() - 0.5) * h * 0.12, Z = (r() - 0.5) * h * 0.12;
    for (let j = 0; j <= H; j++) { const q = j / H, w = R * (1 - q) ** (stand ? 0.85 : 1.25) * (1 + 0.25 * n2(sd, q * 5)) + (j === 0 ? R * 0.5 : 0) + 0.06; for (let m = 0; m < M; m++) { const a = (m / M) * TAU, C = Math.cos(a), D = Math.sin(a), g = w * (1 + 0.22 * n2(sd + m * 1.7, q * 3)); k.pos.push(x + X * q + C * g, y - e * 3 + e * (h + 3) * q, -z + Z * q + D * g); const s = e * 0.2; k.nor.push(C * 0.98, s, D * 0.98); } }
    for (let j = 0; j < H; j++) for (let m = 0; m < M; m++) { const a = base + j * M + m, b = base + j * M + ((m + 1) % M), c = a + M, d = b + M; if (stand) k.idx.push(a, c, b, b, c, d); else k.idx.push(a, b, c, b, d, c); }
  }
}

/** A small picture that can be laid side by side: slopes of chipped stone (r, g), its height (b), slow blotches (a). */
function* grain(): Generator<void, THREE.DataTexture> {
  const N = 512, I = N - 1, h = new Float32Array(N * N), w = new Float32Array(N * N);
  // broken faces: every point belongs to the nearest of some scattered seeds, each a face with its own tilt; between two there is a crack
  const chips = [[7, 0.62], [19, 0.30], [47, 0.13]].map(([K, amp], n) => { const r = rng(300 + n), s = Array.from({ length: K * K }, () => [r(), r(), (r() - 0.5) * 2.4, (r() - 0.5) * 2.4, r()]); return { K, amp, s }; });
  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) {
    const X = i / N, Y = j / N, u0 = per(X * 5, Y * 5, 5, 1) * 0.06, v0 = per(X * 5, Y * 5, 5, 2) * 0.06; let H = 0;
    for (const { K, amp, s } of chips) { const x = (X + u0) * K, y = (Y + v0) * K, a = Math.floor(x), b = Math.floor(y); let d = 9, e = 9, t = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = s[((((b + q) % K) + K) % K) * K + ((((a + p) % K) + K) % K)], dx = x - a - p - c[0], dy = y - b - q - c[1], D = dx * dx + dy * dy; if (D < d) { e = d; d = D; t = dx * c[2] * 0.4 + dy * c[3] * 0.4 + c[4]; } else if (D < e) e = D; } H += amp * (t - 0.30 * (1 - smooth(0, 0.10, Math.sqrt(e) - Math.sqrt(d)))); }
    h[j * N + i] = H + 0.05 * per(X * 96, Y * 96, 96, 4); w[j * N + i] = 0.5 + 0.38 * per(X * 4, Y * 4, 4, 9) + 0.24 * per(X * 9, Y * 9, 9, 10) + 0.12 * per(X * 23, Y * 23, 23, 11); } if (j % 8 === 7) yield; }
  const d = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, a = h[j * N + ((i + 1) & I)] - h[j * N + ((i + I) & I)], b = h[((j + 1) & I) * N + i] - h[((j + I) & I) * N + i]; d[o * 4] = clamp(0.5 + a * 3.4) * 255; d[o * 4 + 1] = clamp(0.5 + b * 3.4) * 255; d[o * 4 + 2] = clamp(h[o] * 0.78 + 0.12) * 255; d[o * 4 + 3] = clamp(w[o]) * 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = mobile ? 2 : 4; t.needsUpdate = true; return t;
}
/** Noise that repeats every k. */
function per(x: number, y: number, k: number, s: number): number { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const i1 = (i + 1) % k, j1 = (j + 1) % k, i0 = i % k, j0 = j % k, q = (a: number, b: number) => n3(a * 1 + s * 5, s * 3, b * 1 + s * 11); return (q(i0, j0) * (1 - u) + q(i1, j0) * u) * (1 - v) + (q(i0, j1) * (1 - u) + q(i1, j1) * u) * v; }

/** The light as a map from above: what lamps give in the air at road height (r, g, b), and the day under the slit (a). */
function* chart(L: Lamps): Generator<void, THREE.DataTexture> {
  const W = 256, H = 200, d = new Uint8Array(W * H * 4), o = new Float32Array(6), hi = new Float32Array(W * H).fill(-322), rect = U.uRect.value;
  for (const [a, b] of ROADS) { yield; for (let s = a; s <= b; s += 16) { const q = bit(s), i = Math.floor(((q.x - rect.x) / rect.z) * W), j = Math.floor(((-q.z - rect.y) / rect.w) * H); for (let n = -7; n <= 7; n++) for (let m = -7; m <= 7; m++) { const k = (j + n) * W + i + m; if (hi[k] !== undefined) hi[k] = hi[k] === -322 ? q.y + 6 : Math.min(hi[k], q.y + 6); } } }
  const sl: number[] = []; for (let s = SLIT.from; s <= SLIT.to; s += 10) { const q = bit(s); sl.push(q.x, -q.z, slitHalf(s) / SLIT.half); }
  for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) { const x = rect.x + ((i + 0.5) / W) * rect.z, z = rect.y + ((j + 0.5) / H) * rect.w, k = j * W + i; L.on(x, hi[k], z, 0, 0, 0, o); for (let c = 0; c < 3; c++) d[k * 4 + c] = Math.min(255, Math.sqrt((o[c] * 5) / 4) * 255); let D = 0; if (z > 1350 && z < 1600) for (let n = 0; n < sl.length; n += 3) D = Math.max(D, Math.exp(-((x - sl[n]) ** 2 + (z - sl[n + 1]) ** 2) / 700) * Math.min(1, sl[n + 2])); d[k * 4 + 3] = Math.sqrt(D) * 255; } if (j % 8 === 7) yield; }
  const t = new THREE.DataTexture(d, W, H); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

/** The lakes: squares of 14 m wherever there is water, each at its lake's level. */
function* sheets(): Generator<void, THREE.BufferGeometry> {
  const E = 14, pos: number[] = [], idx: number[] = [], id = new Map<string, number>(), at = (i: number, j: number, y: number) => { const k = `${i},${j},${y}`; let n = id.get(k); if (n === undefined) { n = pos.length / 3; id.set(k, n); pos.push(i * E, y, -j * E); } return n; };
  for (let j = Math.floor(BOX.z0 / E); j < BOX.z1 / E; j++) { if (j % 25 === 0) yield; for (let i = Math.floor(BOX.x0 / E); i < BOX.x1 / E; i++) { const [d, y] = lakeBy((i + 0.5) * E, (j + 0.5) * E); if (d < -30) continue; const a = at(i, j, y), b = at(i + 1, j, y), c = at(i, j + 1, y), e = at(i + 1, j + 1, y); idx.push(a, b, e, a, e, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}

/** The rock as numbers: first of all, for whatever has to stand on it. */
export const hollow = () => carve(mobile ? 15 : 11.5);
/** Where the rock is under a place, or null. (The road itself has room below it.) */
export const footing = (S: Space, x: number, y: number, z: number): number | null => { for (const d of [9, 5, 13]) { const t = S.cast(x, y - d, z, 0, -1, 0, 260); if (t !== null) return y - d - t; } return null; };
/** Builds it, a little at a time. l must hold every lamp by now: the cave's own (cavernLamps) and the roads'. */
export function* buildCavern(l: Lamps, has?: Space): Generator<void, Cavern> {
  const group = new THREE.Group(), S = has ?? (yield* hollow()), nX = mobile ? 5 : 6, nZ = 4, parts = yield* skin(S, nX, nZ), { spots, day, falls } = plan(), rows = 3, heaps = Array.from({ length: rows * 2 }, () => new Heap()), heap = (x: number, z: number) => heaps[clamp(Math.floor(((x - BOX.x0) / (BOX.x1 - BOX.x0)) * rows), 0, rows - 1) * 2 + (z < -1230 ? 1 : 0)];
  const put = (g: THREE.BufferGeometry, m: THREE.Material, order = 0) => { const q = new THREE.Mesh(g, m); q.renderOrder = order; group.add(q); return q; };
  const add = (x: number, z: number) => parts[clamp(Math.floor(((z - BOX.z0) / (BOX.z1 - BOX.z0)) * nZ), 0, nZ - 1) * nX + clamp(Math.floor(((x - BOX.x0) / (BOX.x1 - BOX.x0)) * nX), 0, nX - 1)];
  yield* spikes(S, add); yield;
  const r = rng(31), glow: { p: P3; h: number; w: number; c: P3; a: number; kind: number }[] = [];
  // fungi and crystals, set down on the rock as it really is
  for (let i = 0; i < spots.length; i++) {
    const q = spots[i]; if (q.kind === "lantern") { const o = S.at(q.x, -200, q.z) > 0 ? S.cast(q.x, -200, q.z, 0, 1, 0, 120) : null; if (o !== null) { const k = heap(q.x, q.z), y = -200 + o, a = k.mark(); needles(k, [q.x, y + 4, -q.z], [0, -1, 0], q.h, q.hex, q.seed, 9); k.keep(S, a); glow.push({ p: [q.x, y - q.h * 0.4, -q.z], h: 0, w: q.h * 1.7, c: rgb(q.hex), a: 0.13, kind: 1 }); } continue; } const from = q.y + 34; let y = q.y; if (S.at(q.x, from, q.z) > 0) { const t = S.cast(q.x, from, q.z, 0, -1, 0, 90); if (t !== null) y = from - t; } else { let u = from; while (u < q.y + 75 && S.at(q.x, u, q.z) <= 0) u += 4; if (u >= q.y + 75) continue; y = u - 4; } const s = { ...q, y }, k = heap(q.x, q.z), R = q.kind === "tower" ? q.h * 0.4 : q.h * 0.25; let ok = true; for (let a = 0; a < 8 && ok; a++) for (const t of [0.7, 1.12]) if (S.road(q.x + Math.cos(a * 0.785) * R, y + q.h * t, q.z + Math.sin(a * 0.785) * R) > -4) { ok = false; break; } if (!ok) continue;
    const old = k.mark(); if (q.kind === "crystal") needles(k, [q.x, y - 1, -q.z], [0, 1, 0], q.h, q.hex, q.seed); else if (q.kind === "bell") bell(k, s); else tower(k, s, q.h < 17 || !!q.far); if (!k.keep(S, old)) continue;
    if (q.h > 20) glow.push({ p: [q.x, y + q.h * (q.kind === "crystal" ? 0.5 : 0.82), -q.z], h: 0, w: q.h * 0.95, c: rgb(q.hex), a: 0.10, kind: 1 }); if (i % 12 === 11) yield;
    // small ones round its foot
    for (let n = 0; n < (mobile ? 2 : 4); n++) { const a = r() * TAU, D = 4 + r() * 16, x = q.x + Math.cos(a) * D, z = q.z + Math.sin(a) * D, t = S.at(x, y + 12, z) > 0 ? S.cast(x, y + 12, z, 0, -1, 0, 40) : null, h = 2.5 + 5 * r(); if (t === null) continue; const Y = y + 12 - t, c = rgb(q.hex), up: P3 = [x + (r() - 0.5) * h * 0.4, Y + h, -z + (r() - 0.5) * h * 0.4], w = h * (0.25 + 0.2 * r()); if (S.road(x, Y + h, z) > -4) continue; k.beam([x, Y - 1, -z], up, h * 0.05, [0.3, 0.45, 0.45], 0.2); for (let m = 0; m < 5; m++) { const A = (m / 5) * TAU, B = ((m + 1) / 5) * TAU, g: P3 = [up[0] + Math.cos(A) * w, up[1] - w * 0.25, up[2] + Math.sin(A) * w], f: P3 = [up[0] + Math.cos(B) * w, up[1] - w * 0.25, up[2] + Math.sin(B) * w], M = (A + B) / 2; k.flat([g, f, [up[0], up[1] + w * 0.35, up[2]]], [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6], 0.8, [Math.cos(M), 1, Math.sin(M)]); k.flat([g, f, [up[0], up[1], up[2]]], c, 1.6, [Math.cos(M), -2, Math.sin(M)]); } }
  } yield;
  // shelves of fungus on the walls beside the roads, and crystals in the canyon's
  for (const [a, b] of ROADS) for (let s = a + 30; s < b; s += 23) { const slit = s > SLIT.from - 60 && s < SLIT.to + 60; if (r() > (slit ? 0.7 : 0.55)) continue; const q = bit(s), e = r() < 0.5 ? -1 : 1, X = q.fz * e, Z = -q.fx * e, y = q.y + mix(-14, 42, r()), t = S.cast(q.x, y, q.z, X, 0, Z, 95); if (t === null || t < q.w + 6) continue; const x = q.x + X * t, z = q.z + Z * t, k = heap(x, z), hex = r() < 0.7 ? CYAN : GREEN, c = rgb(hex), old = k.mark();
    if (slit && r() < 0.5) { needles(k, [x + X * 2, y, -z - Z * 2], [-X, 0.5, Z], 7 + 8 * r(), ICE, r() * 90); if (k.keep(S, old)) l.add([x - X * 8, y + 3, -z + Z * 8], ICE, 0.9, 40); continue; }
    for (let n = 0; n < 5; n++) { const u = (r() - 0.5) * 17, Y = y + (r() - 0.5) * 22, T = S.cast(q.x + q.fx * u, Y, q.z + q.fz * u, X, 0, Z, 110); if (T === null || Math.abs(T - t) > 16) continue; const w = 2.2 + 3.6 * r(), o: P3 = [q.x + q.fx * u + X * (T + 1), Y, -(q.z + q.fz * u + Z * (T + 1))]; if (S.road(o[0] - X * w * 1.4, Y, -o[2] - Z * w * 1.4) > -1) continue; const rim: P3[] = []; for (let m = 0; m <= 6; m++) { const A = Math.PI * (m / 6 - 0.5), C = Math.cos(A) * w * 1.35, D = Math.sin(A) * w; rim.push([o[0] - X * C + q.fx * D, o[1] + 0.12 * C, o[2] + Z * C - q.fz * D]); } for (let m = 0; m < 6; m++) { k.flat([[o[0], o[1] + w * 0.4, o[2]], rim[m], rim[m + 1]], [c[0] * 0.3, c[1] * 0.35, c[2] * 0.4], 0.25, [0, 1, 0]); k.flat([[o[0], o[1] - w * 0.12, o[2]], rim[m], rim[m + 1]], c, 1.5, [0, -1, 0]); } }
    if (k.keep(S, old)) l.add([x - X * 9, y - 3, -z + Z * 9], hex, 1.0, 44); }
  yield; { const k = heap(1700, -1100); ruins(k, S, l); frames(heap(1920, -480), l); } yield;
  U.uGrain.value = yield* grain(); yield; U.uMap.value = yield* chart(l); yield;
  // the rock: light and shade in every corner
  const rock = ROCK(), o6 = new Float32Array(6);
  for (const p of parts) {
    if (!p.idx.length) continue; const n = p.pos.length / 3, lit = new Uint8Array(n * 4), dir = new Int8Array(n * 4), nor = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) { const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2], a = p.nor[i * 3], b = p.nor[i * 3 + 1], c = p.nor[i * 3 + 2]; l.on(x, y, z, a, b, c, o6); const h = Math.hypot(o6[3], o6[4], o6[5]) || 1; for (let k = 0; k < 3; k++) { lit[i * 4 + k] = Math.min(255, Math.sqrt(o6[k] / 4) * 255); dir[i * 4 + k] = (o6[3 + k] / h) * 127; } lit[i * 4 + 3] = shade(S, x, y, -z, a, b, -c) * 255; nor[i * 4] = a * 127; nor[i * 4 + 1] = b * 127; nor[i * 4 + 2] = c * 127; if (i % 3000 === 2999) yield; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true)); g.setAttribute("aL", new THREE.BufferAttribute(lit, 4, true)); g.setAttribute("aD", new THREE.BufferAttribute(dir, 4, true)); g.setIndex(p.idx); g.computeBoundingSphere(); put(g, rock); yield;
  }
  const thing = THING(); for (const k of heaps) { if (k.idx.length) put(yield* k.done(l, S), thing); yield; }
  put(yield* sheets(), SHEET()); yield;
  // the day in the slit: a lid of light, and its shafts down to the water
  { const pos: number[] = [], idx: number[] = []; let n = 0; for (let s = SLIT.from - 10; s <= SLIT.to + 10; s += 12) { const q = bit(s); for (const e of [-1, 1]) pos.push(q.x + q.fz * e * 26, -121.5, -(q.z - q.fx * e * 26)); if (n) { const a = n * 2; idx.push(a - 2, a - 1, a + 1, a - 2, a + 1, a, a - 2, a + 1, a - 1, a - 2, a, a + 1); } n++; } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere(); put(g, new THREE.ShaderMaterial({ vertexShader: "void main(){ gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }", fragmentShader: "void main(){ gl_FragColor = vec4(1.18, 1.30, 1.36, 1.); }" })); }
  for (let i = 0; i < day.length; i++) for (let n = 0; n < 2; n++) { const y = day[i][1], s = SLIT.from + 25 + i * 36 + n * 17, q = bit(s), k = slitHalf(s) / SLIT.half; if (k < 0.2) continue; glow.push({ p: [q.x + (r() - 0.5) * 8, y - 10, -q.z + (r() - 0.5) * 8], h: 224, w: 10 + 11 * r(), c: rgb(DAY), a: (0.05 + 0.07 * r()) * k, kind: 0 }); }
  // water that falls: from the rock overhead to the lake or the ground below
  const fall = { pos: [] as number[], uv: [] as number[], lay: [] as number[], idx: [] as number[] };
  for (const f of falls) { const mid = S.at(f.x, -230, f.z) > 0 ? -230 : -290, up = S.cast(f.x, mid, f.z, 0, 1, 0, 200), dn = S.cast(f.x, mid, f.z, 0, -1, 0, 200); if (up === null || dn === null) continue; const [d, lake] = lakeBy(f.x, f.z), y1 = mid + up + 5, y0 = d > -10 ? Math.max(lake, mid - dn) : mid - dn, H = y1 - y0;
    for (let n = 0; n < 3; n++) { const base = fall.pos.length / 3, N = 8, T = Math.sqrt((2 * H) / 9.81), J = 12, w = f.w * (1 - n * 0.16), a = f.dir + (n - 1) * 0.5, C = Math.cos(a), D = Math.sin(a); for (let j = 0; j <= J; j++) for (let i = 0; i <= N; i++) { const t = (j / J) * T, u = (i / N - 0.5) * w * (1 + 0.25 * (j / J)), b = 3.5 * (1 - (2 * i / N - 1) ** 2) + n2(i * 0.9 + n * 7, j * 0.4) * 1.5; fall.pos.push(f.x + C * u - D * b, y1 - 4.905 * t * t, -(f.z + D * u + C * b)); fall.uv.push(u + n * 40, t); fall.lay.push(1 - Math.abs(2 * i / N - 1), j / J); if (i && j) { const q = base + j * (N + 1) + i; fall.idx.push(q, q - 1, q - N - 2, q, q - N - 2, q - N - 1); } } }
    for (let n = 0; n < 5; n++) glow.push({ p: [f.x + (r() - 0.5) * f.w * 1.3, y0 + 5 + 9 * r(), -f.z + (r() - 0.5) * f.w * 1.3], h: 0, w: f.w * (0.7 + 0.8 * r()), c: [0.62, 0.86, 0.92], a: 0.17, kind: 2 }); }
  { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(fall.pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(fall.uv, 2)); g.setAttribute("aLay", new THREE.Float32BufferAttribute(fall.lay, 2)); g.setIndex(fall.idx); g.computeBoundingSphere(); put(g, FALL(), 2); } yield;
  // mist that lies on the lakes
  for (const k of LAKES) { const L = Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]), n = Math.round((L + k.R) / 34); for (let i = 0; i < n; i++) { const t = r(), a = r() * TAU, D = k.R * 0.8 * Math.sqrt(r()); glow.push({ p: [mix(k.a[0], k.b[0], t) + Math.cos(a) * D, k.y + 7, -mix(k.a[1], k.b[1], t) + Math.sin(a) * D], h: 0, w: 30 + 26 * r(), c: [0.26, 0.52, 0.60], a: 0.05, kind: 2 }); } }
  { // shafts, halos and mist: sheets that turn to the eye, all in one
    const pos: number[] = [], q: number[] = [], col: number[] = [], c2: number[] = [], idx: number[] = []; for (const g of glow) { const b = pos.length / 3; for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(...g.p); q.push(u, v, g.w, g.h); col.push(...g.c, g.a); c2.push(g.kind); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aQ", new THREE.Float32BufferAttribute(q, 4)); g.setAttribute("aC", new THREE.Float32BufferAttribute(col, 4)); g.setAttribute("aKind", new THREE.Float32BufferAttribute(c2, 1)); g.setIndex(idx); put(g, GLOW(), 4).frustumCulled = false; } yield;
  { // glow-worms: a sky of small lights on the vault, in drifts
    const pos: number[] = [], q: number[] = []; let n = 0; for (let i = 0; i < (mobile ? 9000 : 26000) && n < (mobile ? 1800 : 5200); i++) { if (i % 1500 === 1499) yield; const x = mix(-60, 2130, r()), z = mix(-2100, -400, r()), k = n2(x / 95, z / 95 + 30) + 0.6 * n2(x / 28, z / 28 + 9); if (k < 0.12 + 0.5 * r()) continue; const y0 = S.at(x, -235, z) > 0 ? -235 : S.at(x, -290, z) > 0 ? -290 : 0; if (!y0) continue; const t = S.cast(x, y0, z, 0, 1, 0, 130); if (t === null) continue; pos.push(x, y0 + t - 0.6, -z); q.push(r(), 0.35 + 0.65 * r() ** 2); n++; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aQ", new THREE.Float32BufferAttribute(q, 2)); g.computeBoundingSphere(); const m = new THREE.Points(g, WORMS()); m.renderOrder = 3; group.add(m); }
  { // spores: a box of them that goes with the eye
    const N = mobile ? 350 : 900, pos = new Float32Array(N * 3).map(() => r()), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); const m = new THREE.Points(g, MOTES()); m.frustumCulled = false; m.renderOrder = 5; group.add(m); }
  group.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  return { group, update(sec, eye) { U.uT.value = sec % 3600; U.uEye.value.copy(eye); } };
}
