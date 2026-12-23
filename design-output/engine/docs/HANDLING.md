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

- **Jet** is the standard since 2026-12-23 (the owner: "the jet handling feels probably best"); its numbers are the ones in the code.
- **Crosshair**: the stick moves the crosshair, up to the edge of the picture; the ship turns after it, and you see it from the side. Good for shooting.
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
| 4 | the canyon's line goes through the middle of the rock gate, not past its left foot; the ducts' field comes on softly also for somebody who comes in at a slant (it jumped from 0 to 0.45) | corridor 4.8 → 2.9 | kept: a fault of the map, no jolt any more (7544 → 90 m/s²) |
| 5 | the view may be swung round only so hard (`fly.soft`, 5.5 rad/s²), sideways and up and down | way in: 14 → 5.5 rad/s² | kept: it is as soon there as before, only without the kick |
| 6 | let go, the lift is gone at once and the nose swings back by itself (`fly.let`); before, the ship turned on until the nose was back | open 3D 2.8 → 2.4 | kept: the greatest step of all |
| 7 | the nose goes no further off its way than 30° (`fly.off`; the guns' joints and the lead of the way over the view do the rest) | nose off 42° → 30° | kept, but not in corridors: there the view runs ahead, and it cost control (2.9 → 4.4) |
| 8 | the stick says how fast it turns, whatever the view does (`fly.own`) | open 3D 2.4 → 2.2, then nothing | off here (0): the search turned it down as soon as the view was quicker. The Jet uses it |
| 9 | in wide corridors it turns along less by itself (`way.loose`) | canyon 35.7 → 44 s | not kept: everybody swings from wall to wall |
| 10 | `way.carry` 0.45 → 0.15, the view looks into a bend later (`way.view` 8 → 3.5), a hard turn costs by its square and a soft one next to nothing (`fly.hard`) | hands off 36 s and wide, steered 34.9 s, cut 34.0 s; boosting 21.0 and 20.9 s | kept: the canyon no longer flies itself. With boost steering well pays, but only just |
| 11 | `glide.turn` 1.15 → 1.12, `glide.quick` 16 → 19, `glide.nose` 0.45 | open 2D 1.9 → 1.7 | kept: the colours are true again. 1.12 alone sat on a cliff (slalom 2.4 × the ideal; below 1.10 it still falls off), quicker into the turn made up for it |
| 12 | the corridor's pull to the middle stays while the hand is light (`way.firm`), and is harder | duct 1.6 → 0.95 m off | kept |
| 13 | it levels out only when the hand is off the stick, sideways too | climbing to a new direction 1.9 → 1.0 × the ideal | kept: before, it sank away under somebody who held it with small corrections |
| 14 | on its side (A) it turns harder by 1.4 (`fly.edge`) and pays for it | A against without 1.2 → 1.5 × | kept: the hard turn of Ace Combat |
| 15 | the nose off its way wastes less thrust | nothing | not kept |
| 16 | turning costs less in a corridor than outside, so that steering well pays more with boost | nothing sure | not kept |
| 17 | in a narrow corridor the view looks into the bend twice as soon (`way.near`) | corridor 1.7 → 1.55 | there, but off (1): over 11 flights of the level the pilot lost 10 ships with it and 6 without; not sure, but a small gain is not worth that |
| 18 | on the ground too the view may be swung round only so hard (`glide.soft`, 3.5 rad/s²) | track 1.35 → 1.2 | kept: steering is as before, the view is calmer |
| – | the judge: "forgiving" is now against the ideal machine; before, it asked for more than that can do | | |

What the search does if one lets it: it makes the ship turn slower (48°/s), because what turns slowly is easy to fly. So `fly.jets` begins at 68 (`tune.ts`): it is a fighter. And `guard.ts` keeps it from flying the canyon for you.

Limits of `test:training` that were changed: "at first it flies straight on" (it may have come half as far after 0.2 s as something without a mass; before 1.7°, which asked for more delay than the marks allow); "let go, it levels out" is looked at after 6.5 s, not 4.5 (it waits on purpose); the ship scrapes along the rail for 16 s, not 12, until its boost is gone (it turns a little less, and so meets the rail less often; in 12 s there was 0.01 of it left).

Checked after 3 with the older tests, which know nothing of these marks: the level is won (704 s, no ship lost). Still to be mended: the view kicks on the way into a duct (12 to 14 rad/s², at most 8); into the canyon from the plain something hits it hard (the line to follow brushed the left foot of the rock gate; it belongs in the middle); `way.carry` 0.45 flies too much of the canyon for you; two bends of the practice roads can now be driven with one tool less than their colour says.

### 2026-12-23, the owner's round with the Jet

- **The brake turns tight** in free flight (`fly.tight` 3, `fly.bite` 80, `fly.brake` 15): a circle of 16 m instead of 79, an about-turn in 2 s instead of 3.9.
- **Corridors take hold later**: none in the canyon (`way.canyon` 0; flown freely, at full speed one has to brake for its bends), the ducts from 110 m at 80 m/s (`way.catch`, was 190). It counts in time: whoever comes faster is taken hold of from further off, up to 1.9 times. Fixed at 110 m, somebody at 150 m/s hit the frame.
- **The picture is steadied** (`fly.steady` 0.4 s, `steady()`): a low pass over the lean of the horizon and the look aside. Flicked left and right, the horizon goes 10° instead of 23. The ship and the crosshair are as quick as ever. `npm run handling:eye` prints what the picture does.
- **A drifts**, in the air and on the road. The nose swings out (`fly.swing` 45°), the way follows it slowly (`fly.drift`), the drives push where the nose points; let go, the way comes to the nose (`fly.catch`). On the road: `glide.drift`, `glide.keep` (how much speed it keeps). Clouds stand over the wings, by how far it slides.
- **The same speed everywhere outside**: 150 m/s in the air (`fly.cruise`, was 80) and on the road (`glide.cruise`, was 125). All forces of the flight grow with it, so it turns as many degrees a second in a wider bend. In close quarters (level, mine, bosses) it is `fly.room` 80, as before.
- **Surface mode**: see TRAINING.md.

Marks now: 3.1 / 1.5 / 1.8 / 2.6. The track fell from 1.2 because A slides: the judge's hands take A in tight bends and are carried wide. With `glide.drift` and `glide.keep` at 0 it is 1.2 again. That is what was asked for, not a fault to tune away.

The judge was changed for the new speed: the gates of the slalom in the air stand as far aside as the speed asks for (the same weave at any speed), the canyon's time is counted as at 80 m/s, the way into the canyon only counts when it has a field, and the hands come to the ducts from above a ridge they do not see. Following something is off by 0.110 rad at 80 and at 150 m/s: the flight itself did not get worse.
