# starfighter_bench

A benchmark of coding agents. Each agent run builds the same small game from the same brief.
Each run's result is one **entry branch** (`entry-<cost>usd`), and this branch holds the
benchmark: the runner, the brief for each series, the ratings from play tests and the results.

| Where | What |
|---|---|
| `results/index.html` | the report page: download and open it in a browser (generated; [`summary.md`](results/summary.md) is the same as text) |
| [`bench/`](bench/README.md) | the runner and its collectors: how it works, how to add a measurement |
| [`ENTRY.md`](ENTRY.md) | what an entry branch must contain (the contract for agents that build one) |
| [`design-input/`](design-input/README.md) | the specification: the owner's principles, notes, spec, sketches and marks |
| [`design-output/`](design-output/README.md) | the implementation: engine, CAD workbench, proposal pages |
| [`briefs/`](briefs/README.md) | what each series of runs was given; the prompt template for a new run |
| [`ratings/`](ratings/README.md) | human play-test ratings, one file per player and entry |
| [`HANDOVER.md`](HANDOVER.md) | state of the benchmark, open decisions, how to continue |
| `.claude/skills/` | `bench-run` (run the benchmark) and `bench-entry` (finish and submit an entry) |

## Run it

Needs Node 22 and git; the browser check needs Playwright with Chromium (`npm i -g playwright && npx playwright install chromium`), and is skipped without it.

```bash
node bench/run.mjs
```

It fetches the entry branches, checks each out under `.bench-work/`, runs every collector that
has no result yet for that commit, and writes `results/`. Options: `node bench/run.mjs --help`.

## Entries so far (series 1, brief `v1-feelspike`: the seed on branch `seed`, nothing more)

| Branch | Built with | Cost (list price) |
|---|---|---|
| `entry-12usd` | Opus 5.5, high effort, one agent | $11.78 (self-estimate) |
| `entry-31usd` | Fable 5.2, high effort, one agent | ~$31 (self-estimate) |
| `entry-530usd` | Fable 5.2, max effort, multi-agent workflows | ≈$535 (counted from transcripts) |
