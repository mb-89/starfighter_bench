// trackcave.ts — the cavern the racing track runs through under the eastern massif: a tube of rock that opens into a hall with
// ledges, pillars, hanging stone, a lake far below the road, crystals, and a river that falls out of the wall. The water falls
// as water does (sim/mission/falling.ts): its picture is a sheet along the ways of real parcels, and what you see on it moves
// with them. No sun: lamps, crystals and the lake give the light, worked out once per corner.
import * as THREE from "three";
import { cave, CAVES } from "../../sim/mission/track.ts";
import { landAt, noise, WATER } from "../../sim/mission/terrain.ts";
import { drop } from "../../sim/mission/falling.ts";
import { rng } from "../../core/math.ts";
import { clamp, DARK, GLSL, K, Kit, Lamps, lamp, land, look, material, mix, off, type P3, place, smooth, type St, STEEL, U, WARM } from "./trackkit.ts";

const HALL = CAVES[0], T0 = HALL.from, T1 = HALL.to, STONE = look(0xffffff), LEVEL = WATER + 0.6;
/** Where the lining ends and bare rock begins, and ends again. */
export const ROCK: [number, number] = [T0 + 118, T1 - 78];
/** How much it is a hall there (0 a tunnel, 1 the hall). */
const hall = (s: number) => { const t = (s - T0) / (T1 - T0); return smooth(0.24, 0.42, t) * (1 - smooth(0.66, 0.84, t)); };
/** Its floor, over the road's middle (m, below 0): under the lake in the hall. */
const depth = (p: St, k: number) => mix(-4.5 - Math.abs(Math.sin(p.b.bank)) * 32, LEVEL - 13 - p.o[1], smooth(0.05, 0.6, k));

/** An outline of the rock at p, evenly divided into M places, from the middle of the floor round over the left and back; in metres to the right and up. */
function ring(p: St, M: number): [number, number, number, number][] {
  const c = cave(clamp(p.s, T0 + 0.1, T1 - 0.1))!, k = hall(p.s), w = c.w + 1.2, h = c.h + 1.2, d = -depth(p, k), n = mix(3, 2.15, k), m = mix(5, 3, k), R: [number, number][] = [], N = 150; let len = 0; const at = [0];
  for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 - (i / N) * Math.PI * 2, C = Math.cos(a), S = Math.sin(a), e = S > 0 ? n : m, q = 1 / (Math.abs(C) ** e + Math.abs(S) ** e) ** (1 / e); R.push([C * q * w, S * q * (S > 0 ? h : d)]); if (i) { len += Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]); at.push(len); } }
  const o: [number, number, number, number][] = []; let j = 0;
  for (let i = 0; i < M; i++) { const t = (i / M) * len; while (at[j + 1] < t) j++; const f = (t - at[j]) / (at[j + 1] - at[j]), a = R[j], b = R[j + 1], x = mix(a[0], b[0], f), y = mix(a[1], b[1], f), L = Math.hypot(b[0] - a[0], b[1] - a[1]); o.push([x, y, (b[1] - a[1]) / L, -(b[0] - a[0]) / L]); } return o; // (and which way is inwards)
}
/** How far the rock stands in (+) or back (−) there: ledges by height, ribs and hollows. */
function rough(s: number, x: number, y: number, Y: number, k: number): number {
  const wall = smooth(0.35, 0.8, Math.abs(x) / 92 + (1 - k)), big = noise(s / 46 + 3, y / 34 + (x > 0 ? 40 : 0) + x / 60), mid = noise(s / 15, y / 11 + x / 14 + 9), up = (Y + 5 * noise(s / 60, x > 0 ? 7 : 2)) / 15, f = up - Math.floor(up), ledge = 1 - smooth(0.12, 0.3, f) + smooth(0.86, 1, f);
  return k * (big * 7 + mid * 2.6 + (ledge * 9 - 4.5) * wall) + (1 - k) * (big * 1.6 + mid * 1.5 - 1.4);
}
/** How high the roof hangs over the road's middle, u metres to the side. */
const roofAt = (p: St, u: number) => { const c = cave(p.s)!, n = mix(3, 2.15, hall(p.s)); return c.h * Math.max(0, 1 - Math.abs(u / c.w) ** n) ** (1 / n); };

