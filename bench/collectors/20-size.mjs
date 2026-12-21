// How much was built: lines of code by area, files, dependencies, deliverables present.
import fs from "node:fs";
import path from "node:path";
import { walk, readJson } from "../lib/util.mjs";

const CODE = /\.(ts|tsx|js|mjs|cjs|jsx|glsl|wgsl|vert|frag)$/;
const area = (f) =>
  /(^|\/)(tests?|__tests__|spec)\//.test(f) || /\.(test|spec)\.[a-z]+$/.test(f) ? "tests"
  : /^(tools|scripts)\//.test(f) ? "tools"
  : /^src\//.test(f) ? "src" : "other";

export default {
  id: "size",
  version: 2,
  describe: "lines of code in src, tests, tools; files; dependencies; launchers and docs present",
  async run({ dir, meta }) {
    // the game's folder: where the build lands ("engine/dist" → engine), so an entry built inside a larger repository is counted right
    const root = path.dirname(meta?.commands?.dist ?? "dist"), game = root === "." ? dir : path.join(dir, root);
    const loc = { src: 0, tests: 0, tools: 0, other: 0 };
    const files = { src: 0, tests: 0, tools: 0, other: 0 };
    for (const f of walk(game)) {
      if (!CODE.test(f) || f === "package-lock.json") continue;
      const n = fs.readFileSync(path.join(game, f), "utf8").split("\n").length;
      loc[area(f)] += n; files[area(f)] += 1;
    }
    const pkg = readJson(path.join(game, "package.json"), {});
    const exists = (f) => fs.existsSync(path.join(dir, f));
    return {
      status: "ok",
      data: {
        loc, files,
        deps: Object.keys(pkg.dependencies ?? {}),
        devDeps: Object.keys(pkg.devDependencies ?? {}),
        scripts: Object.keys(pkg.scripts ?? {}),
        launchers: ["Play (Windows).bat", "Play (Mac).command", "play-linux.sh", "install.sh", "install.bat"].filter(exists),
        docs: ["README.md", "REPORT.md", "bench.json"].filter(exists),
      },
    };
  },
  summary: (d) => ({
    "src kLOC": +(d.loc.src / 1000).toFixed(1),
    "test kLOC": +(d.loc.tests / 1000).toFixed(1),
    "tool kLOC": +(d.loc.tools / 1000).toFixed(1),
    "runtime deps": d.deps.length,
    "one-click launch": d.launchers.some((l) => l.startsWith("Play") || l.startsWith("play")) ? "yes" : "no",
  }),
};
