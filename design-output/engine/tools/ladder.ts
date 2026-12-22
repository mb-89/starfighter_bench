// ladder.ts — a hand that drives a bend of the practice roads as well as can be: it looks at the curve drawn ahead of the ship
// (foresee) and takes the stick that keeps it nearest to its line and off the rails. For tools/training.ts.
import { step, worldAt } from "../src/sim/step.ts"; import { newTraining } from "../src/sim/mission/index.ts"; import { TRAIN } from "../src/sim/mission/ground.ts"; import { foresee } from "../src/sim/mission/glide.ts"; import { bit } from "../src/sim/mission/track.ts"; import { BTN } from "../src/core/input.ts"; import * as params from "../src/core/params.ts";
export interface Way { from: number; to: number; turn: number; /** not before that (a fork) */ least?: number }
const base = (() => { const w = worldAt("level", 0); newTraining(w); return JSON.stringify(w); })(), HANDS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
/** at: shares of the free half width to the outside, coming in straight along the road; null: free, from 200 m before (or `back`). line: what it aims at. */
export function run(q: Way, tools: number, at: number | null, line: (t: number) => number, back: number, v0: number): boolean {
  const w = JSON.parse(base) as ReturnType<typeof worldAt>, m = w.m!, s = w.ship, e0 = Math.sign(q.turn), s0 = at === null ? back : Math.max(q.from - 25, q.least ?? 0), b = bit(s0), u0 = (at ?? 0) * (b.w - 4.8) * e0;
  Object.assign(m, { t: 600, auth: 1, pw: [1, 0, 0], gl: 2, hs: s0, way: 1, run: 3, thr: 45, d: TRAIN.d + b.z - b.fx * u0, pd: TRAIN.d + b.z - b.fx * u0, gv: [b.fx * v0, b.fz * v0] }); s.x = s.px = b.x + b.fz * u0; s.y = s.py = b.y + 3.2; m.head = m.look = m.plook = Math.atan2(-b.fx, b.fz); w.speed = v0; const slow = params.get("glide.brake"); let x = 0, lean = 0;
  for (let i = 0; i < 120 * 14; i++) { const v = w.speed; if (i % 5 === 0) { let best = 1e9, to = 0; for (const A of tools & 1 ? [0, 1] : [0]) for (const X of HANDS) { if (A && !X) continue; m.hand = [X, A, 0, 1]; let c = 0, n = 0; const { way, hit } = foresee(m, s.x, 1.3); for (let k = 5; k < way.length; k += 6) { const p = bit(way[k][2]), u = (way[k][0] - p.x) * p.fz - (way[k][1] - p.z) * p.fx; c += (u - line((way[k][2] - q.from) / (q.to - q.from)) * (p.w - 5.4) * e0) ** 2; n++; } c = c / Math.max(1, n) + (hit ? 2.4e5 / way.length : 0) + (X - x) ** 2; if (c < best) { best = c; lean = A; to = X; } } x = to; }
    const k = m.shake; step(w, [Math.round(x * 127), 0, 0, tools & 2 && v > slow + 2 && m.hs > q.from - (v * v - slow * slow) / 185 - 12 && m.hs < q.to - 20 ? 255 : 0, lean && x ? BTN.bank : 0] as never); if (m.shake > k + 0.01 && m.hs > q.from - 60) return false; if (m.hs > q.to + 20) return true; } return false;
}
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v)), race = (wide: number, apex: number, slow = 0.8) => (t: number) => (t < 0 ? wide * clamp1(1 + t * slow) : t < apex ? wide * Math.cos((t / apex) * Math.PI) : t < 1 ? -wide * Math.cos(((t - apex) / (1 - apex)) * Math.PI) : wide);
export const LINES = [race(1, 0.5), race(1, 0.6), race(1, 0.4), race(0.8, 0.5), race(0.95, 0.5, 0.4)];
/** Whether it can be done coming in straight in a third of the road (1 outer, 0 middle, −1 inner). */
export const third = (q: Way, tools: number, at: number, v0: number) => LINES.slice(0, 3).some((l) => run(q, tools, at, l, 0, v0)) || run(q, tools, at, () => 0, 0, v0);
/** How often it can be done on the best line, free from `back` on (out of 15). weak: with that much less in the steering. */
export function perfect(q: Way, tools: number, back: number, weak = 0): number {
  const ids = ["glide.turn", "glide.hold", "glide.edge"], was = ids.map((i) => params.get(i)); if (weak) ids.forEach((i, k) => params.set(i, was[k] * (1 - weak))); let n = 0; for (const b of [0, 14, 30]) for (const l of LINES) n += +run(q, tools, null, l, back + b, 180); if (weak) ids.forEach((i, k) => params.set(i, was[k])); return n;
}
