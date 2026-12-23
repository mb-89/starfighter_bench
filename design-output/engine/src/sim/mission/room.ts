// room.ts — the reactor's rooms, as numbers: the great round chamber, and four side chambers round it, each on a way of its own
// that you fly through once: in at one mouth, along a passage with gates in it, through a hall with a shield pylon, and out at the
// other mouth, whose door only opens from inside. There is no room to turn round. Miss the pylon, and that door stays open: turn in
// the great chamber and come back in through it, straight to the hall.
// No two ways are alike (docs/REACTOR.md):
//   0 the Cooler   a high, thin crack between cold plates, and gaps in it as high as the crack: lie on your side
//   1 the Weir     low and wide, it goes down in waves, over one weir and under the next: up and down
//   2 the Press    a straight round bore, and three presses in a row that beat: the brake
//   3 the Knot     it winds and climbs, with one of each: everything; and three small pylons instead of one
//   4 the drain    no pylon in it, no lamp, no sign, and its mouth is a hole in the wall like others that lead nowhere: relays.ts
// Drawn by systems/level/arms.ts and passages.ts from the same numbers.
//
// The chamber's coordinates: x to the right, z = d − CORE along your way in. In an arm: s along its way from the wall of the
// chamber, off to the right of its middle and up from it, as you fly from its way in to its way out.
import { TRAIN } from "./ground.ts";
import { hidden } from "./terrain.ts";
import type { Way } from "./flight.ts";
import type { World } from "../world.ts";
import { type Mission, type Enemy, F, USED } from "./types.ts";
import { DT, clamp, emit } from "./util.ts";
import { CORE, WIDE } from "./rail.ts";
import { bump } from "./player.ts";
import { past, rockAt } from "./mine.ts";

/** r: the great chamber's wall; fly: how close to it you get; y: how far up and down; tall: half the wall's height, over it the roof rises. */
export const MAIN = { r: WIDE, fly: WIDE - 26, y: 188, tall: 200, slope: 0.655, rise: 130 };
/** How high the roof is over the middle, so far from the core. */
export const roof = (R: number) => MAIN.tall + clamp((MAIN.r - R) * MAIN.slope, 0, MAIN.rise);
/** What stands in the middle: how close you get to it, and the columns over and under it. */
export const HEART = { near: 126, col: 70, from: 100 };

