// trackkit.ts — what the picture of the racing track is made with: places along it, a kit that collects faces, lamps whose light
// is worked out once per corner (under the rock there is no sun), and the materials. Everything in the desert's own frame:
// x east, y up, z south (three's; the sim's z is north).
import * as THREE from "three";
import { APPROACH, along, bit, GATE_B, HOOK, LAP, MAIN, outside, RIBBON, ribbonOf, type Bit, type Ribbon, type Split, SPLITS, surface } from "../../sim/mission/track.ts";
import { FLOOR, landAt } from "../../sim/mission/terrain.ts";
import { SUN } from "./light.ts";

export type P3 = [number, number, number];
const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ── a place on the track ──
/** o: its middle; r: to the right, level; t: to the right along the surface, for each level metre; n: up from the surface; f: ahead, level. */
export interface St { s: number; b: Bit; o: P3; r: P3; t: P3; n: P3; f: P3; sun: number; sky: number; /** on a practice road where it still lies on the main one or beside it */ fork?: Split }
export function place(s: number): St {
  const b = bit(s), k = Math.sin(b.bank), L = Math.hypot(1, k); // surface(b, u) = y − k·u
  return { s, b, o: [b.x, b.y, -b.z], r: [b.fz, 0, b.fx], t: [b.fz, -k, b.fx], n: [(b.fz * k) / L, 1 / L, (b.fx * k) / L], f: [b.fx, 0, -b.fz], sun: 1, sky: 1, fork: forkAt(s) };
}
/** The same place seen the other way round (level). */
export const turned = (p: St): St => ({ ...p, r: [-p.r[0], 0, -p.r[2]], f: [-p.f[0], 0, -p.f[2]], t: [-p.t[0], -p.t[1], -p.t[2]] });
const forkAt = (s: number) => { const r = ribbonOf(s); if (r.id < 1 || r.id > 3) return undefined; const q = SPLITS[r.id - 1]; return s - r.id * RIBBON < q.nose - q.at + 70 ? q : undefined; };
/** How far a place on a practice road (u to its right) lies beside the main road's edge there; below 0: on it. And that road's height. */
export function beside(p: St, u: number): { d: number; y: number } {
  const q = p.fork; if (!q) return { d: 1e3, y: 0 }; const x = p.b.x + p.b.fz * u, z = p.b.z - p.b.fx * u, m = along(x, z, q.at + p.s - q.ribbon.id * RIBBON), b = bit(m.s); return { d: Math.abs(m.u) - b.w, y: b.y };
}
/** How much higher than its own plane the road is made there, so that two roads that part are one surface. */
const lift = (p: St, u: number) => { if (!p.fork) return 0; const { d, y } = beside(p, u); return d > 14 ? 0 : (y - (p.o[1] + p.t[1] * u)) * (1 - smooth(0, 14, d)); };
/** u metres to its right along the surface, h over it (square to it). */
export const on = (p: St, u: number, h: number): P3 => [p.o[0] + p.t[0] * u + p.n[0] * h, p.o[1] + p.t[1] * u + p.n[1] * h + lift(p, u), p.o[2] + p.t[2] * u + p.n[2] * h];
/** u metres to its right, y over its middle, d ahead: level and upright. */
export const off = (p: St, u: number, y: number, d = 0): P3 => [p.o[0] + p.r[0] * u + p.f[0] * d, p.o[1] + y, p.o[2] + p.r[2] * u + p.f[2] * d];
/** The ground u metres to its right. */
export const land = (p: St, u: number, d = 0) => landAt(p.o[0] + p.r[0] * u + p.f[0] * d, -(p.o[2] + p.r[2] * u + p.f[2] * d));
/** How deep in from the nearer gate (m), as far as daylight goes; below 0: outside, that far from it. */
export const inside = (s: number) => { const r = ribbonOf(s); return r.id ? (outside(s) ? -500 : 1e3) : s < GATE_B ? Math.min(s, GATE_B - s) : -Math.min(s - GATE_B, LAP - s); };
/** How much of the sun reaches a place (the hills stand in its way), 0 … 1. */
export function sunAt(x: number, y: number, z: number): number {
  let k = 1; for (let q = 9; q < 620; q *= 1.16) { const h = y + SUN[1] * q; if (h > FLOOR + 420) break; k = Math.min(k, 0.5 + (h - landAt(x + SUN[0] * q, -(z + SUN[2] * q))) / (q * 0.09 + 1)); if (k <= 0) return 0; } return k;
}
/** Whether something at u metres to the right of p, y over its middle, keeps out of every other road's way: not on it or within `room` of its edge, from 4 m under its surface to 11 over it. */
const RIBBONS: Ribbon[] = [MAIN, ...SPLITS.map((q) => q.ribbon), APPROACH, HOOK];
export function clear(p: St, u: number, y: number, room = 1.6): boolean {
  const own = ribbonOf(p.s).id, X = p.b.x + p.b.fz * u, Z = p.b.z - p.b.fx * u, Y = p.b.y + y;
  for (const r of RIBBONS) { if (r.id === own) continue; for (let i = 0; i < r.bits.length; i += 3) { const b = r.bits[i], x = X - b.x, z = Z - b.z, t = x * b.fx + z * b.fz; if (Math.abs(t) > 7) continue; const v = x * b.fz - z * b.fx, h = Y - surface(b, v); if (Math.abs(v) < b.w + room && h > -4 && h < 11) return false; } } return true;
}
/** The places all the pieces along a road share, from a to b (metres along it): every 8 m, every 4 in the tighter bends. */
export function places(r: Ribbon, a = 0, b = r.length): St[] {
  const o: St[] = [], R = r.id * RIBBON; for (let s = a; s < b; s += 4) if ((s - a) % 8 === 0 || Math.abs(bit(R + s).bend) > 1 / 190) o.push(place(R + s)); o.push(place(R + b));
  for (const p of o) { const d = inside(p.s); if (d > 60) p.sun = p.sky = 0; else { p.sun = d > 14 ? 0 : sunAt(p.o[0], p.o[1] + 2, p.o[2]) * (1 - smooth(-2, 14, d)); p.sky = d > 0 ? Math.exp(-d / 13) : 0.95; } } return o;
}

