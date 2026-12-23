// saucer.ts — the third way out of the level: through the gate at the end of the burning carrier that opens when all five hidden relays
// are shot, into the hangar at its stern, after the great saucer, and with it into hyperspace.
// This file is only numbers (level1.ts reads it before anything else is there); what happens: saucerplay.ts.
// All of it on a way of its own (spurs.ts, SAUCER); places here are metres from where that way begins.
import type { Ev } from "./level1.ts";
import type { Mission } from "./types.ts";
import type { Solid } from "./solids.ts";
import { SAUCER } from "./spurs.ts";

const A = SAUCER.at;
/** The gate, the hangar from its near wall to its doors, its room, and how the doors open: as they are built (cad-workbench/public/models/dock.js). */
export const DOCK = { gate: 330, from: 430, to: 1060, w: 200, lo: -125, hi: 185, open: { w: 170, lo: -92, hi: 118 } };
/** Where the ship lies in it, its middle; how long after you came in here it is let go; how it goes (m/s²). */
export const BERTH = { s: 790, y: -52, free: 1.2, push: 21 };
/** The hangar hangs under the carrier's drives, so much lower than your way through the ship was. From inside nobody can tell; once you
 *  are out the ship is seen where it really is over you (render/bend.ts, fallen). */
export const LIFT = 640;
/** Out there: where the carrier breaks apart so that you see it, beside you: that far along, BLOW (descent.ts) before it. */
export const SPLIT = 3650;
/** Out of the hangar; half the guns gone. */
const CHASE = 1090, HALF = 2700;

export const script: Ev[] = [{ at: A, cp: 20 }, { at: A + CHASE, cp: 21 }];
/** Where you start again: checkpoints 20, 21, … (at most 29). 22 is given for the guns shot, not for the way flown (saucerplay.ts). */
export const checkpoints: number[] = [A, A + CHASE, A + HALF];

/** What the blasts tear off the walls: bridges of the cranes, thrown across the hangar until they jam. s: where; from … to: how high;
 *  at: you are that far from it then; tilt: how it lies in the end (only seen). They end where they end long before you are there. */
export const FALLS = [{ s: 575, from: 162, to: -34, at: 450, tilt: 0.05, yaw: 0.12 }, { s: 890, from: 162, to: 44, at: 370, tilt: -0.07, yaw: -0.16 }, { s: 1010, from: 162, to: -52, at: 330, tilt: -0.04, yaw: 0.1 }] as const;
/** How long one takes to get there (s). */
export const FALL = 1.5;
/** Fuel arms at the walls, swung aside when the ship goes: side, where, how high. */
export const ARMS = [[-1, 740, -36], [1, 740, -36], [-1, 850, -40], [1, 850, -40], [-1, 660, 20], [1, 930, 14]] as const;
export const solids: Solid[] = FALLS.map((f) => ({ t: "own", d: A + f.s, hd: 11, x: 0, y: f.to, hw: 165, hh: 11 }) as Solid);
export const room: [number, number, number, number][] = [[A, 43, -27, 27], [A + 440, 43, -27, 27], [A + 560, 120, -80, 110], [A + 940, 120, -80, 110], [A + 1050, 100, -60, 80], [A + 1300, 43, -27, 27]];
export const speeds: [number, number][] = [[A, 172], [A + 440, 126], [A + 640, 92], [A + 1100, 92], [A + 1400, 60]];
export const inside: [number, number][] = [[A - 3000, A + DOCK.to]];

/** How many relays there are in the carrier; which are gone: a bit each in Mission.rl. */
export const RELAYS = 5;
/** The gate at the end of the way out stands open: you go straight on there, not round the bend. */
export const gateOpen = (m: Mission) => m.rl === (1 << RELAYS) - 1;
/** It begins to open so far before the bend (m), and takes this long: first the bolts, then the leaves (s). The ship's last sliding
 *  door, which would hide it, stands far open then (level1.ts, solids.ts: gives). */
export const OPENS = { at: 270, bolts: 0.6, leaves: 1.9 };
/** In the hangar it burns as in the ship before it, though it is no longer a flight from the fire alone. */
export const ablaze = (m: Mission) => m.route === 2 && m.mode !== 4 && m.d < A + DOCK.to + 60;
/** The tear in space stands open before you: your ship folds up for it (sim/warp.ts). */
export const leaps = (m: Mission | null | undefined) => !!m && m.route === 2 && m.sp?.ph === 3 && m.mode !== 1;
/** The carrier's outside is not drawn while you are in it. */
export const within = (d: number) => d > A - 3000 && d < A + DOCK.to - 160;
