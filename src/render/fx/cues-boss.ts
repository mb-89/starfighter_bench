// cues-boss.ts — the frigate: its entrance, its lance, its wounds, its end.
//
// It is the one enemy with a stage presence, so everything it does is announced:
//   WARNING  a point of light far up the rail, pulsing, larger each time:
//            something is coming, and that is where
//   ARRIVAL  it drops out of its jump in a flash that fills the lens
//   LANCE    light falls INTO the aperture while it charges (the thread that
//            finds you is projectiles.ts); the discharge kicks the camera, and
//            for as long as the beam burns the air beside it spits and the
//            airframe hums — harder the closer the beam is to you
//   VENTING  hot gas boiling out round the rim of the open aperture, in the
//            lance's own colour: the eye is open, and this is the window to punish it
//   WOUNDS   a turret you killed leaves a stump that burns for the rest of the fight
//   THE END  the blasts that walk the dying hull are cues-combat.ts (they are
//            `blast` events); here is what they lead up to — a whiteout, a chain
//            of detonations down the hull, a ring across the whole sky, pieces
//            of it coming past you, and a rumble that takes its time
//   ESCAPE   if you could not crack it: the jump again, going away — a blink on
//            the lens this time, not a whiteout
//
// What lasts (motes, crackle, gas, stumps) is read off the world every frame, so
// it is there again after a rewind or a rebuilt renderer.
import type { Boss, Vec3, World } from "../../world.ts";
import { PAL } from "../../palette.ts";
import { FRIGATE } from "../../frigate-layout.ts";
import type { BurstPlus } from "../fx.ts";
import { RAIL } from "./sprites.ts";
import type { Cue, Stage, Sustained } from "./stage.ts";

export interface BossCues extends Sustained {
  bossWarning: Cue<"bossWarning">;
  bossArrive: Cue<"bossArrive">;
  bossCharge: Cue<"bossCharge">;
  bossBeam: Cue<"bossBeam">;
  bossBeamEnd: Cue<"bossBeamEnd">;
  bossDeath: Cue<"bossDeath">;
  bossEscape: Cue<"bossEscape">;
}

const JUMP_HEIGHT = 26; // it drops out of its jump this far above the rail (as systems/boss.ts has it)
const WARNING_PULSES = 5; // beacon pulses between the warning and the arrival
const WARNING_EVERY = 0.58;
const MOTES = 70; // per second into the aperture at full charge
const CRACKLE = 80; // sparks per second off the live beam
const GAS = 34; // licks of hot gas per second out of the aperture just after the cut-off
const STUMP_FIRE = 7; // flames per second off each dead turret
const BLEED = 60; // sparks per second out of the breached core
const FINALE = 2.6; // seconds the rumble takes to die away after the hull goes
const HOT_GAS = 0xffb7cf; // the steam off it: the lance's colour, cooling
const TAU = Math.PI * 2;

