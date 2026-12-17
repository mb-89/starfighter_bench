// rng.ts — the sim's only source of randomness. State lives in world.rng, so a
// run is reproducible from (seed, inputs): tests are exact, save states replay
// identically, and a hot reload can't reshuffle the dice.
import type { World } from "../world.ts";

/** mulberry32 over world.rng → [0, 1). */
export function rand(w: World): number {
  let t = (w.rng = (w.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Uniform in [a, b). */
export function randRange(w: World, a: number, b: number): number {
  return a + (b - a) * rand(w);
}

/** Uniform in [-1, 1). */
export function randSigned(w: World): number {
  return rand(w) * 2 - 1;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
