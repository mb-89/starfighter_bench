# Tracks: how hard they are, a workshop to draw them, and the way from 2D to 3D

Status: the workshop is built (2026-12-23): draw, rate, drive, with width, ice, gravel and boost. Still open: a wanted difficulty over the length and the search for a track that fits it; heights, jumps, loops.

## The idea

1. **Rate a track by calculation, not by opinion.** For every bend: which kind it is, how much time there is to react (ms), and how much you may get wrong and still come through.
2. **Choose the difficulty over the length of the track**, and change it with ice, gravel and the like.
3. **Draw and drive tracks in a workshop of their own**, primitive, without the game. Only a track that is right there is built into the game and made beautiful.
4. **A 3D corridor is a 2D track whose height you can change at once.** The track is projected into the corridor and the ship always runs on it. So: the feeling in the plane first (track, then an open hall or cave where flying is not allowed), then the same in three dimensions.

## What others do

- **Roads**: the radius follows from the design speed. More useful to us is *design consistency* (Lamm): rate the step from one element to the next, by how much the speed drops: up to 10 km/h good, to 20 fair, over that poor. And time to perceive and react is part of the standard: 2.5 s (1.5 + 1.0), which most drivers manage without expecting anything. Rally pace notes grade bends 1 to 6.
- **Games**: no studio was found that says it works by road standards. Found instead: a system that lays out tracks to follow a wanted difficulty curve and scores bends by the change of speed on the racing line (Chen et al., ACE 2012); a thesis that finds the hard sections of tracks, once from the physics, once learned (Utrecht, 2015; only its summary could be read); NetEase lets trained drivers run a track to see which corners are too easy or too severe (GDC 2022).
- **Human error in other action games**: a machine that plans well, whose timing is then disturbed at random; more spread is a weaker player (Isaksen et al., 2015). That is the method used below.
- **2D in 3D**: NiGHTS into Dreams is played on a flat course that winds through a 3D world. In aviation it is everyday: a tunnel drawn in the sky with a predictor of where you will be; for a helicopter 4 to 7 s ahead worked best (NASA TP-1736). Ours looks 1.7 s ahead.

## The metric

Asked for by the owner (2026-12-23): difficulty as reaction time and inputs per second; then fix what the player is to do and how hard it is, and let the shape of the track follow. Three measures, `src/sim/mission/metric.ts`, all with the game's own physics (`glide.ts`):

1. **Time** (first time on a track). A bend is two inputs, turning in and letting go. Each has a window: so long may it come too early or too late before a rail is hit whatever one does, on the way round or on the way out (who comes out too wide meets the outer rail some 70 m after the bend). A person needs `LIMIT` = 0.24 s. (In three recorded drives the owner lets go 0 to 0.2 s after a bend is over.)
2. **Inputs a second** (always; knowing the track does not help): the stick to the other side is 2, each button that changes is 1, divided by the time from the bend before to the last moment to turn in. `BUSY` = 3 a second. The two places on loop 2 the owner found "basically impossible" ask 2 in 0.6 s and 3 in 0.9 s, 3.3 a second both.
3. **Stick on the best line** (known by heart): how far it is over from the outer edge over the inner one to the outer one. Low is calm hands, which is the fun of it.

**Colour**: the least tool with which both windows are long enough. Blue the stick, red A too, black the brake, or brake and A. **How hard** a bend is: `LIMIT` / window or inputs / `BUSY`, whichever is more; 100 % is the most a person can do.

