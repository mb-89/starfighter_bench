// cues-combat.ts — what your fire does to them, and what theirs looks like leaving.
//
// The enemy is magenta and violet, so their deaths are too: at any speed a kill
// reads as THEIRS going up, never as one of your own shells. Size says who it was:
//   dart     a pop
//   striker  breaks up: two bursts, plates thrown wide
//   gunship  dies in stages — the hull goes, its magazines cook off one after
//            another, then the reactor
//   mine     no fire at all: a violet-white sphere of energy and a ring that
//            runs out to exactly the radius it hurts
//   turret   blows off the frigate's hull (the stump burns on: cues-boss.ts)
//   core     the breach that starts the frigate's death
// A hit that hurts throws warm sparks back at you. A hit on armour answers cold:
// a blue-white star and straight needles — "that did nothing".
//
// A wreck keeps the motion of the machine it was (stage.velocityAt), so a dart's
// fireball carries on toward you and a striker's stays out on its station.
import type { EnemyKind, Vec3 } from "../../world.ts";
import { PAL } from "../../palette.ts";
import type { BurstPlus } from "../fx.ts";
import { RAIL, WORLD } from "./sprites.ts";
import type { Cue, Stage } from "./stage.ts";

export interface CombatCues {
  hit: Cue<"hit">;
  kill: Cue<"kill">;
  blast: Cue<"blast">;
  asteroidHit: Cue<"asteroidHit">;
  asteroidBreak: Cue<"asteroidBreak">;
  enemySpawn: Cue<"enemySpawn">;
  enemyFire: Cue<"enemyFire">;
}

const COLD = PAL.star; // the colour of "no damage"
const MINE_HEART = 0xf2e6ff;
/** How big the glint of arrival is, by who arrived (0 = arrives unannounced: the frigate's own parts). */
const ARRIVAL: Record<EnemyKind, number> = { dart: 8, striker: 13, mine: 6, gunship: 20, turret: 0, core: 0, hull: 0 };

