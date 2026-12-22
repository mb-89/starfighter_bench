// terrain.ts — the training ground's desert as heights on a grid, for the flight and for the picture alike (systems/desert), so
// what you see is what you hit. x to the right (east), z ahead at the start (north), y up as in the level; the plain lies at
// FLOOR. The ground was drawn (shape.ts) and then worn down by rain, rivers and frost, once, by tools/terrain; it comes
// packed (data.ts) and is the same on every machine.
import { type Box, BASE_BOXES } from "./base.ts";
import { gateBoxes } from "./trackboxes.ts";
import { ARCHES, CELL, clamp, FLOOR, foot, GATE, HALF, N, rise, ROOF, vault } from "./shape.ts";
import { bytes, Coder, patches, surface } from "./pack.ts";
import { lakeAt } from "./water.ts";
import { bed } from "./track.ts";
import { GROUND, ROOFTOP, SCREE } from "./data.ts";
export { alpine, ARCHES, CANYON, CELL, EDGE, FAR, FLOOR, foot, GATE, GORGES, HALF, lane, MOUNT, N, NEEDLES, noise, rise, WATER } from "./shape.ts";

/** How high the middle of each arch lies: they stand on the ground. */
export const ARCH_Y = ARCHES.map((a) => FLOOR + Math.min(rise(a.x, a.z), rise(a.x + Math.cos(a.yaw) * a.R, a.z - Math.sin(a.yaw) * a.R) + 6, rise(a.x - Math.cos(a.yaw) * a.R, a.z + Math.sin(a.yaw) * a.R) + 6) + a.up);

const S = N + 1;
let grid: Float32Array | null = null, work: Generator<void, void> | null = null;
/** Unpacks the grid, a few rows at a time. */
export function* bake(): Generator<void, void> {
  const h = new Int32Array(S * S), c = new Coder(bytes(GROUND)); let j = 0; for (const _ of surface(c, h, S)) if (++j % 16 === 0) yield;
  const g = new Float32Array(S * S); for (let k = 0; k < g.length; k++) g[k] = h[k] / 16 - 200; yield;
  yield* bed(g); grid = g; // (the racing track lies in it)
}
/** The heights: [j · (N + 1) + i] is at x = i · CELL − HALF, z = j · CELL − HALF. Unpacks them if nobody has yet. */
export function heights(): Float32Array { if (!grid) { work ??= bake(); while (!work.next().done); work = null; } return grid!; }
/** Somebody else has unpacked them (systems/desert/worker.ts). */
export function given(g: Float32Array): void { if (!grid) { grid = g; work = null; } }
/** Goes on with it for so many milliseconds; true when it is done. */
export function ahead(ms: number): boolean { if (grid) return true; work ??= bake(); const t = performance.now(); while (performance.now() - t < ms) if (work.next().done) { work = null; return true; } return false; }
/** How much lies loose on the rock (half metres, up to 15), at every second place of the grid. */
export function scree(): Uint8Array { const M = N / 2 + 1, v = new Uint8Array(M * M); patches(new Coder(bytes(SCREE)), v, M); return v; }

/** The gate's mountain hangs over its bay: rock with air under it, which no grid of heights can hold. Its upper and its lower
 *  side, on a grid of their own (shape.ts, ROOF); where it ends they meet. */
let over: { top: Float32Array; low: Float32Array } | null = null;
export function roof() {
  if (over) return over; const n = ROOF.nx * ROOF.nz, h = new Int32Array(n); for (const _ of surface(new Coder(bytes(ROOFTOP)), h, ROOF.nx)); const top = Float32Array.from(h, (v) => v / 16 - 200), low = new Float32Array(n);
  for (let k = 0; k < n; k++) { low[k] = vault(ROOF.x + (k % ROOF.nx) * CELL, ROOF.z + ((k / ROOF.nx) | 0) * CELL); if (top[k] < low[k]) top[k] = low[k]; } return (over = { top, low });
}
/** What hangs over a place: from here (0) up to there (1); null: only sky. (The same two numbers each time.) */
const slab: [number, number] = [0, 0];
export function roofAt(x: number, z: number): [number, number] | null {
  const u = (x - ROOF.x) / CELL, v = (z - ROOF.z) / CELL; if (u < 0 || v < 0 || u >= ROOF.nx - 1 || v >= ROOF.nz - 1) return null;
  const { top, low } = roof(), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * ROOF.nx + i, W = ROOF.nx, at = (g: Float32Array) => (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + W] * (1 - a) + g[k + W + 1] * a) * b;
  slab[0] = at(low); slab[1] = at(top); return slab[1] - slab[0] > 0.3 ? slab : null;
}

/** What lies under a place: the ground, or the water over it. */
export const groundAt = (x: number, z: number) => Math.max(lakeAt(x, z), landAt(x, z));
/** The ground's height at a place, under water too. */
export function landAt(x: number, z: number): number {
  const g = heights(), u = clamp((x + HALF) / CELL, 0, N - 0.001), v = clamp((z + HALF) / CELL, 0, N - 0.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * S + i;
  return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + S] * (1 - a) + g[k + S + 1] * a) * b;
}
/** How steep it is there: 1 flat, 0 a wall. */
export function flatness(x: number, z: number, e = CELL): number { const a = (groundAt(x + e, z) - groundAt(x - e, z)) / (2 * e), b = (groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e); return 1 / Math.sqrt(1 + a * a + b * b); }

