# Series 2 brief: design input, no built systems (draft, no run yet)

> **Never used (2026-12-21).** Series 2 now takes the seed only (`../v2-seed/`); design input starts at series 3.
> Kept for reference; the current rules are `../RULES.md`.

Every run of series 2 starts from branch `seed` (the same seed as series 1) and gets the design
input: `design-input/` at the commit named below. It does not get `design-output/`, so it
builds every system itself. A series 2 entry differs from series 1 by that input.

No answers from a person during the run: questions are answered with "use your judgement" and
recorded in REPORT.md.

## Files

- `RULES.md`: budget, harness and acceptance rules, the same for every run.
- `PROMPT.md`: the message that starts a run.

## The input

`design-input/` at commit **[to be set when the first run starts]**. The folder keeps growing
with each design session; the commit freezes what a run gets. The run reads it from that commit
(`git show <sha>:design-input/DESIGN.md`) or checks it out next to its working copy.
