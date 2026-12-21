# Rules for every run

These are the current rules, for every series. **Which text wins:** the series' own brief for what to
build; this file for how a run works; and where the starting commit holds an older version of a principle,
the version on `main` now (`design-input/PRINCIPLES.md`), if the series gets design input at all.

## Budget
- No cap (owner, 2026-12-20). Cost is measured, not limited: `node bench/count-cost.mjs`.
- Do not stop because the list is ticked. A feature at the lowest level that passes is not done; put the
  effort into how the game looks, sounds and feels.
- You are done when the checks pass, you have looked at the whole game from start to end in pictures, and
  nothing is left that you can see and would be ashamed of. Halfway, go through the brief line by line.

## Target machine
- A laptop from mid-2026, nothing special: integrated graphics, a 1080p to 1600p screen, keyboard.
  Rendering holds 60 frames a second there, the simulation ticks at 120.
- The build machine has no graphics card and draws a few frames a second. So count instead: draw calls,
  triangles, full-screen passes, texture sizes; and let the resolution step down when frames are late.

## What a run may not look at
- Other entries: any `entry-*` branch but its own, and `.bench-work/`.
- `judging/`: results, ratings, lessons from runs.
- Series 1 and 2: also not `design-input/` or `design-output/`.
- Other sessions of the owner.
If you open one of these by accident, say so in REPORT.md. Looking online for inspiration is allowed where
the owner has no design (series 3 and later); this game's own earlier versions are not.

## Harness
- One Claude Code cloud session; model and effort are those the session was started with.
- Sub-agents and workflows only if the owner's message says so.
- Nobody answers questions. Decide, and note the decision in REPORT.md. If the owner writes during the
  run, do what they ask and record it under `human_input`.

## Acceptance (the benchmark checks it, see ENTRY.md)
- Clean `npm ci` and build; type check passes; no page errors; no network access needed.
- One-click launchers for Windows, macOS and Linux at the repository root, and a Claude artifact.
- Steering, aiming and winning work on a keyboard. Esc pauses; it never leaves the mission.
- A headless run of the whole mission with a **human-limited pilot**, at least 5 seeds, one `BENCH_RESULT`
  line each (ENTRY.md): it acts on what it saw 250 ms ago; its aim is off by about 3 % of the screen
  width, new every 0.5 s; its steering is on or off; it knows nothing a player would not. It must win
  most seeds, with time to spare on every timer.
- `window.__bench` in the browser build, with `state()` returning
  `{ mode, missionTime, score, health, progress, won, lost }`.
- If the game sits in a sub-folder, `commands` in `bench.json` say so (`"dist": "design-output/engine/dist"`).
