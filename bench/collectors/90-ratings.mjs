// Human play-test ratings, kept on the bench branch under judging/ratings/<entry>/*.json (see judging/ratings/README.md).
import fs from "node:fs";
import path from "node:path";
import { readJson } from "../lib/util.mjs";

const AXES = ["fun", "feel", "clarity", "visuals", "audio", "difficulty_fit"];

export default {
  id: "ratings",
  version: 1,
  volatile: true, // always re-read: ratings change without the entry changing
  describe: "human play-test ratings (1-7 per axis), averaged",
  async run({ root, config, entry }) {
    const dir = path.join(root, config.ratingsDir, entry);
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
    const ratings = files.map((f) => ({ file: f, ...readJson(path.join(dir, f), {}) }));
    const mean = {};
    for (const a of AXES) {
      const v = ratings.map((r) => r.scores?.[a]).filter((x) => typeof x === "number");
      mean[a] = v.length ? +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(2) : null;
    }
    const scored = Object.values(mean).filter((x) => x != null);
    return {
      status: ratings.length ? "ok" : "skip",
      data: { count: ratings.length, mean, overall: scored.length ? +(scored.reduce((s, x) => s + x, 0) / scored.length).toFixed(2) : null, notes: ratings.map((r) => ({ rater: r.rater, date: r.date, notes: r.notes })) },
    };
  },
  summary: (d) => ({ ratings: d.count ?? 0, "rating (1-7)": d.overall ?? null }),
};
