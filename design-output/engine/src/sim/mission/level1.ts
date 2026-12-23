// level1.ts — the first level as data: out of an asteroid field, along a carrier, through it, and out the other side.
// Distances are along the rail (60 per second at cruise); where the rail runs in the world: rail.ts. The mission system
// reads this file; nothing here is code that runs per tick.
//
// Small ones come in lines, many at a time, and fall to the first rounds that touch them (foes.ts, HP).
//
//  −2600   the drop: among asteroids and a wreck, a dogfight; the rocks hide what is behind them
//   600    the quiet part of the field: one enemy, too quick to be aimed at without the ping (wasp.ts). Whoever has shot down nearly
//          everything until here meets nobody, and can find its trace: it leads to the mine (mine.ts), another way out
//   3000   the field ends: the carrier and its fleet, side on, on their way to the planet. They see you, and their flak opens up
//   4400   between the cruisers of the first row; two frigates in their own flak; under a cruiser of the second row
//   6260   a field too dense for anything but shields   6900 along the carrier's flank, under its batteries, 9700 into its bay
//   10400  through the ship: corridor, cargo hall   11831 the reactor (weapons' tip at the end)
//   13151  out, fast (drives' tip): past the engines (straight on through a gate, if it is open: saucer.ts, the third way), out of the bay on the other side   15443 clear of it, on to the planet
import { CLEAR, MOUTH, THROAT, BEND1, HALL0, TUNNEL_END, CORE, OUT, BEND2, BAY2, EXIT, HOME } from "./rail.ts";
import { frameAt, rail3 } from "./rail.ts";
import { along } from "./util.ts";
import { DECK_GUNS, onCruiser } from "./fleet.ts";
import { doors, rngOf, type Solid } from "./solids.ts";
import * as duct from "./duct.ts";
import { BEGIN, MINE, SAUCER, routeOf } from "./spurs.ts";
import * as mine from "./mine.ts";
import * as saucer from "./saucer.ts";
import * as range from "./range.ts";
export type { Solid } from "./solids.ts";
export { CLEAR, MOUTH, THROAT, BEND1, HALL0, TUNNEL_END, CORE, OUT, BEND2, BAY2, EXIT, HOME };

/** The flak: where it is, how wide, from where on it burns (when the carrier has seen you), how early you are warned (8 s). */
export const FLAK = { at: 6260, to: 6840, x: 170, y: 100, seen: CLEAR + 120, warn: 480 };
/** The cargo hall, between two stretches of corridor: where it begins, and how many pieces of 120 it has. */
export const CARGO = { at: HALL0 + 120, n: 6 };
/** The odd one among the containers (relays.ts). */
export const CRATE = { d: CARGO.at + 450, x: 30, y: -14 };

/** Paths in your frame: [seconds, x, y, ahead]. Flyers chase the point along them. */
export const PATHS: number[][][] = [
  /* 0 cross from the left */ [[0, -190, 40, 330], [1.6, -70, 24, 210], [3.0, 20, 4, 130], [4.2, 70, -10, 95], [5.4, 60, 22, 120], [7, -20, 30, 150], [8.6, -90, 40, 110], [10.4, -150, 80, -30]],
  /* 1 cross from the right */ [[0, 190, 30, 330], [1.6, 70, 20, 210], [3.0, -20, 0, 130], [4.2, -70, 12, 95], [5.4, -60, -14, 120], [7, 20, -20, 150], [8.6, 90, 10, 110], [10.4, 150, 60, -30]],
  /* 2 head on, breaks upward */ [[0, 0, 10, 620], [2.2, 14, 4, 330], [3.8, -12, -4, 170], [5, 4, 6, 80], [5.9, 26, 46, 24], [6.8, 60, 120, -40]],
  /* 3 overtakes from behind, hangs ahead of you, leaves */ [[0, 34, 34, -30], [1.1, 22, 20, 60], [2.4, -14, 6, 125], [4.2, -40, -10, 140], [6, 8, 18, 120], [7.8, 44, 2, 150], [9.4, 0, -8, 190], [11.6, -60, 60, 460]],
  /* 4 the other shoulder */ [[0, -34, 30, -30], [1.1, -22, 16, 60], [2.4, 14, -2, 125], [4.2, 40, 14, 140], [6, -8, -10, 120], [7.8, -44, 16, 150], [9.4, 0, 20, 190], [11.6, 60, 70, 460]],
  /* 5 corkscrew toward you */ [[0, 0, 60, 560], [1, 40, 20, 430], [2, 0, -24, 330], [3, -40, 14, 250], [4, 0, 44, 180], [5, 38, 10, 125], [6, 0, -20, 80], [7, -46, 20, 20], [7.8, -90, 60, -40]],
  /* 6 low pass along the floor */ [[0, -60, -24, 460], [2, -30, -22, 260], [3.6, 10, -18, 150], [5, 40, -6, 110], [6.4, 10, 24, 120], [8, -30, 30, 90], [9.2, -60, 60, -30]],
  /* 7 swarm: comes at you */ [[0, 0, 0, 520], [2.4, 0, 0, 230], [4.4, 0, 0, 90], [5.6, 0, 0, 0], [6.2, 0, 0, -40]],
  /* 8 hangs in the arena */ [[0, -120, 60, 120], [1.6, -50, 24, 90], [3.4, 0, -20, 80], [5.4, 52, 10, 95], [7.4, 0, 34, 85], [9.4, -50, -8, 95], [11.4, 40, -10, 60], [12.6, 90, 40, -30]],
];

