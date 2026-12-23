# Starfighter engine

The game and its workbench. The title drops you out of warp into the first level: a fight in an
asteroid field, behind it a carrier on its way to a planet, its flak, its bay and halls, its reactor, and the race out
on the other side. A free-flight
training ground and the frame-by-frame workbench are still here for development.

## Run it

```bash
npm ci
npm run dev                 # local, http://localhost:5173 (add ?dev for the workbench panel)
npm run build               # dist/, stable file names
npm test                    # is the game all right? One command, about a minute, "all good" or what is not
npm run test:quick          # the same without the browser, some seconds

# only when you change that very thing:
npm run test:sim            # the recorder rebuilds exactly what was played
npm run test:level -- 1,2   # a pilot with human limits flies the level with these seeds
npm run test:flick          # the power stick: flicks and letting go, at several frame rates
npm run test:rules          # what the level promises: full shield stops flak, shots can be dodged, frigates can be beaten
npm run test:sound          # measures every sound: peak, loudness, share under 120 Hz
npm run test:track          # the built page (.cache/dist) flown down onto the track and round it: never stops, nothing throws
node tools/play.mjs         # the built page in a headless browser, played by the pilot
node tools/look.mjs 9000+200 11440+700:2   # pictures at distance+ticks[:boss phase]
node tools/gallery.mjs ship/heron:q frigate:close   # models under the game's light
node tools/gallery.mjs gunship:front:0:+guns              # with the turrets on its mounts
node tools/carrier.mjs side mouth hangar      # the carrier from outside and along the way through it (no names: all; the escort: formation beside chase pods)
```

In the address: `?dev` panel open and the place is remembered · `?demo` it plays itself ·
`?sound` (it is off until it is made anew) · `?ship=heron` (draftc, heron, bulwark) · `?display=corner` (ring) · `?planet=first`.

`npm run breakup` builds the break-up demo (`.cache/breakup`), `npm run test:breakup` checks it: `docs/DESTRUCTION-AND-CAD.md`.

## Testing (owner, 2026-12-23: not too much of it, and it must not need an agent)

`npm test` is the test. It builds the game, flies once over a small test level that has one of everything on it
(`src/sim/mission/range.ts`, also in the workbench as "Test level"), looks once at every place there is, and uses the built
page with keys, mouse and a controller. Something new in the game: put one on the range and add a line to `tools/test.ts` that
says what has to happen. The other `test:` scripts are for work on that one thing; before an update of the game, one flight of
each way to its end (`test:level -- 1`, …) is enough.

## Controls

The controller comes first; keys take over when there is none, and both work at any time. Everything
below can be changed in the pause menu (choose a button, press the new one) and is remembered in the
browser. On the title you choose Sortie or Training (`src/core/title.ts`: the cursor is the ship you have selected, rolling; left of it the button to press, a circle on a controller, a box on a keyboard), and that button turns from Enter to the controller's own once one is found:
press any button on it.

| Does | Switch Pro (by place on others) | Keys |
| --- | --- | --- |
| steer, aim | left stick | WASD / arrows |
| fire · boost | B · ZR | Space · Shift |
| bank: hold and steer left or right, the ship lies on that side and turns harder until you let go; press twice: thrown the way you point, up and down too, to a side with a barrel roll | A | E |
| brake: slower, tighter turns in open space | ZL | Q |
| shield: tap turns its colour, hold loads the railgun | Y | J (X) |
| missiles: hold and sweep to lock, press again to fire | X | K (C) |
| power: the triangle opens large in the middle while you push the stick; let go to take the point (bring it back slowly to leave things as they are); flick to a corner for that corner at once; a click: even | right stick (the one that does not steer) and its click | – |
| power by keys: tap toggles even and the last split, hold and steer moves it, with boost / shield / fire it jumps to a corner | – | L (Z) |
| pause: every control, the ship, where the triangle sits | + | Esc |

