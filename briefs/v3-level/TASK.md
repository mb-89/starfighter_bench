# Task: one complete level

Build the game's first level inside the engine (`engine/`), so that a player gets:

**title → warp out → level 1 → level end (short result: kills = score, time) → warp back in.**

Read first, in this order: `DESIGN-PRINCIPLES.md` (repository root), `briefs/v2-design/DESIGN.md`,
then `engine/README.md` and the parts of `HANDOVER.md` about the engine and the ship. Use
`briefs/v2-design/NOTES.md` where `DESIGN.md` is silent. Where those files and this one
disagree, this file wins.

## What the level must have

1. **A space level with a landmark journey** (DESIGN.md, "Levels"). Something big is visible
   from the moment you drop out of warp, and the level takes you there. The example in
   DESIGN.md (asteroid field, a carrier seen from afar, fly over and through it) is a good
   start, not a requirement. Pressure and calm stretches. About 3–5 minutes.
2. **Straight into the action:** the drop out of warp puts you mid-fight, with a little leeway.
3. **Enemies that fight back**, and a **boss** at the end with a human margin on any timer.
4. **The power triangle** as the only on-screen UI, with the **energy rules** (DESIGN.md,
   "The power triangle", "Energy rules"): the power button with tap and hold, overload above
   about 70 % that changes behaviour, colours per system. Fire, heat and overheat; the hull.
5. **Score** top right: one point per thing destroyed.
6. **Percussion music** in play, synthesized (Web Audio); the warp stays dry and silent.

After that, in this order, as far as the budget goes: railgun and polarity tap, missile ping
with trails and locks, salvage drones, one tip (100 %) in a special place of the level.
A second level is **not** part of this task.

## How to build it

- **Build on the engine; do not start over.** Reuse its sim (fixed 120 Hz tick, plain-JSON
  world, packed inputs), recorder, frames, variants, sliders, sky, planet, warp and ship.
  Change them where the level needs it, and say what you changed and why in REPORT.md.
- **A level is data,** not code: the level's layout, waves and landmarks in a data file that a
  generic level system reads.
- **Systems stay liftable:** each new system (level, enemies, weapons, energy, reticle, music)
  in its own folder under `engine/src/systems/` or `engine/src/sim/`, with a narrow interface.
- **The sim stays deterministic:** `npm run test:sim` keeps passing, and the recorder can
  replay a minute of the level exactly.
- **The ship you fly is the one in `engine/public/ships/`** (Draft C). Its modes (battle, warp,
  hunker, drives) already exist; use them to show the ship's state.
- The CAD workbench (`cad-workbench/`) is the owner's design tool. You may leave it alone.
