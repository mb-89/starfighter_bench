# The three ways out of level 1

The level forks twice. Nobody is told; the result screen draws the ways you have found and leaves the others dashed.

| | Where it leaves | What it takes | Files |
|---|---|---|---|
| Main way | – | – | `level1.ts` |
| The mine (hardest) | the quiet part of the asteroid field | nine in ten of the field's enemies shot; the ping shows a trace, keep your aim on it | `mine.ts`, `mineplay.ts`, `digger.ts`, `deep.ts`, `deepplay.ts`, `queen.ts`, `wasp.ts`, `ping.ts` |
| The saucer | the bend at the end of the burning carrier | all five hidden relays shot; then the gate stands open | `saucer.ts`, `saucerplay.ts`, `relays.ts` |

All in `src/sim/mission/`; drawn in `src/systems/level/`. Every way is a stretch of rail of its own (`spurs.ts`), counted from
another number: 0 main, 1 mine, 2 saucer, 3 the service way inside the carrier, which comes back to the main one.

## The mine (spoilers)

About nine minutes. Two fights, nine places to start again from (11 to 19). Nothing in it is explained by text.

| From (m) | What is there |
|---|---|
| 0 | tight rocks, the quick ones and swarms |
| 2000 | into the great asteroid: fences of drill light, a gallery with ore skips, crushers in a row, the ore hall, slits and curtains of charge |
| 5160 | the cavern: the engine that dug the mine sits on the station in its middle. You fly freely. **1** four arms, soft at the joint while they work; **2** its drive, open when it has to cool; **3** it falls, and breaks the plug of the deep shaft |
| 6450 | the deep shaft: dead lamps; slabs that turn, each with one slot; rubble in the dark, for the ping; three holes, two of which lead back; growth, skins held by a knot; folds that run up the shaft |
| 15600 | the hall at the bottom, and what they found: a queen of the warp, alive. **1** she reaches through small tears, shoot the limb where it is soft; **2** in the dark, a ping shows her; **3** of two small tears the one with light in it comes out inside her, or wait until she reaches for you herself; **4** her own tear draws in everything, you too |
| 21400 | out through another shaft, before the fire |
| 23160 | open space: the asteroid goes up behind you, and the carrier is already deep over the planet. You follow it; at 24460 the way ends |

The warp is meant to stay a side thing. Down the shaft it shows in few places and grows only near the bottom; how much of it is one
number, `SHOWS` in `deep.ts` (the picture only, not the rules). Its things are violet and pink and grown, never built. Their windows are
holes into one picture that never stands still, computed in `src/render/warpwindow.ts`; nothing of it burns (`warpburst.ts`).

Drawn in `src/systems/level/`: `mineway.ts` (puts it together), `minerock.ts`, `minegear.ts`, `minemove.ts`, `minelight.ts`,
`diggershape.ts`, `deepway.ts`, `deepfold.ts`, `deepqueen.ts`, `flesh.ts`, `queenshape.ts`, `mineout.ts`.

Test: `npm run test:mine`, one flight of the whole way, and every place to start again from.

## The five relays (spoilers)

Nothing marks them: no sign, no text, no aim assist while something lies over them. A shot relay stays shot, also after a death.
Five small lamps show for three seconds when one goes; that is all you are told.

1. **The service way.** In the hangar, go as low as you can and keep pressing down (or press the button that takes you onto the
   road on the training ground): the ship holds on to the deck. Slide along the right launch slot to the low door in the wall.
   Behind it: a narrow way with bends and posts, a machine hall, the relay on its left. It ends in the cargo hall, past the
   armoured gate. Who is not lined up with the door is lifted off before the wall. (`deck.ts`, `duct.ts`)
2. **The odd crate.** One container in the cargo hall is darker than the others. Shot open it is hollow: the relay hangs inside,
   and one can fly through.
3. **The drain.** A fifth way out of the reactor's chamber, low in the wall on the left, among grates that look the same but still
   have their bars. Open during the whole fight. (`room.ts`, arm 4)
4. **The loose plate.** In the cargo hall's end wall, left of the way out. Shoot it off.
5. **The door's pocket.** Behind the right leaf of the last sliding door before the reactor, to be hit only while that stands wide
   to the right. Its light shines past the edge. Slow down and wait.

Test: `npm run test:relays` reaches and shoots each, and checks that nothing points at them before. `npm run test:routes`: the forks.