// ── what it is made of ──
/** c: colour (as on the screen, 0 … 1); k: kind (the shader below); e: how bright, or what the kind wants. */
export interface Look { c: P3; k: number; e: number }
export const look = (hex: number, k = 0, e = 0): Look => ({ c: [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255], k, e });
export const K = { plain: 0, concrete: 1, steel: 2, hazard: 3, lamp: 4, run: 5, strip: 6, board: 7, status: 8, rim: 9, crystal: 10, pulse: 11, check: 12 };
export const CONCRETE = look(0x8d897f, K.concrete), PALE = look(0xa19b8e, K.concrete), WORN = look(0x716d65, K.concrete), DARK = look(0x2c3036, K.steel), GRAPHITE = look(0x3b4047, K.steel), STEEL = look(0x5b6169, K.steel), LIGHT = look(0x8b9095, K.steel), BLACK = look(0x16181b), YELLOW = look(0xc79a2a), HAZARD = look(0xc79a2a, K.hazard), CHECK = look(0xd8d4ca, K.check), AMBER = 0xffa63a, CYAN = 0x6fd8ff, WARM = 0xffe2b4, RED = 0xff4a26;
/** What a bend asks, as a number for the shaders: 0 nothing, 1 the stick, 2 the air brake, 3 the brake, 4 both; and its colour, as on a ski slope: blue, red, black (black cannot shine: it is black on white). */
export const ASK = { steer: 1, bank: 2, brake: 3, both: 4 } as const, HUE = [0x9fb4c2, 0x2f6cff, 0xff2a1c, 0xffffff, 0xffffff];
export const lamp = (hex: number, e = 1.6): Look => look(hex, K.lamp, e);

