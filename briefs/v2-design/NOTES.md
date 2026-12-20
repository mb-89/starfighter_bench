# Owner's design notes for series 2 (raw, sorted)

Collected from the owner's brain dump on 2026-12-20, sorted into categories, not yet turned into
`DESIGN.md`. Examples name the series 1 entries where the problem shows.

## 1. Show, don't tell

- If the player can experience something, don't write it down. Text that explains what the player
  is about to find out takes the experience away. No good game does this.
- No explanation on the title screen. "Three sectors, two slipgates, and whatever killed the Ninth
  Fleet" (entry-31usd): nobody needs it.
- No tutorial lines during play. "Feather the trigger and the gatling never locks" (entry-31usd),
  the hint lines in entry-530usd: let the player feel the overheat.
- No numbers that describe the mechanics ("the shell takes 5 s to reload"). Show the reload instead.
- The UI as a whole is far too busy. The owner has a separate idea for the UI (to come).

## 2. Levels you fly toward

- No generic backgrounds: an empty space field or a generic valley is not interesting.
- Within reason, everything you see is somewhere you will fly. Landmarks you work toward, as in
  games with strong landmarks (e.g. Elden Ring).
- Each stretch has places that are easy and nice to look at, not only pressure.
- Example of a space level as a journey: an asteroid field first; behind it a carrier-class ship,
  visible from far away; you close in, fly over it and through it; a planet in the background;
  past the carrier, an active battle in the planet's sky; then atmosphere entry, the boss, and
  the end of the level.

## 3. Every level is different in kind

- Not "space three times: blue, green, red". Different places: e.g. one level in space, one in a
  planet's sky, one on the surface, one inside a megastructure.
- Each level brings something the others don't have.

## 4. The sky (build once, use everywhere)

- The player sees it all the time, so make it good once and reuse it.
- Stars: different sizes and a little twinkle are fine, but it feels static. Add a very slight
  parallax so the stars read as three-dimensional; only a little.
- Nebulae: not random noise. A visible band of the galaxy (higher star density), plus a few
  distinct nebulae you can pick out. Reference: long-exposure photographs of the night sky.

## 5. General rule

- Everything is intentional, or it goes. Each element must add something that is not already
  there.

## Open

- The owner's UI idea (see 1).
- How much are tests worth? entry-12usd and entry-31usd have no test suites, only headless bot
  runs of the whole mission; entry-530usd has 155 tests. None failed the benchmark's checks.
  A way to measure it: give each entry the same follow-up change and see what breaks and what it
  costs (HANDOVER.md, "Maintainability").
