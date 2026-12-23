# Explosions

A simulation of how an explosion looks, as a system of its own: `src/systems/blast/`. Not in the game yet.

## State of the work

- [x] facts gathered (below)
- [x] fluid simulation (`fluid.ts`; look at it with `tools/blast/table.ts`)
- [ ] drawing it, sparks, trails, shock
- [ ] page, measurements, plan for the game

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
