// deep.ts — the deep shaft of the mine, as numbers: what they left in a hurry, and what is wrong with it further down. mine.ts takes these
// into its own tables; what happens: deepplay.ts; who lies at the bottom: queen.ts. Everything about the warp down here is in these three
// files and in systems/level/deepway.ts, deepfold.ts, deepqueen.ts, flesh.ts and queenshape.ts (its picture: render/warpwindow.ts), so it can be changed without the rest of the mine.
//
//   6450   the plug is gone. Still a shaft like the others, but dark: lamps dead, tools dropped, props that hold up what is left of the roof
//   7900   the rock is not where it was: slabs across the way that turn, each with one way through, off its middle
//   9200   nothing falls here. Rubble hangs in the dark; the ping shows it, and shows something else far ahead, that moves
//  10450   the way ends in three holes. Two of them lead to where you have been
//  11900   it is lined with something, and that has things in it. Skins across the way, each held by one knot
//  13550   it beats: folds of the room run up the shaft at you, one after the other, each with a way through
//  15600   the hall at the bottom, and what they dug out (queen.ts)
export const DEEP = { at: 6450, left: 6450, slabs: 7900, dark: 9200, folds: 10450, grown: 11900, beat: 13550, nest: 15600 } as const;
/** How much of the warp shows in the mine: 0 nothing of it on the way down, 1 as it is now. For the picture only; one number, so that it can be turned up some day. */
export const SHOWS = 1;
/** The hall. see: where what lies there wakes, if you are that near; from here to there it repeats itself, loop metres at a time (nobody gets to its end) */
export const NEST = { at: 15600, lies: 16520, near: 270, to: 19700, loop: 3000, end: 21200, period: 500 } as const;

type Room = [number, number, number, number];
export const room: Room[] = [
  [6490, 15, -11, 12], [6560, 25, -16, 18], [7840, 25, -16, 18], [7900, 30, -24, 26], [9150, 30, -24, 26], [9230, 44, -30, 36], [10400, 44, -30, 36], [10480, 27, -18, 20], [11860, 27, -18, 20],
  [11930, 34, -24, 28], [13520, 34, -24, 28], [13580, 30, -24, 26], [15400, 30, -24, 26], [15660, 62, -40, 46], [21200, 62, -40, 46],
];
export const speeds: [number, number][] = [[6500, 62], [7900, 56], [9200, 58], [10500, 60], [11900, 60], [13550, 62], [15700, 62], [21200, 62]];

/** Slabs of rock across the whole shaft, half as thick as `thick`. Each has one slot, as long as the shaft is wide; it does not go through the middle
 *  but `off` beside it, and the slab turns: ph + w·t. */
export interface Slab { s: number; half: number; off: number; w: number; ph: number }
export const SLABS: Slab[] = [
  { s: 8060, half: 7.6, off: 9, w: 0.42, ph: 0 }, { s: 8230, half: 7.4, off: 10, w: -0.46, ph: 1.6 }, { s: 8390, half: 7.2, off: 11, w: 0.5, ph: 2.8 }, { s: 8560, half: 7, off: 11, w: -0.5, ph: 0.6 },
  { s: 8680, half: 7, off: 11, w: -0.5, ph: 0.6 }, { s: 8840, half: 6.8, off: 12, w: 0.62, ph: 4 }, { s: 9000, half: 6.6, off: 12, w: -0.66, ph: 2.2 },
];
export const SLAB = { thick: 5, cy: 1 };
/** How far a place is from the middle of the slot, less half the slot: under 0 is in it. */
export function inSlot(q: Slab, x: number, y: number, t: number): number { const a = q.ph + (q.w * t) / 120; return Math.abs((y - SLAB.cy) * Math.cos(a) - x * Math.sin(a) - q.off) - q.half; }

/** Where the way ends in holes. back: so far the wrong ones throw you. */
export const FOLDS = [{ s: 10990, back: 430 }, { s: 11640, back: 430 }];
export const HOLES = { x: [-16, 0, 16], y: [-3, 6, -3], r: 7.6 };

/** Skins across the way, and where the knot is that holds each. */
export const VEILS: [number, number, number][] = [[12120, 9, 5], [12430, -14, -6], [12760, 3, 14], [13060, 16, -3], [13360, -10, 12]];
/** What sits on the walls: where, at which angle; how near you may come before it opens by itself. */
export const EGGS: [number, number][] = [[11990, 0.6], [12010, 2.4], [12040, 4.5], [12230, 5.6], [12250, 3.5], [12270, 1.2], [12300, 0.1], [12540, 2.8], [12555, 4.9], [12580, 0.9], [12600, 1.9], [12860, 3.9], [12880, 5.9], [12900, 2.1], [12925, 0.4], [13180, 1.5], [13200, 4.4], [13220, 3.0], [13420, 0.2], [13440, 2.3], [13465, 4.7]];
export const EGG = { near: 175, brood: 2 };
/** Its young, already about: where they come from, how many. */
export const STRAYS: [number, number][] = [[7480, 3], [9700, 4], [10560, 3], [13900, 4], [14600, 5], [15150, 5]];
/** The quick ones: they belong here. */
export const WASPS = [7050, 9850, 12900, 14300];

/** Folds of the room that run at you: where each meets you, and where its way through is. They come `v` times as fast as you go. */
export interface Wave { s: number; x: number; y: number; r: number }
export const BEAT = { v: 1.35, see: 430, gap: 165 };
export const WAVES: Wave[] = Array.from({ length: 12 }, (_, i) => { const a = i * 2.4 + 0.7, k = i < 2 ? 0.35 : 0.85; return { s: 13720 + i * BEAT.gap - (i > 5 ? (i - 5) * 26 : 0), x: Math.cos(a) * 21 * k, y: 1 + Math.sin(a) * 17 * k, r: 10.5 - i * 0.22 }; });

/** Rubble that hangs in the dark: a line through it that stays free. */
export const lane = (s: number): [number, number] => { const k = Math.min(1, Math.max(0, (s - 9230) / 160)) * Math.min(1, Math.max(0, (10400 - s) / 160)); return [24 * Math.sin(s / 96) * k, 3 + 14 * Math.sin(s / 71 + 2) * k]; };
export const rubble = (r: () => number): [number, number, number, number][] => {
  const o: [number, number, number, number][] = []; for (let i = 0; i < 260; i++) {
    const s = 9290 + r() * 1080, R = r() < 0.24 ? 9 + r() * 9 : 2.6 + r() * 5, a = r() * 6.283, q = Math.sqrt(r()) * (R > 9 ? 1.15 : 1), x = Math.cos(a) * q * 46, y = 3 + Math.sin(a) * q * 34;
    if ([-R, 0, R].some((k) => { const L = lane(s + k); return Math.hypot(x - L[0], y - L[1]) < R + 8.5; }) || o.some((p) => Math.hypot(p[0] - s, p[1] - x, p[2] - y) < (p[3] + R) * 1.02)) continue; o.push([s, x, y, R]);
  } return o;
};
/** Props in the part they left: [s, x]; what has come down there: girders [s, y]; a gate they did not get shut: [s, gap's middle] */
export const PROPS: [number, number][] = [[6640, -11], [6690, 12], [6860, 3], [7010, -16], [7030, 15], [7180, -4], [7330, 13], [7520, -13], [7560, 5], [7740, 0]];
export const GIRDERS: [number, number][] = [[6930, 8], [7120, -8], [7440, -9], [7650, 9]];
export const GATE: [number, number] = [7260, 5];
