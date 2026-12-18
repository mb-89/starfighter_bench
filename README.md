# starfighter — feel spike

A controller-first, hot-reloadable prototype for testing the **core flight/shoot loop**:
does one sortie *feel* right for a hundred seconds? This is the *perceptual/tactical*
half only — the war/consequence layer is deliberately absent.

The fiction is one line long: a live-fire proving range in high orbit over a ringed gas
giant, one prototype strike fighter, hostile range drones, and the range's picket frigate
as the final exam.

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
hide gamepads until they're used), or play on the keyboard with one hand. Behind the
title card the autopilot is already flying the range: watch for a moment, then take over.

`npm run build` makes a static copy in `dist/` that runs from any folder on any web
server — no dev server, no network.

## Controls

The whole game plays with one hand on the left side of the keyboard. The keys are
shown as small icons on screen, so you always know which button does what — and the
icons switch to pad glyphs the moment you touch the pad (and back).

| Action | Gamepad | Keyboard |
|---|---|---|
| Steer | Left stick | WASD / arrows |
| Boost | RT | Shift |
| Brake | LT | Ctrl (or Z) |
| Gatling (hold) | A | Space |
| Artillery | X | C (or J) |
| Rocket (needs lock) | B | X (or K) |
| Barrel roll | LB / RB | Q / E |
| Pause | Start | Esc (or P) |

Boost and brake are analog on the triggers and drain one shared thruster tank. A barrel
roll is your defence: roll into incoming fire and the shots are batted back at whoever
sent them. On a touch screen a stick appears under the left thumb and the buttons under
the right.

## Weapons (feel identities)

- **Gatling** (held): a short spool-up, then a meaty high fire rate. Builds heat —
  ~5 s of continuous fire overheats it, which **hard-locks** it until it fully cools
  (~5 s). Watch the GATLING heat bar; it goes red when you've dumped it dry.
- **Artillery** (press): one heavy launch, one heavy AOE impact. The casing ejects a
  beat later (the *ping*), then a ~7 s reload. Single powerful shot with splash.
- **Rockets** (press, only while locked): homing, AOE, and scarce — you hold **2**,
  and one regenerates every 30 s. Acquire a lock (the box turns solid red), then fire.

Sound is synthesized in code (`src/audio.ts` and `src/audio/`): the gatling brrrt, the
artillery dunk→boom→ping, the rocket whoosh, plus a score that follows the fight. The
systems emit `GameEvent`s and the audio layer just reacts, so swapping any recipe for a
real sample changes nothing else. `M` mutes, `N` switches the music off.

## The sortie

About a hundred seconds, built to ask one question per weapon: dart formations (hold the
gatling), a debris field seeded with mine clusters (one shell clears a cluster),
interceptors and a gunship (lock, then rocket; roll their fire back at them), and the
frigate — four turrets, then a reactor core that only opens between sweeps of its lance.
Kill chains multiply the score; the debrief grades score, time, accuracy and damage.

`missionMode` in `src/tuning.ts` switches it: `"sortie"` (default), `"endless"` (the
waves loop and ramp, no debrief), `"sandbox"` (an empty range: just you, the stick and
the numbers).

## The whole point: bumpless hot reload

Open `src/tuning.ts`, change a number, hit save. **The ship changes mid-flight** —
position, velocity, enemies, and the WebGL context all persist. That's the loop:
fly, tweak, feel, repeat, without ever restarting. While you are in your editor the
autopilot keeps the ship alive; touch the controls and it hands the stick straight back.

How it works (see comments in each file):

- **`src/store.ts`** holds the live `world`. *Never edit it during a session* — as
  long as it isn't invalidated, the state inside survives every reload.
- **`src/tuning.ts`** is every feel number, pure data. Editing it is the safest
  reload: `loop.ts` imports it, `main.ts` accepts `loop.ts`, so on save the tick
  function is swapped and the new numbers apply next frame. Zero state loss. The HUD
  names the keys that changed.
- **`src/systems/*`** are pure functions `(world, input, dt, tuning)`. Same reload
  path — edit a system, it takes over next frame, state intact.
- **`src/render/scene.ts`** (and everything under `src/render/`) is the only heavier
  reload: it rebuilds the scene graph on a fresh canvas but keeps the world. The HUD
  and the audio rig rebuild the same way.
- Even `src/main.ts` and `src/input.ts` swap in place — a key held through the reload
  stays held. If a reload ever has to be a full page load, the dev build restores the
  sortie from a snapshot, so you still land where you were.