export type Ev =
  | { at: number; wave: "interceptor" | "swarmer"; n: number; path: number; gap?: number; x?: number; y?: number; dx?: number; dy?: number; pol?: number; /** where they come from, x, y, d along the way (else out of nowhere you look) */ from?: number[] }
  | { at: number; gunship: true; path: number; x?: number; y?: number; pol?: number }
  | { at: number; platform: true; x: number; y: number; d: number; yaw?: number }
  | { at: number; frigate: true; x: number; y: number; d: number; vd: number; yaw?: number }
  | { at: number; turret: true; x: number; y: number; d: number; up: number; pol?: number; /** which cruiser it stands on */ on?: number }
  | { at: number; flakAt: number; to: number; k: number }
  | { at: number; wasp: true }
  | { at: number; cp: number };

/** Out of a cruiser: a place in its frame, along your way. */
const out = (i: number, p: number[]): number[] => { const q = onCruiser(i, p), r = rail3(q[0], q[2], 3000 + (3300 - q[2]) * 1.6); return [r[0], q[1], r[1]]; };
/** The gun platforms in the asteroid field: d, x, y. The rocks leave them room. */
export const PLATFORMS: [number, number, number][] = [[BEGIN + 1080, 44, -8], [BEGIN + 2080, -46, 6], [BEGIN + 2620, 40, 12]];
/** The quiet part of the field: hardly a rock, and nobody but one. The mine's way leaves it at its end (spurs.ts). */
export const QUIET = { at: BEGIN + 3200, from: BEGIN + 3240, to: MINE.from, out: 2850 };

/** Guns on a deck or under a ceiling: [d, x, up (1) or down (−1), charge]. */
const guns = (y: number, l: [number, number, number, number?][]): Ev[] => l.map(([d, x, up, pol]) => ({ at: d - 420, turret: true, x, y: up > 0 ? -y : y, d, up, pol }));

