# Owner's design notes for series 2 (raw, sorted)

Collected from the owner's brain dump on 2026-12-20, sorted into categories, not yet turned into
`DESIGN.md`. Examples name the series 1 entries where the problem shows.

## 1. Show, don't tell

- If the player can experience something, don't write it down. Text that explains what the player
  is about to find out takes the experience away. No good game does this.
- No explanation on the title screen. "Three sectors, two slipgates, and whatever killed the Ninth
  Fleet" (entry-31usd): nobody needs it.
- No tutorial lines during play. "Feather the trigger and the gatling never locks" (entry-31usd),
  the hint lines in entry-530usd: let the player feel the overheat.
- No numbers that describe the mechanics ("the shell takes 5 s to reload"). Show the reload instead.
- The UI as a whole is far too busy. The owner's UI idea is section 6.

## 2. Levels you fly toward

- No generic backgrounds: an empty space field or a generic valley is not interesting.
- Within reason, everything you see is somewhere you will fly. Landmarks you work toward, as in
  games with strong landmarks (e.g. Elden Ring).
- Each stretch has places that are easy and nice to look at, not only pressure.
- Example of a space level as a journey: an asteroid field first; behind it a carrier-class ship,
  visible from far away; you close in, fly over it and through it; a planet in the background;
  past the carrier, an active battle in the planet's sky; then atmosphere entry, the boss, and
  the end of the level.

## 3. Every level is different in kind

- Not "space three times: blue, green, red". Different places: e.g. one level in space, one in a
  planet's sky, one on the surface, one inside a megastructure.
- Each level brings something the others don't have.

## 4. The sky (build once, use everywhere)

