// fleet.ts — who flies with the carrier, and the guns on all of it. Places are in the carrier's frame (its bow and the
// planet to +x): the whole formation keeps station with it. You come at it from the side, cut through two rows of
// cruisers, and then fly along the carrier's flank between the last of them. Pure data and geometry, no state.
import { rail3 } from "./rail.ts";
import { rng } from "../../core/math.ts";

type V = [number, number, number];
/** The cruisers' middles; every nose points to +x. The first eight stand by your way, the rest further out. */
export const CRUISERS: V[] = [
  [-3040, 18, 3300], [-3765, -24, 3230], // you come through between them: behind one, before the other
  [-2690, 172, 2180], // under this one
  [-1930, -30, 1660], [-2590, 40, 1240], // on both sides of the field of flak they lay
  [-1180, -14, 862], [-740, 30, 546], [-330, 6, 866], // along the flank: right, left, right
  [-4300, 80, 2100], [-600, -110, 1950], [560, 90, 1450], [-3300, -150, 1000], [900, -60, 700],
];
/** A cruiser's own frame (nose −z) to the carrier's. */
export const onCruiser = (i: number, p: number[]): V => { const c = CRUISERS[i]; return [c[0] - p[2], c[1] + p[1], c[2] + p[0]]; };
/** Where its flak comes from: the muzzles of its eight guns, six on top, two below (cruiser.js, notes.flak). */
export const CRUISER_FLAK: V[] = [[29.5, 45.8, -132], [-29.5, 45.8, -132], [30.5, 54.7, 22], [-30.5, 54.7, 22], [39, 56.1, 122], [-39, 56.1, 122], [29, -48.2, 22], [-29, -48.2, 22]];
export const CRUISER_DRIVES = [[0, 33, 234, 11.7], [0, 2, 238, 13.5], [0, -29, 234, 11.7], [19.5, 17.5, 222, 5], [-19.5, 17.5, 222, 5], [19.5, -13.5, 222, 5], [-19.5, -13.5, 222, 5]];
/** The way to bring a cruiser down. Its reactor hangs in the window amidships, clasped by two clamps on each flank, one
 *  ahead of the window and one behind it. Shoot off both of the side you see and the reactor lies bare. In its frame. */
export const CLAMPS: V[] = [[27, -2, -84], [35, 24, 91]], REACTOR: V = [0, 0, 7];
/** Turrets that shoot at you, on the decks you pass: [cruiser, x, y, z in its frame, up]. */
const DECKS: [number, number, number, number, number][] = [
  [0, 0, 47, 20, 1], [0, 10, 56, 165, 1], [0, -10, -49, 160, -1], [1, 0, 47, 0, 1], [1, 6, 45, -125, 1], [1, 10, -40, -20, -1],
  [2, 10, -49, 150, -1], [2, -10, -49, 150, -1], [2, 0, -41, -20, -1], [2, 0, -39, -95, -1],
  [5, 0, 47, 20, 1], [5, 10, 56, 165, 1], [6, 0, 47, 20, 1], [6, -10, 56, 160, 1], [6, 10, -49, 150, -1], [7, 0, 47, 20, 1], [7, 6, 45, -125, 1],
];
/** The same along your way: x, y, d, up. */
export const DECK_GUNS = DECKS.map(([i, x, y, z, up]) => { const q = onCruiser(i, [x, y, z]), r = rail3(q[0], q[2], 3000 + (3300 - CRUISERS[i][2]) * 1.6); return { x: r[0], y: q[1], d: r[1], up, on: i }; });

/** The batteries on the carrier's near flank: great turrets that stand out of the wall. */
export const BATTERIES: V[] = [];
for (const [x, a, b] of [[-1900, 12, 11], [-1600, 12, 11], [-1300, 0, 6], [-1000, 0, 6], [-700, 9, 6], [-400, 0, 6], [300, 11, 6]]) BATTERIES.push([x, 120, a], [x + 90, -110, b]);
export const BATTERY = 3; // how much larger than the turrets on the ships

/** Out of whose guns a burst at (x, y, z) comes: one of the nearest that see it. k: a dice, 0…1. Gives its muzzle; b: which battery, else −1;
 *  n: its number among all that can be shot (standing.ts). */
export function gunFor(x: number, y: number, z: number, k: number, out: { p: V; b: number; n: number }) {
  let c = -1, near = 620; for (let i = 0; i < CRUISERS.length; i++) { const q = CRUISERS[i], D = Math.hypot(q[0] - x, q[1] - y, q[2] - z); if (D < near) { near = D; c = i; } }
  if (c >= 0 && k < 0.55) { const up = y > CRUISERS[c][1] ? 1 : 0, g = up ? Math.floor(k * 10.9) : 6 + Math.floor(k * 3.6); out.p = onCruiser(c, CRUISER_FLAK[g]); out.b = -1; out.n = BATTERIES.length + c * CRUISER_FLAK.length + g; return; }
  const n = Math.floor((k * 97) % 5); let best = 0, bd = 1e9; for (let i = 0; i < BATTERIES.length; i++) { const q = BATTERIES[i], D = Math.abs(q[0] - x) + ((i * 5 + n * 3) % 7) * 130; if (D < bd) { bd = D; best = i; } }
  out.p = BATTERIES[best]; out.b = out.n = best;
}

/** The patrols between the big ships: six flights of four, there and back for ever. Place, where they head, and how large they
 *  are drawn (they come out of nothing at the ends). */
export function patrolAt(i: number, sec: number): { p: V; yaw: number; f: number } {
  const k = Math.floor(i / 4), n = i % 4, u = (sec * (70 + k * 9) + k * 1370) % 6400, side = k % 2 ? 1 : -1;
  return { p: [side * (u - 3200) - 1500 - side * Math.abs(n - 1.5) * 26, [150, -120, 190, 110, -150, 230][k] + 9 * Math.sin(sec * 0.7 + i), [380, 1240, 1950, 2600, 420, 1500][k] + (n - 1.5) * 34], yaw: (-side * Math.PI) / 2, f: Math.min(1, u / 300, (6400 - u) / 300) };
}
/** What stands on the hangar's deck, asleep: fighters in rows (x, y, z, yaw), some places empty, and a gunship on the lift. */
const DECK = -58;
export const PARKED: [number, number, number, number][] = [];
{ const r = rng(77); for (const s of [-1, 1]) for (const x of [82, 99]) for (let i = 0; i < 15; i++) { const z = -96 - i * 37 - (x > 90 ? 12 : 0); if (r() < 0.24) continue; PARKED.push([s * x, DECK + 3.4, z, s * (0.55 + (r() - 0.5) * 0.08)]); } }
export const PARKED_GUNSHIP: [number, number, number, number] = [0, DECK + 9.5, -500, 0.5];