export type Gate = { s: number; len: number; kind: "slot" | "ledge" | "shutter"; at: number };
type Pt = [number, number];
interface Plan {
  name: string;
  /** The way over the ground: how far from the core, and how many degrees round it from ahead (to the right); first and last on the wall. round: how tightly it turns there. */
  way: Pt[]; round: number[];
  /** How high, along the way: [share of it, y]. */
  high: Pt[];
  /** Half its width and height, along the way: [share, w, h]. bore: it is round */ size: [number, number, number][]; bore?: boolean;
  /** Where the hall begins and ends (shares). */
  hall: Pt;
  gates: { at: number; len: number; kind: Gate["kind"]; off: number }[];
  /** What feeds the core's shield: [share, beside, above], and how thick it stands there; guns: [share, beside, 1 on the floor, −1 under the roof]. */
  cells: [number, number, number][]; r: number; guns: [number, number, number][];
}
const PLANS: Plan[] = [
  { name: "cooler", way: [[660, 30], [800, 30], [868, 50], [800, 70], [660, 70]], round: [0, 70, 90, 60, 0], high: [[0, 80], [0.25, 80], [0.62, 60], [1, 60]],
    size: [[0, 4.6, 17], [0.5, 4.6, 17], [0.55, 17, 30], [0.72, 17, 30], [0.77, 7, 9], [1, 7, 9]], hall: [0.53, 0.75],
    gates: [{ at: 0.065, len: 8, kind: "slot", off: 0 }, { at: 0.275, len: 26, kind: "slot", off: -1.6 }, { at: 0.42, len: 44, kind: "slot", off: 1.6 }], cells: [[0.65, -5, 0]], r: 5, guns: [] },
  { name: "weir", way: [[660, 110], [790, 110], [850, 131], [790, 150], [660, 150]], round: [0, 60, 90, 60, 0], high: [[0, 70], [0.06, 70], [0.17, 48], [0.26, 60], [0.37, 36], [0.46, 46], [0.58, 16], [1, 16]],
    size: [[0, 15, 7.5], [0.52, 15, 7.5], [0.57, 34, 13], [0.74, 34, 13], [0.79, 9, 7.5], [1, 9, 7.5]], hall: [0.55, 0.77],
    gates: [{ at: 0.065, len: 8, kind: "ledge", off: 4.6 }, { at: 0.22, len: 8, kind: "ledge", off: -4.6 }, { at: 0.33, len: 8, kind: "ledge", off: 4.6 }, { at: 0.44, len: 8, kind: "ledge", off: -4.6 }], cells: [[0.67, 0, 0]], r: 6, guns: [[0.75, -20, 1], [0.75, 20, 1]] },
  { name: "press", way: [[660, -150], [900, -150], [850, -131], [660, -130]], round: [0, 45, 55, 0], high: [[0, 0], [1, 0]],
    size: [[0, 9.5, 9.5], [0.44, 9.5, 9.5], [0.5, 26, 26], [0.64, 26, 26], [0.7, 9.5, 9.5], [1, 9.5, 9.5]], bore: true, hall: [0.44, 0.69],
    gates: [{ at: 0.08, len: 10, kind: "shutter", off: 0 }, { at: 0.16, len: 10, kind: "shutter", off: -1.9 }, { at: 0.24, len: 10, kind: "shutter", off: -3.8 }], cells: [[0.585, 0, 0]], r: 6, guns: [[0.66, 13, 1], [0.66, -13, -1]] },
  { name: "knot", way: [[660, -70], [770, -70], [800, -58], [905, -53], [860, -38], [770, -30], [660, -30]], round: [0, 45, 45, 50, 70, 50, 0], high: [[0, -80], [0.08, -80], [0.5, 10], [0.85, 60], [1, 60]],
    size: [[0, 8.5, 8.5], [0.5, 8.5, 8.5], [0.55, 24, 22], [0.76, 24, 22], [0.81, 8.5, 8.5], [1, 8.5, 8.5]], hall: [0.53, 0.79],
    gates: [{ at: 0.055, len: 8, kind: "ledge", off: 4.6 }, { at: 0.235, len: 14, kind: "slot", off: 0 }, { at: 0.36, len: 8, kind: "shutter", off: 1 }, { at: 0.47, len: 14, kind: "slot", off: -2 }], cells: [[0.62, -11, -8], [0.665, 11, 7], [0.71, -11, 9]], r: 4, guns: [[0.77, 14, 1], [0.78, -14, 1]] },
  { name: "drain", way: [[660, -90], [800, -90], [860, -100], [800, -110], [660, -110]], round: [0, 60, 80, 60, 0], high: [[0, -88], [0.15, -88], [0.5, -128], [0.75, -128], [1, -88]],
    size: [[0, 7.5, 6], [0.42, 7.5, 6], [0.47, 15, 12], [0.6, 15, 12], [0.65, 7.5, 6], [1, 7.5, 6]], hall: [0.45, 0.62],
    gates: [{ at: 0.2, len: 5, kind: "ledge", off: 2.4 }, { at: 0.33, len: 5, kind: "ledge", off: -2.4 }], cells: [], r: 0, guns: [] },
];

/** A way, laid out: a place every STEP metres, from FAR inside the chamber to FAR inside it again. h: where it leads (as m.look), k: how it bends (to the left, per metre). */
const STEP = 4, FAR = 24;
export interface Path { name: string; n: number; len: number; x: Float64Array; z: Float64Array; y: Float64Array; h: Float64Array; k: Float64Array; w: Float64Array; t: Float64Array; bore: boolean; gates: Gate[]; hall: Pt; cells: [number, number, number][]; r: number; guns: [number, number, number][];
  /** the door at the way out */ door: number }
