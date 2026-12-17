// ─────────────────────────────────────────────────────────────────────────────
// loop-frigate.ts — the frigate's continuous voices, all read off w.boss.
//
//   the reactor  a slow throb under everything while it is in the fight
//   the charge   boss.beamCharge as a rising whine: the telegraph you can hear
//                with your eyes on something else
//   the lance    a tearing roar for as long as boss.beamOn, placed where the
//                beam is cutting and louder the closer it comes to the ship —
//                the sound tells you which way to run
//   the vent     steam through the open shutters while the core is exposed and
//                nothing is firing: the window to punish, running out
//
// The moments around these (the relay, the crack, the power-down, the slam of
// the shutters) are one-shots: see cues.ts.
// ─────────────────────────────────────────────────────────────────────────────
import type { Mixer } from "./mixer.ts";
import { createPatch } from "./patch.ts";
import type { Loop } from "./loop-engine.ts";

const REACTOR_HZ = 36.71; // D1
const CHARGE_FROM = 170; // the whine starts here…
const CHARGE_TO = 1500; // …and is here when the lance fires
const BEAM_NEAR = 7; // world units: a beam this close to the ship is at full roar

export function createFrigateLoop(mixer: Mixer): Loop {
  const p = createPatch(mixer);
  const out = p.gain(0);
  out.connect(mixer.sfx);

  // ── the reactor ──
  const reactorLevel = p.gain(0);
  const reactorTone = p.filter("lowpass", 220, 0.7);
  p.osc("sawtooth", REACTOR_HZ).connect(reactorTone);
  p.osc("sine", REACTOR_HZ * 2, 8).connect(reactorTone);
  const pulse = p.gain(0.5);
  const pulseRate = p.osc("sine", 2.2);
  const pulseDepth = p.gain(0.45);
  pulseRate.connect(pulseDepth).connect(pulse.gain);
  reactorTone.connect(pulse).connect(reactorLevel).connect(out);

  // ── the charge ──
  const chargeA = p.osc("sawtooth", CHARGE_FROM);
  const chargeB = p.osc("sawtooth", CHARGE_FROM * 1.503);
  const chargeTone = p.filter("bandpass", CHARGE_FROM * 2, 3);
  const chargeLevel = p.gain(0);
  const chargePan = p.pan(0);
  chargeA.connect(chargeTone);
  chargeB.connect(chargeTone);
  chargeTone.connect(chargeLevel).connect(chargePan).connect(out);

  // ── the lance: noise torn at 47 Hz over a low growl ──
  const beamLevel = p.gain(0);
  const beamPan = p.pan(0);
  const tear = p.gain(0.55);
  const tearDepth = p.gain(0.45);
  p.osc("sawtooth", 47).connect(tearDepth).connect(tear.gain);
  p.noise().connect(p.filter("bandpass", 1300, 0.5)).connect(p.drive(3)).connect(tear).connect(beamLevel);
  const growl = p.filter("lowpass", 520, 1);
  p.osc("sawtooth", 55).connect(growl);
  p.osc("square", 82.6).connect(growl);
  const growlLevel = p.gain(0.5);
  growl.connect(growlLevel).connect(beamLevel);
  beamLevel.connect(beamPan).connect(out);

  // ── the vent ──
  const ventLevel = p.gain(0);
  p.noise().connect(p.filter("bandpass", 5200, 0.8)).connect(ventLevel).connect(out);

  const d = {
    out: p.dial(out.gain),
    reactor: p.dial(reactorLevel.gain), pulse: p.dial(pulseRate.frequency),
    chargeA: p.dial(chargeA.frequency), chargeB: p.dial(chargeB.frequency),
    chargeTone: p.dial(chargeTone.frequency), chargeLevel: p.dial(chargeLevel.gain), chargePan: p.dial(chargePan.pan),
    beamLevel: p.dial(beamLevel.gain), beamPan: p.dial(beamPan.pan),
    vent: p.dial(ventLevel.gain),
  };

  return {
    frame(view) {
      const { w, T } = view;
      const boss = w.boss;
      if (!boss) {
        d.out.to(0, 0.1);
        return;
      }
      d.out.to(T.threatVolume, 0.1);
      const fighting = boss.state === "turrets" || boss.state === "core";
      d.reactor.to(fighting ? 0.16 + 0.1 * boss.shutter : boss.state === "arriving" ? 0.1 : 0, 0.3, 0.02);
      d.pulse.to(2.2 + 3 * boss.shutter, 0.2, 0.02);

      const side = Math.max(-1, Math.min(1, ((boss.beamX - w.ship.pos.x) / 14) * T.audioStereoWidth));

      // the telegraph: only while it is still charging — beamCharge stays at 1 through the cut
      const charge = boss.beamOn ? 0 : boss.beamCharge;
      const hz = CHARGE_FROM * Math.pow(CHARGE_TO / CHARGE_FROM, charge * charge);
      d.chargeA.to(hz, 0.03, 0.002);
      d.chargeB.to(hz * 1.503, 0.03, 0.002);
      d.chargeTone.to(hz * 2, 0.03, 0.002);
      d.chargeLevel.to(charge > 0 ? 0.05 + 0.2 * charge : 0, charge > 0 ? 0.05 : 0.015, 0.02);
      d.chargePan.to(side * 0.6, 0.05, 0.02);

      // the cut
      const away = Math.hypot(boss.beamX - w.ship.pos.x, boss.beamY - w.ship.pos.y);
      const close = 1 / (1 + (away / BEAM_NEAR) * (away / BEAM_NEAR));
      d.beamLevel.to(boss.beamOn ? 0.22 + 0.55 * close : 0, boss.beamOn ? 0.04 : 0.03, 0.02);
      d.beamPan.to(side, 0.04, 0.02);

      // the window
      const venting = boss.state === "core" && boss.beat === "venting";
      const left = venting ? 1 - Math.min(1, boss.beatT / Math.max(0.1, T.bossVentTime)) : 0;
      d.vent.to(venting ? 0.05 + 0.12 * left : 0, 0.15, 0.03);
    },
    dispose() {
      p.dispose();
    },
  };
}
