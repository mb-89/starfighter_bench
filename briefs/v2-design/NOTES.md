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
- Stars: different sizes and a little twinkle are fine, but it feels static. Add a very slight
  parallax so the stars read as three-dimensional; only a little.
- Nebulae: not random noise. A visible band of the galaxy (higher star density), plus a few
  distinct nebulae you can pick out. Reference: long-exposure photographs of the night sky.

## 5. General rule

- Everything is intentional, or it goes. Each element must add something that is not already
  there.

## 6. UI: the power triangle is the reticle

The whole on-screen UI is one reticle. Everything else is shown on the ship itself.

- **Shape:** a ternary plot (a triangle with three coordinates). The aim point is a cut-out in its
  middle. The three axes are the ship's power split: **drives**, **shields**, **weapons**.
- **The power point:** where the ship's power is split. Default: the centre (a third each).
  Hidden normally; it appears only while the power button is held.
- **Power button (one reserved button):**
  - tap: the point flicks back to the centre; tap again: back to where it was before;
  - power + fire: full weapons; power + boost: full drives; the shield button: full shields
    (the shield button also has another job, to be defined); the same again shortly after:
    back to the previous point;
  - hold: the point appears and can be moved freely to any split.
- **Cap at 80 %:** the triangle's corners are cut off. No axis goes above 80 %; the remaining 20 %
  is shared by the other two, split by where the point sits (half and half on the centre line).
- **Thresholds change behaviour, not just numbers:** above about 70 % an axis is qualitatively
  different. Weapons hit substantially harder than at 60 %; drives make the ship much more
  nimble; shields make it immune to small-arms fire. The other two get weaker accordingly
  (70 % weapons: slower and less shield).
- **The tips (100 %) are special modes,** allowed only in particular places of a level:
  - 100 % drives: shields and weapons off, a pure racing mode (like F-Zero GX);
  - 100 % shields: a defensive mode, e.g. an invincible shell or a defence platform;
  - 100 % weapons: to be decided, e.g. a turret mode.
- **Bars on the triangle's sides:** the drives side shows the boost bar, the shields side the
  shield bar, the weapons side the weapons bar.
- **Weapon state sits on the weapons side:** e.g. missiles show as pips beside the weapons bar,
  in the reticle. (Artillery will be replaced by something else; the owner will define it later.)
- **Hull:** must always be visible somewhere; perhaps a ring around the whole reticle that
  empties.
- **Teaching the controls follows rule 1 (show, don't tell):** nothing is explained in text.
  An interaction is either shown in action (other ships use it), or the level forces it: e.g.
  a field of flak so dense that the player only gets through above 70 % shields. Only then
  may a small on-screen hint show which button does it. The same for the other modes.
- **Drafts:** three interactive drafts of this reticle (hairline, phosphor gauges, glass and
  arcs) are on the design canvas "Power triangle reticle — 3 drafts" (the owner's claude.ai
  artifacts).
- **Existing parts:** the three axes and their bars exist in some form already (owner: "the third
  version already has this"); new are the power point, the cap, the thresholds and the modes.

Open questions on the UI:
- While the power button is held, what moves the point: the steering input (so the ship does
  not steer meanwhile), or something else?
- What does the weapons bar show next to the missile pips: gatling heat, or charge?
- What does the shield button do on its own?
- Where do score, lock-on and the boss's health go, if nothing else is on screen?
- How long is "shortly" for the second press that flicks back?

## Open

- How much are tests worth? entry-12usd and entry-31usd have no test suites, only headless bot
  runs of the whole mission; entry-530usd has 155 tests. None failed the benchmark's checks.
  A way to measure it: give each entry the same follow-up change and see what breaks and what it
  costs (HANDOVER.md, "Maintainability").
