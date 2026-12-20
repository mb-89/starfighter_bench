// recorder.ts — the last minute, kept as inputs + one keyframe per second.
//
// Invariant: world.tick === cursor. Stepping back = restore the keyframe at or
// before the target, then re-simulate the recorded inputs up to it. Because the
// sim is deterministic and only reads packed inputs, that rebuilds the exact
// state. A "cut" keyframe marks a jump (dev goto): stepping forward onto it
// loads it instead of simulating.
//
// cursor < head  → we are in the past (paused, or replaying)
// cursor === head → live

import type { Packed } from "./input.ts";
import { NEUTRAL } from "./input.ts";

export const KEY_EVERY = 120; // ticks between keyframes (1 s)
export const KEEP = 60 * 120; // ticks kept (60 s)

interface Kf<W> { tick: number; w: W; cut?: boolean }

export interface RecorderJSON<W> { kfs: Kf<W>[]; inputs: Packed[]; base: number; head: number; cursor: number }

const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o));

export class Recorder<W extends { tick: number }> {
  kfs: Kf<W>[] = [];
  inputs: Packed[] = []; // inputs[i] steps tick base+i → base+i+1
  base = 0;
  head = 0;
  cursor = 0;

  constructor(private step: (w: W, p: Packed) => void, w: W, saved?: RecorderJSON<W> | null) {
    if (saved && saved.kfs?.length && saved.cursor === w.tick) Object.assign(this, saved);
    else this.reset(w);
  }

  reset(w: W) {
    this.kfs = [{ tick: w.tick, w: clone(w), cut: true }];
    this.inputs = [];
    this.base = this.head = this.cursor = w.tick;
  }

  get oldest() { return this.kfs[0].tick; }
  get live() { return this.cursor === this.head; }
  get seconds() { return (this.head - this.oldest) / 120; }

  /** Live tick: call BEFORE stepping w with p. */
  record(w: W, p: Packed) {
    const last = this.kfs[this.kfs.length - 1];
    if (w.tick % KEY_EVERY === 0 && last.tick !== w.tick) this.kfs.push({ tick: w.tick, w: clone(w) });
    this.inputs[w.tick - this.base] = p;
    this.head = this.cursor = w.tick + 1;
    this.trim();
  }

  private trim() {
    while (this.kfs.length > 1 && this.head - this.kfs[1].tick >= KEEP) this.kfs.shift();
    const n = this.kfs[0].tick - this.base;
    if (n > 0) {
      this.inputs.splice(0, n);
      this.base += n;
    }
  }

  /** Rebuild the world at any recorded tick. */
  seek(target: number): W {
    target = Math.max(this.oldest, Math.min(this.head, Math.round(target)));
    let kf = this.kfs[0];
    for (const k of this.kfs) if (k.tick <= target) kf = k;
    const w = clone(kf.w);
    while (w.tick < target) this.step(w, this.inputs[w.tick - this.base] ?? NEUTRAL);
    this.cursor = target;
    return w;
  }

  /** One tick forward through the recording. Returns null at the head (caller goes live). */
  forward(w: W): W | null {
    if (this.cursor >= this.head) return null;
    const next = this.cursor + 1;
    const cut = this.kfs.find((k) => k.tick === next && k.cut);
    if (cut) w = clone(cut.w);
    else this.step(w, this.inputs[this.cursor - this.base] ?? NEUTRAL);
    this.cursor = next;
    return w;
  }

  /** Drop everything after the cursor (taking over from a replay, or a jump). */
  truncate() {
    if (this.cursor >= this.head) return;
    this.inputs.length = Math.max(0, this.cursor - this.base);
    this.kfs = this.kfs.filter((k) => k.tick <= this.cursor);
    this.head = this.cursor;
  }

  /** A discontinuity: w replaces the world at tick cursor+1. */
  cut(w: W) {
    this.truncate();
    this.inputs[this.cursor - this.base] = NEUTRAL;
    w.tick = this.cursor + 1;
    this.kfs.push({ tick: w.tick, w: clone(w), cut: true });
    this.head = this.cursor = w.tick;
    this.trim();
  }

  toJSON(): RecorderJSON<W> {
    return { kfs: this.kfs, inputs: this.inputs, base: this.base, head: this.head, cursor: this.cursor };
  }
}
