# Planets, moons, rings and stars from a spec

Proposal and working prototype, 2026-12-20. The gallery above draws every example from the few
lines under it: no textures, no meshes, no assets. Everything moves in real time. Click a tile to
fly round it and edit its spec live.

## What is wrong with today's planet

The engine's planet (`engine/src/systems/planet/index.ts`) is one value-noise field cut at a
threshold for the coast, one more for the clouds, and a shell of air. It is crisp, but:

- value noise thresholded once gives soft, round blobs: no plates, no ranges, no valleys;
- there is no relief: the ground is lit like a smooth ball, so nothing reads as geometry;
- there is no system: no moons, rings or stars, and the only motion is a rigid turn;
- one function and one palette give one kind of planet.

## Research: what the techniques are

- **Domain warping** (Inigo Quilez, [warp](https://iquilezles.org/articles/warp)): `f(p + fbm(p))`
  breaks the regularity of noise; coasts and cloud fronts get their swirl from it.
- **Ridged multifractal** (Musgrave) for ranges, with **erosion damping** (Quilez's derivative
  trick: detail fades on steep slopes). The gradient comes analytically with the noise, so
  relief shading costs nothing extra.
- **Erosion without simulation**: Rune Skovbo Johansen's erosion filter
  ([80.lv](https://80.lv/articles/fast-terrain-erosion-filter-that-emulates-erosion-without-simulation),
  after Clay John's 2018 shader) adds gullies along the gradient in one pass. That is the next
  step for the land up close; not in the prototype yet.
- **Plates without simulation**: cellular noise on the sphere gives plates; continents sit on
  some, ranges run along their borders, rifts cut into them. Real plate simulations exist
  (see the [terrain-modelling review, Galin et al. 2019](https://www.cs.purdue.edu/homes/bbenes/papers/Galin19CGF.pdf)),
  but the cellular field gives the same large-scale reading for free.
- **Craters** (Sebastian Lague, [Procedural Moons and Planets](https://rosetta.to/u/sebastianlague/coding-adventure-procedural-moons-and-planets)):
  a bowl, a raised rim and a flat floor from three smooth min/max terms, many scales.
- **Gas giants**: zonal jets, curl-noise flow and storms (Stephen Cameron's
  [Gaseous Giganticus](https://smcameron.github.io/space-nerds-in-space/gaseous-giganticus-slides/slideshow.html),
  the [Tartu thesis on gas giants, 2025](https://dspace.ut.ee/items/c79fe79a-29fa-4206-8c43-7fe6b580f48b/full)).
  Those advect particles offline; we do it per pixel with **flow-map crossfading**: two phases of
  the same flow, each reset while it is invisible, so the shear never piles up.
- **Rings**: a radial density profile, the planet's shadow on the ring and the ring's on the
  planet by one ray each, forward scattering by a Henyey–Greenstein phase
  ([Space Nerds in Space rings](https://smcameron.github.io/space-nerds-in-space/planetary-rings/example/slideshow.html),
  [John Whigham](https://johnwhigham.blogspot.com/2011/11/planetary-rings.html)).
- **Air**: single scattering through a thin shell, sunlight reddened by its air mass
  ([GPU Gems 2, ch. 16](https://developer.nvidia.com/gpugems/GPUGems2/gpugems2_chapter16.html)).
  Physics sets the colours: Rayleigh is blue by 1/λ⁴, a haze has its own colour.
- **Precision**: seeding noise by a large domain offset makes high octaves flicker (a known
  pitfall). We hash integer cells with the seed mixed in (PCG), so any seed is exact.

## References for the look (not only one)

- **Real spacecraft images** first: Juno's Jupiter (filaments, small vortices everywhere, storms
  with turbulent wakes), Cassini's Saturn (the hexagon, the ring gaps, the planet's shadow on the
  rings), Earth from the ISS at a low sun (relief as shadows, the thin blue limb), NASA's Black
  Marble (cities at night), SDO's Sun (granulation, spots, prominences). Our planets should read
  like these, in a cleaner, crisper drawing.
- **Star Wars planets**: each has one idea you can name (ice, desert, lava, gas giant with a city
  in its clouds). Our types should be that legible.
- **Lylat Wars**: the levels are planets, each one a different kind of place.
- **Dyson Sphere Program**: a whole galaxy of planets and stars from seeds, the stellar zoo
  included (O to M stars, giants, white dwarfs, neutron stars, black holes). The owner's target is
  a higher fidelity than that.
- **Elite Dangerous (Stellar Forge) and Space Engine**: generated from physics, at every scale
  from the system down to the ground.
- **Outer Wilds**: only for one idea: every body has its own character. Its small toy planets
  are not our look.

## The system

A planet is a **spec**: a type (a preset) and the few values you want to change. `resolve()` fills
the rest from the preset and derives what physics decides. The renderer draws it per pixel.

```js
{ type: "terran", seed: 11, sea: 0.62, plates: 10, mountains: 0.9, temp: 0.55, wet: 0.55,
  clouds: { cover: 0.4, storms: 1 }, cities: 0.7, tilt: 18,
  moons: [{ type: "barren", seed: 3, size: 0.27, dist: 3.3 }] }
```

**Physics, not hand values:**

- `sea: 0.62` means 62 % of the surface is sea: the sea level is measured on the GPU from the
  generated heights when the spec loads.
- Moons orbit at Kepler periods from their distance and the planet's density; tidally locked
  moons keep one face to the planet; inner debris overtakes outer debris.
- Ring gaps sit where the moons put them: an embedded moonlet clears a lane; a moon outside the
  ring cuts gaps at its 2:1, 3:2 and 3:1 resonances (the Cassini division is Mimas' 2:1).
- The air's colour comes from how it scatters; sunlight through it reddens at the terminator; a
  moon in the planet's shadow keeps a red glow if the planet has air (every sunset round the limb).
- Temperature comes from latitude and height (or from the star, if the planet is locked: the
  eyeball world), moisture from noise, the subtropical dry belts and distance inland. Biomes,
  snow and sea ice follow from those two.
- Stars, lava and lightning glow at their temperature (a black-body colour).

**Crisp by construction:**

- Every body is ray-traced as a sphere: the silhouette is exact at any size, and its edge is one
  pixel wide (coverage from the distance to the edge).
- Every field adds noise octaves until they are smaller than the pixel, and every edge (coast,
  cloud, crack, band, ring gap) is a threshold whose width is one pixel.
- Relief: heights carry their gradient, so the land is lit by its own slopes, and at a low sun
  ranges cast shadows (a short walk toward the star over the large shapes).

**Spec fields (all optional; the preset fills the rest):**

| Field | What it sets |
|---|---|
| `type` | the preset: `terran`, `ocean`, `desert`, `ice`, `lava`, `volcanic`, `barren`, `gas`, `icegiant`, `star` |
| `seed` | everything random |
| `sea`, `liquid` | share of the surface under liquid; `water` or `lava` |
| `plates`, `mountains`, `rifts`, `warp` | continents and ranges; canyons along plate borders; how much coasts swirl |
| `craters`, `maria`, `cracks`, `dunes`, `volcanism` | impact craters (rays on the young ones), dark lava plains, ice lineae, sand seas, volcanoes |
| `temp`, `wet`, `locked` | climate; heat from the star instead of latitude |
| `clouds: {cover, kind, speed, storms}` | water or dust clouds, wind speed, hurricanes |
| `air: {density, color, height}` | thickness, `rayleigh` or a haze colour |
| `cities`, `aurora` | lights on the night side; auroral ovals |
| `bands, contrast, turbulence, wind, storms, ovals, pole` | gas giants: band count, jets, storms, white ovals, polar polygon |
| `rings: {inner, outer, opacity, color, spokes}` | rings; gaps come from the moons |
| `moons: [spec…]` | each moon is a spec too, plus `size, dist, phase, incl`, and `bite` (split open, with debris) |
| `belt: {inner, outer, count}` | an asteroid belt (rocks on Kepler orbits) |
| `temp, spots, activity, granulation, corona` | stars |
| `palette` | colours, if the preset's are not wanted |
| `day`, `tilt` | rotation period (hours), axial tilt |

## The types we need, and where the game uses them

The design wants every level to be a different kind of place, and something big you fly toward.
Planets are that landmark, the backdrop of space levels, and the ground of surface levels.

| Type | Idea | Where in the game |
|---|---|---|
| Terran | plates, ranges, clouds, cities | home; the drop out of warp; a sky level over storms |
| Ocean | archipelagos, hurricanes | a sky level low over the sea, inside a hurricane's eye |
| Desert | rifts, dunes, dust storms, butterscotch sky | a canyon run along a rift |
| Ice | cracked shell, lineae, geysers | a moon to skim; flying through a crack |
| Lava | crust on lava seas, volcanoes | a dangerous surface level, a boss |
| Barren, cratered | maria, rays, broken moons | asteroid and debris levels |
| Gas giant | jets, storms, vortices, lightning | the landmark of a space level; a level in its cloud tops |
| Ringed giant | hexagon, rings with gaps | flying through a gap in the rings |
| Ice giant | soft bands, dark storms, dark rings | a distant landmark |
| Eyeball world | locked: one open sea, the rest ice | a level along the terminator |
| Stars | granulation, spots, prominences, flares | the light of every system; a level close to a flaring dwarf |

## Not static: what moves

- **Winds**: a rocky world's clouds ride three wind belts (trades, westerlies, polar
  easterlies); hurricanes spin with spiral arms and an eye, and drift with their belt.
- **Gas currents**: each band rides its jet at its own speed; eddies curl where the jets shear
  (Kelvin–Helmholtz); small vortices spin everywhere, each its own way; storms turn and leave a
  churning wake; storms and ovals ride their latitude's jet.
- **Weather lives**: the cloud field is reborn every crossfade cycle, so it changes, not only
  turns.
- **Night**: cities light up one by one after sunset; aurorae drift; lightning flashes in the
  gas giants' turbulent belts.
- **Orbits**: moons on Kepler orbits cast shadows that cross the bands; rings shear (inner faster);
  spokes turn with the planet's magnetic field, not with the ring.
- **Lava**: crust plates drift, seams and shores pulse at their own temperature.
- **Stars**: granulation boils (cells live minutes), spots are born and die in two belts and
  ride the faster equator, prominences arch and breathe, flares flash near the spots.

## Moons, rings and belts: some ideas

- **Done in the prototype:** tidally locked moons; moon shadows on the giant; the moon in the
  planet's shadow glowing red; ring gaps from moon resonances; shepherd moonlets; a moon split
  open (layers, a glowing core) with its debris spreading along the orbit by Kepler; asteroid
  belts round a star.
- **Next:**
  - geysers on ice moons (plumes on the limb, against the dark);
  - volcanic plumes on a volcanic moon (umbrella-shaped, on the limb);
  - propellers in rings (moonlets too small to clear a gap);
  - a co-orbital pair; a captured, potato-shaped moon (signed-distance ray marching);
  - a ring from a moon inside the Roche limit;
  - a planet with a megastructure: an orbital ring, a cracked shell, city light grids that
    follow the coasts.
- **Stars, next:** blue giants (few, huge granules), white dwarfs (tiny, hard, blue-white),
  pulsars (beams sweeping), a black hole with an accretion disk and lensing, binaries (two
  lights, two shadows).

## Flying over it

Most of the time the player flies low over a planet, so the land must have geometry.

- **In the prototype:** relief lighting from the analytic gradient, hills and ranges, rock on
  steep slopes, cast shadows at a low sun, clouds with relief and shadows, the air as a thin line.
  The silhouette is still a perfect sphere (no displacement).
- **In the engine:** the same height function, in TypeScript and GLSL from one source, on a
  cube-sphere quadtree mesh that splits near the camera (CDLOD). The mesh gives the silhouette,
  real occlusion and collision; the shader adds every octave below the mesh's resolution, so it
  stays crisp. The erosion filter goes in here.
- **Speed:** on load the large shapes (continents, plates, the climate) are baked once into a
  small cube map from the spec (generated, not shipped); per pixel only the fine octaves and the
  thresholds run. Bodies far away drop to fewer octaves by their size on screen.

## How it goes into the engine

- `engine/src/systems/planet/` becomes this module: `spec.ts` (presets, resolve, physics),
  `shader.ts`, `render.ts`. A level names its system as data: a spec.
- The sim owns the clock and the orbits (Kepler positions are pure functions of time), so frames
  and replays stay exact.
- Workbench sliders for whatever we are tuning (sea, plates, mountains, clouds, bands), and
  "Keep", as with the sky and the warp.
- The drop out of warp approaches the spec's planet; its air line, moons and rings come with it.

## Open, for the owner

1. Which types do the first levels use? My proposal: terran (home, the drop), a gas giant
   (the landmark of the space level), a ringed giant to fly through.
2. Is the look right: crisp and clean, close to the spacecraft photos, not painterly? Or more
   stylised?
3. How far to exaggerate: relief, wind speed and band contrast are pushed past physics now, so
   that they read.
4. The prototype lived in `design/planets/` (now `design-output/planets/`). Should it move into the engine as the next system?

## Files

- `index.html`, `src/app.js`: the gallery and the focus view.
- `src/shader.js`: the renderer (one fragment shader: rock, gas, star, ring, air, shadows).
- `src/planet.js`: presets, `resolve()`, the physics, packing for the GPU.
- `src/renderer.js`: WebGL2, the sea-level measurement, belts.
- `src/examples.js`: the example specs.
- `shoot.mjs`: headless renders (`node shoot.mjs 30 --sheet`, `--focus=Name`).
