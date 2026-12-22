# Handover: starfighter_bench

**Read `design-input/PRINCIPLES.md` first:** every principle the owner has set, in one file.

For the next agent (or person) who works on the benchmark. Last updated 2026-12-22 (the formation, the reactor in free flight, the way down).

## State

- The benchmark runs; what the entries did, their play tests and the lessons are in `judging/`
  (**not for a run that builds an entry**).
- This branch is `main` (made the repository's default branch by the owner).
- Branch `seed` holds the seed: the feel-spike prototype from the owner's `starfighter.zip`,
  unchanged. It was the starting point and the only design input of all three series 1 entries,
  and is the starting point of later series. The benchmark measures it as a baseline
  (`baselines` in `bench/config.json`), so the report shows what each entry added.
- Which series gets what: `briefs/README.md`. Series 1 and 2 get the seed only, series 3 and later the
  design input too. Series 3 is closed after run 3.2; the next one is series 4, once the owner has
  added the new design input (`briefs/v4/README.md`).
- A new run: a new session with `/bench-build <series>`, nothing else to explain.
- Reticle drafts (the power triangle) are on the owner's claude.ai design canvas; their source
  and status are in `design-output/proposals/reticle-drafts/` (draft D is the current direction).
- The engine workbench (owner-directed, not an entry) is in `design-output/engine/`, playable as a private
  artifact; see "The engine track" below.

## The engine track (owner's plan, 2026-12-20): started

Before more benchmark runs, the owner wants the engine built and tuned with them, system by
system (`briefs/README.md`, "Where this is going"). This is owner-directed development, not a
benchmark entry. It lives in **`design-output/engine/`** on this branch (the session may push only here; a
separate `engine` branch would need the owner's go-ahead). Its own `design-output/engine/README.md` explains
the build, keys and architecture.

**Artifact (private to the owner):** "Starfighter engine",
https://claude.ai/artifact/7BhVHAM2KHYX3kvdp1mqqA, slug `32153893-ea8c-467a-8170-956b94d99569`.
Capabilities `db` and `assets` (no `ui` claim, so the owner keeps the Comment button: a comment
wakes the chat). three.js loads from jsdelivr (pinned 0.168.0, import map), so a publish carries
only our files.

**Done in engine v1 (2026-12-20):**
1. Workbench: deterministic 120 Hz sim with packed inputs; systems as modules with their own
   build file (`dist/js/sys-<name>.js`); variant switchboard + panel (sky: galaxy band / seed
   stars; warp camera: swing / cut; ship: seed); state kept across a republish via `claude.hot`.
2. Title in the warp (void, Dutch angle, fluorescent light, a point behind) → warp out (pass,
   flip, hold, open, loom, settle: 3.5 s) → training ground (seed flight model above a planet,
   galaxy band, three nebulae, parallax star layers, dust) → Esc warps back in to the title.
3. Frames: `sceneTick` shown top left with the phase name; `,` `.` step (hold scrubs, Shift ×10);
   "Go to frame" in the panel; `#warpout-17` opens a frame paused (the page writes the hash on
   pause). The timeline numbers are the `OUT` / `IN` tables in `src/systems/warp/timeline.ts`.
4. Recorder: last 60 s, inputs + 1 s keyframes; seek, step, scrub slider, replay, take over.
   `npm run test:sim` checks exact rebuilds (195 seeks).
5. Screenshot (`C`): PNG with the frame written on it, to the clipboard; on claude.ai also to
   assets + db doc `shots/<scene>-<frame>-<id>`. On pause and steps the page writes db doc
   `state/current` (scene, frame, phase, tick, variants, a copyable `ref`).

**Owner feedback, round 1 (2026-12-20), done:** a "Workbench" button stays when the panel is
hidden; the planet no longer slides sideways after the drop: you fly straight at it, it only
grows along one direction (`PLANET_FINAL`, `PLANET_APPROACH` in the timeline), and moving toward a
part of the scene comes later, slower; the warp border is ragged and writhes with short fingers,
a perfect circle only when fully closed or open (variant "Warp border": ragged / circle). The
owner wants to step through the animation and then talk details.

**Round 2 (2026-12-20), done:** owner rules now in `NOTES.md` and `DESIGN.md`: simulate what can
be simulated (ODEs with parameters), generate instead of shipping assets, sliders for what is
being tuned. The planet approach is an ODE in the sim (`src/sim/warp.ts`: dv/dt = -v/τ,
dL/dt = -v, low-orbit point below-right). The warp-out opening is a simulated tear: a spring rip
that pulls back, then a runaway full tear, drawn as a jagged slit while small. Panel sliders:
"Warp timing", "Planet approach", "Sky" (Copy button puts the values in the clipboard for the
chat). New default sky "Photo" (`src/systems/sky/photo.ts`): one distinct band from the planet's
horizon, dark rifts, seeded red nebulae, overexposure curve. `WORLD_V` is 2 (old saved worlds
reset to the title).

**Round 3 (2026-12-20), done:** the opening is one simulated process for both directions
(`openTimes` / `tearStep` in `src/sim/warp.ts`): leaving the warp, real space opens ahead;
entering it, the void opens ahead and wraps round you; same shape, small seeded variation per
warp (slider "Variation per warp", seed = the tick the warp started). The shape is a round hole
with short fingers and ragged lips; the slit-shaped tear was tried and dropped (owner). The
planet approach stays the round-2 one (owner liked it with their slider values; the two-stage
"stop at ¾ screen, then tilt into orbit" was tried and taken out). Crisp, not mushy: the planet
shader adds noise octaves down to the pixel with one-pixel edges; clouds are their own shell;
air is computed per ray, a thin layer below the orbit (top 0.006 radii, orbit ≥ 0.01), so it
shows as a thin line on the limb and never tints the sky (the old halo shell put the camera
inside it: the "too blue" sky near the planet). The photo sky is black between the stars and
the band is made of star layers (densest where the galaxy is), each star a pixel-sharp point;
nebulae have torn, sharp-edged structure. The owner's slider values are now the defaults.
`WORLD_V` is 3.

**Round 3b:** the Milky Way is only stars: seven star layers, coarse/bright to fine/faint,
far denser in the band; each star a sharp point with a small bloom. Stars too small to tell
apart add their light, but only in the band (so the black between field stars stays black).
Sliders "Stars (how many, everywhere)" and "Milky Way: how dense its stars". Fingers on the
warp edge writhe slower. Owner's new values are defaults (warp contract 0.1, gap 0.6, open
1.1; orbit altitude 0.04; sky seed 35, width 0.04, rifts 0.7). Later (owner): planet borders
and clouds (clouds are opaque now; the owner asked whether they are transparent).

**Round 3c:** sky sliders "Milky Way: glow between its stars" (the unresolved light, default
0.4 of before), twinkle (how many stars, how strong, how often each one flares; scene clock,
so paused frames stay still) and "Parallax of the near stars" (scales the two drifting point
layers). Owner's values: stars 1.3, width 0.03.

**Round 3d:** each slider group has a **Keep** button: the group's current values become the
defaults in that browser (Reset goes back to them) and are written to the db doc
`params/defaults`. To bake them into the code, `db_get params/defaults` and change the `def:`
values. Owner's values of 2026-12-20 12:07 are baked in (sky glow 0.35, parallax 0.9, twinkle
0.4 / strength 0.4 / often 0.3, warp contract 0.05).

