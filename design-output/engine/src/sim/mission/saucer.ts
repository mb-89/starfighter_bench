// saucer.ts — the third way out of the level: through the gate at the end of the burning carrier that opens when all five hidden relays
// are shot, into the hangar at its stern, after the great saucer, and with it into hyperspace.
// This file is only numbers (level1.ts reads it before anything else is there); what happens: saucerplay.ts.
// All of it on a way of its own (spurs.ts, SAUCER); places here are metres from where that way begins.
import type { Ev } from "./level1.ts";
import type { Mission } from "./types.ts";
import type { Solid } from "./solids.ts";
import { SAUCER } from "./spurs.ts";

const A = SAUCER.at;
export const script: Ev[] = [{ at: A, cp: 20 }];
/** Where you start again: checkpoints 20, 21, … (at most 29). */
export const checkpoints: number[] = [A];
export const solids: Solid[] = [];
export const room: [number, number, number, number][] = [[A, 43, -27, 27]];
export const speeds: [number, number][] = [[A, 60]];
export const inside: [number, number][] = [[A - 3000, A + 900]];

/** How many relays there are in the carrier; which are gone: a bit each in Mission.rl. */
export const RELAYS = 5;
/** The gate at the end of the way out stands open: you go straight on there, not round the bend. */
export const gateOpen = (m: Mission) => m.rl === (1 << RELAYS) - 1;
