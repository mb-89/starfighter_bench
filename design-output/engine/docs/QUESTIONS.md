# Questions for the owner

Collected while you were away (2026-12-23). For each: what I assumed, so the game works now, and what it costs to change.

## Please answer when you can

1. **Speed.** Does the level run smoothly on your computer and your phone with all the pieces flying? I cannot measure that here. *Assumed: yes. If not: fewer pieces when far away, wrecks burn up sooner. Easy.*
2. **Panels.** With the power even, a panel takes 2 to 5 seconds of steady fire, then the heart 1 to 4 more; with all power in the guns about half that or less. Right, or quicker? *Two numbers per ship in `weak.ts`.*
3. **Should the big ships fall at all to plain fire on the hull?** *Assumed: yes, as before, but slowly; railgun and missiles work as before.*
4. **Cruisers** (you said yes): two clamps with a beating orange light on each flank, one ahead of the reactor, one behind it. Shoot off both on the side you see, then the bare reactor: the ship breaks in two and takes its guns along. With all power in the guns that is 5 to 7 seconds of good aim. It counts 10 points (your answer), each turret on its deck one more. Too hard, too easy? *Numbers in `standing.ts`. Of the seven you pass, two stay too far off for the guns in one pass, and the six in the distance cannot be reached at all.*
5. **The hunters asleep in the hangar** cannot be hurt, because one of them is the later boss. All right?
6. **The fighters and capsules that flee the dying carrier** cannot be shot. Should they be? (Shooting escape capsules may feel wrong.)
7. **Points.** Everything that dies counts as one, except a cruiser (10): wall turrets, cruiser guns, parked fighters. A panel counts nothing. All right?
8. **What you have shot stays gone** when you lose a ship and start again from a checkpoint. All right?
9. **Rocks** up to 14 m across the radius now break after a short burst (before: up to 9 m, and about a hundred rounds). The large ones stand. Good, or should the large ones break too?
10. **Your own death.** You now see your ship break in one of three ways for about 1.7 seconds before the picture goes dark. Longer?
11. **Sound.** The second and third break of a wreck are silent. Should they crack and thump?
12. **3D Builds.** I kept our workbench as the CAD (reasons: `DESTRUCTION-AND-CAD.md`). Still fine?

## Assumed without asking

- Flying enemies come first when the guns help you aim; wall turrets and parked ships only when nothing flies nearer to your aim.
- Missiles lock a ship, not its turrets, unless you point right at a turret.
- A dead turret leaves a burnt base; on gunships, which turn and roll, the base flies off too.
- You cannot collide with wreckage.
- Drawn flames are gone for everything that breaks into pieces. With the simulated explosions nothing uses them any more, unless you switch back in the pause menu.
- All of this is in the main Starfighter page now; the owner played it on a phone and found it good.