- The player sees it all the time, so make it good once and reuse it.
- (2026-12-20, engine round 2) **Look of an overexposed long-exposure photo:** the galaxy as one
  big, distinct structure, placed relative to the planet (its core rising near the planet's
  horizon); a violet sky packed with stars; warm core, dark rifts. **One band, not arched:** the
  arch in such photos is the panorama lens; in 3D the band is a great circle. The first engine
  sky's band was not distinct enough. Some nebulae should be **distinct features**: red emission
  rings, arcs and knots along the band (owner's reference: wide-field photos of the Milky Way
  and the Orion region, with Barnard's-loop-like arcs and round red glows). Generated, not
  photos (see "Generate, don't ship assets").
- Stars: different sizes and a little twinkle are fine, but it feels static. Add a very slight
  parallax so the stars read as three-dimensional; only a little.
- Nebulae: not random noise. A visible band of the galaxy (higher star density), plus a few
  distinct nebulae you can pick out. Reference: long-exposure photographs of the night sky.

## 5. General rule

- Everything is intentional, or it goes. Each element must add something that is not already
  there.
- **Reward active play; build risk and reward into every system** (like the new Dooms'
  "combat chess"): you give something up to gain something else, and done at the right moment
  it pays off. The best choice should always be to do something, never to sit still. Later,
  perhaps: the longer the player is passive, the better enemies aim (as in Doom), without
  overdoing it.
- **Few buttons, deep switching:** easy to start, the switching takes time to learn, and getting
  better at it must pay. Each system gets a situation that forces its use, so players learn it
  (rule 1), and then incentives to master it.

### Simulate what can be simulated (2026-12-20)

- An animation that can be simulated should be simulated: equations (ODEs) in the sim, tuned
  by their parameters. Want something unrealistic? Put unrealistic parameters into the
  equation. Only what is not physics (camera direction, the warp's window) is keyed.
- Example: the drop out of warp. Not an animation of the planet. You fly straight at a low
  orbit at enormous speed and brake exponentially close to it; how the planet looks follows.

### Generate, don't ship assets (2026-12-20)

- No photos, textures or big assets where it can reasonably be avoided. Generate from
  parameterised source files and seeds, and play with the seeds and parameters.

### Crisp, not mushy (2026-12-20)

- Everything is calculated, so everything should be crisp: no blur, no smeared textures.
  Edges (coasts, clouds, the warp border, stars) are one pixel wide at any distance; detail
  goes down to the pixel. Clouds, coasts and oceans come from functions: design the rough
  shape, a fixed seed computes the rest, never a million hand-placed points.
- The planet may have air, but the orbit is above it: from orbit it is a thin line on the
  limb and does not colour the sky. If we ever fly down into it, colours may change.
- The galaxy is not a texture laid over the sky; it is a great many stars, very dense where
  the band is. Where there are no stars the sky is black, so the stars pop.

### Sliders for what we are tuning (2026-12-20)

- The workbench shows sliders for the parameters of whatever is being worked on right now
  (not a million parameters), so the owner can play with them without asking.

## 6. UI: the power triangle is the reticle

The whole on-screen UI is one reticle. Everything else is shown on the ship itself.

- **Shape:** a ternary plot (a triangle with three coordinates). The aim point is a cut-out in its
  middle. The three axes are the ship's power split: **drives**, **shields**, **weapons**.
- **The power point:** where the ship's power is split. Default: the centre (a third each).
  Hidden normally; it appears only while the power button is held.
- **Power button (one reserved button), three depths:**
  - tap: the point flicks between the centre and the last point;
  - press and hold, then press fire / boost / shield: the point flicks to full weapons / drives /
    shields; the same again flicks back to where it was (how quickly: decide in play tests);
  - hold longer: the point appears and **steering moves it**. The ship does not steer meanwhile,
    so free setting is for calm moments, or for when you want a specific split; in a fight you
    use the flicks.
- **Cap at 80 %:** the triangle's corners are cut off. No axis goes above 80 %; the remaining 20 %
  is shared by the other two, split by where the point sits (half and half on the centre line).
- **Thresholds change behaviour, not just numbers:** above about 70 % an axis is qualitatively
  different. Weapons hit substantially harder than at 60 %; drives make the ship much more
  nimble; shields make it immune to small-arms fire. The other two get weaker accordingly
  (70 % weapons: slower and less shield).
- **The tips (100 %) are special modes,** allowed only in particular places of a level, and only
  one tip at a time (at a tip the other two are off, so two tips can never be open at once):
  - 100 % drives: shields and weapons off, a pure racing mode (like F-Zero GX), to get away
    from something;
  - 100 % shields: the only way to survive some things that otherwise kill you, e.g. crashing
    through the walls of big structures;
  - 100 % weapons: a turret mode, e.g. when something is following you.
  - **The ship's shape shows the mode** (details later): at 100 % drives it fires up the big
    central thruster that is off otherwise; at 100 % shields it hunkers down and retracts its
    delicate parts; with weapons off it stows them in the weapon bay. Situational, to spice
    things up.
- **Bars on the triangle's sides, read like a ternary plot:** the drives side shows the boost
  bar, the shields side the shield bar, the weapons side the **heat** bar. From the point, a
  line of equal share runs to each bar and marks that bar's maximum: in the centre each bar
  can fill to a third; flick to full shields and the boost and heat bars are cut down to 10 %.
  That is how the split limits the bars. These lines show while the point shows.
- **Energy: flicking is rewarded (like weapon switching in the new Dooms).** Players should
  flick the point often, so:
  - each bar keeps its *relative* charge when the split changes: 100 % shield flicked to full
    weapons is 100 % weapons;
  - recharge is a fixed *absolute* rate per bar, slow on its own. A bar with a small share
    therefore refills fast relative to its size; flick back and the relative charge stays. Example:
    shield empty, boost unused: take power off shields for a moment and back, and the shield
    refills faster than by waiting. This "free energy" is intended; tune it in play tests.
- **Salvage drones:** when something is destroyed, small drones from the ship fly to it and
  salvage it. Each drone brings back a little energy, split by the point *at the moment it
  launched* (launched at full weapons: it pays weapons energy, even if the player has flicked to
  shields since). Timing flicks around drones is another way to game recharge; also intended.
- **Score:** destroying something is one point (no big numbers); some kills will be special and
  count more. Hits, shots and missiles score nothing by themselves.
- **Placement:** the reticle stays in the middle for now. Moving it around with the aim probably
  moves too much on screen, so the power triangle may well end up to the side (play test).
  Wherever it goes, it keeps this design, because the triangle is what makes clear that the
  three feed off each other: 100 % power, split it, re-split it fast, never three buttons.
- **Colours, always on, overload by saturation:** each system has one hue, muted normally and
  highly saturated in overload (above 70 %): drives green, weapons red, shields blue or violet
  by polarity. No change to the reticle's shape; the side's icon and bar take the saturated
  colour. The icon sits on its bar's side.
- **Weapon state sits on the weapons side:** e.g. missiles show as pips beside the weapons bar,
  in the reticle. (Artillery will be replaced by something else; the owner will define it later.)
- **Hull:** a segmented ring around the aim point that empties (draft C's centre, made bigger,
  without the glass fills: just lines).
  Play tests must check that a reticle in the middle of the screen does not hide what the player
  needs to see; that is usually why games keep this out of the middle.
- **Off the reticle:** the score goes top right. Lock-on is drawn on the enemy in the world and
  shows that enemy's health. A boss is always locked on with one large lock-on that shows its
  health; parts of a boss can get their own lock-ons (e.g. for missiles).
- **Teaching the controls follows rule 1 (show, don't tell):** nothing is explained in text.
  An interaction is either shown in action (other ships use it), or the level forces it: e.g.
  a field of flak so dense that the player only gets through above 70 % shields. Only then
  may a small on-screen hint show which button does it. The same for the other modes.
- **Missiles and lock-on: a radar ping.**
  - Hold the missile button: a ping goes out and marks everything that can be locked on to.
    While holding, sweep the reticle over a marked thing to lock it.
  - Locks are capped by the missiles you have (the pips): one lock per missile.
  - Release the button, then press again to fire. Locks not fired for a while fade away.
  - The ping also reveals **trails**: where things were. Trails are fixed in space; sweeping
    over an enemy's trail locks that enemy too, so even enemies too fast for the reticle can be
    locked. Trails last only while pinging and fade quickly after (normal enemies' trails are
    behind the player soon anyway; enemies that follow the player keep only their recent trail).
  - **Discovery trails** stay for good: later the same ping reveals hidden paths ("a ship went
    this way two hours ago"). Never taught or explained: players find it while playing.
- **Shield button:** tap: flip the shield's polarity. Hold past a short cut-off: charge the
  **railgun** (replaces the artillery): a second marker climbs up the shield bar; release and
  that much shield is emptied into a hit-scan discharge; the more shield spent, the harder it
  hits. Risk and reward: shield turned into damage is shield you no longer have. (Not: a
  railgun shot that flips polarity, as players would have to shoot at nothing just to flip.)
- **Maybe: shield polarity** (as in Ikaruga). Most enemy shots are neutral; some are charged.
  With the matching polarity a charged shot recharges the shield, with the wrong one it does
  double damage. Polarities: blue and violet. Play-test whether it is one system too many.
- **Drafts:** interactive drafts are on the design canvas "Power triangle reticle — 3 drafts"
  (the owner's claude.ai artifacts): A hairline, B phosphor gauges, C glass and arcs, and
  **D, the current direction**: ternary bars with read-out lines, C's centre, the colours above.
- **Existing parts:** the three axes and their bars exist in some form already (owner: "the third
  version already has this"); new are the power point, the cap, the thresholds and the modes.

Open questions on the UI:
- Does the ping cost energy, and from which bar? How long do unfired locks last?
- Timing of the flick-back and of "hold longer": decide in play tests.

## 7. Music and sound

- **Everything is synthesized.** A browser game has little memory to spare: no samples, no
  recorded music; every sound and every track is generated.
- **During play the music sits in the background:** mostly percussion, drums that give a beat
  without pulling attention (the owner's references: the drums in Lylat-era Star Fox music and
  in the Battlestar Galactica TV series). It may be a bit dissonant and trippy, so the player can
  get into a trance (reference: Infected Mushroom's psytrance).
- **Bosses get their own theme.** A title theme: undecided (the title screen is in the warp,
  which sounds like an anechoic chamber, so probably none).

## 8. Warp (between some levels)

- **Going in:** the ship speeds up exponentially: slow at first, then very fast, so planets drop
  away into the background almost at once. Briefly the stars stretch into lines (as in Star
  Wars). Then real space wraps around the ship: a border flicks over it and collapses into a
  single point behind, where you came from.
- **Inside:** completely black, an endless void. One tiny point behind (where you came from),
  one tiny point ahead (where you are going). It is meant to be liminal and uncomfortable, a
  place you are not supposed to be: odd lighting, Dutch angles, sound as in an anechoic chamber
  (no echo at all), the unease of the Backrooms, the fear of deep water where you cannot tell
  how far the bottom is.
- **Coming out:** the reverse. The void wraps up behind you, the place you enter wraps around
  you from the front; stars are lines for a moment, then stars; the ship decelerates
  exponentially, and a far-away planet grows to fill the screen within about half a second, so
  you almost crash into it (as in Star Wars). Then the new level starts.
- **Arrival is in the middle of the action:** the enemies are already there and the shooting
  starts at once. Surprising the first time, and on purpose: it sets how this game works, no
  long introductions. A little leeway so nobody dies instantly, but no slow start.
- **The warp is the only place of peace:** irritating, but nothing happens there. No steering, no
  shooting. Between levels the player is usually in warp; later, any talk (calls, story) happens
  there.
- Details later.
- (2026-12-20, engine round 2) The time looking at the point before the drop was a third too
  long. The opening should take longer, like being devoured. And it need not be uniform in
  time: **a tear in real space**: a small rip first, it pulls back a little, then it rips open
  completely. Its border is imperfect: flimsy, with short fingers that wrap around you; a
  perfect circle only when fully closed or fully open. The planet must not slide sideways
  after the drop: you fly straight at it (now simulated, see the rules above).
- (2026-12-20, engine round 3) Entering and leaving the warp are the same: the way real space
  wraps round you when you arrive is the way the void wraps round you when you leave, with a
  little randomness each time but the same principal shape. The shape is roughly round: a hole
  opens, short fingers come out and wrap round you, ragged edges. Not a slit-shaped tear. The
  round-2 planet approach (straight at the orbit point, exponential braking) is good.

## 9. Title screen and start

- **The title screen is the ship in warp:** seen from the front and a bit to the side, flying
  through the void, barely moving relative to the camera. No other intro.
- **Start game:** the ship flies past the camera, the camera flips behind it, about a second
  later real space pops up, the ship drops out of warp, and the shooting starts right away.
  Very much to the point.

## 10. The ship (2026-12-20, engine session 2)

- **Big:** not bigger on screen, but a big ship in the world: the size of Serenity (the ship
  from *Serenity* / *Firefly*), a freighter-sized gunship, not a small fighter.
- **Worn:** the used, weathered look of Star Wars hardware. Rugged is fine; not clean, not
  rounded corners.
- **Guns:** in the style of Armored Core: really big guns.
- **Form:** close to Captain Falcon's glider in F-Zero (the racing machine's form language:
  long low nose, cockpit set back, big engine pods), but big. Our own ship, not a copy.
- **Built as a parametric CAD model, not drawn:** parts that move, the shape derived from the
  model's numbers. The owner looks at the shape and says if it is right; Claude reads the
  numbers. If the engine needs an asset design tool for good models of any ship, build it.
- **Like CAD sketches:** a 2D sketch, then the 3D shape comes from it by extrusion (or loft).
  Concept art can then be made from the 3D model.
- **A garage mode** to talk about the ship: no warp, no flight. The owner moves sliders and
  drags parts by hand; whatever the owner can do by dragging, they will do, the rest they say.
  Not many tools. Claude sees what the owner did (state, log, kept values in the artifact's db).
- Packaging: separate asset files are fine; an artifact must still be buildable from it, and it
  should install on a machine with one click.

### Title, warp and chase camera (2026-12-20, engine session 2)

- **Title:** the ship should fly toward the goal (the bright point in the void), not toward
  us, and sit nearer the middle of the screen: seen from behind and to the side, always
  pointing at the white target.
  - Correction: the target sits top left (where the old "behind" point was); the ship comes
    from the bottom right, flies up toward it and sits about mid-screen. The owner set it with
    the "Title camera" sliders and said it is now how they imagined it (their values are the
    defaults: camera 4.9 m left, 4.15 m up, 8.65 m behind, aim −1.05 / +0.7, tilt −0.02).
- **Leaving the warp:** the whole opening (the tear wrapping round you) happens in the title's
  view; only once you are in real space does the camera switch to behind the ship. The swing
  stays, as a short move once already in real space.
- **Going into the warp** (the other way round): the ship stays on its course and the tear
  opens just ahead of it; the camera keeps its place behind the ship until you are inside
  the warp, and only then switches to the warp/title view. Before, the ship was pulled to the
  centre at the start, which looked like a jump everywhere but the centre.
- **Chase camera:** lower than before; you mainly see the ship's back, like Lylat Wars (Star Fox
  64; dictated as "Lilith Wars"). The ship must never be able to leave the screen.
  - Correction: no bouncing at the edge, and not so strict: half the ship may leave the
    screen as long as you still see the rest. The first version stopped the ship just above
    mid-screen when flying up. Now its centre may reach each edge of the window, and it stops
    there.

### The ship, second round: the back (2026-12-20, from two F-Zero screenshots)

- Draft A has too little detail at the back, and the back is what we see most. We can't copy
  F-Zero, but the owner likes how its back looks.
- **Thrusters:** many small thrusters on the sides of the back, active in normal play. The big
  thruster in the middle is an **iris**: closed; opens somewhat at high speed; opens fully in warp.
- **Centre structure:** keep F-Zero's structure in the middle with a tail that shows a bit;
  for us on the top **and** on the bottom.
- **Drop the nacelles (engine pods).** Instead, side wings in two halves, the same height up
  as down: in battle / close quarters they are one wing to the side; at high speed and in warp
  the upper half flips up and the lower half flips down (like the screenshot's side plates).
- **Thick back:** straight out from the back to just before the cockpit, then narrowing; back
  thrusters on the top (deck boosters), which is how it narrows. Keep the colours.
- Guns are the next topic.
- **Warp target:** the small point in the warp is our next target and the centre of the rift;
  it must show as soon as the rift opens, not some time later.

### Side tool: parametric CAD with an agent (2026-12-20)

- The garage should end up outside the game's artifact. The CAD does not go into the game;
  ships are files the game loads, hot-swappable while flying ("load the new model").
- For the owner's other project (systematic engineering tools) a parametric CAD in the
  browser is one side tool, and a CAD built so the owner and an agent work on it together is
  another. Build it separate from Starfighter; it may move to its own repository later.
- Reuse what exists where the licence allows; we don't have to build everything ourselves.
  What must keep working is the way of working: the owner plays with it, the agent sees what
  they did.

## References

The owner's references are what the design orients by: keep them as named. (Notes are
dictated; a name the speech-to-text garbled is written here as meant.)

## Open

- How much are tests worth? entry-12usd and entry-31usd have no test suites, only headless bot
  runs of the whole mission; entry-530usd has 155 tests. None failed the benchmark's checks.
  A way to measure it: give each entry the same follow-up change and see what breaks and what it
  costs (HANDOVER.md, "Maintainability").

### Draft B, revision 2 (owner, same day)
- Only ONE central drive (the iris). The two deck boosters are gone. Many small thrusters to the sides are fine (now 5 × 3 each side).
- Too bulky vertically: back height 4.8 → 3.6 m, cockpit height 3.2 → 2.6 m, centre tails 1.6 → 1.0 m.
- Guns dropped for now. Later: they sit inside the hull and come out.
- Wings: a stub wing that is always there; flaps hinge on its tip. Battle: flaps fold out flat → a longer wing. Out of battle: the upper flap folds up, the lower flap folds down (speed configuration).
- The owner had not seen Draft B: the page reopened Draft A (its saved state counted every model as seen). Models now carry a `rev` in models/index.json; a higher rev opens that model once.

### Draft C, from the owner's pencil sketch (sketches/owner-sketch-draft-c.png)
- Draft B was too boxy and too busy. The owner draws the shape; we build from the drawings.
- Shorter (30 m), wide flat body with a long-octagon section; blunt nose, not pointy; cockpit worked into the shape (window in the rising front of the centre body, small fin on top).
- The back is set in, with a rim around it. Calm and symmetrical: one oval main drive, three small thrusters in a triangle on each side. Bump on top (centre ridge), keel tab below.
- Round intakes in the side blocks' fronts (the circles in the front view).
- Stub wing on each side point, flaps on its tip (as in rev 2 of B).
- Main drive: petals hinged on its edge fold into the bore (closed / half / open by mode).
- The owner will play with the sliders next.

### Draft C, revision 2 (owner's marks: marks/)
- Owner's slider values became the defaults (length 24.2, centre body 6.7, nose out 8.7, nose tip 2.55, side edge 1.7, ridge 0.55, keel 0.45, wing from the back 1.8); width then made slimmer, 15.4 → 13.6, as asked.
- The centre body must not get narrower behind the cockpit; the whole shape more fluid: one smooth nose curve.
- The window is not a rectangle: it follows the body's edges (its frame is the centre body's top face).
- The rear details are spoilers: the ridge (top) and keel (bottom) run out past the back and curl away.
- THE IRIS IS ROUND AND OPENS LIKE AN IRIS. Blades pinned on the rim, turning together (78°, worked out numerically so the closed blades cover the hole and the open ones clear 96 % of it; the drive's size is limited so the turning blades stay inside the body).
- Thrusters and intakes must move when the body changes: their places are now fractions of the free space (centre ↔ side). The thruster triangles point outward, to fit the octagon's tapering ends.
- The workbench must keep changes when switching models: now saved per model (db `work/<model>`), dropped only when Claude bumps that model's revision (having worked them in).

### Draft C, revision 3: the guns (owner's description; first shot, owner will draw corrections)
- Four guns, not big, one in each angled corner face of the body (the faces point diagonally).
- The corner faces store the guns. When the wings flip for battle, the bays open; the rear half of each gun (receiver + chamber) comes out first, on a two-axis gimbal like a laser tracker (reference: marks/gimbal-reference.png): turntable on the bay floor, fork, the receiver held on side bearings.
- Then the barrels: pushed from inside the ship through the receiver, they grow out to the front and click in (like an MG barrel change, but nothing around the barrel). That is why a barrel can be longer than the hull it sits on.
- Overheating: the hot barrel is taken out and a fresh one comes in: that is the cooldown animation ("Barrel change" mode).
- The gimbals follow the reticle a little when flying (poses aimX / aimY, up to 6°).
- Modes now have `steps` that play in order. Battle: doors + wings + iris → receivers → barrels. Speed/warp: barrels in → receivers in → doors close + wings + iris.

### Draft C, revision 4: doors, heat, rockets, drones (owner; marks 11–12)
- Bay doors slide in under the skin so they are not in the gimbals' way. Barrel: work on it later.
- Guns make heat. Radiators behind each gun glow hotter the hotter the guns are (pose `heat`). Top and bottom radiators exist; for gameplay the top ones speak for both.
- Firing rule: normally ONE gun fires at a time; over 70 % heat, TWO at a time; OVERDRIVE: all FOUR fire all the time and the radiators glow full all the time (preventively).
- Rockets: 6 in all, 3 a side on top, in line with the gun bays (mark 11: "make them align a bit better"). Use is limited by how fast they respawn. Each cell shows when its rocket is ready (pose `ready`, 0…6 lights). Launch: pop out of the ship, small thrusters turn them to the target, then straight at high speed (not slow homing).
- Drones: 6, 3 a side underneath, in the same places (mark 12). Fully automatic: they pop out to the left and right like flares, fly off-screen (not to crowd the screen), collect their thing, come back off-screen and re-attach underneath.
- Workbench: motions can have `range: [a, b]` (one pose runs several motions in turn); parts can `glow` with a pose (heat, ready lights).
- The game should always take the latest model.

### The game flies the latest workbench ship
- Owner: "put that into the game … the game can always take the latest model."
- `node tools/export.mjs draftc --game` (in cad-workbench/) writes engine/public/ships/ship.mesh.json and ships/index.json. The game checks index.json every 4 s and swaps the ship in while flying (variant "Latest from the workbench", the default; Draft A stays as a variant).
- In the game: battle when cruising, high speed when boosting, warp in the void; the mode steps play in their order along the way (guns in before the wings fold, out after). Same metres-to-screen scale as Draft A (46 m → 5.2 units). Drawn with the forge's worn-paint shader; radiators and ready lights glow through their own glow level.
- LATER (owner): 1.3 MB is a lot for a ship. Store it smaller: quantised positions (16-bit), no normals (flat shading computes them), per-part finish runs instead of per-vertex data, gzip/binary. Shapes themselves would need the 23 MB CAD kernel in the game, so no. Not now.

## Drives, flames and the warp switchover (owner, 2026-12-20)

- **Title camera:** a "Distance" slider (Title camera group) moves the camera along its line of sight. It defaults to 0.8, i.e. 20 % closer.
- **Configuration changes only for the warp, never for boost.**
  - Into warp: the ship folds up first, while still in real space with the camera behind it. Order: barrels in, receivers in, doors shut, flaps up, iris open. Only then does it accelerate into the tear.
  - Out of warp: it brakes ("Warp timing → After the drop: slow down first for", 0.4 s), then unfolds in the reverse order.
  - The switchover takes "Warp timing → Switchover" (1.5 s; the owner said up to 2 s is fine). The steps overlap by 30 % so it flows.
  - The switchover is simulated as `world.fold`.
- **Boost = afterburners only:** much longer flames, a white-hot core, shock diamonds, a bigger glow round the nozzles.
- **Flames:**
  - colours: blue main drive, yellow small thrusters;
  - the main drive's flame is as wide as the iris is open;
  - the nozzles are listed in the model file (`exhausts`). Their flames are drawn by engine/src/systems/ship/flames.ts; the workbench has a copy of that file.
- **Trails** (references: exhaust-reference-boost.png, exhaust-reference-trail.png):
  - long soft ribbons behind each nozzle that run off the screen past the camera;
  - each leaves along the ship's axis and bends into the path the ship flew, so sideways moves slant it;
  - boosting makes them much longer.
- **Energy (until the energy system exists): slider "Drives → Energy in the drives".**
  - Below 1/3 the small thrusters go out pair by pair: the outer pair first, then the lower, then the upper. A dying one sputters.
  - Above 1/3 the iris opens with energy, fully at 1.
  - In the workbench, poses "Drives: energy" and "Drives: afterburner" show the same thing.
- **LATER:** lightning when boosting (seen in the reference; the owner is not sure they want it).

## Shield lance (owner, 2026-12-20)

- **What it is:**
  - the idea is the Swordfish II's underslung cannon (lance-reference.png), "not that crass", not dominant;
  - a lance under the hull that projects the shield and fires the railgun;
  - it is not a two-rail railgun, has no antenna dish and no spikes: the owner tried a dish, spike rings and a fork and dropped them.
- **Stowed:** it sits in a slot along the bottom centre, with its underside and fins showing.
- **Out (pose `lance`):**
  1. the carriage drops it;
  2. it slides forward through the carriage;
  3. the mast telescopes out in two stages ("mast extends by", default 11 m). The needle tip ends about half a ship length past the nose.
- **Shield (`shield`):** the tip glows.
- **Railgun (`rail`):** the coil bands along the mast glow, and the shot leaves from the tip.
- **Modes:** Shield, Railgun and "Lance in". Warp stows the lance.
- **The owner wants it long:** the length is configurable, so they can check it out.
- **LATER:** in the game the lance stays stowed for now (no shield or railgun controls yet).

## Refinement proposals (owner asked after the ship's first version)

- **Where:** the "Draft C: refinement proposals" artifact (design-output/proposals/ship-refinement/). In the workbench they are buttons under Proposals.
- **A · Sharper chine:** side edge 0.95, corner slope 2.3.
- **B · Forward lean:** nose lower, front slopes longer, ridge and spoilers higher, back rim flared (new params `flare`, `flareRun`).
- **C · Rest and detail:** panel seams (new param `seams`).
- **D · Fuller nose:** fuller nose and a longer window.
- **My pick:** A + C, plus the lower nose from B. Waiting for the owner.

## Second design session: baseline, grille, winglets, silhouette proposals (owner, 2026-12-20)

- Owner kept A (sharper chine) and C (panel seams); that state, with the gimbal fix (turntable
  down in the bay, long fork arms), is frozen as its own model `draftc-base.js` ("Draft C
  baseline (A + C)"). Draft C goes on from it.
- The owner's saved workbench values (rev 6) held proposal D's fuller nose (curve 2.3, tip 3.2 m,
  window 5 m); they are now Draft C's defaults (rev 7).
- Nose tip set in like the back: a rim round a grille (`grille`, `grilleRim`, `grilleBars`).
- Winglets on the flap tips with a spike forward (`wlH`, `wlSpike`, `wlRake`); they move with the
  flaps (out in battle, folded inward over the body in the warp).
- Owner: "it's a bit too boxy… every spaceship needs to be identifiable by its silhouette…
  create nacelles out of the sides, but do it right… be wild." Research and six proposals plus two
  combinations, as buttons (params under "Silhouette", all off by default): 1 twin nacelles,
  2 arrowhead, 3 shark fin, 4 wings down, 5 tail blades, 6 dart; picks "arrow + pods" (1+2+4+5)
  and "interceptor" (6+3+4). Page: design-output/proposals/ship-silhouette/ (artifact "Draft C: silhouette
  proposals").
- Owner on the first nacelle try (channels cut into the box): "just cutting slots into it isn't
  it". Nacelles are now real pods: closed octagon tubes with their own front, intake and set-in
  back (a column of three thrusters), open air to the fuselage, one swept pylon each. Their outer
  faces stay where the side blocks were, so bays, rockets, drones and wings are unchanged.
- Waiting for the owner's choice; the game flies Draft C with no proposal on.
- Owner's choice (end of the ship design session): the interceptor without the fin ("why
  have that?"); the arrow + pods pick was "way too busy". Draft C rev 8 has the dart's proportions
  and wings 16° down; the proposal buttons are gone, their numbers stay as sliders. "We can always
  change it later." Session cost: HANDOVER.md, "Cost of the ship design session".
- After the session (owner): the shield lance comes out whenever the guns do (battle and
  overdrive, the shield up as the barrels click in; the warp stows it). Later: switching the shield
  off keeps it in. Thin white trails off the top of each of the four winglets ("no sense in space,
  but it's cool"); they ride on the flaps (exhausts of kind "tip" with a `part`), longer with
  speed, much longer boosting.

## Play test of run 3.1, "The carrier" (owner, 2026-12-20)

The owner played `entry-10usd` (one level on the engine, built by one agent run for $10).
Verdict: not very good, mostly because the fidelity was too low. What follows applies to the
game, not only to that entry.

**Controls and pause**
- **Esc in a mission pauses the game.** It never warps back to the title mid-mission (that was
  the training ground's shortcut).
- The pause shows which buttons do what, in one place, laid out so you see it at once. In run
  3.1 the keys were scattered over the screen and had to be searched for.

**The reticle and the UI (design input corrected)**
- You must be able to aim at anything you see, so the aim point moves on its own. If the
  whole UI moves with the aim point, it is in the way. So **the power triangle leaves the
  centre**: the aim point is its own small mark, the triangle sits elsewhere on screen (where:
  open; the "side" variant is the start). This replaces "the whole UI is one reticle with the
  aim point cut out of its middle". The owner: "that's bad design input, not the agent's fault."

**Fidelity**
- **Everything in the level is at the ship's fidelity**: enemies, the carrier, platforms,
  turrets. Boxes and faceted placeholders are not acceptable; the ship (Draft C from the CAD
  workbench) is the bar.

**Sound and music**
- The sound had **no heft**. Synthesized does not have to sound thin: the earlier builds were
  synthesized too and sounded better. Shots, hits and explosions need weight (body, low end,
  impact).
- The earlier builds' music was better than run 3.1's.

**Weapons and systems**
- **Keep:** the interplay of the railgun and the normal gun felt good.
- **Missiles replenish too often.**
- The systems (triangle, energy, overload, tips) were all there but the owner did not use them
  much. That may be the systems' design, not the run: watch it in later play tests.

**Level 1, as the owner sees it**
- Reference: "Zone 7 in Lylat Wars" (as dictated; probably **Area 6**, the space defence line
  before Venom with its battleships, or Sector Y's fleet battle; ask the owner which).
- First a defence screen of small to medium ships: defence platforms, drones, small ships,
  destroyers. Then fly toward the big ship and fight on it (run 3.1's carrier approach and the
  run over its deck were liked). Then the boss: incapacitating or destroying the big ship
  itself.

## After run 3.2: ships, warp, phone (owner, 2026-12-21)

- **Bulwark** (run 3.2's gunship): liked "quite a lot". But nacelles set apart from the core make no sense
  and make it too busy: move it all in. The yellow boxes on the deck: remove them or make them what they are
  supposed to be (they were radiators). The armour plates make no sense. The style is utilitarian. Keep the
  chunky guns: "we can make them easily the same chunkiness on Model C".
  - The first answer to that (Bulwark II, 10 m wide) was "too chunky", "too bulky"; it is now 8 m and lower.
- **Draft C:** keep the overall shape; smoother lines, more details. What is not good is the front: "the front
  window just doesn't look proper", and the nose's shape. A grille up front is a good idea, but it should look
  more aggressive. A few iterations, especially on the window.
  - Built: three fronts to choose from (chisel, ram, fork), each with a framed cockpit. Not chosen yet.
- **Warp:** it eats real space when you go in, and real space eats it when you come out. No green tint (said
  before; run 3.2 had lost it because it started from an older commit).
- **Crisp:** the planet and the whole look, without breaking 60 frames a second.
- **Phone:** the game is playable by touch.

### Verdict at the end of series 3 (owner, 2026-12-22)

"Really impressive, especially for the cost"; a big step from the last model. All of it is kept, and the next
series starts from it. What is not right yet:

- **Busy, but the important details missing.** A tendency to add things and then drop what matters. The owner
  counts this partly as a specification issue: it was not written down.
- **Warp:** too busy, "it's losing the core of what it's trying to represent, which is the warp swallowing the
  real space, or the other way around". Lightning and freckled spots were never meant: "it was supposed to be
  one solid border".
- **Bulwark's iris:** "behind the iris is nothing. This just looks weird. These are details that a human would
  never build this way."
- **Sound:** some of it is not nice. A matter of feel; the owner will say which sounds.
- **Controls:** the next thing to tackle, right away.
- **Balance:** maybe how things overheat.
- **Hard freeze when new models load in:** "we can't have freezes". Load over several frames, level of detail.
- **More on the freeze:** it was not a ship change but the big ship coming into view, "what felt like half a second".
  27 ms is outside the budget too: do it in steps over several frames.
- **More on "nothing behind it":** no need to build what is not seen, and it must not cost performance; "we don't
  need to overdo it". But the ship "is something that's supposed to be used in universe, so it has to be
  reasonable with its design choices. We can't just slap stuff onto it that doesn't have a meaning."

## Controls (owner, 2026-12-22)

- "I suppose this game is played best on controllers": the main thing used is a controller (the owner has a Switch
  Pro). If none is detected, the keyboard is the fallback.
- One overall control system, and "everything needs to be mappable".
- The layout itself is discussed after the owner has played with it.
- The Switch Pro works. The power triangle goes on the unused stick (agreed the same day): push toward a corner,
  the split stays when you let go. The power button stays as well, to compare. The first idea for the mapping came from the agent;
  this is the owner's, by how they grip it:
  - "I usually don't use both shoulder buttons, and so we shouldn't need to use both": only the bigger ones.
  - **B** (bottom) "is something that we almost always press. So that's where the shooting goes". **Y**, where the hand
    sits, is second most: flick for the shield switch, hold for the railgun. **X**, "because I can reach them with
    one thumb": hold to lock missiles, press again to fire. **A** is left: boost.
  - **ZL / ZR held: bank.** The ship "would go vertical" and "strafing through either side is a bit faster".
    **Pressed twice: barrel roll.** (They have no analogue travel on a Switch Pro, only on and off.)
- **The ternary plot is not shown in normal play.** Touching the free stick brings it up "in the middle and quite a bit
  bigger", "so I can fine tune where I want to go". Move, press the stick to confirm. Pressing without moving
  toggles between the centre and the last split. No power shortcuts with buttons on the controller: "if I'm using
  the stick, I'm not using the buttons".
  - Built so: letting go without pressing changes nothing. Keys keep their power button; the triangle comes up
    for them too while they use it.
- **The pop-up holds only what choosing needs:** "indicators on when some behavior changes or stuff like this".
  **Everything else is one cluster top left:** the bars "with their cutoff that depends on the power mode" and
  "everything we have in the UI", "so as little space as possible is blocked".
- **It has "the usual grid"** of a ternary plot, with "lines that connect to the percentages" from the point. The
  **tips are always shown**, "by default they don't have the color, so it's clear that they are switched off";
  switched on, "they get the color".
- **Two drafts of that display** (pause menu, "Display"): the cluster top left, and a round reticle with four arcs that
  fill up: hull and shield on one side, boost and weapons on the other, shield (and boost) inside, pips for the
  missiles in the weapons part, and "on top of every one of those, just very small, the button for it".
  - **Chosen after a look at both:** the bars that fill and empty go in the reticle, "the score and number of ships
    remaining" top left: "that would be pretty clean". The full cluster stays as the other choice for now.
- **Every line of the UI gets an icon** (a ship for the hull): the row of missiles was taken for lives.
- **The buttons sit at the bottom,** "at the start of the bar", "always in the same place", with "a small circle around
  them". **The three percentages of the triangle stand still** in the middle, one per line: "they don't have to travel".
- **The reticle is symmetrical** (replaces hull and shield left, boost and weapons right): the hull is "a full circle
  that's always in the middle", the buttons at the bottom mirror each other, all of it a bit bigger. Built: shield and
  boost left, weapons and missiles right. **Every bar in steps of 20 %**, "5 sections are enough".
- **Flak must read before you fly into it:** "a lot of explosions in space" (picture: a frigate in a sky full of
  golden bursts and glowing splinters), with "traces from the thing who fires". "The ships can't start their flak
  field while you're already in it, because that will just kill you."
- **Warnings:** a red warning triangle with the remedy as a small pill in its overload colour, the pill "in the same
  orientation" as in the power triangle, "so you know where to flick the stick". It is **projected onto the danger**,
  like on a fighter's head-up display: "if I fly to the side of the flak field, I see it moving away from me", the
  colours "a bit dim". It shows the right stick being pushed towards the remedy, and **no buttons beside it**: "the same
  icon shows up in the overlay, and I think they can get it from there. It's show, don't tell. They can do a bit of
  thinking. It's actually fun." The "!" stands in the middle, under it the icon of what you use: the right stick, or the
  key for it on a keyboard.
- **A warning travels with its danger** "as a general rule": if the danger has a position it moves with it (the
  reactor's sweeping wall of light); what is behind you goes to the lower edge. "Not too intrusive: it's an overlay
  in the HUD of the pilot."
- **Idea, not decided:** a free flight mode in places like the reactor, as in Lylat Wars. "But I have to play it first."
- **The reticle 50 % larger and thicker "for now", with a dot in the middle** "so we know where we are aiming".
- **Six missiles stay six:** the ships carry six.
- **Three ships per level, never more,** shown as ×3 at the ship. Built: losing the third leads back to the title.

## Play test with the controller (owner, 2026-12-22, evening)

- **Particles must not flicker:** "I really like the stars, but they make things a bit difficult to read. The flickering
  particles don't help. Stars can flicker, but these particles can't."
- **No overlay in pause:** the reticle is "irritating against the buttons".
- **Reticle: radii still too small, the dot in the middle smaller:** "it needs to be very precise".
- **The ship is too small:** like in Lylat Wars, "twice as big, I suppose".
- **Flak killed me with the big shield on.** "The whole idea is this flak fire doesn't diminish the shield when I
  actually activate the shield."
- **The warning pings visually, on and off, without a sound.** And "some indication that we actually set up our power
  correctly, so we know that we eliminated that danger before we fly into it".
- **Flak always fires,** "even if we're not close to it; once we get close to it, we see that it's actually a danger".
- **The smaller frigates have a flak field too, and it can move.** They must be defeatable: "if I fire a fully loaded
  railgun and all of my missiles into one of it, it should go down".

While it was being built (owner):
- "Something is draining my shields. It could be the frigate, but then we can't have that … before we added the flak shield, the frigate seemed to have some thing that would just drain the shield crazy fast … really not survivable."
- Readability: "we have this idea that we have a head-up display, an overlay. Enemies should have a small red border, so they are marked as enemies, easier to read. Probably also danger zones … It shouldn't be too intrusive. Let's start with the enemies first."
- Idea for later: a way for the agent to look into the owner's gameplay, so that the owner can say what is wrong ("at some point").
- The frigate again: "something that fires at us that we can't dodge, and that is too strong … it felt like a point defense or hit scan thing that was impossible to avoid." The rule from this: **either it can be dodged, or the full shield blocks it** (and it is shown), and not much of the second kind. A frigate gets its own flak field that does no harm once the shields are switched, with the indication; "then we should put some distance between the frigate and the big flak field. Otherwise, everything needs to be dodgeable."
- "That can be a general rule. It's okay if we add hit scans to the enemies, but then they need to be identifiable with that warning. The big shield neutralizes hit scans. Any other enemy attack must be dodgeable." (now a principle, and `npm run test:rules` checks it)
- Sound: "We can't have a warning sound when the health is low. That's insane, just irritating … be very conservative with warning sounds. Do it like in Doom: when you get down to low health, you have the beep beep **once**. Same with shield, beep beep once. If a hazard pops up, it can do that once."
- "Sometimes my own trails don't leave the screen. They always have to leave the screen." Ship a bit closer to the border and a bit bigger, then they also take less space. A trail that ends midway in the screen is not okay.
- The red borders "are a bit too strong. Make it a bit weaker."
- Hazards: "Make a not mitigated hazard red, and when it's mitigated, yellow. But not a check mark. That's not something we would put into a military cockpit."
- "What the random B in the screenshots is for? It just floats around in the middle at the bottom. Let's not do that. Everything needs to be context sensitive. We already have the B in the middle, and it indicates that it shoots. That's enough." (floating key hints are gone)

## Second play test of the day (owner, 2026-12-22)

- **The stick confirms by itself:** "One thing that we did wrong was saying that you have to press the stick to apply a change … I position the stick somewhere, and then I let it flick back, and the flick back is me confirming what I want to do. If I want to reset, I can always just press it … You need to be able to differentiate between the flick back and the user moving the stick. If I flick it into one corner, that would instantly change that." Press = back to the middle.
- What it is for, "a bit of a cheat code": shield half full, flick to shields, that is half of the big shield, "so I win some shield", then charge the railgun: "a very powerful shot … to destroy big enemies, if I get it to work. But the flicking needs to work."
- "Crashing through the door made the game freeze."
- "It's a bit weird how much the ship banks when I go up and down and left and right. It seems to me like the guns don't point where they shoot. They really need to point where they shoot. The ship can't bank too much, so it points in the direction where the guns then can't shoot at the target."
- **Reactor, later:** "a bit weird because we basically flew around it with a stationary object. That's not how this works. We need to add free flight mode and then design the battle differently, so you're actually making use of the free flight mode. And when we switch into escape mode it should feel a bit more like F-Zero, but we can work on that later. In principle, it's all good. Let's get the UI finished first." Then feel and sound.
- **Markers belong to the world:** the warnings "didn't feel like they are connected to the world. The idea is that the warning is a sprite that is located at a place in the universe, always oriented towards you, like in an old game. If you fly past it, it's gone. And they were too big." The same for anything marked: "attached to something in the world, a sprite that always faces you"; an enemy could get one that points down on it with an arrow and moves with it. Hazard markers red, yellow when mitigated.
- At the end, when the view flips after flying out, "we saw again the end of our trails. That just looks weird. They should just fade out."
- **Thrusters:** "for moving up and down and left and right, we actually have thrusters on the body, and they fire when we move, like small thruster rockets. So we don't need to point our nose up or down. We just activate the thrusters, we move up, and the nose stays oriented towards where we shoot at."
- **Thrusters, exactly:** not one per push direction. "We have these diagonal surfaces (C design). One on each of those at the rear and one on each of those more or less in the middle of the ship, so 8 in total. They fire depending on how much that point would move. The nose would always be halfway oriented towards where we shoot at. Small, quick movements are first seen only in the barrels, at some point the nose reflects that, and then the barrels are straight again. The strafing is done by the thrusters. All of this you should be able to compute with kinematics. It shouldn't be estimated, because then it just looks weird."
- **Wings:** "Why do we look like an X-wing? They are either fully closed or fully open, and only fully opened in the speed overload mode. They don't go like this X thing."
- **Thrusters, physics:** "Really make this physics-based. You know the vector in which you're flying. If a thruster would help with it, you activate it. It's really just an equation."

### Level 1, redesigned (owner, 2026-12-22, dictated while play-testing)

- "It seems like you removed the asteroid field. We fly into the asteroid field. The asteroid field and the wreckage there kind of hide the carrier." Start in the field with some debris; "when the asteroid field clears at some point, we see: behind it there's actually this carrier."
- Now, "if we leave the warp, it pops in, it looks weird, and we don't have a good perspective on it because it's straight towards us. It's just not that interesting."
- The field is **to the side of the carrier, so we see the side profile.** The carrier is flying towards the planet and we see that.
- "Flying through that narrow thing is really cheesy, just a generic Star Wars thing." No open channel: "a carrier like that wouldn't have an open channel." **You can redesign the carrier.**
- **Route:** along its side → into one of its hangar doors, shooting the fighters that come out of it → through its insides, cargo bays and so on → the generator, destroy it → ride the wave out → out where the big thrusters are, or rather: "we fly through it and we don't leave to the rear": **in through a bay on one side, out on the other side**, and it blows up. "The way we fly through it has to make sense in terms of where the reactor is and where the bays are."
- At the end we travel **towards the planet**; the next level starts there, flying towards the planet.
- **Warp animation:** "rework the animation of the warp. We talked about it: the whole bubbles and lightning on the side. Please rework that."
- "Feel free to spawn agents for this."
- **Flak only once detected:** "It wouldn't make sense if the flak field is on while we are in the asteroid field. Once we leave the asteroid field, the carrier detects us, and then it starts its flak field."
- **Boss and shield (2026-12-22, while the redesign was being built):** "Something with the boss doesn't work as intended. It requires us to overload the shields, but it doesn't give us the overloaded shield. I think this was also a problem with the door we run through: if we need the overloaded shield, it needs to show us that we need the overloaded shield."
  - The shield is too big: "It needs to be a small bubble around the ship, not wider than our own wings. Just an oval that wraps around us."
  - The boss teaches switching: "Right now the winning move is probably to go into max shield and then only use the railgun. I want to teach the user that they have to switch. When we have the wall going left to right, that's when we switch to the big shields. Give it a technical implement that rotates, always on: for example the two rings shoot rays towards the outside that we can only get through with the big shield. If we are not in immediate danger, we need 100 % weapons, because that's the only thing that can actually harm the core. The user needs to switch between full weapons and full shield, and both are available. The first mission teaches you everything you need to know."
  - "We are still getting a hit animation if we touch the walls, even with the shields activated. That shouldn't happen."
  - Sounds: "They are too much", to be talked about at some point.
  - "Work all of that in, and then we stop for now."

### The boss, as the owner means it (2026-12-22, after seeing the rebuilt one)

- **The planes come from the rings themselves.** "You had these two rings with that gimbal that were rotating around the core. My idea was that they project outwards from their own center through their own radius, like a plane of plasma or whatever." So each ring spans its own plane, from its rim out to the chamber's wall, and the plane tumbles with the ring. (Built instead: two projectors throwing upright walls of light. Wrong.)
- You can only fly through a plane **if your shield is at max.**
- **Free flight.** "We are in free flight mode, and so you have to avoid these two planes. You have some turrets on the side or something, maybe some enemy fighters, and then you have to find the time to actually switch into gun mode and shoot at the core."
- **The escape:** "We really have to get through an F-Zero feeling, which means also drifting and braking and accelerating and corners, but we're going to do it later."
- That the test pilot loses its ships in the escape is okay: it "is not really representative of what humans can do."

### Next round (owner, 2026-12-22): warp spiral, free-flight boss, fleet, straight shots, guns, the descent

- **Warp:** it "lost a bit of its original." The edges "can be frayed, it's okay if there is basically noise around on the edges. I just don't want these bites outside of the edges." What was liked: "it looked a bit like a spiral that turns around you with the finger. Like a spiral that kind of turns while it devours you, and it has fraying on the edges."
- **Boss:** build it as described above (planes from the rings, free flight, turrets, fighters, gun mode).
- **Stationary platforms belong in the asteroid field.** "Around the carrier it should be like a fleet that goes with the carrier. A lot more action, a lot more of these mid-level ships. They fly towards the planet with the carrier."
- **Shots go straight.** Our corridor may be curved, "but the shooting doesn't go around the corners. The shots can't go around the curve, that's not useful." To hit an enemy in the curve "I would kind of cut the curve."
- **Camera in curves:** "The camera should point towards the end of the curve."
- **Guns like the gunships in The Expanse** (point-defence cannons): "The cadence has to be much higher, and the shots need to be more visible. I'm shooting by trailing my shots."
  - "Even when we overheat, we still shoot a little bit. We are never completely out of being able to shoot. The hotter we get, the faster we shoot."
  - In normal mode (30/30/30) there is "a sweet spot: if we throttle, we just stay there at a good cadence. At the moment we overheat way too much." About 1200 shots per barrel per minute; holding on would overheat at some point.
  - At about 80 % on the guns: 1800 per barrel per minute, "and we never overheat."
- **All power on the guns = turret mode, flak ammo.** "We switch off everything else, we become a turret and actually shoot behind us. Something follows us, we flip in turret mode, and shoot stuff behind us. The CPU moves us on a path, and we just shoot."
- **A new last section, the descent:** "When we fly out of the carrier, we fly next to it, towards the planet, the camera pans over to the carrier, and then everybody leaves: all the fighters and all the escape capsules. Then a section where we fly towards the planet through the clouds and shoot at the enemies that follow us, and we need to shoot them all down", with "the carrier exploding in the background, and keeping exploding", and fighting in the sky we fly through. At its end "we are very close to the surface, in a new level that's like Corneria in Star Fox. You don't have to design that."

**The second boss, the hunter** (owner, while it was being built): in the chase on the way down "we can have a second boss that
we fight, something that comes closer and closer, and we have to shoot away armour plates and then weak points. We have to
disassemble it in flight. It shoots stuff at us like rockets that we can shoot down. We don't move in that phase that much, so
we would have to shoot down everything it shoots at us. And it should really be a close call … if we do it right, at the last
second we destroy … its drive or some structural part that makes it break apart." In the background the carrier falls apart.
"The coolest thing would be if we enter the hangar, we actually see that boss in the hangar. And then the same thing is
attacking us on the way down."

**The way to the carrier** (owner, while it was being built): the flak came "out of nothing. That should never happen. We should
always see where the flak shots come from. They should always come from a turret." The carrier's turrets did nothing when you
came near. "There needs to be more stuff happening around us": turrets that shoot at you, things that fly out of the carrier
towards you. No static platforms there: the formation moves towards the planet. "We work our way through the formation, through
the destroyers that accompany the carrier, towards the carrier."

**The hunter's shape** (owner, 2026-12-22, while it was being built): "for the ship that follows us, its silhouette needs to be
different, because we're looking at the front of it … a rocket frigate? … The idea would be it has a lot of rocket pods. The
rockets shoot out. We might destroy some of the pods." With a shape like the others "they would need to strafe or fly in a way
that we actually have something to shoot at." The rest is left to us. Decided: wide and open seen from the front, six rocket
pods on outriggers that can be shot off (each one gone means fewer rockets), and it swings to the side when it fires.

**Turret mode, how it looks** (owner, 2026-12-22): "Basically, the guns flip around and look into the back. We don't have rockets
then anymore. We could still have rockets. We don't have a shield and we don't have a boost. So Draft C supports that. The
Bulwark doesn't support that. Do it with Draft C first, and then we have to think about it." Decided: rockets stay for now.

**The gauges round the reticle change places** (owner, 2026-12-22): missiles "are easy to understand, it's just the number", and
boost "mostly is not that important": both go in. "The outer ones have to be the shield and the guns, because that's something
you have to keep in mind." With the guns "you want to find the sweet spot. We're not showing it, but you can aim for it if you
figure it out. So it needs to be bigger. And having the shield bigger is also better."

**The chase, once more** (owner, 2026-12-22): "The ship is flying towards the planet, and we flip the guns around to the rear and
shoot at the rear", not: the ship looks at what chases it.
- "You're basically a defence platform. You don't need to see the tip of the ship any more, you're just firing at the screen.
  You're not moving around on the screen: always in the middle, down below, moving a bit to the left and the right, but that's
  just an animation." We control only the firing.
- "We would also see our own trails, and if the programmed course flies corners, we would see the corners."
- "The ship avoids something: we move in a corner, and then a bit of debris or an asteroid flies past us from the bottom and
  crashes into an enemy."
- **Trails** "still have these dots where they stop. We just want trails that end at some point."

- **Loading during the fall (owner, 2026-12-22):** "we can probably use the time where we fall down to load the shaders for the
  planet … we don't need anything that has to do with the asteroid field anymore. So we can unload that. And a lot of the
  interior of the ship … And instead we can load everything we need for the planet."
  - Next message: "a streaming system makes sense … We stream stuff when we need it and not earlier than that. The whole interior of
    the spaceship, we probably wouldn't have to stream in the title. But I'm going to leave that to you. If at any point we run
    into stutter, we know what to do." So far only the fall does it (`systems/level` unload, `systems/air` begin); the ship's
    inside, loaded while you fly along the flank, is the next candidate.

- **Gun bay (owner, 2026-12-22):** the guns come out so far to the front that shooting to the rear looks wrong: "the lower guns,
  they would just shoot into ourselves … we need to make the gun bay bigger. We need to put the heat exchanger somewhere else, and
  then the guns can slide forward and back in the gun bay, and they can rotate with their gimbal 180 degrees. And so they come out
  in the middle when the bay opens, and then they slide forward when we shoot forward, and they slide backward when we shoot
  backward. And because we make the bay bigger, we can also make the guns even more chunky. … maybe we put the rocket rings more
  into the center of the craft, … into that section in the center. It's higher up. … And then we just don't have a heat exchanger.
  We just make the barrels glow."

- **Warp points (owner, 2026-12-22):** "We should have more warp points. So one should be the asteroid field, one should be in front
  of the carrier, one should be probably the chase, and then maybe the planet."

- **Barrel roll in the shots (owner, 2026-12-22):** "in the Expanse … when you do a barrel roll, you can really see the barrel roll in
  the flight path of your projectiles … So maybe we need to make the trails a bit longer, or make the barrel roll slower, or the
  projectiles slower. I'm not sure. Play around with it a bit. … If we do a barrel roll, we see a twist in the projectiles."

- **Boss and free flight, again (owner, 2026-12-22):** "the boss fight really doesn't work. … The feeling in the free flight mode is not
  good, and I guess we're missing a brake button. … So maybe the space needs to be bigger so that we can actually fly towards the
  thing." Lylat Wars as the model: "It had pylons you need to destroy first to open up the shield. … Pylons, turrets, enemies."
  - Buttons: "left trigger is going into that bank mode. So left trigger and going left and right banks me in that direction …
    double click left trigger will propel me in the direction I'm pointing at, which could also be up and down. … And then right
    trigger can be braking. What would be the benefit of that? … if we want to aim very, very tightly at something, the aim becomes a
    bit slower, but the sensitivity goes up. So if I want to aim at something specific, I brake."
  - "multiple chambers. So we have small shield reactors in multiple chambers, and to fly to that chamber … it's a bit tricky. You
    have to fly well, and then in that chamber, you don't have enough space to turn around. You really have to hit, or you have to
    fly back and try again. And in the main chamber, you have that problem with these plasma walls that move around. So you have to
    fly into like 4 chambers, delete all the shield reactors there, and then you can attack the core. So it teaches you free flight
    mode, navigation in small spaces, that sometimes you have to bank: there should be tight spaces where you have to bank to get
    through. … if that chamber is too big for the outer structure of the carrier, then make the structure bigger. The four chambers
    could even show up as structure elements you can see from outside."
- **Hangar (owner, 2026-12-22):** "it's a bit empty. It doesn't make a lot of sense that there's only one ship there. And then it's
  exactly the ship that we see later. It's more like the hangar is full. It's not completely full because some ships are outside, but
  there's a lot of ships in there, and one of them is the one we see later."

**Guns, once more (2026-12-22, with two pictures from The Expanse: strings of short, separate, evenly spaced dashes)**
> I'm not sure if you're going in the right direction with the guns. Look at how it looks in the expanse. Maybe we're doing it the wrong way around. Maybe the trails need to be short, but the cadence needs to be even higher. Like, I don't know. What did we say? 1,200 per barrel, maybe make it 6,000 per barrel. And then up to, or 4,000 and up to 6,000 per barrel. And then make the trails less. Maybe that's the right approach.

**Walls (owner, 2026-12-22)**
> So just to be clear, crashing into a wall can kill you. That's fine. … touching it would be acceptable, but if you crash into it, you're just dead, right?

**Shield (owner, 2026-12-22, "small thing, you can do this in a later run")**
> I don't like the shield bubble like it is right now, because now the wingtips go out of it. Can we not just make a shield that hugs the silhouette of the ship? I feel like that would make more sense.

**Warp animation (owner, 2026-12-22)**
> about the warp animation, I feel like it's a bit overdone with the spiral now. So I guess make the arms a bit smaller. And the idea is that the borders are well defined, but they wobble, right? That's the idea.

**Small enemies fall at the first touch (owner, 2026-12-22)**
> if you hit one of the small enemies with the Gatling, they are dead. … they should be one shot. The small turrets and the small drones. … We can spawn a lot of them, but they go down as soon as they touch the stream of bullets. So 1 or 2 of these bullets need to bring them down. Like if I strafe over one of those lines, then the line needs to be gone.

**Triggers (owner, 2026-12-22)**
> I feel like the braking is also not in, right? … braking with the left trigger and the right trigger is rolling plus a direction, right? Or banking, I suppose.
(Read as: left brakes, right banks; boost stays on A.)

**Aim (owner, 2026-12-22)**
> it seems to me that I can't aim into the corners of the screen … Everything in the screen needs to be shootable.

**Damage, explosions, free flight (owner, 2026-12-22, play-testing)**
> the ship … can't throw burning textures at me when it's burning. … It just irritates … even if my energy is low, it shouldn't do that. It should just have damage overlays on it.
> the whole idea of this thing is we don't have textures … The burns and explosions look like textures to me. … at some point we need an explosion simulation system. But we can do that later. I guess you need to backlog this.
> the free flight thing, it doesn't work at all. I'm just stuck in position. … I can't even enter these tunnels. And also the speed is all wrong, and it plays really weirdly. Try to see if you can learn from Lylat Wars. … you have to change the logic. We're not on a path anymore. … The flight logic needs to be different now.
> right trigger [banking] and braking should be left trigger. But again, this doesn't seem to work. I also can't shoot. I guess that's because 100% shield is active. … this whole thing doesn't work.
> we need two different flight physics. … if we are in this free flight mode, there are different flight physics. It seems like in free flight mode we are still flying on rails, and that doesn't work anymore then.

**One flight physics, corridor as a field (owner, 2026-12-22)**
> don't change the wings or anything about free flight mode. Just change the way the thing behaves. … we need to get free flight mode going first, and then we can do a proper flying through the corridor, because actually some parts of the corridor also feel weird, like going in corners. … the physics should actually be the same in both, but in the corridor, it is so narrow that you can't turn around. And if you get to the side of it, you get damped. So you can't leave the corridor, and you have a certain drift towards the center of the corridor. And only when we use the brakes … the brakes allow very tight turning, but in the corridor they don't. The corridor really pulls you towards its center line. … think about how other systems do it. … And then in free flight mode, we just don't have that corridor and nothing pulls you anywhere. … So maybe we need to get the free flight physics right first. That would mean have a training level or something.

**Reticle first, brake (owner, 2026-12-22)**
> you actually control mainly the reticle, and the ship really follows the reticle, right? And then … the way the reticle moves when braking is weird. … when you brake, the ship moves even less, but the reticle, I don't know if I like the feel of this. … I suppose it is how I specified it, but it's still weird. I guess we have to put some fine tuning in at some point.

**The reactor's ducts (owner, 2026-12-22, on the version before the new flight physics)**
> The way these ducts work here, it kind of reminds me of the water temple in Majora's Mask. That was really a bad thing to copy if you copied that. Yeah, that doesn't work.

(Not copied, but alike: narrow pipes that look the same and carry you along. The ducts need another idea; open.)

**Keep the ducts; a training hub in the desert (owner, 2026-12-22)**
> No, I want to keep the ducts, but we need to get the flight physics in order. … in the main menu … we have a continue button, or I guess we're going to call it sortie button, and we have a training button. And the training button warps us to the training ground. And there, it's just free stuff. … it's basically like a hub. We start on a hub where we can just fly around, and then we can go into different parts of it, and there are corridors. It's a bit like Diddy Kong Racing, where you have a free space, you can just roam around. That would be the training mode. How would that look like? What do other games do with this? So the idea would be, let's think through it. … You have elements of the hub where you can train your movement, and then you fly to certain parts of it, and that are then training, like in Diddy Kong Racing, where that would be races. There you have like training exercises, like small enemies, big enemies, lot of enemies, little enemies, precision shooting, right? … we warp to it, and … it would be kind of a desert area, maybe, with a small base in the middle, and it can have some greenery, but … we would probably put it in the desert, right? So a desert with red and yellow stones, with canyons you can fly through … And then I guess we spend some time getting the flight physics right. And yeah, we keep the ducts. We just have to get the flight physics right.

**Title menu (owner, 2026-12-22)**
> Build step 1

> what I want in the buttons in the menu, I want the cursor to be the silhouette of the ship that we've selected that's turning around its longitudinal axis, the same as in Lylat Wars. And then you have the button that you need to press to start that thing left to it in a circle, right? Or I guess with a border, let's put it like this. If it's a gamepad button, it has a circle.

**The training ground may look virtual (owner, 2026-12-22)**
> feel free to start subagents there. And it's okay if this looks like a virtual world, like if it has a virtual sky or something, or a sky dome, that's okay. Or maybe just don't, it's just a training ground. And we warp to there from the start menu, that's fine.

**The training ground may be a homage to Diddy Kong Racing (owner, 2026-12-22)**
> I mean, you can really make this a homage to Diddy-Kong Racing. That's okay. Like, we don't need to copy. I'm not going to say we're copying stuff from it, but it can look like it's okay if somebody understands that that's the inspiration.

**No dome; a warp gate at the base (owner, 2026-12-22)**
> So I guess drop the DOM [dome]. That was a stupid idea. If we warp there, then we just warp there. And the idea would be we warp through a warp gate. So the base has a warp gate, and we come out of that and we can fly back into it, and then we're back in the menu.

**Nature like Diddy Kong Racing, the base like an air force's (owner, 2026-12-22)**
> Okay. So the environment in terms of the canyons and water and waterfalls and vegetation, that can be inspired by Diddy Kong Racing. You can also leave the balloons in, but the base should obviously be a base that could reasonably be something done by an interstellar air force, right? So that needs to be proper.

**What the base is made of (owner, 2026-12-22)**
> So really think a bit about how a place like this would look like. If you have buildings, what building would reasonably be what kind of buildings would there be, like silos, like hangars, like towers, barracks. It can be futuristic, so it could also be there could also be a spaceship or rockets or something, but it should kind of make sense. It should make sense, and it should be a thing that you can fly through when it gives some flight, some opportunities to test out flying.

**Verticality (owner, 2026-12-22; with a picture of a Minecraft gorge: grey walls hundreds of metres high, green on the ledges, a lake far below, haze)**
> And I'd like you to build in really some verticality, right? You can look into how canyons look in reality. You can also think a bit about Minecraft. It sometimes creates really wild vertical structures. We can have big mountain gorges in there with, I guess later I want to come back to caves, but not now. Like it can be a mixture, like, yeah. You can have mountain ranges there that are in the shape of the Dolomites or something. Really, it should be cool environment. Impressive. Yeah, some verticality to it, right?

**Bounce instead of dying; a real simulation for the flight (owner, 2026-12-22, after flying the training ground)**
> Okay, so a few things. First of all, not every touching of the environment can kill me, right? If we just touch it, we should bounce off it. The idea is if you run straight into a wall, that can kill you. But this is too much. The second thing is really the flight physics don't feel good. Can you not just simulate them actually? Like put some kind of differential equations behind it that feels somewhat like we have momentum and inertia, and then we play around with the parameters. Like it doesn't feel like this is simulated. It feels like, yeah, I don't know what this is. Obviously, it can't be 100%. Like if we are probably way too slow. If we break, we would obviously fall out of the sky. So it can't be 100% realistic. But yeah, I feel like we need to put a simulation behind it, a few differential equations, and then we make them more arcadey. I feel like that's what we have to do.

**Simulate instead of inventing: water, terrain; flight first, corridors after (owner, 2026-12-22)**
> The same with the generation of the environment and with waterfalls, right? I'm just seeing your waterfalls. Like, don't invent stuff like this. Just simulate water falling down somewhere. Where it makes sense, we should simulate stuff. That just gives it a better feel than, and then we play around with the parameters to make it more user-friendly, but in principle it should be like, also the terrain, right? It would also be, I guess we could fine-tune later, but that's the idea. We need to get the flight feeling right in free, and then we can put it into corridors, I suppose. Again, feel free to research how other games do it. We have a lot of tokens.

**Leaving the warp: keep the momentum, fade the control in; a big gate under a mountain overhang (owner, 2026-12-22)**
> And really leaving the warp to the base is very abrupt. Like we even freeze inside the air and then we continue. We really need to be leaving we need to conserve our momentum when we leave the warp. So we're really going to have a lot of speed there, right? That's okay. So that's actually some other thing about controls. So the idea is when we leave, or I guess we're never going to enter warp by ourselves, so it doesn't matter that much. But the idea is don't enable control when we leave warp or when we enter warp instantly. Like fade out the control authority that we have and fade it in before we enter, and fade it in when we exit, right? So we exit it right at then we don't have a lot of control authority. We just continue a flight path or a straight path out of the portal. And then you fade in the control authority that we have. And you can also make the portal a bit bigger. Like think about in terms of how would this be in a military base? We would be able to fly big ships through it, so it can be bigger, right? I would imagine like the portal is at a mountain, like there's a mountain overhang or something, and inside of that is the portal. That's how I would imagine it.

**Right trigger accelerates, left brakes, A banks (owner, 2026-12-22)**
> And then I guess please flip around the A button and the right trigger. So the right trigger accelerates, the left trigger brakes, and A is used for banking. That makes more sense.

**First an F-Zero track: lock to the ground, get it right in 2D, then 3D (owner, 2026-12-22)**
> And I guess I still don't like to feel that locked. Like the idea is you're still, still don't like the feel of the flight that much. The idea is you're still always pushed. Um, you're always pushed ahead, right? The whole thing is speedy. It always pushes you. But yeah, it doesn't feel good. It does not feel good. Oh boy. Maybe we can do it like that. Maybe when you are close to the ground and you press the digital pad down, then you go into terrain follow mode. And then you just follow terrain. And then you basically run like an F-Zero glider. Maybe we do that first. And then we try to get something that feels good in 2D. And when that is done, so our first track will be actually an F-Zero track, right? We fly there, we lock onto the ground, and then we get the feeling right like an F-Zero glider. And when we have that, then we try to make this work in 3D. So you can build that in. You can build in a track where we fly towards it. There is a gate or something. We fly through it. It locks us. It tells us lock to the ground. And then when we lock to the ground, maybe like this. It has a gate. It has an approach. And when we are at the approach, it tells us to lock to the ground. And when we do that, then it opens the gate, and then it is an F-Zero track. And then and then banking and accelerating and braking behaves a bit like an F-Zero. And we get that right first in 2 dimensions, and then we do 3 dimensions.
> (same, a moment later) So it would tell us two things. First of all, switch into 100%. I guess it would first it would tell us to attach to the ground. Then it enables the full speed mode, right? And then we switch to full speed mode, and then it opens the gate, and then it's a F0 track. Like the gate could be a tunnel, and we go into the tunnel, and then we start an F0 track. The first part of the F0 track would be in a cave, right?
> (same, while it was being built) I guess it all. I guess we open two gates, right? One is at the approach where you see it, and the other would be to the side, and that would be where you come out at the end of the lab. And then you can decide, do you want to go for another lab, or do you want to leave back to the normal place? And theoretically, if you know where the second gate is, you can also fly it the other way around, right? But the idea is while you're in the track, you can't you stay in that mode, right? But when you in that short space between the two gates, you can leave the track and you can leave the F0 mode, I suppose.
> (same, after "the glider, the two gates, the prompts and the clock work in my build") So when you design a track, really what are we doing? We are testing a few things, right? First of all, we have a few corners in that you can just take by controlling properly. We have a few corners in that need you to break. And then we have a few corners in that need you to bank. And banking means, banking is basically air braking in GX, right? I guess it's like that. A few corners you can just take all you want. A few corners where you need to slow down. A few corners where you need to actively brake. A few corners where you need to bank. That's basically the idea. And then the further the track goes, the more of them we throw in, and the less time we give. Like it's not that at the end everything is very hard. It's just we start with the easy thing. It gets progressively harder, and then when everything is like when basically the user had to use everything to survive, then we can mix everything. So it's a real track. It's not always everything at once. There are phases in between that are like where there's less, and then so the user can relax. Usually at the place where they can relax, because it's like just going straight, something nice will happen in the environment, and then the harder stuff comes back in, I suppose. I guess we should have a track designer, but that's nothing for today. Just give me the first version of the draft and then we talk about that. I guess the important thing is that we get a sense of speed in these tracks. And then the idea would be that in the real game, we would also sometimes have situations like this, where you log onto the ground and then you switch into one of those sections. But this looks all very good. The idea is to get also a bit of, like, we can have somersaults, we can have loops, we can have stuff like this. And then when we go through a mountain on the other side, like we can have caves, we can have other biomes, right? We can have running through a lush valley, running through a crystal cave. So actually, what I want to get to in this game is that the same meme that Skyrim has, where everything leads to, how is it called, deep lurk or however this thing is called, right? We would have this here. Like we would have a few of different places where you would go actually underground and you would do some exploring, but in the end everything ends up in this one place, and that goes also for the F-Zero track. So the F-Zero track would also go in there. And then it's really an underground biome where, again, if the player plays that, he will be reminded of Skyrim because it will be the same meme, right? So it will have some old base there, and it will have, that's decrepit, and it will have fungus there that looks similar to in Skyrim. Again, the same meme.

**The track goes underground: one huge cave, three practice loops, two tunnel mouths on one curve (owner, 2026-12-22, after driving the first draft)**
> Okay, I feel like we have to get the feeling right. So the idea would be the following. First of all, the track itself should not be actually visible in the norm, like from the central valley, right? The only thing the central valley sees is this approach, and that approach enters on a curve, and on the curve we have two tunnel entries. One that enters like if you drive straight ahead, and one that enters from the side, back from the side. And the idea is a beginner would just dock onto it, go straight ahead, and then go into the tunnel. And again, at the end of the lab comes back out of the other tunnel, and then you can either continue, or if you leave the track, then you just go into normal mode again, right? You just detach from the ground. And so attaching to the ground is pushing down. This detaching from the ground is pushing up, right? But that's only possible between those two gates. Or it happens automatically if you are if you go into normal ground. Right, and then a experienced driver would be able through with banking and really going hard into the curve, he would actually be able to enter the lab from the other side, the lab LAP from the other side, and then he would go the other way around. But that's really a hard corner to take, right? So it doesn't happen by accident. And then the rest of the lab is not visible into the central valley. And then you go into an underground cave that's really, really big. Like it's really a big cave. And the first, and so you have this so you go through the whole cave. And then in the cave, like at the beginning, we have splits of the track where we can decide to go left or right. And so we have the main track that basically goes straight ahead, and then we have splits, and they have screens above their exits where it tells the user what kind of operation to do. And so the first operation would be going through a corner normally, just with the stick, right? And we would see, okay, what is the radius that we can do, some left, some right, and then we come around. So when we go into one of those side things, we always come around and then we jump back onto the track. It's all inside of that big cave. Like we jump back onto the track, and then we are back at the beginning where we can select which way we go. So we either go the same route again, and then we can, and that if we do that cycle, we can train using just a stick, right? So that would be the first, and then the second split would probably be in the other way, and it would be I guess braking and banking, but like banking is the air brake here, right? But just pressing A, right? Not double pressing A. And so it would show, okay, this is how steep a corner looks if you do it with normal A, right? Or it would just, first it would be a normal corner, then it would be a corner you can only take if you press A. It's steeper, right? Maybe in both directions. Then it could be a corner that starts easy, and then in the middle of its radius becomes smaller, and then you actually have to press A. So it teaches how to use the air brakes, right? And the air brakes are what in F0 is just a sliding, right? And then again you come back to the main track, and then the next would be probably something where you actually have to push the brake button and combine the other two. So a normal corner, a corner you would you can take if you just slow down, right? And then maybe a corner that you can only do if you slow down and use the air brake. And then you go back, right? And these corners, they can, like, it doesn't need to go instantly to that corner. It can go a while, go into a side cave, go into a small canyon, right? Maybe in the canyon, you actually drive over water. And then you go back into the cave, stuff like this. Does that make sense? So let's do these three first, and then we talk about double tapping, because double tapping would be like in F0 where you actually lose grip and you start sliding. And that we also need to get that right? It's just, this is tricky. But let's get the feel of the first one or two right first.

"Okay, I feel like you now don't have to run simulations for the main mission or something like that. The goal here is to get the feel right? We get the feel right for the way we behave on the track. Then we get the feel right for maybe 2D free roaming. I'm not sure if we want to do that. I'm not sure what would be the purpose of this, but yeah, basically floor hugging, but free. And then we go into the air and do the same thing there. That's the idea. So yeah, the first mission is not that relevant for me now."

"I mean, I could imagine a mission where we are inside of a building, and so we put out our wheels and we actually go through the building on wheels. But then we would have to make the, I guess we would have to make the wings shorter. I guess that's in general something we would have to do. Would probably make sense. But yeah, let's do it when we get there."

"And I guess while we are on the track, bumping into anything would cost us boost, right? But we wouldn't die if we don't have any left."

"And also in general, we have this issue that every time we have a trace, like from our thrusters, at the end of it, we have a small dot that's flying in the air. And it's really annoying if we have the thrusters for the sideways movement, right? Can we just not do that? Can we just not have that small dot flying around? I can't make good screenshots right now because if I pause, I have the pause menu. I guess we're going to add a screenshot menu at some point, but that's what I mean, right?" (with a picture: a dotted white line across the end of each jet)

"Oh, and one more thing. So I don't want the warp portal to be a texture. I really want it to just open into the warp, right? And so the other side of the, like, I don't know if this makes sense here, but because you don't have a sense of depth in the warp, but the idea would be the other side of it is just infinite empty space. But I guess from the perspectively, you wouldn't see that, right? But it's just the same color as the warp. You just fly in it. And then when you're in and you select the point where you want to add, then so the warp portal itself doesn't have the target dot, right? It's just when you fly in from the warp portal, and then the idea is in universe, when you set your target, then that dot appears."

"Okay, so I guess we can do it like that the gate opens when we get close to it. That's fine. But then the idea is, if we are back in the main menu, the dot appears, right? The dot is just not there when you are flying around in training and haven't set a target yet. That's the idea." … "Or I guess I don't mind. We can also always have the dot. That's also fine."

"Just to be clear, we're still not using textures for anything, right? How big is this artifact?" … "Like also the whole environment and everything, it's all computed with NURBS or something. So it like we don't store a lot of cloud point clouds, right?"

"…I froze for multiple seconds. Actually, it doesn't seem runnable. … It freezes when I get close to the entry. … Can you diagnose the running thing?" (The hint over the way in looked up a place before its start: the frame loop died.)

"And actually, I feel like you can switch the sound off because it's really not that good. So it's just annoying, actually. You can switch it off."

**The colours of ski slopes, a rule for every bend, the way ahead drawn on the road, rails that throw you back (owner, 2026-12-22, after driving the practice loops)**

"Okay, I feel like using colors is okay as a system for how difficult it is. Maybe we can use the same colors used in ski slopes. That would make sense. So the harder a bank is, the higher it is. But then I feel like the system doesn't really work well. I was able to get through the orange turns without pressing A. I feel like pressing A doesn't do, like it reduces the speed a bit. Yeah, I was able to get through orange things without pressing A, and that, like, the curve radius has to be selected in a way that it's really clear. Okay, if I'm in the middle of the curve, I guess I can't get through it. Yeah. I guess basically what we could allow in this cave, only in training mode, is that the curve that we're currently running is projected. That would be cool. And so the user can see, okay, with this curvature, you're going to end up there. And then if I press A, I see that the radius gets smaller, right? That would be, I guess it would be nice. But that only happens in this corner. It doesn't in this training mode. It doesn't happen anywhere else. And so they can see that no matter what they do, if they don't press A, their curve radius is always too small. They can compensate that a bit by going into the corner properly, by going into the curve properly, but that's it. And then I feel like hugging the wall, like we're hugging the wall too much when we are on a wall. It should really bounce you back, at least like to the inner, like you have the trail separated in thirds. Hugging the wall should bounce you back from the wall into the inner third. So you have a way to get out of it. Yeah. So you can get out of it halfway decently. How would you work both of these in? Other than that, I like it."

"One thing about the graphics, like the pylons that carry the track, they don't go all the way back. They don't go all the way down. Like they should just go all the way down to the floor, wherever the floor is, right? Not something fixed, not a fixed height."

"So the idea is, if a player understands how racing lines work, they can compensate. Like if you are in the I guess if you do it perfectly, right? If you enter a yellow curve, or I guess a red curve perfectly, and you only go with the sticks, you might still make it, because I guess I'm not going to get too much in it. But the idea is, if you enter a curve straight in the middle, are we gonna specify this in very detail? I guess you have these 3/3, right? And in the worst 2/3 of the curve, you can only get through it if you use the mechanism that we described. And I guess if you do it perfectly, you could get away with not using one of the mechanisms. But the idea is, like, we can color code curves then in the future, right? And so they know, okay, if I see a curve colored like this, I have to use this and this."

"So basically the idea would be, if you fly a perfect line, you can make it through one tier of curve with only the measures from the lower tiers, right? That would be the idea. But if your line isn't perfect, or I guess within like 5% of perfect, then you have to use all the measures you have."

"And obviously, if your line is very bad, so it's in the completely wrong third, right? Then you would have to use more measures than the tier of the curve, right? That's kind of the idea."

Built: docs/TRAINING.md, "The glider and the track".

**A classification for tracks, computed; a track workshop; the 3D corridor as a projected 2D track (owner, 2026-12-23)**

"So my idea about the designer is the designer for tracks, right, is we need to have a kind of classification system where essentially if you draft curves, depending on the radius and so, you get a difficulty, and basically how much reaction time in milliseconds the user would have to actually react to that, right? And then how much they can miss and either do errors in stick movement or in usage of the machine to still be able to run through it without hiccups. I feel like that's something that can probably be calculated mechanically and also simulated mechanically. You probably don't even need an agent for that. And then we can decide how hard we want the track to make to be, or we can, so the difficulty can change over the length of the track. We can put modifiers in like ice or something and gravel, like in F0. And so we can do a lot of design of the tracks before we build the game, and then the game when we put a track in the game, we take more care about making it look nice. And then where I want to get at, that's a rough idea, I'm not there yet, is that basically our 3D corridors are just 2D corridors where you can change your height in an instant, right? So the same way we project this flight path on a racetrack. Basically, we project the racetrack in our corridor, and then we run always on that racetrack. And the behavior, it feels similar. So if we get the feeling in 2D right, we also should get the feeling in 3D right. And that's where I think it can make sense to get the feeling in a 2D open space right. Maybe a big hangar or a big cave where flying is not allowed. And when we have that, it's easy to project that to 3D. We can't be the first ones to do this, so please research a bit. And I guess to try the tracks, we don't even need the game, right? We can just have the same way we have this 3D CAD workshop. We can have a track workshop and just fly around in it. And it can be very primitive."

"So for example, one thing that we had was, I think it was on the red track, there were two curves which were so close to each other that it was basically impossible to flick the stick around in that time. So even if you knew that the kernel was coming, it was basically impossible to react to it. And that's something that a system like that should just compute and find, right?"

"And obviously in aviation, flight corridors exists. My feeling was that is trivial and obviously true. But I mean, like, do game designers use something like this to design their tracks? Like, I know for streets, it's the same, right? The radius of a curve is always a function of the speed limit, or the other way around. So there are classification systems like that. I just wonder if there are classification systems we can use in a video game to figure out if a path is found."

Researched and first numbers: docs/TRACKS.md.

"Build the workshop" (Built: docs/TRACKS.md, "The workshop".)

"You say moving up and sideways at once on a stick is problematic, but why? So moving the stick forward pushes the nose down. Moving the stick, I guess we can try it out. Moving the stick backwards moves the nose up, so so the track moves up, right? And dashing up and down would have the same effect. It would move the track up and down. So everything that currently moves you up will later move the track up under you, and you move up with the track. Everything that currently moves you down will move the track down. Like forward and back have not that much meaning in the 2D track, right? In 3D they will. I guess, yeah, build the workshop and then we get into it."

"One thing I was wondering is if our streets were too narrow. When I looked at the streets in our game and compared them to F-Zero, I feel like F-Zero usually has broader streets and only makes them narrow when it wants to have a hazard there, right? A hazard of falling down. It seems like in the screenshot that's also, maybe that street is just too narrow. It means you can't make any mistakes, right? So think about that. How broad is a street in F-Zero and in other racing games compared to the glider, and how broad are they in our game or in our tracks?" (Researched and calculated: docs/TRACKS.md, "How wide a road is".)

"Widen loops to 52 m"

"So the problem we have right now is just because I guess it's because the road is too narrow. When you leave a bend, you almost always, as a human, oversteer and run into the inner part of the bend just because of the narrowness. Like you need time after the bend is over to realize the bend is over and stop your looping, right?"

"And then it really seems to me like, at least visually, the ship is 1/3 of the width of the track. So whatever you're calculating, I don't think it's right. Ships side by side, 7? No, it's like 3. Look at how wide the ship is."

"If it was 7, I actually think it was fine. But at the moment, it's too narrow."

"Or again, narrowness can be a hazard, right? The same curve, like it's just, we need to calculate, again, the reaction time that a human would need to get through something, and then you can make a track narrow at some spots, but then it can't be narrow and difficult at the same time, because then the reaction time needed to actually do it is too much."

"I really feel like that's what we have to do. Like, we have to normalize our difficulty onto reaction times. And then we need to think about that. If somebody does something a few times, then the reaction time basically doesn't matter anymore because he remembers the track. I guess it would be reaction time, and it would be like actions per second or something like that. Like, if you have to do so many actions per second, it doesn't help you that you know what's coming if it's just too tricky to click it. Like, if you have to switch from a left turn to a right turn and at the same time switch modes, at some point it gets too much, right? So we need to limit the amount of entries the user has to press. And it's more fun if you can do all of this with smooth inputs, right? Except with, like, the idea is if we get to a point where a really good player actually doesn't move the stick that much, that's when it's actually fun. Like, if you go into if you know the track well and you go into like some kind of flow, you would just move the stick very little. You would just know what to do."

"Also, maybe one more thing. Look into the Rogue Squadron games. How is there any knowledge in the world on how their flight model works? Because that was also good. But I guess if I had to pick, I would rather pick F-Zero. I guess we were going to try a few models now."

"So again, if we make the tracks wider, so to me, it just seems like if we have a proper way to take into account the reaction time at the end of a loop, to wind down our movement, right? I guess it all just fits together. So probably we have to create that metric first, and then we can have tracks that follow that metric, right? And that metric would have multiple parameters, and then we could freeze some of the parameters or change or fix. So at any given point in the track, we can fix one of the parameters. Like we can say, okay, we're going to do a corner now, but we're going to fix the actions we want the user to make to only use the stick. And so what would a corner look like if we only use the stick that is blue, and then that gets generated? What would a corner look like that only uses the stick and the air brake? That then gets red, right? What would a corner look like No, I guess we would say, what would a corner look like that uses the stick and the air brake and it becomes a red corner just because the reaction time needed for it is lower, you know? So this becomes an optimization problem. And then during the running of a track, we can vary these things. We can say, okay, now we want this kind of hazard or this kind of thing. We want to fix these kinds of actions, and we want to make it this hard, and then it gets computed from that. So if we say we want to build, let's say we want to build a hazard that is a combination of a turn that you could take alone with your trigger, alone without braking or anything, but we want to make the track narrower to a point where it gets red, right? Then it would do that. Am I making sense? And then overall, over the whole track, we could see like how hard is the track overall? Are there spikes in there? Is there sometimes zones of relief where we can say, okay, the user doesn't have to concentrate for 5 minutes at a time. We give him some places where he can relax a bit and make it easier. We could build in stuff like this, right? I hope I'm making sense, but this is the way I think we need to organize this."

"And now, just because I see what you are doing in the editor, in the planner, obviously I feel like the switch from one width to another should probably always be like a spline, right?"

"And please make all track designs loop unless we have a good reason not to. Though that just means playing it is there's more flow."

"I mean, I guess that's also something we can do. We can have a concentration and boringness integrator, right? That basically over the track, it integrates up if it's too tough, right? And then if we do boring stuff, it integrates down. It cools down, I suppose. And if we are cooled down too much, then a boringness integrator rises. And so that way we can control that something like a boring straight gets punished. I guess work that into."

"And then I guess the maximum strain and the overall strain, they also go into the overall rating for how difficult the track is, right? And when we increase the difficulty of tracks, then we can also allow for more strain, right?"

"Try A slowing a little"

"Okay, so the idea would be we could have different control models that overlap, that we can exchange, right? But then I guess the control model gives us the actions that we can take, and I guess the difficulty depends on the actions. So we probably built the track for a given control model. I mean, Diddy Kong Racing also, right? It had air control and it had ground control, and it worked. So, any idea how they did it? I'm going to try it out though."

"I guess I'm going to wait for the next version because there are still a lot of tracks that are not loops, right?"

"And so the idea is it doesn't have to be perfect. Like we can add in stuff that is unfair. Like we can add in parts that you can only reasonably understand if you know the track, right? That's how it, like you can only drive a track well if you understand it. But if your first run is crashing all the time everywhere, then that's not interesting, right? I guess the idea is you should be able to have your first run of a track without crashing into every turn, and then you get better, and at the end somebody who's really good at it and is able and knows everything should be able to boost a lot and still get through the track, right?"

(Built in the workshop: docs/TRACKS.md, "The metric", "Control models" and "Made to order". The game's loops wait for it.)

**3D Builds as CAD, and models that break up (owner, 2026-12-23)**

"Okay, so I just saw that Anthropic released a new kind of artifact, which is a 3D build. And we have a lot of tokens. So I want you to figure out in a separate session, right? A separate session can do that. How to use 3D builds, and if it would make sense that we use that as our CAD system. And then all of our designs would become these 3D builds. And what we could add was destruction, right? I really don't like that explosions happen and then models just disappear. Like, they should break up. Every 3D asset we have should have 2 or 3 destruction animations, and probably this 3D builder can help us with that, right? And then, yeah, think about where we can use this. We can surely use it for ships and such, but maybe also for other stuff."

(A separate session studies this on the branch `claude/3d-builds-cad`; its findings go to design-output/engine/docs/DESTRUCTION-AND-CAD.md.)

"itself is something different. Explosion simulation is simulating how an explosion looks, right? So we don't have to have assets or these primitive flame overlays, but we can kind of simulate that. It isn't made for game assets. Okay, that's weird. And yeah, we have a reset that I want to use, so we can burn some tokens on this."

(So two things: models that break up, in the separate session; and the look of the explosion itself, simulated, a job of its own.)

"I guess you can do that. I guess you can start the simulation, the explosion simulation. They might fit together, but yeah, the idea is we don't need assets for explosions, but they also don't look too bad. Like, make it halfway realistic, right? Shockwaves, usually a blast, there's more of a blast than of fire, right? Think about how they behave in space and how they behave on a planet side, right? And yeah, I'm gonna call in the reset soon, so you can spend tokens on it. That's okay. When we are stopped, I'm gonna call in the reset."

(A second separate session, branch `claude/explosion-simulation`; its findings go to design-output/engine/docs/EXPLOSIONS.md.)

"Y" (to: join both copies, simulated explosions and break-ups with the new targets, into one game, so there is only one to test. The main game stays as it is until the owner says so.)

"This looks good on the phone. You can go on like this. It's a bit, I guess the screen is too small on the phone, but that's not the fault of the game. That's good. I feel like you can put this into main. Good stuff."

(On the test copy: simulated explosions, break-ups and the new targets. The main Starfighter page now holds the same build.)

"Yeah do all" (to: GitHub's main branch, the boss chamber with four side chambers, the training canyon and ducts, and the racing loops made anew.)

"Just because I see the underpass there. A thing that F0GX often does is that it makes the road out of mesh or a getter or something like that. So basically, when you're on top of it, you can see the bottom, and when you're in the bottom, you can see through the top. Maybe that's an idea. Maybe that makes it more interesting."

(F-Zero GX: roads of steel grating, seen through from above and from below.)

"put the new loops into the main game too"

"There's one more thing that we want to add to the game at some point. I'm not on my machine. I'm just going to tell you from the phone, and I'm going to see how well you do it. So the idea is, like in Lilat Wars, we want to have multiple endings. Lilat Wars. Star Fox 64. The mic doesn't pick that up correctly. We want to have multiple endings for levels, right? And I suppose in the first level, I want two things that can happen. First of all is, we talked about the radar ping. I actually don't like it the way it's currently, right? It's just that cycle. That's not how it's intended to be. It's intended to be pings that travel across, that travel through the level, right? The idea is, it's a ping wave, and where the wave is, it has an effect that shows whatever it shows in a like digital wire grid style, maybe something like this. And then if it finds something, it locks onto them, right? So it would go over enemies and lock onto them if you're close with your reticle. And the whole idea was that the enemies leave a trace, but the trace is only visible when the ping, during a ping wave, and then it fades away. And you can lock onto an enemy by staying over its trace, right? Like it's an echo, or however you want to call it. And so even if an enemy is very fast, you can use this to lock onto it. That's kind of the idea. And so I want you to build that. I hope that it looks good from what I just told you. And then the idea was, if you ping in the right places, you see traces that you didn't see before. And then if you hold on to them, you actually fly into other directions. And so I guess maybe we need to make the asteroid field a bit bigger, and we need to have a part of it that's pretty, where nothing happens much. And if you ping there, you see a trace that goes out to the left, right, deeper into the asteroid field. And if you follow that, you get to kind of a space station. A space station inside an asteroid. It's like a space station mine or something. And that's basically, that's a I guess that's kind of a B path. I feel like we would have to do it in a way that it weeds out first-time players, in the sense that if you defeat every enemy, or let's say 90% of the enemies, we could make it like this. If you, in that place where nothing happens, in that phase of the asteroid belt where nothing happens, you would usually have a small enemy that's a bit tougher, right? You would have an enemy like in Lilat Wars, in the second level, these insects. Basically, you would have an enemy there that actually needs you to use the tracing mechanism, right? It's only that enemy, nothing else. But if you defeat more than 90% of the enemies before you get there, then the idea is that enemy actually escapes. And so it would be empty. But if you then search for it with the ping, you see its trace and you follow it and you get to that mine. And that mine is much harder to play than the rest of the level. It's basically the part of the level for good players. And then if you defeat the mine, you leave, it takes longer, and then the carrier has actually arrived on the planet. And so you follow the carrier, and then the second level plays differently. That's kind of the rough idea. So I guess I want you to implement that. And then there is a third way you can exit. And that is, in the big carrier, I want actually a big hangar in the rear that you normally don't get to. And then when the carrier explodes, out of that, like, you can see how a big ship leaves that carrier. Let's make it look like a flying saucer. And so what you see is when the carrier explodes, that ship leaves the carrier and jumps into hyperspace. So you also need to figure out how you would make a hyperspace jump look from the outside. But it's not, you can see it if you look at it, but it's not the focus of what you're looking at, right? And the idea is, that within the carrier you have halfway hidden relays you shoot at, like, let's say somewhere between 4 and 8 of those, and you have a gate in that final escape sequence where you escape from the blast. You have a gate that has basically lights for all of these relays. So if you shoot 2 of the relays, then 2 of the lights go out, right? You have a big door with, let's say, 8 lights. And if you find all the 8 relays, then actually that door opens and you can fly through the escape sequence. And then you fly into that big hangar and you see the UFO leaving and you follow it into hyperspace. And that's the third way how you can end the level. So I guess we can make it that if you follow that UFO, you will have a short fight with it. It will have turrets, and if you shoot down all the turrets, it escapes into hyperspace and you follow it. Again, we have tokens to burn, and you can just try how far you get with this. Yeah, just make it cool. And the idea is probably the normal ending would be the one we currently have. The UFO ending would be maybe the second hardest, so you have to be you have to find the 8 switches so that you can enter that. And then I guess the mine would be really the hardest. So really, you have to, let's make it essentially hit all enemies before the mini boss, and you have to get the idea that you actually ping for the other path, and only then can you follow there. And then also again, the mine is just a harder level than the rest of the level. It's for people who know how to play the game. Am I making sense?"

"The unfinished boss left out. If there's a boss you want to build, you can also finish it. Greedy, we have tokens."

"And really, some of the relays you have to hit, they can be hidden really well. Like I would imagine, for example, one of the boxes in the container bay looks a bit different than the others, and if you shoot it, you can fly through it. Or in the hangar, if you fly close to the floor, you can actually attach to it with pressing down, right? And then you slide over it, and then you can go into a door, and you have some sideway that is a bit like the F-Zero. You go through some corridors, and then you find a relay. So be creative about it. And again, it doesn't have to be 8. Like, I guess we would either have to make the thing longer, or 4 or 5 would also be enough. Like in the boss room, there could be one additional channel you can fly through, but that's one that is like, it's not marked as anything. So you would have to try it out and fly through it, then you would find it. So make that stuff hidden. Basically, you don't expect that somebody finds it in their first fly. But yeah, like if you know that you can actually attach to the bottom because of you did the training, right? And then you get the idea, hey, maybe I try this in the hanger and oh, it works. And now you can go into that door, something like this. This"

"And just to be clear, you're free to start new sessions or agents for this, right? You don't need to do this all by yourself. But yeah, keep going."

"Okay, so the sliding on the hangar door. I don't think so. So we have this mechanism that if we are on the ground, on grounds that we can drive on, we push the D button down and then we are down. And if we push it up, then we leave the floor, right? That's the mechanism we use also in the training ground. So the idea is if the user knows that this mechanism exists and presses this, then they can go into the hangar door."

"idea would be that the mine, it would have to be about as long as the other ending, right? It's not significantly shorter. And basically the idea is that the mine, they digged something up, and what they dug up is at the bottom of it, and it's kind of a warp entity. We're going to talk about warp entities more later, but that's going to be the boss."

"Make it a warp insect queen then. That's okay. Like the warp stuff is more organic, right? It's not mechanical. Again, we're going to talk more about the warp, but the idea is it's kind of hidden, and the more you play, the more you see it."

"Okay, I feel like we can remove the phone thing. It doesn't, the phone screens are too small. It's okay. We target PC."

"Okay, so for the warp, I mean, it's somewhat inspired by 40K, right? So it's violet and pink and weird and stuff like this. With living things in grotesque forms. In the early stages of AI, there were some videos on the internet where AI created really trippy visualizations of, I don't know what, like dogs and dog faces, and then they would warp, and it was really trippy to look at for humans. Maybe we can recreate effects like this in the warp creatures. So a bit like in the way where in Queen's Domain, where the warp creatures have windows into their own dimensions. Our warp creatures can have windows that just have this weird, trippy stuff. That's kind of the thing. So it's always organic and trippy, but it's very sprinkled. I don't know if we have this in the design input, but the idea is that on your first fly through or run through the game, you're not really supposed to understand that the warp is important. It's just some side thing. And then if you play on higher difficulties, the difficulty doesn't change the enemies, it changes the story, it changes elements of the levels, and then the warp gets more and more present, right? But again, we're going to do this at some other time."

"Listen, make sure you're not overdoing it with the testing. That's a common failure mode with LLMs. The gesture logic passes its own tests of 1,200 runs. That sounds insane, dude. Just create a generic level that tests it, and that's shorter, and so you can do it in 1 or 2 runs, I feel like. The testing also can't be dependent on agents."

(Whether GitHub should run the test on every push:) "No. Keep going"

"Okay, so if we are in the mine, then the carrier doesn't burn because nobody destroys it, right? That's the whole point. Like, if we are at the mine, when we leave the mine, we just fly towards the planet, and then we meet the carrier back on the planet. So the next level will change a bit. But yeah, the carrier doesn't get destroyed if we don't do it. So I guess there's not much of a level between the planet and us, but that's okay."

"So just to be clear, if you follow the saucer, you end up somewhere completely different, right? But yeah, the saucer ending, the carrier is destroyed the main way also."

"Okay, I'm gonna run the mission later. What about our F0 tracks? So I wonder if I can't just send you to figure out good handling on the machines. Like if you just run in cycles, I guess the problem is that it's ill-defined what good handling is. Are there any references out there? But the idea would be you just play around with it and tune it and optimize it until you have good handling. We need good handling in 2D. I guess in 2D open spaces, although we don't have a use for that at the moment. In 3D corridors and in 3D open spaces. Can you set up a system where you have an agent that just iterates over that and makes it better? Again, maybe there's somewhere outside that knows how to quantify good handling, and you can use that."

"Okay, I guess you're right. Airspace probably already has that. But then think about, like, we're not a commercial airliner, right? We're more like a fighter jet. But yeah, you do that. You iterate over that."

"I feel like there's also this one game like Ace Pilot. How do they do it? What can we learn from them?" (taken to mean Ace Combat)

"Okay, so I've played the mine. I guess, considering that I didn't give you any hints, that was not bad. Some things we need to change, but in principle, we can use this, I think. Not sure if there was any handling changes in. I feel like in the F0 track, the most change was the fact that the track was wider. So I think it's okay. It's good. I guess I'm going to try when the handling is optimized. I think the handling in the training session in the normal air is still not intuitive. That's not what you would expect, how handling works. So let's see what the handling optimization brings up." (no handling changes were in that copy yet)

"So I'm open to doing this the other way around. I'm open to figuring out in a session that looks like the training session of Light It Was [Lylat Wars], figuring out what feels good and then just building the game around it. But let's try with this first. Maybe this makes more sense. Maybe we should have done that first. Like the fly feeding [feeling] is the most important thing, I suppose. More important than, yeah, we need to get this right first because you do that all the time. But don't let me interrupt you. Keep doing what you're doing."

"h Okay, so I think the jet handling feels probably best. Two things. First, when we break, so the trigger, the left trigger, the turning radius should be much smaller in free flight. Yeah, should be. So in a lot of places where we should turn around, we should be able to really turn around very, very slow, but yeah, much more. Then I feel like these corridors shouldn't catch us so hard. Let's get the flight, like the corridor through the valley. Let's remove that, and let's get the flight in free mode going first, and then we think about how we can apply it to corridors without changing the feeling too much. Then if you flick from left to right or top to bottom, I feel like the camera, it seems to wobble or it gets a bit, I feel like you should low pass filter it, so it doesn't move so much. That would be great. Other than that, I think jet is probably it still doesn't feel really physical. It doesn't feel like we are actually flying, but that's probably just because we are too slow. And if we wanted to make it feel like we are flying, we couldn't do the aiming that we want. So I think it's okay. Yeah, let's do that."

"And really, I feel like changes like this, you should be able to just hot load while I'm running, right? You shouldn't have to restart anything. It should just go in the artifact. If that means our game needs to have an MCP server, maybe you can just add that. But I guess that's something we can talk about after the holidays. So how do we do this that as much of it you can do with just reloading? Like any kind of physics or behavior, I feel like should be in a form of scripts that we can just reload and that don't need a restart of the application, right? Yeah, I guess that when you flick the screen from left to right, the camera does irritating things. I guess that it's something we need to fix. And then I guess what I'd like to have, I guess we need to change the way the banking works when we are in a corner. So I really would like that if I'm banking, then I'm actually drifting when I go into left or right, right? So drifting drifting when flying means that you have these clouds over your wings, and then the nose doesn't really point where you're flying, right? You're moving a bit. I think you know what I mean. You're drifting towards the front, right? And in the F-Zero mode, that also happens. Like the same way you could drift in F-Zero, you would drift here, right? It would make the grip a bit different. You would accelerate towards a place like you wouldn't go straight anymore in that sense. Your momentum would carry you in the direction before you started drifting, but your acceleration from now on will put you in the direction of your nose, and they are not the same anymore. I think you know what I mean, right? It's the same as in F-Zero. Yeah, so I think if we build those two in, then that would be great. And then I feel like, first of all, the boost should be more abrupt and a bit stronger if we are in F-Zero mode. And in general, I feel like we are driving faster in F-Zero mode than when we're flying, and that doesn't make a lot of sense to me. So flying feels slower than F-Zero mode, and that shouldn't be the case. I guess we can make them the same speed."

"I guess I'm going to call it surface mode, because I want to be able to do this in most surfaces, like street surfaces. We should be able to do this. So whenever we are above a street, if we click down, we should just go on surface mode. And in surface mode, I feel like in surface mode, the way the boost works changes. Like in surface mode, how do we do this? So the idea is, in surface mode, I can actually not move. I can actually come to a standstill if I don't boost. So in surface mode, I have to boost to actually be at normal speed. I mean, I have to press the boost button to be in normal speed, and then I guess that doesn't cost me any boost meter, right? And then my weapons are disabled in surface mode. And so if I press A, I actually boost like in F0. And then the radar ping. Remove the old animation. The ring, it's still there, and we don't need it anymore. We just have the the wave. That's enough."

"And I guess the boost would be on B, not on A, right? Because I have my finger on B anyways. Yeah. That makes more sense." (B is the bottom button, the one that fires; A, on the right, stays the drift, on the ground as in the air.)
