# The training ground (steps 1 and 2 built, the rest is the plan)

![map](training-map.png)

Title: **Sortie** (the level) and **Training** (warps you here). A desert of red and yellow stone, a small base with an oasis in the middle. You come out of the **warp gate** south of the base and fly wherever you like; nothing has to be done. Flying back into the gate leads home to the title. No dome: the desert goes on to the horizon, and at its edge you are turned round. It may show that Diddy Kong Racing is what it was inspired by (friendly base, lagoon, golden balloons to find), with nothing copied.

- One world, no loading: an exercise begins when you fly through its gate, and is over when you leave its area. The gate shows your best time or score. A crash puts you back at the gate.
- Each place teaches one thing and can be told apart from far away by its shape.
- The ground is what lets you feel speed, height and turning; empty space cannot. So it comes first.

Order:
1. Title with Sortie and Training; desert, base, gate, edge of the world, ground and rocks you can hit, a course of rings, targets, 16 golden balloons. **Built; now get free flight right here.**
   *1b, an F-Zero track, because free flight does not feel right yet: first the feeling in the plane, then the same in three dimensions.* **Built, to be tuned.**
   Order for the feel: **a) on the track; b) perhaps the same freely over open ground (not decided: what would it be for?); c) in the air.** The mission waits until then; its tests need not be run for changes that touch only the track.
2. The canyon, then the ducts: the corridor physics (free flight plus a pull to the middle, damped sides). **Built, to be tuned** (below). The reactor's ducts fly by the same field; the level's corridors can take it over.
3. The exercises: rings, needles, range, drones, dogfight, gun alley, frigate.
4. Looks: layered stone, sand, dust behind you when low, greenery at the base.

It replaces the rings in space. The ground of the way down is a backdrop only; this needs real ground you can hit.

How it is made: `src/sim/mission/terrain.ts` holds the heights and everything solid (`room`: how far to the next solid thing); flight and picture (`src/systems/desert/`) use the same numbers. `ground.ts` places rings and balloons, `training.ts` plays it. `npm run test:training` flies it.

**The ground** starts as a drawn layout (`shape.ts`: gorges, needles, arches, the gate's mountain, the base's plain) and is then worn by weather, once, on the developer's machine. The result is packed into `data.ts` (1.1 MB) and only unpacked in the game (about 0.25 s, in the worker). Three programs, in this order, about a minute together; each is started like this:

    npx esbuild tools/terrain/erode.ts --bundle --platform=node --format=esm --outfile=.cache/erode.mjs && node .cache/erode.mjs

1. `erode.ts`: rain runs together and cuts into the rock, hard layers less than soft ones; frost breaks the edges; rubble slides to its angle of rest; single drops carry sand from steep to flat. Parameters: `TUNE`; the layers: `LAYERS` in `shape.ts`.
2. `rivers.ts` (with `water.ts`): rain and springs make rivers, wide and fast as their water wants; lakes rise until as much is lost as comes in, or until they run over. Where a river goes over an edge its water is followed down, and what it strikes wears away until it drops free. Parameters: `RAIN`, `RIVER`; springs: `SPRINGS` (worked on the ground from the start), `WALL` (young ones in the open walls). No river crosses the base, the way to the gate or the open racing track.
3. `pack.ts`: last cuts (plain, flame trench, bay) and packing.

**The water** in the game (`src/systems/desert/water.ts`, `falls.ts`): 4 draws, 143,000 triangles for all of it. A river's pattern belongs to the drop that carries it, so it is drawn out where the river runs faster. For each fall parcels are followed from the edge down when the desert is built (`falling.ts`): stream, clumps, spray and mist, each braked by the air as its size wants, blown by the wind, thrown back by rock. The graphics card only looks up where a parcel is so many seconds after it left the edge. Parameters: `FALL` (gravity, speeds, wind, splash), `FALL_LOOK`, `WATER_LOOK`. You fly over lakes as over ground (`groundAt`); falls and rivers themselves do not push the ship.

