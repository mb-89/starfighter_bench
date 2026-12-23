// queenshape.ts — who lies at the bottom of the mine, as a shape: grown, not built; as an insect queen is, a small hard front and a huge
// soft back full of young, but nothing on her is quite where it belongs. Her openings show where she comes from (render/warpwindow.ts, skin:
// flesh.ts). Here are her parts; deepqueen.ts moves them. Her places (eyes, heart, nest): AT in sim/mission/queen.ts. y up, z towards you.
import * as THREE from "three";
import { Grown, hole, type V } from "./flesh.ts";
import { rng } from "../../core/math.ts";

/** The front, round a tube that runs down. */ const FRONT = Math.PI / 2;
const TAU = Math.PI * 2, bump = (x: number, w: number) => Math.exp(-(x * x) / (w * w));
/** Her middle: a breast like a cage of ribs, open before the heart; round that stand teeth. */
export function trunk(): THREE.BufferGeometry {
  const G = new Grown(); // (the tube runs from her neck down; a = where round it: the front is found by its place)
  G.tube([[0, 21, 2, 4.5], [0, 14, -1, 8.4], [0, 5, -1, 11.4], [0, -4, 0, 11.6], [0, -12, -2, 8.2], [0, -17, -4, 6]], 40, 46, (t, a) => { const rib = Math.max(0, Math.sin(t * 44)) * 0.09, front = hole(t, a, 0.62, FRONT, 0.17, 0.66), side = Math.max(hole(t, a, 0.36, FRONT + 1.5, 0.07, 0.34), hole(t, a, 0.40, FRONT - 1.5, 0.08, 0.3), hole(t, a, 0.2, FRONT + 0.45, 0.045, 0.2)); return [1 + rib * (1 - front) + 0.10 * bump(front - 0.42, 0.12), Math.max(front, side), 0.1]; }, 1.15);
  for (let k = 0; k < 14; k++) { const s = k % 2 ? 1 : -1, y = 4 - Math.floor(k / 2) * 2.3, w = 6.2 * Math.sqrt(Math.max(0, 1 - ((y + 3) / 9) ** 2)) + 0.8; G.tube([[s * (w + 3), y + 0.6, 9.5, 1.0], [s * (w + 1), y + 0.2, 12.6, 0.75], [s * (w - 2.6), y - 0.6, 13.4, 0.12]], 7, 8); } // the teeth
  for (const s of [-1, 1]) G.tube([[s * 9, 15, -3, 2.6], [s * 15, 21, -6, 2.4], [s * 19, 30, -13, 1.3], [s * 17, 38, -20, 0.2]], 9, 14); // what stands up from her shoulders
  return G.done();
}
/** Her head: long, with a crown of horns, too many eyes, and under them a mouth that opens to the sides. */
export function head(): THREE.BufferGeometry {
  const G = new Grown(); G.tube([[0, 7, -13, 2.4], [0, 6, -7, 5.4], [0, 3.2, 0, 6.6], [0, 0, 6, 4.8], [0, -3.4, 10.5, 2.6], [0, -5.4, 12, 0.9]], 30, 34, (t, a) => [1 + 0.05 * Math.sin(a * 5 + t * 20), Math.max(...EYES.map(([t0, a0, r]) => Math.max(hole(t, a, t0, a0, r, r * 5.4), hole(t, a, t0, Math.PI - a0, r, r * 5.4)))), 0], 1.12);
  for (let k = 0; k < 7; k++) { const u = (k - 3) / 3, l = 1 - Math.abs(u) * 0.3; G.tube([[u * 5, 8, -9, 1.7], [u * 10, 14 * l + 2, -13, 1.4], [u * 15, 22 * l, -19, 0.9], [u * 17, 28 * l, -29, 0.1]], 8, 14, (t) => [1 + 0.12 * Math.sin(t * 40), 0, 0]); }
  return G.done();
}
/** [along, round, how large]: on one side; the other has the same. */
const EYES: [number, number, number][] = [[0.52, 0.55, 0.078], [0.4, 0.85, 0.064], [0.66, 0.35, 0.056], [0.3, 0.5, 0.05], [0.46, 1.25, 0.046]];
/** One half of her mouth, on its hinge (0, 0, 0): opens to the side. */
export function jaw(): THREE.BufferGeometry { const G = new Grown(); G.tube([[0, 0, 0, 1.9], [4.4, -1.6, 4, 1.8], [5, -4.4, 9, 1.2], [1.6, -7, 13, 0.12]], 10, 16, (t) => [1 + 0.08 * Math.sin(t * 30), 0, 0]); for (let i = 0; i < 4; i++) G.tube([[4.2 - i * 0.2, -2.4 - i * 1.0, 5 + i * 1.8, 0.5], [1.8 - i * 0.3, -3 - i * 1.0, 5.8 + i * 1.8, 0.06]], 5, 3); G.tube([[1, -1, 1, 0.8], [2.4, -7, 4, 0.7], [0.4, -12, 6, 0.4], [1.6, -15, 5, 0.08]], 6, 10); return G.done(); }
/** Her back: hung under her, swollen, ringed; between the rings the skin is thin, and open in many places. Her young come out of its end. */
export function back(): THREE.BufferGeometry {
  const G = new Grown(), r = rng(41), W: [number, number, number, number][] = Array.from({ length: 26 }, (_, i) => [0.10 + 0.8 * r(), r() * TAU, 0.045 + 0.045 * r(), 0.3 + 0.36 * r()]);
  G.tube([[0, -13, -3, 5], [0, -18, -8, 10], [0, -26, -13, 15.5], [0, -36, -12, 17.5], [0, -45, -4, 15], [0, -47, 6, 10], [0, -43, 13, 5.5], [0, -39, 16, 4.4]], 44, 72, (t, a) => { const ring = Math.abs(Math.sin(t * Math.PI * 9)), thin = 1 - ring ** 0.6; let o = 0; for (const q of W) o = Math.max(o, hole(t, a, ...q)); return [0.93 + 0.10 * ring ** 0.5 + 0.03 * Math.sin(a * 7 + t * 9), t > 0.985 ? 0.9 : o, thin * 0.9 + 0.1]; }, 1.1);
  for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU, c = Math.cos(a), s = Math.sin(a); G.tube([[c * 4.4, -39 + s * 3, 15 + s * 2.4, 0.9], [c * 7, -36.5 + s * 5, 17.6 + s * 3, 0.6], [c * 5.6, -33 + s * 4.6, 20 + s * 2, 0.08]], 6, 8); } return G.done();
}
/** A leg, from the shoulder (0, 0, 0): thigh, shin, foot; ends lie so far out as `reach` says. */
export function leg(reach: V, knee: V): THREE.BufferGeometry {
  const G = new Grown(), k = knee, e = reach, m = (a: V, b: V, t: number, up = 0): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + up, a[2] + (b[2] - a[2]) * t], o: V = [0, 0, 0], q = (v: V, r: number): [number, number, number, number] => [...v, r];
  G.tube([q(o, 2.6), q(m(o, k, 0.35, 1), 3.4), q(m(o, k, 0.85, 0.6), 2.1), q(k, 2.7), q(m(k, e, 0.18), 1.7), q(m(k, e, 0.5), 2.3), q(m(k, e, 0.85), 1.1), q(e, 0.15)], 13, 44, (t, a) => [1 + 0.06 * Math.sin(t * 70), Math.max(hole(t, a, 0.24, 1.2, 0.07, 0.8), hole(t, a, 0.62, 2.4, 0.08, 0.9), hole(t, a, 0.68, 5.2, 0.06, 0.8)), 0.1]);
  for (let i = 0; i < 6; i++) { const t = 0.12 + i * 0.13, b = m(k, e, t), d: V = [k[0] > 0 ? 0.3 : -0.3, 1, 0.2]; G.tube([q(b, 0.8), q([b[0] + d[0] * 4, b[1] + d[1] * 4.4, b[2] + d[2] * 4], 0.06)], 5, 4); } return G.done();
}
/** A wing: a torn skin between long fingers; more hole than skin, and the holes are not empty. s: which side */
export function wing(s: number, up: number, seed: number): THREE.BufferGeometry {
  const G = new Grown(), r = rng(seed), n = 6, tip = (i: number): V => { const a = (0.25 + (i / (n - 1)) * 1.35) * up, L = 62 - Math.abs(i - 1.6) * 7; return [s * Math.cos(a) * L, Math.sin(a) * L, -16 - i * 3]; }, W = Array.from({ length: 16 }, () => [0.06 + r() * 0.88, 0.28 + r() * 0.66, 0.035 + r() * 0.06, 0.06 + r() * 0.09]);
  for (let i = 0; i < n; i++) { const e = tip(i); G.tube([[0, 0, 0, 1.7], [e[0] * 0.4 + s * 1.5, e[1] * 0.4 + 3 * up, e[2] * 0.3, 1.2], [e[0] * 0.75, e[1] * 0.75 + 1.4 * up, e[2] * 0.75, 0.7], [...e, 0.06]], 7, 18); }
  const P = (i: number, v: number): V => { const e = tip(i), b = Math.sin(v * Math.PI); return [e[0] * v + s * b * 1.2, e[1] * v + 2.6 * up * b, e[2] * v]; };
  G.sheet(60, 26, (u, v) => { const f = u * (n - 1), i = Math.min(n - 2, Math.floor(f)), k = f - i, a = P(i, v), b = P(i + 1, v), sag = Math.sin(k * Math.PI), hem = 1 - 0.34 * sag - 0.10 * Math.sin(u * 47); const q = Math.min(v, hem), A = P(i, q), B = P(i + 1, q); void a; void b; let o = 0; for (const h of W) o = Math.max(o, 1 - 0.5 * Math.hypot((u - h[0]) / h[2], (v - h[1]) / h[3])); return [[A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k - sag * 5 * q], Math.max(0, o), 0.85]; });
  return G.done();
}
/** What she reaches through the wall with: 96 m, straight on along +y, joints like knuckles; where it is soft (34) it swells, and is open. */
export function reach(): THREE.BufferGeometry {
  const G = new Grown(); G.tube([[0, -10, 0, 5.4], [0, 8, 0, 4.6], [0.8, 22, 0, 4], [0, 34, 0, 6.6], [-0.8, 46, 0, 3.6], [0.6, 60, 0, 4.4], [0, 72, 0, 3.2], [-1.5, 84, 0, 2.6], [1, 96, 0, 0.2]], 18, 90, (t, a) => { const y = -10 + t * 106; return [1 + 0.07 * Math.sin(y * 1.5) + 0.03 * Math.sin(a * 5), Math.max(...[0, 1, 2, 3].map((k) => hole(y, a, 34 + (k % 2) * 3, k * 1.571 + 0.4, 4.8, 0.62)), hole(y, a, 60, 1, 3.4, 0.7), hole(y, a, 14, 4, 3.6, 0.6)), 0.1 + 0.8 * bump(y - 34, 6)]; });
  for (let i = 0; i < 16; i++) { const y = 6 + i * 5.2, a = i * 2.4, c = Math.cos(a), s = Math.sin(a), R = 3.4; if (Math.abs(y - 34) < 7) continue; G.tube([[c * R, y, s * R, 1.1], [c * (R + 4), y + 3, s * (R + 4), 0.5], [c * (R + 6), y + 8, s * (R + 6), 0.05]], 6, 7); }
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU, c = Math.cos(a), s = Math.sin(a); G.tube([[c, 82, s, 1.5], [c * 6, 89, s * 6, 1.1], [c * 5, 97, s * 5, 0.08]], 7, 10); } return G.done();
}
/** One of her young: a bag with a face where none should be, a ring of hooked legs, a tail. Flies towards −z… its front is z. */
export function young(): THREE.BufferGeometry {
  const G = new Grown(); G.ball([0, 0, 0], [1.7, 1.4, 2.1], 16, 12, (t, a) => [1 + 0.05 * Math.sin(a * 6), Math.max(hole(t, a, 0.62, Math.PI / 2, 0.2, 0.62), hole(t, a, 0.6, -Math.PI / 2, 0.14, 0.7)), 0.3]);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3, c = Math.cos(a), s = Math.sin(a) * 0.8; G.tube([[c * 1.2, s * 1.2, 0.8, 0.36], [c * 3, s * 3, 0.2, 0.26], [c * 3.6, s * 3.6, 2.6, 0.04]], 5, 7); } G.tube([[0, 0, -1.4, 0.8], [0, 0.8, -3.4, 0.5], [0, -0.3, -5.4, 0.25], [0, 0.6, -7, 0.03]], 7, 10); return G.done();
}
/** An egg: sits on the wall at 0, grows along +y; its top opens (life). */
export function egg(): THREE.BufferGeometry { const G = new Grown(); G.ball([0, 3, 0], [3.5, 4.8, 3.5], 20, 18, (t, a) => [(1 - 0.12 * t) * (1 + 0.05 * Math.sin(a * 4 + 1) + 0.04 * Math.sin(t * 25)), t > 0.86 ? 1 : hole(t, a, 0.62, (Math.round(((a - t) / TAU) * 3) / 3) * TAU + t, 0.17, 0.42), 0.75]); for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU, c = Math.cos(a), s = Math.sin(a); G.tube([[c * 2.6, 2, s * 2.6, 0.9], [c * 5.2, -0.4, s * 5.2, 0.7], [c * 8.6, -1.6, s * 8.6, 0.2]], 6, 8); } return G.done(); }
