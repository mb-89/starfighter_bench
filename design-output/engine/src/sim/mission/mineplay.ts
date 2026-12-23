// mineplay.ts — the mine as it is played: what is special there, its boss, and the end. Numbers: mine.ts.
import type { World } from "../world.ts";
import { MINE } from "./spurs.ts";

/** You are there, or there again: `cp` is the checkpoint. (All else is as after any new start.) */
export function mineBegin(_w: World, _cp: number): void {}
/** Every tick on this way, whatever the mode. At its end: win(). */
export function mineStep(w: World, win: () => void): void { if (w.m!.mode === 0 && w.m!.d > MINE.at + 3000) win(); }
