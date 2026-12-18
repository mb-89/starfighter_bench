// motion.ts — the few curves every model's animation is made of.
//
// They are pure functions of numbers the world already holds (an age, a
// countdown, the sim clock), so an animation is never a thing that has to be
// started and remembered: it is wherever the world says it is — on any frame,
// after any hot reload, and the same in every screenshot.

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** 0 at `edge0`, 1 at `edge1`, eased at both ends (the edges may run either way). */
export function smooth(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Cheap smooth noise in 0..1 from sim time: a flame or a failing lamp stutters the same way every time. */
export function flicker(t: number, rate: number, seed: number): number {
  return 0.5 + 0.25 * Math.sin(t * rate + seed) + 0.15 * Math.sin(t * rate * 2.31 + seed * 1.7) + 0.1 * Math.sin(t * rate * 4.77 + seed * 2.9);
}

/** Progress 0..1 → size 0..1 with a little overshoot: a thing snaps into existence rather than fading in. */
export function popIn(progress: number): number {
  const t = clamp01(progress) - 1;
  return 1 + 2.4 * t * t * t + 1.4 * t * t;
}
