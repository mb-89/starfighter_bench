---
name: bench-entry
description: Set up, finish and submit an entry for the starfighter benchmark - a game built from a brief on its own entry branch, with bench.json, REPORT.md and a measured cost. Use at the start of a benchmark run (to set up the working copy) and again before reporting the entry done.
---

# Build and submit a benchmark entry

The person gave you a brief from `briefs/` and a budget. You build the game in a separate
working copy, so this branch (with `bench/`, `ENTRY.md` and this skill) stays checked out here.

## At the start

1. Read the brief named in your task (`briefs/<name>/`) completely, and `ENTRY.md`.
2. Make the working copy from the starting point the brief names, e.g.:
   `git fetch origin && git worktree add ../entry-work origin/seed` (or the start the brief names) then, in it,
   `git switch -c entry-wip`. Work only in `../entry-work` from here on.
3. Note the time (`date -u`): it is the start of your wall time.
4. Keep to the budget in the brief. Check the running cost now and then with
   `node bench/count-cost.mjs` (run it from this folder; it reads the transcripts of this
   session). Stop building at about 85 % of the budget and finish below.

## Before you report done

1. In `../entry-work`: a clean `rm -rf node_modules dist && npm ci && npm run build` passes, and
   every command you will list under `checks` exits 0. The three launchers are there.
   Then make the Claude artifact from every file of the build (`publish_files`, title = the
   game's name and the branch) and put its link in `bench.json` as `artifact`.
2. Count the cost: `node bench/count-cost.mjs > /tmp/cost.json` from this folder. Use its `usd`.
3. Write `bench.json` and `REPORT.md` at the root of `../entry-work`, exactly as `ENTRY.md`
   says, with the cost JSON pasted under `cost.count`.
4. Commit there with the session's attribution lines, then push to `entry-<usd rounded>usd`
   (check the name is free: `git ls-remote --heads origin 'entry-*'`).
5. Back here, run `node bench/run.mjs --entries <your branch>` and read its section in
   `results/summary.md`. Fix what fails in your entry (not in the benchmark), push again.
   Do not commit `results/`: the benchmark owner does that.
6. Report: branch, cost, wall time, what the summary shows, open points.

Never change other entry branches, the brief, or `bench/` while building an entry.
