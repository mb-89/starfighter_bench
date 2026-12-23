# Explosions

A simulation of how an explosion looks, as a system of its own: `src/systems/blast/`. Not in the game yet.

## State of the work

- [x] facts gathered, fluid simulation, drawing, sparks, trails, shock, page, measuring, plan for the game (all below)
- [ ] the owner looks at the page and decides
- [ ] frame time on a real graphics card and on a real phone (the page has a button for it: More → Measure this device)
- [ ] into the game (plan at the end). The game does not use any of this yet

Commands: `npm run explosions` builds the page into `.cache/explosions` · `npm run test:explosions` (after building: every kind in
every place, the same picture twice, nothing left behind; 12 s) · `node tools/blast/look.mjs ground:fighter:0.1,0.5,1.5` pictures ·
`node tools/blast/measure.mjs space fighter 640x360` times · `node tools/blast/ways.mjs` the ways compared.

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
- A limit holds the work: all explosions together get a fixed number of steps for each pixel. Without it ten in space cost 501 ms here; with it 60.
- Reduced: fire at a third of the screen's size, half the steps, half the sparks.
- **Not measured:** any graphics card, any phone, how long the simulation takes on a phone, how it goes together with the whole level.

## Plan for the game

1. **Load.** `compute()` in a worker while the title is up. Until it is done, today's look stays.
2. **Order in `renderer.ts`.** Give the target in `post.ts` a depth texture. Draw the solid things, then `blasts.draw`, then everything the player has
   to see (shots, bolts, marks, the shield, warnings). Today all of that is one scene (`ship.scene`), so the bright part of `fx` moves into a scene of its own.
   This way no explosion ever covers a shot or a warning.
3. **Place.** The list is made in picture coordinates: x and y as now, z = `Z(f.d)`, through `mapped()`. Velocity is the effect's. Air comes from `v.air`
   (0 in space, rising on the way down), 1 on the training ground, with the ground's height from `groundAt`; walls and tunnels from the level's numbers (`room.ts`).
4. **In the way.** What goes off right before the player gets `clear` (see-through), as flak has it now; smoke gets `last` so it never stays over the way.
5. **Lights.** `blasts.lights()` takes the place of `flashes`.

| Now | Then |
| --- | --- |
| `boom` (rocket, rock, turret; fighter and drone: see the wrecks below) | `make("fighter" / "drone" / "missile" / "rock")`, size from `f.s` |
| `boom` with small `s` (a shot blown away) | `missile` at 0.3, no trails |
| `bigBoom` (platform; gunship and frigate: see the wrecks below) | `chain`: small ones along the hull, then the large one |
| `bigBoom` a = 99 (you) | `fighter`, near, with `clear` so that you see what happened |
| `flak`, the field, the barrage, the frigates' screen | `flak`; far away only flash and puff. A field has hundreds at once: the far ones stay today's points of light until measured |
| `crash`, `hullHit`, `spark`, `armour` | only sparks (`bits.ts`) and a short flash, no fire on your own ship |
| `breach` | `gunship` with a strong shock and little fire |
| `coreDeath` | `reactor`, with the chamber's walls |
| `giant` | `chain("carrier")`; the burning wreck on the way down: `chain` with air |
| escape through the tunnel (balls of fire behind and ahead) | the tunnel case, its age set by how far the fire is |
| `launch`, `rail`, shield, trails of shots | stay as they are: no explosions |

### Together with the wrecks

Read on `claude/3d-builds-cad` at 4ab4b9c (not merged here, nothing of this tried yet): interceptor, swarmer, gunship and frigate break into
their own pieces there (`src/systems/wreck/`, `docs/DESTRUCTION-AND-CAD.md`). For these four:

- **One explosion for each break**, not `chain`. A wreck's plan lists its breaks (`Break`: when, where, drift, size, energy, seed). Each becomes one
  `Blast` with the break's place, drift, age and seed, R from its size and energy. Break places are in the wreck's own frame: they go through the same matrix as its pieces.
- **Do not add `kick`.** The pieces already have their speed from the break, and their middle stays on course. `kick` is only for things that have no such plan
  (turrets, platform, rocks, or something standing near).
- **No pieces from the explosion:** hand over `parts: []`, or the ship would leave two sets of debris.
- **Smoke and fire on the pieces:** between two breaks a piece's middle flies nearly straight at constant speed, so each stretch can be one `Piece` with drag 0, drawn with
  gravity 0; `piece()` there says how hot it is. Their pieces do not slow down or fall in air. That looks wrong next to smoke that does, and is
  for the two of us to settle before the way down and the training ground use it.
- **One flash, one set of sparks.** Today the wreck, what is left of `boom`, and this system would each draw their own. Keep this system's, and drop the other two.
- **The pieces must stay visible.** Fire is drawn over solid things by depth, so it hides them at the start. Keep it short there: less fire, less smoke, some `clear`.
- `boom` there already skips fire and plates when a wreck stands for the ship (`torn`); this system takes over exactly those calls. Everything else in the table above stays.
- The clock: wrecks keep 16 s and 32 at most, the explosion's age is the wreck's age minus the break's time, so a replay stays exact.

## Weak spots

- In a tunnel the fire's front is still too round and even. Things beside a tunnel's wall are not seen by the blast.
- Smoke does not feel other explosions or a ship flying through it.
- Smoke is hidden by a wall it runs into, it does not spread along it (only along the ground).
- The carrier vanishes at one moment: it has no break-up yet.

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