const RAD = Math.PI / 180, ease = (t: number) => t * t * (3 - 2 * t);
const keyed = (l: number[][], u: number, c: number, soft: boolean) => { let i = 1; while (i < l.length - 1 && u > l[i][0]) i++; const a = l[i - 1], b = l[i], t = clamp((u - a[0]) / (b[0] - a[0] || 1), 0, 1); return a[c] + (b[c] - a[c]) * (soft ? ease(t) : t); };
function lay(P: Plan): Path {
  const V = P.way.map(([r, a]) => [r * Math.sin(a * RAD), r * Math.cos(a * RAD)]), out: { x: number; z: number; h: number; k: number }[] = [];
  // straight pieces and arcs: [from x, z, heading, length, bend]
  const legs: number[][] = []; let cx = V[0][0], cz = V[0][1];
  for (let i = 1; i < V.length; i++) {
    const [ax, az] = [V[i][0] - V[i - 1][0], V[i][1] - V[i - 1][1]], h = Math.atan2(-ax, az), L = Math.hypot(V[i][0] - cx, V[i][1] - cz);
    if (i === V.length - 1) { legs.push([cx, cz, h, L, 0]); break; }
    const h2 = Math.atan2(-(V[i + 1][0] - V[i][0]), V[i + 1][1] - V[i][1]), q = Math.atan2(Math.sin(h2 - h), Math.cos(h2 - h)), R = P.round[i], cut = R * Math.tan(Math.abs(q) / 2), go = L - cut;
    legs.push([cx, cz, h, go, 0]); cx += -Math.sin(h) * go; cz += Math.cos(h) * go; legs.push([cx, cz, h, R * Math.abs(q), Math.sign(q) / R]); cx = V[i][0] - Math.sin(h2) * cut; cz = V[i][1] + Math.cos(h2) * cut;
  }
  const len = legs.reduce((s, l) => s + l[3], 0), n = Math.floor((len + 2 * FAR) / STEP) + 1;
  for (let i = 0; i < n; i++) {
    let s = i * STEP - FAR, j = 0; while (j < legs.length - 1 && s > legs[j][3]) s -= legs[j++][3];
    const [x, z, h, , k] = legs[j]; if (!k) out.push({ x: x - Math.sin(h) * s, z: z + Math.cos(h) * s, h, k }); else { const a = h + k * s; out.push({ x: x + (Math.cos(a) - Math.cos(h)) / k, z: z + (Math.sin(a) - Math.sin(h)) / k, h: a, k }); }
  }
  const at = (f: (u: number) => number) => Float64Array.from(out, (_, i) => f(clamp((i * STEP - FAR) / len, 0, 1))), of = (k: "x" | "z" | "h" | "k") => Float64Array.from(out, (q) => q[k]);
  return { name: P.name, n, len, x: of("x"), z: of("z"), h: of("h"), k: of("k"), y: at((u) => keyed(P.high, u, 1, true)), w: at((u) => keyed(P.size, u, 1, false)), t: at((u) => keyed(P.size, u, 2, false)), bore: !!P.bore,
    gates: P.gates.map((g) => ({ s: g.at * len, len: g.len, kind: g.kind, at: g.off })), hall: [P.hall[0] * len, P.hall[1] * len], cells: P.cells.map((c) => [c[0] * len, c[1], c[2]]), r: P.r, guns: P.guns.map((c) => [c[0] * len, c[1], c[2]]), door: len - 9 };
}
export const ARMS: Path[] = PLANS.map(lay);

