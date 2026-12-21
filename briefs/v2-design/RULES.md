# Rules for every series 2 run

> Never used: the current rules are `../RULES.md`.

## Budget
- Hard cap: **$[40]** at list price, measured with `node bench/count-cost.mjs`.
- Stop building at about 85 % of the cap and finish the entry (bench.json, REPORT.md, push).
- A run that exceeds the cap is still submitted, and its REPORT.md says why.

## Harness
- One Claude Code cloud session. Model and effort as given in the prompt.
- Sub-agents or workflows only if the prompt says so (they are a variable of the benchmark,
  not a default).
- No other repositories in the session than this one.

## Acceptance (checked by the benchmark, see ENTRY.md)
- Clean `npm ci` and build; type check passes; no page errors.
- One-click launchers for Windows, macOS and Linux (`Play (Windows).bat`, `Play (Mac).command`,
  `play-linux.sh`).
- A headless mission run with a **human-limited pilot**, printing one `BENCH_RESULT` line per
  run, over at least 5 seeds:
  - reaction time 250 ms (it acts on what it saw 250 ms ago),
  - aim error: a random offset of about 3 % of the screen width, new every 0.5 s,
  - digital input only: steering keys are on or off, no analog stick,
  - no knowledge the player would not have (no reading of hidden state).
  The mission must be winnable by this pilot in most seeds, and every time limit must leave it
  a margin.
- A `window.__bench` object in the browser build with `state()` returning
  `{ mode, missionTime, score, health, progress, won, lost }`, for future black-box checks.