export function* rock(kits: Kit[], cuts: number[]): Generator<void, void> {
  const M = 76, P: St[] = []; for (let s = ROCK[0]; ; s += hall(s) > 0.3 ? 5 : 6) { P.push(place(Math.min(s, ROCK[1]))); if (s >= ROCK[1]) break; }
  let q = 0, was: number[] | null = null;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], k = hall(p.s), R = ring(p, M), row: P3[] = R.map(([x, y, a, b]) => {
      let r = rough(p.s, x, y, p.o[1] + y, k); const lean = -Math.sin(p.b.bank) * clamp(x, -p.b.w - 6, p.b.w + 6); if (y > -9) r = Math.min(r, Math.max(Math.abs(x) - p.b.w - 7.5, y - lean - 19.5)); /* the ship's room: 6 m beside the road or 18 m over it */
      const X = x + a * r; let Y = y + b * r;
      let G = 1e9; for (const u of [-6, 0, 6]) for (const d of [-5, 0, 5]) G = Math.min(G, land(p, X + u, d)); G -= 5 + p.o[1]; /* the lowest ground near by: a gully must not cut in between two corners */ if (Y > G && Y > 20) Y = Math.max(20, G); return off(p, X, Y); });
    for (;;) {
      const kit = kits[q], now = row.map((v) => { kit.sun = 0; kit.sky = 0; return kit.vert(v, 0, 1, 0, 0, 0, STONE); }); if (was) for (let j = 0; j < M; j++) { const j1 = (j + 1) % M; kit.tri(was[j], now[j], now[j1]); kit.tri(was[j], now[j1], was[j1]); } was = now;
      if (q < cuts.length && p.s >= cuts[q]) { q++; was = null; continue; } break;
    }
    if (i % 14 === 13) yield;
  }
}

/** A column from y0 to y1 (its foot in the lake, its head in the roof), r thick where it is thinnest. */
function column(k: Kit, x: number, z: number, y0: number, y1: number, r: number, seed: number) {
  const N = 14, H = 16; let was: number[] = []; for (let j = 0; j <= H; j++) { const t = j / H, y = mix(y0, y1, t), flare = 1 + 1.5 * (1 - smooth(0, 0.32, t)) ** 2 + 2.1 * smooth(0.66, 1, t) ** 2, layer = 1 + 0.16 * noise(y / 5.5, seed) + 0.1 * noise(y / 2.1, seed + 5), row: number[] = []; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, R = r * flare * layer * (1 + 0.22 * noise(Math.cos(a) * 1.7 + seed, Math.sin(a) * 1.7 + y / 26)); row.push(k.vert([x + Math.cos(a) * R + 2 * noise(y / 30, seed + 9), y, z + Math.sin(a) * R + 2 * noise(y / 30, seed + 20)], 0, 0, 0, 0, 0, STONE)); } if (j) for (let i = 0; i < N; i++) { const b = (i + 1) % N; k.tri(was[i], row[b], was[b]); k.tri(was[i], row[i], row[b]); } was = row; }
}
/** A stone that hangs (h > 0: that much down from y) or stands (h < 0). */
function spike(k: Kit, p: P3, r: number, h: number, seed: number) {
  const N = h > 0 ? 7 : 9, H = h > 0 ? 4 : 6; let was: number[] = []; for (let j = 0; j <= H; j++) { const t = j / H, R = (h > 0 ? r * (1 - t) ** 1.5 * (1 + 0.25 * noise(seed, t * 5)) : j === H ? 0 : r * (1.25 - 0.85 * t ** 0.7) * (1 + 0.42 * noise(seed, t * 7))) + 0.08, row: number[] = []; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; row.push(k.vert([p[0] + Math.cos(a) * R * (1 + 0.2 * noise(i, seed)), p[1] - h * t, p[2] + Math.sin(a) * R * (1 + 0.2 * noise(i + 9, seed))], 0, 0, 0, 0, 0, STONE)); } if (j) for (let i = 0; i < N; i++) { const b = (i + 1) % N; if (h > 0) { k.tri(was[i], was[b], row[b]); k.tri(was[i], row[b], row[i]); } else { k.tri(was[i], row[b], was[b]); k.tri(was[i], row[i], row[b]); } } was = row; }
}
/** Crystals that glow, in a bunch: they grow along n. */
function bunch(k: Kit, L: Lamps, p: P3, n: P3, size: number, hex: number, r: () => number) {
  for (let i = 0; i < 6; i++) { const h = size * (0.45 + 0.75 * r()), R = h * (0.10 + 0.05 * r()), d: P3 = [n[0] + (r() - 0.5) * 1.3, n[1] + (r() - 0.5) * 1.3, n[2] + (r() - 0.5) * 1.3], q = Math.hypot(...d), a: P3 = [p[0] + (r() - 0.5) * size * 0.7, p[1] + (r() - 0.5) * size * 0.4, p[2] + (r() - 0.5) * size * 0.7], e = (t: number): P3 => [a[0] + (d[0] / q) * h * t, a[1] + (d[1] / q) * h * t, a[2] + (d[2] / q) * h * t], l = look(hex, K.crystal, 1.5); k.beam(e(-0.2), e(0.78), R, l, 5, R * 0.86); k.beam(e(0.78), e(1), R * 0.86, l, 5, 0.03); }
  L.add([p[0] + n[0] * size, p[1] + n[1] * size + 1, p[2] + n[2] * size], hex, 1.5, 22 + size * 5);
}

