// tune.ts — npm run handling:tune: looks for the numbers with which the ship handles best, by the marks of marks.ts (docs/HANDLING.md).
//   PART=ground|air   what to tune          FROM="glide.out=0.1,…"   where to begin (else: as it is)
//   (what must stay in the canyon, whatever the marks say: guard.ts)
//   ROUNDS=20 POP=12 CPUS=4 SEED=1          HOLD="fly.lean,…"        leave these as they are
// The search is an evolution strategy (CMA-ES with a diagonal matrix): a dozen tries round the best guess, the better half of them says where to go on and how
// widely to look. Straying from the present numbers costs a little, so that what does not matter stays as it is. Every round is written to .cache/handling-<part>.log.
import { fork } from "node:child_process"; import { appendFileSync, writeFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import * as P from "../../src/core/params.ts"; import { judge, mark, type Mode } from "./marks.ts"; import { guard } from "./guard.ts";

const PARTS: Record<string, { modes: Mode[]; knobs: Record<string, [number, number]> }> = {
  // (fly.jets begins at 68: left to itself the search makes the ship turn slower and slower, because whatever turns slowly is easy to fly; but it is a fighter)
  // (what says how tight a bend can be, glide.turn, fast and lean, is not among them: the roads are built for it)
  ground: { modes: ["track", "open 2D"], knobs: { "glide.in": [0.02, 0.16], "glide.out": [0.02, 0.26], "glide.quick": [8, 30], "glide.still": [8, 30], "glide.view": [4, 16], "glide.nose": [0, 0.8] } },
  air: { modes: ["corridor", "open 3D"], knobs: { "fly.in": [0.02, 0.16], "fly.out": [0.02, 0.26], "fly.fine": [1, 5], "fly.follow": [2, 12], "fly.own": [0, 1], "fly.let": [0, 1], "fly.off": [24, 60], "fly.cost": [0.02, 0.2], "fly.hard": [0, 1], "fly.steep": [45, 77], "fly.tilt": [28, 60], "fly.level": [0.1, 1.6], "fly.wait": [0, 1.6], "fly.view": [2.5, 9], "fly.torque": [10, 60], "fly.spin": [2, 7], "fly.jets": [68, 110], "fly.wing": [40, 160], "fly.most": [90, 260], "fly.lean": [35, 72], "fly.rolls": [5, 18], "way.follow": [2, 12], "way.pull": [0.6, 3], "way.hold": [8, 40], "way.carry": [0, 0.35], "way.rub": [0.4, 1], "way.view": [3, 10], "way.free": [0.1, 0.7] } },
};
const part = PARTS[process.env.PART ?? "ground"], hold = (process.env.HOLD ?? "").split(","), K = Object.keys(part.knobs).filter((k) => !hold.includes(k)), lo = K.map((k) => part.knobs[k][0]), hi = K.map((k) => part.knobs[k][1]);
for (const q of (process.env.FROM ?? "").split(",").filter(Boolean)) { const [k, v] = q.split("="); if (!K.includes(k)) P.set(k, +v, true); } // (what is held, or no knob here, is simply so all the time)
const now = K.map((k) => P.get(k)), wide = (i: number, t: number) => { const s = P.def(K[i])!.step; return Math.round((lo[i] + Math.max(0, Math.min(1, t)) * (hi[i] - lo[i])) / s) * s; }, back = (i: number, v: number) => (v - lo[i]) / (hi[i] - lo[i]);
function cost(x: number[]): { c: number; by: number[] } { x.forEach((t, i) => P.set(K[i], wide(i, t), true)); const all = judge(part.modes), by = part.modes.map((m) => mark(all.filter((q) => q.mode === m))); const c = Math.max(...by) * 0.4 + (by.reduce((a, b) => a + b) / by.length) * 0.6; if (part !== PARTS.air) return { c, by }; const g = guard(); return { c: c + g, by: [...by, g] }; }

if (process.env.WORKER) process.on("message", (q: { n: number; x: number[] }) => { let r = { c: 99, by: [99] }; try { r = cost(q.x); } catch { /* it flew off the edge of the world: as bad as can be */ } process.send!({ n: q.n, ...r }); });
else {
  const kids = Array.from({ length: +(process.env.CPUS ?? 4) }, () => fork(fileURLToPath(import.meta.url), { env: { ...process.env, WORKER: "1" } })), log = `.cache/handling-${process.env.PART ?? "ground"}.log`, say = (s: string) => { console.log(s); appendFileSync(log, s + "\n"); }; writeFileSync(log, "");
  type R = { c: number; by: number[] }; const all = (X: number[][]) => new Promise<R[]>((done) => { const out: R[] = []; let next = 0, n = 0; for (const k of kids) { k.removeAllListeners("message"); const give = () => { if (next < X.length) { k.send({ n: next, x: X[next] }); next++; } }; k.on("message", (r: R & { n: number }) => { out[r.n] = r; if (++n === X.length) done(out); else give(); }); give(); } });
  let r = +(process.env.SEED ?? 1) * 7919 + 1; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const from: Record<string, number> = Object.fromEntries((process.env.FROM ?? "").split(",").filter(Boolean).map((q) => { const [k, v] = q.split("="); return [k, +v]; })), n = K.length, was = now.map((v, i) => back(i, v)), stray = (x: number[]) => 0.25 * Math.sqrt(x.reduce((a, t, i) => a + (Math.max(0, Math.min(1, t)) - Math.max(0, Math.min(1, was[i]))) ** 2, 0) / n);
  let m = K.map((k, i) => Math.max(0, Math.min(1, back(i, from[k] ?? now[i])))), C = K.map(() => 1), pc = K.map(() => 0), ps = K.map(() => 0), sg = 0.18; const L = +(process.env.POP ?? 12), mu = L >> 1, W = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1)), sw = W.reduce((a, b) => a + b), wt = W.map((q) => q / sw), me = 1 / wt.reduce((a, q) => a + q * q, 0);
  const cs = (me + 2) / (n + me + 5), ds = 1 + cs, cc = 4 / (n + 4), c1 = (2 / ((n + 1.3) ** 2 + me)) * ((n + 2) / 3), cm = Math.min(1 - c1, ((2 * (me - 2 + 1 / me)) / ((n + 2) ** 2 + me)) * ((n + 2) / 3)), chi = Math.sqrt(n) * (1 - 1 / (4 * n));
  const text = (x: number[]) => K.map((k, i) => `${k}=${+wide(i, x[i]).toFixed(3)}`).join(","), show = (q: R) => q.by.map((b, i) => `${part.modes[i] ?? "missing in the canyon"} ${b.toFixed(2)}`).join(", ");
  let best = { x: was, c: Infinity, r: null as unknown as R }; { const X = [was, m], R = await all(X); R.forEach((q, i) => { say(`${i ? "begins with" : "as it is"}: ${show(q)}`); const c = q.c + stray(X[i]); if (c < best.c) best = { x: X[i], c, r: q }; }); }
  for (let g = 1; g <= +(process.env.ROUNDS ?? 20); g++) {
    const Z = Array.from({ length: L }, () => K.map(() => gauss())), X = Z.map((z) => z.map((v, i) => Math.max(0, Math.min(1, m[i] + sg * Math.sqrt(C[i]) * v)))), R = await all(X), c = R.map((q, i) => q.c + stray(X[i])), o = c.map((_, i) => i).sort((a, b) => c[a] - c[b]); if (c[o[0]] < best.c) best = { x: X[o[0]], c: c[o[0]], r: R[o[0]] };
    const old = m; m = m.map((_, i) => wt.reduce((a, w, j) => a + w * X[o[j]][i], 0)); const y = m.map((v, i) => (v - old[i]) / sg); ps = ps.map((v, i) => (1 - cs) * v + (Math.sqrt(cs * (2 - cs) * me) * y[i]) / Math.sqrt(C[i])); const len = Math.hypot(...ps); pc = pc.map((v, i) => (1 - cc) * v + Math.sqrt(cc * (2 - cc) * me) * y[i]);
    C = C.map((v, i) => Math.max(1e-3, (1 - c1 - cm) * v + c1 * pc[i] ** 2 + cm * wt.reduce((a, w, j) => a + w * ((X[o[j]][i] - old[i]) / sg) ** 2, 0))); sg = Math.min(0.4, sg * Math.exp((cs / ds) * (len / chi - 1))); say(`round ${g}: best ${show(best.r)}; this round ${R[o[0]].c.toFixed(2)}, looks ${sg.toFixed(3)} wide\n  ${text(best.x)}`); if (sg < 0.012) break;
  }
  for (const k of kids) k.kill(); say(`\nSET="${text(best.x)}"`);
}
