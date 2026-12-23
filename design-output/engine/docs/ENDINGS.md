# The three ways out of level 1

The level forks twice. Nobody is told; the result screen draws the ways you have found and leaves the others dashed.

| | Where it leaves | What it takes | Files |
|---|---|---|---|
| Main way | – | – | `level1.ts` |
| The mine (hardest) | the quiet part of the asteroid field | nine in ten of the field's enemies shot; the ping shows a trace, keep your aim on it | `mine.ts`, `mineplay.ts`, `wasp.ts`, `ping.ts` |
| The saucer | the bend at the end of the burning carrier | all five hidden relays shot; then the gate stands open | `saucer.ts`, `saucerplay.ts`, `relays.ts` |

All in `src/sim/mission/`; drawn in `src/systems/level/`. Every way is a stretch of rail of its own (`spurs.ts`), counted from
another number: 0 main, 1 mine, 2 saucer, 3 the service way inside the carrier, which comes back to the main one.

## The five relays (spoilers)

Nothing marks them: no sign, no text, no aim assist while something lies over them. A shot relay stays shot, also after a death.
Five small lamps show for three seconds when one goes; that is all you are told.

1. **The service way.** In the hangar, fly low and press the button that takes you onto the road on the training ground (d-pad down):
   the ship holds on to the deck; d-pad up lets go. The stick does neither, and nothing in the hangar says so. On a touch screen the
   button is there only while you fly low over the deck. Slide along the right launch slot to the low door in the wall.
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