/** What stands, hangs and shines in it. `stone` takes rock, `k` what is built and what glows. */
export function* things(stone: Kit[], k: Kit[], cuts: number[], L: Lamps): Generator<void, void> {
  const r = rng(4711), at = (s: number) => { let q = 0; while (q < cuts.length && s >= cuts[q]) q++; return q; }, clear = (p: St, u: number, far: number) => Math.abs(u) - p.b.w - 7 > far; for (const q of [...stone, ...k]) q.sun = q.sky = 0;
  // pillars: to both sides of the road, from the lake into the roof
  for (const [t, u, R] of [[0.395, 58, 5.2], [0.415, -60, 6.5], [0.455, 55, 4.2], [0.468, -72, 5], [0.505, 64, 7], [0.575, 56, 5], [0.60, -66, 7.5], [0.625, 62, 7], [0.655, -55, 5], [0.68, 50, 4.4], [0.70, -50, 5]]) { const p = place(mix(T0, T1, t)), v = off(p, u, roofAt(p, u) + 9), g = landAt(v[0], -v[2]) - 6; if (!clear(p, u, R * 1.3)) continue; column(stone[at(p.s)], v[0], v[2], LEVEL - 12, Math.min(v[1], g), R, u); } yield;
  // stones that hang from the roof, and islands that stand in the lake
  for (let i = 0; i < 230; i++) { const s = mix(ROCK[0] + 20, ROCK[1] - 20, r()), p = place(s), c = cave(s)!, k1 = hall(s), u = (r() - 0.5) * 1.8 * c.w, top = roofAt(p, u) + 3.5, room = Math.abs(u) > p.b.w + 9 ? top + 14 : top - 27; const h = Math.min(room, (3 + 24 * r() ** 2.2) * (0.35 + 0.65 * k1)); if (h < 2.5) continue; const v = off(p, u, top + 4 * k1), g = landAt(v[0], -v[2]) - 5; v[1] = Math.min(v[1], g); spike(stone[at(s)], v, 0.9 + h * 0.13, h, i); if (i % 60 === 59) yield; }
  for (let i = 0; i < 40; i++) { const s = mix(T0 + 0.4 * (T1 - T0), T0 + 0.7 * (T1 - T0), r()), p = place(s), u = (r() - 0.5) * 1.7 * cave(s)!.w, v = off(p, u, 0); v[1] = LEVEL - 4; spike(stone[at(s)], v, 2.5 + 5 * r(), -(5.5 + 8 * r() ** 2 * (Math.abs(u) > p.b.w + 8 ? 3 : 0.8)), i + 300); } yield;
  // crystals: on the walls over the lake, at the pillars' feet
  for (let i = 0; i < 34; i++) { const s = mix(ROCK[0] + 60, ROCK[1] - 60, (i + r() * 0.8) / 34), p = place(s), c = cave(s)!, e = i % 2 ? 1 : -1, k1 = hall(s), y = k1 > 0.4 ? mix(-p.b.w * 0.5, 26, r()) : 4 + 8 * r(), n = mix(3, 2.15, k1), u = e * (c.w * (1 - Math.min(0.9, Math.max(0, y) / c.h) ** n) ** (1 / n) - 0.5 + 1.5 * k1), v = off(p, u, y); bunch(k[at(s)], L, v, [-p.r[0] * e, 0.25, -p.r[2] * e], 2.2 + (3.4 + 3 * r()) * k1, i % 5 === 3 ? 0xc48bff : i % 7 === 5 ? 0xffb867 : 0x5fd6ff, r); }
  for (let i = 0; i < 9; i++) { const s = mix(T0 + 0.36 * (T1 - T0), T0 + 0.74 * (T1 - T0), (i + 0.5) / 9), p = place(s), u = (i % 2 ? 1 : -1) * (18 + 26 * r()), v = off(p, u, roofAt(p, u) - 1), g = landAt(v[0], -v[2]) - 7; v[1] = Math.min(v[1], g); if (v[1] - p.o[1] < 44) continue; bunch(k[at(s)], L, v, [0, -1, 0], 9 + 5 * r(), i % 3 === 1 ? 0xffb867 : 0x5fd6ff, r); L.add([v[0], v[1] - 14, v[2]], i % 3 === 1 ? 0xffb867 : 0x5fd6ff, 1.6, 95); }
  yield;
  // light from below: the lake glows; and lamps on arms over the road, that it can always be read
  for (let s = T0 + 0.33 * (T1 - T0); s < T0 + 0.76 * (T1 - T0); s += 34) { const p = place(s); for (const u of [-58, 0, 58]) { const v = off(p, u, 0); v[1] = LEVEL + 3; L.add(v, 0x2fc7d8, u ? 1.7 : 1.1, 74); } }
  for (let s = Math.ceil(ROCK[0] / 24) * 24; s < ROCK[1]; s += 24) {
    const p = place(s), q = k[at(s)], e = (s / 24) % 2 ? 1 : -1, w = p.b.w, k1 = hall(s); q.ph = 0;
    if (k1 < 0.25) { // where it is narrow: frames of steel against the rock, a lamp on each
      const c = cave(s)!, a: P3[] = []; for (let i = 0; i <= 10; i++) { const A = Math.PI * (1 - i / 10), C = Math.cos(A), S = Math.sin(A), m = 1 / (Math.abs(C) ** 3 + S ** 3) ** (1 / 3); a.push(off(p, C * m * (c.w - 0.6), S * m * (c.h - 0.6))); } a.unshift(off(p, -c.w + 0.6, -5)); a.push(off(p, c.w - 0.6, -5)); for (let i = 0; i + 1 < a.length; i++) q.beam(a[i], a[i + 1], 0.42, i % 3 ? STEEL : DARK);
      for (const u of [-0.55, 0.55]) { const y = roofAt(p, u * c.w) - 1.8; q.box(p, u * c.w - 1.6, u * c.w + 1.6, y, y + 0.5, -0.8, 0.8, lamp(WARM, 2)); L.add(off(p, u * c.w, y - 1), 0xfff0da, 1.9, 52); }
    } else for (const f of s % 48 ? [e] : [-1, 1]) { // in the hall: masts at the rails
      const u = f * (w + 2.4), y = -Math.sin(p.b.bank) * f * w; q.beam(off(p, f * (w + 0.8), y - 1.8), off(p, u, y - 1.6), 0.4, DARK); q.beam(off(p, u, y - 2), off(p, u, y + 21), 0.34, STEEL, 4, 0.22); q.beam(off(p, u, y + 21), off(p, f * (w - 5), y + 23), 0.2, STEEL, 3); q.box(p, f * (w - 5.8), f * (w - 2.6), y + 21.9, y + 22.5, -0.7, 0.7, lamp(WARM, 2.3)); L.add(off(p, f * (w - 4), y + 21), 0xfff0da, 2, 60);
    }
  }
}

