# Series 3 brief: one level on the engine

> **Closed after run 3.2 (2026-12-21).** Kept as the runs got it. Later owner decisions that override it are in
> `../RULES.md` (no cap, web inspiration allowed, `judging/` instead of `results/` and `ratings/`) and in
> `design-input/PRINCIPLES.md` (the power triangle is not in the centre, Esc pauses).

Paths in this brief are those of commit 444f4b7, before the design files moved to
`design-input/` and `design-output/` (2026-12-20): there, `DESIGN-PRINCIPLES.md` is at the root,
`DESIGN.md` and `NOTES.md` in `briefs/v2-design/`, and `engine/` and `cad-workbench/` at the root.

Series 1 started from the seed with no design input. Series 3 starts from what the owner has
built since, on `main` at commit **444f4b7**: the design input (`DESIGN-PRINCIPLES.md`,
`briefs/v2-design/`), the engine workbench (`engine/`: title, warp out and in, sky, planet,
recorder, variants, sliders) and the ship (Draft C rev 8, exported from `cad-workbench/` into
`engine/public/ships/`). The run builds **one complete level** on top of it.

What the series measures: how much the design input and the engine improve what one agent run
produces, against series 1, where the seed was the only input. Entries of this series are
compared with each other; against series 1 only in the sense of "what did the extra input buy".

Every run gets exactly this folder, the starting commit and nothing else. No answers from a
person during the run: questions are answered with "use your judgement", and the decision is
recorded in REPORT.md.

## Files

- `TASK.md`: what to build.
- `RULES.md`: budget, harness, acceptance, and what the run may not look at.
- `PROMPT.md`: the message that starts a run.

## Starting point

`main` at `444f4b78f0755d1f244a71f554388e8e5cc12fb9`:
`git worktree add ../entry-work 444f4b78f0755d1f244a71f554388e8e5cc12fb9`.
