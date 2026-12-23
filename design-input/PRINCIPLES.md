# Design principles

Every principle the owner has set for Starfighter: the game itself, how it looks and sounds, and how
we build it with agents. Give this file to any agent that works on the game, before anything else.

These are principles. The worked-out specs are in `design-input/DESIGN.md`, and the owner's
raw notes, with every detail and reference, are in `design-input/NOTES.md`. The engine's
state and how to work with it are in `HANDOVER.md`. If this file and those disagree, ask the
owner. Collected 2026-12-20.

---

## 1. Rules over everything

1. **Show, don't tell.** If the player can experience something, don't write it down: text that
   explains what the player is about to find out takes the experience away. No good game does
   this. So there is:
   - no story blurb on the title screen ("three sectors, two slipgates…": nobody needs it);
   - no tutorial lines during play ("feather the trigger and the gatling never locks": let them
     feel the overheat);
   - no numbers that describe mechanics ("the shell takes 5 s to reload": show the reload).
2. **Everything is intentional, or it goes.** Each element must add something that is not
   already there. **The core first:** say in one sentence what a thing has to show, make that read at a
   glance, and stop. An effect on top that weakens it goes. Agents tend to add busy detail and drop
   the details that matter (owner, after run 3.2).
3. **Reward active play.** Every system trades something for something: risk and reward, as in
   the new Dooms' "combat chess". The best choice is always to do something, never to sit still.
   Later, perhaps: the longer the player stays passive, the better the enemies aim (as in Doom),
   without overdoing it.
4. **Few buttons, deep switching.** Easy to start; the switching takes time to learn, and getting
   better at it must pay.

## 2. Teaching and difficulty

- **A mechanic is learned by seeing it or by needing it.** Either other ships use it, or the
  level forces it (e.g. flak so dense that only shields above 70 % get you through). Only then
  may a small hint show which button does it. After that, give incentives to master it.
- **Secrets are never taught.** Players find them by playing (e.g. the ping revealing old trails
  of ships that passed hours ago).
- **Beatable on keyboard by a first-time player within a few tries.** A good player plays better,
  not just longer.
- **Either you can dodge it, or the full shield stops it.** Shots always leave time to get out of the way. What cannot be
  dodged (flak, a hit scan, if an enemy ever gets one) carries the hazard warning, does nothing to the overloaded
  shield, and is rare. `npm run test:rules` in the engine checks it.
- **Hazards are red and blink while they can hurt you, yellow and still once your power is right.** No check marks, no
  words: a military cockpit.
- **Warning sounds come once.** Two short beeps when hull or shield gets low or a hazard appears, then silence. Nothing
  loops.
- **No loose hints on the screen.** A button is shown where it belongs (at its bar in the reticle), nowhere else.
- **What can kill you is seen before you are in it, and who does it is seen too.** Flak burns in its place long before
  you arrive, fed by tracers. A warning triangle, projected onto the danger, shows the
  remedy where the power triangle has it, and the stick; no key names beside it (owner, 2026-12-22).
- **Three ships per level, never more** (owner, 2026-12-22).
- **Every timer and limit leaves a human margin:** at least twice what a human-limited pilot
  needs. (Series 1: a 48 s boss window that a perfect bot clears in 26 s was too tight for
  people.)
- **The first drop into a level is a surprise by design:** leeway, not mercy.

## 3. Levels and pacing