/** The river: comes out of the wall high up on the left, falls into the lake. It is seen from the way in almost to the way out. Also its foot, for the mist. */
export function* falls(L: Lamps): Generator<void, { geo: THREE.BufferGeometry; feet: P3[] }> {
  const pos: number[] = [], uv: number[] = [], lay: number[] = [], idx: number[] = [], feet: P3[] = [];
  for (const [t, side, y, wide, speed] of [[0.54, -1, 50, 30, 7.5], [0.462, -1, 26, 8, 4], [0.61, 1, 36, 11, 5.5]] as const) {
    const p = place(mix(T0, T1, t)), c = cave(p.s)!, u0 = side * (c.w * (1 - (y / c.h) ** 2.15) ** (1 / 2.15) + 3), dir: P3 = [-p.r[0] * side, 0, -p.r[2] * side], N = Math.round(wide / 1.6), from = off(p, u0, y);
    for (let l = 0; l < 3; l++) { // the solid stream, clumps, spray: the smaller the more the air brakes them
      const limit = [42, 24, 13][l], ways: number[][] = []; for (let i = 0; i <= N; i++) { const x = (i / N - 0.5) * wide * (1 + l * 0.14), e = 1 - (2 * i / N - 1) ** 2 * 0.5, v = speed * e * (1 + l * 0.12) * (0.9 + 0.2 * noise(i * 0.7, l + t * 9)), w: number[] = [], a: P3 = [from[0] + p.f[0] * x - dir[0] * 7, from[1] + 0.8 * noise(i * 0.5, 4), from[2] + p.f[2] * x - dir[2] * 7]; w.push(-7 / v, a[0], a[1], a[2]); drop([a[0] + dir[0] * 7, a[1], a[2] + dir[2] * 7], [dir[0] * v + (r3(i, l) - 0.5) * l * 0.9, 0, dir[2] * v + (r3(i + 50, l) - 0.5) * l * 0.9], limit, 1 / 60, 12, () => -1e9, LEVEL, (T, X, Y, Z) => { if (Math.round(T * 60) % 14 === 0) w.push(T, X, Y, Z); }); const n = w.length; w.push(w[n - 4] + 0.14, w[n - 3], LEVEL - 0.4, w[n - 1]); ways.push(w); }
      const R = Math.min(...ways.map((w) => w.length / 4)), base = pos.length / 3; for (let j = 0; j < R; j++) for (let i = 0; i <= N; i++) { const w = ways[i], q = (j === R - 1 ? w.length / 4 - 1 : j) * 4; pos.push(w[q + 1], w[q + 2], w[q + 3]); uv.push((i / N - 0.5) * wide, w[q]); lay.push(l, 1 - Math.abs(2 * i / N - 1)); if (i && j) { const a = base + j * (N + 1) + i; idx.push(a, a - 1, a - N - 2, a, a - N - 2, a - N - 1); } }
      if (!l) { const w = ways[N >> 1], n = w.length; feet.push([w[n - 3], LEVEL, w[n - 1]], [wide, 0, 0]); }
    }
    const f = feet[feet.length - 2]; for (const h of [8, 34, 62]) L.add([f[0] + dir[0] * 6, LEVEL + h, f[2] + dir[2] * 6], 0xa8e6f2, wide / 13, 60); yield;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aLay", new THREE.Float32BufferAttribute(lay, 2)); g.setIndex(idx); g.computeBoundingSphere(); return { geo: g, feet };
}
const r3 = (i: number, l: number) => { const q = Math.sin(i * 12.9898 + l * 78.233) * 43758.5453; return q - Math.floor(q); };

/** The lake: a flat sheet in the hall. */
export function lake(): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = []; let n = 0; for (let s = T0 + 0.28 * (T1 - T0); s <= T0 + 0.8 * (T1 - T0); s += 10) { const p = place(s), w = cave(s)!.w + 9; for (const u of [-1, -0.33, 0.33, 1]) { const v = off(p, u * w, 0); pos.push(v[0], LEVEL, v[2]); } if (n) for (let i = 0; i < 3; i++) { const a = (n - 1) * 4 + i, b = a + 4; idx.push(a, a + 1, b + 1, a, b + 1, b); } n++; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}

// ── what they look like ──
/** The rock: the desert's layers of red, rust and gold, darker down here, wet towards the lake; its grain is lit from where most of the light comes. */
const stone = () => material("stone", /* glsl */ `
  float away = length(vViewPosition), near = smoothstep(260., 40., away), a1 = tn(vO*.021), a2 = tn(vO*.10 + 7.), a3 = tn(vO*vec3(.34, .62, .34)); a4 = near > 0. ? mix(.5, tn(vO*1.7), near) : .5; float Lr = (vO.y + 34.)*.105 + (a1 - .5)*3. + (a2 - .5)*.6, b1 = tn(vec3(Lr, 3.3, 1.7)), b2 = tn(vec3(Lr*3.7, 9.1, 4.2));
  vec3 c = mix(vec3(.23, .065, .038), vec3(.43, .165, .070), smoothstep(.2, .7, b1)); c = mix(c, vec3(.56, .33, .17), smoothstep(.62, .85, b1*.7 + b2*.4)); c = mix(c, vec3(.20, .17, .16), .45*smoothstep(.35, .7, a1 + (a2 - .5)*.4));
  bump = (a2 - .5)*1.6 + (a3 - .5)*1.3 + (a4 - .5)*.55 - .5*smoothstep(.45, .75, b2); { vec3 q = vO*vec3(.34, .62, .34); const vec3 e = vec3(.3, 0., 0.); grain = (vec3(tn(q + e.xyy), tn(q + e.yxy), tn(q + e.yyx)) - a3)*2.6; if (near > 0.) { q = vO*1.7; grain += (vec3(tn(q + e.xyy), tn(q + e.yxy), tn(q + e.yyx)) - tn(q))*near*1.5; } } c *= .72 + .55*a3 + .25*(a4 - .5); float wet = smoothstep(34., 0., vO.y - ${LEVEL.toFixed(1)} + 10.*(a2 - .5)); c *= 1. - .5*wet; rough = mix(.95, .38, wet);
  if (vO.y < ${(LEVEL + 1.5).toFixed(1)}) c *= .6; diffuseColor.rgb = c; glow = vec3(.004, .007, .009)*(1. + a3);`, { pars: "float bump, a4;", light: "stoneLight(vL.rgb)" });
/** (Added to it: light on a rough surface, from the slope of its grain against the way the light comes.) */
export function stoneMaterial(): THREE.MeshStandardMaterial {
  const m = stone(), was = m.onBeforeCompile; m.onBeforeCompile = (sh, gl) => { was(sh, gl); sh.fragmentShader = sh.fragmentShader.replace("float bump, a4;", `float bump, a4;
    vec3 grain; vec3 stoneLight(vec3 l){ vec3 n = normalize(vG), q = normalize(n - (grain - n*dot(grain, n))); float a = max(dot(n, vK), 0.)*.8 + .3, b = max(dot(q, vK), 0.)*.8 + .3; return l*clamp(b/a, .25, 1.9)*(.72 + .5*clamp(bump*.5 + .5, 0., 1.)); }`); }; return m;
}
const VERT = (more: string, set: string) => `${more} varying vec3 vO; varying float vD; void main(){ vO = position; ${set} vec4 q = modelViewMatrix*vec4(position, 1.); vD = -q.z; gl_Position = projectionMatrix*q; }`;
/** The lake: dark, glowing from below in slow webs of light; rings where the river comes down. */
export function lakeMaterial(feet: P3[]): THREE.ShaderMaterial {
  const f = [0, 2, 4].map((i) => new THREE.Vector4(feet[i][0], feet[i][2], feet[i + 1][0], 0));
  return new THREE.ShaderMaterial({ uniforms: { ...U, uF: { value: f } }, vertexShader: "varying vec3 vE;" + VERT("", "vE = position - (inverse(modelViewMatrix)*vec4(0., 0., 0., 1.)).xyz;"), fragmentShader: `${GLSL} uniform vec4 uF[3]; varying vec3 vO, vE; varying float vD;
    float web(vec2 p){ float a = tn(vec3(p, uT*.16)), b = tn(vec3(p*1.9 + 7., uT*.21)); return pow(1. - abs(a*1.25 + b*.75 - 1.), 7.); }
    void main(){
      vec3 e = normalize(vE); float n = tn(vec3(vO.xz*.024, 1.)), fade = smoothstep(420., 60., vD), foam = 0.; vec2 rip = vec2(tn(vec3(vO.xz*.42, uT*.7)) - .5, tn(vec3(vO.xz*.42 + 40., uT*.7)) - .5)*.5;
      for (int i = 0; i < 3; i++) { float d = length((vO.xz - uF[i].xy)); foam += smoothstep(uF[i].z*1.0, uF[i].z*.25, d + 5.*tn(vec3(vO.xz*.5, uT*1.4)))*(.5 + .8*tn(vec3(vO.xz*1.4, uT*3.))); rip += normalize(vO.xz - uF[i].xy + .01)*sin(d*.9 - uT*5.)*.35*exp(-d*.035); }
      vec2 p = vO.xz + rip*3. + e.xz*2.; vec3 c = mix(vec3(.004, .055, .075), vec3(.015, .20, .23), smoothstep(.25, .8, n)); c += vec3(.05, .60, .62)*web(p*.085)*(.35 + .9*n)*fade; float fr = pow(1. - abs(e.y), 4.);
      c = mix(c, vec3(.030, .070, .085)*(1. + 2.*rip.x), fr*.8); c += vec3(.62, .85, .9)*foam*.8; gl_FragColor = vec4(mix(c, vec3(.018, .060, .070), smoothstep(80., 620., vD)*.7), 1.); }` });
}
/** The falling water: its pattern belongs to the parcels (when each left the edge), so it stretches as they gain speed. */
export const fallMaterial = () => new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VERT("attribute vec2 aLay; varying vec2 vU, vY;", "vU = uv; vY = aLay;"), fragmentShader: `${GLSL} varying vec3 vO; varying vec2 vU, vY; varying float vD;
  void main(){ float born = uT - vU.y, l = floor(vY.x + .5), x = vU.x, a = tn(vec3(x*1.5, born*3.1, l*9.)), b = tn(vec3(x*4.6 + a, born*7.5, l*9. + 3.)), c = tn(vec3(x*.45, born*1.3, 5. + l)), t = max(vU.y, 0.), k = a*.45 + b*.3 + c*.35, e = smoothstep(0., .22 + .2*c, vY.y), thin = l < .5 ? mix(.95, .52, smoothstep(.6, 3.4, t)) : l < 1.5 ? .55 : .30;
    float cut = l < .5 ? mix(.12, .42, smoothstep(.4, 3., t)) : .44; float o = smoothstep(cut, cut + .28, k*e + .02)*thin; vec3 col = mix(vec3(.20, .52, .60), vec3(.86, 1., 1.03), smoothstep(.32, .70, k))*(.72 + .28*smoothstep(1., 3.6, t)); gl_FragColor = vec4(col, o); }` });
