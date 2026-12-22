// fall.ts — the end of the carrier, as a function of the seconds since you left it: who gets away, where it breaks, and
// where its two halves go. In the carrier's own frame; the level draws the ships and the hull by it, the effects the fire.
import { rng } from "../../core/math.ts";
import { BLOW } from "../../sim/mission/descent.ts";

export const CUT = -1920, HALVES = [1, -1] as const; // broken through at the reactor; the front half, the rear half
/** Where a half has gone (its own middle stays its middle), and how it has turned: yaw, roll, pitch. */
export function half(side: number, sec: number): { x: number; y: number; z: number; yaw: number; roll: number; pitch: number } {
  const t = Math.max(0, sec - BLOW), go = 260 * (1 - Math.exp(-t * 0.4)) + t * 11, k = 1 - Math.exp(-t * 0.2);
  return { x: side > 0 ? go : -go, y: side * go * 0.3, z: 0, yaw: side * (k * 0.12 + t * 0.0016), roll: side * (k * 0.2 + t * 0.004), pitch: k * 0.14 * side };
}
/** A place on the hull (carrier's frame) → where it is now, broken off and turning. */
export function onHalf(x: number, y: number, z: number, sec: number, o: number[]) {
  if (sec < BLOW) { o[0] = x; o[1] = y; o[2] = z; return o; }
  const s = x > CUT ? 1 : -1, h = half(s, sec), mx = s > 0 ? 0 : -3300, mz = -1000; let a = x - mx, b = y, c = z - mz, t;
  const turn = (p: number, q: number, r: number): [number, number] => [p * Math.cos(r) - q * Math.sin(r), p * Math.sin(r) + q * Math.cos(r)];
  [b, c] = turn(b, c, h.pitch); [a, b] = turn(a, b, h.roll); [c, a] = turn(c, a, h.yaw); t = mx + h.x;
  o[0] = a + t; o[1] = b + h.y; o[2] = c + mz + h.z; return o;
}

export const LEAVING = 96;
/** One of those who get away: kind 0 a capsule, 1 a fighter. Place, and the way it flies; null while it is not there. */
export function leaver(i: number, sec: number): { kind: number; p: number[]; v: number[]; t: number } | null {
  const r = rng(i * 7717 + 5), kind = i % 3 === 2 ? 1 : 0, t0 = 1.5 + r() * 15, life = 15 + r() * 8, t = sec - t0; if (t < 0 || t > life) return null;
  const x0 = -4200 + r() * 5000, y0 = (r() - 0.5) * 300, up = (r() - 0.5) * 0.7, on = r() * 0.8 - 0.1, V = kind ? 210 + r() * 120 : 60 + r() * 70, L = Math.hypot(on, up, 1), v = [(on / L) * V, (up / L) * V, (-1 / L) * V];
  const s = V * (t + 0.6 * Math.exp(-t * 2) - 0.6) / V, wob = kind ? 0 : Math.sin(t * 1.7 + i) * 4; // (it is thrown out, then its engine lights)
  return { kind, p: [x0 + v[0] * s * (1 + t * 0.04), y0 + v[1] * s + wob, -2010 + v[2] * s], v, t };
}
/** The fires: where they break out, one after another, and never stop. n: how many at once. */
export function fires(sec: number, f: (id: number, x: number, y: number, z: number, t: number, s: number) => void) {
  // before it breaks: nearer and nearer to each other; after: fewer, larger, at the wound and along both halves
  for (let i = 0; i < 54; i++) { const r = rng(i * 71 + 9), t0 = 0.6 + (BLOW - 0.8) * Math.sqrt(r()), x = -4500 + r() * 5600, y = (r() - 0.5) * 420, s = 4 + r() * 9; if (sec > t0 && sec < t0 + 2.6) f(i * 41, x, y, -2010 + r() * 30, sec - t0, s); }
  const u = sec - BLOW - 0.8; if (u < 0) return;
  for (let c = Math.max(0, Math.floor(u / 0.34) - 9); c <= u / 0.34; c++) { const r = rng(c * 311 + 77), at = c * 0.34 + r() * 0.2, t = u - at; if (t < 0 || t > 2.6) continue; const near = r() < 0.45, x = near ? CUT + (r() - 0.5) * 500 : -4500 + r() * 5600; f(c * 57 + 9000, x, (r() - 0.5) * 380, r() < 0.7 ? -2010 : -1000 + (r() - 0.5) * 1800, t, 7 + r() * r() * 17); }
}
