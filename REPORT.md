# REPORT: Starfighter, level 1 "The carrier" (series 3)

## What this is

One complete level built on the engine at `main` 444f4b7, by one Claude Code cloud session
(Opus 5.5, effort high, no sub-agents) with no human input during the build. The player gets
**title → warp out → level 1 → result (kills, time) → warp back in → title**. The level is a
landmark journey in low orbit: you drop out of warp into a debris field mid-fight; far up and
to the left a carrier is visible from the first frame, its three drives burning; the level
takes you through a flak screen, along its flank, low over its deck between its turrets,
through the arch under its bridge (sealed by a barrier only a full shield gets through) and
along the bow to its guardian, the warden. A run takes about 4–5 minutes.

## What was built

What a player meets:

- **The drop, mid-fight.** Four fighters are already there when real space opens; their first
  shots wait 1.8 s (leeway, not mercy). Rocks drift past from the first second.
- **The landmark.** The carrier (3.2 km × 2 km × 0.7 km in game units, generated from its
  numbers and a seed: hull, bow wedge, sponsons, mast, ribs, deck plates in shades of worn grey,
  running lights, guide lights down the flight lane, three drive glows) is visible from the drop
  and grows the whole level; the track bends toward it (`path` in the level data), you fly its
  flank, then low over its deck and through the arch.
- **Pressure and calm.** Debris field (pressure) → open orbit with the carrier and the planet
  (calm) → flak screen (pressure) → the flank (calm) → over the deck (pressure) → the arch (the
  tip) → the bow (calm) → the warden (boss). Music follows: full kit in pressure, toms and
  shakers in calm, the boss theme for the warden.
- **Enemies that fight back:** fighters (weave and fire aimed rounds), darts (rush past, one
  shot, ram), gunboats (slow, dense flak clouds), polar fighters (charged blue or violet rounds),
  deck turrets, rocks (rams). **Boss:** the warden, a core with four gun pods that can be
  destroyed (and locked) separately; it fires flak bursts, then fans of charged rounds once half
  its guns are gone, and launches darts. Its core is armoured while its guns live. It always
  wears one large lock ring that shows its health; each pod shows its own. **No timer anywhere**
  (so every limit has an unbounded human margin).
- **The power triangle is the only on-screen UI** (plus the score top right and the short
  result): a ternary plot of drives (green, bottom right), shields (blue / violet by polarity,
  bottom left) and weapons (red, top), corners cut at 80 %, the aim point cut out of its middle
  with the hull as a ten-segment ring round it. Bars on the sides read as a ternary plot: each
  bar runs along its side, its maximum is the share (a tick where the line of equal share meets
  it; dashed lines from the point while it shows). Drives = boost energy, shields = shield,
  weapons = heat. Missiles are six pips beside the weapons bar; the railgun's charge is a white
  marker climbing the shield bar. Colours are muted and turn saturated above 70 % (overload);
  the shape never changes, except that a tip (100 %) shows its full corner.
- **Power button (Space):** tap flicks between the centre and the last point; hold + boost (K) /
  shield (L) / fire (J) flicks to that corner (80 %), the same again flicks back; hold longer
  and steering moves the point (the ship does not steer meanwhile).
