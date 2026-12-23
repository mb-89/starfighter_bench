# Break-ups, and whether 3D Builds should be our CAD

Status: a study with one working proof (2026-12-23). Nothing in the game has changed.

## Recommendation

1. **Do the break-ups, with our own workbench.** It can cut our real models into closed pieces with something inside, by itself, in about ten seconds a model. The proof shows three ways for the interceptor to go.
2. **Do not move our CAD to 3D Builds.** It is made for things people build. Its rules refuse turrets, guns and missiles as models, it has no way out to the game's format, and it has no break-up feature.
3. **Next step, if the owner agrees:** put the interceptor's break-up into the level, play it, then do the swarmer, gunship and frigate.

- Break-up demo: https://claude.ai/artifact/B3czHpXhH6BQtgrnRq2jHY
- The interceptor as a 3D Build, without its guns: https://claude.ai/artifact/KhyjfAuVsQra1qQ5qGKJ6t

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

## The proof

- `cad-workbench/tools/break.mjs` cuts the CAD solids along ragged surfaces, hollows the hull behind each cut and puts frames, pipes and a hot line in. `tools/breaks/interceptor.js` holds the cuts and the three ways to go.
- **Three ways from one set of pieces:** a wing is shot off and the rest rolls away and breaks later; the core breaks in the middle and both halves tumble; everything flies apart from the inside. The seed changes the side, the timing and the tumbling.
- **Motion** (`engine/tools/breakup/motion.ts`) depends only on the way, the seed and the age. Pieces take over speed and spin, light ones fly off faster, and the middle of them all stays on the ship's course.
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
- Any model but the interceptor. Large hulls with many small solids will take longer to cut.
- How it feels in the level, where you pass a wreck in a second or two.

## What the game would need

- An explosion in the list of effects already has a number (the seed), a start and a speed. Which way the ship was facing and rolling must be added.
- Small explosions stay in that list for 2.2 s, wrecks last 3 to 8 s. Either the entries stay longer or the wrecks burn up sooner.
- Which way it breaks can follow the hit: from the side takes a wing, a railgun breaks the middle, a missile blows it apart.
- For cost: no shadows from wrecks, and the simpler pieces without insides when far away.
- Sound for the second and third break.
- The carrier and the hunter already come apart. The carrier is cut in the picture only, with a glowing edge and nothing behind it; the hunter loses real parts. Real pieces would give the carrier a cross-section to look into.

## Where a simulated explosion fits in

How fire, smoke and flash look is a job of its own (`docs/EXPLOSIONS.md` on `claude/explosion-simulation`). The demo keeps them plain: sparks, chips, one short flash. The place for the simulation is marked in `tools/breakup/main.ts`. Both sides are plain functions of a few numbers, defined in `tools/breakup/motion.ts`:

- **Every break of a wreck** (`plan(…).breaks`, known from the start; one to four per wreck): `t` when, in seconds of the wreck's age · `at` where, in metres from the ship's origin, in the frame the ship had when it was hit · `v` the speed it drifts on with · `size` metres across · `energy` what the pieces take, as volume × (m/s)² / 2, so only comparable between wrecks · `seed` · `out` for each part: direction, speed gained, share of the volume.
- **Every piece at any age** (`piece(plan, i, age)`): `at` its middle · `v` m/s · `spin` rad/s · `size` metres across · `heat` of its hottest cut (over 1 white, 0.5 orange, 0 cold) · `burning` 0 to 1 while it burns away · `gone`. Smoke that trails a piece can ask for earlier ages.

The wreck does not feel the explosion: the push is part of the break. If the simulation should set the push, it has to give a number before the wreck starts, not frame by frame, or replays would drift.

## Where it is worth it

| Thing | Worth it? |
|---|---|
| Interceptor, swarmer | **First.** They die most often. For the swarmer three claws and a core are enough |
| Gunship, frigate | **Yes.** Seen large and for long; two or three stages with decks inside |
| Turret, gun platform | Yes, small: the head flies off, a burnt base stays |
| Hunter | Has parts already; closed cuts with insides would improve its end |
| Carrier | Later: one good cross-section at the break |
| Player's ship | Yes, one or two ways: you always see it when you die |
| Cruisers, escape pods | Cruisers only if they can be shot; pods no |
| Asteroids | Yes, with random cells: rock has no seams. Cut in code from the rock's own shape |
| Bridges, pylons, gates | Only where the player can bring them down |
| Base, track, cave | No. Nothing there is destroyed; crates or fuel tanks at most |
