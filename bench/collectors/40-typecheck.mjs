// Does the code type-check as committed?
import { tail } from "../lib/util.mjs";

export default {
  id: "typecheck",
  version: 1,
  describe: "type check (tsc --noEmit unless bench.json says otherwise): exit code and error count",
  async run(ctx) {
    const command = ctx.cmd("typecheck");
    if (!command) return { status: "skip", data: { reason: "no typecheck command" } };
    if ((await ctx.ensureInstalled()).code !== 0) return { status: "skip", data: { reason: "install failed" } };
    const r = await ctx.sh(command, { cwd: ctx.dir });
    const errors = (r.out.match(/error TS\d+/g) ?? []).length;
    return { status: r.code === 0 ? "ok" : "fail", data: { command, code: r.code, errors, seconds: +(r.ms / 1000).toFixed(1), tail: r.code ? tail(r.out) : "" } };
  },
  summary: (d) => ({ typecheck: d.reason ? "skip" : d.code === 0 ? "ok" : `FAIL (${d.errors})` }),
};