const ALL = BASE_BOXES;
/** Where the boxes are: the furthest of them each way (z looks back, as theirs). */
const BOX = ALL.reduce((m, b) => { const r = Math.hypot(b.w, b.d) / 2; return { x0: Math.min(m.x0, b.x - r), x1: Math.max(m.x1, b.x + r), z0: Math.min(m.z0, b.z - r), z1: Math.max(m.z1, b.z + r), top: Math.max(m.top, b.y + b.h / 2) }; }, { x0: 0, x1: 0, z0: 0, z1: 0, top: 0 });
/** The track's second gate, out on the plain, and round it the place where it counts (z ahead). */
const GATE_BOXES = gateBoxes(), GB = GATE_BOXES.reduce((m, b) => { const r = Math.hypot(b.w, b.d) / 2 + 60; return { x0: Math.min(m.x0, b.x - r), x1: Math.max(m.x1, b.x + r), z0: Math.min(m.z0, b.z - r), z1: Math.max(m.z1, b.z + r), top: Math.max(m.top, b.y + b.h / 2 + 60) }; }, { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, top: -1e9 });
/** How far it is to the ground (about). */
const earth = (x: number, y: number, z: number) => (y - groundAt(x, z)) * flatness(x, z);
/** How far it is to the rock that hangs over the gate. */
function hanging(x: number, y: number, z: number): number {
  const r = roofAt(x, z); if (!r) return 1e9; const [lo, hi] = r; if (y < lo) return (lo - y) * 0.85; const e = CELL, k = (X: number, Z: number) => roofAt(X, Z)?.[1] ?? lo, a = (k(x + e, z) - k(x - e, z)) / (2 * e), b = (k(x, z + e) - k(x, z - e)) / (2 * e), f = 1 / Math.sqrt(1 + a * a + b * b);
  return y > hi ? (y - hi) * f : -Math.min(y - lo, (hi - y) * f);
}
/** How far it is to what stands on it: arches, the gate, the base. */
function standing(x: number, y: number, z: number): number {
  let d = 1e9;
  for (let i = 0; i < ARCHES.length; i++) {
    const a = ARCHES[i];
    const dx = x - a.x, dz = z - a.z; if (Math.abs(dx) > 80 || Math.abs(dz) > 80) continue;
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw), u = dx * c - dz * s, v = dx * s + dz * c, h = y - ARCH_Y[i]; const L = Math.hypot(u, h) || 1; d = Math.min(d, Math.hypot(L - a.R, v) - a.r * foot(h / L));
  }
  if (Math.abs(z - GATE.z) < 60 && Math.abs(x) < 90) d = Math.min(d, Math.hypot(Math.hypot(x, y) - GATE.R - GATE.r, z - GATE.z) - GATE.r);
  if (x > BOX.x0 - 60 && x < BOX.x1 + 60 && -z > BOX.z0 - 60 && -z < BOX.z1 + 60 && y < FLOOR + BOX.top + 60) for (const b of ALL) {
    // (the picture's z looks back: three's)
    const dx = x - b.x, dz = -z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = Math.abs(dx * c - dz * s) - b.w / 2, v = Math.abs(dx * s + dz * c) - b.d / 2, h = Math.abs(y - FLOOR - b.y) - b.h / 2;
    d = Math.min(d, Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(h, 0)) + Math.min(0, Math.max(u, v, h)));
  }
  if (x > GB.x0 && x < GB.x1 && z > GB.z0 && z < GB.z1 && y < GB.top) for (const b of GATE_BOXES) {
    const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = Math.abs(dx * c + dz * s) - b.w / 2, v = Math.abs(dz * c - dx * s) - b.d / 2, h = Math.abs(y - b.y) - b.h / 2;
    d = Math.min(d, Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(h, 0)) + Math.min(0, Math.max(u, v, h)));
  }
  return d;
}
/** How far it is from here to anything solid (about; below 0: inside it). */
export const room = (x: number, y: number, z: number) => Math.min(earth(x, y, z), standing(x, y, z), hanging(x, y, z));
/** The way out of what is solid there. The ground's is that of a piece as wide as the ship, so that small bumps do not throw it about. */
export function outward(x: number, y: number, z: number): [number, number, number] {
  let a: number, b: number, c: number; const d0 = earth(x, y, z), d1 = standing(x, y, z), d2 = hanging(x, y, z), e = 4.5, q = 0.7 * e;
  if (d1 < d0 && d1 < d2) { const e = 0.8; a = standing(x + e, y, z) - standing(x - e, y, z); b = standing(x, y + e, z) - standing(x, y - e, z); c = standing(x, y, z + e) - standing(x, y, z - e); }
  else {
    let h = groundAt; b = 1; if (d2 < d0) { const [lo, hi] = roofAt(x, z)!, up = y > (lo + hi) / 2 ? 1 : 0; b = up ? 1 : -1; h = (X, Z) => roofAt(X, Z)?.[up] ?? lo; }
    const A = h(x + q, z + q), B = h(x - q, z - q), C = h(x + q, z - q), D = h(x - q, z + q); a = b * ((h(x - e, z) - h(x + e, z)) / (4 * e) + (B + D - A - C) / (8 * q)); c = b * ((h(x, z - e) - h(x, z + e)) / (4 * e) + (B + C - A - D) / (8 * q));
  }
  const L = Math.hypot(a, b, c) || 1; return [a / L, b / L, c / L];
}
/** Whether something solid stands between two places. */
export function hidden(x: number, y: number, z: number, X: number, Y: number, Z: number): boolean {
  const L = Math.hypot(X - x, Y - y, Z - z), n = Math.min(60, Math.ceil(L / 9)); for (let i = 1; i < n; i++) { const t = i / n, a = x + (X - x) * t, b = y + (Y - y) * t, c = z + (Z - z) * t; if (b < groundAt(a, c)) return true; const r = roofAt(a, c); if (r && b > r[0] && b < r[1]) return true; } return false;
}
