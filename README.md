# starfighter — feel spike

A controller-first, hot-reloadable prototype for testing the **core flight/shoot loop**
(red-team test #1: "does one mission *feel* like Lylat Wars for 90 seconds?").
This is the *perceptual/tactical* half — the war/consequence layer is deliberately absent.

## Run it

**One click:** double-click the launcher for your system. It installs everything
that's missing (Node.js and the npm packages) the first time, then starts the game
and opens it in your browser.

| System | Double-click |
|---|---|
| Windows | `Play (Windows).bat` |
| macOS | `Play (Mac).command` (first time: right-click → Open) |
| Linux | `play-linux.sh` |

Or by hand:

```bash
npm install
npm run dev
```

Vite opens it in the browser. **Connect a gamepad and press any button** (browsers
hide gamepads until they're used), or play on the keyboard with one hand.

## Controls

The whole game plays with one hand on the left side of the keyboard. The keys are
shown as small icons on screen, so you always know which button does what.

| Action | Gamepad | Keyboard |
|---|---|---|
| Steer | Left stick | WASD / arrows |
| Boost | RT | Shift |
| Brake | LT | Ctrl |
| Gatling (hold) | A | Space |
| Artillery | X | C |
| Rocket (needs lock) | B | X |
| Barrel roll | LB / RB | Q / E |
| Pause | Start | Esc |

## Weapons (feel identities)

- **Gatling** (held): a short spool-up, then a meaty high fire rate. Builds heat —
  ~5 s of continuous fire overheats it, which **hard-locks** it until it fully cools
  (~5 s). Watch the GATLING HEAT bar; it goes red when you've dumped it dry.
- **Artillery** (press): one heavy launch, one heavy AOE impact. The casing ejects a
  beat later (the *ping*), then a ~7 s reload. Single powerful shot with splash.
- **Rockets** (press, only while locked): homing, AOE, and scarce — you hold **2**,
  and one regenerates every 30 s. Acquire a lock (the box turns solid red), then fire.

Sound is synthesized in-code (`src/audio.ts`) as placeholder "programmer audio" —
it captures the *timing and weight* (the gatling brrrt, the artillery dunk→boom→ping,
the rocket whoosh). Swap the `play()` bodies for real samples later; the systems emit
`GameEvent`s and the audio layer just reacts, so nothing else changes.

## The whole point: bumpless hot reload

Open `src/tuning.ts`, change a number, hit save. **The ship changes mid-flight** —
position, velocity, enemies, and the WebGL context all persist. That's the loop:
fly, tweak, feel, repeat, without ever restarting.

How it works (see comments in each file):

- **`src/store.ts`** holds the live `world`. *Never edit it during a session* — as
  long as it isn't invalidated, the state inside survives every reload.
- **`src/tuning.ts`** is every feel number, pure data. Editing it is the safest
  reload: `loop.ts` imports it, `main.ts` accepts `loop.ts`, so on save the tick
  function is swapped and the new numbers apply next frame. Zero state loss.
- **`src/systems/*`** are pure functions `(world, input, dt, tuning)`. Same reload
  path — edit a system, it takes over next frame, state intact.
- **`src/render/scene.ts`** is the only heavier reload (it rebuilds the scene graph
  but keeps the world). You'll edit this far less than tuning.

## Simulation rate & smoothness

The sim runs at a **fixed 120 Hz** (`SIM_HZ` in `src/loop.ts` — the single source
of truth; bump to 240 there if you want). It's fully decoupled from rendering: the
accumulator always advances 120 discrete steps per real second no matter the display
refresh, so behaviour is identical on a 60, 120, or 144 Hz monitor. `MAX_FRAME`
clamps huge frame gaps (e.g. tab refocus) so it can never spiral.

Because the sim rate and your display refresh may not divide evenly (144 Hz is the
classic case), the renderer **interpolates** between the last two sim states by an
`alpha` factor. Toggle it with `interpolate` in `tuning.ts`:

- `interpolate: true` — smoothest motion on any refresh. Costs up to ~one sim step
  (8.3 ms) of visual latency.
- `interpolate: false` — renders the latest sim state for minimum input-to-photon
  latency; can micro-stutter if your refresh isn't a clean multiple of 120.

This is a taste call on a controller-feel prototype, so it's a knob, not a decision
baked in. Fly both.

## Time control (keyboard — leaves your controller hand free)

| Key | Effect |
|---|---|
| `Esc` | pause / resume |
| `.` | advance exactly one 120 Hz tick (auto-pauses) |
| `[` / `]` | slower / faster: 0.1 → 0.25 → 0.5 → 1 → 2 → 4× |
| `1` | snap back to realtime |

Slow-mo and single-step change *observation only* — the fixed 120 Hz steps are
identical, so what you inspect frame-by-frame is exactly what happens at speed.
(Held inputs — steer/boost/fire/charge — step cleanly; edge inputs like barrel roll
are best studied at 0.1× rather than single-step.)

## Architecture (causal / perceptual split)



```
input.ts ─┐
          ├─► systems/*  ──mutates──►  world.ts (plain data, engine-free)
tuning.ts ─┘                                │
                                            └──reads──►  render/scene.ts (three.js)
```

`world.ts` has no Three.js in it on purpose. The same state can be run headless in
Node (that's how the logic below was tested), rendered as text, or ported to Godot —
the renderer is just one consumer.

## What was verified vs. what you have to feel

**Verified without a browser** (the systems are engine-free, so they were stepped
headlessly in Node): ship movement + box clamp + banking, throttle ramp to boost,
barrel roll start/complete, primary fire + collision kill, charge-shot homing,
lock-on cone acquisition. Also a clean `tsc` typecheck and a clean `vite build`.

**Cannot be verified by me — this is your job at the controls:** whether it *feels*
good. The exact `lateralAccel`, `bankMaxRoll`, `fovBoostKick`, `camLerp`, `rollDuration`
that make it sing are numbers you find with the stick in your hand. Everything you'll
want to touch first lives in `tuning.ts`.

## First things worth tuning

- `bankMaxRoll` / `bankResponse` — how hard it leans into a turn (sells the whole feel).
- `fovBoostKick` / `boostSpeed` — the "shove" of boost.
- `camLerp` / `camDistance` / `camLateralLead` — camera is half the feel.
- `lateralAccel` / `lateralDamping` — tight vs. floaty stick.
- `rollDuration` — snappy dodge vs. showy spin.

## Known scope limits (intentional)

No terrain (space only), placeholder octahedron enemies, no enemy fire/damage yet,
no boss. Audio is procedural placeholder synth (swap for real samples later). This
spike is about *your* ship feeling good to fly and shoot.
