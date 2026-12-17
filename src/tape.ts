// ─────────────────────────────────────────────────────────────────────────────
// tape.ts — the flight recorder behind rewind (,) and the instant-replay loop (/).
//
// The sim is deterministic and the world is plain JSON, so time travel is nearly
// free: every sim step writes down the nine numbers of input it consumed, and
// twice a second the whole world is written down as one string (a keyframe).
// Going back to tick N = restore the last keyframe before N, then re-fly the
// recorded inputs up to N. That is exact — not an approximation of the past.
//
// Re-flying the tape under EDITED tuning is the point of the replay loop: fly a
// manoeuvre once, loop it, change a number in tuning.ts, and watch the very same
// stick inputs produce a different flight. No hands needed while you tune.
//
// Engine-free and step-free: this file only stores and retrieves. loop.ts owns
// the stepping (see seek / runStep there).
// ─────────────────────────────────────────────────────────────────────────────

import { WORLD_VERSION, type World } from "./world.ts";
import type { Input } from "./input.ts";

/** How far back the tape reaches. */
export const TAPE_SECONDS = 30;
/** Sim ticks between keyframes (half a second at 120 Hz): the most a seek ever has to re-fly. */
export const KEY_EVERY = 60;
const FIELDS = 9; // numbers per recorded Input

export interface TapeKey {
  tick: number; // the world as it was BEFORE the step from `tick` to `tick + 1`
  json: string;
}

export interface Tape {
  version: number; // WORLD_VERSION the keyframes were written with
  epoch: number; // store.epoch this tape belongs to (a restart or a loaded state starts a new one)
  cap: number; // ticks of input kept
  inputs: Float64Array; // cap × 9, ring-indexed by tick (64-bit: a replay must feed the sim the exact same numbers)
  keys: TapeKey[]; // oldest first
  begin: number; // the oldest tick that can be returned to
  end: number; // the newest recorded tick — "now" on the live edge

  // ── the instant-replay loop ──
  loop: boolean;
  loopStart: number;
  loopEnd: number;
  hold: number; // seconds left of the freeze-frame at the end of a lap

  /** Ticks to step backward, requested by the keyboard and consumed by the loop. */
  back: number;
}

export function createTape(simHz: number): Tape {
  const cap = Math.round(TAPE_SECONDS * simHz);
  return {
    version: WORLD_VERSION, epoch: -1, cap, inputs: new Float64Array(cap * FIELDS), keys: [],
    begin: 0, end: 0, loop: false, loopStart: 0, loopEnd: 0, hold: 0, back: 0,
  };
}

/** Start an empty tape at `tick`: nothing before it can be reached any more. */
export function tapeClear(tape: Tape, tick: number, epoch: number): void {
  tape.version = WORLD_VERSION;
  tape.epoch = epoch;
  tape.keys.length = 0;
  tape.begin = tape.end = tick;
  tape.loop = false;
  tape.hold = 0;
  tape.back = 0;
}

/**
 * Record the input that is about to advance the world from `w.tick` to `w.tick + 1`
 * (call it right before the step, on the live edge only).
 */
export function tapeRecord(tape: Tape, w: World, input: Input, epoch: number): void {
  const t = w.tick;
  // a new sortie, a loaded state, a fast-forward: the old tape no longer leads here
  if (tape.version !== WORLD_VERSION || tape.epoch !== epoch || t !== tape.end) tapeClear(tape, t, epoch);
  if (tape.keys.length === 0 || t % KEY_EVERY === 0) tape.keys.push({ tick: t, json: JSON.stringify(w) });

  const o = (t % tape.cap) * FIELDS;
  const a = tape.inputs;
  a[o] = input.moveX; a[o + 1] = input.moveY; a[o + 2] = input.boost; a[o + 3] = input.brake;
  a[o + 4] = input.gatlingHeld ? 1 : 0; a[o + 5] = input.artilleryPressed ? 1 : 0; a[o + 6] = input.rocketPressed ? 1 : 0;
  a[o + 7] = input.rollLeft ? 1 : 0; a[o + 8] = input.rollRight ? 1 : 0;
  tape.end = t + 1;

  // forget keyframes whose inputs the ring has overwritten
  while (tape.keys.length > 1 && tape.keys[0].tick < tape.end - tape.cap) tape.keys.shift();
  tape.begin = tape.keys[0].tick;
}

/** The input that was flown from `tick` to `tick + 1` (begin ≤ tick < end). */
export function tapeRead(tape: Tape, tick: number, out: Input): void {
  const o = (tick % tape.cap) * FIELDS;
  const a = tape.inputs;
  out.moveX = a[o]; out.moveY = a[o + 1]; out.boost = a[o + 2]; out.brake = a[o + 3];
  out.gatlingHeld = a[o + 4] === 1; out.artilleryPressed = a[o + 5] === 1; out.rocketPressed = a[o + 6] === 1;
  out.rollLeft = a[o + 7] === 1; out.rollRight = a[o + 8] === 1;
}

/** Someone took the stick at `tick`: everything recorded after it is a future that no longer happens. */
export function tapeCut(tape: Tape, tick: number): void {
  while (tape.keys.length > 1 && tape.keys[tape.keys.length - 1].tick > tick) tape.keys.pop();
  tape.end = Math.max(tape.begin, tick);
  tape.loop = false;
  tape.hold = 0;
}

/** The last keyframe at or before `tick`. */
export function tapeKeyFor(tape: Tape, tick: number): TapeKey | null {
  const k = tape.keys;
  for (let i = k.length - 1; i >= 0; i--) if (k[i].tick <= tick) return k[i];
  return null;
}
