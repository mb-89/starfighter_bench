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
  seeds, one `BENCH_RESULT` line each (results below). Also run over seeds 11–20: 10 of 10 won,
  lowest hull 49–96 %, 4:15–4:41, boss 32–59 s.
- Rendered frames headless (`tools/frame.mjs`) of the drop, the flak screen, the flank, the
  deck and the arch, and watched the `?bot` demo in headless Chromium (software WebGL) with
  screenshots, checking for page errors and failed requests (none; no external request).
- The benchmark's own run (`node bench/run.mjs --entries <branch>`), see below.

Not checked: how it feels on a real GPU and with a person at the keyboard (no person, no GPU
here); the sound was never heard (headless).

## Cost and time

(filled in at the end)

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

(filled in at the end)
