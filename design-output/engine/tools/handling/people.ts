// people.ts — a person at the stick, as aircraft engineers model one (McRuer's crossover model): sees how far off it is, answers a fifth of
// a second late, the hand takes another tenth, and it is never quite still. How hard they push is up to them: a person finds the best for a
// machine, so the tasks are flown with several and the best counts. And the ideal machine, for comparison: the same speed and the same
// fastest turning, but it turns at once, and exactly as far as the stick is over. How much worse a person does with ours is what our handling costs.
import { type Craft, type Hand, type See, DT } from "./craft.ts";

export interface Person { /** stick per rad off */ push: number; /** how much it reckons with how the error changes (s): skill */ lead?: number; delay?: number; hand?: number; shake?: number; seed?: number }
/** Other people, and other things to follow: LUCK=2, 3 … To see whether something was only tuned for these. */
const LUCK = +((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.LUCK ?? 0);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** One axis of the hands: error in (rad), stick out. */
export function hands(p: Person) {
  const late = Math.round((p.delay ?? 0.2) / DT), slow = p.hand ?? 0.1, q: number[] = [], lead = p.lead ?? 0; let x = 0, was: number | null = null, d = 0, n = 0, r = ((p.seed ?? 1) + 10 * LUCK) * 7919 + 13, off = 0; const rnd = () => ((r = (r * 48271) % 2147483647) / 2147483647) * 2 - 1;
  return (e: number) => {
    d += ((was === null ? 0 : (e - was) / DT) - d) * 0.08; was = e; q.push(e + lead * d); const seen = q.length > late ? q.shift()! : 0; if (n++ % 18 === 0) off = rnd() * (p.shake ?? 0.05);
    x += (clamp(p.push * seen, -1, 1) * (1 + off) + off * 0.5 - x) * (DT / slow); return clamp(x, -1, 1);
  };
}
/** The ideal machine: R, Ry the fastest it turns sideways and up (rad/s), v how fast it goes; lean: how much harder with A. */
export function ideal(R: number, Ry: number, v: number, lean = 1, at?: { x: number; y: number; z: number; dir: number; pitch?: number }): Craft {
  const s: See = { nose: 0, path: 0, view: 0, noseY: 0, pathY: 0, viewY: 0, roll: 0, v, ax: 0, ay: 0, x: at?.x ?? 0, y: at?.y ?? 0, z: at?.z ?? 0 }, dir = at?.dir ?? 0; if (at?.pitch) s.pathY = at.pitch;
  return { w: null as never, dir, act(h: Hand) { s.path += clamp(h.x, -1, 1) * R * (h.lean ? lean : 1) * DT; s.pathY = clamp(s.pathY + clamp(h.y, -1, 1) * Ry * DT, -1.4, 1.4); s.nose = s.view = s.path; s.noseY = s.viewY = s.pathY; const c = Math.cos(s.pathY) * v * DT; s.x += Math.sin(dir + s.path) * c; s.z += Math.cos(dir + s.path) * c; s.y += Math.sin(s.pathY) * v * DT; }, see: () => ({ ...s }) };
}
/** Something that wanders about, unpredictably: rad, and how fast it goes at the most is about 1.6 · fast. */
export const wander = (fast: number, k0 = 0, k = k0 + LUCK * 1.7) => (t: number) => fast * (0.62 * Math.sin(0.5 * t + k) / 0.5 + 0.55 * Math.sin(1.13 * t + 1 + 2 * k) / 1.13 + 0.45 * Math.sin(1.97 * t + 2.2 + k) / 1.97) - fast * (0.62 * Math.sin(k) / 0.5 + 0.55 * Math.sin(1 + 2 * k) / 1.13 + 0.45 * Math.sin(2.2 + k) / 1.97);