// ── lamps ──
const CELL = 48;
export class Lamps {
  private cells = new Map<number, number[]>(); private l: number[] = [];
  /** A lamp at p, its colour, how strong it is close by, and how far it reaches. */
  add(p: P3, hex: number, power: number, far: number): void {
    const c = look(hex).c, i = this.l.length; this.l.push(p[0], p[1], p[2], c[0] ** 2.2 * power, c[1] ** 2.2 * power, c[2] ** 2.2 * power, far * far);
    for (let X = Math.floor((p[0] - far) / CELL); X <= Math.floor((p[0] + far) / CELL); X++) for (let Z = Math.floor((p[2] - far) / CELL); Z <= Math.floor((p[2] + far) / CELL); Z++) { const k = X * 4096 + Z, a = this.cells.get(k); if (a) a.push(i); else this.cells.set(k, [i]); }
  }
  at(x: number, z: number): number[] | undefined { return this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); }
  /** Light on a surface at x, y, z that looks along a, b, c: o gets r, g, b and the way it mostly comes from. */
  on(x: number, y: number, z: number, a: number, b: number, c: number, o: Float32Array): boolean {
    o.fill(0); const q = this.at(x, z); if (!q) return false; const L = this.l;
    for (const i of q) { const X = L[i] - x, Y = L[i + 1] - y, Z = L[i + 2] - z, d2 = X * X + Y * Y + Z * Z, R2 = L[i + 6]; if (d2 > R2) continue; const d = Math.sqrt(d2) + 0.01, m = (X * a + Y * b + Z * c) / d, f = 1 - d2 / R2, w = (f * f) / (1 + d2 * (9 / R2)), k = Math.max(0, m * 0.8 + 0.2) * w; o[0] += L[i + 3] * k; o[1] += L[i + 4] * k; o[2] += L[i + 5] * k; const v = (w * (L[i + 3] + L[i + 4] + L[i + 5])) / d; o[3] += X * v; o[4] += Y * v; o[5] += Z * v; }
    return true;
  }
}

