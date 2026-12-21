---
name: bench-build
description: Build one benchmark entry from start to finish - pick the series' brief, set up the working copy, build the game, check it, count the cost, write the report, push the entry branch. Use when asked to "run the benchmark for series N", "build an entry", "do a run" or just "/bench-build 4". Not for measuring existing entries (that is bench-run).
argument-hint: <series number> [extra wishes]
---

# One benchmark entry, end to end

The owner starts a session with the model and effort they want to test and says no more than
"`/bench-build 4`". Everything else is here. Ask nothing; decide and note it.

## 1. Which run

| Series | Brief | Starts from | Reads |
|---|---|---|---|
| 1 | closed | | |
| 2 | `briefs/v2-seed/` | branch `seed` | the seed only |
| 3 | closed after run 3.2 | | |
| 4 and later | `briefs/v<N>/` | the commit its README names | `design-input/`, `design-output/` |

- No number given: the highest series that is not closed and has a start commit. Say which one you took.
- The brief names no commit, or the series is closed: stop and tell the owner. That is the one question allowed.
- Read the brief, `briefs/RULES.md` and `ENTRY.md` completely. **Never open `judging/`, another `entry-*`
  branch or another session.**
- Which model you are: ask the harness for this session's details (tool `get_session`); do not guess. Check
  it has a price: `node bench/count-cost.mjs` must exit 0. If not, look up the list price, note it for the
  report, and count with a copy of `prices.json` outside the repository.
- Name the session "Series <N>.<run>: <what you build>, <model> <effort>" (tool `set_session_title`).
  The run number is one more than the entries of this series in `briefs/README.md`.

## 2. Set up: skill `bench-entry`, "At the start"

For series 3 and later, list what the owner decided after the start commit, and follow it:
`git log --oneline <start>..origin/main -- design-input briefs` and the diff of `design-input/`. Look at
`git log --oneline <start>..origin/main -- design-output` as well: a fix made there is a decision too.

## 3. Build

1. Get the starting point running and take a picture of it before changing anything.
2. Write a plan with checkable steps. Commit in the working copy after each.
3. Look at what you make: pictures of every scene, every state, the ending too. Motion: several frames in a
   row. Sound: render it to numbers (peak, loudness, share below 120 Hz) since you cannot hear it.
4. Halfway: go through the brief and `RULES.md` line by line. Then again before finishing.
5. Keep commands under a minute or two; run independent checks side by side.

## 4. Finish: skill `bench-entry`, "Before you report done"

Then put the price into the session's title and report: branch, artifact link, cost, minutes, what was
built, what was not checked, and what in the benchmark was unclear or missing. That last part is how the
benchmark gets better: be specific.
