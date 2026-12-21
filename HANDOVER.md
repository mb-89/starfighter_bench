# Handover: starfighter_bench

**Read `design-input/PRINCIPLES.md` first:** every principle the owner has set, in one file.

For the next agent (or person) who works on the benchmark. Last updated 2026-12-20 (end of the ship design session: Draft C rev 8, the interceptor).

## State

- Benchmark built and run once over all three series 1 entries: `results/summary.md`.
  All three install, type-check, build, pass their own checks and load without page errors.
- Each entry branch got a retrofitted `bench.json` (commit "bench.json: machine-readable entry
  record ..."). No game code was changed on any entry.
- Owner's play-test remarks are recorded without scores in `ratings/` (31 best; 530 too hard on
  a keyboard). No scored play test exists yet.
- This branch is `main` (made the repository's default branch by the owner).
- Branch `seed` holds the seed: the feel-spike prototype from the owner's `starfighter.zip`,
  unchanged. It was the starting point and the only design input of all three series 1 entries,
  and is the starting point of later series. The benchmark measures it as a baseline
  (`baselines` in `bench/config.json`), so the report shows what each entry added.
- Series 2 is drafted in `briefs/v2-design/`. The owner's design input was collected on
  2026-12-20: `NOTES.md` is the raw, sorted brain dump with the owner's references (keep them
  as named); `DESIGN.md` is the brief written from it (owner to review). **No series 2 run has
  been started; the owner wants to start runs later, not in the session that wrote the input.**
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

## Rules

- This branch holds the benchmark only. Entries live on `entry-*` branches and are never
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
- Start a new run of series 2: `briefs/v2-design/PROMPT.md` (after the open decisions below).
- Record a play test: `ratings/README.md`.

## Open decisions (owner)

1. **Review `design-input/DESIGN.md`.** Written from the owner's notes (`NOTES.md`);
   the scope order at its end is a proposal. Owner also confirms the keyboard layout is the
   run's call.
2. **Budget and run matrix for series 2.** Proposal: cap $40 per run; one run each of
   Opus 5.5 high, Fable 5.2 high and Sonnet 5.5 high, single agent; then a second run of the best
   setup to see the spread. About $100 in all. Multi-agent only as its own variable, with the
   same cap.

3. **System tasks after series 2.** The owner wants to tune the game system by system on a
   shared engine and reuse what works (`briefs/README.md`, "Where this is going"). Decide what a
   series of system tasks looks like: which engine commit is frozen as the start, one brief per
   system, the same budget for each setup.

4. **Budget or no budget: decided, no cap** (see "Owner's decisions" under run 3.1). Series 1 had no cap: one run spent
   $31, another $535. Run 3.1 has a $40 cap. Once its result is in, compare and decide whether
   a cap belongs in the brief at all. Same discussion: the brief as baseline plus "make a cool
   game" (`design-input/PRINCIPLES.md` §8), with no unbuilt design in it.
   Result of run 3.1 (`entry-10usd`): it spent $10.28 of the $40 cap in 37 min and stopped
   because every item of the brief's list was built and checked, not because of the cap
   (its REPORT.md, field report). So the brief's scope, not the budget, set how much it did:
   the owner felt it under-delivered. Next time: an open brief ("make a cool game") and
   perhaps no cap, or a cap with "use it".

## Run 3.1 (2026-12-20): `entry-10usd`

Opus 5.5 high, one agent, brief `v3-level`, from `main` @ 444f4b7 (before the procedural planets
were merged, so it flies the old planet). Level 1 "The carrier": drop mid-fight, a carrier seen
from the start, flak screen, its flank and deck, an arch sealed by a barrier only the shields tip
gets through, the warden boss; power triangle with energy rules and overload, heat, hull, score,
railgun and polarity, missile ping with trails and locks, salvage drones, synthesized percussion.
All benchmark checks pass; its human-limited pilot wins 5 of 5 seeds (4:06-4:25). Playable:
https://claude.ai/artifact/RpBxWmZTtJk95T9SNSFkep (slug `c8f209a0-0401-4ca1-840f-5f056ce5d2bd`,
private to the owner; made by the manager session, the entry did not make one). Not play-tested
by a person yet.

Benchmark rows that read wrong for an entry built on `main`: `src kLOC` 0 (the `size` collector
only counts `src/` at the root, the game is in `engine/src/`), `commits` 46 and `commit span h`
61.65 (the `git` collector counts main's history too; the run made 4 commits and added about
2,300 lines to `engine/`). The collectors need an entry `root` and a base commit.

### Owner's play test of run 3.1, and what we learn from it

The owner's remarks are in `ratings/entry-10usd/owner-2026-12-20.json`; what they mean for the
game is in `design-input/NOTES.md` ("Play test of run 3.1") and `PRINCIPLES.md` (UI off the
centre, Esc pauses, the ship's fidelity for everything, sound with heft). Short version: not
very good; fidelity far too low; sound and music worse than earlier builds; liked the railgun
with the gun and the carrier-then-boss shape.

Lessons for the benchmark:
1. **All checks green, the game still poor.** Every automatic row passed and the bot won 5 of 5,
   yet the owner's verdict is "not useful". The automatic rows show that an entry works, not
   that it is good; the play test is the score. Rate each entry before discussing it.
2. **A feature list gets ticked, not made good.** The brief listed features; the run built each
   one at the lowest fidelity that passes, ticked the list and stopped at a quarter of the
   budget. A brief should set the bar (the ship's fidelity for everything, sound with heft) and
   ask for the budget to go into quality, or have no cap at all.
3. **The run never saw or heard its game at speed.** Headless Chromium draws at about 6 fps and
   plays no sound, so the run judged visuals from single frames and never listened at all. It
   cannot get sound or feel right blind. Options: give it references to match (the earlier
   builds' sound as a starting module, a render of the ship beside each new model), or let the
   owner play mid-run (that is human input and must be recorded as such).
4. **What the engine lacks is built cheaply.** The ship looks right because it came out of the
   CAD workbench and a $50 design session; the enemies and the carrier had no such tool and came
   out as boxes. The systems on `main` set the quality bar: before the next run, enemies and
   structures should come from the CAD workbench too, and the engine should get a sound system
   with heft.
5. **Engine shortcuts leak into the game.** Esc → warp was the training ground's shortcut; the
   run kept it in the mission. Decide engine behaviour on purpose and write it in the design input.
6. **A run is a cheap way to test the design input.** The centred reticle looked right on paper
   and failed in play: that is the design input's fault, found for $10.
7. **Functional requirements were met, quality requirements were not understood.** That is what
   functional and non-functional requirements are for; the brief had only the first kind. A
   proper spec comes later. The open question stays the benchmark's question: how much design
   input does an agent need to do something well.

**Owner's decisions (2026-12-20, after run 3.1):** no more $10 runs; no budget cap in the brief
(cost is measured, not capped); the next run with Fable 5.2 (the $31 series 1 run was Fable);
where the owner has no design, the run looks online for inspiration and builds with our tools
(enemies and structures in the CAD workbench); difficulty is tuned once the systems work.
Findings for series 3 are in `results/findings.json` and at the top of series 3 in
`results/index.html`.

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
