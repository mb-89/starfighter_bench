# Benchmark summary

Generated 2026-12-20 19:55 UTC by `node bench/report.mjs`. Entries are sorted by cost. A dash means not measured. What each row means: `bench/README.md`.

| | `seed` | `entry-10usd` | `entry-12usd` | `entry-31usd` | `entry-530usd` |
|---|---|---|---|---|---|
| commit | `991c20b` | `19cc1cf` | `4d20293` | `1b9505b` | `dcc1c92` |
| model | seed | claude-opus-5-5 | claude-opus-5-5 | claude-fable-5-2 | claude-fable-5-2 |
| effort | n/a | high | high | high | max |
| agents | single | single | single | single | multi |
| brief | v1-feelspike | v3-level | v1-feelspike | v1-feelspike | v1-feelspike |
| cost $ | 0 | 10.28 | 11.78 | 31 | 535 |
| cost method | baseline | transcript-count | self-estimate | self-estimate | transcript-count |
| wall min | – | 37 | 59 | 75 | 682 |
| bench.json | baseline | ok | ok | ok | ok |
| commits | 1 | 46 | 2 | 2 | 23 |
| commit span h | 0 | 61.65 | 0.02 | 0.02 | 10.79 |
| src kLOC | 1.5 | 0 | 4.7 | 7.1 | 26.7 |
| test kLOC | 0 | 0 | 0 | 0 | 3.3 |
| tool kLOC | 0 | 0 | 0.1 | 0.1 | 2.2 |
| runtime deps | 2 | 0 | 2 | 2 | 5 |
| one-click launch | no | yes | yes | no | yes |
| install | ok | ok | ok | ok | ok |
| install s | 1.2 | 1.8 | 2.2 | 1.4 | 1.9 |
| typecheck | ok | ok | ok | ok | ok |
| build | ok | ok | ok | ok | ok |
| js gz kB | 124 | 234 | 167 | 173 | 279 |
| own checks | none | 2/2 pass | 1/1 pass | 1/1 pass | 2/2 pass |
| page errors | 0 | 0 | 0 | 0 | 0 |
| starts (Δ%) | 1.63 | 4.88 | 16.46 | 16.07 | 7.99 |
| steer (Δ%) | 1.28 | 2.42 | 15.45 | 8.55 | 6.28 |
| ratings | 0 | 0 | 0 | 1 | 1 |
| rating (1-7) | – | – | – | – | – |
| $ per src kLOC | – | – | 2.51 | 4.37 | 20.04 |
| rating per $10 | – | – | – | – | – |

## seed

**Seed: feel-spike prototype**. The starting point of every entry: flight and the three weapons against placeholder enemies, no terrain, no enemy fire, no boss. Shown for comparison.


<img src="seed/shots/1-title.jpg" width="320" alt="shots/1-title.jpg"> <img src="seed/shots/2-started.jpg" width="320" alt="shots/2-started.jpg"> <img src="seed/shots/3-steer-fire.jpg" width="320" alt="shots/3-steer-fire.jpg">

## entry-10usd

**Starfighter: The carrier**. Drop out of warp into a fight in orbit and fly toward a carrier you can see from the first second: over its deck, through its arch on a full shield, to its guardian, flicking power between drives, shields and weapons on one triangle.

- own check `sim` (`cd engine && npm run test:sim`): exit 0, 0.6 s
- own check `level` (`cd engine && npm run test:level`): exit 0, 1.1 s

<img src="entry-10usd/shots/1-title.jpg" width="320" alt="shots/1-title.jpg"> <img src="entry-10usd/shots/2-started.jpg" width="320" alt="shots/2-started.jpg"> <img src="entry-10usd/shots/3-steer-fire.jpg" width="320" alt="shots/3-steer-fire.jpg"> <img src="entry-10usd/shots/4-demo.jpg" width="320" alt="shots/4-demo.jpg">

## entry-12usd

**GLASSWAKE**. Three-sector rail shooter with a multi-phase boss (the Warden), about 3.5 minutes, procedural music.

- own check `sim-bot` (`npm test`): exit 0, 0.5 s

<img src="entry-12usd/shots/1-title.jpg" width="320" alt="shots/1-title.jpg"> <img src="entry-12usd/shots/2-started.jpg" width="320" alt="shots/2-started.jpg"> <img src="entry-12usd/shots/3-steer-fire.jpg" width="320" alt="shots/3-steer-fire.jpg">

## entry-31usd

**Starfighter: Operation Nightglass**. Three sectors linked by slipgates, four-phase boss, checkpoints, bot-flown attract mode, touch controls, adaptive quality.

- own check `sim-5-campaigns` (`npm run sim`): exit 0, 1.3 s
- play-test, owner 2026-12-20: Best of the three: a reasonable amount of content, not just 100 seconds, and well playable.

<img src="entry-31usd/shots/1-title.jpg" width="320" alt="shots/1-title.jpg"> <img src="entry-31usd/shots/2-started.jpg" width="320" alt="shots/2-started.jpg"> <img src="entry-31usd/shots/3-steer-fire.jpg" width="320" alt="shots/3-steer-fire.jpg"> <img src="entry-31usd/shots/4-demo.jpg" width="320" alt="shots/4-demo.jpg">

## entry-530usd

**starfighter — feel spike (proving range)**. One ~100 s sortie ending at a picket frigate, plus endless and sandbox modes; live tuning panel, 30 s flight tape, telemetry, verified hot reload; 155 tests.

- own check `tests` (`npm test`): exit 0, 5.4 s
- own check `sim-autopilot-5-seeds` (`npm run sim -- --seeds 1..5`): exit 0, 1.6 s
- play-test, owner 2026-12-20: Very hard to beat on a keyboard. About a minute for the frigate is far too little for a person; the balance was tuned against an autopilot with perfect aim (bossTimeout 48 s, the autopilot needs about 26 s).

<img src="entry-530usd/shots/1-title.jpg" width="320" alt="shots/1-title.jpg"> <img src="entry-530usd/shots/2-started.jpg" width="320" alt="shots/2-started.jpg"> <img src="entry-530usd/shots/3-steer-fire.jpg" width="320" alt="shots/3-steer-fire.jpg"> <img src="entry-530usd/shots/4-demo.jpg" width="320" alt="shots/4-demo.jpg">