**How to work with the owner:** they say "warpout 240: ..." or paste a shot. Read
`state/current` (`db_get`; it holds the current slider values too) and `params/defaults`
(what they kept) to see where they are and `shots` (`db_list`, then `read_asset`) for
saved shots. Render the same frame headless: `npm run build && npm run frame -- warpout 240`
(PNG in `design-output/engine/out/`). Change, build, then republish only the changed files with
`publish_files` (patch mode, `base_version` = last version). The open page reloads and comes
back where it was.

**Not done / next:** no sound (the warp should be anechoic, the drums come later); no gamepad
test on real hardware; the ship is still the seed's primitives (the tips' ship shapes come
later); title wording is fine as it is (owner: just the title and "Enter"). Costs: below. **Next (owner, 2026-12-20): the ship design**
(we look at it all the time); then the triangle reticle and energy rules (`DESIGN.md`).

## Engine session 2 (2026-12-20): the garage and ship draft A

Session https://claude.ai/code/session_01HPuFoH6L6Vgc7ERjNnXNsf, branch
`claude/intelligent-cray-2tsu9h` (continues `claude/relaxed-johnson-7qp6ak`).

**Owner's input on the ship** is in `NOTES.md` section 10: Serenity-sized; Star Wars worn;
Armored Core guns; F-Zero racer form (Captain Falcon's glider), big, our own; a parametric CAD
model with moving parts, shaped from numbers; CAD-like sketches extruded to 3D; a garage mode
with sliders and parts dragged by hand; Claude sees what the owner did.

**Done:** the forge (`design-output/engine/src/forge/`, see `design-output/engine/README.md`) and ship draft A
(`design-output/engine/src/systems/ship/draftA.ts`): 46 m, a long low chamfered wedge hull, set-back canopy,
two engine pods on wings with intakes, exhausts, vents and canted fins, a main thruster with
four cover petals, two heavy guns on the pods (housing, shrouded barrel, heat-sink fins,
muzzle brake, recoil cylinders, ammo box). Poses: guns stowed/deployed, main thruster open
(100 % drives), hunker (100 % shields). The garage opens with `G`, the panel button or
`#garage`, and comes back to it after a republish. Draft A is the default ship in flight.

**How to work with the owner on the ship:** `db_get state/current` (view, selected part, all
`a.*` values), `db_get garage/log` (what they changed, slider or drag), `db_get params/defaults`
(what they kept; bake into the `def:` values in `draftA.ts`), shots as before. Render the same
views headless: `npm run build && npm run frame -- garage 34 front side top --p=a.podX:9`.

**Decided with the owner (2026-12-20, later):** real CAD (replicad on OpenCascade, WebAssembly)
as the design tool, kept out of the game. The garage loads the CAD only when it is open; ships are
data, not code: an export per ship (JSON, the asset store takes no binary 3D files) uploaded to
the artifact's assets, its id in db doc `ships/<name>`. The game loads that file and can swap
the model while flying ("Load new model", or on a db `onSnapshot`), with no republish.

**CAD test** (`design-output/engine/src/cad/`, page `#cadtest`; the same `test.js` runs in Node via
`replicad` in devDependencies): sketch → extrude, loft through sections, boolean cuts and
fuse, chamfers (all edges; with an edge filter), mesh and edge lines, and a ship file through
assets → db → fetch back. All pass in Node and in headless Chromium (CDN blocked → falls back
to the artifact's own `cad/replicad_single.wasm`, 22.9 MB, published as a file). Results on
claude.ai land in db doc `cadtest/result`. Learned: (1) the loader has no `wasmBinary` option;
pass `instantiateWasm`; (2) a CAD mesh has vertices only on face borders, so worn edges must
be computed per pixel (distance to the face's border edges via barycentrics), not per vertex;
(3) six vent cuts one by one 835 ms, as one sketch and one cut 436 ms (Node).

**CAD test result on claude.ai (owner's Claude desktop app, Windows):** all modelling steps
pass (vent cut 373 ms), upload of the ship file 481 ms, db note, fetch back: the path works.
The CDN fetch of the WebAssembly is blocked there (expected: connect-src); the artifact's own
copy loads in 1.35 s and compiles in 0.1 s.

**Camera changes (owner, same session):** title camera behind and beside the ship, the ship
points at the bright point ahead (`points.front` is now the bright one); warp out has no
pass/flip any more (`LAUNCH_END` 0.6 s, then hold): the tear opens in the title's view and the
camera cuts ("cut") or swings in 0.75 s ("swing") behind the ship after the drop. Chase camera
in `src/sim/camera.ts` with sliders (height 1.5, distance 12, follow 0.82, look 0.9): low,
Lylat Wars style, and it follows the ship so the ship stays on screen. `WORLD_V` is 4.

**Later the same session:**
- **The garage is gone from the game** (owner: "we don't need it there anymore"). Its job is
  now the **CAD workbench** (`design-output/cad-workbench/`, own README, own artifact "CAD workbench", slug
  `daf67497-daa7-4f22-b119-8d5e6bf94427`, db + assets). Draft A is rebuilt there in real CAD
  (`public/models/drafta.js`: lofts, real cuts for vents, intakes, exhausts and muzzles, 2D
  outlines extruded for fins, plates and wings, paint bands as a thin skin cut to shape).
  Sliders, drag parts in the flat views, drag sketch handles; everything the owner does is in
  its db (`state/current`, `log/drafta`, `params/drafta`, `marks/*`, `exports/drafta`).
  A full build is about 1.5 s (Node) / 1.9 s (headless Chromium); each part is cached by the
  numbers it `uses`, so one change rebuilds 15–800 ms. The game still flies the forge's Draft A
  (`design-output/engine/src/systems/ship/draftA.ts`, its sliders no longer shown); next is loading the
  exported mesh instead.
- **Title camera** set by the owner and kept ("how I imagined it"): camera 4.9 m left, 4.15 m
  up, 8.65 m behind, aim −1.05 / +0.7, tilt −0.02. Chase camera height 1.65, follow 0.8.
  Draft A body 11.6 × 3.95 m, canopy 3.1 wide, 0.95 high (owner's values, in both models).
- **Screen edge:** no spring box any more. The ship stops where its centre meets the window's
  edge (half the ship may leave), from the chase camera's numbers and the window's shape
  (`screenBox()` in `sim/camera.ts`; `setAspect` from the renderer). `tools/edge-check.ts`.
- **Warp in:** the ship keeps its course and the camera its place relative to the ship (the
  real, lagging camera and its field of view, stored in `w.from` when the jump starts;
  `WORLD_V` 5) until the void is all round you; then it cuts or swings to the title view.
  `tools/warpin-check.ts` prints the ship's place on screen through the jump.

- **Draft B** (`design-output/cad-workbench/public/models/draftb.js`, the owner's second round, NOTES.md
  "The ship, second round"): thick straight back, iris main thruster (9 blades on pins, tucked
  into a chamber behind the lip), small thrusters on the back, deck boosters, centre structure
  top and bottom, split side wings, guns on the shoulders for now. Model `modes` (battle,
  high speed, warp) are buttons in the workbench and go into the export for the game.
- **Warp target** shows as soon as the rift opens (warp in).

**Next (proposals for the owner):**
1. The game loads the workbench's exported mesh (`exports/drafta` → copy the file into the
   game artifact's assets), with "Load new model" in flight; worn paint per pixel from the
   edge lines (CAD meshes have vertices only on face borders).
2. More sketches as the source of shapes (hull side profile and plan drawn as outlines, not
   only sections), and a sketch editor that adds points.
3. Concept-art render from the model: a camera and lights preset with a stronger look (rim
   light, depth, grain), saved as a shot.
4. Weapon bay doors (the stowed guns now sink into the pod top) and landing gear.
5. Offline / install: three.js still loads from jsdelivr; ship it as one of the artifact's own
   files if the installed app must work offline.

## Cost of the 2026-12-20 session (engine track)

Counted with `node bench/count-cost.mjs <transcript> --since … --until …` at list prices
(`bench/prices.json`), one session, no sub-agents, Opus 5.5. Not counted: the request that
compacted the context (it leaves no usage line), so the real total is a little higher.

| Part | Time (UTC) | API calls | Output tokens | Cost |
| --- | --- | ---: | ---: | ---: |
| Before the engine: judging the entries, benchmark, design input, `DESIGN.md` | 07:43–10:59 | 188 | 231k | $17.84 |
| Engine v1: workbench, title, warp out/in, training ground, recorder, artifact | 10:59–11:21 | 54 | 128k | $6.63 |
| Warp, planet approach and sky, rounds 1–3d (with the owner playing) | 11:21–12:30 | 124 | 148k | $10.81 |
| **Whole session** | 07:43–12:31 (288 min) | 371 | 509k | **$35.61** |

So the warp system as it stands (engine v1 plus the tuning rounds) cost about **$17.4**.
Cost by kind for the whole session: cache reads $16.90, output $10.18, cache writes $8.53.

## After run 3.2 (2026-12-21): the game on `main`

`design-output/engine/` now holds the whole game: run 3.2's level, sound, fleet and rules, merged with
the planet system that `main` had meanwhile, plus what the owner asked for after playing.

- **Artifact (private to the owner):** "Starfighter", https://claude.ai/artifact/C2ASMwmkBupvZzKtE347e2,
  slug `593e15bf-2c26-46db-8001-5f3d848499b3`.
- **Ships** (pause menu, or `?ship=<id>`): `draftc` (as drawn); `draftc2`, `draftc2b`, `draftc2c` (the same hull
  with softened lines, heavy guns and a new front: chisel, ram, fork); `bulwark2` (one lean hull, no
  nacelles, no slabs); `heron`; `bulwark`. The fronts are `cad-workbench/public/models/fronts.js`, chosen by
  the "Front" slider of `draftc.js`. The owner has not picked one yet.
- **Warp:** variant "eaten" (default): the void bites into real space and drags it in, and real space
  bites back coming out. Real space is drawn into a picture of its own for that (`render/renderer.ts`). The
  void has **no colour**: no tint in its shader nor in its light on the ship.
- **Touch** (`src/core/touch.ts`): stick under the left thumb, buttons under the right, the triangle is a
  control itself (tap a corner, tap the middle, drag). It produces the same packed input as the keys. Held
  upright, the page lies on its side. Test: `node tools/phone.mjs` (`--size=390x844` for upright).
- **Not checked by an agent:** on a real phone, a real graphics card, by ear.

**Next, in the owner's order (2026-12-22; their words are at the end of `design-input/NOTES.md`):**

1. **Controls.** Started 2026-12-22: controller first, keys as the fallback, everything mappable in the pause menu
   (`src/core/binds.ts`, `src/core/pad.ts`; table in the engine's README). Chrome and Edge have their own driver
   for the Switch Pro Controller (USB and Bluetooth, sticks calibrated, rumble). The owner's real one
   works on the game's page (2026-12-22); `tools/pad.mjs` tests with a simulated one. The owner's own layout
   is in (B fire, Y shield, X missiles, A boost, ZL/ZR bank and double press to roll, power on the free stick in a
   triangle that opens in the middle). The reticle shows
   the hull as a circle, shield and boost left, weapons and missiles right; ships left (three per level) and score top left; the other draft is in the pause menu, "Display". After the play test on
   2026-12-22: the camera is half as far away (`cam.dist` 6; `keepIn` in `src/sim/camera.ts` keeps the ship on the
   screen), enemies have a thin red border (`src/systems/level/mark.ts`), each frigate lays its own flak and takes it
   along, no gun fires from closer than 0.7 s, hazards turn from red to yellow when the power is right, warnings
   beep once. Asked for later: danger zones with a border too; a way to look into the owner's own flights.
   A controller press does
   not unlock sound in every browser: one click or key does. Then the balance of heat (`E` in `src/sim/mission/energy.ts`, the
   heat per shot in `player.ts`).
2. **No freezes.** The owner saw it when the big ship came into view: about half a second. Measured with
   `node tools/hitch.mjs` (jumping to the start of the level, where the dreadnought is in sight; software
   rendering, median frame 69 ms): one frame uploads 11 MB and waits 222 ms for four shader programs, and a
   600 ms frame follows, whose cause is not known yet. Later, the first of a new kind of thing often links another
   program or uploads 1 to 3 MB in one frame. `level/index.ts` does compile on the title (`gl.compile`), but that
   evidently misses programs and uploads no meshes. A ship change has the same problem (370 ms, 210 to 240 of it
   shaders, 27 ms unpacking the mesh).
   - A frame is 16.7 ms, so even the 27 ms is too much. Everything goes in steps of a few milliseconds over many
     frames, on the title or in the warp: unpack in slices or a worker, `compileAsync` with the real lights and
     targets, upload a few meshes per frame, and only then show. Far away, a light version of the big ship.
3. **Warp border, simplified: done, to be judged by the owner.** `src/systems/warp/void.ts`: the eater is a tube round
   your course whose end, with a few big fingers, comes over you; one solid line, thick where the edge comes at you;
   real space is drawn out toward it. Sliders "Warp border" (`maw.*`). The old variants (eaten, ragged, circle) are gone.
4. **Something behind the iris:** `drive()` in `cad-workbench/public/models/shipkit.js` is a cup 1.2 m deep with a
   flat disc at its end (both Bulwarks and the Heron). Draft C's own iris has a deeper bore, also
   with a flat end. It needs something believable to look into, no deeper than the eye gets.
5. **Sound:** wait for the owner to name the sounds.

## Rules

- **What goes where (owner, 2026-12-21):** a run's result lives on its own `entry-*` branch, unchanged.
  Everything that can stay goes on `main`: design input, design work, systems worth keeping, lessons.
  A design session is not finished before it is on `main`. Before a run or a session starts from an
  older commit, check what `main` decided since (`git log <start>..origin/main -- design-input`).
- Entries live on `entry-*` branches and are never
  checked out in this folder (the runner uses `.bench-work/`).
- On an entry branch, the only change allowed is its `bench.json` (and only to add records,
  marked `retrofitted`). Never change an entry's game code: that would change what is measured.
- A collector that changes what it measures raises its `version`.
- Costs are list-price equivalents. Prefer `transcript-count` (`bench/count-cost.mjs`) over
  self-estimates; record the method.
- Compare entries within a series only (`briefs/README.md`).
- Design and engine sessions (owner-directed) end on `main`. Afterwards, the `claude/*` session
  branches are deleted with `scripts/delete-merged-claude-branches.sh`, which only deletes branches
  fully merged into `main`. A cloud session cannot delete branches itself: the proxy refuses it.

## How to

- Run: skill `bench-run`, or `node bench/run.mjs`.
- Add a measurement: `bench/README.md`, "Adding a measurement".
- Start a new run: `/bench-build <series>` in a new session (skill `bench-build`).
- Record a play test: `judging/ratings/README.md`.

## Open decisions (owner)

1. **Review `design-input/DESIGN.md`.** Written from the owner's notes (`NOTES.md`);
   the scope order at its end is a proposal. Owner also confirms the keyboard layout is the
   run's call.
2. **Freeze series 4:** when the design input is complete, set the start commit in `briefs/v4/README.md`.

3. **System tasks.** The owner wants to tune the game system by system on a
   shared engine and reuse what works (`briefs/README.md`, "Where this is going"). Decide what a
   series of system tasks looks like: which engine commit is frozen as the start, one brief per
   system, the same budget for each setup.

4. **Budget or no budget: decided, no cap** (`design-input/PRINCIPLES.md` §8). Series 1 had no cap: one run spent
   $31, another $535. Run 3.1 has a $40 cap. Once its result is in, compare and decide whether
   a cap belongs in the brief at all. Same discussion: the brief as baseline plus "make a cool
   game" (`design-input/PRINCIPLES.md` §8), with no unbuilt design in it.

## Ideas for the next measurements

- **Human-limited pilot owned by the benchmark.** Series 2 asks each entry for its own
  human-limited bot (`RULES.md`). Entries could tune that bot to flatter themselves; a pilot that
  the benchmark supplies and drives through `window.__bench` (state) and keyboard events would
  be fairer. Needs an agreed probe and a real GPU or a slowed-down clock.
- **Frame rate on a real machine.** Headless Chromium here renders in software (5-12 fps). Run
  `node bench/run.mjs --only browser --force` on the owner's machine with a GPU, or add a
  collector that reads frame times on a real GPU.
- **Blind play tests.** Random order, cost hidden, 3-5 players, `ratings/` format.
- **Maintainability.** Give each entry the same follow-up change (e.g. "add a fourth weapon")
  with a fixed agent and budget; record whether it succeeds and what it costs.
- **Structured results from existing sims.** The series 1 sims print text, not `BENCH_RESULT`;
  a collector could parse their formats if the numbers are wanted in the table.


## Draft C and the game (same day, later)

- The owner drew Draft C (design-input/sketches/owner-sketch-draft-c.png) and marked
  corrections on screenshots (design-input/marks/). The model is
  design-output/cad-workbench/public/models/draftc.js, revision 4: flat octagon body, set-in
  back with rim, a real iris, spoilers, stub wings + flaps, four guns on gimbals
  in the corner bays (doors slide in), radiators that glow with heat, six
  rockets on top with ready lights, six drones underneath. NOTES.md has every
  correction in the owner's words.
- Workbench: modes play `steps` in order; motions take `range`; parts can
  `glow` with a pose; each model keeps the owner's changes across model
  switches (db `work/<model>`, dropped when a model's `rev` in
  models/index.json goes up, i.e. when Claude has worked them in: always copy
  the owner's values into the file before bumping `rev`).
- The game flies its exports (one file per design): `node tools/export.mjs draftc --game`,
  then build and update the engine artifact (design-output/engine/src/systems/ship/imported.ts).
- Next: the barrel feed (owner will draw), gun firing rules (1 gun, 2 over 70 %
  heat, 4 in overdrive), rockets and drones in play, a smaller ship file.

### Drives (2026-12-20)
- **Where the flames are drawn:** design-output/engine/src/systems/ship/flames.ts, from the ship file's `exhausts`. design-output/cad-workbench/src/flames.ts is a copy; change both.
- **What drives the ship's shape:**
  - `world.fold` (sim/warp.ts `foldStep`) sets the configuration;
  - boost only sets `View.burn`;
  - the "drive.energy" slider stands in for the energy system.
- **Seeing a boost in a frame:** `node tools/frame.mjs training 300 --eval="__engine.world.speed=110"`.

### Silhouette proposals (2026-12-20)

Draft C rev 7: silhouette params (`nacGap`, `nacWeb`, `frontNarrow`, `dorsal`, `dorsalRun`,
`wingDih`, `tailOut`, `tailW`) are 0/off by default and set by the proposal buttons; "Current"
is generated from the params' defaults at the end of draftc.js. `draftc-base.js` is the frozen
baseline. The render tool has `top`, `side` and `back` cameras for silhouette checks
(`node tools/render.mjs draftc "3d@:top" "3d@:side" "3d@:back" --p=…`). Before bumping a model's
rev, copy the owner's saved values (db `work/<model>`) into the file.

## Cost of the ship design session (2026-12-20, 12:31–16:16 UTC)

The same cloud session continued after the engine and warp design session (costed above,
$35.61). Counted with `node bench/count-cost.mjs <transcript> --since … --until …` at list
prices (`bench/prices.json`), Opus 5.5, no sub-agents. The parts are split at the commit times.
Not counted: the requests that compacted the context (they leave no usage line), and this
closing turn, so the real total is a little higher.

| Part | Time (UTC) | API calls | Output tokens | Cost |
| --- | --- | ---: | ---: | ---: |
| Garage, ship draft A, title camera, CAD workbench (replicad) as its own artifact | 12:31–13:42 | 207 | 279k | $19.67 |
| Drafts B and C (owner's sketch), revisions 1–4: iris, guns on gimbals, doors, radiators, rockets, drones; the game flies the latest ship | 13:42–15:10 | 162 | 216k | $15.36 |
| Drive flames and trails, warp switchover (fold up before, unfold after), title distance | 15:10–15:27 | 68 | 65k | $5.27 |
| Shield lance, refinement proposals A–D, baseline (A + C), gimbal fix | 15:27–15:55 | 57 | 81k | $5.99 |
| Silhouette research and proposals, real nacelle pods, the interceptor chosen | 15:55–16:16 | 72 | 73k | $6.17 |
| **Whole ship design session** | 12:31–16:16 (220 min) | 563 | 711k | **$52.21** |

(The parts add up to a little more than the whole because a call at a boundary falls in both
windows.) Cost by kind: cache reads $26.93, output $14.21, cache writes $11.06. The drives and
warp switchover row ($5.27) is engine and warp work done during the ship session. With it the
engine and warp work comes to about $40.9, and the ship design alone to about $46.9.
Both design sessions together (engine and warp, then ship): **about $87.8**.

The result: Draft C rev 8, "the interceptor" (owner's choice from the silhouette proposals,
without the fin). It is 30 m long and 11 m wide, the nose sits far ahead, and the bigger swept
wings tilt 16° down. Behind it are the owner's sketch, revisions 1–7, the lance, the grille and
the winglets. The baseline before the silhouette round is kept as `draftc-base.js`.

After the table was written, the owner asked for three small things in the same session (about
$4.1 more up to 16:26 UTC, plus the closing turns, about $5 in all; not in the total above):
- **Lance in battle:** the shield lance comes out with the guns, and the shield comes up as the
  barrels click in. The warp stows it. Later: switching the shield off keeps it in.
- **Wing-tip trails:** thin white trails off the top of each of the four winglets.
- **Glow fix:** the drives' glow no longer shines over the hull. The glow sprites are drawn pushed
  away from the camera by a share of their radius (`pushBack` in `flames.ts`), so the hull in
  front hides them.

## Ship design: where everything is (for the next agent)

- **The ship:** `design-output/cad-workbench/public/models/draftc.js` (Draft C rev 8, "the interceptor"); the
  frozen baseline before the silhouette round is `draftc-base.js`; models and revs are listed in
  `models/index.json`. Before bumping a rev, copy the owner's saved values from the workbench db
  (`work/<model>`) into the file.
- **The owner's words, decisions and references:** `design-input/NOTES.md` (sections from
  "10. The ship" to the end), and their marked screenshots are in `design-input/marks/`.
  The proposal pages are `design-output/proposals/ship-refinement/` and `design-output/proposals/ship-silhouette/`.
- **Game ship:** `node tools/export.mjs draftc --game` (run in `design-output/cad-workbench/`) writes
  `design-output/engine/public/ships/<model>.mesh.json` and lists it in `index.json`; the variant "Ship" picks one. The flames are in
  `design-output/engine/src/systems/ship/flames.ts`, and `design-output/cad-workbench/src/flames.ts` is a copy with its own
  header: change both.
- **Checks:** `npm run -s test:sim` in `design-output/engine/` (195 seeks), plus renders:
  `node tools/render.mjs draftc "3d@battle:q3" "3d@:top" …` in `design-output/cad-workbench/` (build first) and
  `node tools/frame.mjs training 300 --eval="…"` in `design-output/engine/`.
- **Artifacts (private to the owner):**
  - CAD workbench: https://claude.ai/artifact/U3EM1Dj7GtHgRDUiLpt1jU,
    slug `daf67497-daa7-4f22-b119-8d5e6bf94427`;
  - Starfighter engine: https://claude.ai/artifact/7BhVHAM2KHYX3kvdp1mqqA,
    slug `32153893-ea8c-467a-8170-956b94d99569`;
  - Draft C silhouette proposals: https://claude.ai/artifact/SJkDGN5HffKpMmpfPivd5h,
    slug `cceebd97-fb73-42e3-8c5f-1ad0433f32b8`;
  - Draft C refinement proposals: https://claude.ai/artifact/YTgkR3KarD39RdKSwoBTqU,
    slug `fec521e3-9559-459c-ba4c-434a45286c13`.
  Republish only changed files with `publish_files` (patch), using the last version as `base_version`.
- **Open (noted, not done):**
  - game controls for the shield, railgun and lance, and switching the shield off keeps the lance in;
  - firing rules and heat in play, and rockets and drones in play;
  - the aim following the reticle;
  - a smaller ship file (about 1.6 MB).


## Second play test (2026-12-22): how the ship moves, power stick, world markers

- **Attitude** (`src/sim/mission/attitude.ts`, used by simulation, picture, muzzle flashes and tests): the barrels go to
  the target at once within their joints (0.17 rad), the nose is a critically damped mass that follows them (`nose.slow`,
  `nose.fast`), shots leave along the barrels (`boresight`). No lean by itself (`bank.lean` 0). `WORLD_V` 9.
- **Thrusters** (`src/systems/ship/thrusters.ts`): 8 nozzles, found on the hull's diagonal surfaces at the rear and in the
  middle, for any ship. `fire = push · (a + c v + α × r)` from `m.acc` (c is `thr.drag`). Not in the ship file yet.
- **Wings and guns** (`m.wings`, `m.arms`): two places each. Guns that are not out do not fire.
- **Power stick** (`src/core/flick.ts`): let go = take the point, flick to a corner = at once, slow return = nothing, click
  = even. Timing `pad.flick`, `pad.back`, tuned with simulated springs, not with the owner's stick.
- **Hazard signs** (`hang`, `sign` in `systems/hud/index.ts`): placed in the world. `hang` is meant for enemy markers too.
- **The freeze at the reactor's door** came from switching the sun's shadow off, which rebuilt every shader in flight. It
  stays on and only stops updating (`level/index.ts`), and `warm()` draws everything once on the title.
- Checks: `npm run test:rules` (guns, lean, wings, thrusters), `npm run test:flick`.
- **Next, from the owner (not started):** free flight in the reactor and a battle designed for it; the escape more like F-Zero; danger
  zones with a red border; feel and sound after the UI; a way to look into the owner's gameplay.

## Level 1 redesigned, warp, boss (2026-12-22, later)

- **Level** (`sim/mission/level1.ts`, `rail.ts`): out of an asteroid field, the carrier in side profile on its way to the
  planet, flak only once it has seen you, along its flank, into its near bay, gate, corner, cargo hall, reactor, past the
  engines, corner, out of the far bay, and on to the planet while it breaks in two. The rail is a curve in the world now;
  the sim does not know (README, "The way"). `WORLD_V` 10.
- **Carrier** (`cad-workbench/public/models/carrier.js`): hull, drives, hangar, gate, plug, bend, cargo hall, engine
  corridor, far bay. Its rooms' lengths are the numbers in `rail.ts`: change both or none
  (`cad-workbench/tools/check-carrier.mjs` proves that nothing stands in the way).
- **Field** (`systems/level/field.ts`): the rocks out of reach, laid once in the world, with a wall that hides the carrier.
- **What the field costs**: 0.8 million triangles at the start (the old level's worst place had 0.6), after plainer shapes
  for what is far (`FAR` in `field.ts`, `farRocks` in `level/index.ts`). Never measured on a graphics card.
- **Arrival**: the level is part of the real space that eats the void (`renderer.ts`, `part`), and stays while the void eats
  it. Nothing pops in.
- **Warp border** (`systems/warp/void.ts`): one solid line, big fingers; group "Warp border" (`maw.*`). To be judged by the
  owner in motion.
- **Boss** (`sim/mission/boss.ts`): from the start both tips are open (`zone` 3). Two projectors on the rings throw walls of
  light, one each way round; only the shield in overload gets through; only the guns in weapons overload harm the core (no
  rail). The sign says which: shield and MAX on the wall that comes, weapons and MAX on the core. Over the gate the sign hangs above the door, on a dark
  board, clear of the reticle.
- **Shield**: an oval round the ship, a little narrower than the wings. Solid things the shield can take are a push and a
  ripple, no red, no blast (`bump`, `m.red`). The gate takes any shield in overload, not only 100 %.
- **Sounds**: only turned down (telegraph, enemy shots, shield, flak, overload). The talk about them is still to come.

- **The boss is not what the owner meant** (`design-input/NOTES.md`, "The boss, as the owner means it"): the two gimbal rings
  should each span a plane of plasma outward from their own rim, in a free-flight battle with turrets and fighters. The two
  upright walls (`rays`, `heads`) go when that is built. After it: the escape with drifting, braking and corners.

## The formation, the reactor in free flight, the way down (2026-12-22, third play test)

What the owner asked for is in `design-input/NOTES.md` (last section); how it is built in the engine's README ("The formation",
"Free flight and the way down", "Guns"). `WORLD_V` 11.

- **Order of the level now:** asteroids with three gun platforms, the fleet (two rows of cruisers, two frigates, gunships,
  flak), along the carrier's flank under its batteries, the bay (the hunter hangs in its clamp on the left), gate, hall, reactor
  (two rings throw sheets of plasma: full shield or a gap; full weapons on the open core), the way out, then backwards: the
  carrier breaks up behind you, five waves, the hunter, down to the clouds. After that the level ends; **the next level is not
  to be designed yet** (owner).
- **Turret mode works with Draft C only** (`imported.ts`, `swing`): the Bulwark's guns cannot turn round yet; it flies tail first.
- **Models:** `gunship`, `cruiser`, `pod`, `hunter` in the CAD workbench; places on them are copied by hand to `mounts.ts` and
  `fleet.ts` when a model changes.
- **Tests:** `npm run test:rules` now also flies `tools/rules2.ts` (straight shots, cadence and heat, sheets, flak needs a gun).
  `tools/pad.mjs` has two halves (`--part=menu`, `--part=play`); the double tap in it fails when the machine is busy.
- **Later, from the owner:** F-Zero feeling for the way out, the talk about sounds, danger zones with a red border, arrows on
  enemies, a way to look into their play, turret mode for the Bulwark.

## Planet system (2026-12-20): proposal and workbench

- **What:** `design-output/planets/` is a standalone WebGL workbench. Planets, moons, rings, belts and stars
  are rendered per pixel from a small JSON spec, with no textures. `PROPOSAL.md` is the design: the
  types, the spec fields, what moves, the physics behind each colour, and the plan for flying low
  (a CDLOD mesh driven by the same height function). It ends with the open questions for the owner.
- **Code:** the shader is `src/shader.js`; the spec resolver and presets are `src/planet.js`; the
  renderer is `src/renderer.js`; the examples are `src/examples.js`; the gallery and focus view are
  `src/app.js`. The engine has the planet made once from a spec since the same session's later commits
  (`design-output/engine/src/systems/planet/made.ts`, `gen.ts`, `air.ts`; sun in `sky/sun.ts`).
- **Checks:** run `node shoot.mjs 30 --size=400 --sheet` in `design-output/planets/` to get a contact sheet,
  or `--focus=Name --w=1000 --h=620` for one view. Output goes to `out/` (ignored).
- **Artifact (private):** Starfighter planets, https://claude.ai/artifact/CaocayEvhfYdVyNRnYPtek,
  slug `5dcccbd9-8f2b-41ea-9350-56dd8653b2b9`.
