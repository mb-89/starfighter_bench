// ladder.ts — a hand that drives a bend of the practice roads as well as can be: it looks at the curve drawn ahead of the ship
// (foresee) and takes the stick that keeps it nearest to its line and off the rails. For tools/training.ts.
import { step, worldAt } from "../src/sim/step.ts"; import { newTraining } from "../src/sim/mission/index.ts"; import { TRAIN } from "../src/sim/mission/ground.ts"; import { foresee } from "../src/sim/mission/glide.ts"; import { bit, surface } from "../src/sim/mission/track.ts"; import { BTN } from "../src/core/input.ts"; import * as params from "../src/core/params.ts";
export interface Way { from: number; to: number; turn: number; /** not before that (a fork) */ least?: number }
const base = (() => { const w = worldAt("level", 0); newTraining(w); return JSON.stringify(w); })(), HANDS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
/** at: shares of the free half width to the outside, coming in straight along the road. line: what it aims at. */
export function run(q: Way, tools: number, at: number, line: (t: number) => number, v0: number): boolean {
  const w = JSON.parse(base) as ReturnType<typeof worldAt>, m = w.m!, s = w.ship, e0 = Math.sign(q.turn), s0 = Math.max(q.from - 25, q.least ?? 0), b = bit(s0), u0 = at * (b.w - 4.8) * e0;
  Object.assign(m, { t: 600, auth: 1, pw: [1, 0, 0], gl: 2, hs: s0, way: 1, run: 3, thr: 45, d: TRAIN.d + b.z - b.fx * u0, pd: TRAIN.d + b.z - b.fx * u0, gv: [b.fx * v0, b.fz * v0] }); s.x = s.px = b.x + b.fz * u0; s.y = s.py = surface(b, b.fz * (s.x - b.x) - b.fx * (m.d - TRAIN.d - b.z)) + 3.2; m.head = m.look = m.plook = Math.atan2(-b.fx, b.fz); w.speed = v0; const slow = params.get("glide.brake"); let x = 0, lean = 0;
  for (let i = 0; i < 120 * 14; i++) { const v = w.speed; if (i % 5 === 0) { let best = 1e9, to = 0; for (const A of tools & 1 ? [0, 1] : [0]) for (const X of HANDS) { if (A && !X) continue; m.hand = [X, A, 0, 1]; let c = 0, n = 0; const { way, hit } = foresee(m, s.x, 1.3); for (let k = 5; k < way.length; k += 6) { const p = bit(way[k][2]), u = (way[k][0] - p.x) * p.fz - (way[k][1] - p.z) * p.fx; c += (u - line((way[k][2] - q.from) / (q.to - q.from)) * (p.w - 5.4) * e0) ** 2; n++; } c = c / Math.max(1, n) + (hit ? 2.4e5 / way.length : 0) + (X - x) ** 2; if (c < best) { best = c; lean = A; to = X; } } x = to; }
    const k = m.shake; step(w, [Math.round(x * 127), 0, 0, tools & 2 && v > slow + 2 && m.hs > q.from - (v * v - slow * slow) / 185 - 12 && m.hs < q.to - 20 ? 255 : 0, lean && x ? BTN.bank : 0] as never); if (m.shake > k + 0.01 && m.hs > q.from - 60) return false; if (m.hs > q.to + 20) return true; } return false;
}
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v)), race = (wide: number, apex: number, slow = 0.8) => (t: number) => (t < 0 ? wide * clamp1(1 + t * slow) : t < apex ? wide * Math.cos((t / apex) * Math.PI) : t < 1 ? -wide * Math.cos(((t - apex) / (1 - apex)) * Math.PI) : wide);
export const LINES = [race(1, 0.5), race(1, 0.6), race(1, 0.4)];
/** Whether it can be done coming in straight in a third of the road (1 outer, 0 middle, −1 inner). */
export const third = (q: Way, tools: number, at: number, v0: number) => LINES.some((l) => run(q, tools, at, l, v0)) || run(q, tools, at, () => 0, v0);
/** Whether there is any way at all round it with those tools (stick, air brake), coming in on the outside at full speed: all that the hands can do, step by step, one kept of what comes out nearly alike. */
export function possible(q: Way, tools: number, weak = 0): boolean {
  const ids = ["glide.turn", "glide.hold", "glide.edge"], was = ids.map((i) => params.get(i)); if (weak) ids.forEach((i, k) => params.set(i, was[k] * (1 - weak)));
  const w = JSON.parse(base) as ReturnType<typeof worldAt>, m = w.m!, s0 = q.from - 150, b = bit(s0), u0 = 0.97 * (b.w - 4.2) * Math.sign(q.turn), STEP = 0.12; type P = { x: number; z: number; gv: [number, number]; head: number; om: number; hs: number };
  let all: P[] = [{ x: b.x + b.fz * u0, z: b.z - b.fx * u0, gv: [b.fx * 180, b.fz * 180], head: Math.atan2(-b.fx, b.fz), om: 0, hs: s0 }], ok = false; m.gl = 2; m.way = 1; m.br = 0;
  for (let i = 0; i < 80 && all.length && !ok; i++) { const next = new Map<string, P>(); for (const a of all) for (const A of tools & 1 ? [0, 1] : [0]) for (const X of [-1, -0.6, -0.25, 0, 0.5, 1]) {
    if (A && !X) continue; const o = foresee({ ...m, ...a, hand: [-X * Math.sign(q.turn), A, 0, 1] } as typeof m, a.x, STEP, a.z), e = o.end; if (o.hit || !e) continue; const [x, z] = o.way[o.way.length - 1], p = bit(e.hs), u = (x - p.x) * p.fz - (z - p.z) * p.fx, off = Math.atan2(-Math.sin(e.head) * p.fz - Math.cos(e.head) * p.fx, -Math.sin(e.head) * p.fx + Math.cos(e.head) * p.fz), slip = e.gv[0] * Math.cos(e.head) + e.gv[1] * Math.sin(e.head);
    if (e.hs > q.to + 60 && Math.abs(off) < 0.2) { ok = true; break; } next.set([Math.round(u / 2), Math.round(off / 0.05), Math.round(slip / 6), Math.round(Math.hypot(...e.gv) / 8), Math.round(e.hs / 10)].join(), { ...e, x, z }); } all = [...next.values()]; if (all.length > 900) all = all.filter((_, k) => k % Math.ceil(all.length / 900) === 0); }
  if (weak) ids.forEach((i, k) => params.set(i, was[k])); return ok;
}
/** How much less steering would still do on the best line (0 … 0.5; below 0: so much more is needed). */
export function spare(q: Way, tools: number): number { let lo = -0.5, hi = 0.5; if (!possible(q, tools, lo)) return -1; for (let i = 0; i < 5; i++) { const c = (lo + hi) / 2; if (possible(q, tools, c)) lo = c; else hi = c; } return lo; }
