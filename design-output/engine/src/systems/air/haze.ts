// haze.ts — what the air does at each moment of the descent, as plain functions of k (0 in space … 1 just over the
// ground). No drawing here: the sky, the clouds, the fog on ships and the lights all read the same numbers, so they agree.
//
//   airAt(k)          height, colours, fog and light at k
//   fade(k, metres)   how much of the air's colour lies over something that far away (0…1): for what has no fog of its
//                     own (additive sprites, lines): multiply their brightness by 1 − fade
import * as P from "../../core/params.ts";
import { clamp, lerp } from "../../core/math.ts";

P.group("air", "Descent", [
  { id: "air.cover", label: "Clouds: fewer … more", min: -1, max: 1, step: 0.05, def: 0 },
  { id: "air.rush", label: "How fast the air rushes past", min: 0.5, max: 3, step: 0.05, def: 1.3 },
  { id: "air.haze", label: "Haze", min: 0.3, max: 2.5, step: 0.05, def: 1 },
  { id: "air.wash", label: "White-outs on the way through a cloud", min: 0, max: 1, step: 0.05, def: 1 },
  { id: "air.heat", label: "Glow of the heating", min: 0, max: 2, step: 0.05, def: 1 },
  { id: "air.low", label: "Height over the water at the end (m)", min: 25, max: 200, step: 5, def: 60 },
  { id: "air.sharp", label: "Sharpness of the clouds (share of the screen's pixels, each way)", min: 0.25, max: 1, step: 0.05, def: 0.45 },
  { id: "air.at", label: "Look at it: how far down (−1 = off, else 0 … 1)", min: -1, max: 1, step: 0.001, def: -1 },
  { id: "air.look", label: "Look at it: which way (0 ahead, 3.14 back)", min: 0, max: 6.28, step: 0.02, def: 3.14 },
  { id: "air.tilt", label: "Look at it: up or down", min: -0.6, max: 0.9, step: 0.01, def: 0 },
]);

