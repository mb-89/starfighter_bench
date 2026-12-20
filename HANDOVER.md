# Handover: starfighter_bench

For the next agent (or person) who works on the benchmark. Last updated 2026-12-20 (design input session).

## State

- Benchmark built and run once over all three series 1 entries: `results/summary.md`.
  All three install, type-check, build, pass their own checks and load without page errors.
- Each entry branch got a retrofitted `bench.json` (commit "bench.json: machine-readable entry
  record ..."). No game code was changed on any entry.
- Owner's play-test remarks are recorded without scores in `ratings/` (31 best; 530 too hard on
  a keyboard). No scored play test exists yet.
- This branch is `main` (made the repository's default branch by the owner).
- Branch `seed` holds the seed: the feel-spike prototype from the owner's `starfighter.zip`,
  unchanged. It was the starting point and the only design input of all three series 1 entries,
  and is the starting point of later series. The benchmark measures it as a baseline
  (`baselines` in `bench/config.json`), so the report shows what each entry added.
- Series 2 is drafted in `briefs/v2-design/`. The owner's design input was collected on
  2026-12-20: `NOTES.md` is the raw, sorted brain dump with the owner's references (keep them
  as named); `DESIGN.md` is the brief written from it (owner to review). **No series 2 run has
  been started; the owner wants to start runs later, not in the session that wrote the input.**
- Reticle drafts (the power triangle) are on the owner's claude.ai design canvas; their source
  and status are in `design/reticle-drafts/` (draft D is the current direction).

## Next: the engine track (owner's plan, 2026-12-20)

Before more benchmark runs, the owner wants the engine built and tuned with them, system by
system (`briefs/README.md`, "Where this is going"). This is owner-directed development, not a
benchmark entry: its own branch (proposal: `engine`, started from `seed`), costs still counted
with `bench/count-cost.mjs`.

1. **Engine skeleton = the workbench** from `briefs/v2-design/DESIGN.md`: systems as drop-in
   modules, a variant toggle while playing (`?dev`), hot reload.
2. **Title screen in warp**, then **start → drop out of warp → a training ground**: free flight
   under the sky, nothing else (no enemies, no score) for now.
3. **Get the warp animation right with the owner, frame by frame.** The warp in and out is a
   timeline on a fixed clock, so it can be paused and stepped one frame back or forward, with
   the frame number on screen and a URL to open at a frame (e.g. `?warp&frame=17`). The owner
   says "frame 17: do this" (or sends a screenshot) and the change appears on hot reload. A
   headless script renders chosen frames to images so the agent sees the same frame.
   Reference: `entry-530usd` has comma / period for one tick back / forward and hold-to-scrub
   (`src/hud/card-help.ts`, rewind via its flight tape `src/tape.ts`); `entry-31usd` has
   forward stepping only (`.`, `src/store.ts`). For a scripted timeline, stepping back is just
   evaluating the timeline at an earlier frame: no tape needed.

4. **Recorder (owner wants it; useful far beyond the warp).** A ring buffer of the last ~60 s:
   inputs every tick plus a state keyframe every second, on a deterministic sim (fixed tick,
   seeded random). Step back and forward a frame anywhere, scrub, and replay. Older than a
   minute is dropped.
5. **Screenshot button:** saves the frame as an image together with its frame number and the
   active variants, where the agent can read it (see the work model).

**Work model (the aim; owner: artifact or any private claude.ai page is fine, and it must
work from a cloud session):** the game lives as a private claude.ai artifact built from files; the
owner plays the current state there; the agent builds a module or a new variant and uploads only
that file; the open page reloads with it and, through `claude.hot` (snapshot/ready), comes back
where it was (frame, recorder, chosen variants), so the swap feels live. The owner refers to
frames by number ("frame 17: ..."); the agent renders the same frame headless (deterministic
replay) to see it. Checked against the artifacts server on 2026-12-20:
- a new version reloads the open page; `claude.hot.snapshot` / `ready` carry state across it;
  `localStorage` also survives a republish (good for the recorder buffer);
- the `assets` capability lets the page upload a screenshot, the `db` capability store
  `{frame, variants, note, asset id}`; the agent reads them with `db_list` / `db_get` and
  `read_asset`. Saving does not notify the agent: the owner says so in chat, or comments on the
  page (a comment wakes the chat);
- the agent cannot watch the page live;
- the build (Vite) must emit stable, unhashed file names per system, so one system can be
  swapped by uploading one file.

## Rules

- This branch holds the benchmark only. Entries live on `entry-*` branches and are never
  checked out in this folder (the runner uses `.bench-work/`).
- On an entry branch, the only change allowed is its `bench.json` (and only to add records,
  marked `retrofitted`). Never change an entry's game code: that would change what is measured.
- A collector that changes what it measures raises its `version`.
- Costs are list-price equivalents. Prefer `transcript-count` (`bench/count-cost.mjs`) over
  self-estimates; record the method.
- Compare entries within a series only (`briefs/README.md`).

## How to

- Run: skill `bench-run`, or `node bench/run.mjs`.
- Add a measurement: `bench/README.md`, "Adding a measurement".
- Start a new run of series 2: `briefs/v2-design/PROMPT.md` (after the open decisions below).
- Record a play test: `ratings/README.md`.

## Open decisions (owner)

1. **Review `briefs/v2-design/DESIGN.md`.** Written from the owner's notes (`NOTES.md`);
   the scope order at its end is a proposal. Owner also confirms the keyboard layout is the
   run's call.
2. **Budget and run matrix for series 2.** Proposal: cap $40 per run; one run each of
   Opus 5.5 high, Fable 5.2 high and Sonnet 5.5 high, single agent; then a second run of the best
   setup to see the spread. About $100 in all. Multi-agent only as its own variable, with the
   same cap.

3. **System tasks after series 2.** The owner wants to tune the game system by system on a
   shared engine and reuse what works (`briefs/README.md`, "Where this is going"). Decide what a
   series of system tasks looks like: which engine commit is frozen as the start, one brief per
   system, the same budget for each setup.

## Ideas for the next measurements

- **Human-limited pilot owned by the benchmark.** Series 2 asks each entry for its own
  human-limited bot (`RULES.md`). Entries could tune that bot to flatter themselves; a pilot that
  the benchmark supplies and drives through `window.__bench` (state) and keyboard events would
  be fairer. Needs an agreed probe and a real GPU or a slowed-down clock.
- **Frame rate on a real machine.** Headless Chromium here renders in software (5-12 fps). Run
  `node bench/run.mjs --only browser --force` on the owner's machine with a GPU, or add a
  collector that reads frame times on a real GPU.
- **Blind play tests.** Random order, cost hidden, 3-5 players, `ratings/` format.
- **Maintainability.** Give each entry the same follow-up change (e.g. "add a fourth weapon")
  with a fixed agent and budget; record whether it succeeds and what it costs.
- **Structured results from existing sims.** The series 1 sims print text, not `BENCH_RESULT`;
  a collector could parse their formats if the numbers are wanted in the table.
