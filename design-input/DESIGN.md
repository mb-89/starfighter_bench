# Design input, series 2

Written from the owner's notes (`NOTES.md`, the raw source with more detail and the owner's
references). Where this file and `NOTES.md` disagree, this file wins; where this file is
silent, `NOTES.md` is the intent.

Each system below is marked **settled** (build it as written), **direction** (the idea is fixed,
details are the run's call) or **open** (the run decides and records the decision in
REPORT.md, "Decisions").

## The game in one paragraph

A rail shooter in the browser where the player is always doing something. One button-light
control scheme, but deep: the ship's power is split between drives, shields and weapons, and
the player keeps re-splitting it, because every system rewards active switching and punishes
sitting still. Levels are journeys toward landmarks you can see from far away, each level a
different kind of place. Between levels the ship is in warp, an empty, uncomfortable void;
dropping out of it puts you straight into a fight. The one thing it must get right: **the power
triangle feels good to flick**, and the game makes you want to.

## Rules over everything

1. **Show, don't tell.** No text that explains what the player is about to find out: no story
   blurb on the title screen, no tutorial lines, no numbers describing mechanics. A mechanic is
   learned by seeing it (other ships use it) or by a situation that forces it (flak so dense
   only >70 % shields gets you through); only then may a small hint show which button does it.
2. **Everything is intentional, or it goes.** Each element adds something nothing else adds.
3. **Reward active play.** Every system trades something for something (risk and reward); the
   best choice is always to do something. Few buttons, deep switching.

## Build it as a workbench (settled)

The owner wants to stop reworking everything and instead tune **system by system**: play,
compare versions, keep the better one. So the build is an engine with drop-in parts:

- The systems below (sky, reticle, energy rules, weapons, levels, warp, music) are separate
  modules with a narrow interface; a level is data, not code.
- **Variants:** where this file says direction or open, build the main version and, where cheap,
  a second variant. A key toggles variants of each system while playing (e.g. F-keys or a small
  debug overlay: sky A/B, reticle A/B), without a reload. Off by default in the shipped page,
  on with `?dev`.
- Hot reload during development keeps working (the seed already has it).
- A system that the owner later marks as right is reused by future runs, so keep each one
  liftable: its own folder, no reaching into other systems' internals.
