// range.ts — the test level: one of everything on a straight way of its own, a minute long. `npm test` flies it once, always
// the same (tools/test.ts), and in the browser it is one of the workbench's places. Not a part of the game.
// Only numbers, like mine.ts and saucer.ts; places are metres from where it begins. Something new in the game: put one here,
// and say in tools/test.ts what has to happen.
import type { Ev } from "./level1.ts";
import type { Solid } from "./solids.ts";
import { RANGE } from "./spurs.ts";

const A = RANGE.at;
/** What stands where: empty space to try the ship in; then something to shoot; then something to survive. */
export const AT = { hands: 0, wave: 900, turrets: 1500, rock: 2050, frigate: 2500, flak: 3300, end: 3700 } as const;
export const script: Ev[] = [
  { at: A, cp: 30 },
  { at: A + AT.wave, wave: "interceptor", n: 5, path: 2, gap: 0.3, dx: 8 },
  { at: A + AT.turrets - 300, platform: true, x: 0, y: -10, d: A + AT.turrets + 260 },
  { at: A + AT.frigate - 100, frigate: true, x: 40, y: 10, d: A + AT.frigate + 420, vd: 20, yaw: 0 },
  { at: A + AT.flak - 200, flakAt: A + AT.flak, to: A + AT.end - 100, k: 1 },
];
export const checkpoints: number[] = [A];
export const solids: Solid[] = [{ t: "rock", d: A + AT.rock, hd: 14, x: 0, y: 0, hw: 14, hh: 14, r: 14, seed: 7 }];
export const room: [number, number, number, number][] = [[A, 66, -34, 44]];
export const speeds: [number, number][] = [[A, 60]];
export const inside: [number, number][] = [];
