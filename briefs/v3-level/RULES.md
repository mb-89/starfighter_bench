# Rules for every series 3 run

> Closed series: the current rules are `../RULES.md`.

(As given to run 3.1. The owner has since decided: no budget cap, and web search for
inspiration is allowed where the owner has no design; see `design-input/PRINCIPLES.md` §8.)

## Budget
- Hard cap: **$[40]** at list price, measured with `node bench/count-cost.mjs`.
- **At about 85 % of the cap ($34), finish up.** Stop adding features and spend the rest on
  delivering: clean install and build, the checks passing, bench.json, REPORT.md, push, and the
  benchmark run on your branch. An entry that is pushed with a working build is worth more
  than one more feature: plan for it from the start, and check the cost now and then.
- A run that exceeds the cap is still submitted, and its REPORT.md says why.

## What the run may not look at
The point of the series is to measure what the design input and the engine are worth, so the
run works from them alone:
- **No other entry**: do not fetch, check out, diff, read or search the `entry-*` branches, nor
  `.bench-work/`.
- **No results of earlier runs**: do not read `results/` or `ratings/`.
- No web search for this game or its references beyond what the design files already say.
If you open one of these by accident, say so in REPORT.md.

## Harness
- One Claude Code cloud session. Model and effort as given in the prompt.
- Sub-agents or workflows only if the prompt says so.
- No other repositories in the session than this one.

## Acceptance (checked by the benchmark, see ENTRY.md)
- The game stays in `engine/`. `bench.json` sets the commands accordingly:
  `"commands": { "install": "cd engine && npm ci --no-audit --no-fund",
  "typecheck": "cd engine && npx tsc --noEmit", "build": "cd engine && npm run build",
  "dist": "engine/dist" }`, and every command under `checks` starts with `cd engine && `.
- Clean `npm ci` and build; type check passes; no page errors.
- The build runs from any static web server **without network access** (the engine on `main`
  loads three.js from a CDN: bundle it or ship it as a file).
- One-click launchers for Windows, macOS and Linux (`Play (Windows).bat`, `Play (Mac).command`,
  `play-linux.sh`) at the repository root.
- A headless run of the whole level with a **human-limited pilot**, printing one `BENCH_RESULT`
  line per run (see ENTRY.md), over at least 5 seeds:
  - reaction time 250 ms (it acts on what it saw 250 ms ago),
  - aim error: a random offset of about 3 % of the screen width, new every 0.5 s,
  - digital input only: steering keys are on or off, no analog stick,
  - no knowledge the player would not have (no reading of hidden state).
  The level must be winnable by this pilot in most seeds, and every time limit must leave it a
  margin.
- A `window.__bench` object in the browser build with `state()` returning
  `{ mode, missionTime, score, health, progress, won, lost }`.
- `npm run test:sim` (in `engine/`) passes and is one of the `checks`.
