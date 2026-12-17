// motion.ts — how the instruments move, as arithmetic.
//
// Everything the HUD animates in answer to the game (a jolt, a snap, a banner
// sliding in) is a pure function of SIM TIME: an event leaves a timestamp, and
// each frame asks "how old is it now?". Nothing here owns a timer, so the motion
// freezes on pause, crawls in slow motion and comes out identical in every
// screenshot — and a rebuilt HUD has nothing to restore.

/** "This never happened": the resting value of every event timestamp. */
export const NEVER = -1e9;

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Fast start, soft landing. */
export function easeOut(t: number): number {
  const k = 1 - t;
  return 1 - k * k * k;
}

/** Soft start, fast exit. */
export function easeIn(t: number): number {
  return t * t * t;
}

/** Overshoots its mark a little, then settles: for things that slam into place. */
export function easeBack(t: number): number {
  const k = t - 1;
  return 1 + k * k * (2.7 * k + 1.7);
}

/**
 * Progress 0..1 of a one-shot that began at `at` and lasts `dur` seconds.
 * Finished (1) once it is over — and also if time has run backwards past it.
 */
export function phase(now: number, at: number, dur: number): number {
  const t = (now - at) / dur;
  return t < 0 || t > 1 ? 1 : t;
}

/** Is a one-shot that began at `at` still inside its `dur` seconds? */
export function within(now: number, at: number, dur: number): boolean {
  const age = now - at;
  return age >= 0 && age < dur;
}

/** A decaying wiggle, −1..1, for elements that get knocked: zero once `dur` has passed. */
export function jolt(now: number, at: number, dur: number, cycles = 3): number {
  const t = (now - at) / dur;
  if (t < 0 || t >= 1) return 0;
  const k = 1 - t;
  return Math.sin(t * cycles * Math.PI * 2) * k * k;
}

/** A square wave in sim time: true for the first half of every cycle. */
export function blink(now: number, hz: number): boolean {
  const c = now * hz;
  return c - Math.floor(c) < 0.5;
}
