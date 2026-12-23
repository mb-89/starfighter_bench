// warpburst.ts — how something of the warp ends: it does not burn, for there is nothing in it that could. The place where it was open lets
// go: a light, shreds that fly out, slow down, and are drawn back in to where it was; and then that closes, too.
import type { Fx } from "../../sim/mission/types.ts";
import { K } from "../../sim/mission/types.ts";
import { clamp, rng } from "../../core/math.ts";
import { SP, type Lines, type RGB, type Sprites } from "../fx/batch.ts";

const ROSE: RGB = [1, 0.36, 0.74], PALE: RGB = [1, 0.78, 0.92], DEEP: RGB = [0.5, 0.14, 0.8];
/** Is this one of theirs? */
export const ofWarp = (k: number) => k === K.limb || k === K.brood || k === K.egg || k === K.queen || k === K.veil;
export function warpBurst(f: Fx, t: number, z0: number, big: number, lines: Lines, sprites: Sprites, flashes: { x: number; y: number; z: number; g: number; c: RGB }[]) {
  const s = f.s * (big ? 2.2 : 1.2), life = big ? 1.9 : 0.95, u = t / life; if (u < 0 || u >= 1) return; const r = rng(f.id * 7 + 3), z = z0 - f.vd * t, x = f.x + f.vx * t * 0.6, y = f.y + f.vy * t * 0.6, out = Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.8, end = 1 - u;
  if (t < 0.22) flashes.push({ x, y, z, g: (1 - t / 0.22) * s * 0.7, c: ROSE }); sprites.add(SP.glow, x, y, z, (5 + 9 * out) * s, 0, 0, 0, ROSE, 0.85 * end); sprites.add(SP.glow, x, y, z, (2 + 3 * out) * s, 0, 0, 0, PALE, 1.1 * end);
  sprites.add(SP.ring, x, y, z, (2 + 13 * out) * s, 0.35 + 0.5 * u, r(), r() * 6, ROSE, 1.2 * end); sprites.add(SP.ring, x, y, z, (1 + 19 * clamp(1 - u * 1.4)) * s, 0.8, r(), r() * 6, DEEP, 1.1 * clamp(u * 4) * end);
  for (let i = 0; i < (big ? 46 : 16); i++) { const a = r() * 6.283, b = Math.acos(r() * 2 - 1), v = (5 + r() * 15) * s, o = r() * 0.16, tw = (r() - 0.5) * 3, P = (q: number): [number, number, number] => { const k = clamp((q - o) / (1 - o)), d = v * Math.sin(Math.min(1, k * 1.06) * Math.PI) ** 0.7, A = a + tw * k * k; return [x + Math.sin(b) * Math.cos(A) * d, y + Math.sin(b) * Math.sin(A) * d, z + Math.cos(b) * d]; }, p = P(u), q = P(Math.max(0, u - 0.05)); lines.add(...q, ...p, 0.05 * s, 0.24 * s * (0.5 + r()), i % 3 ? ROSE : DEEP, 0.2 * end, 1.3 * end, 0.45); }
}
