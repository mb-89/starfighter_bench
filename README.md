# Starfighter — Operation Nightglass

A controller-first, on-rails space shooter that runs in the browser. Three sectors,
two slipgates, one boss. Everything you see and hear is generated in code: the ships,
the nebulae, the explosions, the soundtrack. There are no asset files.

It grew out of a small *feel spike* (one grey cone, some red octahedra, a hot-reload
loop). The hot-reload workflow and the engine-free simulation are still the backbone;
there is now a game on top of them.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Open the address Vite prints. **Connect a gamepad and press any button** (browsers
hide gamepads until they are used), or play on the keyboard with one hand.

Other scripts:

| Command | What it does |
|---|---|
| `npm run build` | type-check, then build a static site into `dist/` (relative paths, host it anywhere) |
| `npm run preview` | serve the built `dist/` |
| `npm run sim` | fly the whole mission headless in Node with the autopilot and fail if it can't be won |

## Controls

The whole game plays with one hand on the left side of the keyboard. The keys are
shown as small caps on screen next to the thing they drive, and they switch to
gamepad labels the moment a pad is used.

| Action | Gamepad | Keyboard |
|---|---|---|
| Steer (the nose follows) | Left stick / D-pad | WASD / arrows |
| Gatling (hold) | A | Space |
| Artillery | X | C |
| Rockets, at every painted target | B | X |
| Barrel roll | LB / RB | Q / E, or double-tap left / right |
| Boost | RT | Shift |
| Brake | LT | F |
| Pause | Start | Esc |
| Sound on / off | | M |

Brake is on `F` because `Ctrl+W` closes the browser tab. `Ctrl` still works as an alias
if you are careful. On a touch screen a stick and buttons appear on first touch.

## Flying it

- **Aim with the ship.** Steering swings the nose, and shots go where the nose points.
  The far reticle shows where; a little aim assist snaps the gatling onto whatever is
  inside the brackets.
- **Shield, then hull.** The shield recharges a few seconds after the last hit. The
  hull does not, except from the green repair cells that heavier kills drop.
- **Barrel roll** is a dodge with a side-step, and it bats enemy bolts back at
  whoever fired them.
- **Chain kills** to raise the score multiplier (up to ×8). The chain lapses if you
  go a few seconds without a kill, and breaks whenever you take a hit.
- **Slip-rings** before each gate are a bonus run. Thread all of them for a
  payout and a head of speed into the gate.
- A lost ship restarts at the last gate with the score you carried through it.

## Weapons (feel identities)

- **Gatling** (held): a short spool-up, then a meaty high fire rate. It builds heat.
  About 5 s of continuous fire overheats it, which **hard-locks** it until it has fully
  cooled. Release early and it cools quickly and never locks.
- **Artillery** (press): one heavy shell, one heavy blast, fused to burst at the range
  of whatever you are aiming at. Launch is the *dunk*, impact is the *boom*, and the
  casing ejects a beat later with a *ping*. Then a 5 s reload. It is the answer to
  mine clusters and tight formations.
- **Rockets** (press): sweep the nose across targets to paint them — up to one per
  rocket in the rack, four at most — then loose the whole salvo. They home, they
  splash, and the rack refills one rocket at a time.

## The whole point: bumpless hot reload

Open `src/tuning.ts`, change a number, hit save. **The ship changes mid-flight** —
position, velocity, enemies, score and the WebGL context all persist. That is the
loop: fly, tweak, feel, repeat, without ever restarting.

How it works (see the comments in each file):

- **`src/store.ts`** holds the live `world` plus the flow state (which screen, the
  checkpoint, time control). *Never edit it during a session.* As long as it is not
  invalidated, the state inside survives every reload.
- **`src/tuning.ts`** is every feel number, pure data. Editing it is the safest
  reload: `loop.ts` imports it, `main.ts` accepts `loop.ts`, so on save the tick
  function is swapped and the new numbers apply on the next frame.
- **`src/systems/*`**, **`src/mission.ts`**, **`src/bot.ts`** and **`src/ui.ts`** take
  the same path. Edit a system or a wave script and it takes over next frame.
- **`src/render/engine.ts`** (and everything it imports) is the one heavier reload:
  the scene is rebuilt, the world is kept.

## Simulation rate and smoothness

