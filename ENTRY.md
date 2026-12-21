# What an entry branch must contain

An entry is one agent run's result: a branch `entry-<cost>usd` (the measured cost, rounded to
whole dollars; add a suffix such as `entry-18usd-b` if the name is taken). The agent that builds
it delivers everything below itself, before it reports done. The skill `bench-entry` walks
through it.

## 1. The game

- Source, lockfile and configs to rebuild it. No `node_modules`, no build output, no captures.
- `npm ci`, then the build command, gives a static site in `dist/` (or the folder named in
  `bench.json`) that runs from any static web server, with no network access.
- **Playable by the owner without setup, two ways (required):**
  - one-click launchers at the root: `Play (Windows).bat`, `Play (Mac).command`, `play-linux.sh`
    (build if needed, serve, open the browser);
  - a **Claude artifact** of the build, private to the owner, made from the built files
    (`publish_files`, every file of `dist/`). Its link goes into `bench.json` as `"artifact"`.

## 2. `bench.json` at the root

```jsonc
{
  "schema": 1,
  "series": 2,                       // which run series (briefs/README.md)
  "title": "Name of the game",
  "summary": "One sentence: what a player gets.",
  "brief": "v2-design",              // folder or file name under briefs/
  "started_from": "seed @ <sha>",       // the sha is needed: commits up to it are not counted as yours
  "human_input": "none during the build",   // or what the person said, briefly
  "harness": {
    "tool": "claude-code",
    "surface": "cloud session",
    "model": "claude-opus-5-6",       // exact model id, as the session reports it
    "effort": "high",
    "multi_agent": false,             // true if sub-agents or workflows did part of the work
    "plugins": []
  },
  "sessions": ["https://claude.ai/code/session_..."],
  "artifact": "https://claude.ai/artifact/...",   // the playable build (section 1)
  "cost": {
    "usd": 18.40,                     // from bench/count-cost.mjs
    "method": "transcript-count",     // transcript-count | platform | self-estimate
    "source": "node bench/count-cost.mjs at <time>",
    "count": { }                      // paste the tool's JSON output here
  },
  "wall_minutes": 64,
  "commands": { "build": "npm run build", "dist": "dist" },   // only where they differ from the defaults
  "checks": {                         // the entry's own checks, run by the benchmark
    "tests": "npm test",
    "sim": "npm run sim"
  },
  "probe": {                          // how the headless browser check drives the game
    "path": "",                       // URL suffix for the normal start, e.g. "?mute"
    "startKeys": ["Enter"],           // keys that get from the title into play
    "holdKeys": ["KeyA", "Space"],    // keys held for the steer-and-fire check
    "demoPath": "?bot"                // optional: a self-playing mode, for a mid-game screenshot
  }
}
```

Defaults for `commands`: `install` = `npm ci --no-audit --no-fund`, `typecheck` = `npx tsc --noEmit`,
`build` = `npm run build`, `dist` = `dist`. A command set to `null` is skipped.

A check may print lines `BENCH_RESULT {"...": ...}` (one JSON object per line); the benchmark keeps
them. From series 2 on, a headless run of the whole mission should print one per run, at least:

```
BENCH_RESULT {"kind":"run","pilot":"human-limited","seed":1,"won":true,"seconds":212,"deaths":1,"score":48000}
```

The pilot for that run is the human-limited one of `briefs/RULES.md`. A bot with perfect aim says nothing about whether a person can win.

## 3. `REPORT.md` at the root

Headings, in this order:

1. **What this is**: one paragraph.
2. **What was built**: the features a player meets, as a list.
3. **How it was checked**: each command and its result; what was looked at and how.
4. **Cost and time**: the `count-cost.mjs` totals (main thread, sub-agents, output, cache write,
   cache read) and the wall time. Say what the count leaves out.
5. **Known open points**: what was not checked or does not work, plainly.
6. **Field report**: what got in the way (tools, harness, limits, restarts) and what you would
   do differently with the same budget.

## 4. Commits

End every commit message with the session's attribution lines (`Co-Authored-By`, `Claude-Session`).
They are how the benchmark links an entry to its session.
