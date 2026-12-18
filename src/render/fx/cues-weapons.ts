// cues-weapons.ts — the ship's three weapons, at the muzzle and at the far end.
//
// Each weapon has an identity, and this is where it becomes visible:
//   GATLING    a flash that stutters with every round and reddens with the heat,
//              spent links pouring out of the chin, barrels that begin to smoke —
//              then a gout of steam, and a gun that sulks and smoulders until it
//              is cold again
//   ARTILLERY  the DUNK (a muzzle bloom with the brake's side jets, a ring, smoke
//              the ship flies through, a hard kick), the PING (one brass casing
//              tumbling away astern, catching the light), the BOOM (the fireball,
//              and a ring that runs out to the true blast radius: you SEE what
//              the shell reaches)
//   ROCKETS    a clunk off the rail — and the motor catching a beat later, ahead
//              of the wing; at the far end a burst tighter and hotter than a shell's
//
// Everything at the muzzle rides with the ship; everything at the far end belongs
// to whatever it hit, or to the world.
import type { Vec3 } from "../../world.ts";
import { PAL } from "../../palette.ts";
import { HARDPOINTS } from "../../hardpoints.ts";
import type { BurstPlus } from "../fx.ts";
import { RAIL, SHIP, STAR, WORLD } from "./sprites.ts";
import type { Cue, Stage, Sustained } from "./stage.ts";
import { createCasings, CASING_DRAG } from "./casings.ts";

export interface WeaponCues extends Sustained {
  gatlingFire: Cue<"gatlingFire">;
  overheat: Cue<"overheat">;
  gatlingReady: Cue<"gatlingReady">;
  artyLaunch: Cue<"artyLaunch">;
  shellEject: Cue<"shellEject">;
  artyImpact: Cue<"artyImpact">;
  rocketLaunch: Cue<"rocketLaunch">;
  rocketImpact: Cue<"rocketImpact">;
}

const STEAM = 0xe6edf2; // vapour off hot metal
const GUNSMOKE = 0xa8998a; // propellant smoke, still warm from the flash
const SMOULDER_RATE = 26; // wisps per second off an overheated gun
const BARREL_SMOKE_FROM = 0.55; // gatling heat at which the barrels start to smoke
const CASING_SPEED = 8.5; // how hard the breech throws the casing clear (u/s)

