// mine.ts — the second way out of the level: following a trace, deeper into the asteroids, to a station inside one of them.
// This file is only numbers (level1.ts reads it before anything else is there); what happens: mineplay.ts, deepplay.ts.
// All of it on a way of its own (spurs.ts, MINE); places here are metres from where that way begins.
//
//      0   among tight rocks, after the trace: the quick ones (wasp.ts) and swarms
//   2000   the great asteroid: in at the mouth of the mine. A bored shaft, two fences of drill light
//   2560   a gallery crosses: ore skips on their belts, to and fro, and guns behind them
//   2960   the drill shaft: fence after fence of cutting light, swinging, one like a screw. Shoot the head on the wall, or fly between
//   3600   three crushers in a row, one beat apart: whoever finds the beat of the first is in time for the others
//   3900   the ore hall: a gunship, guns, skips
//   4590   the tight shaft: slits to lie on your side for, and between them curtains of charge that want the shield of their colour
//   5160   the cavern with the station in its middle, and the engine that dug all this on it (digger.ts). You fly freely there
//   6450   the deep shaft, which they had plugged up: deep.ts. At its bottom is what they found (queen.ts)
//  21400   out, fast, before the fire (the drives' tip)   23160 out of the rock: the planet ahead, and the carrier, whole, on its way down to it
import type { Ev } from "./level1.ts";
import { rngOf, type Solid } from "./solids.ts";
import { MINE } from "./spurs.ts";
import * as deep from "./deep.ts";

const A = MINE.at;
/** Places on it, in metres from its beginning. */
export const PLACE = { mouth: 2000, gallery: [2570, 2930], drills: 2960, crush: 3590, hall: [3910, 4560], tight: 4590, neck: 5150, in: 5306, out: 6414, shaft: 21400, exit: 23160, end: 24460 } as const;
/** The cavern. d: its middle on the way; r: its wall; fly: how close to it you get; lo, hi: how low and high; floor, top: where they are;
 *  spire: how thick the station in the middle is, near: how close to that you get. */
export const CAVE = { d: A + 5860, r: 560, fly: 514, lo: -100, hi: 128, floor: -165, top: 215, spire: 40, near: 62 };

/** How far you may fly: [d, half width, lowest, highest]. The rock stands some 12 m further out (systems/level/minerock.ts). */
const OPEN = [66, -34, 44] as const, BORE = [25, -16, 18] as const, WIDE = [46, -24, 32] as const, HALL = [60, -32, 44] as const, TIGHT = [20, -14, 16] as const, NECK = [15, -11, 12] as const, FAST = [31, -20, 23] as const;
export const room: [number, number, number, number][] = ([
  [0, ...OPEN], [1700, ...OPEN], [1960, 30, -18, 22], [2020, ...BORE], [2550, ...BORE], [2610, ...WIDE], [2890, ...WIDE], [2960, ...BORE], [3880, ...BORE], [3950, ...HALL], [4510, ...HALL], [4590, ...TIGHT], [5130, ...TIGHT], [5170, ...NECK], [5306, ...NECK],
  [6414, ...NECK], ...deep.room,
  [21360, ...FAST], [23110, ...FAST], [23210, ...OPEN],
] as [number, number, number, number][]).map(([s, w, lo, hi]) => [A + s, w, lo, hi]);
/** How fast it goes: [d, metres a second at cruise]. */
export const speeds: [number, number][] = [[A, 64], [A + 1900, 66], [A + 3560, 62], [A + 4600, 58], [A + 5100, 56], [A + 5300, 72], [A + 6420, 70], ...deep.speeds.map(([s, v]): [number, number] => [A + s, v]), [A + PLACE.shaft, 72], [A + PLACE.exit, 72], [A + PLACE.exit + 350, 118]];
/** Where there is a roof: [from, to] in d. */
export const inside: [number, number][] = [[A + PLACE.mouth + 10, A + PLACE.exit]];
/** How far of it runs among the rocks, in the open: they leave it room (systems/level/field.ts). */
export const open: [number, number] = [0, 1960];
/** Nothing of the sky is to be seen here. */
export const closed = (d: number) => d > A + PLACE.mouth + 420 && d < A + PLACE.exit - 1500;