export function bossCues(stage: Stage): BossCues {
  const { fx, rnd } = stage;

  const last: Vec3 = { x: 0, y: JUMP_HEIGHT, z: 0 }; // the bow, when we last saw it…
  const drift: Vec3 = { x: 0, y: 0, z: 0 }; // …and how the hull was moving
  const plume: Vec3 = { x: 0, y: 0, z: 0 };
  const TOWARD_YOU: Vec3 = { x: 0, y: 0, z: -1 };
  let motes = 0, crackle = 0, gas = 0, stumps = 0, bleed = 0, glow = 0;
  let finale = 0;

  // ── recipes (things on the hull are a hundred and fifty units away: they are built big) ──
  const gathering: BurstPlus = { count: 1, speed: 50, jitter: 0.3, dir: TOWARD_YOU, cone: 1.35, life: 0.42, size: 1.5, grow: 0.3, color: PAL.core, fade: PAL.fireCore, glow: 7, spread: 20, inward: true, stretch: 0.13, inherit: drift, anchor: RAIL, pierce: 0.6 };
  const discharge: BurstPlus = { count: 46, speed: 150, jitter: 0.75, dir: TOWARD_YOU, cone: 0.55, life: 0.42, size: 0.7, grow: 0.3, color: PAL.fireCore, fade: PAL.beam, glow: 9, drag: 1.6, stretch: 0.06, inherit: drift, anchor: RAIL, pierce: 0.5 };
  const spit: BurstPlus = { count: 1, speed: 30, jitter: 0.6, life: 0.24, size: 0.22, grow: 0.3, color: PAL.fireCore, fade: PAL.beam, glow: 8, drag: 2, stretch: 0.05, anchor: RAIL };
  const steam: BurstPlus = { count: 1, speed: 20, jitter: 0.6, dir: TOWARD_YOU, cone: 1.15, life: 1.2, size: 3, grow: 3, color: HOT_GAS, fade: stage.blend(HOT_GAS, PAL.smoke, 0.5), opacity: 0.7, fadeIn: 0.1, drag: 1.7, spread: 3.5, inherit: drift, anchor: RAIL };
  const drips: BurstPlus = { count: 1, speed: 34, jitter: 0.7, dir: TOWARD_YOU, cone: 1.2, life: 0.55, size: 0.6, grow: 0.3, color: PAL.fireCore, fade: PAL.core, glow: 8, drag: 1.4, stretch: 0.06, inherit: drift, anchor: RAIL, pierce: 0.4 };
  const stumpSmoke: BurstPlus = { count: 1, speed: 2.5, jitter: 0.6, life: 1.6, size: 2.6, grow: 3, color: PAL.fireDeep, fade: PAL.smoke, opacity: 0.6, fadeIn: 0.12, drag: 0.8, spread: 1.2, inherit: plume, anchor: RAIL };
  const stumpSparks: BurstPlus = { count: 2, speed: 22, jitter: 0.7, dir: TOWARD_YOU, cone: 1.3, life: 0.6, size: 0.5, grow: 0.3, color: PAL.fireCore, fade: PAL.fire, glow: 8, drag: 1.2, stretch: 0.06, inherit: drift, anchor: RAIL, pierce: 0.3 };
  const bleeding: BurstPlus = { count: 1, speed: 70, jitter: 0.7, dir: TOWARD_YOU, cone: 1.2, life: 0.6, size: 0.65, grow: 0.3, color: PAL.fireCore, fade: PAL.core, glow: 9, drag: 1.2, stretch: 0.06, inherit: drift, anchor: RAIL, pierce: 0.5 };
  // a jump (or a reactor) throws light right across the sky: thin rays, not one fat flare
  const rays: BurstPlus = { count: 22, speed: 1400, jitter: 0.6, life: 0.55, size: 3.6, grow: 0.3, color: PAL.fireCore, fade: PAL.enemyGlow, glow: 6, drag: 3.2, stretch: 0.16, anchor: RAIL, pierce: 1 };
  const burstOfRays = (x: number, y: number, z: number, speed: number, size: number, glow: number, fade: number) => {
    rays.speed = speed;
    rays.size = size;
    rays.glow = glow;
    rays.fade = fade;
    fx.sparks(x, y, z, rays);
  };

  /** One lick of the hot gas that boils out round the rim of the open aperture (the core itself stays in plain sight). */
  const ventGas = (x: number, y: number, z: number) => {
    const a = rnd() * TAU, cx = Math.cos(a), cy = Math.sin(a);
    const rim = FRIGATE.coreRadius * (0.55 + 0.5 * rnd());
    const out = 4 + 8 * rnd();
    plume.x = drift.x + cx * out; plume.y = drift.y + cy * out + 2; plume.z = drift.z - 8 - 16 * rnd();
    fx.flame(x + cx * rim, y + cy * rim, z - 1, 2.2 + 2.4 * rnd(), PAL.core, 0.4 + 0.4 * rnd(), RAIL, plume);
  };
  const storm: BurstPlus = { count: 150, speed: 150, jitter: 0.85, life: 1.5, size: 0.8, grow: 0.3, color: PAL.fireCore, fade: PAL.core, glow: 9, drag: 0.5, stretch: 0.07, inherit: drift, anchor: RAIL, pierce: 0.5 };

  /** One more of the detonations that run down the hull as it goes. */
  const detonation = stage.beat((x, y, z, power) => {
    fx.explosion(x, y, z, power, rnd() < 0.5 ? PAL.core : PAL.fire, drift, true);
    fx.debris(x, y, z, 7, 46, 0.9, PAL.enemyPlate, 3.4, drift);
    stage.shake(0.3);
    stage.shock(x, y, z, 0.45);
  });

  /** The second wind of the finale: the reactor itself, a moment after the hull. */
  const reactor = stage.beat((x, y, z) => {
    burstOfRays(x, y, z, 520, 1.3, 4.5, PAL.core);
    fx.glint(x, y, z, 90, 0xffffff, 0.4, 9, RAIL, false, drift, 0, 0.9);
    fx.glint(x, y, z, 150, PAL.core, 0.9, 3, RAIL, false, drift, 0, 0.8);
    fx.wave(x, y, z, 320, PAL.core, 1.5, 3, RAIL, drift, 0, 0.9);
    stage.flash(PAL.fireCore, 0.3, 0.4);
    stage.shock(x, y, z, 1.4);
    stage.shake(0.6);
  });

  const see = (boss: Boss, hz: number) => {
    last.x = boss.pos.x; last.y = boss.pos.y; last.z = boss.pos.z;
    drift.x = (boss.pos.x - boss.prev.x) * hz;
    drift.y = (boss.pos.y - boss.prev.y) * hz;
    drift.z = (boss.pos.z - boss.prev.z) * hz;
  };

  const standing = (w: World, id: number): boolean => {
    for (const e of w.enemies) if (e.id === id) return e.alive;
    return false;
  };

  return {
    bossWarning() {
      // a beacon where it will drop in: each pulse larger than the last
      const z = stage.T.bossJumpZ;
      for (let i = 0; i < WARNING_PULSES; i++) {
        const k = i / (WARNING_PULSES - 1);
        fx.glint(0, JUMP_HEIGHT, z, 16 + 44 * k, PAL.enemyGlow, 0.42, 3 + 3 * k, RAIL, true, undefined, i * WARNING_EVERY, 1);
        fx.wave(0, JUMP_HEIGHT, z, 22 + 60 * k, PAL.enemyGlow2, 0.5, 1.5 + 1.5 * k, RAIL, undefined, i * WARNING_EVERY, 1);
      }
    },

    bossArrive() {
      const boss = stage.w.boss;
      const x = boss ? boss.pos.x : 0, y = boss ? boss.pos.y : JUMP_HEIGHT, z = boss ? boss.pos.z : stage.T.bossJumpZ;
      // the jump flash: a star across the whole sky, a white heart, rings running out of it
      burstOfRays(x, y, z, 1400, 3.6, 6, PAL.enemyGlow);
      fx.glint(x, y, z, 150, PAL.fireCore, 0.4, 3, RAIL, true, undefined, 0, 1);
      fx.glint(x, y, z, 170, PAL.enemyGlow, 0.9, 3, RAIL, false, undefined, 0, 1);
      fx.glint(x, y, z, 70, 0xffffff, 0.35, 10, RAIL, false, undefined, 0, 1);
      fx.wave(x, y, z, 170, PAL.enemyGlow, 0.8, 4, RAIL, undefined, 0, 1);
      fx.wave(x, y, z, 300, PAL.enemyGlow2, 1.4, 2.5, RAIL, undefined, 0.12, 1);
      stage.flash(0xffffff, 0.6, 0.4);
      stage.flash(PAL.enemyGlow, 0.12, 0.9);
      stage.shock(x, y, z, 1.3);
      stage.shake(0.5);
      stage.punch(-3.6);
      stage.kick(0.5, 0.1);
    },

    bossCharge() {
      const boss = stage.w.boss;
      if (!boss) return;
      fx.glint(boss.pos.x, boss.pos.y, boss.pos.z, 12, PAL.core, 0.3, 5, RAIL, true, drift, 0, 0.6);
      stage.shake(0.07);
    },

    bossBeam() {
      const boss = stage.w.boss;
      if (!boss) return;
      const x = boss.pos.x, y = boss.pos.y, z = boss.pos.z;
      fx.glint(x, y, z, 70, PAL.fireCore, 0.22, 6, RAIL, true, drift, 0, 0.7);
      fx.glint(x, y, z, 40, PAL.beam, 0.34, 5, RAIL, false, drift, 0, 0.7);
      fx.wave(x, y, z, 34, PAL.beam, 0.4, 4, RAIL, drift, 0, 0.6);
      fx.sparks(x, y, z, discharge);
      stage.flash(PAL.beam, 0.2, 0.24);
      stage.shake(0.42);
      stage.shock(x, y, z, 0.8);
      stage.punch(2.4);
      stage.kick(0.45, 0.06);
    },

    bossBeamEnd() {
      const boss = stage.w.boss;
      if (!boss) return;
      // cut off: the aperture gasps
      fx.glint(boss.pos.x, boss.pos.y, boss.pos.z, 22, PAL.beam, 0.3, 4, RAIL, false, drift, 0, 0.5);
      for (let i = 0; i < 10; i++) ventGas(boss.pos.x, boss.pos.y, boss.pos.z);
      steam.count = 8;
      fx.smoke(boss.pos.x, boss.pos.y, boss.pos.z - 1, steam);
      steam.count = 1;
      stage.shake(0.1);
    },

    bossDeath(ev) {
      const { x, y, z } = ev;
      const F = FRIGATE;
      // the hull goes: fire first, the reactor a moment after, and the detonations running aft
      fx.explosion(x, y, z, 34, PAL.core, drift, true);
      burstOfRays(x, y, z, 620, 1.5, 4.5, PAL.fire);
      fx.glint(x, y, z, 110, 0xffffff, 0.3, 10, RAIL, false, drift, 0, 1);
      fx.wave(x, y, z, 210, PAL.fireCore, 0.9, 4, RAIL, drift, 0, 0.9);
      fx.sparks(x, y, z, storm);
      fx.debris(x, y, z, 46, 80, 1.5, PAL.enemyPlate, 4.2, drift);
      fx.debris(x, y, z, 24, 60, 1.1, PAL.enemyHull, 4.2, drift);
      stage.later(0.28, reactor, x + drift.x * 0.28, y + drift.y * 0.28, z + drift.z * 0.28);
      const bowX = x - F.core.x, bowY = y - F.core.y, bowZ = z - F.core.z;
      for (let i = 0; i < 7; i++) {
        const t = 0.07 + i * 0.12;
        stage.later(
          t, detonation,
          bowX + (rnd() * 2 - 1) * F.halfWidth * 0.8 + drift.x * t,
          bowY + (rnd() * 2 - 1) * F.halfHeight * 0.8 + drift.y * t,
          bowZ + (0.1 + 0.11 * i) * F.length * 0.5 + drift.z * t,
          13 + 9 * rnd(),
        );
      }
      stage.flash(0xffffff, 1, 0.45);
      stage.flash(PAL.core, 0.14, 1.6);
      stage.shock(x, y, z, 1.5);
      stage.shake(1);
      stage.punch(6);
      stage.kick(1.5, 0.3);
      finale = FINALE;
    },

    bossEscape() {
      // gone the way it came
      burstOfRays(last.x, last.y, last.z, 1400, 3.6, 6, PAL.enemyGlow2);
      fx.glint(last.x, last.y, last.z, 50, 0xffffff, 0.3, 9, RAIL, false, undefined, 0, 1);
      fx.glint(last.x, last.y, last.z, 110, PAL.enemyGlow2, 0.7, 3, RAIL, false, undefined, 0, 1);
      fx.wave(last.x, last.y, last.z, 200, PAL.enemyGlow2, 1, 2.5, RAIL, undefined, 0, 1);
      stage.flash(PAL.enemyGlow2, 0.12, 0.3);
      stage.shake(0.22);
    },

    // ── what lasts ──
    frame(view) {
      const w = view.w;
      const dt = view.fxDt;

      if (finale > 0) {
        finale = Math.max(0, finale - dt);
        const k = finale / FINALE;
        stage.rumble(0.75 * k * k);
      }

      const boss = w.boss;
      if (!boss) {
        motes = crackle = gas = stumps = bleed = glow = 0;
        return;
      }
      see(boss, view.simHz);
      const x = boss.pos.x, y = boss.pos.y, z = boss.pos.z;
      const F = FRIGATE;

      // the mass of it arriving is felt before it is in range
      if (boss.state === "arriving") {
        const u = Math.min(1, boss.stateT / Math.max(0.1, view.T.bossArriveTime));
        stage.rumble(0.34 * (1 - u));
      }

      // charging: light falls into the aperture, faster as the charge builds
      if (!boss.beamOn && boss.beamCharge > 0) {
        const k = boss.beamCharge;
        motes += dt * MOTES * (0.25 + 0.75 * k);
        gathering.spread = 14 + 14 * k;
        gathering.speed = gathering.spread / 0.42;
        while (motes >= 1) {
          motes -= 1;
          fx.sparks(x, y, z, gathering);
        }
        stage.rumble(0.16 * k * k);
      } else {
        motes = 0;
      }

      // firing: the air beside the beam spits, and the closer it passes the harder the airframe hums
      if (boss.beamOn) {
        const ship = w.ship.pos;
        const miss = Math.hypot(boss.beamX - ship.x, boss.beamY - ship.y);
        const close = 1 - Math.min(1, Math.max(0, (miss - 5) / 30));
        stage.rumble(0.24 + 0.42 * close * close);
        crackle += dt * CRACKLE;
        while (crackle >= 1) {
          crackle -= 1;
          // somewhere along the stretch of beam around the ship's plane
          const along = (rnd() * 46 - 8) / Math.max(1, z);
          const bx = boss.beamX + (x - boss.beamX) * along, by = boss.beamY + (y - boss.beamY) * along;
          fx.sparks(bx, by, z * along, spit);
        }
        glow += dt;
        if (glow >= 0.06) {
          glow = 0;
          fx.light(boss.beamX, boss.beamY, 2, PAL.beam, 2.6, 30, 0.14, false);
        }
      } else {
        crackle = glow = 0;
      }

      // venting: what the lance left in the aperture boils out, less and less, for as long as the eye stays open
      if (boss.state === "core" && boss.beat === "venting") {
        const left = Math.max(0, 1 - boss.beatT / Math.max(0.1, view.T.bossVentTime));
        gas += dt * GAS * (0.25 + 0.75 * left);
        while (gas >= 1) {
          gas -= 1;
          ventGas(x, y, z);
          if (rnd() < 0.5) fx.smoke(x, y, z - 1, steam);
          if (rnd() < 0.4) fx.sparks(x, y, z - 1, drips);
        }
      } else {
        gas = 0;
      }

      // wounds: every turret you killed is a stump that burns on
      stumps += dt * STUMP_FIRE;
      const lit = Math.floor(stumps);
      stumps -= lit;
      if (lit > 0 && boss.state !== "arriving") {
        for (let i = 0; i < boss.turretIds.length && i < F.turrets.length; i++) {
          if (standing(w, boss.turretIds[i])) continue;
          const m = F.turrets[i];
          const tx = x + m.x, ty = y + m.y, tz = z + m.z;
          for (let n = 0; n < lit; n++) {
            plume.x = drift.x + (rnd() - 0.5) * 3; plume.y = drift.y + 3 + 4 * rnd(); plume.z = drift.z - 2 - 5 * rnd();
            fx.flame(tx + (rnd() - 0.5) * 3, ty + (rnd() - 0.5) * 2.4, tz - 1 - 2 * rnd(), 2.6 + 2 * rnd(), PAL.fire, 0.42 + 0.3 * rnd(), RAIL, plume);
            if (rnd() < 0.55) fx.smoke(tx, ty + 1, tz - 1, stumpSmoke);
            if (rnd() < 0.12) fx.sparks(tx, ty, tz - 1, stumpSparks);
          }
        }
      }

      // dying: the breached core bleeds light, and the whole thing shakes itself apart
      if (boss.state === "dying") {
        const failing = Math.min(1, boss.stateT / Math.max(0.1, view.T.bossDeathTime));
        stage.rumble(0.3 + 0.4 * failing);
        bleed += dt * BLEED * (0.4 + 0.6 * failing);
        while (bleed >= 1) {
          bleed -= 1;
          fx.sparks(x + F.core.x, y + F.core.y, z + F.core.z - 3, bleeding);
        }
      } else {
        bleed = 0;
      }
    },

    reset() {
      motes = crackle = gas = stumps = bleed = glow = 0;
      finale = 0;
      drift.x = drift.y = drift.z = 0;
    },
  };
}
