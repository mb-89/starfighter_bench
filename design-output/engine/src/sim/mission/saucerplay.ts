// saucerplay.ts — the saucer's way as it is played: the relays, the gate, the hangar, the fight, the jump. Numbers: saucer.ts.
import type { World } from "../world.ts";
import { SAUCER } from "./spurs.ts";

/** You are there, or there again: `cp` is the checkpoint. */
export function saucerBegin(_w: World, _cp: number): void {}
/** Every tick on the main way: the relays, and what the saucer does when you do not come after it. */
export function relayStep(_w: World): void {}
/** Every tick on the saucer's way, whatever the mode. At its end: win(). */
export function saucerStep(w: World, win: () => void): void { const m = w.m!; if ((m.mode === 0 || m.mode === 3) && m.d > SAUCER.at + 3000) win(); }