/** The way at s: its middle, where it leads, how it bends, half its width and height. (One object, used again and again.) */
export interface Spot { x: number; z: number; y: number; h: number; k: number; w: number; t: number }
const spot0: Spot = { x: 0, z: 0, y: 0, h: 0, k: 0, w: 0, t: 0 }, spot1: Spot = { ...spot0 }, LEAD = 0.6;
export function at(i: number, s: number, o: Spot = spot0): Spot {
  const A = ARMS[i], q = clamp((s + FAR) / STEP, 0, A.n - 1.0001), j = Math.floor(q), f = q - j, m = (a: Float64Array) => a[j] + (a[j + 1] - a[j]) * f;
  o.x = m(A.x); o.z = m(A.z); o.y = m(A.y); o.w = m(A.w); o.t = m(A.t); o.k = A.k[f < 0.5 ? j : j + 1];
  const d = A.h[j + 1] - A.h[j]; o.h = A.h[j] + Math.atan2(Math.sin(d), Math.cos(d)) * f; return o;
}
/** A place in an arm → the chamber's x, y, z. */
export function place(i: number, s: number, off = 0, up = 0): [number, number, number] { const q = at(i, s); return [q.x + Math.cos(q.h) * off, q.y + up, q.z + Math.sin(q.h) * off]; }
/** The chamber's x, y, z → s, off, up in an arm; s0: about where. */
export function find(i: number, x: number, y: number, z: number, s0: number): [number, number, number] {
  const A = ARMS[i]; let s = clamp(s0, -FAR, A.len + FAR), off = 0; for (let n = 0; n < 5; n++) { const q = at(i, s), dx = x - q.x, dz = z - q.z, l = -Math.sin(q.h) * dx + Math.cos(q.h) * dz; off = Math.cos(q.h) * dx + Math.sin(q.h) * dz; s += clamp(l, -30, 30) / Math.max(0.3, 1 + q.k * off); if (Math.abs(l) < 0.005) break; }
  return [s, off, y - at(i, s).y];
}
// which way is nearest, on a net over the ground: for shots, which know nothing of where they are
const CELL = 8, SPAN = 1000, NN = (2 * SPAN) / CELL, NET = new Int32Array(NN * NN).fill(-1);
{ const D = new Float32Array(NN * NN).fill(1e9); ARMS.forEach((A, i) => { for (let j = 0; j < A.n; j++) { const a = Math.floor((A.x[j] + SPAN) / CELL), b = Math.floor((A.z[j] + SPAN) / CELL), r = 7; for (let u = a - r; u <= a + r; u++) for (let v = b - r; v <= b + r; v++) { if (u < 0 || v < 0 || u >= NN || v >= NN) continue; const d = Math.hypot((u + 0.5) * CELL - SPAN - A.x[j], (v + 0.5) * CELL - SPAN - A.z[j]), k = u * NN + v; if (d < D[k]) { D[k] = d; NET[k] = i * 4096 + j; } } } }); }
/** Which arm is near there, and where in it (null: none). */
export function near(x: number, z: number): [number, number] | null { const u = Math.floor((x + SPAN) / CELL), v = Math.floor((z + SPAN) / CELL); if (u < 0 || v < 0 || u >= NN || v >= NN) return null; const q = NET[u * NN + v]; return q < 0 ? null : [q >> 12, (q & 4095) * STEP - FAR]; }

/** The hole in a gate now: its middle across and up, half its width and height. A ship is 2 to each side and 0.45 up and down. (The presses stand open for a good two seconds of every four.) */
export function hole(i: number, g: Gate, t: number): { u: number; y: number; w: number; h: number } {
  const q = at(i, g.s);
  if (g.kind === "slot") return { u: g.at, y: 0, w: 1.3, h: q.t };
  if (g.kind === "ledge") return { u: 0, y: g.at, w: q.w, h: 1.9 };
  const b = Math.sin((t / 120) * 1.5 + g.at); return { u: 0, y: 0, w: q.w * clamp(b * 1.6 + 0.55, 0, 1), h: q.t };
}
/** Where you are in an arm: 0 the way in, 1 the hall, 2 the way out. */
export const part = (i: number, s: number) => (s < ARMS[i].hall[0] ? 0 : s <= ARMS[i].hall[1] ? 1 : 2);
/** Does its pylon still stand? */
export const alive = (m: Mission, i: number) => ((m.boss.cells >> i) & 1) === 1;

/** Can you fly in? (The one without a pylon is never shut.) */
export const opened = (m: Mission, i: number) => i > 3 || alive(m, i);

