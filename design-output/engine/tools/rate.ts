// rate.ts — how hard a bend is, measured by driving it with the game's own physics. Three numbers for each:
//   late   how long after the bend begins the hands may stay still and it still works (ms; below 0: it takes action before it)
//   rough  how far off the stick may be, at random, five times a second, and it still works four times out of five (% of full stick)
//   spare  how much weaker the ship could turn and it would still get round (%)
// Coming in straight in the middle at full power, with what the colour allows. ROAD=1|2|3 for one road.
import { step, worldAt } from "../src/sim/step.ts"; import { newTraining } from "../src/sim/mission/index.ts"; import { TRAIN } from "../src/sim/mission/ground.ts"; import { foresee } from "../src/sim/mission/glide.ts"; import { bit, EASE, RIBBON, SPLITS } from "../src/sim/mission/track.ts"; import { BTN } from "../src/core/input.ts"; import * as params from "../src/core/params.ts"; import { LINES } from "./ladder.ts";
const base = (() => { const w = worldAt("level", 0); newTraining(w); return JSON.stringify(w); })(), HANDS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1], TOOL = { steer: 0, bank: 1, brake: 2, both: 3 };
export interface Bend { from: number; to: number; turn: number; R: number; ask: keyof typeof TOOL }
/** late: seconds after the bend begins until the hands do anything (−9: as soon as wanted). rough: error of the stick. seed: which errors. */
export function drive(q: Bend, tools: number, line: (t: number) => number, s0: number, late = -9, rough = 0, seed = 1): boolean {
  const w = JSON.parse(base) as ReturnType<typeof worldAt>, m = w.m!, s = w.ship, e0 = Math.sign(q.turn), b = bit(s0), v0 = 180, slow = params.get("glide.brake"); let r = seed * 7919 + 13; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
  Object.assign(m, { t: 600, auth: 1, pw: [1, 0, 0], gl: 2, hs: s0, way: 1, run: 3, thr: 45, d: TRAIN.d + b.z, pd: TRAIN.d + b.z, gv: [b.fx * v0, b.fz * v0] }); s.x = s.px = b.x; s.y = s.py = b.y + 3.2; m.head = m.look = m.plook = Math.atan2(-b.fx, b.fz); w.speed = v0; let x = 0, lean = 0, off = 0;
  for (let i = 0; i < 120 * 10; i++) { const v = w.speed, awake = late < -8 || m.hs - q.from > late * v;
    if (i % 24 === 0) off = rough ? gauss() * rough : 0;
    if (i % 6 === 0) { x = 0; lean = 0; if (awake) { let best = 1e9; for (const A of tools & 1 ? [0, 1] : [0]) for (const X of HANDS) { if (A && !X) continue; m.hand = [X, A, 0, 1]; let c = 0, n = 0; const { way, hit } = foresee(m, s.x, 1.3); for (let k = 5; k < way.length; k += 6) { const p = bit(way[k][2]), u = (way[k][0] - p.x) * p.fz - (way[k][1] - p.z) * p.fx; c += (u - line((way[k][2] - q.from) / (q.to - q.from)) * (p.w - 5.4) * e0) ** 2; n++; } c = c / Math.max(1, n) + (hit ? 2.4e5 / way.length : 0) + (X - x) ** 2; if (c < best) { best = c; lean = A; x = X; } } } }
    const X = Math.max(-1, Math.min(1, x + (awake ? off : 0))), k = m.shake, br = awake && tools & 2 && v > slow + 2 && m.hs > q.from - (v * v - slow * slow) / 185 - 12 && m.hs < q.to - 20; step(w, [Math.round(X * 127), 0, 0, br ? 255 : 0, lean && X ? BTN.bank : 0] as never); if (m.shake > k + 0.01 && m.hs > q.from - 60) return false; if (m.hs > q.to + 20) return true; }
  return false;
}
export const ids = ["glide.turn", "glide.hold", "glide.edge"], weaker = <T,>(by: number, f: () => T): T => { const was = ids.map((i) => params.get(i)); ids.forEach((i, k) => params.set(i, was[k] * (1 - by))); const o = f(); ids.forEach((i, k) => params.set(i, was[k])); return o; };
/** The three numbers, and how long there was nothing to do before it (ms). */
export function rate(q: Bend, s0: number, free: number) {
  const T = TOOL[q.ask], ways = [() => 0, ...LINES.slice(0, 3)], can = (late: number) => ways.some((l) => drive(q, T, l, s0, late));
  let late = NaN; for (let t = 1; t > -2; t -= 0.05) if (can(t)) { late = t; break; }
  let spare = 0; for (let b = 0.05; b <= 0.7; b += 0.05) if (weaker(b, () => can(-9))) spare = b; else break;
  let rough = 0; const line = ways.find((l) => drive(q, T, l, s0)) ?? ways[0]; for (let e = 0.05; e <= 0.81; e += 0.05) { let n = 0; for (let k = 1; k <= 20; k++) n += +drive(q, T, line, s0, -9, e, k); if (n >= 16) rough = e; else break; }
  return { late: Math.round(late * 1000), rough: Math.round(rough * 100), spare: Math.round(spare * 100), free: Math.round(free + late * 1000) };
}
if (process.env.MAP) await import("./ratemap.ts"); else {
const only = +(process.env.ROAD ?? 0); console.log("bend                    late ms   rough %   spare %   from the last bend to the last moment ms");
for (const sp of SPLITS) { if (only && sp.ribbon.id !== only) continue; const o = sp.ribbon.id * RIBBON; let last = o + sp.nose - sp.at + 14; for (const q of sp.bends) { const s0 = Math.max(o + 212, q.from - 330, last), r = rate(q as Bend, s0, ((q.from - last) / 180) * 1000); last = q.to + (q.R < 150 ? EASE : 0) + 12; console.log(`${sp.ribbon.id} ${q.ask.padEnd(6)}${String(q.R).padStart(4)} m ${String(q.turn).padStart(5)}°   ${String(r.late).padStart(6)}   ${String(r.rough).padStart(6)}   ${String(r.spare).padStart(6)}   ${String(r.free).padStart(6)}`); } } }