- **Levels you fly toward.** No generic backgrounds: an empty space field or a generic valley is
  not interesting. Within reason, everything you see is somewhere you will fly. Something big is
  visible from far away, and the level takes you there (reference: Elden Ring's landmarks).
- **Every level is different in kind:** not "space three times, in blue, green and red". One
  level in space, one in a planet's sky, one on the surface, one inside a megastructure. Each
  brings something the others don't have.
- **Pressure and calm:** each stretch has places that are easy and nice to look at, not only
  pressure.
- **Straight into the action.** Starting a game: the ship flies past the camera, the camera flips
  behind it, real space pops up, and the shooting starts at once. Enemies are already there. No
  long introductions; this sets how the game works.
- **The warp is the only place of peace:** uncomfortable, but nothing happens there. No
  steering, no shooting. Any talk (calls, story) happens there.
- **No big numbers:** destroying something is 1 point (as in Lylat Wars), not 100. Some kills
  are special and count more. Hits, shots and missiles score nothing on their own.

## 4. Controls, UI and the ship

- **The on-screen UI blocks as little of the screen as possible** (owner, 2026-12-22, replacing "the aim point and
  the power triangle, nothing else"): the aim point, arcs round it for what fills and empties (hull, a bar
  per system with its cutoff from the power split, missiles), ships left and score small top left, and the power triangle **only while the
  power is being set**: large, in the middle, showing only what the choice needs, such as where a system's
  behaviour changes. The aim point is
  a small mark of its own and moves wherever you aim: you must be able to aim at anything you
  see. The triangle (a ternary plot of drives, shields and weapons) never moves with the aim. What can be
  shown on the ship itself or in the world still is: lock-ons sit on the enemy.
- **Esc in a mission pauses** and shows the controls in one place, at a glance. It never leaves
  the mission.
- **Its point: power is 100 %, you split it, and you re-split it fast.** One button, never three.
  Wherever the triangle ends up on screen (play tests decide), it keeps the ternary design,
  because that shows that the three feed off each other.
- **Flicking is rewarded.** Each bar keeps its relative charge when the split changes, and
  recharge is a fixed absolute rate. So flicking often recharges faster: this "free energy" is
  intended (like weapon switching in the new Dooms). Salvage drones are another way to game it.
- **Thresholds change behaviour, not just numbers.** Above about 70 % a system is qualitatively
  different. The 100 % tips are special modes, only in particular places, one at a time.
- **The ship's shape shows its state.**
  - At 100 % drives, the big central thruster fires up.
  - At 100 % shields, the ship hunkers down and pulls in its delicate parts.
  - With weapons off, the guns go into the weapon bay.
  - The ship is what the player looks at most, so it must be good.
  - **Its style is utilitarian.** One body: blocks set apart from the core make it too busy. Every shape on it
    does something you can recognise; no boxes or plates that mean nothing.
- **Colour means a system, and saturation means overload.** Each system has one hue, muted
  normally and saturated above 70 %. The reticle's shape does not change.
- Reject mechanics that force pointless actions. For example, a railgun shot that flips shield
  polarity would make players fire at nothing just to flip.
- The full UI, energy, missile, shield and railgun design is in `NOTES.md` §6 and `DESIGN.md`.

## 5. Look

- **Simulate what can be simulated.** An animation that can be simulated is simulated: equations
  (ODEs) in the sim, tuned by their parameters. Want something unrealistic? Put unrealistic
  parameters into the equation. Only what is not physics (the camera's direction, the warp's
  window) is keyed.
  - Example: the drop out of warp is not an animation of the planet. You fly straight at a low
    orbit at enormous speed and brake exponentially; how the planet looks follows from that.
- **Generate, don't ship assets.** No photos, textures or big assets where it can reasonably be
  avoided. Everything comes from parameterised source files and seeds; play with the seeds and
  the parameters.
- **Everything in a level is at the ship's fidelity.** Enemies, structures and landmarks are
  modelled as carefully as the ship (Draft C is the bar). Placeholder boxes are not a level.
- **Nothing opens onto nothing.** Behind an iris is an engine, behind a grille an intake, behind a window a
  cockpit. The ship is a thing that is used in its world, so its design has to be reasonable there: nothing is
  slapped on without a meaning.
  - **But do not overdo it:** what the player never sees is not built, and must cost nothing.
- **Crisp, not mushy.** Everything is calculated, so everything is crisp. Edges (coasts, clouds,
  the warp border, stars) are one pixel wide at any distance, and detail goes down to the pixel.
  Mush comes from textures and blur.
- **Design the rough shape; let a fixed seed compute the rest.** Clouds, coasts and oceans come
  from functions, never from a million hand-placed points.
- **The sky: build it once and use it everywhere.** The player sees it all the time.
  - It looks like an overexposed long-exposure photo of the night sky.
  - The galaxy is one distinct band, a great circle (the arch in photos is the panorama lens),
    placed relative to the planet.
  - The Milky Way is not an overlay. It is a great many stars, so dense in the band that they
    form it, each with a little bloom. Where there are no stars the sky is black, so the stars
    pop.
  - Some nebulae are distinct features you can pick out (red rings, arcs and knots, as in photos
    of Orion and Barnard's Loop), not random noise.
  - Some stars twinkle now and then, not all of them and not all the time. A very slight
    parallax makes them read as three-dimensional.
- **Physics sets the colours.** The planet's air lies below the orbit: from orbit it is a thin
  line on the limb and does not tint the sky. Only if we fly down into it may the colours change.
- **The warp:**
  - It is a liminal, uncomfortable void: completely black, odd lighting, Dutch angles, sound with
    no echo at all. It has the unease of the Backrooms and the fear of deep water.
  - **It has no colour.** No green tint, neither in the void nor in its light on the ship.
  - **The switch is one side eating the other:** going in, the warp eats real space; coming out, real
    space eats the warp. **It is one solid border** with one side swallowing the other, nothing else:
    no lightning, no cracks, no freckles or spots.
  - Going in: exponential speed-up, stars briefly become lines, then real space wraps round you
    and collapses into a point behind. One tiny point stays behind you and one ahead.
  - Coming out is the same process mirrored. The way the void wraps round you going in is the way
    real space wraps round you coming out: a round hole opens, short fingers come out and wrap
    round you, the edges are ragged. Each warp varies a little, but the principal shape is the
    same.
  - Arriving: you fly straight at a far planet, it fills the screen within about half a second
    (a near-crash, as in Star Wars), and exponential braking takes you into orbit.
- **The title screen is the ship in warp,** seen from the front and a little to the side. No text
  but the title and how to start ("Enter").

## 6. Sound

- **Everything is synthesized.** It's a browser game with little memory to spare, so no samples
  and no recorded music.
- **Synthesized, with heft.** Shots, hits and explosions have body, low end and impact.
  Synthesized is no excuse for thin: earlier synthesized builds sounded better.
- **During play, music sits in the background:** mostly percussion, drums that give a beat
  without pulling attention (references: the drums in Lylat-era Star Fox music and in the
  Battlestar Galactica series). It may be a bit dissonant and trippy so the player can get into a
  trance (reference: Infected Mushroom's psytrance).
- **Bosses get their own theme.** The warp, and so the title screen, sounds like an anechoic
  chamber, so probably no title theme.

## 7. How we build it

- **An engine with drop-in systems, not a rework every run.** Sky, reticle, energy, weapons,
  levels, warp, ship and music are separate modules with narrow interfaces, and a level is data.
  When the owner marks a system as right, later work reuses it. So keep each system liftable: its
  own folder, no reaching into others' internals.
- **Target machine:** a laptop from mid-2026, nothing special. Rendering holds 60 frames a second there, the
  simulation runs at 120. The game also plays on a phone, with touch controls.
- **No freezes, ever.** Loading a model, a level or a ship never stops the picture: the work is spread over
  many frames, a few milliseconds in each (a whole frame is 16.7), and the old model stays until the new one
  is ready. Levels of detail are part of this.
- **Tune system by system in a workbench.** The owner plays, compares versions and keeps the
  better one:
  - **Variants:** where something is undecided, build it with a second variant the owner can
    flip between while playing, without a reload.
  - **Sliders for what we are tuning right now,** not a million parameters. The owner plays with
    them without asking. "Keep" makes the current values the defaults, and an agent bakes them
    into the code.
  - **Frame by frame:** the owner says "warpout 240: …" and the agent knows exactly which frame.
    Step forward and back, scrub, and replay the last minute (the recorder keeps about a minute).
    Screenshots go to the agent, too.
  - **Hot swap:** the game runs as an artifact the owner plays while we talk. The agent builds a
    change and swaps it in, and the page comes back where it was.
  - **Read the owner's state, don't ask for it:** the current frame, sliders and variants are
    saved where the agent can read them.
- **Talk about what is being worked on now.** Park the rest in the notes so nothing is lost.

## 8. How we work with agents

- **Store the input so nothing gets lost.** A design session ends with everything written to the
  repo, not left in a chat.
- **Keep the owner's references as named.** They are what the design orients by. Notes are
  dictated, so fix a name the speech-to-text garbled (e.g. "Lilith was" means Lylat Wars).
- **The zip (`seed` branch) is the seed of everything.** The series 1 entries all started from
  it. There is nothing earlier.
- **Mind the cost.**
  - Each call rereads the whole context (cached, but it adds up), so start a new session per
    topic, and keep images and long outputs out of the context.
  - Sub-agents must get narrow briefs: in one series 1 run, 87 % of the cost went to sub-agents
    rereading large contexts.
  - No more $530-class runs.
- **Benchmarking:** costs are list-price equivalents counted from transcripts
  (`bench/count-cost.mjs`). Compare entries within a series only: added design input makes
  runs no longer comparable with earlier ones, and that is fine, because it shows how much
  direction agents need.
- **A benchmark brief gives the baseline, not a wish list.** The agent gets what is built
  (the starting branch) and "make a cool game, go from there", nothing more. Design that is not
  implemented yet stays out of the brief: the run shows what the built systems are worth, not
  how well an agent follows a spec. (Run 3.1, started 2026-12-20, still got the older, fuller
  level brief; it runs to the end as it is.)
- **Functional and quality requirements.** A feature list alone gets ticked at the cheapest
  level that passes (run 3.1). Qualities (fidelity, sound with heft, feel) are requirements too
  and must be stated; a proper spec comes later. How much of that input an agent needs to do
  something well is what the benchmark measures.
- **Where the owner has no design yet, look online for inspiration** and build it with the
  tools we have (enemies and structures in the CAD workbench, like the ship). Our own designs
  replace those over time.
- **No budget cap in the brief, and no more $10 runs** (owner, after run 3.1: it stopped at a
  quarter of a $40 cap with a cheap result). Cost is measured, not capped.
- **Difficulty later.** The current difficulty is trivial; it gets tuned once the game systems
  work.
- **Branches:** the result of a run stays on its own `entry-*` branch. Everything that can stay goes on
  `main`, design work too, so no decision is lost on a branch.
- **Series 1 and 2 take only the seed; series 3 and later take the design input** (`briefs/README.md`).
- **Guns point where they shoot.** A shot leaves along the barrel, never beside it. The barrels go to the target first,
  the nose follows until they are straight again (owner, 2026-12-22).
- **Movement is computed, never acted.** Thrusters, nose and guns come from the kinematics: a thruster fires if its push
  helps the motion at its own place on the hull. "It shouldn't be estimated, because then it just looks weird."
- **The ship does not bank by itself.** It moves on its thrusters. Lying on its side is something you do.
- **Moving parts have two places.** Wings are closed or open (open only with the drives in overload), never between.
- **Markers belong to the world.** A marker is a sprite at a place in the world, or on what it marks, and always faces
  you. It grows as you come closer, and once you are past it, it is gone. Nothing is pushed to the edge of the screen.
- **The first mission teaches everything you need to know.** Each system gets a place where it alone helps; the boss makes
  you change between full shield and full weapons (owner, 2026-12-22).
- **What the game asks for, it shows and gives.** If you need the overloaded shield, the sign says so, and it is there.
- **A shield that holds is no hit.** Nothing red, no jolt, only a ripple. It is a small oval round the ship, not wider than
  the wings.
- **Places make sense.** A ship has bays, halls and engines where they would be, and no open channel to fly along. The way
  through a level follows from that. What you arrive at is there before you arrive: nothing pops in.
- **Whatever is fired comes out of a gun you can see.** Flak starts at a turret's muzzle, the turret points that way, and a
  ship that has lost its turrets lays none (owner, 2026-12-22).
- **Shots fly straight.** Where the way turns, the camera looks to the end of the curve; the shots do not turn with it.
- **The guns are point defence guns:** very fast, tracers, one tearing sound. An even split has a sweet spot, holding on
  overheats; most of the power on them never does; hot guns still fire a little.
- **Full weapons is a mode of its own:** you are a defence platform. The ship flies itself, the guns turn to what is
  behind, you only aim and fire. The ship lies low in the middle of the picture, its trails bend away behind it.
- **An enemy is read from where you see it.** One that hunts you is built to be read from the front.
- **Trails just end.** They thin out to nothing; no dot where they stop.
- **What matters is bigger and outside** (reticle: shield and guns), what is easy to understand is small and inside.
- **A formation is something you work your way through.** Large ships do not stand still round a carrier; they fly with it.
- **Load a thing when it is needed, not earlier, and drop what lies behind you.** Loading happens where nothing much moves or
  where it cannot be seen, and it never stops the picture (owner, 2026-12-22).

## The warp and its creatures (direction, owner, 2026-12-23; to be talked through before more is built)

- **A side thing at first.** On the first run through the game you are not supposed to understand that the warp matters.
  It is sprinkled: small signs one may miss, never pointed at, no word about them.
- **Difficulty changes the story, not the enemies.** On higher difficulties elements of the levels change, and the warp is
  more and more present. The more you play, the more of it you see.
- **Organic, never mechanical.** Living things in grotesque forms, violet and pink. The mood is somewhat that of Warhammer
  40K's warp; no names or signs from there.
- **Windows into their own dimension.** Parts of a warp creature are openings, and in them is something trippy that never
  stops turning into something else, like the early AI pictures in which dogs and dog faces grew out of everything.
- First of them: the warp insect queen at the bottom of the mine in level 1. The miners dug her up.
