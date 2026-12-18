// ─────────────────────────────────────────────────────────────────────────────
// loop-gatling.ts — the gatling: a motor, a hammer, and a temper.
//
//   the motor   a whine that climbs with weapons.gatlingSpool: you hear the gun
//               wind up before the first round and wind down after the last
//   the hammer  one grain per round the sim fires. The news reaches us a frame
//               at a time, which would turn 26 rounds a second into the frame
//               rate's stutter — so each round is put back on the audio clock
//               where the SIM fired it (the barrel's phase says how long ago).
//               The rhythm is the gun's, at any frame rate and any time scale:
//               never stacked, never queued far ahead, and silent on a stopped tape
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
const ROUNDS_A_FRAME = 8; // the most rounds one frame may bring; past that it is a stall, and nobody misses them
const QUEUE_LIMIT = 0.05; // seconds: a round that could only land later than this is dropped, not queued
const NEW_BURST = 2.5; // round-times of quiet after which the next round starts a rhythm of its own
const HAND_BUILT = 0.08; // how far (in round-times) a round may wander off the beat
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
  const tail: Shot = {};
  const extra: Shot = {};
  const heats = new Float32Array(ROUNDS_A_FRAME); // the rounds this frame brought, oldest first
  let brought = 0;
  let beatSim = -Infinity, beatWhen = 0; // the newest round on the beat: when the sim fired it, and where that sits on the audio clock
  let lastGrain = -Infinity; // audio time of the newest grain
  let rounds = 0; // rounds in the burst so far
  let lastSpool = 0;
  let coolAt = 0, dryAt = 0; // sim times of the next cooling tick and the next dry click
  let lastHeat = 0;
  let dice = 0x51ed270b;
  const chance = () => {
    dice = (Math.imul(dice, 1664525) + 1013904223) | 0;
    return (dice >>> 8) / 16777216;
  };

  return {
    shot(heat) {
      if (brought < ROUNDS_A_FRAME) heats[brought++] = heat;
    },

    frame(view) {
      const { w, T } = view;
      const g = w.weapons;
      if (view.time.paused) {
        brought = 0; // the tape is stopped: what the . key steps through is caught up with on resume, not played
        return;
      }
      const now = ctx.currentTime;
      const spool = g.gatlingSpool, heat = g.heat;

      // the hammer: every round this frame brought, put where the sim fired it. weapons.ts keeps the
      // barrel's phase in gatlingCd — it tells how long ago the newest round left, and the ones before
      // it left a round-time apart.
      const speed = Math.max(0.05, mixer.speed);
      const full = Math.max(1, T.gatlingFireRate);
      const rate = full * Math.max(0.03, spool); // rounds per sim-second right now
      const interval = 1 / (full * Math.max(0.25, spool) * speed); // seconds between rounds, on the wall clock
      const frameSpan = Math.max(view.fxDt, 1 / view.simHz); // no round of this frame is older than the frame
      const limit = Math.max(QUEUE_LIMIT, 1.5 / (view.simHz * speed)); // (in slow motion one sim step is a long time)
      for (let i = 0; i < brought; i++) {
        const fired = w.time - Math.min(frameSpan, (brought - i - g.gatlingCd) / rate);
        let slot = beatWhen + (fired - beatSim) / speed;
        // a new burst, a late frame, a beat gone stale (a stall, a change of speed): take the rhythm up again from now
        if (fired - beatSim > NEW_BURST / full || slot < now || slot > now + limit) slot = now;
        slot = Math.max(slot, lastGrain + 0.5 * interval); // never stacked on the round before
        beatSim = fired;
        beatWhen = slot;
        if (slot > now + limit) continue; // a pile-up: there is nowhere to put it
        grain.when = slot + interval * HAND_BUILT * chance(); // a hand-built gun: no two gaps quite alike
        grain.rate = 1 + HEAT_PITCH * heats[i];
        grain.gain = 0.88 + 0.2 * chance();
        grain.pan = 0.08 * (chance() - 0.5);
        if (!voices.play("gatling", grain)) continue;
        lastGrain = slot;
        rounds++;
      }
      brought = 0;

      // the barrels have begun to slow: the burst is over. They clatter to a stop where the next round would have been
      if (rounds > 0 && spool < lastSpool) {
        if (rounds >= BURST_FOR_TAIL) {
          tail.when = lastGrain + interval;
          tail.gain = Math.min(1, 0.5 + rounds / 24);
          voices.play("gatlingTail", tail);
        }
        rounds = 0;
      }
      lastSpool = spool;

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
      brought = 0;
      rounds = 0;
      beatSim = -Infinity;
      lastSpool = view.w.weapons.gatlingSpool;
      lastHeat = view.w.weapons.heat;
      coolAt = dryAt = view.simTime;
    },

    dispose() {
      p.dispose();
    },
  };
}