// ── the kit ──
/** Collects faces: four corners in order around, and a hint which side shows. Normal, colour and light go in as bytes. */
export class Kit {
  n = 0; i = 0; /** how much sun and sky reach what is added now, and where along the track it is */ sun = 1; sky = 1; ph = 0;
  pos: Float32Array; private nor: Int8Array; private uv: Float32Array; private col: Uint8Array; private lit: Uint8Array; private k: Float32Array; private idx: Uint32Array;
  constructor(size = 6000) { this.pos = new Float32Array(size * 3); this.nor = new Int8Array(size * 4); this.uv = new Float32Array(size * 2); this.col = new Uint8Array(size * 4); this.lit = new Uint8Array(size * 4); this.k = new Float32Array(size * 3); this.idx = new Uint32Array(size * 2); }
  private grow() { const up = <T extends Float32Array | Int8Array | Uint8Array>(a: T): T => { const b = new (a.constructor as new (n: number) => T)(a.length * 2); b.set(a); return b; }; this.pos = up(this.pos); this.nor = up(this.nor); this.uv = up(this.uv); this.col = up(this.col); this.lit = up(this.lit); this.k = up(this.k); }
  /** As light as this place. */
  by(p: St) { this.sun = p.sun; this.sky = p.sky; }
  vert(p: P3, a: number, b: number, c: number, u: number, v: number, l: Look, e = l.e): number {
    const n = this.n; if (n * 3 + 3 > this.pos.length) this.grow(); this.n++; const t = n * 3, q = n * 4, C = this.col, N = this.nor;
    this.pos[t] = p[0]; this.pos[t + 1] = p[1]; this.pos[t + 2] = p[2]; N[q] = a * 127; N[q + 1] = b * 127; N[q + 2] = c * 127; this.uv[n * 2] = u; this.uv[n * 2 + 1] = v; C[q] = l.c[0] * 255; C[q + 1] = l.c[1] * 255; C[q + 2] = l.c[2] * 255; C[q + 3] = this.sun * 255; this.lit[q + 3] = this.sky * 255; this.k[t] = l.k; this.k[t + 1] = e; this.k[t + 2] = this.ph; return n;
  }
  tri(a: number, b: number, c: number) { if (this.i + 3 > this.idx.length) { const o = new Uint32Array(this.idx.length * 2); o.set(this.idx); this.idx = o; } this.idx[this.i++] = a; this.idx[this.i++] = b; this.idx[this.i++] = c; }
  /** out: a direction it must look towards (roughly). uv: metres, unless given. */
  quad(a: P3, b: P3, c: P3, d: P3, l: Look, out: P3, uv?: number[]) {
    const x1 = c[0] - a[0], y1 = c[1] - a[1], z1 = c[2] - a[2], x2 = d[0] - b[0], y2 = d[1] - b[1], z2 = d[2] - b[2]; let x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; const L = Math.hypot(x, y, z); if (L < 1e-6) return; const s = x * out[0] + y * out[1] + z * out[2] < 0 ? -1 : 1; x *= s / L; y *= s / L; z *= s / L;
    const w = uv ? 0 : Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = uv ? 0 : Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), A = this.vert(a, x, y, z, uv ? uv[0] : 0, uv ? uv[1] : 0, l), B = this.vert(b, x, y, z, uv ? uv[2] : w, uv ? uv[3] : 0, l), C = this.vert(c, x, y, z, uv ? uv[4] : w, uv ? uv[5] : h, l), D = this.vert(d, x, y, z, uv ? uv[6] : 0, uv ? uv[7] : h, l);
    if (s > 0) { this.tri(A, B, C); this.tri(A, C, D); } else { this.tri(A, C, B); this.tri(A, D, C); }
  }
  /** A box at p: from x0 to x1 to the right, y0 to y1 up, z0 to z1 ahead. top, front (towards −z): other looks; bottom: whether it is seen from below. */
  box(p: St, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, l: Look, top = l, bottom = true, front = l) {
    const q = (x: number, y: number, z: number) => off(p, x, y, z), a = q(x0, y0, z0), b = q(x1, y0, z0), c = q(x1, y0, z1), d = q(x0, y0, z1), A = q(x0, y1, z0), B = q(x1, y1, z0), C = q(x1, y1, z1), D = q(x0, y1, z1), r = p.r, f = p.f, k = x1 > x0 ? 1 : -1, R: P3 = [r[0] * k, 0, r[2] * k], Q: P3 = [-R[0], 0, -R[2]], F: P3 = [-f[0], 0, -f[2]];
    this.quad(a, b, B, A, front, F); this.quad(c, d, D, C, l, f); this.quad(b, c, C, B, l, R); this.quad(d, a, A, D, l, Q); this.quad(A, B, C, D, top, [0, 1, 0]); if (bottom) this.quad(a, b, c, d, l, [0, -1, 0]);
  }
  /** A solid between two outlines of four corners each. */
  wedge(a: P3[], b: P3[], l: Look, top = l) { const m = [...a, ...b].reduce((q, p) => [q[0] + p[0] / 8, q[1] + p[1] / 8, q[2] + p[2] / 8] as P3, [0, 0, 0] as P3), f = (p: P3[], q: Look) => { const c = p.reduce((s, v) => [s[0] + v[0] / 4, s[1] + v[1] / 4, s[2] + v[2] / 4] as P3, [0, 0, 0] as P3); this.quad(p[0], p[1], p[2], p[3], q, [c[0] - m[0], c[1] - m[1], c[2] - m[2]]); }; f(a, l); f(b, top); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f([a[i], a[j], b[j], b[i]], l); } }
  /** A beam with n sides from a to b, r thick there (half) and there. */
  beam(a: P3, b: P3, r: number, l: Look, n = 4, r1 = r) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1, X = dx / L, Y = dy / L, Z = dz / L; let sx = Math.abs(Y) > 0.95 ? 1 : 0, sy = Math.abs(Y) > 0.95 ? 0 : 1, sz = 0; { const d = sx * X + sy * Y; sx -= d * X; sy -= d * Y; sz -= d * Z; const m = Math.hypot(sx, sy, sz); sx /= m; sy /= m; sz /= m; } const tx = Y * sz - Z * sy, ty = Z * sx - X * sz, tz = X * sy - Y * sx;
    const q = 1 / Math.cos(Math.PI / n); for (let i = 0; i < n; i++) { const A = ((i + 0.5) / n) * TAU, B = ((i + 1.5) / n) * TAU, M = (A + B) / 2, v = (o: P3, w: number, k: number): P3 => { const c = Math.cos(w) * k * q, s = Math.sin(w) * k * q; return [o[0] + sx * c + tx * s, o[1] + sy * c + ty * s, o[2] + sz * c + tz * s]; }, c = Math.cos(M), s = Math.sin(M); this.quad(v(a, A, r), v(a, B, r), v(b, B, r1), v(b, A, r1), l, [sx * c + tx * s, sy * c + ty * s, sz * c + tz * s]); }
  }
  /** Outlines carried from ring to ring (as many points each); each strip between two lines of points has its own look (null: left open). mid: the side away from it shows, or with `in` the side towards it; e: how amber the strip of energy is there. */
  rings(rows: P3[][], looks: (j: number) => Look | null, o: { mid: P3[]; in?: boolean; set?: (i: number) => void; v?: number[]; u?: number[]; e?: (i: number) => number }) {
    const M = rows[0].length;
    for (let j = 0; j + 1 < M; j++) {
      const l = looks(j); if (!l) continue; let A = -1, B = -1;
      for (let i = 0; i < rows.length; i++) {
        o.set?.(i); const p = rows[i][j], q = rows[i][j + 1], m = rows[Math.min(rows.length - 1, i + 1)][j], w = rows[Math.max(0, i - 1)][j], c = o.mid[i], fx = m[0] - w[0], fy = m[1] - w[1], fz = m[2] - w[2], gx = q[0] - p[0], gy = q[1] - p[1], gz = q[2] - p[2]; let x = fy * gz - fz * gy, y = fz * gx - fx * gz, z = fx * gy - fy * gx; const L = Math.hypot(x, y, z) || 1; x /= L; y /= L; z /= L;
        const s = (x * (p[0] + q[0] - 2 * c[0]) + y * (p[1] + q[1] - 2 * c[1]) + z * (p[2] + q[2] - 2 * c[2]) < 0 ? -1 : 1) * (o.in ? -1 : 1), v = o.v?.[i] ?? 0, u0 = o.u?.[j] ?? 0, u1 = o.u?.[j + 1] ?? Math.hypot(gx, gy, gz), E = l.k === K.strip && o.e ? o.e(i) : l.e, a = this.vert(p, x * s, y * s, z * s, v, u0, l, E), b = this.vert(q, x * s, y * s, z * s, v, u1, l, E);
        if (i) { if (s > 0) { this.tri(A, a, b); this.tri(A, b, B); } else { this.tri(A, b, a); this.tri(A, B, b); } } A = a; B = b;
      }
    }
  }
  /** Works out what the lamps give to every corner. way: also from where most of it comes (for rough rock: into k). */
  *bake(L: Lamps, way = false): Generator<void, void> {
    const o = new Float32Array(6), P = this.pos, N = this.nor, k = 1 / 127;
    for (let i = 0; i < this.n; i++) { if (i % 5000 === 4999) yield; const t = i * 3, q = i * 4; if (!L.on(P[t], P[t + 1], P[t + 2], N[q] * k, N[q + 1] * k, N[q + 2] * k, o)) continue; for (let j = 0; j < 3; j++) this.lit[q + j] = Math.min(255, Math.sqrt(o[j] / 4) * 255); if (way) { const h = Math.hypot(o[3], o[4], o[5]) || 1; for (let j = 0; j < 3; j++) this.k[t + j] = o[3 + j] / h; } }
  }
  /** Even normals, for what is round or rough (its corners must be shared). */
  even() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.pos.subarray(0, this.n * 3), 3)); g.setIndex(new THREE.BufferAttribute(this.idx.subarray(0, this.i), 1)); g.computeVertexNormals(); const a = g.attributes.normal.array; for (let i = 0; i < this.n; i++) { this.nor[i * 4] = a[i * 3] * 127; this.nor[i * 4 + 1] = a[i * 3 + 1] * 127; this.nor[i * 4 + 2] = a[i * 3 + 2] * 127; } }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute("position", new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true)); g.setAttribute("uv", new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2)); g.setAttribute("aC", new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true)); g.setAttribute("aL", new THREE.BufferAttribute(this.lit.slice(0, n * 4), 4, true)); g.setAttribute("aK", new THREE.BufferAttribute(this.k.slice(0, n * 3), 3)); g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.i), 1)); g.computeBoundingSphere(); return g;
  }
}

