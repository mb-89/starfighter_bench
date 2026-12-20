// Does it build, and how big is what ships?
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { walk, tail } from "../lib/util.mjs";

export default {
  id: "build",
  version: 1,
  describe: "production build: exit code, time, size of the output folder, gzipped JavaScript",
  async run(ctx) {
    delete ctx.state.build;
    const r = await ctx.ensureBuilt();
    const dist = path.join(ctx.dir, ctx.cmd("dist") ?? "dist");
    let bytes = 0, jsBytes = 0, jsGzip = 0;
    if (r.code === 0 && fs.existsSync(dist)) {
      for (const f of walk(dist, [])) {
        const buf = fs.readFileSync(path.join(dist, f));
        bytes += buf.length;
        if (/\.(m?js)$/.test(f)) { jsBytes += buf.length; jsGzip += zlib.gzipSync(buf).length; }
      }
    }
    return {
      status: r.code === 0 ? "ok" : "fail",
      data: { command: ctx.cmd("build"), code: r.code, seconds: +(r.ms / 1000).toFixed(1), distKB: Math.round(bytes / 1024), jsKB: Math.round(jsBytes / 1024), jsGzipKB: Math.round(jsGzip / 1024), tail: r.code ? tail(r.out) : "" },
    };
  },
  summary: (d) => ({ build: d.code === 0 ? "ok" : "FAIL", "js gz kB": d.jsGzipKB }),
};