**The base** (`sim/mission/base.ts`, `systems/desert/base.ts`) stands on a flat plain with a flame trench 12 m deep under the rocket. **The warp gate** (`GATE` in `shape.ts`, 60 m in radius) stands in a bay under an overhang of its own mountain, with a trench before it as the way out. Open, it is no picture on a disc but a hole: through it you see the warp itself, by the way you look. It opens when you come near (480 m). There is no bright point in it: that is where you go next, and it comes up with the main menu.

## The corridors: the canyon run and the test stand

Since 2026-12-23 the canyon has no field (`way.canyon` 0): it is flown freely. What is said about its field below holds when that is switched on. The ducts keep theirs.

**The field** (`corridor()` in `src/sim/mission/flight.ts`, settings group "Free flight", `way.*`). In a corridor the ship flies by the very same forces as in the open. The corridor only adds some, and all of them fade in and out, so that you come in and leave as through a funnel:

- **The view looks into a bend before you are in it** (a good half second ahead). The nose counts from the way the corridor leads where you are: let go, and you fly along it, but you slide to the outside. A quarter of a bend is flown for you (`way.carry`), the rest is yours. Steer in early and you cut the corner, which is shorter.
- **A soft pull to the middle** (`way.pull`, at most `way.hold`), almost gone while you steer.
- **A cushion at the sides** (`way.cushion`): the closer you are, the slower you may go towards them. What it has to hold costs speed (`way.rub`), so whoever leans on it is slow.
- **No turning round**: past some 40° off the corridor the nose loses its hold, at 63° it has none, with the brake or without.
- The ship leans into the bends by itself; you add to it. Corridors may climb and drop (`rise`, `climb` in `Way`); those that say nothing of it (the reactor's) stay level.

What was wrong before, in numbers (the same canyon and ducts flown by the same hands with the old field and the new one; "aside": how far from the middle, as a share of the room, 9 tenths of the time; "ordinary": a player who sees everything 0.25 s late):

| | before | now |
|---|---|---|
| canyon, stick left alone | 53.8 s, aside 0.02: carried through as by a pipe, *faster* than who steers (54.4) | 36.6 s, aside 1.02, thrown to the outside; who steers takes 35.7, who cuts the corners 34.8 |
| canyon, with boost | 43.2 s, 61 m/s | 22.4 s, 127 m/s, and it throws you wide |
| canyon, stick held to the side | 55 s: costs next to nothing | 50 to 57 s against 35.7, never more than 32° off the way |
| canyon, the same, braking | creeps along at 19 m/s | 30 m/s, never more than 40° off the way |
| lean in the bends, hands off | 0° | 26° in the canyon, 20 to 24° in the ducts |
| ducts with boost, how suddenly the view starts to turn | 10 to 15 rad/s² | 6 to 7 rad/s² |

(The old field had one speed for all corridors, 48 m/s. The canyon now goes at the speed of free flight, the ducts still at 48.)

**What was taken from others.** *Star Fox 64* (corridor mode): you steer around a fixed way and can neither stop nor turn round; taken: no turning round, a middle you belong to. Not taken: that the way flies you. *Racing games*: a steering aid that adds some of the bend but does not take over, and aims at a point ahead on the line, not at the nearest one; taken: `way.carry`, and the view that looks ahead. *Rogue Squadron's trench* and *Descent*, as far as remembered and not looked up again: the walls themselves are the limit, and in a tube you need the view to lead you; taken: walls stay solid behind the cushion. *Panzer Dragoon* (from memory too): the picture may turn by itself as long as your own aim stays yours; hence the nose is not turned with the view.

**The canyon run** (`canyon.ts`, `course.ts`, picture `rungates.ts`): the great gorge straight north of the base. Lamps on masts lead there from the base, through the stone arch. The clock starts at the **yellow gate** and stops at the **chequered gate** 2.6 km on, where you come out over the test stand. Between them hang 25 doorways of lamps on cables from wall to wall, a light running through them; they hang in the middle of the field. Fly up and out whenever you like: from 48 m over the line the field gets weaker, at 100 m it is gone, and the clock stops. After a crash you are back a little before the place, and the clock runs on. The line was looked for by `tools/terrain/line.ts` in the ground as it is; nothing was cut.

**The test stand** (`ducts.ts`, `course.ts`, picture `stand.ts`): an old place of the base, north-east of it, under a great orange and white fan on a mast. Four ducts begin and end in one long wall. The board over each shows a ship in the hole it will have to pass, and your best time:

| Duct | Looks | Gates | What it trains |
|---|---|---|---|
| 1 | square, pale concrete, light from the roof | 5 upright slits | lying on your side |
| 2 | round steel pipe over hills, warm light | 4 flaps | over and under |
| 3 | six-sided, rust and red lamps | 4 shutters | the brake |
| 4 | eight-sided, dark plates, blue light | slits, flaps and a shutter | all of it, as in a cruiser's reactor |

The gates' holes and the walls go by the reactor's rules (`hole` in `room.ts`; `strike` is a copy, because that file keeps it to itself). One thing differs: a gate draws you in only over the last three metres, otherwise the flaps were passed with hands off. A crash puts you back before the way in. The first gate that asks for a button you have not used here shows it, as in the reactor; on a touch screen the button itself lights up.

**Best times** are kept on the device (`src/core/best.ts`), outside the simulation, so that replays do not depend on them.

`npm run test:ways` flies all of it (`tools/ways.ts`, hands in `tools/hands.ts`). `node tools/spot.mjs name:x,y,z,look° --out=dir` takes a picture anywhere on the training ground and says what it costs to draw.

## Surface mode and the track

Over the road, **D-pad down** (F) attaches the ship to it: it hangs three metres over the surface and runs like an F-Zero glider (`src/sim/mission/glide.ts`). **D-pad up** (R) lets go again, but only outside, between the two gates. Outside it also lets go by itself as soon as you leave the road. It works on the road only, not on open desert.

- The owner calls it **surface mode**. The boost trigger is the pedal: held, you go 150 m/s, with all power in the drives 180, and it costs no boost. Off it the ship slows down and stands still. The brake goes down to 75 (`glide.brake`).
- **B boosts**, in bursts as in F-Zero: hard and at once (`glide.boost` 1.45 times the speed, `glide.kick`, `glide.burst` 1.2 s), and that costs boost. Nothing shoots in surface mode.
- So far it works on the paved roads. Next: the base's strip and yards, later the hangar floor; whatever looks like a street should take the ship.
- With the stick alone it goes where the nose points; how tight depends on the speed. **A drifts**: the nose turns in, the ship slides on, and the drives push where the nose points. Standing still, it turns on the spot.
- The rails throw you back **into the middle third** of the road, straight along it, and take little speed (`glide.throw`): you never hang on the wall. A bump costs **boost** (a light one 4 %, a hard one 30 %; `glide.bump`), never the ship: with none left you drive on without it, and it fills again slowly. The bar under the speed shows it; white is what a bump has just taken. Nothing on the track kills. Off a crest it flies, and falls.
- All of it is in the settings group "Glider". Where the model comes from: the handling of F-Zero X.

The track (`track.ts`, picture in `src/systems/desert/track*.ts` and `cavern*.ts`) is a net of roads. From the valley only the **approach** can be seen. It leads straight into **gate A** in the eastern cliff. **Gate B**, where a lap comes out, is behind the ridge: from there a bend leads round to A again, or you go up and leave. Whoever leans in hard (A) can turn off the approach into B and drive everything backwards. With the stick alone it cannot be done, so it does not happen by accident.

Before gate A it tells you two things, one after the other: attach to the road; then all power into the drives. Then the gate opens. Behind it a tunnel leads down into one huge cave. The **main road** (5 km) goes almost straight through and up again to B. In the cave three roads fork off, each under a screen that shows what it is for. Each comes round and **jumps back onto the main road before the first fork**, so you can take it again and again, or another, or go straight on.

| Road | What you practise | Bends |
|---|---|---|
| 1, left | the stick alone | five blue ones of 230 to 260 m |
| 2, right | the air brake (A) | three blue, four red of 70 to 130 m |
| 3, left | the air brake, then brake and A together | four blue, one red of 90 m, four black of 40 m, 147° |

All three are 66 m wide; how they were made and how hard each bend is: `docs/TRACKS.md`, "The game's own loops".

**The colours are those of ski slopes**, and they hold for every bend there will ever be: **blue** the stick, **red** the air brake (A) as well, **black** the brake, or both (the screen before the bend says which). The harder the bend, the higher its outer edge. Each is a tier, and how well you come in is worth one of them:

- on the best line, or within about 5 % of it, **one tier less** is enough;
- on an ordinary line, straight in through the middle, it takes **what the colour says**;
- deep in the wrong third it takes **one tier more**.

`npm run test:training` drives every bend this way (`tools/ladder.ts`). The middle holds for every single one. How much a perfect line saves and the wrong third costs differs a little from bend to bend, with what lies before it, and is checked for each tier as a whole. Short, sharp bends make this possible: in a long one the line is worth nothing. A tight bend comes and goes softly (`EASE` in `track.ts`).

On the three practice roads, and only there, **the way you are going is drawn ahead of the ship** (`foresee` in `glide.ts`, `trackaim.ts`): green where it stays on the road, amber with a cross where it meets the rail. Press A and you see it tighten.

**Where one road runs over another, the upper one is a steel grating** (the owner's idea, after F-Zero GX): from above you see the road and the ship below you, from below what drives over you. `grated(s)` in `trackroad.ts` finds these places by itself; `DEEP` there adds straights high over the cave's floor. The holes are cut in the shader, evenly filtered, so they turn into a veil far off and at speed and never flicker. Paint, arrows and lamps lie on solid plate: a bend reads the same on either kind of road. Under it hang lamps for the road below.

Numbers: one `s` for all roads, each has its own ten thousand (`RIBBON`). `bit(s)` is a place on any of them, `SPLITS` the forks, `along(x, z)` the way back from a place to a number.

### What a track is made of

Four kinds of bend: one you just take; one where you let go of the trigger; one where you brake; one where you lean in (what the air brakes are in F-Zero GX). How tight each may be on the practice roads is in the table above; a new one is measured with `tools/ladder.ts` before it gets its colour.

They come one at a time, the easy ones first. The further on, the more of them and the less time between them, until everything has been needed once; from then on they are mixed. It is never everything all the time: in between it goes straight for a while, you breathe, and there something beautiful or strange stands beside the road. Then the hard part comes back.

Later:
- **A track designer** (a page to draw one, drive it at once, and see for every bend which kind it is): `docs/TRACKS.md`.
- **Loops, corkscrews, roads up a wall**: the glider then needs the road's own up instead of the world's.
- **Other countries to go through**: a lush valley, a crystal cave, the far side of a mountain.
- **The same thing in the mission**: attach to the ground, all power into the drives, and a stretch like this begins.
- **A screenshot mode**: paused, without the menu over the picture.
- **On wheels through a building** (a mission, not now): the ship puts out its wheels and drives through halls and corridors. This would be what free driving on the ground is for. The wings have to become shorter for it, which probably makes sense in general.
- **One place under the earth where everything ends up**: caves you explore and tracks alike lead down into the same huge cavern, with glowing fungus as high as houses and a decayed old base in it. A wink at the one everybody knows from Skyrim (Blackreach); built from shapes of our own.
