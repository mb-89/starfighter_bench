# The runs of series 3, and what we learned

(Not for a run that builds an entry: see `README.md` here.)

## Run 3.1 (2026-12-20): `entry-10usd`

Opus 5.5 high, one agent, brief `v3-level`, from `main` @ 444f4b7 (before the procedural planets
were merged, so it flies the old planet). Level 1 "The carrier": drop mid-fight, a carrier seen
from the start, flak screen, its flank and deck, an arch sealed by a barrier only the shields tip
gets through, the warden boss; power triangle with energy rules and overload, heat, hull, score,
railgun and polarity, missile ping with trails and locks, salvage drones, synthesized percussion.
All benchmark checks pass; its human-limited pilot wins 5 of 5 seeds (4:06-4:25). Playable:
https://claude.ai/artifact/RpBxWmZTtJk95T9SNSFkep (slug `c8f209a0-0401-4ca1-840f-5f056ce5d2bd`,
private to the owner; made by the manager session, the entry did not make one). Not play-tested
by a person yet.

Benchmark rows that read wrong for an entry built on `main`: `src kLOC` 0 (the `size` collector
only counts `src/` at the root, the game is in `engine/src/`), `commits` 46 and `commit span h`
61.65 (the `git` collector counts main's history too; the run made 4 commits and added about
2,300 lines to `engine/`). The collectors need an entry `root` and a base commit.

### Owner's play test of run 3.1, and what we learn from it

The owner's remarks are in `judging/ratings/entry-10usd/owner-2026-12-20.json`; what they mean for the
game is in `design-input/NOTES.md` ("Play test of run 3.1") and `PRINCIPLES.md` (UI off the
centre, Esc pauses, the ship's fidelity for everything, sound with heft). Short version: not
very good; fidelity far too low; sound and music worse than earlier builds; liked the railgun
with the gun and the carrier-then-boss shape.

Lessons for the benchmark:
1. **All checks green, the game still poor.** Every automatic row passed and the bot won 5 of 5,
   yet the owner's verdict is "not useful". The automatic rows show that an entry works, not
   that it is good; the play test is the score. Rate each entry before discussing it.
2. **A feature list gets ticked, not made good.** The brief listed features; the run built each
   one at the lowest fidelity that passes, ticked the list and stopped at a quarter of the
   budget. A brief should set the bar (the ship's fidelity for everything, sound with heft) and
   ask for the budget to go into quality, or have no cap at all.
3. **The run never saw or heard its game at speed.** Headless Chromium draws at about 6 fps and
   plays no sound, so the run judged visuals from single frames and never listened at all. It
   cannot get sound or feel right blind. Options: give it references to match (the earlier
   builds' sound as a starting module, a render of the ship beside each new model), or let the
   owner play mid-run (that is human input and must be recorded as such).
4. **What the engine lacks is built cheaply.** The ship looks right because it came out of the
   CAD workbench and a $50 design session; the enemies and the carrier had no such tool and came
   out as boxes. The systems on `main` set the quality bar: before the next run, enemies and
   structures should come from the CAD workbench too, and the engine should get a sound system
   with heft.
5. **Engine shortcuts leak into the game.** Esc → warp was the training ground's shortcut; the
   run kept it in the mission. Decide engine behaviour on purpose and write it in the design input.
6. **A run is a cheap way to test the design input.** The centred reticle looked right on paper
   and failed in play: that is the design input's fault, found for $10.
7. **Functional requirements were met, quality requirements were not understood.** That is what
   functional and non-functional requirements are for; the brief had only the first kind. A
   proper spec comes later. The open question stays the benchmark's question: how much design
   input does an agent need to do something well.

**Owner's decisions (2026-12-20, after run 3.1):** no more $10 runs; no budget cap in the brief
(cost is measured, not capped); the next run with Fable 5.2 (the $31 series 1 run was Fable);
where the owner has no design, the run looks online for inspiration and builds with our tools
(enemies and structures in the CAD workbench); difficulty is tuned once the systems work.
Findings for series 3 are in `judging/results/findings.json` and at the top of series 3 in
`judging/results/index.html`.

## Run 3.2 (2026-12-21): `entry-18usd`

Opus 5.6 high, one agent, no cap, brief `v3-level` from 444f4b7. $18.63 and 66 minutes at the last count.
One level: a fight above a planet, a defence line, the canyon of a dreadnought, its reactor, the race out.
Every benchmark check passes. The owner, from the pictures: "really impressive, especially compared to what
the other models did"; the ship with separate nacelles was too busy, the first follow-up too bulky.
Not scored in a play test yet.

The owner after trying the version with the follow-ups (2026-12-22): "still a big improvement and really
impressive, especially for the cost". But: busy, while details that matter are missing (nothing behind the iris;
the new warp buried its one idea under effects); some sounds not nice; controls and heat need work; a hard freeze
when models load. Lesson: agents add detail where they should check whether the one thing the piece is for
still reads. That is now rule 2 in `design-input/PRINCIPLES.md`. Series 3 ends here.

What it found wrong with the benchmark, and what was done (2026-12-21):

| Finding | Now |
|---|---|
| the newest model had no price, so a run counted as free | price added; `count-cost.mjs` stops on a model without one |
| `results/` and `ratings/` are forbidden but lay in the way, and `HANDOVER.md` quoted the last run | all of it is in `judging/`, with the ban at the top there and in `README.md` |
| the skill fetched every entry branch | it fetches the one start commit |
| the brief's start commit was older than the owner's later decisions | `briefs/RULES.md` holds the current rules for every series and says which wins |
| no target machine | a mid-2026 laptop, nothing special (`briefs/RULES.md`) |
| a budget share to stop at, but no budget | gone; the rules say when a run is done |
| `size` and `git` read entries built inside `main` wrong | they use the entry's game folder and `started_from` |
| starting from an old commit lost a decision made since (the void's green tint had been removed on `main`) | the skill makes the run list what `main` decided since its start commit |