`npm run hmr-check` proves all of this in a real browser: it edits each kind of file
under a running sortie and checks that the page never reloaded, the world object is the
same one, the sim kept counting and exactly one canvas is left.

No editor at hand (the static build, a second screen)? Press `T`: the same numbers as
live sliders, generated from `tuning.ts` itself, with a "copy changes" drawer that hands
you the edited lines to paste back into the file.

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
| `,` | step **back** one tick (hold to scrub) |
| `/` | instant-replay loop: your last 5 s of stick, re-flown again and again |
| `[` / `]` | slower / faster: 0.1 → 0.25 → 0.5 → 1 → 2 → 4× |
| `1` | snap back to realtime |

Slow-mo and single-step change *observation only* — the fixed 120 Hz steps are
identical, so what you inspect frame-by-frame is exactly what happens at speed.
Edge inputs (a barrel roll, a shell) are latched until a step consumes them, so they
single-step as cleanly as held ones.

The sim is deterministic, so the game keeps a **flight tape**: the stick of every step
for the last 30 s. `,` walks back along it tick by tick and `.` walks forward again
through exactly what happened. `/` loops your last seconds of flying **under the live
tuning** — fly a turn once, start the loop, then edit `bankResponse` and watch the same
stick input fly differently lap after lap. Unpause in the past and you take over from
there.

More feel tools, all on the keyboard:

| Key | Effect |
|---|---|
| `T` | live tuning sliders |
| `G` | feel graphs: stick → velocity → bank, throttle, gatling heat, frame pacing |
| `H` | controls card |
| `O` | autopilot on / off |
| `U` | clean screen (HUD off) |
| `9` / `0` | quick save / quick load of the whole world |
| `Backspace` | restart the sortie |
| `M` / `N` / `F` | sound / music / fullscreen |

## Architecture (causal / perceptual split)

```
input.ts ─┐                                             ┌─► render/*  (three.js)
          ├─► systems/*  ──mutates──►  world.ts ──reads──┼─► hud/*     (DOM)
tuning.ts ─┘   (pure, 120 Hz)      (plain data,          ├─► audio.ts  (Web Audio)
                    │               engine-free)         └─► haptics.ts (rumble)
                    └──emits──►  GameEvents ("what happened") ──────────┘
```