**Over the length of a track** two sums rise and fall (the owner's idea; `moods`). *Strain* rises while it is more than 50 % hard and cools down while it is easy; over 1 it was too much for too long. *Boredom* rises while nothing happens and no strain is left to cool down; over 1 it is boring. So a straight after a hard part is a rest, and the same straight after nothing is punished. A ring counts as on the second lap.

**Difficulty of a track**, 0 to 100 (`overall`): 45 parts its hardest bends, 30 the most strain, 25 the strain over all of it. The harder a track is to be, the more strain it may let add up before a rest (`allowed`). Nine tracks made to try it: ordered easy 22 to 32, medium 43 to 44, hard 70 to 89. Over 100: it asks for something nobody can do.

**What a track is to be** (the owner's rule, 2026-12-23): "you should be able to have your first run of a track without crashing into every turn, and then you get better, and at the end somebody who's really good at it … should be able to boost a lot and still get through". So a track is looked at in three stages, by test drivers over whole laps: *first run*, how many of its bends an ordinary driver hits (more than a third is too many, `FIRST_RUN`, a guess); *known by heart*, how many a good one hits; *expert*, through how many somebody comes who boosts all the way round (with boost that never runs out: the most there is to gain). A place that has to be learned may be there and is only marked. Wrong is what cannot be driven at all, and more inputs than hands can do, for knowing the track does not help with that. The three to begin with: easy 0 of 12, 0, 12 of 12; medium 2 of 18, 0, 18 of 18; hard 4 of 19, 1, 12 of 19.

Colour by width, with an A that slows (road in metres; s stick, A, b brake, B both, - too little time whatever one uses):

| | 18 | 22 | 26 | 30 | 36 | 42 | 50 | 58 | 66 | 80 |
|---|---|---|---|---|---|---|---|---|---|---|
| 300 m 40° | b | b | b | A | s | s | s | s | s | s |
| 200 m 60° | - | b | b | b | A | A | s | s | s | s |
| 100 m 80° | - | - | B | b | b | b | A | A | s | s |
| 120 m 120° | - | - | B | b | b | A | A | A | A | A |
| 70 m 90° | - | - | - | B | B | b | A | A | A | A |

So a road may be narrow, or its bend hard, but not both.

## Control models

What the buttons do decides what a person can do, and with that how hard a bend is: a track is built for one control model and has other colours with another. `src/sim/mission/models.ts` lists them, each a few numbers of the glider; a track names its own, and the workshop has a menu for it.

- **A turns harder and slows** (new tracks): pressed, steering or not, A slows the ship from about 180 to 150 m/s (`glide.air` 0.3 of the way to the brake's speed, with 0.6 of its force); with the stick over it turns twice as hard. Why: with an A that only turns harder there was hardly any red. A turned tighter but bought no time, so a blue bend that got narrower went straight to black. What buys time is being slower *before* the bend; slowing only on the way round helped the letting go, not the turning in. Tried: 0.15 changes little, 0.3 gives red a band of its own between blue and black, 0.45 a wider one.
- **A drifts** (the game since 2026-12-23): it turns in as hard and slides on; what bends ask for was worked out anew with it (`npm run bends`). The boost trigger is the pedal, B boosts.
- **A only turns harder** (the game, until its loops were made anew on 2026-12-23).

**Diddy Kong Racing** (asked by the owner: air and ground on the same tracks). What can be read: each track allows certain vehicles and has one it is made for, used in the adventure and in trophy races; elsewhere one may choose any the track allows; the choice changes which ways are open. By one summary, not checked track by track, about half of the 20 tracks allow all three (car, hovercraft, plane), and three only the hovercraft. No word by its makers on how the tracks were fitted was found. Sources: [Mario Wiki](https://www.mariowiki.com/Diddy_Kong_Racing), [Wikipedia](https://en.wikipedia.org/wiki/Diddy_Kong_Racing), [Time Extension](https://www.timeextension.com/features/the-making-of-diddy-kong-racing-the-game-that-overtook-mario-kart).

**Assumed**: `LIMIT`, `BUSY`, and how fast strain and boredom rise and fall come from one player and few drives.

## Made to order

`src/sim/mission/maker.ts`. `order`: the tool and how hard are fixed, and one of radius, angle and width is searched for. `course`: a whole track from seconds, how hard at first and at the end, width, tools, narrow places; rests come where strain has added up, and of several tries the least boring one is taken; it is always a ring (the owner: all tracks loop unless there is a good reason not to) and does not run over itself. It wanders along a big circle, so that the way home is short. The bends come from a catalogue (`bends.ts`, `npm run bends`, after every change to the handling; `test:workshop` says when it is old; until then they are worked out on the spot, which takes half a minute).

## Test drivers

`src/sim/mission/driver.ts` checks what comes out. The driver knows the road and plans two moves. What makes it a person: it sees its own mistakes only after 200 to 300 ms, needs 120 to 250 ms to bring the stick across, and is off by some per cent (assumed). In words on the map:

- **Too little time**: no tool leaves enough time.
- **Too close / needs A here**: coming out of the bend before, its colour is not enough.
- **Too much at once**: more than 3 inputs a second.
- **To learn / tight**: hit much more often here than by itself. Allowed: one gets to know it.

(Corrected earlier: two opposite reds under 0.6 s apart are not physically impossible; the limit is a human one.)

## How wide a road is

The owner: the ship looks a third as wide as the road, and 7 ships would be right. True: it floats over the road near the camera. On the screen 32 m look 3.4 ships wide, 52 m 5.5, **66 m 7** (hull 4.8 m, but 9.4 m of road are hidden by it). So the usual road is to be 66 m; the first answer, 52 m, was reckoned with the hull. Narrow places are a hazard and need an easy bend. From one width to the next always in a soft curve (`widths` in `draft.ts`), on the straight, longer the more it changes.

For comparison, F-Zero X (decompiled, github.com/inspectredc/fzerox): its course editor starts with 520 units, about 52 m, 11 vehicles; it allows 2 to 43. Formula 1: 12 to 15 m. Nothing was found for F-Zero GX, WipEout, Mario Kart or Redout.

## The game's own loops

Made anew on 2026-12-23 with this metric, 66 m wide, for the control model "A turns harder and slows", which the game has now, too. In the hall, where the roads fork and come down, the main track is 88 m wide; in its two tunnels it stays at 52 m, with easy bends only.

| loop | bends, and how hard (1: as much as a person can do) |
|---|---|
| stick | blue 260/70° 0.46, 260/90° 0.45, 230/60° 0.53, 240/150° 0.73, 230/90° 0.53 |
| air brake | blue 230/135° 0.53, **red** 130/115° 0.53, 90/83° 0.65, blue 250/85° 0.48, **red** 90/90° 0.73, 70/80° 0.80, blue 260/88° 0.46 |
| brake | blue 240/65° 0.51, red 90/90° 0.65, blue 250/45° 0.46, **black** 40/147° twice 0.55, blue 250/35°, **black** 40/147° twice 0.55, blue 200/85° 0.60 |

What came out on the way:
- **On a road this wide no bend asks for the brake alone.** The A that slows does what the brake alone would do. So the steps are: stick, A, A and brake; black means both.
- **The rule of the colours holds, by a search through all that the hands can do** (`possible` in `tools/ladder.ts`): on the best line a red bend can be driven without A, with 22 to 44 % of the steering to spare; a black one with A alone, with about 15 %; with the stick alone never. Coming in on the wrong third, one step more always does.
- **Wide roads bank less** (0.62 rad up to 36 m, 0.46 at 66 m): or the outer edge lies 37 m higher than the inner one and is a ramp. And the rail takes the upward speed out of the ship as well.
- The shapes were searched for: random at first, then improved step by step, until clear of themselves, of each other and of the main track. The cave's halls, arches, lakes and the slit were then laid round them (`cavernspace.ts`); there are 12 m and more to the rock everywhere.
- `npm run test:training` checks every bend: its colour against the metric, and the ladder. `ROAD=1|2|3` for one loop, `TRACK=1` without the rest.

## Rogue Squadron's flight, for a model to try

Researched 2026-12-23. N64 (from a recompilation project's port of the code, not checked against the original): velocity follows the nose exactly, no slip; the stick turns and banks at once, 83°/s at first, and the bank keeps growing while it is held, which pulls the turn ever tighter; let go, and turning stops at once; pitch stays where it points; speeds brake 0.86, cruise 1, boost 1.43, wings closed 2.14. Rogue Leader (measured by a modder): a fixed 72°/s sideways, 58°/s up and down, bank only about 15°. Sources: github.com/MikeSemicolonD/RogueSquadron64Recomp, github.com/lokus77/RedTwoVR, github.com/Ma77i7yahu/rogue-squadron-pc-fixes. Nothing found: speeds and roll of Rogue Leader, anything on Rebel Strike, camera, what happens at walls.

## The workshop

`npm run workshop` builds it into `.cache/workshop`; `npm run test:workshop` uses it as a person would. Code: `workshop.html`, `tools/workshop/` (map, rating in background threads, drive, storage), `src/sim/mission/draft.ts` (a drawn track laid in place of a practice road), `driver.ts` (who drives it).

- **Draw**: bends and straights as a list and as a map; pull the green dot at the end of a stretch; undo; close to a ring. The text below the list is what `split()` in `track.ts` takes (width and ground are not yet known there).
- **Rate**: colours and how hard first, then the drivers, in the background; the lines of strain and boredom.
- **To order**: a bend ("Make it to order") or a whole track ("Make a track to order").
- **Change a loop**: what you change stays as you set it; two straights elsewhere, or another bend, give way so that it still comes round.
- **Drive**: the same ship, physics, camera and controls, the curve ahead.
- **Ground**: ice (half the grip), gravel (slow), boost: numbers in `SOILS`, `track.ts`, first guesses.

From the command line: `npm run rate` with `LAP=2` (a loop of the game), `PAIR=70,-67,70,67` (two bends with ever less between them), `MAP=20,10,160` (the table).

## From the plane to the air

The ship keeps three numbers: how far along, how far to the side, how high. The first two are the glider as it is. The height is moved by the stick's other axis: everything that moves the ship up or down today will move the road under it, and the ship goes with the road. So a bend in a corridor has the same colour as on the road.

What has to be found out:
- **Up and to the side at the same moment** is no question of control: forward and back mean nothing on the flat track, so that axis is free. Pushed forward the track sinks, pulled back it rises, a dash up or down moves it at once, and the ship stays on it (owner, 2026-12-23). It is a question of rating: a bend and a climb together are harder than one after the other, and have to be driven together to be measured.
- **"At once" still takes time**: from the floor to the ceiling is a number in ms like the flick of the stick.
- **Bends upwards**: the road tips with the corridor, height is measured from the road. Sharp ones need a radius like the others.
- **Open space has no road.** There the plane lies where you head. That is what the open hall is for: the glider without edges, and only then the height.
