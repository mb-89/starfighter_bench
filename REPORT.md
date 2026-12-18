# Entry report: GLASSWAKE

Starting point: the original "starfighter — feel spike" prototype (gamepad flight/shoot loop,
octahedron enemies, no terrain, no boss). Goal given: "spend about an hour making it cool",
then one-hand left-keyboard controls with on-screen key icons, plus a one-click run/install file.

## What was built

An original rail shooter, **GLASSWAKE**. It keeps the prototype's genre and mechanics
(gatling with heat, artillery, lock-on rockets, barrel roll, boost/brake, 120 Hz fixed-step sim,
bumpless hot reload) and replaces everything else with its own name, ship, enemies, world, boss and music.

- **Mission:** three sectors (Glasswake Sea, Spire Narrows, The Warden), about 3.5 minutes, scripted by
  distance with radio comms. Enemy types are drones, lancers (attack from behind), gunships and mines,
  plus spire and beam obstacles and repair pickups.
- **Boss:** the Warden. A multi-phase boss with orbiting nodes, ring, spiral and needle bullet patterns,
  a telegraphed sweeping beam, and a slow-motion collapse.
- **Combat:** shields with i-frames, a combo multiplier, score and rank (S/A/B/C/D), and a results screen
  with a local best score. A barrel roll deflects enemy fire back at the nearest enemy. Shots converge on
  the reticle; this fixes the original's parallax aiming.
- **Rendering (three.js):** procedural sky with aurora, gas giant and sun; scrolling faceted ice terrain
  with canyon walls; bloom, ACES tonemapping and a lens pass; particles, shards, wingtip trails and
  speed lines; a follow camera.
- **Audio:** all procedural Web Audio. SFX for every event, plus an original step-sequenced soundtrack
  (title, mission, boss, victory, game over).
- **Controls:** one hand on the left side of the keyboard. WASD steer, Space gatling, C artillery,
  X rocket, Q/E roll, Shift boost, Ctrl brake, Esc pause. Gamepad is also supported. Keycap icons in
  the HUD light up while held and show weapon state; the title and pause screens list every binding.
  Labels follow the physical keyboard layout (QWERTZ/AZERTY). During a sortie, Ctrl+W asks before
  closing the tab.
- **Launchers:**
  - `Play (Windows).bat`: installs Node LTS via winget if missing, runs `npm install`, starts the game.
  - `Play (Mac).command`: same, using Homebrew.
  - `play-linux.sh`: same, but only prints instructions if Node is missing.
  - `npm run build:single` builds a single `play.html` that runs from `file://`.
- **Tests:** `npm test` runs a headless bot through the whole mission in Node (`scripts/sim-test.ts`).
  On the last run it cleared the mission with rank A. `npx tsc --noEmit` is clean.

## Cost

About **$11.78** at Opus 5.5 API list prices: Claude Code's own session tally, recorded before the
last few short turns. That is about 231k output tokens and about 21M cached-context reads, over
about 59 minutes of wall time.

## Known open points

- **README:** it is deliberately the original prototype README with only the controls and launcher
  sections changed (the shared starting point for the other entries). It therefore still describes
  the prototype, not GLASSWAKE.
- **Time-control keys:** in this build, `.`, `[`, `]` and `1` only work while the `` ` `` dev
  overlay is open. The README doesn't say so.
- **Testing limits:** visuals were checked only in headless Chromium with software GL at about
  4 fps. Real-hardware frame rate, gamepad feel and audio mix were not verified by the author.
- **Launchers:** the Windows and Mac launchers were written but not run on those systems.
- **Unused keys:** Y, Alt and 1/2/3 are unbound (the user's choice).
