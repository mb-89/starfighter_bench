# Message to start a series 2 run

Start a new Claude Code cloud session on `mb-89/starfighter_bench` (default branch: the
benchmark), with the model and effort below, and send this message unchanged except for the
three values in brackets.

---

This is a benchmark run. Build the game described in `briefs/v2-design/` (read `README.md`,
`DESIGN.md` and `RULES.md` there) on top of branch `start-feelspike`, and submit it as an entry.

- Model: [claude-opus-5-5], effort: [high]
- Budget: [$40] at list price, hard cap. Check it with `node bench/count-cost.mjs`.
- Sub-agents and workflows: [not allowed]

Use the skill `bench-entry` now to set up your working copy, and again before you report done.
Nobody will answer questions during the run: decide yourself and note the decision in
REPORT.md. Do not change anything on this branch or on other entry branches.