export function weaponCues(stage: Stage): WeaponCues {
  const { fx, rnd } = stage;
  const casings = createCasings(stage.ctx);
  const sprite = stage.sprite;

  const nose: Vec3 = { x: 0, y: 0, z: 1 };
  const aside: Vec3 = { x: 1, y: 0, z: 0 };
  const thrown: Vec3 = { x: 0, y: 0, z: 0 };
  const muzzle: Vec3 = { x: 0, y: 0, z: 0 };
  let smoulder = 0;

  const copy = (to: Vec3, from: Vec3): Vec3 => {
    to.x = from.x; to.y = from.y; to.z = from.z;
    return to;
  };

  // ── recipes (rescaled per shot: a round allocates nothing) ──
  const tongue: BurstPlus = { count: 3, speed: 110, jitter: 0.55, dir: nose, cone: 0.14, life: 0.07, size: 0.3, grow: 0.3, color: PAL.tracer, fade: PAL.tracerHot, glow: 9, stretch: 0.03, anchor: SHIP };
  const wisp: BurstPlus = { count: 1, speed: 1.6, life: 0.55, size: 0.45, grow: 3.4, color: PAL.smoke, fade: PAL.rocketSmoke, opacity: 0.4, drag: 2.4, inherit: thrown, anchor: WORLD };
  const gout: BurstPlus = { count: 18, speed: 10, jitter: 0.7, dir: nose, cone: 1.25, life: 0.85, size: 0.75, grow: 4.2, color: STEAM, fade: PAL.rocketSmoke, opacity: 0.6, fadeIn: 0.1, drag: 2.6, inherit: thrown, stagger: 0.32, anchor: WORLD };
  const spatter: BurstPlus = { count: 12, speed: 26, jitter: 0.7, dir: nose, cone: 1.4, life: 0.32, size: 0.13, grow: 0.3, color: PAL.tracerHot, fade: PAL.ember, glow: 7, drag: 2, stretch: 0.05, anchor: SHIP };

  const bore: BurstPlus = { count: 20, speed: 170, jitter: 0.6, dir: nose, cone: 0.17, life: 0.17, size: 0.36, grow: 0.3, color: PAL.fireCore, fade: PAL.shell, glow: 10, drag: 3, stretch: 0.045, anchor: SHIP };
  const brake: BurstPlus = { count: 8, speed: 46, jitter: 0.5, dir: aside, cone: 0.22, life: 0.13, size: 0.42, grow: 0.3, color: PAL.fireCore, fade: PAL.fireDeep, glow: 9, drag: 5, stretch: 0.05, anchor: SHIP };
  const gunsmoke: BurstPlus = { count: 9, speed: 16, jitter: 0.7, dir: nose, cone: 0.7, life: 0.6, size: 1.1, grow: 3.4, color: GUNSMOKE, fade: PAL.smoke, opacity: 0.34, fadeIn: 0.05, drag: 3, inherit: thrown, anchor: WORLD };
  const breech: BurstPlus = { count: 5, speed: 3.5, life: 0.5, size: 0.4, grow: 3.2, color: STEAM, fade: PAL.rocketSmoke, opacity: 0.32, drag: 2, inherit: thrown, anchor: WORLD };
  const shower: BurstPlus = { count: 34, speed: 46, jitter: 0.8, life: 0.95, size: 0.2, grow: 0.3, color: PAL.fire, fade: PAL.ember, glow: 7, drag: 1.7, stretch: 0.06, anchor: WORLD };

  const clamps: BurstPlus = { count: 7, speed: 20, jitter: 0.7, dir: aside, cone: 0.9, life: 0.2, size: 0.11, grow: 0.3, color: PAL.fireCore, fade: PAL.rocketFlame, glow: 7, stretch: 0.05, anchor: SHIP };
  const railPuff: BurstPlus = { count: 4, speed: 5, life: 0.45, size: 0.5, grow: 3, color: STEAM, fade: PAL.rocketSmoke, opacity: 0.35, drag: 2, inherit: thrown, anchor: WORLD };
  const backblast: BurstPlus = { count: 16, speed: 70, jitter: 0.7, dir: { x: 0, y: 0, z: -1 }, cone: 0.42, life: 0.2, size: 0.2, grow: 0.3, color: PAL.fireCore, fade: PAL.rocketFlame, glow: 9, drag: 2, stretch: 0.05, anchor: RAIL };
  const cough: BurstPlus = { count: 7, speed: 9, jitter: 0.6, life: 0.7, size: 1.0, grow: 3.4, color: PAL.rocketFlame, fade: PAL.rocketSmoke, opacity: 0.5, drag: 2.4, anchor: WORLD };
  const needles: BurstPlus = { count: 40, speed: 80, jitter: 0.75, life: 0.3, size: 0.2, grow: 0.3, color: PAL.fireCore, fade: PAL.fire, glow: 11, drag: 1.2, stretch: 0.05, anchor: WORLD };

  /** What a puff of smoke born on the ship starts out with: the ship's own slide, and a drift astern. */
  const shipDrift = (astern: number): Vec3 => {
    const v = stage.w.ship.vel;
    thrown.x = v.x; thrown.y = v.y; thrown.z = -astern;
    return thrown;
  };

  /** The motor catches: where the round has drifted to since it left the rail. */
  const ignite = stage.beat((x, y, z) => {
    fx.glint(x, y, z, 3.6, PAL.rocketFlame, 0.13, 8, RAIL, false);
    fx.glint(x, y, z, 4.6, PAL.fireCore, 0.07, 4.5, RAIL, true);
    fx.sparks(x, y, z, backblast);
    fx.smoke(x, y, z, cough);
    fx.light(x, y, z, PAL.rocketFlame, 2.2, 22, 0.16, true);
    stage.punch(0.9);
    stage.shake(0.09);
  });

  /** A hot shower a moment after the fireball: what the shell was made of, raining out of the smoke. */
  const afterburst = stage.beat((x, y, z, power, held) => {
    shower.count = 14 + power;
    shower.speed = 20 + power * 1.2;
    shower.anchor = held ? RAIL : WORLD;
    fx.sparks(x, y, z, shower);
  });

  /** A four-point glint that rides the casing, `t` seconds into its flight. (px…vz: the casing as it left the breech, in the world's frame.) */
  const sparkle = (px: number, py: number, pz: number, vx: number, vy: number, vz: number, t: number, size: number) => {
    const slow = Math.exp(-CASING_DRAG * t);
    const coast = (1 - slow) / CASING_DRAG;
    sprite.x = px + vx * coast; sprite.y = py + vy * coast; sprite.z = pz + vz * coast;
    sprite.vx = vx * slow; sprite.vy = vy * slow; sprite.vz = vz * slow;
    sprite.delay = t;
    sprite.life = 0.11;
    sprite.size = size;
    sprite.grow = 2.2;
    sprite.drag = CASING_DRAG;
    sprite.r0 = sprite.r1 = 9; sprite.g0 = sprite.g1 = 7.4; sprite.b0 = sprite.b1 = 4.2;
    sprite.shape = STAR;
    sprite.opacity = 1;
    sprite.seed = rnd();
    sprite.stretch = 0;
    sprite.spin = 5;
    sprite.aux = 0;
    sprite.anchor = WORLD;
    sprite.pierce = 0;
    fx.emit(false, sprite);
  };

  return {
    // ── gatling ──
    gatlingFire(ev) {
      const heat = ev.heat;
      const m = stage.hardpoint(HARDPOINTS.gatling);
      const x = m.x, y = m.y, z = m.z + 0.45;
      copy(nose, stage.axis(0, 0, 1));
      const tint = stage.blend(PAL.tracer, PAL.tracerHot, heat * heat);
      const big = 0.75 + 0.6 * rnd(); // no two flashes alike: that is the flicker

      fx.glint(x, y, z, 1.5 * big, tint, 0.05, 7, SHIP, false);
      fx.glint(x, y, z + 0.5, 2.7 * big, PAL.fireCore, 0.04, 4.5, SHIP, true);
      tongue.color = tint;
      fx.sparks(x, y, z, tongue);
      fx.light(x, y, z + 1, tint, 1.5, 9, 0.07, false);

      // a spent link out of the chin with every round, alternating sides
      const side = rnd() < 0.5 ? -1 : 1;
      const ship = stage.w.ship;
      thrown.x = ship.vel.x + side * (3 + 3 * rnd());
      thrown.y = ship.vel.y - 4 - 3 * rnd();
      thrown.z = -12 - 10 * rnd();
      fx.debris(x, y - 0.2, z - 0.9, 1, 2, 0.12, PAL.brass, 0.75, thrown);

      // hot barrels start to smoke long before they lock
      if (heat > BARREL_SMOKE_FROM && rnd() < (heat - BARREL_SMOKE_FROM) * 1.5) {
        shipDrift(5);
        fx.smoke(x, y, z, wisp);
      }

      stage.rumble(0.16);
      stage.kick(0.03, 0.006);
    },

    overheat() {
      const m = stage.hardpoint(HARDPOINTS.gatling);
      const x = m.x, y = m.y, z = m.z + 0.3;
      copy(nose, stage.axis(0, -0.35, 1));
      shipDrift(9);
      fx.smoke(x, y, z, gout);
      fx.sparks(x, y, z, spatter);
      fx.glint(x, y, z, 2.6, PAL.tracerHot, 0.34, 5, SHIP, false);
      fx.light(x, y, z + 0.5, PAL.tracerHot, 1.6, 10, 0.3, false);
      stage.shake(0.16);
      stage.kick(0.16, -0.05);
    },

    gatlingReady() {
      const m = stage.hardpoint(HARDPOINTS.gatling);
      fx.glint(m.x, m.y, m.z + 0.3, 2, PAL.engineHot, 0.3, 5, SHIP, true);
      fx.wave(m.x, m.y, m.z + 0.3, 1.7, PAL.engine, 0.26, 3, SHIP);
    },

    // ── artillery ──
    artyLaunch() {
      const m = stage.hardpoint(HARDPOINTS.artillery);
      const x = m.x, y = m.y, z = m.z + 0.6;

      // the bloom: a hot heart, an amber swell, a four-point flare
      fx.glint(x, y, z, 2.4, PAL.fireCore, 0.1, 12, SHIP, false);
      fx.glint(x, y, z, 5, PAL.shell, 0.14, 8, SHIP, false);
      fx.glint(x, y, z, 8, PAL.fireCore, 0.075, 5, SHIP, true);
      // fire down the bore, and out of both sides of the muzzle brake
      copy(nose, stage.axis(0, 0, 1));
      fx.sparks(x, y, z, bore);
      copy(aside, stage.axis(1, 0.12, 0.3));
      fx.sparks(x, y, z, brake);
      copy(aside, stage.axis(-1, 0.12, 0.3));
      fx.sparks(x, y, z, brake);
      // the ring off the muzzle, and the smoke the ship is about to fly through
      fx.wave(x, y, z, 5, PAL.shell, 0.15, 2.2, SHIP);
      shipDrift(0);
      fx.smoke(x, y, z + 1.2, gunsmoke);
      fx.light(x, y, z + 1.5, PAL.shell, 3.2, 17, 0.18, false);

      stage.kick(1.3, 0.32, (rnd() - 0.5) * 0.03);
      stage.punch(2.4);
      stage.shake(0.3);
      stage.flash(PAL.shell, 0.04, 0.12);
    },

    shellEject() {
      const b = stage.hardpoint(HARDPOINTS.casing);
      const x = b.x, y = b.y, z = b.z;
      const w = stage.w;
      const out = stage.axis(0.78, 0.6, -0.12);
      const vx = out.x * CASING_SPEED + w.ship.vel.x, vy = out.y * CASING_SPEED + w.ship.vel.y, vz = out.z * CASING_SPEED;
      casings.eject(x, y, z, vx, vy, vz, w.speed);
      // it catches the light as it leaves, and again as it turns over
      sparkle(x, y, z, vx, vy, vz + w.speed, 0, 1.5);
      sparkle(x, y, z, vx, vy, vz + w.speed, 0.21, 1.1);
      sparkle(x, y, z, vx, vy, vz + w.speed, 0.37, 1.4);
      shipDrift(3);
      fx.smoke(x, y, z, breech);
      stage.kick(0.06, 0.02);
    },

    artyImpact(ev) {
      const { x, y, z, radius } = ev;
      const held = stage.onFrigate(z);
      fx.explosion(x, y, z, radius, PAL.fire, stage.velocityAt(x, y, z), held);
      stage.later(0.09, afterburst, x, y, z, radius, held ? 1 : 0, !held);

      const near = stage.near(x, y, z, 30, 240);
      stage.shake(0.2 + 0.62 * near);
      stage.shock(x, y, z, 0.5 + 0.8 * near);
      stage.flash(PAL.fireCore, 0.24 * near * near * near, 0.16); // light on the lens only when it is close: far off, the fireball is its own light
      stage.kick(0.6 * near, 0.12 * near);
    },

    // ── rockets ──
    rocketLaunch(ev) {
      const p = stage.hardpoint(HARDPOINTS.rocketPod, ev.side);
      const x = p.x, y = p.y, z = p.z;
      // off the rail: the clamps let go
      copy(aside, stage.axis(ev.side * 0.5, -0.6, -0.6));
      fx.sparks(x, y, z - 0.5, clamps);
      fx.glint(x, y, z, 1.5, PAL.rocketFlame, 0.09, 4, SHIP, false);
      shipDrift(4);
      fx.smoke(x, y, z - 0.6, railPuff);
      stage.kick(0.22, 0.03, -ev.side * 0.018);
      stage.shake(0.08);

      // …and the motor catches a beat later, where the round will have drifted to
      const T = stage.T;
      const t = T.rocketArmTime;
      const n = stage.axis(0, 0, 1);
      const vx = n.x * T.rocketLaunchSpeed + ev.side * T.rocketKick, vy = n.y * T.rocketLaunchSpeed + T.rocketKick * 0.35, vz = n.z * T.rocketLaunchSpeed;
      const pace = Math.hypot(vx, vy, vz) || 1;
      const run = (pace * t + 0.5 * T.rocketAccel * t * t - 1.1) / pace; // (to the tail, where the nozzle is)
      stage.later(t, ignite, ev.x + vx * run, ev.y + vy * run, ev.z + vz * run);
    },

    rocketImpact(ev) {
      const { x, y, z, radius } = ev;
      const held = stage.onFrigate(z);
      // tighter and hotter than a shell: less fire, more light, and the ring still tells the true radius
      fx.explosion(x, y, z, radius * 0.7, stage.blend(PAL.fire, PAL.fireCore, 0.5), stage.velocityAt(x, y, z), held, radius);
      const anchor = held ? RAIL : WORLD;
      fx.glint(x, y, z, radius * 0.95, PAL.fireCore, 0.11, 6, anchor, true);
      needles.anchor = anchor;
      fx.sparks(x, y, z, needles);

      const near = stage.near(x, y, z, 25, 200);
      stage.shake(0.14 + 0.45 * near);
      stage.shock(x, y, z, 0.35 + 0.6 * near);
      stage.flash(PAL.fireCore, 0.16 * near * near * near, 0.12);
      stage.kick(0.35 * near, 0.06 * near);
    },

    // ── what lasts ──
    frame(view) {
      const w = view.w;
      const dt = view.fxDt;
      casings.frame(dt, w.speed);

      // an overheated gun smoulders until it is cold
      if (w.weapons.overheated && w.ship.alive) {
        smoulder += dt * SMOULDER_RATE * (0.35 + 0.65 * w.weapons.heat);
        if (smoulder >= 1) {
          stage.ctx.shipPoint(HARDPOINTS.gatling, muzzle);
          shipDrift(4);
          while (smoulder >= 1) {
            smoulder -= 1;
            fx.smoke(muzzle.x, muzzle.y, muzzle.z, wisp);
          }
        }
      } else {
        smoulder = 0;
      }
    },

    reset() {
      casings.flush();
      smoulder = 0;
    },

    dispose() {
      casings.dispose();
    },
  };
}