// ── the shaders ──
/** What all of them know: the time, where the ship is, which way it goes round and how far in 1/120 s (m); both doors, mode, flash. */
export const U = { uT: { value: 0 }, uS: { value: 0 }, uDir: { value: 1 }, uV: { value: 0 }, uDoor: { value: new THREE.Vector2() }, uMode: { value: 0 }, uFlash: { value: 0 }, uAx: { value: [new THREE.Vector3(), new THREE.Vector3()] } };
export const GLSL = /* glsl */ `
  uniform float uT, uS, uDir, uV, uMode, uFlash; const float LAP = ${LAP.toFixed(1)}, GATEB = ${GATE_B.toFixed(1)};
  float th(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y)*p.z); }
  float tn(vec3 x){ vec3 i = floor(x), f = x - i; f = f*f*(3. - 2.*f);
    return mix(mix(mix(th(i), th(i + vec3(1,0,0)), f.x), mix(th(i + vec3(0,1,0)), th(i + vec3(1,1,0)), f.x), f.y), mix(mix(th(i + vec3(0,0,1)), th(i + vec3(1,0,1)), f.x), mix(th(i + vec3(0,1,1)), th(i + vec3(1,1,1)), f.x), f.y), f.z); }
  // bars, one every P, w wide; and one line, half its width h: how much of them lies within f around a place (so they fade, and never flicker)
  float acc(float x, float P, float w){ float k = floor(x/P); return k*w + min(x - k*P, w); }
  float bar(float x, float P, float w, float f){ return clamp((acc(x + .5*f, P, w) - acc(x - .5*f, P, w))/f, 0., 1.); }
  float line(float x, float h, float f){ return clamp((x + h)/f + .5, 0., 1.) - clamp((x - h)/f + .5, 0., 1.); }
  // light that runs: outside, with nobody on the ground, to gate A; on the road ahead of the ship. g: s with its ribbon. 1 at a crest
  float ahead(float g){ float r = floor((g + 500.)/1e4), l = g - r*1e4, d = (g - uS)*uDir; if (uMode < .5 || r != floor((uS + 500.)/1e4)) return .35*pow(max(0., 1. - fract(l/96. - uT*1.6)), 6.);
    if (r < .5) d = mod(d, LAP); return (.10 + (d < 0. ? 0. : exp(-d/260.)))*pow(max(0., 1. - fract(d/84. - uT*2.6)), 4.); }
  const vec3 AMB = vec3(1., .42, .075), CYA = vec3(.12, .62, 1.), RED = vec3(1., .10, .025), PAL = vec3(.75, .84, .9);
  // the colour of what is asked, as on a ski slope: blue, red, black (black on white, by turns)
  vec3 hue(float k, float s){ return k < .5 ? PAL : k < 1.5 ? vec3(.03, .20, 1.) : k < 2.5 ? vec3(1., .045, .02) : mix(vec3(.95, .97, 1.), vec3(.012), smoothstep(.0, .06, abs(fract(s/8.) - .5) - .25)); }`;
