// cues-player.ts — what happens to YOU, and the small touches of flying.
//
// A hit has to be unmistakable, and it has to say what it was: a bolt splashes
// magenta off the shield, a hull you rammed throws hot metal, a rock throws
// grit, a mine washes you violet, the lance sizzles white. (The shell of light
// around the hull is the ship model's own; what comes OFF the ship is ours.)
// A shield nearly gone trails smoke until it has mended — you can see how hurt
// you are without looking at a gauge.
//
// Going down is the biggest thing that can happen in a sortie, so it is the
// biggest thing on screen: the blast, the pieces of your own white hull tumbling
// past the lens, the reactor's last ring, and a wreck that burns and rumbles
// until you are back.
//
// The rest is small: a roll puffs its thrusters, the boost leaves a ring behind
// for the camera to fly through, the brake coughs forward, an empty tank coughs
// aft, a bolt that just missed streaks past the canopy.
import type { Vec3 } from "../../world.ts";
import { PAL } from "../../palette.ts";
import { HARDPOINTS } from "../../hardpoints.ts";
import type { BurstPlus } from "../fx.ts";
import { RAIL, SHIP, WORLD } from "./sprites.ts";
import type { Cue, Stage, Sustained } from "./stage.ts";

export interface PlayerCues extends Sustained {
  playerHit: Cue<"playerHit">;
  shieldLow: Cue<"shieldLow">;
  playerDeath: Cue<"playerDeath">;
  playerRespawn: Cue<"playerRespawn">;
  deflect: Cue<"deflect">;
  nearMiss: Cue<"nearMiss">;
  rollStart: Cue<"rollStart">;
  boostStart: Cue<"boostStart">;
  brakeStart: Cue<"brakeStart">;
  energyEmpty: Cue<"energyEmpty">;
}

const SHIELD_LOW = 0.3; // share of the shield below which the hull trails smoke (the sim's own threshold for shieldLow)
const LIMP_RATE = 30; // puffs per second off a hull with no shield left at all
const WRECK_FIRE = 34; // flames per second off the wreck, at first
const WRECK_SMOKE = 26;
/** Where the hurt hull smokes from: the left engine's cowling. */
const SCAR: Vec3 = { x: -1.1, y: 0.35, z: -1.6 };