/** Is there a wall here? For shots. In the chamber, in one of the arms, and not in a gate or a closed door. */
export function solid(m: Mission, x: number, y: number, z: number): boolean {
  if (m.route === 1) return rockAt(x, y, z + CORE);
  const R = Math.hypot(x, z); if (R < MAIN.r - 3) return Math.abs(y) > roof(R) || (R < 54 && Math.abs(y) > 132);
  const q = near(x, z); if (!q) return true; const i = q[0], A = ARMS[i], [s, off, up] = find(i, x, y, z, q[1]), c = at(i, s);
  if (s < -FAR + 1 || s > A.len + FAR - 1 || (A.bore ? Math.hypot(off / c.w, up / c.t) > 1 : Math.abs(off) > c.w || Math.abs(up) > c.t)) return true;
  if (Math.abs(s - A.door) < DOOR && m.boss.doors[i] < 0.8) return true;
  for (const g of A.gates) if (Math.abs(s - g.s) < g.len / 2) { const h = hole(i, g, m.t); return Math.abs(off - h.u) > h.w || Math.abs(up - h.y) > h.h; }
  return false;
}
const DOOR = 3;
/** Which arm something belongs to that stands in one (−1: the chamber). */
export const armOf = (e: Enemy) => (e.path >= 10 ? e.path - 10 : -1);
/** Nothing stands between you and it: both in the chamber, or both in the same hall. */
export function inSight(w: World, e: Enemy): boolean {
  const m = w.m!; if (!m.arena) return true; if (m.route === 1) return past([w.ship.x, w.ship.y, m.d], [e.x, e.y, e.d]) >= 1; if (m.train) return !hidden(w.ship.x, w.ship.y, m.d - TRAIN.d, e.x, e.y, e.d - TRAIN.d); const a = armOf(e); if (a !== m.arm) return false; if (a < 0) return true;
  const h = ARMS[a].hall, s = m.was[1] ?? 0; return s > h[0] - 30 && s < h[1] + 90;
}
/** Where the way into an arm is, in the chamber (out: the way out). */
export const mouth = (i: number, out = false): [number, number, number] => { const [x, y, z] = place(i, out ? ARMS[i].len + 6 : -6); return [x, y, CORE + z]; };
/** Where the crown over an arm's way in feeds its beam to the core. */
export const crown = (i: number): [number, number, number] => { const [x, y, z] = place(i, -20); return [x, y + (y > 60 ? -1 : 1) * (ARMS[i].t[0] + 30), z]; };

/** Is it on its way into an arm? Which one (+ 8: by the door it left open), or −1: ahead of you, not too far beside, and you fly towards it. */
const WAYS = [0, 1, 2, 3, 4, 8, 9, 10, 11, 12];
export function intoMouth(w: World): number {
  const m = w.m!, s = w.ship, z = m.d - CORE, V = Math.hypot(m.gv[0], m.gv[1]) || 1;
  for (const k of WAYS) {
    const i = k & 7; if (!opened(m, i) || (k > 7 && m.boss.doors[i] < 0.95)) continue;
    const q = at(i, k > 7 ? ARMS[i].len : 0), sg = k > 7 ? -1 : 1, fx = -Math.sin(q.h) * sg, fz = Math.cos(q.h) * sg, dx = s.x - q.x, dz = z - q.z, far = -(dx * fx + dz * fz), off = (dx * fz - dz * fx), dy = s.y - q.y;
    const fp = (m.gv[0] * fx + m.gv[1] * fz) / V; if (far < -30 || far > 340 || fp < 0.6) continue;
    const t = Math.max(0, far) / fp, slip = (m.gv[0] * fz - m.gv[1] * fx) / V, f = Math.max(0, far);
    if (Math.abs(off) < q.w + 8 + f * 0.45 && Math.abs(dy) < q.t + 6 + f * 0.4 && Math.abs(off + slip * t) < 52 + q.w && Math.abs(dy + (s.vy / V) * t) < 52 + q.t) return k;
  }
  return -1;
}
/** The corridor you are in, for flight.ts: inside an arm wholly, and before its mouth more and more, like a funnel. */
export function wayAt(w: World): Way | null {
  const m = w.m!, s = w.ship; if (m.mode !== 2 || !m.arena) return null;
  if (m.arm >= 0) {
    const i = m.arm, dir = m.was[3] ?? 1, [S, off, up] = find(i, s.x, s.y, m.d - CORE, m.was[1] ?? 0), q = at(i, S), thin = part(i, S) !== 1;
    return { c: 1, to: dir > 0 ? q.h : q.h + Math.PI, bend: q.k * dir, off: off * dir, offy: up, lim: Math.max(1, q.w - 2), limy: Math.max(1, q.t - (thin ? 0.8 : 2)) };
  }
  const k = intoMouth(w); if (k < 0) return null;
  const i = k & 7, dir = k > 7 ? -1 : 1, q = at(i, dir < 0 ? ARMS[i].len : 0), dx = s.x - q.x, dz = m.d - CORE - q.z, far = -dir * (-Math.sin(q.h) * dx + Math.cos(q.h) * dz), c = clamp((290 - far) / 220, 0, 1); if (c <= 0) return null;
  const more = Math.max(0, far) * 0.5; return { c: ease(c), to: dir > 0 ? q.h : q.h + Math.PI, bend: 0, off: dir * (Math.cos(q.h) * dx + Math.sin(q.h) * dz), offy: s.y - q.y, lim: q.w - 2 + more, limy: q.t - 0.8 + more };
}

