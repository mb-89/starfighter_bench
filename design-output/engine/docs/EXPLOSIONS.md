# Explosions

A simulation of how an explosion looks, as a system of its own: `src/systems/blast/`. In the game on the branch `claude/clever-sagan-u8m4s3`, where it is joined with the break-ups and the new targets; with a switch (pause menu, Explosions: Simulated / Drawn).

## State of the work

- [x] facts gathered, fluid simulation, drawing, sparks, trails, shock, page, measuring, plan for the game (all below)
- [x] in the game, together with the ships that break into pieces (branch `claude/3d-builds-cad` is merged into this one)
- [ ] the owner plays it. Not in the "Starfighter" artifact and not on the main line yet
- [ ] frame time on a real graphics card and on a real phone (the page has a button for it: More → Measure this device)

Commands: `npm run explosions` builds the page into `.cache/explosions` · `npm run test:explosions` (after building: every kind in
every place, the same picture twice, nothing left behind; 12 s) · `node tools/blast/look.mjs ground:fighter:0.1,0.5,1.5` pictures ·
`node tools/blast/measure.mjs space fighter 640x360` times · `node tools/blast/ways.mjs` the ways compared ·
`node tools/blast/ingame.mjs 6500+200 kills` pictures from the level (`--old`, `--boom=11,3,60`) · `node tools/blast/level.mjs 6500+200` the level's time, old against new.

## How it is done

| File in `src/systems/blast/` | What it does |
| --- | --- |
| `types.ts` | What an explosion is: place, velocity, size R, fire, smoke, heat, shock, what is round it (air, ground or wall, tunnel), an id for its dice. `KINDS`: drone … carrier. `chain`: a large ship goes in several explosions. `kick`: the speed the blast gives a piece of a model |
| `fluid.ts` | The fluid simulation. Runs once in a worker while the game loads and writes a table (2.2 MB for each of three cases: in the air, on the ground, in a tunnel). Every explosion in air reads from it, each at its own size and pace: time goes with √(size), so a carrier is slow |
| `stuff.ts` | A block of billows, and the colours of hot gas from Planck's law |
| `volume.ts` | Walks through the table behind every pixel: fire shines by temperature, smoke is lit by sun, sky and fire. In space: gas in threads that flies straight out, by formula |
| `bits.ts` | Sparks and the smoke of burning pieces, all formulas in the vertex shader |
| `shock.ts` | Bends the picture behind it, dust on the ground, mist in damp air |
| `index.ts` | Puts it together: `createBlasts(gl, table).draw(list, camera, target, light, quality)` |

A picture depends only on the list of explosions and their ages. The shock runs at 230 m/s instead of 340, or it would be gone
after four pictures. Gas in space runs much slower than the real 2 km/s, for the same reason.

## Ways that were tried

One fighter at 0.1, 0.35, 0.9 and 1.8 s: rows from top to bottom 1, 2, 3 (`explosion-ways.jpg`, made before the billows were improved).

![the three ways](explosion-ways.jpg)

| Way | Looks | Costs |
| --- | --- | --- |
| 1. Table from a flat fluid simulation, turned round its axis, walked through | rolls, rises, dissolves by itself; **taken** | 3 s in a worker at the start (this machine), then as much as 2 |
| 2. The same walk through shapes from formulas | good at first, then a lump that only grows; never rolls | as 1, nothing at the start |
| 3. 180 lit puffs moved by formulas | a heap of balls; one could work on it for long | a little less; more puffs lie over each other when it is close |
| 4. A fluid in all three dimensions (only timed) | not drawn | about 9 s for one case at 48 × 48 × 80, and 29 MB; for every variation again |
| 5. Shock as a bend in the picture behind | reads at once as a blast | next to nothing |

Way 2 showed that the billows of way 1 were too large at the start; that is mended.

## Measured

On the container's **software renderer** (SwiftShader, 4 processor cores, no graphics card), 640 × 360, milliseconds a picture on top of
the empty scene, average over the first 2.5 s. This compares, it does not say what a device needs.

