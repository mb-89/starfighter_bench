// A clean install from the lockfile, as a new player would do it.
import fs from "node:fs";
import path from "node:path";
import { tail } from "../lib/util.mjs";

export default {
  id: "install",
  version: 1,
  describe: "clean install (node_modules removed first): exit code and time",
  async run(ctx) {
    fs.rmSync(path.join(ctx.dir, "node_modules"), { recursive: true, force: true });
    delete ctx.state.install;
    const r = await ctx.ensureInstalled();
    return { status: r.code === 0 ? "ok" : "fail", data: { command: ctx.cmd("install"), code: r.code, seconds: +(r.ms / 1000).toFixed(1), tail: r.code ? tail(r.out) : "" } };
  },
  summary: (d) => ({ install: d.code === 0 ? "ok" : "FAIL", "install s": d.seconds }),
};
