# Starfighter engine

The workbench for series 2 (see `../briefs/v2-design/DESIGN.md`).
It grew from the seed: the flight model and the ship are the seed's; the
rest is new. Today it holds the title, the warp out, a training ground
where you only fly, and the warp back in.

## Run it

```bash
npm install
npm run dev          # local, http://localhost:5173
npm run build        # dist/, stable file names, unminified
npm run test:sim     # the recorder rebuilds exactly what was played
npm run frame -- warpout 0 120 240    # render frames headless to out/
npm run frame -- garage 34 front side top back --p=a.pGuns:0   # the garage's views
```

The owner plays it as a private claude.ai artifact, published from `dist/`.

## Keys

| Key | Does |
| --- | --- |
| WASD / arrows | fly · Shift boost · Ctrl brake · Q/E barrel roll |
| Enter / Space / A | launch from the title |
| Esc / Backspace | warp back to the title |
| P | pause |
| , and . | one frame back / forward · hold to scrub · Shift = 10 frames |
| [ and ] | slower / faster · 1 = realtime |
| C | screenshot (clipboard, plus assets + db on claude.ai) |
| V | next sky variant |
| G | the garage (the ship); Esc goes back |
| ` | show / hide the workbench panel |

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

## The forge and the garage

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
- **garage.ts**: the tool. 3/4 view (drag orbits), and Front / Side / Top / Back blueprints with
  a metre scale, where dragging a part moves its sliders. Hover names a part and its sliders;
  click selects it. A 1.8 m person for scale. Light: studio, or the training ground's sun.
  Every change goes into db doc `garage/log` (last 60, slider or drag, from → to); where the
  owner is goes into `state/current` (view, selected part, all ship values).

The design itself is `src/systems/ship/draftA.ts`: its sliders (groups in the garage's panel)
and the parts built from them. In flight, the ship variant "Draft A" uses the same model,
scaled to the seed ship's size on screen; boosting opens the main thruster.