| Fighter | 1 full | 1 reduced | 10 full | 10 reduced | 30 full | 30 reduced | as now: 1 / 10 / 30 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| on the ground (empty: 102) | 51 | 29 | 69 | 43 | 124 | 68 | under 10 at all three |
| in space (empty: 49) | 13 | 7 | 60 | 26 | 100 | 44 | under 10 at all three |

- So it costs far more than today's explosions, about ten times or more in this renderer.
- Script time stays at 1 to 2.5 ms a picture even with thirty.
- At most 160 bodies of fire and 64 sprays of sparks at once; what looks smallest goes without (the flak field asks for up to 245).
- A limit holds the work: all explosions together get a fixed number of steps for each pixel. Without it ten in space cost 501 ms here; with it 60.
- Reduced: fire at a third of the screen's size, half the steps, half the sparks.
- **Not measured:** any graphics card, any phone, how long the simulation takes on a phone, how it goes together with the whole level.

**In the level** (same renderer, the whole picture at 640 × 360, milliseconds):

| Where | Explosions at once | Drawn (old) | Simulated |
| --- | --- | --- | --- |
| first fighters | 2 | 297 | 306 |
| before the flak | 124 | 252 | 287 |
| in the flak | 77 | 226 | 288 |
| gunships break up | 36 | 273 | 360 |
| the escape | 15 | 333 | 392 |
| the carrier dying | 23 | 392 | 425 |
| on the way down | 45 | 345 | 455 |

So a whole picture takes 3 to 32 % longer. With the phone setting: 23 % in the flak, 18 % at the gunships.

## In the game

- `game.ts` turns the mission's effects into explosions; `fx/index.ts`, `fx/flak.ts` and `wreck/index.ts` call it where they used to draw. The mission itself is untouched.
- `renderer.ts` draws solid things, then explosions, then shots, marks, shield and flames, so an explosion does not cover them.
- The fluid is worked out in a worker after the start, the shaders are built before the first use; until then the old explosions are drawn.
- What goes off right before you is see-through, and smoke is gone after about 2 seconds for a fighter (`last`), so that it does not stay in your way.
- Halls and tunnels of the carrier have air (fire and smoke), outside is space, the way down gets air with height, the training ground is on the ground.

| Effect | Now |
| --- | --- |
| `boom`, `bigBoom` | fighter, missile, rock or gunship by size; you yourself: a fighter you can see through |
| a ship that breaks up | one explosion for every break, its larger pieces trail smoke |
| flak, yours and theirs | flak bursts whose gas hangs in its place |
| rockets, burning wreckage | a trail of simulated smoke |
| your missiles | a narrow flame of two lines; the star of light as wide as half a ship is gone |
| a cruiser | one explosion for every break, in the carrier's frame |
| `breach`, `coreDeath`, the fire in the escape | gunship explosions; the glow of the core is weaker, the drawn rings are gone |
| `giant`, the dying carrier | seven explosions of 240 to 900 m, then large ones along both halves |
| `spark`, `crash`, `hullHit`, `armour`, `rail`, shield, trails | as before |

### Together with the wrecks

Done as written here. Interceptor, swarmer, gunship and frigate break into
their own pieces there (`src/systems/wreck/`, `docs/DESTRUCTION-AND-CAD.md`). Turrets, gun platforms, rocks and your own ship do so too by now. For all of these:

- **One explosion for each break**, not `chain`. A wreck's plan lists its breaks (`Break`: when, where, drift, size, energy, seed). Each becomes one
  `Blast` with the break's place, drift, age and seed, R from its size and energy. Break places are in the wreck's own frame: they go through the same matrix as its pieces.
- **Do not add `kick`.** The pieces already have their speed from the break, and their middle stays on course. `kick` is only for things that have no such plan
  (turrets, platform, rocks, or something standing near).
- **No pieces from the explosion:** hand over `parts: []`, or the ship would leave two sets of debris.
- **Smoke and fire on the pieces:** between two breaks each stretch of a piece's way is one `Piece`; `piece()` there says how hot it is. The smoke uses the very same sum
  as the piece, so it stays on it.
- **How pieces fly** (`wreck/motion.ts`, `Medium`): in space straight on, for ever. In air every body is slowed (0.5/√size a second, so small ones sooner), falls,
  and on the training ground comes down when its first piece touches, slides a little and lies still. The speed the ship had is lost in air like everything else.
  The mission notes how deep in the air a ship died (`Dead.air`), so a replay shows the same. `npm run test:fall` checks it (1 s).
