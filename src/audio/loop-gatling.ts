// ─────────────────────────────────────────────────────────────────────────────
// loop-gatling.ts — the gatling: a motor, a hammer, and a temper.
//
//   the motor   a whine that climbs with weapons.gatlingSpool: you hear the gun
//               wind up before the first round and wind down after the last
//   the hammer  one grain per round the sim fires. Events reach us a frame at a
//               time, which would turn 26 rounds a second into a stutter, so
//               the grains are laid on the audio clock a firing interval apart —
//               never early, never stacked, and never queued into the future
//   the temper  heat pushes the pitch up and brings in a strained metallic
//               scream; let go of a hot gun and it ticks as it cools; hold the
//               trigger on an overheated one and all you get is the dry click
// ─────────────────────────────────────────────────────────────────────────────
import type { FrameView } from "../loop.ts";
import type { Mixer } from "./mixer.ts";
import type { Voices, Shot } from "./voices.ts";
import { createPatch } from "./patch.ts";

const MOTOR_HZ = 96; // the whine at a standstill…
const MOTOR_CLIMB = 540; // …and how far it climbs at full spool
const HEAT_PITCH = 0.14; // how much sharper a red-hot gun fires
const QUEUE_LIMIT = 0.05; // seconds: a round that would land later than this is dropped, not queued
const BURST_FOR_TAIL = 3; // rounds before letting go earns the spin-down clatter
const DRY_EVERY = 0.24; // sim-seconds between dry clicks on a dead gun

export interface Gatling {
  /** One round left the barrels. `heat` 0..1 as the sim reported it. */
  shot(heat: number): void;
  frame(view: FrameView): void;
  /** Catch up with the world without a sound (new world, skipped frames). */
  sync(view: FrameView): void;
  dispose(): void;
}

export function createGatling(mixer: Mixer, voices: Voices): Gatling {
  const p = createPatch(mixer);
  const ctx = p.ctx;
  const out = p.gain(0);
  out.connect(mixer.sfx);

  // ── the motor ──
  const whine = p.osc("sawtooth", MOTOR_HZ);
  const gear = p.osc("square", MOTOR_HZ * 1.5, 11);
  const motorTone = p.filter("bandpass", MOTOR_HZ * 3, 2.2);
  const motorLevel = p.gain(0);
  const gearLevel = p.gain(0.4);
  whine.connect(motorTone);
  gear.connect(gearLevel).connect(motorTone);
  motorTone.connect(motorLevel).connect(out);

  // ── the strain: two narrow resonances that only a hot gun excites ──
  const strainLevel = p.gain(0);
  const strain = [p.filter("bandpass", 3400, 16), p.filter("bandpass", 5000, 16)];
  const hiss = p.noise();
  for (const band of strain) hiss.connect(band).connect(strainLevel);
  strainLevel.connect(out);

  const d = {
    out: p.dial(out.gain),
    whine: p.dial(whine.frequency), gear: p.dial(gear.frequency),
    motorTone: p.dial(motorTone.frequency), motorLevel: p.dial(motorLevel.gain),
    strainLevel: p.dial(strainLevel.gain),
    strainA: p.dial(strain[0].frequency), strainB: p.dial(strain[1].frequency),
  };

  const grain: Shot = {};
  const extra: Shot = {};
  let interval = 1 / 26; // seconds between rounds right now, on the wall clock
  let lastGrain = 0; // audio time of the newest grain
  let rounds = 0; // rounds in the burst so far
  let lastShot = 0;
  let coolAt = 0, dryAt = 0; // sim times of the next cooling tick and the next dry click
  let lastHeat = 0;
  let dice = 0x51ed270b;
  const chance = () => {
    dice = (Math.imul(dice, 1664525) + 1013904223) | 0;
    return (dice >>> 8) / 16777216;
  };

  return {
    shot(heat) {
      const now = ctx.currentTime;
      let when = Math.max(now, lastGrain + interval * 0.92);
      if (when - now > QUEUE_LIMIT) return;
      when += interval * 0.08 * chance(); // a hand-built gun: no two gaps quite alike
      grain.when = when;
      grain.rate = 1 + HEAT_PITCH * heat;
      grain.gain = 0.88 + 0.2 * chance();
      grain.pan = 0.08 * (chance() - 0.5);
      if (!voices.play("gatling", grain)) return;
      lastGrain = when;
      lastShot = now;
      rounds++;
    },

    frame(view) {
      const { w, T } = view;
      const g = w.weapons;
      const now = ctx.currentTime;
      const spool = g.gatlingSpool, heat = g.heat;
      interval = 1 / (Math.max(1, T.gatlingFireRate) * Math.max(0.25, spool) * Math.max(0.05, mixer.speed));

      // the burst is over: let the barrels clatter to a stop
      if (rounds > 0 && now - lastShot > Math.max(0.09, interval * 2.4)) {
        if (rounds >= BURST_FOR_TAIL) {
          extra.gain = Math.min(1, 0.5 + rounds / 24);
          extra.rate = 1;
          voices.play("gatlingTail", extra);
        }
        rounds = 0;
      }

      // the motor and the strain follow the gun
      const hz = (MOTOR_HZ + MOTOR_CLIMB * Math.pow(spool, 1.4)) * (1 + 0.1 * heat);
      const strained = Math.max(0, (heat - 0.45) / 0.55);
      d.out.to(T.weaponVolume, 0.05);
      d.whine.to(hz, 0.02, 0.002);
      d.gear.to(hz * 1.5, 0.02, 0.002);
      d.motorTone.to(hz * 3, 0.02, 0.002);
      d.motorLevel.to(0.11 * Math.sqrt(spool), 0.03, 0.02);
      d.strainLevel.to(0.5 * strained * strained * spool, 0.05, 0.02);
      d.strainA.to(3400 + 1500 * heat, 0.1, 0.01);
      d.strainB.to(5000 + 2300 * heat, 0.1, 0.01);

      // a hot gun left alone ticks as it cools: the hotter, the busier
      const cooling = heat < lastHeat && heat > 0.15;
      lastHeat = heat;
      if (cooling && view.simTime >= coolAt) {
        extra.gain = 0.4 + heat;
        extra.rate = 0.8 + 0.5 * chance();
        voices.play("coolTick", extra);
        coolAt = view.simTime + (0.07 + 0.45 * (1 - heat)) * (0.5 + chance());
      }

      // the trigger held on an overheated gun
      if (g.overheated && view.input.gatlingHeld && w.ship.alive && view.simTime >= dryAt) {
        extra.gain = 1;
        extra.rate = 0.96 + 0.08 * chance();
        voices.play("gatlingDry", extra);
        dryAt = view.simTime + DRY_EVERY;
      }
    },

    sync(view) {
      rounds = 0;
      lastHeat = view.w.weapons.heat;
      coolAt = dryAt = view.simTime;
    },

    dispose() {
      p.dispose();
    },
  };
}
