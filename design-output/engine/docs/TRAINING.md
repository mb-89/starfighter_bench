# The training ground (step 1 built, the rest is the plan)

![map](training-map.png)

Title: **Sortie** (the level) and **Training** (warps you here). A desert of red and yellow stone, a small base with an oasis in the middle. You come out of the **warp gate** south of the base and fly wherever you like; nothing has to be done. Flying back into the gate leads home to the title. No dome: the desert goes on to the horizon, and at its edge you are turned round. It may show that Diddy Kong Racing is what it was inspired by (friendly base, lagoon, golden balloons to find), with nothing copied.

- One world, no loading: an exercise begins when you fly through its gate, and is over when you leave its area. The gate shows your best time or score. A crash puts you back at the gate.
- Each place teaches one thing and can be told apart from far away by its shape.
- The ground is what lets you feel speed, height and turning; empty space cannot. So it comes first.

Order:
1. Title with Sortie and Training; desert, base, gate, edge of the world, ground and rocks you can hit, a course of rings, targets, 16 golden balloons. **Built; now get free flight right here.** (The canyon is there to fly through already, still without corridor physics.)
2. The canyon, then the ducts: the corridor physics (free flight plus a pull to the middle, damped sides). **Get that right here**, then the reactor's ducts and the level's corridors take it over.
3. The exercises: rings, needles, range, drones, dogfight, gun alley, frigate.
4. Looks: layered stone, sand, dust behind you when low, greenery at the base.

It replaces the rings in space. The ground of the way down is a backdrop only; this needs real ground you can hit.

How it is made: `src/sim/mission/terrain.ts` holds the heights (a grid of 3.5 m, worked out once from noise that is the same everywhere) and everything solid (`room`: how far to the next solid thing); flight and picture (`src/systems/desert/`) use the same numbers. `ground.ts` places rings and balloons, `training.ts` plays it. `npm run test:training` flies it.
