# starfighter_bench

A benchmark of coding agents. Each agent run builds the same small game from the same brief.
Each run's result is one **entry branch** (`entry-<cost>usd`), and this branch holds the
benchmark: the runner, the brief for each series, the results.

> **Building an entry?** Use the skill `bench-build`, and do not open `judging/` or any other `entry-*`
> branch: a run works from its brief alone.

| Where | What |
|---|---|
| [`judging/`](judging/README.md) | how the entries did: report page, results, play tests, lessons (**closed to runs**) |
| [`bench/`](bench/README.md) | the runner and its collectors: how it works, how to add a measurement |
| [`ENTRY.md`](ENTRY.md) | what an entry branch must contain (the contract for agents that build one) |
| [`design-input/`](design-input/README.md) | the specification: the owner's principles, notes, spec, sketches and marks |
| [`design-output/`](design-output/README.md) | the implementation: engine, CAD workbench, proposal pages |
| [`briefs/`](briefs/README.md) | what each series of runs was given, and [the rules](briefs/RULES.md) for every run |
| [`HANDOVER.md`](HANDOVER.md) | state of the benchmark, open decisions, how to continue |
| `.claude/skills/` | `bench-build` (build one entry, start to finish), `bench-entry` (its set-up and delivery steps), `bench-run` (measure the entries) |

## Run it

Needs Node 22 and git; the browser check needs Playwright with Chromium (`npm i -g playwright && npx playwright install chromium`), and is skipped without it.

```bash
node bench/run.mjs
```

It fetches the entry branches, checks each out under `.bench-work/`, runs every collector that
has no result yet for that commit, and writes `judging/results/`. Options: `node bench/run.mjs --help`.

## Start a new run

Open a new session on this repository with the model and effort to test, and say:

```
/bench-build 4
```

Which series gets what: [`briefs/README.md`](briefs/README.md).

## Play

`design-output/engine/` holds the game as it stands: `npm ci && npm run build`, then serve `dist/`. Keyboard
or gamepad, on a PC.