/** One of three's standard materials that takes what the kit gives. The GLSL sets diffuseColor.rgb, rough, metal and glow (linear). */
export function material(name: string, color: string, o: { attr?: string; pars?: string; vert?: string; normal?: string; light?: string; side?: THREE.Side; /** has holes, and is seen from both sides */ clear?: boolean } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: o.clear ? THREE.DoubleSide : o.side ?? THREE.FrontSide, transparent: !!o.clear, depthWrite: !o.clear, forceSinglePass: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); const V = "varying vec4 vC, vL; varying vec3 vK, vO, vG; varying vec2 vU; uniform vec2 uDoor;";
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\nattribute vec4 aC, aL; attribute vec3 aK; uniform vec3 uAx[2]; ${V}\n${o.attr ?? ""}`).replace("#include <begin_vertex>", `#include <begin_vertex>\nvC = vec4(pow(max(aC.rgb, vec3(0.)), vec3(2.2)), aC.a); vL = vec4(aL.rgb*aL.rgb*4., aL.a); vK = aK; vU = uv; vO = position; vG = normal;\n${o.vert ?? ""}`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${V}\n${GLSL}\n${o.pars ?? ""}`)
      .replace("#include <color_fragment>", `diffuseColor.rgb = vC.rgb; float rough = .8, metal = 0.; vec3 glow = vec3(0.);\n${color}`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${o.normal ?? ""}`)
      .replace("#include <lights_fragment_begin>", "#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= vC.a; reflectedLight.directSpecular *= vC.a;")
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vL.a; reflectedLight.indirectSpecular *= vL.a; reflectedLight.indirectDiffuse += diffuseColor.rgb*${o.light ?? "vL.rgb"};`)
      // outside: the haze of the desert; under the rock: the dark
      .replace("#include <fog_fragment>", "#ifdef USE_FOG\nfloat fogFactor = smoothstep(fogNear, fogFar, vFogDepth), out1 = smoothstep(0., .5, vL.a); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(.035, .050, .060), fogColor, out1), max(fogFactor, (1. - out1)*(1. - exp(-vFogDepth*.0011))));\n#endif");
  };
  m.customProgramCacheKey = () => "track-" + name; return m;
}
/** All that is built: concrete, steel, hazard stripes, and the kinds of lamps. door: the leaves of the gates, which slide (ph: ±(1 + which leaf), ±10 more for gate B). */
export const works = (door = false) => material("works" + door, /* glsl */ `
  float kd = floor(vK.x + .5), up = normalize(vG).y; vec2 fu = fwidth(vU); float fm = max(fu.x, fu.y) + 1e-4;
  if (kd == 1.) { // poured in slabs: seams, the holes of the forms, streaks under the edges
    vec2 cell = vec2(6., 4.), id = floor(vU/cell); float vis = clamp(1.6 - fm*.9, 0., 1.), seam = max(bar(vU.x, cell.x, .09, fu.x + .01), bar(vU.y, cell.y, .09, fu.y + .01)); diffuseColor.rgb *= (1. + (th(vec3(id, 3.)) - .5)*.18*vis)*(1. - .4*seam);
    vec2 h = abs(mod(vU + cell*.25, cell*.5) - cell*.25); diffuseColor.rgb *= 1. - .4*(1. - smoothstep(.07, .07 + fm, length(h)))*clamp(1.4 - fm*6., 0., 1.);
    if (up < .7) diffuseColor.rgb *= 1. - .30*smoothstep(.45, .85, tn(vec3(dot(vO.xz, vec2(1.3, 1.1)), vO.y*.07, 1.)))*clamp(1.4 - fm*1.2, 0., 1.); diffuseColor.rgb *= .84 + .32*tn(vO*.11); rough = .92;
  } else if (kd == 2.) { // steel in plates
    float row = floor(vU.y/2.4), x = vU.x + th(vec3(row, 5., 1.))*3.; vec2 id = vec2(floor(x/3.6), row); float vis = clamp(1.6 - fm*1.3, 0., 1.), seam = max(bar(x, 3.6, .06, fu.x + .01), bar(vU.y, 2.4, .06, fu.y + .01)); diffuseColor.rgb *= (1. + (th(vec3(id, 9.)) - .5)*.34*vis)*(1. - .5*seam); diffuseColor.rgb *= .86 + .28*tn(vO*.23); rough = .52 + .2*th(vec3(id, 2.))*vis; metal = .28;
  } else if (kd == 3.) { float d = (vU.x + vU.y)*.7071, b = bar(d, 2.8, 1.4, max(fwidth(d), .01)); diffuseColor.rgb = mix(vec3(.012), diffuseColor.rgb, b)*(.75 + .4*tn(vO*.9)); rough = .7; }
  else if (kd == 4.) { glow = vC.rgb*vK.y; diffuseColor.rgb *= .2; }
  else if (kd == 5.) { float a = ahead(vK.z); glow = mix(CYA, vC.rgb, .75)*(.22 + vK.y*a) + vC.rgb*uFlash*2.; diffuseColor.rgb = vec3(.03); } // lamps that run
  else if (kd == 6.) { // the strip of energy in the rails; cells of 8 m
    float s = vU.x, f = fwidth(s) + uV + .02, c = bar(s, 8., 7.3, f), y = abs(vU.y*2. - 1.), a = ahead(s + vK.z); vec3 base = vK.y < .5 ? CYA : hue(vK.y, s); glow = base*(.55 + 1.9*a)*c*(1.15 - .6*y*y) + (vec3(.75, .95, 1.) + base)*uFlash*1.6*c; diffuseColor.rgb = vec3(.02); }
  else if (kd == 7.) { // a board with arrows: vU.x −1 … 1 along the way they point
    float x = vU.x*3. + 3. - abs(vU.y)*1.05, q = bar(x + .1, 2., .95, fwidth(x) + .01)*step(abs(vU.y), .82)*step(.1, x)*step(x, 5.4), i = floor((x + .1)*.5); float blk = step(2.5, vK.y); vec3 col = mix(hue(vK.y, vK.z), vec3(.95, .97, 1.), blk); q = mix(q, 1. - q, blk); glow = mix(1., .5, blk)*mix(col, vec3(1., .9, .8), .12)*q*(.5 + 1.9*pow(max(0., 1. - fract(uT*1.7 - i/3.)*1.6), 2.)); diffuseColor.rgb = mix(vec3(.018, .02, .024), col*.3, q); rough = .5; }
  else if (kd == 8.) { float o = vK.z < .5 ? uDoor.x : uDoor.y; glow = mix(vec3(1.7, .06, .03), vec3(.08, 1.5, .35), smoothstep(vK.y - .04, vK.y + .04, o*1.05)); glow *= o > .02 && o < .98 ? .55 + .75*step(.5, fract(uT*3.)) : 1.; diffuseColor.rgb = vec3(.03); } // red, then green, one after the other
  else if (kd == 9.) { float o = vK.z < .5 ? uDoor.x : uDoor.y; glow = mix(mix(vec3(1.5, .16, .05), AMB*1.5, step(.5, uMode)), vec3(.2, 1.1, 1.4), o)*(1. + .3*sin(uT*2.4)) + vec3(1.2)*uFlash; diffuseColor.rgb = vec3(.03); } // the frame round a gate
  else if (kd == 10.) { float fr = 1. - abs(dot(normalize(vViewPosition), normalize(vNormal))); glow = vC.rgb*vK.y*(.30 + .9*fr*fr + .55*tn(vO*.8))*(.92 + .08*sin(uT*.7 + vO.x*.3)); diffuseColor.rgb *= .25; rough = .15; }
  else if (kd == 11.) { glow = vC.rgb*vK.y*smoothstep(.5, .95, sin(uT*2.6 - vK.z)); diffuseColor.rgb *= .1; }
  else if (kd == 12.) { vec2 f = fu + .01; float a = bar(vU.x, 4., 2., f.x), b = bar(vU.y, 4., 2., f.y); diffuseColor.rgb = mix(vec3(.014), diffuseColor.rgb, a*b + (1. - a)*(1. - b)); rough = .75; }
  else rough = .7;`, { vert: door ? "{ float a = abs(aK.z), B = step(9., a), j = a - B*10. - 1., o = mix(uDoor.x, uDoor.y, B); transformed += mix(uAx[0], uAx[1], B)*sign(aK.z)*max(0., o*o*(3. - 2.*o)*33.5 - 11.*j); }" : "" });
