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

## How a track is rated

Everything is driven with the game's own physics (`glide.ts`) by `src/sim/mission/driver.ts`; no agent, no guess about the ship. The driver knows the road and plans two moves ("right now, and left in a moment"). What makes it a person: it sees its own mistakes only after 200 to 300 ms, needs 120 to 250 ms to bring the stick across, and is off by some per cent.

1. **Colour**: the least that gets a good, not a perfect, driver round the bend by itself, coming in the middle, in three of four tries. Blue: the stick. Red: A too. Black: the brake, or brake and A. This fits the bends of the game as the owner knows them (70 m 67° red, 230 to 260 m blue, 47 m 88° and 30 m 100° black), and the rule that a perfect line saves one tool: the driver without human limits needs one less.
2. **Time to act**: ms from when the hands are free after the bend before to the last moment to act.
3. **How often it is hit**: by a good and an ordinary driver, on the road, and by itself.

For a road 32 m wide, colour by radius and angle:

| Radius | 30–45° | 60° | 75° | 90° | 120° | 150° |
|---|---|---|---|---|---|---|
| 20–50 m | stick | stick | A | both | both | both |
| 60 m | stick | A | A | brake | both | both |
| 70 m | stick | A | A | A | brake | both |
| 80 m | stick | A | A | A | brake | brake |
| 90 m | stick | stick | A | brake | brake | brake |
| 100 m | stick | stick | A | A | A | brake |
| 110–160 m | stick | stick | A | A | A | A |

(8 tries each: a step up or down at the edges is chance.) From about 200 m the stick is enough. A short sharp bend is cut straight through.

What is wrong with a bend, in words on the map:

- **Impossible**: not even the driver without human limits gets round, by itself or on this road.
- **Its colour lies**: here it needs more than its colour says.
- **Too close**: a red or black bend to the other side with less than 1 s to act (`HURRY`). On loop 2 the workshop finds two, with 0.6 and 0.9 s: the ones the owner had found "basically impossible".
- **Unfair / tight**: hit much more often here than by itself.

**Corrected**: the first version said that two opposite red bends under 0.6 s apart are physically impossible. That was a weakness of the first simulated driver, which could think of only one move. With two moves even 40 m between them can be driven. So the limit is a human one, and 1 s is taken from one player's experience.

**Assumed, not measured**: how imprecise people are, and the 1 s. Each lap in the workshop is kept (place, stick, tools and speed, 20 times a second; which bends were hit), to set both.

## How wide a road is

The question came from the owner (2026-12-23): are our roads too narrow, compared with F-Zero?

| | Width | In vehicles | Time to cross it at speed |
|---|---|---|---|
| our loops 1–3 | 32 m | 7 | 0.18 s |
| our main track | 46–60 m | 10–13 | 0.26–0.33 s |
| F-Zero X, what its course editor starts with | 520 units, about 52 m | 11 | 0.19 s at 1000 km/h |
| F-Zero X, least and most its editor allows | 100 to 2000 units | 2 to 43 | |
| Formula 1 | 12 to 15 m | 6 to 7.5 | 0.13 s at 336 km/h |

F-Zero X from its decompiled code (github.com/inspectredc/fzerox); vehicle there: 46 units, the distance at which two collide; metres are worked out from the speed it shows. No numbers were found for F-Zero GX, WipEout, Mario Kart or Redout, nor what F-Zero X's real courses use, and no rule for width by speed. Computer drivers in F-Zero X treat a road under 4 vehicles as a special case: that is where narrow begins to be a hazard.

Calculated for our loops (hits per bend of 100, ordinary driver, 10 tries each):

| | 32 m | 52 m |
|---|---|---|
| loop 2, all nine bends | 26 on average | 18 |
| loop 3, all eight | 28 | 6 |

and at 52 m nearly every bend is one colour easier: all of loop 2 becomes blue. So a wider road needs sharper or longer bends to stay red. For the feel: normal road about 50 m, narrow (18 to 25 m) only as a hazard, short and seen early.

## The workshop

`npm run workshop` builds it into `.cache/workshop`; `npm run test:workshop` uses it as a person would. Code: `workshop.html`, `tools/workshop/` (map, rating in background threads, drive, storage), `src/sim/mission/draft.ts` (a drawn track laid in place of a practice road), `driver.ts` (who drives it).

- **Draw**: bends and straights as a list and as a map; pull the green dot at the end of a stretch; undo; close to a ring. The text below the list is what `split()` in `track.ts` takes (width and ground are not yet known there).
- **Rate**: colours first, then the drivers, in the background.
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