The sim runs at a **fixed 120 Hz** (`SIM_HZ` in `src/loop.ts`, the single source of
truth). It is decoupled from rendering, so behaviour is identical on a 60, 120 or
144 Hz display. `MAX_FRAME` clamps huge frame gaps (a refocused tab) so it can never
spiral.

The renderer **interpolates** between the last two sim states. Toggle it with
`interpolate` in `tuning.ts`: on is smoothest at any refresh rate and costs up to one
sim step (8.3 ms) of visual latency; off renders the newest state for minimum latency
and can micro-stutter when the refresh rate is not a clean multiple of 120.

Press-once inputs (artillery, rockets, roll) are latched until a sim step consumes
them, so a press is never dropped on a frame that happens to run zero steps.

## Time control (keyboard, leaves your controller hand free)

| Key | Effect |
|---|---|
| `Esc` | pause / resume (in the pause screen: `R` restarts the sector, `T` quits to title) |
| `.` | freeze and advance exactly one 120 Hz tick |
| `[` / `]` | slower / faster: 0.1 → 0.25 → 0.5 → 1 → 2 → 4× |
| `1` | snap back to realtime |

Slow motion and single-step change *observation only*. The fixed 120 Hz steps are
identical, so what you inspect tick by tick is exactly what happens at speed.

URL switches for development:

| Switch | Effect |
|---|---|
| `?bot` | the autopilot flies your run, so you can watch a balance change play out |
| `?sector=1` or `2` | launch straight into a later sector |
| `?q=0` … `?q=3` | pin the render quality tier (0 is sharpest) instead of adapting to frame rate |

## Architecture (causal / perceptual split)

```
input.ts ─┐                    mission.ts (the wave script)
bot.ts  ──┤                          │
          ├─► sim.ts ─► systems/* ───┴─mutates─► world.ts (plain data, no engine)
tuning.ts ┘                                         │  │
                                   events ◄─────────┘  └─reads─► render/* (three.js)
                                     │
                                     ├─► audio/*   (procedural sound + music)
                                     ├─► render/*  (explosions, flashes, shake)
                                     └─► ui.ts     (checkpoints, screens)
```

- **`world.ts`** is plain data. No three.js, no DOM. It carries its own seeded random
  number generator, so the same seed and inputs replay identically.
- **`systems/`** are pure functions `(world, input, dt, tuning)`: `director` (runs the
  mission script, spawns waves, fields, gates), `flight`, `enemies` (all hostile
  behaviour including the boss), `lockon`, `weapons`, `collision`, with shared damage
  and scoring rules in `combat`. `sim.ts` runs them in order.
- The systems never draw and never make a sound. They push **`GameEvent`s** into
  `world.events`; `loop.ts` drains that log each frame into audio, visual effects and
  game flow. Swapping the look or the sound changes nothing causal.
- Because of that split, **`scripts/sim-test.ts`** can fly the entire mission in Node
  at several skill levels in a few seconds. `npm run sim` is the balance bench and the
  regression test: it reports time, deaths, score and accuracy per run and exits
  non-zero if a run cannot reach the end.
- **`bot.ts`** is that autopilot. It also flies the ship behind the title screen.

### Rendering notes

- `render/models.ts` builds every ship from primitives with per-vertex colour;
  `render/shared.ts` has the one hull shader they all use (flat-shaded, sun plus sky
  ambient, reflections from the baked nebula, rim light, hit flash, dithered distance
  fade).
- `render/sky.ts` bakes a procedural nebula into a cube map once per sector; it is
  both the backdrop and the reflection source.
- `render/fx.ts` holds the effect primitives. Particles are simulated on the GPU: the
  CPU writes each one once, when it is born.
- `render/post.ts` is the finishing chain: bloom, then one pass for speed blur,
  chromatic aberration, damage vignette, flashes and grain, then tone mapping.
- Quality adapts: if the frame rate sags the internal resolution steps down, and it
  steps back up when there is headroom.

### Audio notes

`audio/audio.ts` synthesizes every effect with Web Audio from oscillators and filtered
noise; `audio/music.ts` is a small step sequencer with a section per sector, the boss,
and the end screens. The music's intensity follows how busy the fight is. Browsers
only start audio after a key press or click, so the first input does that.
