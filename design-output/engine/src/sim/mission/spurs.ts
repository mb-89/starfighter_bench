// spurs.ts — the ways that leave the level's main way, as numbers. Each is a stretch of rail of its own, kept far off from the
// main one in d, that begins where the main one is at `from`, and heads as it does there: going over (take, index.ts) is only
// another way of counting, nothing in the picture moves.
//   d of the mine's way lies before everything (so that all that asks "are you past the gate yet" says no), of the saucer's
//   way beyond everything.
/** Where the level begins: the field reaches further out than d = 0. */
export const BEGIN = -2600;
/** [from, to, heading there, how], metres from the spur's own beginning; headings as in rail.ts (0 along −z, to the left). */
export type Turn = [number, number, number, boolean];
/** x0: so far beside the main one it begins. */
export interface Spur { at: number; from: number; len: number; turns: Turn[]; x0?: number }
import { DUCT } from "./duct.ts";
const Q = Math.PI / 2;

/** Into the rocks, away from the carrier, to the mine (mine.ts). It leaves the field in its quiet part. */
// (right, into the rocks; left again, before the great asteroid; in it round five bends, straight through the cavern; then round and round, to the right,
//  down to the hall, which is straight; and out towards the planet)
export const MINE: Spur = { at: -60000, from: 1850, len: 25000, turns: [[60, 760, -2.45, false], [1000, 1640, -2.05, false], [2190, 2500, -1.6, false], [2990, 3330, -2.15, false], [4590, 4920, -1.55, false], [6600, 7100, -2.05, false], [7300, 7800, -2.5, false], [9250, 10250, -3.3, false], [11950, 12650, -3.9, false], [13600, 15200, -4.65, false], [21100, 21380, -7.9, false], [21540, 21850, -8.33, false], [22030, 22350, -7.7, false], [22510, 22770, -7.483, false]] };
/** Straight on where the way out of the carrier turns off: into the hangar at its stern, and out after the saucer (saucer.ts); from: BEND2 of rail.ts. */
export const SAUCER: Spur = { at: 100000, from: 14271.23889803847, len: 14000, turns: [[1250, 3900, -1.6, false], [4700, 6000, -0.35, false]] };
/** The test level (range.ts): nobody comes here by flying. */
export const RANGE: Spur = { at: 300000, from: -5900, len: 4000, turns: [], x0: 6000 };
/** 0 the main way, 1 the mine's, 2 the saucer's, 3 the service way inside the carrier, which comes back to the main one (duct.ts), 4 the test level. */
export const routeOf = (d: number) => (d > RANGE.at - 3000 ? 4 : d < MINE.at + MINE.len + 3000 && d > MINE.at - 3000 ? 1 : d > DUCT.at - 3000 ? 3 : d > SAUCER.at - 3000 ? 2 : 0);
export const SPUR = [null, MINE, SAUCER, DUCT, RANGE] as const;