// ── what stands and moves in the shafts ──
/** Fences of cutting light: a row of beams, n of them, step apart, from heads on the wall; they swing together, each a little later (lag, rad) than
 *  the one before. a: where on the wall (0 right, ¼ turn: above); swing: how far to each side; w: how quickly. One head carries them all: shot, they are out. */
export interface Fence { s: number; n: number; step: number; a: number; swing: number; w: number; ph: number; lag: number }
const Q = Math.PI / 2, fence = (s: number, n: number, a: number, swing: number, w: number, ph = 0, lag = 0, step = 9): Fence => ({ s, n, step, a: a * Q, swing, w, ph, lag });
export const FENCES: Fence[] = [
  // the first two are slow, and alone
  fence(2150, 3, 1, 0.5, 1.0), fence(2380, 4, 2, 0.5, 1.1, 1),
  // the drill shaft: from above; from both sides; the screw; from below and above; and all of it
  fence(3010, 5, 1, 0.6, 1.3), fence(3125, 4, 0, 0.5, 1.3, 0), fence(3130, 4, 2, 0.5, 1.3, 0), fence(3240, 12, 1, 0.62, 1.2, 0, 0.42, 8), fence(3390, 5, 3, 0.55, 1.5, 2), fence(3455, 5, 0.5, 0.5, 1.4, 0), fence(3512, 5, 2.5, 0.5, 1.4, 1.6),
  // in the tight shaft, and one before the cavern
  fence(4985, 6, 1, 0.5, 1.2, 0.5, 0.3),
];
/** Beam j of a fence at tick t: from the wall to the wall, [x0, y0, x1, y1]. */
export function beamAt(F: Fence, j: number, t: number, o: number[] = [0, 0, 0, 0]): number[] {
  const [w, lo, hi] = tubeAt(F.s + j * F.step), cy = (lo + hi) / 2, W = w + 9, H = (hi - lo) / 2 + 9, x = W * Math.cos(F.a), y = H * Math.sin(F.a), q = Math.atan2(-y, -x) + F.swing * Math.sin((t / 120) * F.w + F.ph - j * F.lag), dx = Math.cos(q), dy = Math.sin(q);
  // to where it meets the wall again (an ellipse)
  const a = (dx / W) ** 2 + (dy / H) ** 2, b = 2 * ((x * dx) / W ** 2 + (y * dy) / H ** 2), l = -b / a; o[0] = x; o[1] = cy + y; o[2] = x + dx * l; o[3] = cy + y + dy * l; return o;
}
/** The room at s metres (as roomAt in level1.ts). */
export function tubeAt(s: number): [number, number, number] { const d = A + s; let i = 1; while (i < room.length - 1 && d > room[i][0]) i++; const a = room[i - 1], b = room[i], t = Math.min(1, Math.max(0, (d - a[0]) / (b[0] - a[0] || 1))); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]; }

/** Crushers: two jaws, over and under, that meet and part. half: the gap at rest, by: how far it opens and shuts; they beat every 2π/w seconds. */
export const JAW = { half: 8.2, by: 10.2, w: 1.45, thick: 9 };
const JAWS = [3650, 3745, 3840];
/** How far open the i-th stands at tick t (half its gap, never under 0). */
export const jawGap = (i: number, t: number) => Math.max(0, JAW.half + JAW.by * Math.sin((JAW.w * t) / 120 - i * ((95 / 61) * JAW.w)));

/** Slits in a wall of steel: upright, as wide as a ship is high. x: where. Lie on your side. */
export interface Slit { s: number; x: number; half: number; len: number }
export const SLITS: Slit[] = [{ s: 4690, x: -7, half: 1.65, len: 10 }, { s: 4880, x: 8, half: 1.65, len: 10 }, { s: 5090, x: -2, half: 1.65, len: 22 }];
/** Curtains of charge across the whole shaft: the shield of their colour (0 blue, 1 violet) drinks them. */
export const CURTAINS: { s: number; pol: 0 | 1 }[] = [{ s: 4640, pol: 0 }, { s: 4785, pol: 1 }, { s: 4950, pol: 0 }];

