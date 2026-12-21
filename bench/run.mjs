#!/usr/bin/env node
// Benchmark runner: checks out every entry branch and runs the collectors over it.
//
//   node bench/run.mjs                      all entries, only collectors with no fresh result
//   node bench/run.mjs --entries entry-31usd --only browser --force
//   node bench/run.mjs --skip browser,install --no-fetch
//
// Results: judging/results/<entry>/result.json (one per entry, for its current commit), then
// judging/results/summary.md and judging/results/summary.csv via bench/report.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { sh, readJson, writeJson, tail } from "./lib/util.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = readJson(path.join(ROOT, "bench/config.json"));

// ── arguments ──────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const list = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1].split(",").map((s) => s.trim()).filter(Boolean) : null;
};
if (flag("help")) {
  console.log("node bench/run.mjs [--entries a,b] [--only c1,c2] [--skip c1,c2] [--force] [--no-fetch] [--no-report]");
  process.exit(0);
}
const only = list("only"), skip = list("skip") ?? [], force = flag("force");

// ── collectors (every file in bench/collectors, in name order) ─────────────
const collectorDir = path.join(ROOT, "bench/collectors");
const collectors = [];
for (const f of fs.readdirSync(collectorDir).filter((f) => f.endsWith(".mjs")).sort()) {
  const c = (await import(pathToFileURL(path.join(collectorDir, f)))).default;
  if (!c?.id || typeof c.run !== "function") { console.warn(`[bench] ${f}: no default export with id and run(), ignored`); continue; }
  collectors.push(c);
}

// ── entries ────────────────────────────────────────────────────────────────
const git = (cmd) => sh(`git ${cmd}`, { cwd: ROOT });
if (!flag("no-fetch")) {
  const r = await git("fetch origin --prune --quiet");
  if (r.code !== 0) console.warn(`[bench] git fetch failed, using local refs:\n${tail(r.out, 3)}`);
}
const refs = (await git("for-each-ref --format='%(refname:short) %(objectname)' refs/remotes/origin")).out
  .trim().split("\n").filter(Boolean)
  .map((l) => { const [ref, sha] = l.split(" "); return { branch: ref.replace(/^origin\//, ""), sha }; })
  .filter((r) => r.branch !== "HEAD" && new RegExp(config.entryPattern).test(r.branch));
const wanted = list("entries");
const entries = wanted ? refs.filter((r) => wanted.includes(r.branch)) : refs;
if (!entries.length) { console.error(`[bench] no entry branches match ${config.entryPattern}${wanted ? ` and ${wanted}` : ""}`); process.exit(1); }

// ── run ────────────────────────────────────────────────────────────────────
const workRoot = path.join(ROOT, config.workDir);
fs.mkdirSync(workRoot, { recursive: true });

for (const { branch, sha } of entries) {
  console.log(`\n=== ${branch} @ ${sha.slice(0, 10)}`);
  const dir = path.join(workRoot, branch.replace(/[^\w.-]/g, "_"));
  const outDir = path.join(ROOT, config.resultsDir, branch.replace(/[^\w.-]/g, "_"));
  const resultFile = path.join(outDir, "result.json");

  // worktree at the entry's commit (node_modules kept between runs of the same commit)
  if (fs.existsSync(dir)) {
    const head = (await sh("git rev-parse HEAD", { cwd: dir })).out.trim();
    if (head !== sha) {
      await sh(`git checkout --detach --force ${sha}`, { cwd: dir });
      await sh("git clean -fdxq", { cwd: dir });
    }
  } else {
    const r = await git(`worktree add --force --detach "${dir}" ${sha}`);
    if (r.code !== 0) { console.error(`[bench] worktree failed:\n${tail(r.out)}`); continue; }
  }

  // previous result: kept only if it is for the same commit, else archived
  let result = readJson(resultFile);
  if (result && result.sha !== sha) {
    writeJson(path.join(outDir, "history", `${result.sha.slice(0, 12)}.json`), result);
    result = null;
  }
  result ??= { entry: branch, sha, collectors: {} };

  const meta = readJson(path.join(dir, "bench.json")) ?? config.baselines?.[branch] ?? {}; // baselines keep their record in config.json
  const state = {};
  const cmd = (name) => (meta.commands && name in meta.commands ? meta.commands[name] : config.defaults[name]) ?? null;
  const ctx = {
    entry: branch, sha, dir, outDir, root: ROOT, config, meta, state, cmd, sh,
    log: (...m) => console.log("   ", ...m),
    async ensureInstalled() {
      if (state.install) return state.install;
      if (fs.existsSync(path.join(dir, "node_modules"))) return (state.install = { code: 0, cached: true });
      return (state.install = await sh(cmd("install"), { cwd: dir }));
    },
    async ensureBuilt() {
      if (state.build) return state.build;
      const inst = await ctx.ensureInstalled();
      if (inst.code !== 0) return (state.build = { code: -1, out: "install failed", ms: 0 });
      return (state.build = await sh(cmd("build"), { cwd: dir }));
    },
  };

  for (const c of collectors) {
    if (only && !only.includes(c.id)) continue;
    if (skip.includes(c.id)) continue;
    const prev = result.collectors[c.id];
    if (!force && !c.volatile && prev && prev.version === (c.version ?? 1) && prev.status !== "error") {
      console.log(`  ${c.id.padEnd(10)} cached (${prev.status})`);
      continue;
    }
    const t0 = Date.now();
    let r;
    try { r = (await c.run(ctx)) ?? { status: "ok", data: {} }; }
    catch (e) { r = { status: "error", data: { error: String(e?.stack ?? e).slice(0, 2000) } }; }
    result.collectors[c.id] = { version: c.version ?? 1, status: r.status, ms: Date.now() - t0, at: new Date().toISOString(), data: r.data ?? {} };
    console.log(`  ${c.id.padEnd(10)} ${r.status} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    writeJson(resultFile, result); // after each collector, so a crash keeps what ran
  }
}

if (!flag("no-report")) await import(pathToFileURL(path.join(ROOT, "bench/report.mjs")));
