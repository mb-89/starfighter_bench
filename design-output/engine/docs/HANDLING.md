# Handling

What good handling is, in numbers; a test stand that gives marks for it; and a search that makes them better. For four places: on the track (2D), on open ground (2D), in corridors (3D), in open space (3D).

    npm run handling                                     the marks, as the ship is now (5 s)
    SET="fly.follow=6,fly.out=0.08" npm run handling     … with other numbers
    MODE="track,open 2D" npm run handling                … only these
    LUCK=2 npm run handling                              … with other people and other things to follow
    PART=ground npm run handling:tune                    looks for better numbers (PART=air: about ten minutes; run it in the background)

The skill `tune-handling` (`.claude/skills/tune-handling/SKILL.md`) is the brief for an agent that goes on with it by itself. The log of what was tried is at the end.

## Where the measure comes from

**Aircraft engineers** have measured this since the sixties, for fighters above all, because a jet that answers a little late is flown into the ground by a pilot who corrects a little too much. Their marks go from 1 to 10 (Cooper-Harper): up to 3.5 "Level 1", it does its job well; up to 6.5 "Level 2", it does it, but it is work. What they found to matter:

| | Good is | From |
|---|---|---|
| how soon it answers at all | within 0.10 s | MIL-F-8785C, quoted in [1] |
| how quickly a roll or turn is there (63 %) | 0.3 to 0.8 s for a big roll. **Too quick is bad too**: fighters at 0.15 to 0.2 s were jerky, though pilots liked how agile they were | flight tests for NASA [1], [2] |
| bandwidth: how quickly one can correct to and fro by eye | from 2 rad/s (nose up and down) and 2.5 rad/s (roll) for aiming and following | ADS-33E, figures 16, 17 [3]. That is for helicopters. For fighters it is said to be 6.5; not found in a source we could read, so it only counts as "best", not as the limit |
| phase delay | up to about 0.12 s | the same |
| it stays where you put it, and does not swing past | little overshoot, no falling back | the same, 3.4 |
| tasks: slalom, turning to a target, following it | flown by people, with limits for how far off they may be | the same, 3.11 |

An airliner is held to other numbers than a fighter; ours are the fighter's wherever there are two.

**Car engineers** compared 16 set-ups of a car with what eight test drivers said [4]: best at a natural frequency of yaw of 1.7 to 2.1 Hz with a damping of 0.7 (that is: turning fully after about 0.15 s, hardly any overshoot), and with as little delay as can be. That is the measure on the track.