Code: `src/core/binds.ts` (what does what, as data), `src/core/pad.ts` (which controller, its stick, its
button names), `src/core/input.ts` (all devices into one packed input). Sliders "Controls" and
"Bank" are in the workbench panel. Test with a simulated controller: `node tools/pad.mjs --part=play` and `--part=menu`.

With the workbench panel open (`` ` ``): P pause · , and . one frame (hold to scrub, Shift = 10) ·
[ and ] speed · 1 realtime · C screenshot · V next sky · T then Enter: free flight.

## How it is built

- **Deterministic sim** (`src/sim/`): a fixed 120 Hz tick, a plain-JSON world,
  packed integer inputs. Same inputs in, same world out.
- **Recorder** (`src/core/recorder.ts`): the last 60 s as one input per tick
  plus a keyframe every second. Stepping back restores a keyframe and
  re-simulates. Unpausing in the past replays; touching the controls takes over.
- **Frames**: a frame is `sceneTick`, ticks since the scene began, shown top
  left with the timeline phase. `#warpout-17` (claude.ai) or
  `?scene=warpout&frame=17` (local) opens that frame paused.
- **Views** (`src/render/view.ts`): each frame the scene produces a View, plain
  numbers for camera, ship, the void's window, planet, dust. The renderer only
  draws Views, so a paused frame always looks the same.
- **Warp timeline** (`src/systems/warp/timeline.ts`): the title, warp out and
  warp in as pure functions of time, with named phases in seconds (`OUT`, `IN`).
- **Systems** (`src/systems/*`): sky, planet, dust, warp, ship. Each builds to
  its own file (`dist/js/sys-<name>.js`).
- **Variants** (`src/core/variants.ts`): a system registers variants; the
  panel flips them while you play. Today: sky (galaxy band / seed stars),
  warp camera (swing / cut), ship (three designs and two old ones), planet (crisp / first),
  power triangle (four places). Presentation only; a variant that
  changes the sim must live in the world so replays stay exact.
- **Host** (`src/core/host.ts`): on claude.ai, `claude.hot` keeps world,
  recorder, clock and variants across a republish; `db` gets `state/current`
  (where the owner is, written on pause and steps) and `shots/<id>`; `assets`
  holds the screenshots. Locally, sessionStorage stands in for hot.

- **Mission** (`src/sim/mission/`): the level as data (`level1.ts`), energy, guns, enemies, the
  reactor, the escape, and `pilot.ts`, which plays with a 250 ms delay and digital keys.
- **The way** (`src/sim/mission/rail.ts`): the sim flies in the rail's own coordinates (d along it, x right, y up) and
  never knows that it turns. `rail.ts` says where the rail runs in the world (the carrier's frame) and
  `src/render/bend.ts` puts everything that is drawn there: level, effects, dust, marks on the glass. The sky, the planet
  and the sun turn by `View.turn`. What is built round the way goes through `railMatrix`/`onRail`, what stands in the
  world through `inWorld`.
- **The formation** (`src/sim/mission/fleet.ts`): cruisers and gun batteries in the carrier's frame, and along your way.
  `src/render/guns.ts` says where each great gun points; the picture of the turret and the fire that leaves it
  (`src/systems/fx/flak.ts`) both ask there, so nothing is fired from where no gun is.
- **Free flight and the way down**: in the reactor (`m.arena`) and behind the carrier (mode 5, `descent.ts`) the picture
  is not the rail's: `m.look` says where you look, `see.ts` and `bend.ts` turn sim places into picture places. On the way
  down the ship flies by itself, the course swings (`rail.ts`, turns behind `HOME`), the guns point backwards, and
  `m.dv.tr` remembers where you were (your trail). `hunter.ts` (sim) and `systems/level/hunter.ts` (picture) are the
  second boss: which parts it still has, and how they come off.
- **Free flight** (`src/sim/mission/flight.ts`): a simulation. The stick moves the reticle; the nose turns after it with a limited torque; thrust pushes along the nose, drag grows with speed (cruising is where the two are even), lift pushes from the way it flies towards the nose, and is strongest when the wings lie across the turn, so the ship rolls into it. Climbing costs speed, diving gives it, turning costs some. The equations stand at the top of the file; all numbers are in the workbench under "Free flight". Arcade on purpose: the jets carry it when it is slow, letting go levels it out, at the edge of the world it turns back. `m.auth` is how far it is in your hands: it fades in when you come out of a warp and out before you fly into one. A corridor is a field on top (`Way`): it leads you along, draws you to its middle and takes the speed out of any move to its side. The level before and after the reactor still flies the old way. `.stun`, `touchGround`: a wall knocks you away; only nearly straight in, and fast, kills.
- **Glider** (`glide.ts`, `track.ts`): attached to the road (D-pad down, F; off again: D-pad up, R) the ship runs like an F-Zero glider, on a track that leads through a huge cave, with three practice roads. How it works: `docs/TRAINING.md`.
- **Training ground** (`training.ts`, `terrain.ts`, `ground.ts`; picture: `src/systems/desert/`; plan: `docs/TRAINING.md`): from the title. You come out of a warp gate over a small base in a desert. A course of rings, rows of targets, golden balloons, a canyon. Walls knock you away; straight into one, and you are back in the air a few seconds earlier; nothing is lost. Back through the gate: the title. Also in the pause menu and the workbench's warp points. `npm run test:training`.
- **The reactor's rooms** (`src/sim/mission/room.ts`): one chamber (radius 420) and four arms, all as numbers: walls, gates, halls, doors.
  The ship is about 4 wide, a passage 16. `confine` keeps you in, helps you round corners and through a gate's middle; `TOUCH` and
  `CRASH` say how fast you may meet a wall (a touch, a scrape, the end). Things in an arm have `path = 10 + arm` and are only
  aimed at from the same hall. `systems/level/arms.ts` draws it from the same numbers, `cad-workbench/public/models/reactor.js`
  has the parts (`ARM` there must stay equal to `ARM` here). `boss.cells` (bits) outlives a lost ship.
- **The hangar** (`systems/level/parked.ts`): which bays are full. The hunter of the chase is `hunter.ts`, in one of them.
- **Aim** (`player.ts`, `aimFor`): small and fine in the middle; the stick fully over runs along the edge of the screen, corners too.
- **Shield** (`src/render/skin.ts`): a skin computed once from the ship's own parts, 1.1 m off its surface.
- **Whatever fires can be shot** (`src/sim/mission/standing.ts`): batteries, the cruisers' flak guns, patrols, parked ships. Where they are follows from the clock; `Mission.st` keeps only what was hit, also after you start again. `npm run test:shootable`.
- **Small enemies** fall to one or two rounds (`HP` in `foes.ts`), so they come in lines, many at a time.
- **Guns** (`energy.ts`, `cadence`): rounds per barrel and minute, by power and heat; sound (`guns`, `shells` in `kit.ts`)
  is one second of the real burst, looped at the pace they fire. 4,000 to 6,000 a minute, each a short dash, no trails; every
  fifth from a barrel is brighter, or the eye would see the strings stand still (more than one round per picture).
- **Weak points** (`src/sim/mission/weak.ts`, model `cad-workbench/public/models/vital.js`): gunship, frigate and gun platform carry drums with an armoured panel; rounds take the panel off, then the heart under it is bare, and with it goes the ship. Rail and missiles on the hull work as before. Where they sit: `WEAK`; what they stand: `TOUGH`. `npm run test:weak`, `node tools/weakpics.mjs`, `node tools/gallery.mjs weak/frigate:0.8,0.2,0.7,45,9,0,44:open`.
- **Wrecks** (`src/systems/wreck/`): killed ships break into pieces cut by the CAD workbench (`public/fleet/wrecks/`), as a function of `Mission.wr` and age: `docs/DESTRUCTION-AND-CAD.md`.
- **Fleet** (`src/systems/fleet/`): enemy hulls from the CAD workbench (`node
  ../cad-workbench/tools/export-fleet.mjs`) and the material all hulls and ships share: plating in
  three sizes, seams one pixel wide, paint worn off exactly along the solid's real edges.
- **Planet** (`src/systems/planet/crisp.ts`): the large shapes are baked once into two cube maps,
  everything finer is computed per pixel, down to the pixel, at any distance.
- **Guns** (`cad-workbench/public/models/draftc.js`, `src/sim/mission/attitude.ts`): one long bay in each corner face. The poses
  `run` (front ↔ back of the bay), `back` (ahead ↔ over the tail), `backX`/`backY` come from the model; `AHEAD`, `ASTERN`, `LONG`
  are measured in the exported file: change a gun's numbers and they change too. The barrels glow with the heat (finish `barrel`).
  In a barrel roll the barrels are dragged off their line (`wring`), so the strings of dashes wind into a corkscrew; every round flies straight.
- **Warp points**: buttons in the Workbench panel (`PLACES` in `src/sim/mission/index.ts`).
- **Loading on the way** : the air's shaders and clouds load during the fall (`systems/air`, `begin`): the driver builds them on
  the side, the air fades in when they are there (at the latest at k = 0.16). When the escape leaves the carrier, `systems/level`
  (`unload`) throws the asteroids, the fleet and the ship's inside off the graphics card. A browser without
  KHR_parallel_shader_compile builds the shaders on the title, never in flight.
- **The way down** (`src/systems/air/`): drawn when `View.air` is there: `{ k, dist, back }`. `haze.ts` says what the air
  does at each k (height, colours, fog, light; `airAt(k)`, `fade(k, metres)` for others), `bake.ts` makes the clouds'
  block, their small relief and the land once at the title, `shaders.ts` draws. Look at it without the game: sliders
  "Descent", or `?p=air.at:0.6,air.look:3.14`, or `node tools/air.mjs 0.3 0.6 0.95/0` (k, k/direction, k^tilt).
- **Sound** (`src/systems/audio/`): no samples. `dsp.ts` and `kit.ts` make the effects, `music.ts`
  the score's layers; a worker computes them while the title shows.
- **Picture** (`src/render/post.ts`): HDR, bloom only from what is brighter than white. The
  resolution gives way before the frame rate does (`renderer.ts`, params `res.*`).

## The forge

The ship is a parametric model, not a drawing or a file. `src/forge/`:

- **kernel.ts**: geometry from numbers. Everything is a 2D section (a sketch: a chamfered
  trapezoid ring, an n-gon, a plate outline) lofted or extruded into a solid with flat faces.
  The chamfer strips of a section are marked as edges; the material shows them as worn bare
  metal, so edge wear is exact and crisp without any bake. `opening()` cuts an intake or
  nozzle into the end of a loft (lip, recess, floor). Units are metres; the nose points to -z.
- **model.ts**: a design is a tree of parts. A part has geometry (rebuilt when a shape slider
  changes), a `place(pose)` joint (cheap to move every frame: guns fold, petals open, pods pull
  in), the sliders that shape it, and drag handles (a model axis → a slider).
- **material.ts**: worn paint in the shader, from the part's own coordinates: panel seams
  (one pixel wide at any distance), paint chips, grime streaks blown backwards, scratched
  edges. No textures.
The design itself is `src/systems/ship/draftA.ts`: its numbers and the parts built from them.
The ships you fly are shaped in the CAD workbench (`../cad-workbench/`: draftc, heron, bulwark;
`node tools/export.mjs heron --game`). In flight, the ship variant "Draft A" uses the same model,
scaled to the seed ship's size on screen; boosting opens the main thruster.

## Backlog (owner)

- **The reactor's ducts stay** (owner); what has to be right is the flying in them.
- **The level's corridor on the new physics**, once free flight feels right.
- **Explosions as a simulation**: burns and blasts still look like textures; the idea of the game is that there are none. Later.
- F-Zero feeling for the escape; Bulwark's turret mode; sound redesign; red borders round danger zones.
