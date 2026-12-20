// The entry's own checks (tests, headless bot runs), as declared under "checks" in bench.json.
// A check may print lines `BENCH_RESULT {json}`; they are kept as structured results.
import { tail } from "../lib/util.mjs";

export default {
  id: "selfcheck",
  version: 1,
  describe: "runs each command in bench.json checks{}: exit code, time, output tail, BENCH_RESULT lines",
  async run(ctx) {
    const checks = ctx.meta.checks ?? {};
    if (!Object.keys(checks).length) return { status: "skip", data: { reason: "bench.json declares no checks" } };
    if ((await ctx.ensureInstalled()).code !== 0) return { status: "skip", data: { reason: "install failed" } };
    const results = {};
    for (const [name, command] of Object.entries(checks)) {
      const r = await ctx.sh(command, { cwd: ctx.dir, timeoutMs: 15 * 60_000 });
      const structured = [...r.out.matchAll(/^BENCH_RESULT (\{.*\})$/gm)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } }).filter(Boolean);
      results[name] = { command, code: r.code, seconds: +(r.ms / 1000).toFixed(1), tail: tail(r.out, 12), structured };
      ctx.log(`${name}: exit ${r.code}`);
    }
    const allOk = Object.values(results).every((r) => r.code === 0);
    return { status: allOk ? "ok" : "fail", data: { results } };
  },
  summary(d) {
    if (d.reason) return { "own checks": "none" };
    const r = Object.entries(d.results);
    return { "own checks": `${r.filter(([, v]) => v.code === 0).length}/${r.length} pass` };
  },
};