- **Energy rules:** each bar keeps its relative charge when the split changes; recharge (and the
  guns' cooling) is a fixed absolute rate, so a small share refills fast relative to its size
  and flicking pays. **Overload above 70 %** changes behaviour: weapons hit 2.2× and fire twice
  as many rounds, drives make the ship much more nimble (1.7× acceleration, 1.4× lateral speed)
  and boost costs half, shields make the ship immune to small arms (the flak screen and the
  warden's flak are built for this). The others drop to 10 %.
- **Fire, heat, overheat:** one round per volley, two once the guns run hot (heat above 70 %),
  doubled in weapons overload; overheating locks the guns (the bar flashes) until they cool.
  The radiators on the ship glow with the heat.
- **Hull:** 100, shown as the ring round the aim point; hits flash a red edge.
- **Score** top right: one point per thing destroyed (gunboats 2, the warden's core 5).
- **Percussion music, synthesized** (Web Audio): soft kick, taiko-like toms, snare, hats,
  shakers with a little swing at 132 BPM over a low, slightly dissonant drone (a semitone
  rub); the boss theme at 146 BPM with a tritone pulse. Each overload has its own quiet voice
  (drives: air, shields: a beating hum, weapons: a buzz). Short dry sounds for shots, kills,
  hits, the railgun, locks, launches, flak, the barrier. Title and warp are silent and dry.
- **Railgun and polarity (L):** tap flips the shield's polarity; charged rounds of the matching
  polarity recharge the shield, the wrong one does double damage. Hold past 0.22 s and a marker
  climbs the shield bar; release spends that much shield on one hit-scan shot, stronger the
  more is spent.
- **Missile ping (I):** hold: a ping marks what can be locked (diamonds) and shows the **trails**
  of where things were, fixed in space; sweep the aim over a mark to lock it (one lock per
  missile, brackets on the enemy); release, then press again to fire homing missiles with smoke
  trails. Unfired locks fade after 4 s; trails fade a second after the ping. Rockets reload one
  per 6 s (the ship's six rockets show the count).
- **Salvage drones:** each kill sends a drone (cyan point) from the ship to the wreck and back;
  it pays energy split by the point at launch.
- **One tip (100 %) in a special place:** the arch under the carrier's bridge is sealed by an
  energy barrier. In the arch (and only there) the shields corner is the tip: shields 100 %,
  drives and weapons off, the guns go into the bay and the ship pulls its flaps in. Through the
  barrier with the tip: no damage; without it: 38 hull. A small hint ("SPACE + L") shows once
  the barrier is ahead (and during the first flak screen, when shields would help): which
  buttons, nothing else.
- **The ship shows its state** (Draft C from `engine/public/ships/`): battle mode in the level,
  the iris opens with the drives' share, radiators glow with heat, the lance's shield glows
  with the shield bar, the rail charge shows on the lance, the rocket count, drones out, guns
  stowed when weapons are off, hunkered at the shields tip, the big thruster at a drives tip.
  On a lost hull it tumbles and its drives die.
- **Result:** "KILLS n · TIME m:ss" (and "HULL LOST" if so) for 6 s (4 s when lost), then the
  warp back in to the title.

Engine changes (and why):

- `sim/world.ts`: scene `level`, `world.game` (the level's whole state, plain JSON) and
  `world.seed`; `WORLD_V` 7. Warp out now hands over to `level` (training stays for `?dev`).
- `sim/step.ts`: the `level` scene (approach braking, flight, chase camera, game tick, end →
  warp in); the flight model takes handling factors from the drives.
- `core/input.ts`: held buttons fire / shield / missile / power (bits 16–128) in the packed
  input; a replay takes over on any button. Keys: J, K (boost, besides Shift), L, I, Space.
- `render/view.ts`: `View.level`, `View.pose` (ship poses on top of its mode), `View.drive`.
- `render/renderer.ts`: two new passes (the landmark with its own far camera, then the actors
  with the chase camera), and `project()` for the reticle.
- `systems/ship/index.ts`: the iris follows the drives' share and the level's poses.
- `main.ts`: the workbench panel and frame counter only with `?dev` (the game's only UI is the
  reticle); `?bot`, `?seed`, `?mute`; `window.__bench`; reticle and music.
- `vite.config.ts` / `index.html`: three.js is **bundled** (`dist/js/three.js`), the Google
  font link is gone, so the build runs with no network at all.
- New systems, each in its own folder with a narrow interface (see `engine/README.md`, "The
  level and its systems"): `sim/level`, `sim/energy`, `sim/weapons`, `sim/enemies`,
  `sim/game`, `sim/pilot`, `systems/actors`, `systems/landmark`, `systems/reticle`,
  `systems/music`. The level is data: `src/levels/level1.json`.
- Variant: "Reticle placement" (on the aim point / at the side), in the `?dev` panel.

Decisions (the brief leaves them open; nobody to ask):

- **Keyboard layout:** left hand WASD (or arrows) steers, right hand J fire, K boost, L shield,
  I missile, thumb Space power. Shift also boosts, Ctrl brakes, Q/E roll (the engine's).
- **Reticle placement:** on the aim point (the projection of the point 150 ahead of the ship
  where the guns converge). The chase camera follows the ship, so it stays near the middle of
  the screen, as the brief asks; the side placement is a variant.
- **Ternary layout:** weapons top, shields bottom left, drives bottom right; bar i runs along
  the side from the corner before it toward its own corner.
- **Gun rule:** 1 round per volley, 2 when hot, ×2 in overload (from the owner's note in
  `HANDOVER.md`: "1 gun, 2 over 70 % heat, 4 in overdrive").
- **Aim error of the pilot:** "a random offset of about 3 % of the screen width" is read as a
  random point inside a disc of radius 3 % of the screen width at the target's depth, new every
  0.5 s.
- **Losing:** a lost hull shows the result, then the same warp back in (an emergency jump);
  Enter launches again.

## How it was checked

All from `engine/`:

- `npm ci && npm run build` (clean): passes; `npx tsc --noEmit`: passes.
- `npm run test:sim`: passes (331 seeks: the engine's 195-ish checks plus a minute of the level
  flown by the pilot, seeked back at 100+ points and rebuilt bit-identical).
- `npm run test:level`: the whole level, headless, flown by the human-limited pilot over 5
  seeds, one `BENCH_RESULT` line each: **5 of 5 won**, 4:06–4:25 per run, the warden in
  23–43 s, lowest hull 48–100 %, score 49–56, railgun used 10–12 times and ~45 missiles per run,
  the barrier passed on the tip every time. Seeds 11–20: 10 of 10 won. A clumsier pilot
  (`-- react=500 aim=0.08`: 500 ms, 8 % aim error) also won 10 of 10, so the level is not tuned
  to the edge of the brief's pilot. There is no timer anywhere in the level.
- In headless Chromium, real key presses (not the sim): Space + K / J flick to the drives /
  weapons corner, a tap goes to the centre and back to the last point, J fires and heats,
  a tap on L flips polarity, I held / released / pressed locks and fires missiles, Space held
  long + D moves the point. No page errors.
- Rendered frames headless (`tools/frame.mjs`) of the drop, the flak screen, the flank, the
  deck and the arch, and watched the `?bot` demo in headless Chromium (software WebGL) with
  screenshots, checking for page errors and failed requests (none; no external request).
- The benchmark's own run (`node bench/run.mjs --entries <branch>`), see below.

Not checked: how it feels on a real GPU and with a person at the keyboard (no person, no GPU
here); the sound was never heard (headless).

## Cost and time

Counted with `node bench/count-cost.mjs` (list prices, `bench/prices.json`) at 2026-12-20T19:35:24.935Z:

| | |
| --- | ---: |
| **Total** | **$10.28** |
| Main thread | $10.28 (92 API calls) |
| Sub-agents | $0.00 (none used) |
| Output | $3.15 (157,566 tokens) |
| Cache write | $2.32 (290,246 tokens) |
| Cache read | $4.81 (24,035,792 tokens) |
| Input (uncached) | $0.00 |

Wall time: 37 minutes (18:58 to 19:35 UTC), building and checking.

Not in the count: the turns after it (pushing, the benchmark run on the pushed branch and the
final message), roughly $1–2 more; and any request that leaves no usage line in the transcript.

## Known open points

- **Not play-tested by a person.** The difficulty is tuned only against the human-limited pilot,
  which dodges well (it extrapolates what it saw) but aims poorly; people may take more hits.
- The pilot uses the power triangle (shields for flak and the barrier, weapons for the boss)
  and missiles, but not the railgun or polarity, so those are checked only by the sim test's
  random inputs, not by a run.
- The sound was never listened to (headless only); levels and mix are guesses.
- The enemies are simple faceted shapes; the carrier is boxes, extrusions and lights. Its deck
  is plain from close up.
- The reticle sits over the middle of the screen and can hide what is straight ahead; the side
  variant exists but was not compared by a person.
- Trails can be shown but not locked (locks go on the marks only).
- Hidden paths, discovery trails, passive-player aiming, a second level: not built (out of
  scope).
- The CAD workbench was left alone; the training ground and the engine's dev tools still work
  with `?dev`.

## Field report

- The engine made this cheap: the deterministic sim, the recorder, the frame tool and the
  warp were all there, so the level could go in as one more scene with its state in the world.
  The recorder's exact-replay test caught nothing because everything new is plain JSON from
  the start (one rule kept: no `Math.random` in the sim; the level has its own seeded RNG in
  the world).
- The headless level run (the pilot driving the sim directly, no browser) takes under a second
  for five full runs, so balance could be tuned in seconds. Watching the game in headless
  Chromium is slow (software WebGL, ~6 fps): a full browser run of the level took 5 minutes of
  wall time, so I looked at single frames (`tools/frame.mjs` with `--eval` to jump along the
  track) and only one full browser run.
- Two bugs found by looking, not by tests: instanced meshes that had once been empty never
  came back (enemies invisible), and the carrier sat exactly behind the reticle at the start.
- What I would do differently with the same budget: build a "jump to distance d" control in
  the dev panel first (I used `--eval` pokes instead), and spend more on the enemies' and the
  carrier's shapes, which are the weakest part visually. The rest of the budget was not
  needed: the entry stopped well under the cap because every listed feature was in and checked.
- Did not open any other entry, `.bench-work/`, `ratings/` or earlier `results/`. The
  benchmark's own summary table (`results/summary.md`, after my run) lists the other entries'
  branch names in its header row; I read only my entry's section and screenshots.
