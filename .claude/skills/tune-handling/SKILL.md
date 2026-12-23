---
name: tune-handling
description: Make the ship handle better by itself, round after round - measure with the handling test stand, find the worst fault, change the flight model or its numbers, keep only what is better, log it. Use when asked to improve, tune or iterate on handling, flight feel, the glider or the controls of the game in design-output/engine, or when the owner says how it feels and wants that acted on.
---

# Tune the handling

Work in `design-output/engine`. Read `docs/HANDLING.md` first: what is measured, where the limits come from, what was tried.

You make the ship better. **You never change the judge to get there**: `tools/handling/marks.ts`, `people.ts`, `tasks.ts`, `craft.ts` stay as they are. If you find one of them wrong, say so in your report, with what you saw; whoever asked you decides.

## A round

1. `npm run handling` (5 s). Note the marks of all four modes and the three worst lines (mark × weight).
2. Say in one sentence why the ship does that: which part of the chain stick → aim → nose → way → view is late, too strong or missing. Look at the time course if you do not know; do not guess.
3. Change one thing:
   - a number, with `SET="…"` first, in the code only when it has proved good;
   - or the model itself (`src/sim/mission/glide.ts`, `flight.ts`, the aim in `player.ts`), if no number can do it. A new term gets a number that turns it off, and `foresee` in `glide.ts` must do the same as `race`.
4. Keep it only if the mode's mark is better by 0.05 or more, no other mode is worse by more than 0.05, and it holds with `LUCK=2` and `LUCK=3`. Else take it back.
5. When the model has changed, let the search find its numbers again: `PART=ground` or `PART=air npm run handling:tune`, in the background (`ROUNDS=15`), from where you are (`FROM=`). A number that ends at the end of its range is a hint, not a result: ask what it wants to get rid of.
6. A line in the log of `docs/HANDLING.md`: what, why, marks before and after, kept or not. What did not work is worth as much.

Stop when three rounds in a row brought nothing, or everything is under 2.

## What must stay

- It is a fighter, not an airliner and not a cursor: it has a mass, slides a little, a hard turn costs speed.
- On the track `glide.turn`, `glide.fast`, `glide.lean`, `glide.air`, the speeds and the brake: the roads are built for them.
- Buttons do what they do now.
- "As before" in `handling.ts` must stay what the game was: when you change a number in the code that is not in its list yet, add the old one there.

- In a corridor the ship does not fly by itself: left alone it is thrown wide (`way.carry` about a quarter), steering well pays, boosting too.
- The view never kicks: `test:ways` has the limits (rad/s²).
- A bend's colour stays true (`test:training`): if the ship has become better, turn it down a little rather than repaint the roads.

A test that fails because the ship is better than it asks (it levels later, on purpose) may be changed, with a reason in the log; one that shows a kick, a crash or an autopilot may not.

## Before you hand it over

`npx tsc --noEmit`, `npm test`; `npm run test:ways`, `test:training`, `test:workshop` and one `npm run test:level -- 1` side by side, not more than four at a time. Report: marks before and after, what changed in how it feels, in plain words, and what one should try out by hand. The owner's hands decide: if they say it feels wrong, they are right, and the marks have a gap. Write down which.

## More than one way to handle

`HANDLING=jet npm run handling` measures another one of `handling.ts`; the tests take `HANDLING` too. After a change to the flight model measure all three: none may get worse by it. The Jet's numbers are its own list; tune them with `FROM="fly.reach=0.4,fly.own=0.6,…" HOLD="fly.own,…"`.
