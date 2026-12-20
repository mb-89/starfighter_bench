// rand.ts — the level's random numbers: mulberry32 with its state in the game (plain JSON),
// so a replay draws exactly the same numbers.

export function rnd(g: { r: number }): number {
  g.r = (g.r + 0x6d2b79f5) | 0;
  let t = g.r;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A number in [a, b). */
export const rr = (g: { r: number }, a: number, b: number) => a + (b - a) * rnd(g);
