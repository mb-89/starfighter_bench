# Break-ups, and whether 3D Builds should be our CAD

Status (2026-12-23): the owner took the recommendation. All enemies up to the frigate, turrets, gun platforms, rocks and the ships you fly now break up in the level, on the branch `claude/3d-builds-cad`; the study that led there is below.

## Recommendation

1. **Do the break-ups, with our own workbench.** It can cut our real models into closed pieces with something inside, by itself, in about ten seconds a model. The proof shows three ways for the interceptor to go.
2. **Do not move our CAD to 3D Builds.** It is made for things people build. Its rules refuse turrets, guns and missiles as models, it has no way out to the game's format, and it has no break-up feature.
3. **Done since:** all of those in the level. **Next:** the owner plays it. Open questions: `QUESTIONS.md`.

- Break-up demo: https://claude.ai/artifact/B3czHpXhH6BQtgrnRq2jHY
- The interceptor as a 3D Build, without its guns: https://claude.ai/artifact/KhyjfAuVsQra1qQ5qGKJ6t

## In the level now

- **The sim** (`Mission.wr`, written in `player.ts`, `leave`) notes for every kill: place, true speed, how the ship lay, and which way it breaks. A railgun breaks it in the middle, a missile blows it apart, rounds do any of the three. A wreck is only seen: nothing collides with it. Two whole levels flown by the test pilot end with the same time, score and deaths as before.
- **The picture** (`src/systems/wreck/`): `motion.ts` (how pieces fly), `wrecks.ts` (how they look), `index.ts` (from the sim's list to the screen). `level/lie.ts` says how a flying ship lies, for the ship and its wreck alike.
- **The drawn flames are gone** for these four; what is left of the old blast is its flash, ring and sparks. Turrets, rockets and everything else still use the old one until the simulated explosion comes.
- Wrecks cast no shadows. At once at most 16 interceptors, 20 swarmers, 4 gunships and 2 frigates are drawn; in the test flights up to 27 ships died within four seconds.

| Ship | Pieces | Triangles whole → in pieces | File | Pieces last |
|---|---|---|---|---|
| Interceptor | 11 | 2,020 → 7,154 | 103 KB | 3 to 8 s |
| Swarmer | 5 | 924 → 2,966 | 44 KB | 3 to 5 s |
| Gunship | 9 | 8,256 → 14,558 | 206 KB | 5 to 9 s |
| Frigate | 8 | 13,342 → 16,702 | 237 KB | 7 to 15 s |

| Turret | 4 | 2,760 → 4,918 | 69 KB | 3 to 7 s; its base stays where it is bolted down |
| Gun platform | 8 | 11,860 → 16,902 | 233 KB | 4 to 9 s |
| Your ships (seven designs) | 7 | 9,500 to 23,000 → 11,000 to 30,000 | 160 to 410 KB, only the one you fly is loaded | until the picture goes dark |

- **Rocks** (`rubble.ts`): each of the five shapes is cut into seven random cells when the level loads (about a tenth of a second); no file.
- **Great guns** (the carrier's batteries, the cruisers' flak guns): the turret's pieces, larger and slower.
- **When the CAD kernel fails:** on complicated hulls it sometimes gives back nothing at all, without an error; the player's ship once lost its whole hull that way. Every cut is now weighed (what comes out must have the volume that went in), tried again with another ragged line, and in the end made on the triangles with a flat cut. The player's ships still have small unclosed spots on thin parts.

A new ship: write `cad-workbench/tools/breaks/<name>.js` (where to cut, three ways to go), run `node tools/break.mjs <name>` (10 to 20 s), add it to `KINDS` in `systems/wreck/index.ts` and to the list in `player.ts` (`wound`). Look at it: `npm run breakup` (a page with all four), `node tools/wrecks.mjs` (pictures out of the level).

Not checked: a real graphics card or a phone; a frigate shot down in play (the test pilot never manages it, so a tool broke one). The second and third break of a wreck make no sound yet.

## What can be shot now

- **Turrets on ships:** the box round the hull used to catch the rounds first (on a frigate 17 of 20 tries failed). A round on its way to a turret now passes; every one falls in under a second.
- **What was only scenery** (`standing.ts`, state `Mission.st`): the carrier's 14 wall batteries, 104 cruiser flak guns, the patrols, the ships parked in the hangar. A dead gun stops firing and lays no more flak.
- **Weak points** (`weak.ts`): gunship, frigate and gun platform have armoured panels. Steady fire takes one off; the heart under it glows and can be locked; when it dies the whole ship goes. Railgun and missiles on the hull work as before.
- **Cruisers** (`CLAMPS`, `REACTOR` in `fleet.ts`): two clamps on each flank hold the reactor in the window amidships. Both of one side off, and it lies bare; when it dies the cruiser breaks up (`tools/breaks/cruiser.js`: 9 pieces, 10,004 → 14,340 triangles, 205 KB, seen for up to 40 s) and its guns and turrets go with it. A simulated hand brings one down in 6 of 14 single passes. The aim help leaves the clamps alone unless you point at them: at first it drew the guns off the fighters, and the test pilot lost 16 ships in ten runs instead of 10.
- Checks: `npm run test:shootable`, `npm run test:weak`.

## 3D Builds: what it is

- A model is a few text files in a CAD language of its own (Partdown): numbers, solids, cuts, assemblies, joints. Ours is 14 KB of text. The agent writes the files and checks them with a command; the page builds them.
- By hand, according to its guide: change sizes, move joints, pull faces, add holes and fillets, sketch, hide, section, pull apart, compare versions, draw on the model to say what is meant. We did not try this in the page.
- It also stress tests, simulates, and makes print files and building steps.
- Exports are STL, STEP and 3MF. Of our ship:

| | Size | What is lost |
|---|---|---|
| STL | 472 KB, 9,442 triangles | names, colours, joints |
| STEP | 857 KB | joints, colours of single faces |
| 3MF | 8 files of 6 to 25 KB | layout, colours of single faces (one of the 8 files looked at) |

**Its rules.** No weapons or parts of weapons at any scale, and calling them fictional changes nothing. An armed craft is allowed only as a whole, with weapons that are simplified and clearly miniature. So the turret, the gun platform and the player's gun bays are out, and armed ships are possible only within that limit. That alone rules it out as the one CAD for this game.

## Against our workbench

| | CAD workbench | 3D Builds |
|---|---|---|
| Solids | exact (OpenCascade) | exact |
| Sliders for the owner | yes, with Keep and Mark | yes, and more tools by hand |
| Moving parts | poses, which the game plays | joints, which no export carries |
| Finishes (paint, plate, metal, glow …) | per piece of the hull, straight into the game | colours only; ours would have to be matched again after export |
| Worn edges | marked for the game | would have to be worked out again |
| Way into the game | one command | none; we would write a converter |
| Automation | our own code | a command that ran here too, but comes from the artifact and changes with its releases; licence not checked |
| Stress test, print files | no | yes |
| Turrets, guns, missiles | yes | refused |

**Moving over** would mean rewriting 27 model files (about 420 KB) in the other language, writing a converter, and matching finishes, edges and motions again. The turret, platform and guns would stay behind, so we would keep two systems.

**What it is good for:** a real, printed model of an unarmed ship or a stand; looking at a shape together with its hand tools and drawing on it.

## Break-ups: what gives what

**3D Builds** can split a solid into closed pieces where we say so, as our workbench can. It has no fracture feature. Its stress test showed the engine arm most loaded about 0.3 m outside its root, at an inner corner. That agrees with where one would cut anyway. It gives a map of stress, not a surface to break along.

| Way of cutting | Result |
|---|---|
| **Beforehand, where the ship is joined** (chosen) | Reads at once as wing, engine, nose. Needs a short list of cuts per model. 11 pieces, 7,154 triangles, 103 KB |
| Beforehand, random cells | No list to write, but the pieces look like cut cheese, not like parts of a ship. 11 pieces, 3,226 triangles, 51 KB. Good for rock |
| In flight | Breaks exactly where it was hit. About 2 to 3 ms per cut on this machine, so 370 to 570 ms for twenty ships with ten cuts each, and with flat cuts and nothing inside |

## The proof (the interceptor, before it went into the level)

- `cad-workbench/tools/break.mjs` cuts the CAD solids along ragged surfaces, hollows the hull behind each cut and puts frames, pipes and a hot line in. `tools/breaks/interceptor.js` holds the cuts and the three ways to go.
- **Three ways from one set of pieces:** a wing is shot off and the rest rolls away and breaks later; the core breaks in the middle and both halves tumble; everything flies apart from the inside. The seed changes the side, the timing and the tumbling.
- **Motion** (`engine/src/systems/wreck/motion.ts`) depends only on the way, the seed and the age. Pieces take over speed and spin, light ones fly off faster, and the middle of them all stays on the ship's course.
- **Look:** the game's own hull material, light and glow. The cuts glow and cool, soot has hard edges, and at the end the plating burns off plate by plate. No image textures and no fire sprites: only sparks, chips and one short flash.

```bash
cd cad-workbench && node tools/break.mjs interceptor   # cut the model
cd engine && npm run breakup && npm run test:breakup   # build the page, check it
```

### Measured

- All pieces closed (no open edges). Drawing the same moment twice, with other moments in between, gave the same picture to the pixel.
- The middle of all pieces stays on course; no piece jumps when a part breaks again (under 2 mm).
- Going from whole ship to pieces changes about 2 % of the ship's pixels visibly, with the heat of the first moment included.
- File: 103 KB for the pieces (52 KB zipped). The whole ship is 44 KB.
- Working out where all pieces of 20 wrecks are: 0.04 ms a picture.

| Shown | Triangles drawn, shadows included | Draw calls | ms, drawn without a graphics card |
|---|---|---|---|
| 1 whole ship | 4,180 | 3 | 66 |
| 1 wreck | 14,532 | 24 | 83 |
| 20 whole ships | 80,940 | 3 | 101 |
| 20 wrecks | 287,672 | 24 | 313 |
| 20 wrecks, random cells, no insides | 130,552 | 24 | 225 |

The milliseconds only compare the rows with each other: this machine draws without a graphics card. **The time on a real computer or phone is not known yet;** "Measure this device" in the demo gives it.

### Not checked

- Phones and real graphics cards. The demo page on claude.ai itself (the same files were tested here in a headless browser).
- How it feels to play.

## Where a simulated explosion fits in

How fire, smoke and flash look is a job of its own (`docs/EXPLOSIONS.md` on `claude/explosion-simulation`). The demo keeps them plain: sparks, chips, one short flash. The place for the simulation is `sparks` in `src/systems/wreck/wrecks.ts`. Both sides are plain functions of a few numbers, defined in `src/systems/wreck/motion.ts`:

- **Every break of a wreck** (`plan(…).breaks`, known from the start; one to four per wreck): `t` when, in seconds of the wreck's age · `at` where, in metres from the ship's origin, in the frame the ship had when it was hit · `v` the speed it drifts on with · `size` metres across · `energy` what the pieces take, as volume × (m/s)² / 2, so only comparable between wrecks · `seed` · `out` for each part: direction, speed gained, share of the volume.
- **Every piece at any age** (`piece(plan, i, age)`): `at` its middle · `v` m/s · `spin` rad/s · `size` metres across · `heat` of its hottest cut (over 1 white, 0.5 orange, 0 cold) · `burning` 0 to 1 while it burns away · `gone`. Smoke that trails a piece can ask for earlier ages.

The wreck does not feel the explosion: the push is part of the break. If the simulation should set the push, it has to give a number before the wreck starts, not frame by frame, or replays would drift.

## Where it is worth it

| Thing | Worth it? |
|---|---|
| Interceptor, swarmer, gunship, frigate | **Done** |
| Turret, gun platform, wall guns | **Done** |
| Hunter | Has parts already; closed cuts with insides would improve its end |
| Carrier | Later: one good cross-section at the break |
| Player's ship | **Done** |
| Cruisers | **Done** |
| Escape pods | No |
| Asteroids | **Done** for the small ones, with random cells: rock has no seams |
| Bridges, pylons, gates | Only where the player can bring them down |
| Base, track, cave | No. Nothing there is destroyed; crates or fuel tanks at most |
