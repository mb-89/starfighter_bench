// duct.ts — the service way under the hangar's wall, as numbers. In the hangar you can go down onto the deck and slide along it
// (deck.ts); at the end of the right launch slot there is a low door in the wall, and behind it this: a narrow way that winds round
// the corridor you would have flown, through a small machine hall with one of the relays, and out onto the deck of the cargo hall.
// A stretch of rail of its own (spurs.ts, 3). t: metres from its beginning. The floor is what counts here: you never leave it.
import type { Spur, Turn } from "./spurs.ts";

const Q = Math.PI / 2, RAD = Math.PI / 180;
/** [metres, degrees to the left] */
const LEGS: [number, number][] = [[190, 0], [Q * 90, -90], [150, 0], [Q * 80, 90], [125, 0], [Q * 90, 90], [60, 0], [40 * RAD * 100, -40], [40 * RAD * 100, 40], [230, 0], [40 * RAD * 100, 40], [40 * RAD * 100, -40], [200.9, 0]];
const turns: Turn[] = []; let t = 0, h = 0; for (const [l, a] of LEGS) { if (a) { h += a * RAD; turns.push([t, t + l, h, true]); } t += l; }
/** THROAT − 150 (rail.ts), over the launch slot; to: CARGO.at + 40, so far beside it. */
export const DUCT: Spur & { to: number; x1: number; wall: number; end: number } = { at: 200000, from: 10210, x0: 58, len: t, turns, to: 10360 + 40 + 471.2389 + 120 + 40, x1: 85, wall: 150, end: t - 40 };
/** The hall in it: from, to; and where the relay stands in it. */
export const HALL = { a: 1073 + 28, b: 1303 - 24, relay: [1212, -9, 6.4] as const };
/** Half its width at t, and how high its roof is over the floor. */
const W: [number, number, number][] = [[0, 46, 40], [120, 13, 12], [150, 9, 9], [185, 9, 9], [200, 12, 10], [HALL.a - 14, 12, 10], [HALL.a, 24, 19], [HALL.b, 24, 19], [HALL.b + 14, 12, 10], [t - 60, 12, 10], [t - 48, 9, 9], [t - 40, 9, 9], [t, 24, 40]];
export function sizeAt(q: number): [number, number] { let i = 1; while (i < W.length - 1 && q > W[i][0]) i++; const a = W[i - 1], b = W[i], k = Math.min(1, Math.max(0, (q - a[0]) / (b[0] - a[0]))); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
/** The hangar's deck, the cargo hall's, and between them it climbs. */
export const DECK = -58;
export const floorAt = (q: number) => { const k = Math.min(1, Math.max(0, (q - 400) / 900)); return DECK + 8 * k * k * (3 - 2 * k); };
/** What stands in it, from floor to roof: t, beside the middle, half its width, half its length. You go round. */
export const POSTS: [number, number, number, number][] = [[405, 4.5, 1.6, 2.2], [452, -4.5, 1.6, 2.2], [660, -6.5, 2.4, 3], [700, 6.5, 2.4, 3], [905, 0, 1.5, 2], [1345, 6, 2, 2.4], [1400, -5, 2, 2.4], [1490, 0, 1.7, 2.6]];
/** For level1.ts: how far you may fly, how fast it goes. */
export const room: [number, number, number, number][] = W.map(([q, w]) => [DUCT.at + q, Math.max(1, w - 2.2), floorAt(q) + 1.2, floorAt(q) + 5]);
export const speeds: [number, number][] = [[DUCT.at, 88], [DUCT.at + 300, 112], [HALL.a + DUCT.at - 60, 112], [HALL.a + DUCT.at + 30, 92], [HALL.b + DUCT.at, 100], [DUCT.at + t - 200, 112], [DUCT.at + t, 80]];
/** Beside what of the main way you are, for whoever asks what is to be seen: near its two ends the rooms it joins; else nowhere (null). */
export const beside = (d: number): number | null => { const q = d - DUCT.at; return q < 330 ? DUCT.from + q : q > t - 330 ? DUCT.to - (t - q) : null; };
