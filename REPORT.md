# Entry report — `entry-31usd`

## What this is

A rework of a small Three.js rail-shooter prototype into a complete game,
"Starfighter: Operation Nightglass". The only design input was the original
prototype's README (the vibe: controller-first rail shooter, one-hand keyboard
with on-screen key caps, three weapon identities, hot reload that keeps game
state, fixed 120 Hz simulation). Everything else was the agent's own call.

## What was built

- **Campaign:** three sectors (Shatter Belt, The Boneyard, Ember Gate) linked
  by slipgate warps, ending in a four-phase boss; one checkpoint per sector.
- **Weapons:** gatling with heat and overheat, fused artillery shell with area
  damage, lock-on rockets that paint up to four targets.
- **Flying:** boost and brake, barrel roll that deflects bolts, regenerating
  shield over hull, slip-rings, pickups, combo chain up to x8.
- **Enemies:** drones, interceptors, gunships, mines, asteroids, missiles,
  boss pods and the boss, arriving in scripted formations (`src/mission.ts`).
- **Rendering:** three.js r168 with a custom flat-shaded hull shader, bloom
  and a grading pass, GPU particles, instanced scenery, a warp tunnel and
  adaptive quality tiers.
- **Audio:** fully procedural Web Audio (effects, engine, alarm, step-sequenced
  music). There are no audio or image asset files in the project.
- **Shell:** title screen with a bot-flown attract mode, pause, death and win
  screens with rank and stats, best score in localStorage, touch controls.
- **Architecture:** plain-data world with a seeded RNG, systems as pure
  functions, simulation fully separate from rendering so it runs headless;
  Vite hot reload swaps rules and renderer around a persistent store.

About 7,100 lines of TypeScript in 29 files. The production bundle is
646 kB (178 kB gzipped).

## Rebuild

Requires Node 22 (developed on it; older versions untested).

    npm install
    npm run dev        # play at the printed localhost URL
    npm run build      # type-check + production build into dist/
    npm run sim        # headless bot plays five full campaigns

Dev URL switches: `?bot` (autopilot flies a real run), `?sector=1|2` (start
later), `?q=0..3` (pin the quality tier). See `README.md` for controls.

## Cost and time

- Estimated cost: **about $31** at API list prices, at high effort.
- Counted from the session transcript: 140 requests, $29.68 — roughly
  315k output tokens ($12.60), 676k cache-write tokens ($10.81) and
  31.4M cache-read tokens ($6.27). The remainder is an allowance for the last
  few requests and context-summarisation calls that may not be in the
  transcript. It is an estimate, not a bill.
- Wall-clock: about 75 minutes, one session, no human design feedback during
  the build.

## How it was checked

- `tsc --noEmit` and `vite build` pass.
- `npm run sim`: all five bot campaigns end in victory. Four skilled runs take
  210-227 s with no deaths (scores 174k-202k); the weak-bot run takes 338 s
  with two deaths, both in the boss fight.
- Headless Chromium (software rendering, about 7 fps): a full start-to-victory
  bot run with no page errors; title, all sectors, boss, pause, death, win,
  phone-landscape touch layout and small windows were screenshotted and
  reviewed; keyboard steering, firing and rolling respond.

## Known open points

- **Never run on a real GPU.** Frame rate and game feel at 60 fps are unknown.
- **Audio was never listened to.** The code runs without errors; mix and
  musical quality are unverified.
- **Gamepad untested on hardware**, although it is the primary input by design.
- **Difficulty tuned against a bot, not a person.** A human may find it too
  easy or too hard; the weak bot only dies at the boss.
- **Hot reload gaps:** changing the shape of `world.ts` needs a page reload;
  `mission.ts` edits apply only from the current point onward; `audio/` is not
  wired for clean swapping.
- **No automated tests** beyond the headless bot campaigns.
- **No authored assets:** all models are procedural geometry, so the look is
  deliberately low-poly; there is no asset pipeline yet.