/** Guns: [s, x, 1 on the floor, −1 under the roof, charge]. They stand on brackets of their own (systems/level/minegear.ts). */
export const GUNS: [number, number, number, number?][] = [
  [2440, 0, -1], [2700, 38, 1], [2735, -38, 1, 0], [2850, 38, -1, 1], [2880, -36, 1], [3340, 0, 1], [3570, 0, -1, 1],
  [4080, 48, 1], [4110, -48, 1, 1], [4260, 50, -1], [4300, -50, -1, 0], [4440, 46, 1, 0], [4470, -46, 1],
];
/** How low and high a gun's foot is. */
export const gunY = (s: number, up: number) => { const [, lo, hi] = tubeAt(s); return up > 0 ? lo - 5 : hi + 5; };
/** Where the quick ones wait. */
export const WASPS = [330, 900, 1220, 4010];
/** Skips: ore carriers on belts and rails across the way, to and fro: [s, x, y, how far, how quickly, phase]. */
export const SKIPS: [number, number, number, number, number, number][] = [
  [2650, 0, -8, 44, 0.85, 0], [2650, 0, -8, 44, 0.85, 3.14], [2720, 0, 14, 42, 0.7, 1], [2790, 0, 0, 44, 0.95, 2], [2790, 0, 0, 44, 0.95, 5.1], [2860, 0, -14, 42, 0.8, 0.6], [2862, 0, 18, 42, 0.8, 3.4],
  [4060, 0, 18, 50, 0.6, 0], [4180, 0, -10, 52, 0.65, 1.4], [4180, 0, -10, 52, 0.65, 4.5], [4330, 0, 6, 50, 0.7, 2.2], [4420, 0, -18, 50, 0.7, 0], [4420, 0, 24, 50, 0.7, 2],
];
/** What has come down in the way out: [s, "b" a girder across, "x" / "y" a gate stuck half shut, where its gap is] */
const FALL: [number, "b" | "x" | "y", number][] = ([[290, "b", 12], [470, "b", -9], [610, "x", -9], [800, "b", 9], [820, "b", -16], [1000, "y", 6], [1170, "x", 11], [1310, "b", 0], [1470, "y", -5], [1600, "b", 13]] as [number, "b" | "x" | "y", number][]).map(([s, k, g]) => [PLACE.shaft + s, k, g]);

/** A line that is free of rocks, from the beginning to the mouth: nobody shows it to you, but it is there. */
export const line = (s: number): [number, number] => { const k = Math.min(1, s / 260) * Math.min(1, Math.max(0, (1760 - s) / 160)); return [26 * Math.sin(s / 150) * k, 12 * Math.sin(s / 118 + 1) * k]; };