export function combatCues(stage: Stage): CombatCues {
  const { fx, rnd } = stage;

  const TOWARD_YOU: Vec3 = { x: 0, y: 0, z: -1 };
  const wreck: Vec3 = { x: 0, y: 0, z: 0 }; // the velocity of the big wreck that is still going off
  let shotX = 0, shotY = 0, shotZ = 0, shotTick = -1;

  // ── recipes ──
  const chips: BurstPlus = { count: 6, speed: 42, jitter: 0.75, dir: TOWARD_YOU, cone: 1.15, life: 0.22, size: 0.16, grow: 0.3, color: PAL.tracer, fade: PAL.enemyGlow, glow: 8, drag: 2.5, stretch: 0.045 };
  const ricochet: BurstPlus = { count: 4, speed: 105, jitter: 0.5, dir: TOWARD_YOU, cone: 1.35, life: 0.11, size: 0.15, grow: 0.4, color: 0xffffff, fade: COLD, glow: 9, stretch: 0.075 };
  const arcs: BurstPlus = { count: 26, speed: 60, jitter: 0.8, life: 0.42, size: 0.24, grow: 0.3, color: MINE_HEART, fade: PAL.enemyGlow2, glow: 9, drag: 2.2, stretch: 0.06 };
  const grit: BurstPlus = { count: 4, speed: 20, jitter: 0.7, dir: TOWARD_YOU, cone: 1.2, life: 0.3, size: 0.14, grow: 0.3, color: PAL.rockHot, fade: PAL.ember, glow: 5, drag: 2, stretch: 0.05 };
  const dust: BurstPlus = { count: 1, speed: 3, jitter: 0.6, life: 0.9, size: 1, grow: 2.6, color: PAL.rock, fade: PAL.rockDark, opacity: 0.45, fadeIn: 0.08, drag: 1.6, spread: 0 };

  /** A burst inside a wreck that is still coming apart. `last` = the one that finishes it. */
  const cookOff = stage.beat((x, y, z, power, last) => {
    fx.explosion(x, y, z, power, last ? PAL.enemyGlow : PAL.enemyGlow2, wreck);
    if (!last) return;
    fx.debris(x, y, z, 22, 30, 0.75, PAL.enemyPlate, 2.4, wreck);
    fx.debris(x, y, z, 10, 44, 0.4, PAL.enemyHull, 2, wreck);
    const near = stage.near(x, y, z, 30, 220);
    stage.shake(0.26 + 0.44 * near);
    stage.shock(x, y, z, 0.55 + 0.5 * near);
    stage.flash(PAL.enemyGlow, 0.12 * near * near * near, 0.2);
  });

  /** Queue a cook-off `delay` seconds from now, somewhere within `reach` of where the wreck will have drifted to. */
  const chain = (delay: number, x: number, y: number, z: number, reach: number, power: number, last: boolean) => {
    stage.later(
      delay, cookOff,
      x + wreck.x * delay + (rnd() - 0.5) * 2 * reach,
      y + wreck.y * delay + (rnd() - 0.5) * 1.2 * reach,
      z + wreck.z * delay + (rnd() - 0.5) * reach,
      power, last ? 1 : 0,
    );
  };

  return {
    hit(ev) {
      const { x, y, z } = ev;
      const v = stage.velocityAt(x, y, z);
      const anchor = stage.onFrigate(z) ? RAIL : WORLD;
      if (ev.armored) {
        ricochet.inherit = v;
        ricochet.anchor = anchor;
        fx.sparks(x, y, z, ricochet);
        fx.glint(x, y, z, 1.7, COLD, 0.1, 6, anchor, true, v);
        return;
      }
      const direct = ev.by === "gatling" || ev.by === "deflect"; // a round of yours struck: the rest are blasts washing over it
      chips.count = direct ? 6 : 9;
      chips.color = ev.by === "deflect" ? PAL.deflected : PAL.tracer;
      chips.inherit = v;
      chips.anchor = anchor;
      fx.sparks(x, y, z, chips);
      fx.glint(x, y, z, direct ? 1.5 : 2.6, PAL.fireCore, 0.07, 6, anchor, false, v);
    },

    kill(ev) {
      const { x, y, z } = ev;
      const r = ev.radius;
      const v = stage.velocityAt(x, y, z);
      const near = stage.near(x, y, z, 20, 180);
      switch (ev.enemy) {
        case "dart":
          fx.explosion(x, y, z, r * 2.3, PAL.enemyGlow, v);
          fx.debris(x, y, z, 5, 17, 0.3, PAL.enemyPlate, 1.1, v);
          stage.shake(0.04 + 0.2 * near);
          break;

        case "striker":
          fx.explosion(x, y, z, r * 2.7, PAL.enemyGlow, v);
          fx.debris(x, y, z, 13, 24, 0.5, PAL.enemyPlate, 1.7, v);
          wreck.x = v ? v.x : 0; wreck.y = v ? v.y : 0; wreck.z = v ? v.z : 0;
          chain(0.1, x, y, z, r * 1.3, r * 1.7, false);
          stage.shake(0.08 + 0.28 * near);
          stage.shock(x, y, z, 0.2 + 0.3 * near);
          break;

        case "mine":
          // the blast that follows on the same tick is the show: here, only what is left of the casing
          fx.debris(x, y, z, 6, 22, 0.28, PAL.enemyPlate, 1, v);
          break;

        case "gunship":
          // the hull goes at once (the fire has to cover the model's exit), then it cooks off, then the reactor
          fx.explosion(x, y, z, r * 2.2, PAL.enemyGlow, v);
          fx.debris(x, y, z, 14, 20, 0.6, PAL.enemyPlate, 2, v);
          wreck.x = v ? v.x : 0; wreck.y = v ? v.y : 0; wreck.z = v ? v.z : 0;
          chain(0.13, x, y, z, r, r * 1.1, false);
          chain(0.25, x, y, z, r, r * 0.9, false);
          chain(0.36, x, y, z, r, r * 1.3, false);
          chain(0.47, x, y, z, r, r, false);
          chain(0.62, x, y, z, 0, r * 3.2, true);
          stage.shake(0.14 + 0.3 * near);
          stage.shock(x, y, z, 0.3 + 0.3 * near);
          break;

        case "turret":
          fx.explosion(x, y, z, r * 2.6, PAL.enemyGlow, v, true);
          fx.debris(x, y, z, 10, 26, 0.55, PAL.enemyPlate, 2.2);
          stage.shake(0.16 + 0.2 * near);
          stage.shock(x, y, z, 0.4);
          break;

        case "core":
          // the breach: the frigate is finished, and the next two seconds are its death
          fx.explosion(x, y, z, r * 3.2, PAL.core, v, true);
          fx.glint(x, y, z, 70, PAL.fireCore, 0.3, 6, RAIL, true, v);
          fx.wave(x, y, z, 60, PAL.core, 0.7, 4, RAIL, v);
          fx.debris(x, y, z, 16, 30, 0.7, PAL.enemyPlate, 3);
          stage.shake(0.6);
          stage.shock(x, y, z, 1.1);
          stage.flash(PAL.core, 0.1, 0.4);
          stage.punch(3);
          break;

        case "hull":
          break; // armour never dies: the frigate takes it along when it goes
      }
    },

    blast(ev) {
      const { x, y, z } = ev;
      const radius = ev.radius;
      const boss = stage.w.boss;
      if (boss && boss.state === "dying" && stage.onFrigate(z)) {
        // one of the explosions walking the dying frigate's hull
        fx.explosion(x, y, z, radius, rnd() < 0.35 ? PAL.enemyGlow : PAL.fire, undefined, true);
        fx.debris(x, y, z, 5, 26, 0.6, PAL.enemyPlate, 2.6);
        stage.shake(0.14);
        stage.shock(x, y, z, 0.3);
        return;
      }
      // a mine: a sphere of light, a ring out to exactly the radius it hurts, and almost no fire
      const v = stage.velocityAt(x, y, z);
      fx.explosion(x, y, z, radius * 0.42, PAL.enemyGlow2, v, false, radius);
      fx.glint(x, y, z, radius * 0.9, PAL.enemyGlow2, 0.3, 3.2, WORLD, false, v);
      fx.glint(x, y, z, radius * 0.5, MINE_HEART, 0.16, 8, WORLD, false, v);
      arcs.inherit = v;
      fx.sparks(x, y, z, arcs);
      const near = stage.near(x, y, z, radius, 150);
      stage.shake(0.08 + 0.5 * near);
      stage.shock(x, y, z, 0.25 + 0.6 * near);
      stage.flash(PAL.enemyGlow2, 0.16 * near * near, 0.18);
    },

    asteroidHit(ev) {
      fx.sparks(ev.x, ev.y, ev.z, grit);
      fx.debris(ev.x, ev.y, ev.z, 2, 9, 0.16, PAL.rock, 0.9);
      dust.count = 1;
      dust.size = 1.1;
      dust.speed = 3;
      dust.spread = 0;
      fx.smoke(ev.x, ev.y, ev.z, dust);
    },

    asteroidBreak(ev) {
      const { x, y, z } = ev;
      const r = ev.radius;
      // rock, not fuel: it cracks open along a glowing fracture, throws its pieces and leaves a cloud
      fx.glint(x, y, z, r * 1.1, PAL.rockHot, 0.12, 3.5, WORLD, false);
      fx.debris(x, y, z, 4 + r * 1.7, 6 + r * 1.2, 0.22 + r * 0.1, PAL.rock, 2);
      fx.debris(x, y, z, 2 + r * 0.6, 10 + r, 0.14 + r * 0.05, PAL.rockDark, 1.6);
      dust.count = 3 + r * 1.1;
      dust.size = 0.9 + r * 0.6;
      dust.speed = 2 + r * 0.7;
      dust.spread = r * 0.5;
      fx.smoke(x, y, z, dust);
      grit.count = 4 + r;
      fx.sparks(x, y, z, grit);
      grit.count = 4;
      stage.shake(0.035 * r * stage.near(x, y, z, 14, 90));
    },

    enemySpawn(ev) {
      const size = ARRIVAL[ev.enemy];
      if (size <= 0) return;
      // a glint of arrival, far up the rail and through the haze: something just dropped in
      fx.glint(ev.x, ev.y, ev.z, size, ev.enemy === "mine" ? PAL.enemyGlow2 : PAL.enemyGlow, 0.34, 5, RAIL, true, undefined, 0, 0.9);
    },

    enemyFire(ev) {
      // a fan of orbs leaves one port on one tick: one flash for the lot
      const tick = stage.w.tick;
      if (tick === shotTick && ev.x === shotX && ev.y === shotY && ev.z === shotZ) return;
      shotTick = tick; shotX = ev.x; shotY = ev.y; shotZ = ev.z;
      const v = stage.velocityAt(ev.x, ev.y, ev.z);
      if (ev.bolt === "orb") {
        fx.glint(ev.x, ev.y, ev.z, 5, PAL.orb, 0.16, 5, RAIL, false, v);
        fx.wave(ev.x, ev.y, ev.z, 4.5, PAL.orb, 0.22, 3, RAIL, v);
      } else {
        fx.glint(ev.x, ev.y, ev.z, 2.6, PAL.bolt, 0.09, 7, RAIL, false, v);
        fx.glint(ev.x, ev.y, ev.z, 4.4, PAL.fireCore, 0.05, 3.5, RAIL, true, v);
      }
    },
  };
}
