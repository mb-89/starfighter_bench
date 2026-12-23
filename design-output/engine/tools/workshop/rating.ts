// rating.ts — asks the background threads how hard a track is, the quick answers first: colours, then whether it can be driven at all,
// then how people get on with it. What was asked of a track that has changed since is dropped.
import { type Draft, isBend, lay, type Stretch } from "../../src/sim/mission/draft.ts";
import { forRating, type Grade, inputs, lies } from "../../src/sim/mission/driver.ts";
import { strain } from "../../src/sim/mission/metric.ts";
import type { Done, Job, Who } from "./worker.ts";

/** Laps of the good and the ordinary driver, and tries at a bend by itself; on a long track fewer, for it has more bends to tell by. */
const laps = (bends: number) => (bends > 8 ? 6 : 12), ALONE = 12, BOOST = 4;
/** by bend, in the order of the track; NaN: not known yet. */
export interface Rating { grades: Grade[]; done: number; all: number }
interface Task { id: number; job: Job; model: string; then(o: Done): void }

export function createRating(say: (r: Rating) => void) {
  const n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1)), idle: Worker[] = [], busy = new Map<Worker, Task>(), keep = new Map<string, Done>(); let todo: Task[] = [], count = 0, run = 0, model = "";
  for (let i = 0; i < n; i++) { const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }); w.onmessage = (e: MessageEvent<{ id: number; out: Done }>) => { const t = busy.get(w); busy.delete(w); idle.push(w); if (t) t.then(e.data.out); next(); }; w.onerror = () => { busy.delete(w); }; idle.push(w); }
  const next = () => { while (idle.length && todo.length) { const w = idle.pop()!, t = todo.shift()!; busy.set(w, t); w.postMessage({ id: t.id, job: t.job, model: t.model }); } };
  /** What is asked often (the same bend) is kept. */
  const ask = (job: Job, mine: number) => new Promise<Done>((ok) => { const k = job.kind === "lap" ? "" : model + JSON.stringify(job), have = k && keep.get(k); if (have) return ok(have); todo.push({ id: ++count, job, model, then: (o) => { if (k) keep.set(k, o); if (mine === run) ok(o); } }); next(); });
  const norm = (q: Stretch): Stretch => ({ R: q.R, deg: Math.abs(q.deg!), w: q.w ?? 16, ...(q.soil ? { soil: q.soil } : {}) });

  let maker: Worker | null = null;
  return {
    /** What is still on its way belongs to a track that is no more. */
    stop() { run++; todo = []; },
    /** Something made to order, beside the rating. */
    make: (job: Job, model: string) => new Promise<Done | null>((ok) => { maker?.terminate(); const w = (maker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })); w.onmessage = (e: MessageEvent<{ out: Done }>) => { ok(e.data.out); w.terminate(); }; w.onerror = () => { ok(null); w.terminate(); }; w.postMessage({ id: 0, job, model }); }),
    async rate(d: Draft, controls: string) {
      model = controls;
      const mine = ++run; todo = []; const B = d.way.filter(isBend), GOOD = laps(B.length), ORDINARY = GOOD; const g: Grade[] = B.map(() => ({ tier: NaN, own: NaN, late: NaN, ms: NaN, machine: NaN, good: NaN, alone: NaN, ordinary: NaN, window: NaN, hard: NaN, load: NaN, tool: NaN, stick: NaN, fast: NaN })), r: Rating = { grades: g, done: 0, all: B.length * 2 + 4 + BOOST + GOOD + ORDINARY }, tell = () => { if (mine === run) { r.done++; say(r); } }; say(r); if (!B.length) { r.done = r.all; say(r); return; }
      const f = forRating(d), l = lay(f.d, 3);
      await Promise.all(B.map(async (q, i) => { const o = (await ask({ kind: "colour", q: norm(q) }, mine)) as { tier: number; late: number; window: number }, b = l.bends[i], a = l.bends[i - 1]; Object.assign(g[i], { tier: o.tier, own: o.tier, late: o.late, window: o.window }); if (f.ring && i === 0) { const z = l.bends[l.bends.length - 1], y = l.bends[l.bends.length - 2]; g[i].ms = ((z.from - (y ? y.tail : l.ribbon.id * 10000)) / 165 + o.late) * 1000; } else g[i].ms = ((b.from - (a ? a.tail : l.ribbon.id * 10000)) / 165 + o.late) * 1000; tell(); }));
      // without human limits, on four lines; what does not work gets one more tool, as somebody who drives would do
      const T = g.map((q) => Math.min(3, q.tier)); const loads = () => g.forEach((q, i) => { const p = i ? i - 1 : f.ring && g.length > 1 ? g.length - 1 : -1; q.load = p < 0 || q.tier > 3 ? 0 : inputs(B[i].deg!, q.tier, B[p].deg!, Math.min(3, g[p].tier)) / Math.max(0.05, q.ms / 1000); q.hard = strain(q.window, q.load); }); loads(); say(r);
      B.forEach(async (q, i) => { const b = l.bends[i], o = (await ask({ kind: "known", q: norm(q), tier: Math.min(3, g[i].own), before: Math.round(b.from - (i ? l.bends[i - 1].to : l.ribbon.id * 10000)), after: Math.round((l.bends[i + 1]?.from ?? l.ribbon.id * 10000 + l.ribbon.length) - b.to) }, mine)) as { tool: number; stick: number }; g[i].tool = o.tool; g[i].stick = o.stick; say(r); });
      for (let turn = 0; turn < 3; turn++) { const h = await Promise.all([1, 2, 3, 4].map((seed) => ask({ kind: "lap", d, tier: [...T], who: "machine", seed }, mine))) as { hit: boolean[] }[]; if (!turn) r.done += 4; let more = false; g.forEach((q, i) => { q.machine = h.reduce((v, o) => v + +o.hit[i], 0) / 4; if (q.machine >= 0.5 && T[i] < 3 && q.own < 4) { T[i]++; more = true; } }); if (!more || turn === 2) break; }
      g.forEach((q, i) => { if (q.own < 4) q.tier = q.machine >= 0.75 ? q.own : Math.max(q.own, T[i]); });
      loads(); say(r);
      const by = async (who: Who, N: number, f: "good" | "ordinary") => { const c = g.map(() => 0); let k = 0; await Promise.all(Array.from({ length: N }, async (_, i) => { const o = (await ask({ kind: "lap", d, tier: T, who, seed: i + 1 }, mine)) as { hit: boolean[] }; k++; o.hit.forEach((x, j) => (c[j] += +x)); if (k >= 6 || k === N) g.forEach((q, j) => (q[f] = c[j] / k)); tell(); })); };
      const boosting = (async () => { const h = (await Promise.all(Array.from({ length: BOOST }, (_, i) => ask({ kind: "lap", d, tier: T, who: "expert", seed: i + 1 }, mine).then((o) => (tell(), o))))) as { hit: boolean[] }[]; g.forEach((q, i) => (q.fast = 1 - h.reduce((v, o) => v + +o.hit[i], 0) / BOOST)); })();
      await Promise.all([boosting, by("good", GOOD, "good"), ...B.map(async (q, i) => { g[i].alone = ((await ask({ kind: "solo", q: norm(q), tier: T[i], who: "good", n: ALONE }, mine)) as { miss: number }).miss; tell(); }), by("ordinary", ORDINARY, "ordinary")]); 
      // where it is close, more of both, so that chance does not decide
      const close = g.some((q) => { const d = q.good - q.alone; return !lies(q) && d >= 0.2 && d < 0.65; }); if (close) { const N = 2 * GOOD, c = g.map((q) => Math.round(q.good * GOOD)); r.all += N; await Promise.all([...Array.from({ length: N }, async (_, i) => { const o = (await ask({ kind: "lap", d, tier: T, who: "good", seed: 100 + i }, mine)) as { hit: boolean[] }; o.hit.forEach((x, j) => (c[j] += +x)); tell(); }), ...B.map(async (q, i) => { const o = (await ask({ kind: "solo", q: norm(q), tier: T[i], who: "good", n: 2 * ALONE }, mine)) as { miss: number }; g[i].alone = o.miss; })]); g.forEach((q, j) => (q.good = c[j] / (GOOD + N))); }
      r.done = r.all; if (mine === run) say(r);
    },
  };
}