/** What stands in the way. */
export const solids: Solid[] = (() => {
  const o: Solid[] = [], r = rngOf(4711);
  const rock = (s: number, x: number, y: number, R: number) => o.push({ t: "rock", d: A + s, hd: R, x, y, hw: R, hh: R, r: R, seed: Math.floor(r() * 1e6) });
  // the tight field: small ones all over your way but for that line, big ones that make walls of it
  for (let i = 0; i < 250; i++) {
    const s = 250 + r() * 1500, big = r() < 0.3, R = big ? 13 + r() * 21 : 3.5 + r() * 7.5, a = r() * Math.PI * 2, q = big ? 22 + r() * 70 : r() * 74, x = Math.cos(a) * q, y = Math.sin(a) * q * 0.72 + 3;
    const free = (k: number) => { const L = line(s + k); return Math.hypot(x - L[0], y - L[1]) > R * 1.06 + 9.5 - Math.abs(k) * 0.05; };
    if (!free(0) || !free(-R) || !free(R) || o.some((p) => p.r! + R > 24 && Math.hypot(p.d - A - s, p.x - x, p.y - y) < (p.r! + R) * 0.8)) continue; rock(s, x, y, R);
  }
  // crushers, skips
  JAWS.forEach((s, i) => { const [w, lo, hi] = tubeAt(s), ph = -i * ((95 / 61) * JAW.w), cy = (lo + hi) / 2, hh = 26; for (const k of [1, -1]) o.push({ t: "door", mine: "jaw", d: A + s, hd: JAW.thick / 2, x: 0, y: cy + k * (JAW.half + hh), hw: w + 14, hh, rot: k > 0 ? 2 : 0, mv: { ax: "y", amp: JAW.by, w: JAW.w, ph: k > 0 ? ph : ph + Math.PI } }); });
  for (const [s, x, y, amp, w, ph] of SKIPS) o.push({ t: "box", mine: "skip", d: A + s, hd: 8, x, y, hw: 7, hh: 5, mv: { ax: "x", amp, w, ph } });
  // props that stand in the first shaft, and pillars of rock left standing in the gallery and the hall
  for (const [s, x] of [[2270, -9], [2460, 10], [2975, 0]]) o.push({ t: "box", mine: "strut", d: A + s, hd: 1.6, x, y: 1, hw: 1.6, hh: 34 });
  for (const [s, x] of [[2755, 22], [4140, -20], [4245, 26], [4380, -8]]) o.push({ t: "box", mine: "strut", d: A + s, hd: 3, x, y: 4, hw: 3, hh: 60 });
  // the slits: a wall of steel to the left of each, and one to the right
  for (const q of SLITS) { const [w, lo, hi] = tubeAt(q.s), L = -w - 14, R = w + 14, cy = (lo + hi) / 2; for (const [a, b] of [[L, q.x - q.half], [q.x + q.half, R]]) o.push({ t: "box", mine: "slit", d: A + q.s, hd: q.len / 2, x: (a + b) / 2, y: cy, hw: (b - a) / 2, hh: (hi - lo) / 2 + 14 }); }
  // the deep shaft: props, girders that came down, a gate; and what hangs in the dark
  for (const [s, x] of deep.PROPS) o.push({ t: "box", mine: "strut", d: A + s, hd: 1.6, x, y: 1, hw: 1.6, hh: 34 });
  deep.rubble(rngOf(815)).forEach(([s, x, y, R]) => rock(s, x, y, R));
  // the way out
  for (const [s, k, g] of [...deep.GIRDERS.map(([s, y]): [number, "b" | "x" | "y", number] => [s, "b", y]), [deep.GATE[0], "y", deep.GATE[1]] as [number, "y", number], ...FALL]) {
    const [w, lo, hi] = tubeAt(s), W = w + 14, T = hi + 14, B = lo - 14, h = k === "x" ? 11 : 9.5;
    if (k === "b") o.push({ t: "beam", mine: "fallen", d: A + s, hd: 3, x: 0, y: g, hw: W, hh: 3.2 });
    else if (k === "y") o.push({ t: "door", mine: "gate", d: A + s, hd: 3, x: 0, y: (g + h + T) / 2, hw: W, hh: (T - g - h) / 2, rot: 2 }, { t: "door", mine: "gate", d: A + s, hd: 3, x: 0, y: (B + g - h) / 2, hw: W, hh: (g - h - B) / 2, rot: 0 });
    else o.push({ t: "door", mine: "gate", d: A + s, hd: 3, x: (g + h + W) / 2, y: (T + B) / 2, hw: (W - g - h) / 2, hh: (T - B) / 2, rot: 1 }, { t: "door", mine: "gate", d: A + s, hd: 3, x: (-W + g - h) / 2, y: (T + B) / 2, hw: (g - h + W) / 2, hh: (T - B) / 2, rot: 3 });
  }
  return o;
})();