`world.ts` has no Three.js in it on purpose. The sim only mutates plain data and says
*what happened*; the renderer, the HUD, the sound and the rumble each decide how that
looks, sounds and feels, and the sim never knows they exist. The same state can be run
headless in Node (that's how the logic below was tested), rendered as text
(`npm run sim` prints a sortie as a timeline with ASCII views), or ported to another
engine — the renderer is just one consumer. Each consumer is fenced: if one throws, the
others keep running and the HUD says which one fell over.

| Where | What |
|---|---|
| `src/world.ts`, `src/tuning.ts` | the state and every feel number |
| `src/systems/` | the sim: flight, weapons, lock-on, collision, damage, drones, debris, the frigate, the mission script, the autopilot |
| `src/loop.ts`, `src/tape.ts`, `src/store.ts` | fixed-step loop, time control, flight tape, the reload-proof anchor |
| `src/render/`, `src/hud/`, `src/audio/`, `src/haptics.ts` | the four consumers |
| `tests/` | headless sim tests (`npm test`) |
| `tools/` | the checks below, the screenshot and video tools, the launchers' helper |

## What was verified vs. what you have to feel

**Verified without a browser** (the systems are engine-free, so they are stepped
headlessly in Node — `npm test`): ship movement, box clamp and banking; throttle and the
thruster tank; barrel roll, its deflect and its mercy frames; each weapon's identity
(spool, heat, hard lock, reload, the casing delay, rockets refusing without a lock,
homing, splash, the rack of two and its 30 s regen); lock-on acquisition and loss; every
drone type; the debris corridor (never a wall); the frigate's whole fight; the mission
script, scoring and ranks; determinism (same seed and stick, same sortie — which is what
the flight tape rests on); the fixed-step loop, latched inputs and time control. Also a
clean `tsc` typecheck and a clean `vite build`.

**Verified in a real (headless) browser:**

| Check | What it proves |
|---|---|
| `npm run hmr-check` | the hot reload is bumpless for tuning, systems, renderer, HUD, audio, `main.ts`, `input.ts` |
| `npm run pad-check` | a standard gamepad flies every control; glyphs, rumble and device hand-over work |
| `npm run dist-check` | the static build runs inside a sandboxed frame with storage and gamepads blocked |
| `node tools/audio-check.mjs` | every sound rendered offline and measured (levels, clipping, timing of the dunk → boom → ping) |
| `npm run shot`, `npm run capture` | deterministic screenshots and frame-exact video of any moment of a seeded sortie |

**Cannot be verified by me — this is your job at the controls:** whether it *feels*
good. Nothing here was flown by a human hand: the numbers in `tuning.ts` are a
considered first guess, the autopilot is the only pilot the balance has met, the sound
was measured but never listened to, the frame rate was only ever seen on a software
renderer (so the 120 fps target rests on draw-call and fill budgets, not a measurement),
and the Windows and macOS launchers were written carefully but only the Linux one was
run. The exact `lateralAccel`, `bankMaxRoll`, `fovBoostKick`, `camLerp`, `rollDuration`
that make it sing are numbers you find with the stick in your hand.

## First things worth tuning

- `bankMaxRoll` / `bankResponse` — how hard it leans into a turn (sells the whole feel).
- `fovBoostKick` / `boostSpeed` — the "shove" of boost.
- `camLerp` / `camDistance` / `camLateralLead` — camera is half the feel.
- `lateralAccel` / `lateralDamping` — tight vs. floaty stick.
- `rollDuration` — snappy dodge vs. showy spin.

Press `G` while you do: the response strip draws your stick against what the ship did
about it, so "floaty" and "twitchy" become shapes you can see. Then use the `/` loop to
fly the same input against each new number.

## Open points

This prototype was stopped at a spending cap, not at "done". What is known to be open:

**Never reviewed.** An adversarial review in seven parts (look, HUD/UX, fidelity to the
brief and code hygiene, hot-reload robustness, simulation correctness, performance,
feel) was started and cut off before it returned a single finding. Everything below the
tests and browser checks listed above is unreviewed code.

**Balance has only met the autopilot.**
- The autopilot (`src/systems/bot.ts`) is a first version with no tests of its own. It
  flies ten seeded sorties without dying, in 96–100 s, always for an S rank — so the
  ranks are not calibrated for a human yet (`rankParScore`, `rankParTime`, `rankS`…).
- It barely uses the roll (0–2 per sortie) and never overheats, so deflect and heat
  management are untested as *play*, only as rules.
- The frigate was toughened once by the numbers (`bossCoreHp` 120 → 260, `bossTimeout`
  34 → 48 s): the autopilot now needs about 26 s and two to three lance cycles. Whether
  that is right for a person is a guess.
- `npm run sim -- --seeds 1..10 --set key=value` is the tool for this pass; a
  `tests/balance.test.ts` that pins its outcome does not exist yet.

**Lanes that ended without a final pass.**
- HUD: phone / portrait layouts were mid-polish; the tuning panel can cover HUD parts
  when open (no docking).
- Audio: three thresholds of the offline bench were relaxed by hand (music duck depth,
  gatling rhythm at fast time scales, score level under the guns) rather than fixed in
  the sounds; the full bench was last run before those edits.
- Stage: the frigate fills about a third of the frame at its hold distance — a longer
  lens or a nearer `bossHoldZ` may sell its size better.
- Effects: the screen flash has no ceiling when many kills land in one frame; flying
  through a fireball at boost was never looked at.
- Frigate: the fitted armour plates are tied to the current model; `bossBeamLock` near
  its upper clamp shortens the lance telegraph.

**Tools.** `tools/shot.mjs` fails when a stage script steps the sim hundreds of times
in one call. The JS bundle is ~890 kB (three.js is most of it) and is not split.

**Never done at all.** A human at the controls; a real GPU (frame rate), a physical
gamepad (the check uses a simulated one), anyone listening to the sound, the Windows
and macOS launchers, a trailer video.

## Known scope limits (intentional)

No terrain (space only), one sortie, one boss, no pickups, no story, no menus beyond a
title and a debrief. Models are built in code and sound is synthesized in code — both
are placeholders with opinions, made to be replaced. Touch controls exist but this is a
controller game. This spike is about *your* ship feeling good to fly and shoot.

Bundled third-party work: three.js (MIT) and the B612, B612 Mono and Big Shoulders
Stencil Display typefaces (SIL Open Font License); their licence texts ship in
`third-party-licenses.txt` next to the build.