/** You, in the rooms: walls you slide along, gates that stop you, corners it helps you round. After you have moved. */
export function confine(w: World) {
  const m = w.m!, s = w.ship, z = m.d - CORE, b = m.boss;
  const c = Math.abs(Math.cos(s.roll)), n = Math.abs(Math.sin(s.roll)), wide = 2 * c + 0.45 * n, high = 2 * n + 0.45 * c;
  // the door at the end of a way: it opens once you have been in the hall, stays open while there is something left to do in there, and shuts behind you when there is not
  for (let i = 0; i < 5; i++) { const on = m.arm === i ? b.doors[i] > 0.999 || (m.was[1] ?? 0) > ARMS[i].hall[0] : alive(m, i) && b.doors[i] > 0.999; b.doors[i] = clamp(b.doors[i] + (on ? DT * 1.6 : -DT * 1.2), 0, 1); }
  if (m.arm < 0) {
    const k = intoMouth(w);
    if (k >= 0) { const i = k & 7, e = k > 7 ? ARMS[i].len : 0, [S, off, up] = find(i, s.x, s.y, z, e), q = at(i, S); if (Math.abs(S - e) < 12 && Math.abs(off) < q.w && Math.abs(up) < q.t) { m.arm = i; m.was = [i, S, off, k > 7 ? -1 : 1]; m.wall = 0; return; } if (Math.hypot(s.x, z) > MAIN.r - 90) return; }
    return wallAt(w, z);
  }
  const i = m.arm, A = ARMS[i], S0 = m.was[1] ?? 0, off0 = m.was[2] ?? 0; let [S, off, y] = find(i, s.x, s.y, z, S0), q = at(i, S), dir = m.was[3] ?? 1; y += LEAD * (q.y - at(i, S0, spot1).y); // (where the way climbs or falls it takes you along, most of the way: the rest is yours)
  if (S < -14 || S > A.len + 14) { m.arm = -1; m.was = []; return; }
  const along = -Math.sin(q.h) * m.gv[0] + Math.cos(q.h) * m.gv[1], side = Math.cos(q.h) * m.gv[0] + Math.sin(q.h) * m.gv[1]; if (Math.abs(along) > 6) dir = Math.sign(along);
  let hit = 0; const met = (speed: number) => { hit = Math.max(hit, speed); }; // met a wall, this fast
  // the walls beside you, over and under you
  if (A.bore) { const R = Math.hypot(off, y), lim = Math.max(0.3, q.w - 1.5); if (R > lim) { const a = off / R, e = y / R, out = side * a + s.vy * e; met(Math.min(CRASH - 4, out)); off = a * lim; y = e * lim; if (out > 0) { s.vy -= e * out; if (m.push[1] * e > 0) m.push[1] = 0; } } }
  else {
    const lim = Math.max(0.2, q.w - wide); if (Math.abs(off) > lim) { met(Math.min(TOUCH, Math.sign(off) * side)); off = Math.sign(off) * lim; }
  }
  // the pylons
  if (alive(m, i) && Math.abs(S - (A.hall[0] + A.hall[1]) / 2) < 200) for (const e of m.e) if (armOf(e) === i && e.k === 16) { const c = A.cells[e.mi]; if (!c || (Math.abs(y - c[2]) > 9 && A.cells.length > 1)) continue; const du = off - c[1], ds = S - c[0], R = Math.hypot(du, ds), r = A.r + 2; if (R < r) { met(R > r - 1.6 && Math.abs(du) > Math.abs(ds) ? TOUCH : w.speed * 0.6); off = c[1] + (du / (R || 1)) * r; S = c[0] + (ds / (R || 1)) * r; } }
  // the next gate on your way draws you to its hole a little, and stops you if you miss it
  for (const g of A.gates) {
    const h = hole(i, g, m.t), half = g.len / 2, ahead = (g.s - S) * dir - half;
    if (ahead > 0 && ahead < 58) { const k = DT * 2 * clamp((58 - ahead) / 25, 0, 1); off += (h.u - off) * k; y += (h.y - y) * k * 1.3; }
    if (Math.abs(S - g.s) < half + 1.5) {
      if (g.kind === "slot" && n > 0.9) m.used |= USED.bank;
      // how far beside the hole you are; a wing's breadth of it only scrapes: you slip in
      const fits = h.w > wide - 0.35 && h.h > high - 0.35, by = Math.max(Math.abs(off - h.u) - Math.max(0.2, h.w - wide), Math.abs(y - h.y) - Math.max(0.2, h.h - high)), inside = Math.abs(S0 - g.s) < half + 1.45 && Math.abs(off0 - h.u) < h.w + 3;
      if (fits && by <= 0) continue;
      if (fits && by < 1.2 && !inside) met(TOUCH + 4 * by);
      if (!inside && !(fits && by < 1.2)) { S = g.s + Math.sign(S0 - g.s || -dir) * (half + 1.5); met(Math.abs(along)); }
      else { if (inside && !fits) met(g.kind === "shutter" ? (h.w < wide ? CRASH + 1 : 0) : TOUCH + 5); /* caught in the press; or lying wrong in a gap */ off = h.u + clamp(off - h.u, -Math.max(0, h.w - wide), Math.max(0, h.w - wide)); y = h.y + clamp(y - h.y, -Math.max(0, h.h - high), Math.max(0, h.h - high)); }
      break;
    }
  }
  if (b.doors[i] < 0.6 && Math.abs(S - A.door) < DOOR + 1.5 && S0 < A.door) { S = A.door - DOOR - 1.5; met(along); }
  q = at(i, S); if (!A.bore && Math.abs(y) > q.t - high) { met(Math.min(Math.abs(s.vy), CRASH - 4)); y = Math.sign(y) * Math.max(0, q.t - high); if (s.vy * y > 0) s.vy = 0; if (m.push[1] * y > 0) m.push[1] = 0; }
  s.x = q.x + Math.cos(q.h) * off; m.d = CORE + q.z + Math.sin(q.h) * off; s.y = q.y + y; m.was = [i, S, off, dir];
  strike(w, hit);
}
/** How fast you may meet a wall, straight on: up to TOUCH it costs nothing (braking, you can feel your way along), above
 *  CRASH it is the end of the ship. In between you scrape along it, and it hurts a little. */
