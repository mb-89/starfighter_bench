---
name: bench-run
description: Run the starfighter benchmark over the entry branches, refresh judging/results/summary.md, and report what changed. Use when asked to run, update or rerun the benchmark, to compare the entries, or after a new entry branch was pushed.
---

# Run the benchmark

You are on the benchmark branch of `starfighter_bench` (the one with `bench/` and `ENTRY.md`).
Entry branches are named `entry-*`; never check one out in this folder: the runner uses its own
worktrees under `.bench-work/`.

1. Read `HANDOVER.md` (sections "State" and "Rules") and `bench/README.md` if you have not.
2. Run `node bench/run.mjs`. It fetches, runs only what has no result for the current commit of
   each entry, and rewrites `judging/results/summary.md`. A first run of a new entry takes about two
   minutes; the browser check needs Playwright with Chromium (skipped without it, and say so).
   - New entry or a collector changed: nothing else to do, the cache handles it.
   - Rerun one measurement: `node bench/run.mjs --only <id> --force`.
3. Read `judging/results/summary.md`. For every collector that shows `fail` or `ERROR`, read its tail in
   the per-entry section and find out whether the entry or the collector is at fault.
   - The collector is at fault: fix it, raise its `version`, run again.
   - The entry is at fault: report it; do not change entry code.
   - An entry has no or an incomplete `bench.json`: write one on that entry branch from its
     `REPORT.md`, commit trailers and session record (see `ENTRY.md` and the three series 1
     entries for examples), mark it `"retrofitted": "<why and from what>"`, push it to that
     branch, run again. That is the only change you make on an entry branch.
4. Look at the screenshots of new entries (`judging/results/<entry>/shots/`). A black or frozen picture
   with `page errors: 0` usually means wrong `probe.startKeys`; fix the entry's `bench.json`.
5. Update `judging/results/findings.json` for the series that changed: one headline and three to five
   points, each checked against the table (cost, checks, errors, play-test notes). Run
   `node bench/report.mjs` again so `judging/results/index.html` shows them.
6. Commit `judging/results/` and any bench changes on the benchmark branch, push, and report: which
   entries are new, the summary table rows that matter for them (cost, checks, errors), what
   failed and why, and anything the table cannot show (feel, real-GPU frame rate, sound: those
   need a play test, `judging/ratings/README.md`).

Adding a measurement: `bench/README.md`, "Adding a measurement". Keep `HANDOVER.md` current when
you change how the benchmark works.
