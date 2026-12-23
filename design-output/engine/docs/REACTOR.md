# The reactor

The end of the first carrier run: a great round chamber with the core in the middle, and four side chambers that feed the core's shield.
The numbers are in `src/sim/mission/room.ts`; pictures and simulation both read them, so what you see is what you hit.

## What you do

1. **Break the four shield reactors.** Each side chamber has a way in and a way out in the great chamber's wall. You fly through once: in, along a passage with gates, through a hall with a shield pylon, out. There is no room to turn round.
2. **Miss, and come round again.** The door at the way out opens once you have been in the hall and stays open while the pylon stands. Turn in the great chamber and go back in through it: no gates on that side, straight to the hall. A pylon keeps the harm you did it.
3. **The sheets.** Plasma sheets turn round the core. Only the big shield gets through.
4. **The core.** It can only be hurt with all power in the weapons (you are a gun then), from up to 600 m.
5. **Out.** You see it come apart (1.9 s), then go round it and out by the far gate. The escape starts there.

## The four side chambers

| | Name | Sign and colour | The passage | What it asks |
|---|---|---|---|---|
| 0 | Cooler | two upright blades, ice | a high, thin crack, gaps as high as the crack | lie on your side |
| 1 | Weir | two level bars, orange | low and wide, in waves, over one weir and under the next | up and down |
| 2 | Press | ring, violet | a straight round bore, three presses that beat | the brake |
| 3 | Knot | diamond, green | it winds and climbs, one gate of each kind | everything; three small pylons instead of one |

## How you know what is left

- The sign over a living way in shines in its colour and lights the wall round it. When its pylon falls, the sign goes dark and the way in shuts.
- A blue beam runs from the pylon along the passage, out over the way in and to the shield. It goes out with the pylon.
- The shield is made of tiles. With each dead chamber the quarter towards it is missing.
- Arrows at the edge of the screen point to the living ways in (to the open way out, where there is one).

## Sizes

- Great chamber: 660 m from the middle to the wall (`MAIN.r`, `WIDE` in `rail.ts`), wall 400 m high, roof 130 m higher in the middle. The core has not moved in the world.
- The ways are 660 to 860 m long.
- A chamber's pylons take 23 together (`B.cell` in `boss.ts`): about two seconds of steady fire with the power even.

## Outside

The carrier (`cad-workbench/public/models/carrier.js`) carries a stepped dome above and below the great chamber and four drums over the four halls, where they really are.
`node cad-workbench/tools/check-carrier.mjs` (from `design-output`) checks that no plate of the hull stands in the rooms or the way through. Move something in `room.ts`, and `CHAMBER` in `carrier.js` has to follow; then `node tools/export-fleet.mjs carrier` in `cad-workbench`.

## Files and tools

- `src/sim/mission/room.ts` the rooms, walls, gates, doors; `boss.ts` phases, guns, fighters; `pilot.ts` the test pilot
- `src/systems/level/passages.ts` the shapes; `arms.ts` puts them together, lights, beams, shield; `src/systems/fx/sheets.ts` the plasma
- `tools/reactor.ts` the pilot alone in the reactor. `--miss`: no pylon takes harm on the first flight, so every one needs the second go
- `tools/reactor.mjs` pictures from anywhere in it, with draw calls and triangles
