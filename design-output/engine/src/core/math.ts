// math.ts — small helpers shared by sim and render. No three.js here.

export type V3 = [number, number, number];

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number) => clamp((v - a) / (b - a));
export const smooth = (t: number) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};
export const smoother = (t: number) => {
  t = clamp(t);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const easeOut = (t: number, p = 3) => 1 - Math.pow(1 - clamp(t), p);
export const easeIn = (t: number, p = 3) => Math.pow(clamp(t), p);
/** 0 → 1 → 0 over [a, b], smooth on both sides. */
export const bump = (t: number, a: number, b: number) => {
  const u = invLerp(a, b, t);
  return Math.sin(u * Math.PI) ** 2;
};
export const lerpAngle = (a: number, b: number, t: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

export const v3 = (x = 0, y = 0, z = 0): V3 => [x, y, z];
export const vlerp = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const vnorm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Normalised lerp: a cheap slerp for directions. */
export const dlerp = (a: V3, b: V3, t: number): V3 => vnorm(vlerp(a, b, t));

/** Deterministic wobble: a few sines, no state. Used for shake and flicker. */
export const wobble = (t: number, seed: number) =>
  Math.sin(t * 13.1 + seed * 1.7) * 0.5 + Math.sin(t * 29.3 + seed * 4.1) * 0.3 + Math.sin(t * 51.7 + seed * 9.3) * 0.2;

/** mulberry32: seeded RNG for anything that must look the same every load. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
