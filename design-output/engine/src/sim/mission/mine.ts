// mine.ts — the second way out of the level: following a trace, deeper into the asteroids, to a station inside one of them.
// This file is only numbers (level1.ts reads it before anything else is there); what happens: mineplay.ts.
// All of it on a way of its own (spurs.ts, MINE); places here are metres from where that way begins.
import type { Ev } from "./level1.ts";
import type { Solid } from "./solids.ts";
import { MINE } from "./spurs.ts";

const A = MINE.at;
/** What happens along it: like the level's own script (level1.ts), `at` in d. */
export const script: Ev[] = [{ at: A, cp: 11 }];
/** Where you start again: checkpoints 11, 12, … (at most 19). */
export const checkpoints: number[] = [A];
/** What stands in the way. */
export const solids: Solid[] = [];
/** How far you may fly: [d, half width, lowest, highest]. */
export const room: [number, number, number, number][] = [[A, 66, -34, 44]];
/** How fast it goes: [d, metres a second at cruise]. */
export const speeds: [number, number][] = [[A, 60]];
/** Where there is a roof: [from, to] in d. */
export const inside: [number, number][] = [];
/** How far of it runs among the rocks, in the open: they leave it room (systems/level/field.ts). */
export const open: [number, number] = [0, 3000];