export const TOUCH = 16, CRASH = 38;
function strike(w: World, v: number) {
  const m = w.m!, s = w.ship; if (v <= 0 || m.mode !== 2) return;
  if (v > CRASH && m.inv <= 0) { m.hull = 0; m.shake = 1; }
  else if (v > TOUCH && m.inv <= 0) { bump(m, 0.04 + 0.08 * clamp((v - TOUCH) / (CRASH - TOUCH), 0, 1), s, s); m.gv[0] *= 0.6; m.gv[1] *= 0.6; }
  else if (m.t % 5 === 0 && v > 5) { emit(m, F.spark, s.x + Math.cos(m.look), s.y - 0.4, m.d + Math.sin(m.look), { a: 1 }); m.shake = Math.max(m.shake, 0.1); }
}
/** The chamber's wall, and the core with its rings: you slide along them. (Before you get there the ship turns back: flight.ts) */
function wallAt(w: World, z: number) {
  const m = w.m!, s = w.ship, R = Math.hypot(s.x, z) || 1, ox = s.x / R, oz = z / R, D = Math.hypot(R, s.y);
  if (R > MAIN.fly) { s.x = ox * MAIN.fly; m.d = CORE + oz * MAIN.fly; const o = m.gv[0] * ox + m.gv[1] * oz; if (o > 0) { m.gv[0] -= ox * o; m.gv[1] -= oz * o; } strike(w, Math.min(TOUCH, o)); }
  if (Math.abs(s.y) > HEART.from && R < HEART.col) { s.x = ox * HEART.col; m.d = CORE + oz * HEART.col; } // the column over the core
  if (D < HEART.near) { const k = HEART.near / (D || 1); s.x *= k; s.y *= k; m.d = CORE + z * k; }
}