export function playerCues(stage: Stage): PlayerCues {
  const { fx, rnd } = stage;

  const pace: Vec3 = { x: 0, y: 0, z: 0 }; // the ship's own slide: what leaves the hull starts out with it
  const along: Vec3 = { x: 0, y: 0, z: 1 };
  const at: Vec3 = { x: 0, y: 0, z: 0 };
  const lick: Vec3 = { x: 0, y: 0, z: 0 }; // which way the wreck's fire is blowing
  const ASTERN: Vec3 = { x: 0, y: 0, z: -1 };
  let limp = 0, burn = 0, soot = 0;

  const copy = (to: Vec3, from: Vec3): Vec3 => {
    to.x = from.x; to.y = from.y; to.z = from.z;
    return to;
  };

  /** The ship's lateral motion, with a drift astern, as something that has just left the hull would have it. */
  const shipPace = (astern = 0): Vec3 => {
    const v = stage.w.ship.vel;
    pace.x = v.x; pace.y = v.y; pace.z = -astern;
    return pace;
  };

  // ── recipes ──
  // off the shield, and away in the slipstream
  const spray: BurstPlus = { count: 14, speed: 30, jitter: 0.7, life: 0.34, size: 0.18, grow: 0.3, color: PAL.engineHot, fade: PAL.shield, glow: 8, drag: 1.8, stretch: 0.05, inherit: pace, anchor: WORLD };
  // what hit you, splashed back the way it came
  const splash: BurstPlus = { count: 12, speed: 38, jitter: 0.7, dir: ASTERN, cone: 1.25, life: 0.28, size: 0.2, grow: 0.3, color: PAL.bolt, fade: PAL.enemyGlow2, glow: 8, drag: 1.5, stretch: 0.055, inherit: pace, anchor: WORLD };
  const grit: BurstPlus = { count: 5, speed: 9, jitter: 0.6, life: 0.7, size: 0.9, grow: 3, color: PAL.rock, fade: PAL.rockDark, opacity: 0.5, fadeIn: 0.06, drag: 2, inherit: pace, anchor: WORLD };
  const hullSparks: BurstPlus = { count: 18, speed: 24, jitter: 0.8, life: 0.5, size: 0.14, grow: 0.3, color: PAL.fireCore, fade: PAL.accent, glow: 8, drag: 1.4, stretch: 0.06, inherit: pace, anchor: WORLD };

  // a hull with no shield left
  const limpSmoke: BurstPlus = { count: 1, speed: 1.4, life: 0.75, size: 0.5, grow: 3.6, color: PAL.smoke, fade: PAL.rocketSmoke, opacity: 0.5, fadeIn: 0.1, drag: 2.2, inherit: pace, anchor: WORLD };
  const limpSpark: BurstPlus = { count: 2, speed: 9, jitter: 0.7, life: 0.3, size: 0.1, grow: 0.3, color: PAL.fireCore, fade: PAL.accent, glow: 6, drag: 1.2, stretch: 0.06, inherit: pace, anchor: WORLD };

  // the wreck
  const wreckSmoke: BurstPlus = { count: 1, speed: 3, jitter: 0.6, life: 1.25, size: 1.5, grow: 3.4, color: PAL.fireDeep, fade: PAL.smoke, opacity: 0.66, fadeIn: 0.12, drag: 1.5, spread: 1.2, inherit: lick, anchor: RAIL };
  const wreckSparks: BurstPlus = { count: 3, speed: 22, jitter: 0.8, life: 0.55, size: 0.13, grow: 0.3, color: PAL.fireCore, fade: PAL.fire, glow: 8, drag: 1.2, stretch: 0.06, inherit: pace, anchor: WORLD };

  // back on the range: light falling in to where the ship will be
  const gather: BurstPlus = { count: 30, speed: 30, jitter: 0.35, life: 0.26, size: 0.16, grow: 0.4, color: PAL.shield, fade: PAL.engineHot, glow: 8, spread: 8, inward: true, stretch: 0.06, anchor: SHIP };

  // a bolt batted back
  const batted: BurstPlus = { count: 14, speed: 50, jitter: 0.7, dir: along, cone: 1.0, life: 0.2, size: 0.16, grow: 0.3, color: 0xffffff, fade: PAL.deflected, glow: 10, drag: 2, stretch: 0.05, anchor: SHIP };
  // one that just missed: lines of light going by
  const whip: BurstPlus = { count: 3, speed: 190, jitter: 0.3, dir: ASTERN, cone: 0.035, life: 0.13, size: 0.2, grow: 0.5, color: PAL.bolt, fade: PAL.enemyGlow2, glow: 7, stretch: 0.085, spread: 0.5, anchor: RAIL };

  // thrusters
  const rcs: BurstPlus = { count: 7, speed: 34, jitter: 0.6, dir: along, cone: 0.3, life: 0.13, size: 0.16, grow: 0.4, color: PAL.engineHot, fade: PAL.engine, glow: 8, drag: 4, stretch: 0.045, anchor: SHIP };
  const rcsMist: BurstPlus = { count: 2, speed: 6, jitter: 0.5, dir: along, cone: 0.4, life: 0.4, size: 0.4, grow: 3.2, color: PAL.hull, fade: PAL.dust, opacity: 0.22, drag: 3, inherit: pace, anchor: WORLD };
  const afterburn: BurstPlus = { count: 14, speed: 60, jitter: 0.7, dir: ASTERN, cone: 0.3, life: 0.22, size: 0.2, grow: 0.3, color: PAL.engineHot, fade: PAL.engine, glow: 9, drag: 2, stretch: 0.05, anchor: SHIP };
  const retroJet: BurstPlus = { count: 8, speed: 42, jitter: 0.6, dir: along, cone: 0.28, life: 0.15, size: 0.18, grow: 0.3, color: PAL.fireCore, fade: PAL.retro, glow: 9, drag: 4, stretch: 0.045, anchor: SHIP };
  const retroMist: BurstPlus = { count: 3, speed: 12, jitter: 0.5, dir: along, cone: 0.5, life: 0.4, size: 0.5, grow: 3.2, color: PAL.retro, fade: PAL.rocketSmoke, opacity: 0.25, drag: 3, inherit: pace, anchor: WORLD };
  const flameout: BurstPlus = { count: 6, speed: 26, jitter: 0.7, dir: ASTERN, cone: 0.5, life: 0.3, size: 0.13, grow: 0.3, color: PAL.fire, fade: PAL.ember, glow: 6, drag: 1.5, stretch: 0.05, anchor: SHIP };
  const stall: BurstPlus = { count: 3, speed: 5, jitter: 0.5, dir: ASTERN, cone: 0.6, life: 0.6, size: 0.55, grow: 3.2, color: PAL.smoke, fade: PAL.rocketSmoke, opacity: 0.5, drag: 2, inherit: pace, anchor: WORLD };

  /** One of the pops that follow the ship's own explosion: its magazines, its fuel. */
  const cookOff = stage.beat((x, y, z, power) => {
    fx.explosion(x, y, z, power, PAL.fire, undefined, true);
    stage.shake(0.3);
  });

  return {
    playerHit(ev) {
      const ship = stage.w.ship;
      if (!ship.alive) return; // the hit that kills is the death's to show
      const T = stage.T;
      const hard = Math.min(1, ev.damage / Math.max(1, T.ramDamage));
      const x = ev.x, y = ev.y;
      shipPace();

      spray.count = 10 + 14 * hard;
      fx.sparks(x, y, 0.5, spray);
      fx.wave(x, y, 0, 6.5, PAL.shield, 0.24, 2.2 + 2 * hard, SHIP);

      switch (ev.source) {
        case "bolt":
          splash.color = PAL.bolt;
          splash.fade = PAL.enemyGlow2;
          fx.sparks(x, y, 1.6, splash);
          fx.glint(x, y, 1.8, 3.4, PAL.bolt, 0.1, 6, SHIP, true);
          break;
        case "ram":
          hullSparks.count = 26;
          fx.sparks(x, y, 1, hullSparks);
          fx.debris(x, y, 1.5, 6, 16, 0.3, PAL.enemyPlate, 1.3, pace);
          fx.glint(x, y, 1.5, 5, PAL.fireCore, 0.1, 7, SHIP, true);
          break;
        case "asteroid":
          fx.smoke(x, y, 1, grit);
          fx.debris(x, y, 1.5, 7, 14, 0.26, PAL.rock, 1.3, pace);
          hullSparks.count = 12;
          fx.sparks(x, y, 1, hullSparks);
          break;
        case "blast":
          // the edge of a mine's sphere washing over the hull
          fx.glint(x, y, 0, 11, PAL.enemyGlow2, 0.22, 2.6, SHIP, false);
          splash.color = 0xffffff;
          splash.fade = PAL.enemyGlow2;
          fx.sparks(x, y, 1, splash);
          break;
        case "beam":
          fx.glint(x, y, 0, 9, PAL.fireCore, 0.16, 6, SHIP, true);
          fx.glint(x, y, 0, 13, PAL.beam, 0.26, 3, SHIP, false);
          splash.color = PAL.fireCore;
          splash.fade = PAL.beam;
          fx.sparks(x, y, 0.5, splash);
          stage.flash(PAL.beam, 0.16, 0.2);
          break;
      }

      // shield nearly gone: the hull itself is taking it
      if (ship.shield <= T.shieldMax * SHIELD_LOW) {
        hullSparks.count = 14;
        fx.sparks(x, y, -0.5, hullSparks);
      }

      fx.light(x, y, 1.5, PAL.shield, 2.4 + 1.6 * hard, 16, 0.2, false);
      stage.shake(0.3 + 0.36 * hard);
      stage.hurt(0.5 + 0.5 * hard);
      stage.kick(0.2 + 0.5 * hard, 0.05, (rnd() - 0.5) * 0.07 * hard);
      stage.flash(PAL.hurt, 0.04 + 0.05 * hard, 0.22);
    },

    shieldLow() {
      // something lets go: the first of the smoke
      const p = stage.hardpoint(SCAR);
      shipPace(3);
      hullSparks.count = 22;
      fx.sparks(p.x, p.y, p.z, hullSparks);
      limpSmoke.count = 6;
      fx.smoke(p.x, p.y, p.z, limpSmoke);
      limpSmoke.count = 1;
      fx.glint(p.x, p.y, p.z, 2.6, PAL.accent, 0.14, 6, SHIP, false);
    },

    playerDeath(ev) {
      const x = ev.x, y = ev.y;
      shipPace();

      // the blast holds where the ship was — you watch it — while the pieces go by
      fx.explosion(x, y, 0, 15, PAL.fire, pace, true);
      fx.glint(x, y, 0, 30, PAL.fireCore, 0.2, 7, RAIL, true);
      fx.debris(x, y, 0, 20, 24, 0.55, PAL.hull, 2.3, pace);
      fx.debris(x, y, 0, 9, 30, 0.4, PAL.accent, 2, pace);
      fx.debris(x, y, 0, 9, 18, 0.5, PAL.panel, 2.3, pace);
      hullSparks.count = 46;
      fx.sparks(x, y, 0, hullSparks);
      // the reactor lets go a beat later: plasma, not fire
      fx.glint(x, y, 0, 17, PAL.engineHot, 0.3, 6, RAIL, true, undefined, 0.12);
      fx.wave(x, y, 0, 34, PAL.engine, 0.6, 3.5, RAIL, undefined, 0.12);
      fx.light(x, y, 0, PAL.fireCore, 4, 60, 0.5, false);
      stage.later(0.2, cookOff, x + (rnd() - 0.5) * 5, y + (rnd() - 0.5) * 3, 1.5, 6);
      stage.later(0.42, cookOff, x + (rnd() - 0.5) * 6, y + (rnd() - 0.5) * 3, -1, 8);
      stage.later(0.75, cookOff, x + (rnd() - 0.5) * 5, y + (rnd() - 0.5) * 3, 0.5, 5);

      stage.shake(1);
      stage.hurt(1);
      stage.flash(PAL.fireCore, 0.5, 0.4);
      stage.flash(PAL.hurt, 0.16, 0.9);
      stage.shock(x, y, 0, 1.3);
      stage.kick(1.8, 0.5, (rnd() < 0.5 ? -1 : 1) * 0.08);
      stage.punch(4.5);
    },

    playerRespawn() {
      const s = stage.w.ship.pos;
      fx.sparks(s.x, s.y, 0, gather);
      fx.glint(s.x, s.y, 0, 9, PAL.engineHot, 0.3, 4, SHIP, true, undefined, 0.16);
      fx.wave(s.x, s.y, 0, 11, PAL.shield, 0.4, 3, SHIP, undefined, 0.18);
      fx.light(s.x, s.y, 1, PAL.shield, 2.6, 20, 0.4, false);
      stage.flash(PAL.shield, 0.06, 0.3);
      stage.punch(-1.6);
    },

    deflect(ev) {
      const { x, y, z } = ev;
      fx.wave(x, y, z, 4.6, PAL.deflected, 0.22, 5, SHIP);
      fx.glint(x, y, z, 3.4, 0xffffff, 0.09, 7, SHIP, true);
      fx.glint(x, y, z, 2.4, PAL.deflected, 0.14, 6, SHIP, false);
      fx.sparks(x, y, z, batted);
      fx.light(x, y, z, PAL.deflected, 2.6, 14, 0.14, false);
      stage.shake(0.13);
      stage.punch(1.1);
    },

    nearMiss(ev) {
      // it went by: lines of its light past the canopy, and a flinch
      fx.sparks(ev.x, ev.y, 5, whip);
      const side = ev.x >= stage.w.ship.pos.x ? 1 : -1;
      stage.shake(0.07);
      stage.kick(0, 0, side * 0.012);
    },

    rollStart(ev) {
      // each wingtip's thruster fires across the roll: the tip going down blows up, the other down
      shipPace(2);
      for (let side = -1; side <= 1; side += 2) {
        copy(along, stage.axis(side * 0.25, side * ev.dir, 0));
        const tip = stage.hardpoint(HARDPOINTS.wingtip, side);
        fx.sparks(tip.x, tip.y, tip.z, rcs);
        fx.smoke(tip.x, tip.y, tip.z, rcsMist);
      }
      stage.kick(0, 0, -ev.dir * 0.02);
    },

    boostStart() {
      // the nozzles bang open: fire aft, and a ring left behind for the camera to fly through
      for (let side = -1; side <= 1; side += 2) {
        const n = stage.hardpoint(HARDPOINTS.engine, side);
        fx.glint(n.x, n.y, n.z - 0.4, 2.4, PAL.engineHot, 0.16, 8, SHIP, false);
        fx.sparks(n.x, n.y, n.z - 0.3, afterburn);
      }
      const s = stage.w.ship.pos;
      fx.wave(s.x, s.y, HARDPOINTS.engine.z - 0.6, 7, PAL.engineHot, 0.34, 3.2, WORLD);
      fx.glint(s.x, s.y, HARDPOINTS.engine.z - 0.6, 5.5, PAL.engine, 0.12, 4, SHIP, true);
      fx.light(s.x, s.y, HARDPOINTS.engine.z - 1.5, PAL.engine, 2.6, 16, 0.25, false);
      stage.punch(3.4);
      stage.kick(0.55, -0.04);
      stage.shake(0.13);
    },

    brakeStart() {
      shipPace(-6);
      copy(along, stage.axis(0, 0, 1));
      for (let side = -1; side <= 1; side += 2) {
        const r = stage.hardpoint(HARDPOINTS.retro, side);
        fx.sparks(r.x, r.y, r.z + 0.3, retroJet);
        fx.smoke(r.x, r.y, r.z + 0.5, retroMist);
        fx.glint(r.x, r.y, r.z + 0.4, 1.7, PAL.retro, 0.12, 7, SHIP, false);
      }
      stage.punch(-1.3);
      stage.kick(-0.3, 0.03);
      stage.shake(0.07);
    },

    energyEmpty() {
      // the tank is dry: both engines cough
      shipPace(5);
      for (let side = -1; side <= 1; side += 2) {
        const n = stage.hardpoint(HARDPOINTS.engine, side);
        fx.sparks(n.x, n.y, n.z - 0.3, flameout);
        fx.smoke(n.x, n.y, n.z - 0.5, stall);
      }
      stage.shake(0.1);
      stage.kick(-0.12);
    },

    // ── what lasts ──
    frame(view) {
      const w = view.w;
      const ship = w.ship;
      const dt = view.fxDt;

      if (ship.alive) {
        burn = soot = 0;
        // a hull with next to no shield trails smoke until it has mended
        const low = view.T.shieldMax * SHIELD_LOW;
        if (ship.shield >= low) { limp = 0; return; }
        const hurt = 1 - ship.shield / Math.max(1, low);
        limp += dt * LIMP_RATE * (0.3 + 0.7 * hurt);
        if (limp < 1) return;
        stage.ctx.shipPoint(SCAR, at);
        shipPace(3);
        while (limp >= 1) {
          limp -= 1;
          fx.smoke(at.x, at.y, at.z, limpSmoke);
          if (rnd() < 0.2 * hurt) fx.sparks(at.x, at.y, at.z, limpSpark);
        }
        return;
      }

      // down: the wreck burns where it fell, less and less, and the airframe shudders with it
      limp = 0;
      const left = Math.min(1, Math.max(0, ship.respawnT / Math.max(0.1, view.T.respawnTime)));
      stage.rumble(0.62 * left * left);
      const x = ship.pos.x, y = ship.pos.y;
      shipPace();
      burn += dt * WRECK_FIRE * left;
      while (burn >= 1) {
        burn -= 1;
        lick.x = pace.x + (rnd() - 0.5) * 4; lick.y = pace.y + 1.5 + 3 * rnd(); lick.z = -3 - 5 * rnd();
        fx.flame(x + (rnd() - 0.5) * 3.2, y + (rnd() - 0.5) * 1.6, (rnd() - 0.5) * 3, 1 + 1.2 * left, PAL.fire, 0.3 + 0.2 * rnd(), RAIL, lick);
        if (rnd() < 0.3) fx.sparks(x, y, 0, wreckSparks);
      }
      soot += dt * WRECK_SMOKE * (0.4 + 0.6 * left);
      lick.x = pace.x; lick.y = pace.y + 2; lick.z = -8;
      while (soot >= 1) {
        soot -= 1;
        fx.smoke(x, y, 0, wreckSmoke);
      }
    },

    reset() {
      limp = burn = soot = 0;
    },
  };
}