export const SCRIPT: Ev[] = [
  { at: BEGIN, cp: 0 },
  // among the rocks: already a fight
  { at: BEGIN, wave: "interceptor", n: 6, path: 0, gap: 0.33, dy: 4.3 },
  { at: BEGIN + 160, wave: "interceptor", n: 6, path: 3, gap: 0.39, dx: 7.4 },
  { at: BEGIN + 560, wave: "interceptor", n: 7, path: 2, gap: 0.23, dx: 8.7, x: -20 },
  { at: BEGIN + 900, wave: "swarmer", n: 14, path: 7, gap: 0.14, dx: 5.6, x: -30, y: 6 },
  { at: BEGIN + 1150, wave: "interceptor", n: 6, path: 1, gap: 0.33, dy: -4.3, pol: 0 },
  { at: BEGIN + 1300, cp: 1 },
  { at: BEGIN + 1760, wave: "swarmer", n: 10, path: 7, gap: 0.2, dx: 6.2, x: -25, y: 4 },
  { at: BEGIN + 2100, wave: "interceptor", n: 6, path: 4, gap: 0.39, dx: -7.4 },
  { at: BEGIN + 2450, wave: "interceptor", n: 7, path: 5, gap: 0.29 },
  // gun platforms, hidden between the rocks
  ...PLATFORMS.map(([d, x, y]) => ({ at: Math.max(BEGIN, d - 760), platform: true as const, x, y, d })),
  // and then nobody. Or one (wasp.ts)
  { at: QUIET.at, cp: 1.5 },
  { at: QUIET.from, wasp: true },
  // the field is behind you: they see you. Between the cruisers of the first row, whose fighters drop from their racks
  { at: CLEAR, cp: 2 },
  { at: CLEAR + 260, wave: "interceptor", n: 7, path: 2, gap: 0.23, dx: 9.9, x: -24 },
  { at: 3480, gunship: true, path: 3, x: -8, y: 4 },
  { at: 3560, wave: "swarmer", n: 16, path: 7, gap: 0.12, dx: 4.3, x: -32, y: 12, from: out(0, [0, -62, -40]) },
  { at: 3860, wave: "interceptor", n: 7, path: 1, gap: 0.29, dy: 4.3, from: out(1, [0, -60, 60]) },
  ...DECK_GUNS.map((q) => ({ at: q.d - 520, turret: true as const, x: q.x, y: q.y + q.up, d: q.d, up: q.up, on: q.on })),
  // the frigates that turned round for you, and the second row
  { at: 4600, cp: 3 },
  { at: 4500, frigate: true, x: -56, y: 14, d: 5100, vd: 8, yaw: 0 },
  { at: 4850, wave: "interceptor", n: 7, path: 1, gap: 0.29, dy: 5, pol: 0 },
  { at: 4880, frigate: true, x: 54, y: -12, d: 5540, vd: 10, yaw: 0 },
  { at: 5100, wave: "interceptor", n: 7, path: 3, gap: 0.33, dx: 5.6, pol: 1 },
  { at: 5440, wave: "swarmer", n: 20, path: 7, gap: 0.1, dx: 3.7, x: -34, y: 0, from: out(2, [0, -70, 0]) },
  { at: 6010, flakAt: FLAK.at, to: FLAK.to, k: 1 },
  // along its flank: whatever can still fly comes out of the bay, round the bend, towards you
  { at: 6900, cp: 4 },
  { at: 6920, gunship: true, path: 4, x: 6, y: 6 },
  { at: 7060, wave: "interceptor", n: 6, path: 2, gap: 0.26, dx: 9.9, x: -16, from: out(5, [0, -60, 0]) },
  { at: 7560, wave: "interceptor", n: 7, path: 0, gap: 0.29, dy: 5, from: out(6, [0, -60, -40]) },
  { at: 7930, wave: "swarmer", n: 20, path: 7, gap: 0.1, dx: -4.3, x: 32, y: -8, from: [20, -10, MOUTH + 30] },
  { at: 8230, wave: "interceptor", n: 7, path: 2, gap: 0.26, dx: 7.4, x: -18, from: [-30, 12, MOUTH + 30] },
  { at: 8520, wave: "interceptor", n: 6, path: 1, gap: 0.33, dy: 5.6, pol: 0, from: [40, 20, MOUTH + 30] },
  // into the bay: what is still in there comes out at you
  { at: MOUTH - 330, cp: 5 },
  { at: MOUTH - 300, wave: "interceptor", n: 7, path: 2, gap: 0.23, dx: 6.2, x: -15 },
  ...guns(38, [[MOUTH + 130, 42, 1], [MOUTH + 170, -42, 1, 0], [MOUTH + 330, 40, 1, 1], [MOUTH + 360, -40, 1]]),
  { at: MOUTH - 60, wave: "swarmer", n: 14, path: 7, gap: 0.13, dx: 5, x: -28, y: 0 },
  // through the ship
  { at: THROAT + 40, cp: 6 },
  { at: BEND1 + 150, wave: "swarmer", n: 14, path: 7, gap: 0.16, dx: 4.3, x: -24, y: 0 },
  ...guns(38, [[CARGO.at + 210, -44, 1], [CARGO.at + 250, 44, 1], [CARGO.at + 480, -46, 1, 1], [CARGO.at + 520, 46, 1, 0], [CARGO.at + 640, 0, 1]]),
  { at: CARGO.at + 90, wave: "interceptor", n: 6, path: 2, gap: 0.33, dx: 8.7, x: -14 },
  { at: CARGO.at + 420, wave: "interceptor", n: 6, path: 8, gap: 0.33, dy: 5 },
  // the two other ways out
  ...mine.script, ...saucer.script, ...range.script,
].sort((a, b) => a.at - b.at) as Ev[];

