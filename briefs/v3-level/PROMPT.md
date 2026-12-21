# Message to start a series 3 run

> Closed series. A run now starts with `/bench-build <series>`.

Start a new Claude Code cloud session on `mb-89/starfighter_bench`, with the model and effort
below, and send this message unchanged except for the values in brackets.

---

This is a benchmark run. Build the level described in `briefs/v3-level/` (read `README.md`,
`TASK.md` and `RULES.md` there) on top of `main` at commit 444f4b7, and submit it as an entry.

- Model: [claude-opus-5-5], effort: [high]
- Budget: [$40] at list price, hard cap. Check it with `node bench/count-cost.mjs`.
- Sub-agents and workflows: [not allowed]

Do not look at other entries (`entry-*` branches, `.bench-work/`) or at earlier results
(`results/`, `ratings/`): the run measures what the design input and the engine are worth.

The entry must be playable two ways: the one-click launchers and a Claude artifact of the
build (`ENTRY.md`, section 1).

Use the skill `bench-entry` now to set up your working copy, and again before you report done.
You may push the entry branch `entry-<usd>usd` that the skill names. Nobody will answer
questions during the run: decide yourself and note the decision in REPORT.md. Do not change
anything on this branch or on other entry branches.