export type C3 = [number, number, number];
/** A curve through points that never overshoots them and has no kinks. */
export function curve(pts: [number, number][]) {
  const n = pts.length, d = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0])), m = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x: number) => {
    if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
const curve3 = (pts: [number, C3][]) => { const c = [0, 1, 2].map((j) => curve(pts.map(([k, v]) => [k, v[j]]))); return (k: number): C3 => [c[0](k), c[1](k), c[2](k)]; };

/** The planet's radius here (m): small, so that the horizon still bends when you come out of space. */
export const RADIUS = 3.6e6;
/** Where the clouds are: the flat bases and the highest tops of the cumulus, and the sheet of cirrus over them (m). */
export const BASE = 1100, TOP = 3500, CIRRUS = 7800;
/** Metres flown from k = 0 to 1, about: only to guess how steep the way is (for what is flown through, and in the preview). */
export const LENGTH = 20000;

// log of the height, so that it falls evenly from 60 km to the water
const H = curve([[0.1, Math.log(60000)], [0.2, Math.log(17000)], [0.3, Math.log(9300)], [0.36, Math.log(6900)], [0.42, Math.log(4900)], [0.48, Math.log(3500)], [0.6, Math.log(2250)], [0.7, Math.log(1450)], [0.76, Math.log(980)], [0.84, Math.log(470)], [0.92, Math.log(170)], [1, Math.log(60)]]);
/** Height over the water (m). Above k ≈ 0.2 it is only a number: the planet is still drawn as a ball. */
export const heightAt = (k: number) => Math.exp(H(k)) * Math.pow(P.get("air.low") / 60, clamp((k - 0.8) / 0.2));

// linear colours
const ZEN = curve3([[0, [0, 0, 0]], [0.15, [0.001, 0.003, 0.012]], [0.3, [0.004, 0.02, 0.09]], [0.45, [0.018, 0.068, 0.23]], [0.6, [0.034, 0.12, 0.36]], [0.8, [0.05, 0.17, 0.43]], [1, [0.062, 0.2, 0.47]]]);
const HOR = curve3([[0, [0.08, 0.2, 0.5]], [0.15, [0.10, 0.25, 0.56]], [0.3, [0.2, 0.4, 0.68]], [0.45, [0.33, 0.52, 0.74]], [0.6, [0.45, 0.62, 0.80]], [0.8, [0.52, 0.67, 0.80]], [1, [0.58, 0.71, 0.81]]]);
const WIDE = curve([[0, 0.02], [0.15, 0.04], [0.3, 0.1], [0.45, 0.17], [0.7, 0.22], [1, 0.2]]);
const FULL = curve([[0, 0], [0.1, 0], [0.2, 0.25], [0.32, 0.8], [0.42, 1], [1, 1]]); // how much of the stars the air over you hides
const RIM = curve([[0, 0], [0.04, 0.15], [0.14, 0.9], [0.24, 1], [1, 1]]); // the same just over the horizon
const SEE = curve([[0, 9e5], [0.15, 3e5], [0.25, 1.1e5], [0.34, 6.5e4], [0.45, 3.4e4], [0.6, 1.9e4], [0.72, 1.25e4], [0.8, 9500], [1, 7500]]); // metres to a haze of 63 %

export interface AirNow {
  k: number; height: number;
  /** sky: colour overhead and at the horizon (linear), how far up the pale band reaches (radians), how much of the stars is hidden overhead / at the horizon */
  zen: C3; hor: C3; wide: number; full: number; rim: number;
  /** metres to a haze of 63 % for the clouds and the ground */
  see: number;
  /** fog for the ships' scene (THREE.Fog, straight from near to far; the colour as it is on the screen, not linear) */
  fog: { near: number; far: number; color: C3 };
  /** the sun's strength and colour (linear), and the light from everywhere else, both against space = 1 */
  sun: number; sunColor: C3; sky: number; skyColor: C3;
  heat: number; // the heating glow, 0…1
  clouds: number; // the cumulus are there, 0…1
}
const enc = (x: number) => Math.pow(Math.max(x, 0), 1 / 2.2), bell = (x: number, a: number, b: number, c: number) => { const t = x < b ? clamp((x - a) / (b - a)) : clamp((c - x) / (c - b)); return t * t * (3 - 2 * t); };
const step = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function airAt(k: number): AirNow {
  k = clamp(k);
  const zen = ZEN(k), hor = HOR(k), hz = P.get("air.haze"), up = 0.42;
  // Ships fade towards the sky as it is a hand's breadth over the horizon. The wreck, 2 to 14 km behind and 6 km long, must
  // stay a giant in the haze as long as you are over the clouds' feet: the straight fog reaches far, then closes.
  const under = step(0.68, 0.82, k), thin = step(0.12, 0.42, k);
  const far = lerp(lerp(lerp(3e5, 6e4, step(0.08, 0.25, k)), 1.75e4, thin), 6500, under) / hz;
  return {
    k, height: heightAt(k), zen, hor, wide: WIDE(k), full: FULL(k), rim: RIM(k), see: SEE(k) / hz,
    fog: { near: 0, far, color: [0, 1, 2].map((i) => enc(lerp(zen[i], hor[i], up)) * lerp(0.2, 1, step(0.05, 0.3, k))) as C3 },
    sun: lerp(1, 0.92, step(0.3, 0.6, k)) * lerp(1, 0.9, under), sunColor: [1, lerp(0.88, 0.9, k), lerp(0.72, 0.74, k)],
    sky: lerp(1, 3.1, step(0.15, 0.55, k)), skyColor: [lerp(0.216, 0.42, thin), lerp(0.279, 0.55, thin), lerp(0.434, 0.7, thin)],
    heat: bell(k, 0.1, 0.23, 0.36), clouds: step(0.2, 0.32, k),
  };
}
/** How much of the air's colour lies over something `m` metres away, 0…1: the same as the fog on the ships. */
export const fade = (k: number, m: number) => { const f = airAt(k).fog; return clamp((m - f.near) / (f.far - f.near)); };