/** Where you start again: 0 … 10 on the main way, 11 … 19 on the mine's, 20 … on the saucer's. The boss (7) and the way out (8)
 *  are reached by state, not by the script. */
export const CHECKPOINTS: number[] = [BEGIN, BEGIN + 1300, CLEAR, 4450, 6900, MOUTH - 330, THROAT + 40, TUNNEL_END - 40, OUT - 100, HOME + 900, HOME + 9000];
mine.checkpoints.forEach((d, i) => (CHECKPOINTS[11 + i] = d)); saucer.checkpoints.forEach((d, i) => (CHECKPOINTS[20 + i] = d)); range.checkpoints.forEach((d, i) => (CHECKPOINTS[30 + i] = d)); CHECKPOINTS[1.5] = QUIET.at; // (in between)

const F0 = { x: 0, z: 0, h: 0 };
function build(): Solid[] {
  const o: Solid[] = [], r = rngOf(11), rock = (d: number, x: number, y: number, R: number) => o.push({ t: "rock", d, hd: R, x, y, hw: R, hh: R, r: R, seed: Math.floor(r() * 1e6) });
  // the field: small ones on your way, big ones beside it; the way in from the warp is free. (What only fills the
  // picture, far out of reach, is laid by systems/level/field.ts)
  for (let i = 0; i < 118; i++) {
    const d = BEGIN + 330 + r() * (3000 - 330), big = r() < 0.2, R = big ? 16 + r() * 20 : 3.5 + r() * 8, a = r() * Math.PI * 2, rad = big ? 88 + r() * 80 : 13 + r() * 90;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad * 0.7;
    if (Math.abs(d - BEGIN - 1545) < 200 && Math.abs(x) < 74 && Math.abs(y) < 62) continue;
    if (PLATFORMS.some((p) => Math.hypot(d - p[0], x - p[1], y - p[2]) < R + 30)) continue;
    rock(d, x, y, R);
  }
  // the quiet part: a few, well aside, and towards its end the field closes in again. None where the mine's way leaves it
  for (let i = 0; i < 74; i++) {
    const d = BEGIN + 3000 + r() * (CLEAR - BEGIN - 3000), late = Math.max(0, (d - 2350) / 650), big = r() < 0.35, R = big ? 16 + r() * 22 : 3.5 + r() * 8, a = r() * Math.PI * 2, rad = (big ? 96 : 40 - 24 * late) + r() * 90, x = Math.cos(a) * rad, y = Math.sin(a) * rad * 0.7;
    if (d > MINE.from - 40) { frameAt(d, F0); const q = rail3(F0.x + x * Math.cos(F0.h), F0.z - x * Math.sin(F0.h), MINE.at + d - MINE.from); if (q[1] < MINE.at + 1500 && Math.hypot(q[0], y) < 78 + R) continue; }
    rock(d, x, y, R);
  }
  o.push(...mine.solids, ...saucer.solids, ...range.solids);
  // the wreck: bow to the left, stern to the right and further on, the way between them
  o.push({ t: "bow", d: BEGIN + 1460, hd: 95, x: -50, y: 2, hw: 22, hh: 24 }, { t: "stern", d: BEGIN + 1630, hd: 90, x: 52, y: -6, hw: 22, hh: 28 });
  // the ship: a door before the hall, containers under its cranes, some on their way across, a door behind it
  o.push(...doors(HALL0 + 50, 0, 17, "y"));
  const crates: [number, number, number, number, number][] = [[150, -30, -12, 0, 0], [170, 26, 14, 0, 0], [330, 0, 4, 34, 0.55], [430, -34, 16, 0, 0], [450, 30, -14, 0, 0], [600, 0, -8, 40, 0.7], [650, 14, 20, 0, 0]];
  for (const [d, x, y, amp, w] of crates) o.push({ ...(CARGO.at + d === CRATE.d ? { odd: true } : {}), t: "box", d: CARGO.at + d, hd: 17, x, y, hw: 13, hh: 7, mv: amp ? { ax: "x", amp, w, ph: d } : undefined });
  o.push(...doors(TUNNEL_END - 110, 0, 17, "x", { ax: "x", amp: 18, w: 0.8, ph: 1 }));
  // the way out, fast: beams come down, doors stand half shut; in the far bay the last ones fall
  const way: [number, string, number][] = [
    [OUT + 230, "b", -12], [OUT + 445, "y", 9], [OUT + 660, "b", 12], [OUT + 680, "b", -24], [OUT + 880, "x", -18], [OUT + 1030, "y", -11],
    [BEND2 + 150, "b", 14], [BEND2 + 390, "b", -10], [BAY2 + 190, "b", 16], [BAY2 + 210, "b", -14], [BAY2 + 440, "b", 2],
  ];
  for (const [d, k, g] of way) if (k === "b") o.push({ t: "beam", d, hd: 5, x: 0, y: g, hw: 62, hh: 5 }); else o.push(...doors(d, g, k === "x" ? 19 : 15, k as "x" | "y").map((q) => (d === OUT + 1030 ? { ...q, gives: 40 * Math.sign(q.y - g) } : q)));
  return o.sort((a, b) => a.d - b.d);
}
export const SOLIDS: Solid[] = build();