/** Mist over the places where it comes down: soft points that rise, drift and thin out. */
export function mist(feet: P3[]): THREE.Points {
  const p: number[] = [], q: number[] = [], r = rng(77); for (let i = 0; i < feet.length; i += 2) for (let j = 0; j < 26; j++) { const a = r() * 6.283, R = Math.sqrt(r()) * feet[i + 1][0] * 0.62; p.push(feet[i][0] + Math.cos(a) * R, LEVEL + 1, feet[i][2] + Math.sin(a) * R); q.push(r(), feet[i + 1][0] * (0.35 + 0.35 * r())); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("aQ", new THREE.Float32BufferAttribute(q, 2)); g.computeBoundingSphere(); g.boundingSphere!.radius += 40;
  return new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { ...U, uH: { value: 700 } }, transparent: true, depthWrite: false, vertexShader: "attribute vec2 aQ; uniform float uT, uH; varying float vA; void main(){ float t = fract(uT*.16 + aQ.x); vec3 p = position + vec3(sin(aQ.x*40. + t*3.)*4., t*aQ.y*1.9, cos(aQ.x*31. + t*2.)*4.); vA = smoothstep(0., .2, t)*(1. - t)*.20; vec4 q = modelViewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*q; gl_PointSize = min(420., uH*aQ.y*(1. + t)/max(1., -q.z)); vA *= smoothstep(6., 40., -q.z); }", fragmentShader: "varying float vA; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(.60, .86, .92, vA*pow(max(0., 1. - d), 1.5)); }" }));
}
