# Starfighter engine

The workbench for series 2 (see `../briefs/v2-design/DESIGN.md`).
It grew from the seed: the flight model and the ship are the seed's; the
rest is new. Today it holds the title, the warp out, **level 1 ("the
carrier")**, the result and the warp back in. The free-flight training
ground is still there for the workbench (`?dev`, "Go to frame": training).

## Run it

```bash
npm install
npm run dev          # local, http://localhost:5173
npm run build        # dist/, stable file names, unminified
npm run test:sim     # the recorder rebuilds exactly what was played (incl. a minute of the level)
npm run test:level   # the whole level, headless, flown by the human-limited pilot (BENCH_RESULT lines)
node tools/serve.mjs # serve dist/ on localhost and open it (the launchers at the root do this)
npm run frame -- warpout 0 120 240    # render frames headless to out/
```

The owner plays it as a private claude.ai artifact, published from `dist/`.

## Keys

| Key | Does |
| --- | --- |
| WASD / arrows | fly · Q/E barrel roll · Ctrl brake |
| J | fire (heats the guns; overheating locks them until cool) |
| K / Shift | boost (spends the drives' bar) |
| L | shield: tap flips polarity (blue / violet), hold charges the railgun, release fires it |
| I | missiles: hold to ping and sweep the reticle over marks to lock; release, press again to fire |
| Space | power: tap = centre ↔ last split; hold + K / L / J = flick to drives / shields / weapons (again = back); hold longer + steer = move the point |
| Enter / Space | launch from the title |
| Esc / Backspace | warp back to the title |
| P | pause |
| , and . | one frame back / forward · hold to scrub · Shift = 10 frames |
| [ and ] | slower / faster · 1 = realtime |
| C | screenshot (clipboard, plus assets + db on claude.ai) |
| V | next sky variant |
| ` | show / hide the workbench panel |

The frame counter, the panel and its keys (P, `,` `.`, `[` `]`, C, V, `) are on with `?dev` only.
`?bot` lets the human-limited pilot play; `?seed=N` picks the level's seed; `?mute` silences it.

## How it is built

- **Deterministic sim** (`src/sim/`): a fixed 120 Hz tick, a plain-JSON world,
  packed integer inputs. Same inputs in, same world out.
- **Recorder** (`src/core/recorder.ts`): the last 60 s as one input per tick
  plus a keyframe every second. Stepping back restores a keyframe and
  re-simulates. Unpausing in the past replays; touching the controls takes over.
- **Frames**: a frame is `sceneTick`, ticks since the scene began, shown top
  left with the timeline phase. `#warpout-17` (claude.ai) or
  `?scene=warpout&frame=17` (local) opens that frame paused.
- **Views** (`src/render/view.ts`): each frame the scene produces a View, plain
  numbers for camera, ship, the void's window, planet, dust. The renderer only
  draws Views, so a paused frame always looks the same.
- **Warp timeline** (`src/systems/warp/timeline.ts`): the title, warp out and
  warp in as pure functions of time, with named phases in seconds (`OUT`, `IN`).
- **Systems** (`src/systems/*`): sky, planet, dust, warp, ship. Each builds to
  its own file (`dist/js/sys-<name>.js`).
- **Variants** (`src/core/variants.ts`): a system registers variants; the
  panel flips them while you play. Today: sky (galaxy band / seed stars),
  warp camera (swing / cut), ship (seed). Presentation only; a variant that
  changes the sim must live in the world so replays stay exact.
- **Host** (`src/core/host.ts`): on claude.ai, `claude.hot` keeps world,
  recorder, clock and variants across a republish; `db` gets `state/current`
  (where the owner is, written on pause and steps) and `shots/<id>`; `assets`
  holds the screenshots. Locally, sessionStorage stands in for hot.

## The level and its systems

A level is data: `src/levels/level1.json` (sections, the landmark and its path, rock fields,
turret rows, waves, the tip zone, the boss). The generic systems read it:

| Folder | Does | Interface |
| --- | --- | --- |
| `src/sim/level/` | spawns what the data says, progress, the tip zone, the landmark's path | `levelStart`, `levelStep`, `tipAxis`, `progress`, `landmarkPath` |
| `src/sim/energy/` | the power triangle: split, tap / hold / corner flicks, relative bars, fixed absolute recharge, overload, hits, drones' pay | `powerStep`, `energyStep`, `takeHit`, `payDrone` |
| `src/sim/weapons/` | guns and heat, polarity and railgun, ping / locks / missiles, salvage drones | `weaponsStep`, `launchDrone` |
| `src/sim/enemies/` | each enemy kind: how it moves and fires back; the boss and its parts | `spawnFoe`, `foesStep`, `damageFoe` |
| `src/sim/game/` | wires them for one tick; hits on the ship, rams, kills, score, the end | `newGame`, `gameControl`, `gameStep` |
| `src/sim/pilot/` | the human-limited pilot (250 ms, 3 % aim error, digital keys, only what is on screen) | `observe`, `Pilot.act` |
| `src/systems/actors/` | draws enemies, rocks, rounds, missiles, drones, explosions, the barrier | `createActors().update(view)` |
| `src/systems/landmark/` | the carrier, generated from its numbers; its own far pass | `createLandmarks().update(view)` |
| `src/systems/reticle/` | the triangle, hull ring, lock marks, score, result (2D canvas) | `createReticle().update(view, project)` |
| `src/systems/music/` | Web Audio percussion, boss theme, overload voices, sounds | `createMusic().update(state)` |

All game state is in the World (`world.game`, plain JSON), so the recorder replays the level
exactly. `window.__bench.state()` gives `{ mode, missionTime, score, health, progress, won, lost }`.

## The forge

The ship is a parametric model, not a drawing or a file. `src/forge/`:

- **kernel.ts**: geometry from numbers. Everything is a 2D section (a sketch: a chamfered
  trapezoid ring, an n-gon, a plate outline) lofted or extruded into a solid with flat faces.
  The chamfer strips of a section are marked as edges; the material shows them as worn bare
  metal, so edge wear is exact and crisp without any bake. `opening()` cuts an intake or
  nozzle into the end of a loft (lip, recess, floor). Units are metres; the nose points to -z.
- **model.ts**: a design is a tree of parts. A part has geometry (rebuilt when a shape slider
  changes), a `place(pose)` joint (cheap to move every frame: guns fold, petals open, pods pull
  in), the sliders that shape it, and drag handles (a model axis → a slider).
- **material.ts**: worn paint in the shader, from the part's own coordinates: panel seams
  (one pixel wide at any distance), paint chips, grime streaks blown backwards, scratched
  edges. No textures.
The design itself is `src/systems/ship/draftA.ts`: its numbers and the parts built from them.
The ship is now shaped in the CAD workbench (`../cad-workbench/`); the game will load its
exported mesh in place of this. In flight, the ship variant "Draft A" uses the same model,
scaled to the seed ship's size on screen; boosting opens the main thruster.
