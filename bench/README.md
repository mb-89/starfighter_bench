# The benchmark runner

```
bench/
  run.mjs          runner: entries x collectors -> judging/results/<entry>/result.json, then the report
  report.mjs       judging/results/*/result.json -> judging/results/index.html, summary.md and summary.csv
  html.mjs         the HTML page (one self-contained file, screenshots inlined, grouped by series)
  count-cost.mjs   tokens and list-price cost of a Claude Code session, from its transcripts
  prices.json      list prices per model, used by count-cost.mjs
  config.json      which branches are entries, default commands, browser timings
  collectors/      one file per measurement, run in file-name order
  lib/util.mjs     shell, JSON, file walk, static server, Playwright loader
```

## How a run works

1. `git fetch`, then every remote branch matching `entryPattern` in `config.json` (`^entry-`) is an entry.
2. Each entry is checked out at its commit under `.bench-work/<entry>/` (git-ignored).
3. Each collector runs unless `judging/results/<entry>/result.json` already holds its result for this
   commit and this collector version. A new commit on the entry archives the old result under
   `judging/results/<entry>/history/` and runs everything again.
4. `report.mjs` turns every result into one table: each collector's `summary()` gives rows.

Options:

| Option | Effect |
|---|---|
| `--entries a,b` | only these branches |
| `--only c1,c2` / `--skip c1,c2` | only / not these collectors (by `id`) |
| `--force` | run the selected collectors again even if a result exists |
| `--no-fetch` | use the local refs |
| `--no-report` | do not rebuild the summary |

`node bench/report.mjs` rebuilds the summary alone. `judging/results/index.html` is the page to look at;
`judging/results/findings.json` holds the headline and points shown at the top of each series, written
by whoever reads the results (the `bench-run` skill updates it).

## The collectors and their rows

| Collector | Rows | Meaning |
|---|---|---|
| `meta` | model, effort, agents, brief, cost $, cost method, wall min, bench.json | from the entry's `bench.json` (see `ENTRY.md`); `fail` if it is missing or incomplete |
| `git` | commits, commit span h | build commits only; commits touching just `bench.json`/`REPORT.md` are left out. A squashed entry shows one commit and no span: use wall min |
| `size` | src / test / tool kLOC, runtime deps, one-click launch | lines in code files under `src/`, test folders, `tools/` or `scripts/` |
| `install` | install, install s | clean `npm ci` after deleting `node_modules` |
| `typecheck` | typecheck | `npx tsc --noEmit` or the entry's own command; error count on failure |
| `build` | build, js gz kB | production build; gzipped size of the shipped JavaScript |
| `selfcheck` | own checks | each command under `checks` in `bench.json` (tests, headless bot runs); lines `BENCH_RESULT {json}` in their output are kept as structured results |
| `browser` | page errors, starts (Δ%), steer (Δ%) | headless Chromium loads the build, presses the start keys, then holds steer and fire. Δ% is how much the picture changed (0 = frozen). Screenshots in `judging/results/<entry>/shots/` |
| `ratings` | ratings, rating (1-7) | human play tests from `judging/ratings/<entry>/`; re-read on every run |

Rows computed across collectors (`$ per src kLOC`, `rating per $10`) are in `DERIVED` in `report.mjs`.

What the automatic rows cannot tell: whether the game is fun, how it feels in the hand, frame
rate on a real GPU (headless Chromium renders in software at a few frames per second, so game
time in the screenshots runs slow), sound. Those come from play tests (`judging/ratings/`).

## Adding a measurement

Add a file `bench/collectors/<NN>-<id>.mjs`; the number sets the order. Nothing else to register.

```js
export default {
  id: "lint",              // unique; used by --only/--skip and as the key in result.json
  version: 1,              // raise it when the measurement changes: old results are re-run
  volatile: false,         // true: never cached (for data that lives outside the entry, like ratings)
  describe: "one line for humans",
  async run(ctx) {
    // ctx.dir       the entry checked out at its commit
    // ctx.meta      its bench.json ({} if none)
    // ctx.cmd(name) a command from bench.json "commands", else config.json "defaults"
    // ctx.sh(cmd, { cwd, timeoutMs })  -> { code, ms, out }, never throws
    // await ctx.ensureInstalled(), await ctx.ensureBuilt()  (shared, run at most once)
    // ctx.outDir    judging/results/<entry>/, for files such as screenshots
    return { status: "ok" | "fail" | "skip", data: { /* anything JSON */ } };
  },
  summary: (data) => ({ "lint errors": data.errors }), // rows for the summary table
};
```

Run it on its own: `node bench/run.mjs --only lint`. Results of the other collectors stay cached.
A thrown error is recorded as `status: "error"` and retried on the next run.

## Counting the cost of a session

```bash
node bench/count-cost.mjs              # newest transcript of the current folder
node bench/count-cost.mjs path/to/<session>.jsonl
```

It sums the usage of every API message once (main transcript and every sub-agent transcript) at
the prices in `prices.json`, and splits it by main thread, sub-agents, model and kind (output,
cache write, cache read). Requests that left no transcript line are not counted (some context
compactions, a container that died mid-request), so a count is a lower bound. Check
`prices.json` against the published price list when a new model appears.
