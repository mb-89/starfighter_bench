# The training ground (step 1 built, the rest is the plan)

![map](training-map.png)

Title: **Sortie** (the level) and **Training** (warps you here). A desert of red and yellow stone, a small base with an oasis in the middle. You come out of the **warp gate** south of the base and fly wherever you like; nothing has to be done. Flying back into the gate leads home to the title. No dome: the desert goes on to the horizon, and at its edge you are turned round. It may show that Diddy Kong Racing is what it was inspired by (friendly base, lagoon, golden balloons to find), with nothing copied.

- One world, no loading: an exercise begins when you fly through its gate, and is over when you leave its area. The gate shows your best time or score. A crash puts you back at the gate.
- Each place teaches one thing and can be told apart from far away by its shape.
- The ground is what lets you feel speed, height and turning; empty space cannot. So it comes first.

Order:
1. Title with Sortie and Training; desert, base, gate, edge of the world, ground and rocks you can hit, a course of rings, targets, 16 golden balloons. **Built; now get free flight right here.** (The canyon is there to fly through already, still without corridor physics.)
   *1b, an F-Zero track, because free flight does not feel right yet: first the feeling in the plane, then the same in three dimensions.* **Built, to be tuned.**
2. The canyon, then the ducts: the corridor physics (free flight plus a pull to the middle, damped sides). **Get that right here**, then the reactor's ducts and the level's corridors take it over.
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

**The base** (`sim/mission/base.ts`, `systems/desert/base.ts`) stands on a flat plain with a flame trench 12 m deep under the rocket. **The warp gate** (`GATE` in `shape.ts`, 60 m in radius) stands in a bay under an overhang of its own mountain, with a trench before it as the way out.

## The glider and the track

Close to the ground, **D-pad down** (F) attaches the ship to it: it hangs three metres over whatever is there and runs like an F-Zero glider (`src/sim/mission/glide.ts`). The same button lets go again. It works on any open ground.

- You are always pushed on: 125 m/s, with all power in the drives 180, on the trigger 1.3 times that. The brake goes down to 60.
- It goes exactly where the nose points, as long as the bend takes no more than the grip holds (200 m/s²). Faster than that on the trigger, it breaks loose and slides, turning more, until it has caught itself or you let go. Leaning (A) turns 1.4 times as hard and holds more, and costs speed.
- The rails throw you back and take little. Nothing on the track kills. Off a crest it flies, and falls.
- All of it is in the settings group "Glider". Where the model comes from: the handling of F-Zero X (grip with a limit, a lower one once it slides, no build-up of the turn, rails that keep nearly all speed).

The track (`track.ts`, 5 km, picture in `src/systems/desert/track*.ts`) has **two gates**. The approach is the straight east of the base, flown eastwards. It tells you two things, one after the other: attach to the ground; then all power into the drives. Then gate A opens, a tunnel in the mountain: down through a cave with a great hall, over a plain, through a second tunnel, along the slit canyon over its lake and up again to gate B, which stands to the side of the approach. The clock runs from gate to gate. Between the gates it lies open: go round again, or leave. On the track itself you stay attached. It can be driven the other way round, too: in through B, out through A, with a best time of its own.

### What a track is made of

Four kinds of bend: one you just take; one where you let go of the trigger; one where you brake; one where you lean in (what the air brakes are in F-Zero GX). At the speed of full power on the trigger that is a radius over about 260 m, over 180 m, under 100 m, and 110 to 180 m.

They come one at a time, the easy ones first. The further on, the more of them and the less time between them, until everything has been needed once; from then on they are mixed. It is never everything all the time: in between it goes straight for a while, you breathe, and there something beautiful or strange stands beside the road. Then the hard part comes back.

Later:
- **A track designer** (a page to draw one, drive it at once, and see for every bend which kind it is).
- **Loops, corkscrews, roads up a wall**: the glider then needs the road's own up instead of the world's.
- **Other countries to go through**: a lush valley, a crystal cave, the far side of a mountain.
- **The same thing in the mission**: attach to the ground, all power into the drives, and a stretch like this begins.
- **One place under the earth where everything ends up**: caves you explore and tracks alike lead down into the same huge cavern, with glowing fungus as high as houses and a decayed old base in it. A wink at the one everybody knows from Skyrim (Blackreach); built from shapes of our own.