/** How far you may fly, along the way: [d, half width, lowest, highest]. */
const TUBE = [43, -27, 27] as const, OPEN = [66, -34, 44] as const;
export const ROOM: [number, number, number, number][] = [
  [BEGIN, ...OPEN], [THROAT - 420, ...OPEN], [THROAT - 170, 9, -9, 9], [THROAT + 30, 9, -9, 9], [THROAT + 170, ...TUBE], [CARGO.at - 20, ...TUBE], [CARGO.at + 60, 62, -32, 42], [CARGO.at + CARGO.n * 120 - 60, 62, -32, 42], [CARGO.at + CARGO.n * 120, ...TUBE], [TUNNEL_END - 60, ...TUBE], [TUNNEL_END - 15, 27, -26, 26], [TUNNEL_END + 15, 27, -26, 26], [CORE - 300, 58, -38, 42],
  [OUT - 120, 58, -38, 42], [OUT - 15, 27, -26, 26], [OUT + 15, 27, -26, 26], [OUT + 60, ...TUBE], [BAY2, ...TUBE], [BAY2 + 160, ...OPEN], [EXIT, ...OPEN],
];
/** Rail speed at cruise. */
export const SPEEDS: [number, number][] = [[BEGIN, 60], [THROAT - 700, 62], [THROAT - 200, 74], [THROAT + 300, 60], [TUNNEL_END, 60]];
/** The same on whichever way you are. */
export const roomAt = (d: number) => along([ROOM, mine.room, saucer.room, duct.room, range.room][routeOf(d)], d) as [number, number, number];
export const paceAt = (d: number) => along([SPEEDS, mine.speeds, saucer.speeds, duct.speeds, range.speeds][routeOf(d)], d)[0];
/** Where a tip of the triangle opens (axis 0 drives, 1 shields, 2 weapons); the boss and the escape open theirs by state. */
export const BREACH_ZONE: [number, number] = [THROAT - 470, THROAT + 60];

/** 0 in the open, 1 with a roof overhead. */
export function insideAt(d: number): number {
  const s = (a: number, b: number) => { const t = Math.min(1, Math.max(0, (d - a) / (b - a))); return t * t * (3 - 2 * t); };
  const w = routeOf(d); if (w === 3) return 1; if (w) { let q = 0; for (const [a, b] of w === 1 ? mine.inside : w === 4 ? range.inside : saucer.inside) q = Math.max(q, s(a - 30, a + 150) * (1 - s(b - 120, b + 30))); return q; }
  return s(MOUTH - 30, MOUTH + 200) * (1 - s(EXIT - 160, EXIT + 30));
}