**Ace Combat** has the same parts as our ship, and a player database of number 8 shows its numbers [5] (read from the game's files; what they do was measured by players, so not official):

| | Ace Combat 8 | we, before | taken over |
|---|---|---|---|
| starting and stopping a turn have numbers of their own; stopping about as quick as starting ("lower: the nose overshoots more") | stick 1.5 in, 1 to 2 out; turn 1.75 to 3 in, 2.3 to 3.3 out | the stick faded away 2.4 × slower than it came (0.24 s against 0.1) | yes: `glide.out`, `glide.still`, `fly.out` |
| the way it flies follows the nose at one rate, at every speed | the same number (5) from standstill to top speed, 4 beyond it | sideways quick only once it lay on its side: at first a third of what it does upwards | yes: `fly.follow` |
| turning hardly depends on speed | within 10 % of the best from 770 to 1760 km/h | the same | kept |
| simple steering leans it by itself | 35 to 45° | 52° | in the search |
| the hard turn: hold it for 0.2 to 0.4 s, and it turns tighter and loses speed | a "drift" with its own turning | A, at once | kept |
| let go, it comes level | in its simple mode | climbs too: it fell back by half | less of it: `fly.level` |

**Games** as such have no standard. A shoot-'em-up's controls were tuned by asking 57 players "better or worse than before?" again and again [6]: the way to check ours with a real person.

[1] Bailey, Knotts: *Interaction of Feel System and Flight Control System Dynamics on Lateral Flying Qualities*, NASA CR-179445, 1990, <https://ntrs.nasa.gov/citations/19910005040>. [2] *NASA's Flying Qualities Research Contributions to MIL-STD-1797C*, 2020, <https://ntrs.nasa.gov/citations/20205002350>. [3] ADS-33E-PRF, 2000 (everyspec.com). [4] Ash: *Correlation of subjective and objective handling of vehicle behaviour*, Leeds 2002, table 6-13, <https://etheses.whiterose.ac.uk/id/eprint/609/>. [5] <https://ac8-database.pages.dev/aircraft/su57/> (and f15c, e18g, adfx02_L001). [6] Zook, Fruchter, Riedl: *Automatic Playtesting for Game Parameter Tuning via Active Learning*, <https://arxiv.org/abs/1908.01417>.

## How it is measured

`tools/handling/`, on the game's own simulation:

- `craft.ts` puts the ship somewhere: on a plain, a road, high in the air, in the canyon, in a duct.
- `tasks.ts` first without anybody: the stick over at once, held, let go; to and fro ever quicker. Then **with a person**: following something that swerves, turning to a new direction, slalom, keeping to a line through bends, from hole to hole in a duct, aiming.
- `people.ts` is that person: sees how far off it is, answers 0.2 s late, the hand takes 0.1 s more, and is never quite still. (That is how aircraft engineers model a pilot.) How hard they push they find out by themselves. The same person flies an **ideal machine**, as fast and with the same tightest turn, but without any delay. What counts is how much worse they do with ours: that is what our handling costs them, and not how hard the task is.
- `marks.ts` is **the judge**: every number, what is good, and where that comes from (A aircraft, C cars, G games, R against the ideal, O our own judgement). Who tunes must not touch it.

What it cannot do: these are calculated marks. Whether it is *fun* it does not know, nor whether the camera makes you dizzy. Lines marked O are our own guesses. The last word has whoever plays it.

## The ways to handle

In the pause menu, at any time, also while flying (`src/sim/mission/handling.ts`):

- **Crosshair**: the stick moves the crosshair, up to the edge of the picture; the ship turns after it, and you see it from the side. Good for shooting. The numbers in the code are these.
- **Jet**: the stick turns the ship, as far as it is over; the crosshair stays before its nose, ship and horizon lean into the turn. You aim by turning. The owner found the air in training "not what you would expect"; this is the answer to that. It is the same flight model with other numbers: `fly.reach` (how far the stick takes the crosshair), `fly.own` (how much the stick alone says how fast it turns), `fly.horizon`.
- **As before**: before the test stand.

All three are the same on the track except "As before". Apart from that: **To climb in open air: stick up / stick back** (`fly.flip`).

The marks cannot tell Crosshair from Jet: 1.6 / 2.0 and 1.7 / 2.4 in corridors and open air. Which is right is for hands to say. `node tools/turns.mjs` makes pictures of the same turns with all three.

## Log

Marks: track / open 2D / corridor / open 3D. 1 is best.

| | What | Marks | |
|---|---|---|---|
| 0 | as it was | 3.7 / 6.0 / 3.9 / 5.2 | the worst: on the track it turned on for a third of a second after letting go; in the air sideways it answered a third as well as upwards, half the stick turned a fifth, and a climb fell back by half; slalom 5 to 16 times as far off as with the ideal machine |
| 1 | the stick, let go, is gone quicker (`glide.out`), the turn stops quicker than it starts (`glide.still`) | 1.2 / 2.0 / – / – | kept. `glide.in` ended at the end of its range |
| 2 | its way follows the nose at one rate (`fly.follow`), the stick more even (`fly.fine`), a limit to how steep (`fly.steep`) | – / – / 1.8 / 2.8 | kept |
| 3 | let go, it first flies on as you left it, then comes level (`fly.wait`) | the same | kept: the search alone would have switched levelling off, which only the marks like |
| – | the judge got new lines: how much the view jerks (stick to and fro, and on the way into the canyon and the ducts), the hardest knock there, brake and boost, and somebody new to it (later, slower, less steady hands) | 1.3 / 1.9 / 4.8 / 2.7 | marks from here on are not to be compared with those above |

Checked after 3 with the older tests, which know nothing of these marks: the level is won (704 s, no ship lost). Still to be mended: the view kicks on the way into a duct (12 to 14 rad/s², at most 8); into the canyon from the plain something hits it hard (the line to follow brushed the left foot of the rock gate; it belongs in the middle); `way.carry` 0.45 flies too much of the canyon for you; two bends of the practice roads can now be driven with one tool less than their colour says.
