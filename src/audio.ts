// audio.ts — procedural sound (STUB: silent; replaced by the full synth rig).
import type { GameEvent, World } from "./world.ts";
import type { Tuning } from "./tuning.ts";
import type { FrameView } from "./loop.ts";

export interface AudioRig {
  /** Call from a user gesture: browsers won't start audio otherwise. Safe to call repeatedly. */
  unlock(): void;
  event(ev: GameEvent, w: World, T: Tuning): void;
  frame(view: FrameView): void;
  dispose(): void;
}

export function createAudio(): AudioRig {
  return { unlock() {}, event() {}, frame() {}, dispose() {} };
}
