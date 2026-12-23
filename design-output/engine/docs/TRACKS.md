# Tracks: how hard they are, a workshop to draw them, and the way from 2D to 3D

Status: an idea of the owner (2026-12-23), researched, with a first proof that the numbers can be computed. The workshop is not built yet.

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

## What can be computed already

With the game's own physics (`glide.ts`), no agent, no guess about the ship:

- `MAP=20,10,60 node .cache/rate.mjs` (`tools/ratemap.ts`): **radius and angle in, colour out**, for a road 32 m wide, straight in through the middle at full power:

| Radius | 30–60° | 75° | 90° | 120° | 150° |
|---|---|---|---|---|---|
| 20 m | stick | stick | brake | both | impossible |
| 30 m | stick | A | brake | both | impossible |
| 40 m | stick | A | brake | both | both |
| 50 m | stick | A | brake | brake | both |
| 60–70 m | stick | A | A | brake | brake |
| 80 m | stick | A | A | A | brake |
| 90–100 m | stick | A | A | A | A |
| 110–120 m | stick | stick | A | A | A |
| 140 m | stick | stick | stick | A | A |
| from 160 m | stick | stick | stick | stick | stick |

  So the radius alone says little: a short sharp bend is cut straight through. The steps in between (62 to 75°) decide between blue and red.
- `ROAD=2 node .cache/rate.mjs` (`tools/rate.ts`): for every bend of a road the **last moment** to act (ms), how **rough** the stick may be, and how much turning is to **spare**.
- `LAP=2 node .cache/ratelap.mjs` (`tools/ratelap.ts`): drives the **whole road** many times as people would. The driver knows the road, but sees its own mistakes only after 200 to 350 ms, needs 120 to 250 ms to bring the stick across, and is off by some per cent. Each bend is compared with the same bend alone. This finds what no single bend shows: **two that are too close together**.
- `PAIR=70,-67,70,67` the same for two bends with ever less between them.

First finding, which the owner had felt while driving: the red right-hander on loop 2, 160 m after a red left-hander. By itself a good driver never misses it; on the road every second time, and one of two lines fails even without any human limits. What two opposite red bends need between them (from the end of one to the beginning of the next, at about 165 m/s):

| Between them | without human limits | good | ordinary | beginner |
|---|---|---|---|---|
| 56 m, 340 ms | 100 % miss | 85 | 90 | 90 |
| 86 m, 520 ms | 100 | 80 | 85 | 85 |
| 116 m, 700 ms | 0 | 55 | 55 | 70 |
| 146 m, 885 ms | 0 | 25 | 50 | 55 |
| 176 m, 1070 ms and more | 0 | 15–30 | 30–50 | 55–70 |

So: **under about 0.6 s impossible, under about 0.9 s unfair, from about 1 s on the bend is only as hard as it is itself.** With 20 runs each these are good to some ten per cent.

**What is assumed, not measured**: how imprecise a good, ordinary or beginning player is. The order of things and the impossible cases do not depend on it; the percentages do. Real drives, recorded in the workshop, will set it.

## The rating

For every bend three numbers and a colour, and for the track a curve of them over its length:

1. **Colour**: what it needs, straight through the middle (blue, red, black).
2. **Time**: ms from when your hands are free after the last bend to the last moment to act. Under what a hand needs: an error, not a difficulty.
3. **Forgiveness**: how many of a hundred tries an ordinary player gets through.

A track is **broken** where the driver without human limits fails; **unfair** where a bend is much harder on the road than by itself; otherwise as hard as its numbers. Modifiers are numbers of the same physics for a stretch: ice (less grip, `glide.hold`, `glide.edge`), gravel (more drag, less turning), a boost plate, a narrower road. The rating then follows by itself.

## The workshop

A page of its own, primitive on purpose: flat colours, no landscape. In this order:

1. **Draw**: bends and straights as a list and as a map from above; drag a bend, see its radius and angle. The same pieces the game uses (`Piece` in `track.ts`), so that a finished track is copied over as it is.
2. **Rate**: the colours at once from the map above; the drive with human limits a moment later, in the background. Broken places red on the map, with the reason in words.
3. **Drive**: the same ship, the same physics, the drawn curve ahead. It records where you hit something: that sets the skill of the model.
4. **Difficulty over the length**: draw the curve you want, see the one you have; then let it search for a track that fits.
5. **Ice, gravel, boost, width.** Then heights, jumps, loops.

## From the plane to the air

The ship keeps three numbers: how far along, how far to the side, how high. The first two are the glider as it is. The height is moved directly and quickly by the stick's other axis, and the road is drawn at the height where you are. So a bend in a corridor has the same colour as on the road.

What has to be found out:
- **Two things on one stick**: up and to the side at once. Obstacles that ask for both must be rated together, not one after the other.
- **"At once" still takes time**: from the floor to the ceiling is a number in ms like the flick of the stick.
- **Bends upwards**: the road tips with the corridor, height is measured from the road. Sharp ones need a radius like the others.
- **Open space has no road.** There the plane lies where you head. That is what the open hall is for: the glider without edges, and only then the height.