- **One flash, one set of sparks.** Today the wreck, what is left of `boom`, and this system would each draw their own. Keep this system's, and drop the other two.
- **The pieces must stay visible.** Fire is drawn over solid things by depth, so it hides them at the start. Keep it short there: less fire, less smoke, some `clear`.
- `boom` there already skips fire and plates when a wreck stands for the ship (`torn`); this system takes over exactly those calls. Everything else in the table above stays.
- The clock: wrecks keep 16 s and 32 at most, the explosion's age is the wreck's age minus the break's time, so a replay stays exact.

## Weak spots

- In a tunnel the fire's front is still too round and even. Things beside a tunnel's wall are not seen by the blast.
- Smoke does not feel other explosions or a ship flying through it.
- Smoke is hidden by a wall it runs into, it does not spread along it (only along the ground).
- On the test page the carrier vanishes at one moment; in the game it breaks in two halves.
- Pieces lie on the bare ground: they fall through buildings and roads, and nothing in the carrier's halls falls.
- The tunnel case (a plug of fire that fills a pipe) is only on the page; the carrier's halls use free explosions.

## How explosions behave

**In space.** No shock wave and no rolling fireball. The gas runs out in straight lines at constant speed once it has
pushed itself up to it, so the whole picture only grows: a clump stays the same clump. It gets thin with the square of
the time (seen through) and cools within moments. What stays longer than the glow is what the sun lights: droplets and
ice (rocket stages dumping fuel, Deep Impact). DART's debris came out in threads and clumps, not as a smooth shell.
Metal cools slowly there, by radiation alone: a splinter of 0.1 mm is dark after about 1 s, one of 1 mm after 11 s, one
of 1 cm after nearly 2 minutes (computed, steel, 1800 K to 800 K). So sparks outlive the flash by far.

**In air.** The shock starts faster than sound and settles down to it. It does not glow: you see it because it bends
the light, because it kicks up dust, and in damp air by a short veil of mist behind it. The fire of a fuel explosion
reaches R = 2.9·M^(1/3) metres for M kilograms and lasts 0.45·M^(1/3) seconds; its outside is about 1500 K (not 2000, as
we thought), with hotter places, and it is dark below about 1000 K. It is lifted by its heat, rolls into a ring and grows by about a
quarter of its rise; the time that takes goes with √(R/g), so large ones are slow. High explosive (flak): a flash of a few milliseconds and a nearly black puff,
hardly any fire. Metal sparks burn in air, fork and burst.

**In a tunnel** the blast can only go along it, so it weakens much more slowly (about distance^−0.9 instead of
^−1.6), becomes flat, and the fire is a plug that runs both ways.

Sources: [shock radius, Wei and Hargather](https://link.springer.com/article/10.1007/s00193-023-01149-y) ·
[fuel fireballs, Roberts](https://www.icheme.org/media/25180/the-assessment-of-major-hazards-icheme-symposium-series-71-1982-14-roberts.pdf) and
[measured ones](https://www.icheme.org/media/10224/xv-paper-09.pdf) ·
[Deep Impact](https://meetings.copernicus.org/www.cosis.net/abstracts/EGU06/06798/EGU06-J-06798.pdf) ·
[water dumped from the Shuttle](https://ntrs.nasa.gov/api/citations/19910011413/downloads/19910011413.pdf) ·
[Feldman, O'Brien, Arikan 2003](http://graphics.berkeley.edu/papers/Feldman-ASP-2003-08/Feldman-ASP-2003-08.pdf) (fluid with a source, fire and soot) ·
[Rasmussen et al. 2003](https://typeset.io/pdf/smoke-simulation-for-large-scale-phenomena-3xzvrq19tt.pdf) (flat simulations turned into bodies) ·
[Nubis³](https://advances.realtimerendering.com/s2023/Nubis%20Cubed%20(Advances%202023).pdf) (ray-marched clouds in a game) ·
[half-size drawing, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles).
Seen only in search extracts, not read: DART's threads, the tunnel's exponents, colours of flak smoke. The size and life of a flak puff: nothing found.
