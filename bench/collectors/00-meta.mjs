// Who built the entry, with what, at what cost: read from the entry's bench.json (see ENTRY.md).
import fs from "node:fs";
import path from "node:path";

const REQUIRED = ["schema", "title", "brief", "harness.model", "harness.effort", "cost.usd", "cost.method"];
const get = (o, p) => p.split(".").reduce((v, k) => (v == null ? v : v[k]), o);

export default {
  id: "meta",
  version: 2,
  describe: "bench.json and REPORT.md of the entry: model, effort, setup, cost, time",
  async run({ dir, meta }) {
    const hasBench = fs.existsSync(path.join(dir, "bench.json")) || !!meta.baseline;
    const missing = hasBench ? REQUIRED.filter((p) => get(meta, p) == null) : REQUIRED;
    return {
      status: hasBench && !missing.length ? "ok" : "fail",
      data: { hasBench, hasReport: fs.existsSync(path.join(dir, "REPORT.md")), missing, bench: meta },
    };
  },
  summary(d) {
    const b = d.bench ?? {};
    return {
      model: b.harness?.model ?? "?",
      effort: b.harness?.effort ?? "?",
      agents: b.harness?.multi_agent ? "multi" : "single",
      brief: b.brief ?? "?",
      "cost $": b.cost?.usd ?? null,
      "cost method": b.cost?.method ?? "?",
      "wall min": b.wall_minutes ?? null,
      "bench.json": b.baseline ? "baseline" : d.hasBench ? (d.missing.length ? `missing ${d.missing.join(" ")}` : "ok") : "absent",
    };
  },
};