/** What happens along it: like the level's own script (level1.ts), `at` in d. (The wasps, and the fences' heads: mineplay.ts.) */
export const script: Ev[] = ([
  { at: 0, cp: 11 },
  { at: 180, wave: "swarmer", n: 10, path: 7, gap: 0.16, dx: 6, x: -26, y: 4 },
  { at: 560, wave: "interceptor", n: 6, path: 3, gap: 0.36, dx: 7 },
  { at: 760, wave: "swarmer", n: 14, path: 7, gap: 0.12, dx: 4.6, x: -30, y: -4 },
  { at: 1080, wave: "interceptor", n: 6, path: 1, gap: 0.33, dy: -4.3, pol: 0 },
  { at: 1330, wave: "swarmer", n: 18, path: 7, gap: 0.1, dx: 4, x: -34, y: 2 },
  { at: 1560, wave: "interceptor", n: 5, path: 2, gap: 0.26, dx: 7, x: -14, pol: 1 },
  // the mouth: they come out at you
  { at: PLACE.mouth - 130, cp: 12 },
  { at: PLACE.mouth - 110, wave: "swarmer", n: 12, path: 7, gap: 0.14, dx: 3.2, x: -18, y: 0 },
  { at: 2200, wave: "interceptor", n: 5, path: 2, gap: 0.3, dx: 5, x: -10 },
  { at: 2500, wave: "swarmer", n: 14, path: 7, gap: 0.14, dx: 4.6, x: -30, y: 2 },
  { at: 2640, wave: "interceptor", n: 6, path: 2, gap: 0.3, dx: 8, x: -20, pol: 0 },
  { at: 3300, wave: "swarmer", n: 10, path: 7, gap: 0.2, dx: 3, x: -14, y: 0 },
  // the hall
  { at: PLACE.hall[0] - 30, cp: 13 },
  { at: PLACE.hall[0], gunship: true, path: 4, x: 4, y: 8, pol: 1 },
  { at: 4030, wave: "swarmer", n: 16, path: 7, gap: 0.12, dx: 4.6, x: -34, y: 6 },
  { at: 4240, wave: "interceptor", n: 7, path: 0, gap: 0.29, dy: 4.6 },
  { at: PLACE.neck - 6, cp: 14 },
  // the deep
  { at: deep.DEEP.dark, cp: 16 }, { at: deep.DEEP.grown, cp: 17 }, { at: deep.DEEP.nest + 60, cp: 18 },
  ...GUNS.map(([s, x, up, pol]) => ({ at: s - 430, turret: true as const, x, y: gunY(s, up), d: A + s, up, pol })),
] as Ev[]).map((q) => ({ ...q, at: q.at + A }));

/** Where you start again: checkpoints 11, 12, … 19. 15, the deep shaft, and 19, the way out, are reached by what happens, not by the script. */
export const checkpoints: number[] = [0, PLACE.mouth - 130, PLACE.hall[0] - 30, PLACE.neck - 6, deep.DEEP.at + 40, deep.DEEP.dark, deep.DEEP.grown, deep.DEEP.nest + 60, PLACE.shaft + 10].map((s) => A + s);

/** Is there rock, or the station, at a place in the cavern (x, y, d)? For shots. The two shafts are open. */
export function rockAt(x: number, y: number, d: number): boolean {
  const z = d - CAVE.d, R = Math.hypot(x, z); if (R < CAVE.spire - 2) return true;
  if (R > CAVE.r - 14) return !(Math.abs(x) < 24 && Math.abs(y) < 22 && R < CAVE.r + 130);
  return y < CAVE.floor || y > CAVE.top + 40 * (1 - (R / CAVE.r) ** 2);
}
/** How far from a to b (x, y, d) one gets before the station in the middle, 0 … 1 (1: all the way). */
export function past(a: number[], b: number[], r: number = CAVE.spire): number {
  const ax = a[0], az = a[2] - CAVE.d, dx = b[0] - a[0], dz = b[2] - a[2], A2 = dx * dx + dz * dz, B = ax * dx + az * dz, C = ax * ax + az * az - r * r, D = B * B - A2 * C; if (A2 < 1e-6 || D <= 0 || C < 0) return 1;
  const t = (-B - Math.sqrt(D)) / A2; return t > 0 && t < 1 ? t : 1;
}