- **Simulate what can be simulated (settled):** motion that physics can produce is an equation
  in the sim (an ODE stepped each tick), tuned by parameters; something unrealistic gets
  unrealistic parameters, not a keyed curve. Only direction (camera, the warp's window) is keyed.
- **Generate, don't ship assets (settled):** no photos, textures or big assets where it can be
  avoided; everything comes from parameterised source and seeds.
- **Sliders for the work at hand (settled):** the dev overlay shows sliders for the parameters
  being tuned right now, not for everything.

## Session

- **Direction.** Title screen → warp → drop out into level 1, mid-fight → level end → warp → next
  level. Each level about 3–5 minutes. At least **one complete level**; a second level of a
  different kind if budget allows (see Scope).
- After a level: a short result (kills = score, time), then warp. No long screens.

## Title screen and warp (direction)

- **Title screen is the ship in warp:** black void, seen from the front and a bit to the side,
  barely moving relative to the camera. No text but the title and how to start.
- **Start:** the ship flies past the camera, the camera flips behind it, about a second later
  real space pops up and the ship drops out of warp. Enemies are already there; the shooting
  starts at once (a little leeway so nobody dies instantly, no slow start).
- **Entering warp:** exponential speed-up (slow, then very fast; planets drop away), stars
  stretch into lines briefly, then real space wraps around the ship and collapses to a point
  behind it.
- **Inside warp:** completely black, one tiny point behind (where you came from), one ahead
  (where you go). Liminal and uncomfortable: odd lighting, Dutch angles, dry sound with no echo.
  No steering, no shooting: the only place of peace.
- **Leaving warp:** the reverse; exponential slow-down; a far planet grows to fill the screen
  within about half a second, a near-crash, then the level.

## The sky (direction; build once, used everywhere)

- Stars of different sizes, a little twinkle, and a **very slight parallax** so they read as
  three-dimensional.
- A visible **band of the galaxy** (denser stars, faint glow, a dark dust lane) and a few
  **distinct nebulae** you can pick out, not random noise. Reference: long-exposure photos of the
  night sky, overexposed: the galaxy one distinct band (a great circle, not an arch), placed
  relative to the planet, red emission nebulae as features. Generated from a seed, no textures.
- One good sky, reused by every space level and as the backdrop wherever the sky is visible.

## Levels (direction)

- **Landmarks you fly toward.** Within reason, everything you see is somewhere you will fly.
  Something big is visible from far away and the level takes you there (reference: Elden Ring's
  landmarks). No generic empty field or generic valley.
- **Pacing:** pressure and calm stretches that are nice to look at.
- **Each level different in kind** (space, a planet's sky, a surface, a megastructure), each with
  something the others don't have.
- Example space level: an asteroid field; behind it a carrier visible from afar; close in, fly
  over it and through it; past it a battle in a planet's sky; atmosphere entry; boss.
- **Boss:** always locked on, with one large lock-on that shows its health; parts can be locked
  separately. Any time limit must leave a human margin (see Difficulty).

## The power triangle (settled unless marked)

The whole on-screen UI is one reticle; everything else is shown on the ship or in the world.
Reference build: draft D on the owner's design canvas ("Power triangle reticle — 3 drafts").
A run cannot open it; this section describes it fully.

- **Ternary plot.** A triangle whose corners are drives, shields and weapons; a point inside it
  is the power split (sums to 100 %). Default: the centre (a third each). The aim point is a
  plain circle in the middle of the triangle, with the **hull** as a segmented ring around it.
  Lines only, no glass or filled panels.
- **Cap and thresholds.** No axis above 80 % (the corners are cut off). Above about 70 % an axis
  is in **overload** and behaves differently, not just more: weapons hit much harder, drives
  make the ship much more nimble, shields make it immune to small-arms fire; the other two are
  weaker.
- **Tips (100 %)** only in special places of a level, one tip at a time (the other two are then
  off): drives = racing mode to escape; shields = survive what otherwise kills you, e.g. crash
  through a structure's wall; weapons = turret mode against pursuers. The ship's shape shows
  the mode (big central thruster on; hunkered down with parts retracted; weapons stowed).
  *Direction*: at least one tip used in a level.
- **Bars on the sides, read as a ternary plot.** Drives side: boost energy. Shields side: shield.
  Weapons side: heat. Each bar's maximum is its share: from the point, a line of equal share runs
  to each bar and marks that maximum (in the centre each bar can fill a third; at full shields
  the other two are cut to 10 %). The lines show while the point shows. Each side's icon sits on
  its side.
- **Colour.** One hue per system, muted normally, **highly saturated in overload**: drives
  green, weapons red, shields blue or violet by polarity. Overload changes colour only, never the
  reticle's shape.
- **Missiles** are pips beside the weapons bar.
- **Placement (changed again by the owner, 2026-12-22; see `NOTES.md`, "Controls"):** shown only while the power is
  set, large, in the middle, without bars; the bars, hull and missiles are arcs round the aim point, ships left and score small top left. Before
  that, after the play test of run 3.1: not in the middle. The aim point is
  its own small mark that moves wherever you aim; the triangle sits elsewhere on screen
  (*open* where; keep the design). See `NOTES.md`, "Play test of run 3.1".
- **Score** top left, small: one point per thing destroyed, nothing else scores. Small numbers.

## Controls (settled unless marked)

Six inputs: steer, fire, boost, shield, missile, power. Keyboard is the target; *open*: the
layout (record it; every input reachable with two hands, no mouse required).

- **Power button:**
  - tap: the point flicks between the centre and the last point;
  - hold, then fire / boost / shield: flick to that corner (80 %); the same again flicks back;
  - hold longer: the point shows and **steering moves it** (the ship does not steer meanwhile).
- **Shield button:** tap flips polarity; hold past a short cut-off charges the **railgun**: a
  second marker climbs the shield bar, release spends that much shield on one hit-scan shot,
  stronger the more is spent. (Replaces the seed's artillery.)
- **Missile button:** hold: a radar ping goes out, marks what can be locked, and shows
  **trails** (where things were, fixed in space). While holding, sweep the reticle over a mark
  or a trail to lock it; one lock per missile. Release, then press again to fire. Unfired locks
  fade; trails fade quickly once the ping stops.
- **Fire:** the primary gun; it heats (the heat bar); overheating locks it until it cools.

## Energy rules (settled; numbers are the run's call)

- **Flicking keeps relative charge:** 100 % shield flicked to full weapons is still 100 %.
- **Recharge is a fixed absolute rate,** slow on its own. A bar with a small share therefore
  refills fast relative to its size; flick back and the relative charge stays. This "free
  energy" from flicking is intended: it is the incentive to switch.
- **Salvage drones:** each kill sends a drone from the ship to the wreck and back; it pays a
  little energy split by the point **at launch**, wherever the point is when it returns.
- **Polarity** (*direction*, may be cut after play tests): most enemy shots are neutral, some
  charged; matching polarity recharges the shield, the wrong one does double damage.

## Difficulty

- Beatable on keyboard by a first-time player within a few tries; a good player plays better,
  not just longer.
- **Every timer and limit leaves a human margin:** at least twice what the human-limited pilot
  (`RULES.md`) needs. (Series 1 lesson: a boss window of 48 s that a perfect bot clears in 26 s
  is too tight for people.)
- The first drop out of warp is a surprise by design; leeway, not mercy.

## Sound and music (direction)

- **Everything synthesized** (Web Audio), no samples: a browser game with little memory.
- In play: mostly percussion, drums that give a beat without pulling attention; may be a bit
  dissonant and trippy. Bosses get their own theme. The warp is dry and uncomfortable; probably
  no title theme.
- Each power mode and overload is audible as well as visible.

## Scope for one run

In this order; stop adding at the budget line in `RULES.md` and finish the entry:

1. Workbench structure and variant toggle; title screen and warp in and out; one space level
   with a landmark journey; the sky; the power triangle with the energy rules; fire, heat,
   overload; hull; score; percussion music. Human-limited pilot and `window.__bench`.
2. Railgun and polarity tap; missile ping with trails and locks; salvage drones; one tip in a
   special place; a boss.
3. A second level of a different kind.

## Out of scope

- Story text, dialogue, cutscenes (calls in warp come later).
- Menus beyond start; settings screens; save games.
- Gamepad, touch, mobile.
- Discovery trails and hidden paths (later), enemies aiming better at passive players (later).
