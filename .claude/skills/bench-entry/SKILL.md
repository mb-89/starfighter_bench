---
name: bench-entry
description: The mechanics of a benchmark entry (skill bench-build runs a whole one and calls this). Set up, finish and submit an entry for the starfighter benchmark - a game built from a brief on its own entry branch, with bench.json, REPORT.md and a measured cost. Use at the start of a benchmark run (to set up the working copy) and again before reporting the entry done.
---

# Build and submit a benchmark entry

You have a brief from `briefs/`; the rules for every run are in `briefs/RULES.md`. You build the game in a separate
working copy, so this branch (with `bench/`, `ENTRY.md` and this skill) stays checked out here.

## At the start

1. Read the brief completely, `briefs/RULES.md` and `ENTRY.md`. Do not open `judging/`.
2. Make the working copy from the starting point the brief names. **Fetch only that**: a plain
   `git fetch origin` brings every other entry with it.
   - a branch: `git fetch origin seed && git worktree add -b entry-wip ../entry-work FETCH_HEAD`
   - a commit: `git fetch origin main && git worktree add -b entry-wip ../entry-work <sha>`
   Work only in `../entry-work` from here on.
3. Note the time (`date -u`): it is the start of your wall time.
4. Look at the running cost now and then with `node bench/count-cost.mjs` (from this folder; it reads this
   session's transcripts). It stops with an error if the model has no price in `bench/prices.json`.

## Before you report done

1. In `../entry-work`: a clean `rm -rf node_modules dist && npm ci && npm run build` passes, and
   every command you will list under `checks` exits 0. The three launchers are there.
   Then make the Claude artifact from every file of the build (`publish_files`, title = the
   game's name and the branch) and put its link in `bench.json` as `artifact`.
   The tool only takes files from this session's own folders: copy the build into the scratchpad first.
2. Count the cost: `node bench/count-cost.mjs > /tmp/cost.json` from this folder. Use its `usd`.
3. Write `bench.json` and `REPORT.md` at the root of `../entry-work`, exactly as `ENTRY.md`
   says, with the cost JSON pasted under `cost.count`.
4. Commit there with the session's attribution lines, then push to `entry-<usd rounded>usd`
   (check the name is free: `git ls-remote --heads origin 'entry-<usd>usd*'`).
5. Back here, run `node bench/run.mjs --no-fetch --entries <your branch>` (after `git fetch origin <your branch>:refs/remotes/origin/<your branch>`) and read its result in
   `judging/results/<your branch>/result.json`: that one file, not the rest of the folder. Fix what fails in your entry (not in the benchmark), push again.
   Do not commit `judging/`: `git checkout -- judging && git clean -fd judging` puts it back; the benchmark owner commits results.
6. Report: branch, cost, wall time, what the summary shows, open points.

Never change other entry branches, the brief, or `bench/` while building an entry.
