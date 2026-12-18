// ─────────────────────────────────────────────────────────────────────────────
// loop-engine.ts — the engine: the one sound that never stops.
//
// It is a drone on D, the note the whole cockpit is tuned to. Boost carries it
// up a fifth to A, the brake drops it a third to B flat: the throttle is heard
// as harmony against the score, not just as "louder". Around the drone sit a
// turbine whistle, the roar and the wind that boost opens up, and the sputter
// of the retros when you stand on the brake.
//
// Steered from the world once a frame; it keeps no clock and no memory, so a
// rebuilt rig picks the note up wherever the ship happens to be.
// ─────────────────────────────────────────────────────────────────────────────
import type { FrameView } from "../loop.ts";
import type { Mixer } from "./mixer.ts";
import { createPatch } from "./patch.ts";

const DRONE_HZ = 73.42; // D2 at cruise
const BOOST_SEMITONES = 7; // full boost: up a fifth
const BRAKE_SEMITONES = -4; // full brake: down a major third
const LEVEL = 0.15; // a bed: at cruise it stays under the limiter's knee, so the guns are what the limiter hears

/** A continuous sound: follow the world every frame, and stop for good when told to. */
export interface Loop {
  frame(view: FrameView): void;
  dispose(): void;
}

const unit = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

export function createEngine(mixer: Mixer): Loop {
  const p = createPatch(mixer);
  const out = p.gain(0);
  out.connect(mixer.sfx);

  // ── the drone: two saws a few cents apart (they beat, slowly), and a sine an octave under ──
  const body = p.filter("lowpass", 420, 1.2);
  const bodyLevel = p.gain(0.5);
  body.connect(bodyLevel).connect(out);
  const sawA = p.osc("sawtooth", DRONE_HZ, -6);
  const sawB = p.osc("sawtooth", DRONE_HZ, 7);
  sawA.connect(body);
  sawB.connect(body);
  const sub = p.osc("sine", DRONE_HZ / 2);
  const subLevel = p.gain(1.2);
  sub.connect(subLevel).connect(bodyLevel);
  // it wanders a little, and it throbs: an engine, not a test tone
  const drift = p.gain(9);
  p.osc("sine", 0.19).connect(drift);
  drift.connect(sawA.detune);
  drift.connect(sawB.detune);
  const throb = p.gain(0.07);
  p.osc("sine", 5.3).connect(throb).connect(bodyLevel.gain);

  // ── the turbine: a whistle three octaves up that follows the drone ──
  const whistle = p.filter("bandpass", DRONE_HZ * 8, 9);
  const whistleLevel = p.gain(0.05);
  p.noise().connect(whistle).connect(whistleLevel).connect(out);

  // ── boost: the roar… ──
  const roarTone = p.filter("lowpass", 500, 0.8);
  const roarLevel = p.gain(0);
  p.noise().connect(roarTone).connect(p.drive(3)).connect(roarLevel).connect(out);

  // ── …and the wind, one stream past each ear ──
  const windTone = [p.filter("bandpass", 1100, 0.7), p.filter("bandpass", 1300, 0.7)];
  const windLevel = [p.gain(0), p.gain(0)];
  for (let side = 0; side < 2; side++) {
    p.noise().connect(windTone[side]).connect(windLevel[side]).connect(p.pan(side === 0 ? -0.8 : 0.8)).connect(out);
  }

  // ── brake: the retros, sputtering ──
  const retroChop = p.gain(0.5);
  const chopDepth = p.gain(0.5);
  p.osc("sawtooth", 31).connect(chopDepth).connect(retroChop.gain);
  const retroLevel = p.gain(0);
  p.noise().connect(p.filter("bandpass", 2600, 2.5)).connect(retroChop).connect(retroLevel).connect(out);

  const d = {
    out: p.dial(out.gain),
    sawA: p.dial(sawA.frequency), sawB: p.dial(sawB.frequency), sub: p.dial(sub.frequency),
    body: p.dial(body.frequency), bodyLevel: p.dial(bodyLevel.gain),
    whistle: p.dial(whistle.frequency), whistleLevel: p.dial(whistleLevel.gain),
    roarTone: p.dial(roarTone.frequency), roarLevel: p.dial(roarLevel.gain),
    windL: p.dial(windLevel[0].gain), windR: p.dial(windLevel[1].gain),
    windToneL: p.dial(windTone[0].frequency), windToneR: p.dial(windTone[1].frequency),
    retro: p.dial(retroLevel.gain),
  };

  return {
    frame(view) {
      const { w, T } = view;
      const ship = w.ship;
      const boost = unit((w.speed - T.cruiseSpeed) / Math.max(1, T.boostSpeed - T.cruiseSpeed));
      const brake = unit((T.cruiseSpeed - w.speed) / Math.max(1, T.cruiseSpeed - T.brakeSpeed));
      // the throttle is heard the moment it moves, before the speed has followed
      const open = Math.max(boost, 0.4 * unit(ship.thrust));
      const pace = unit(w.speed / Math.max(1, T.boostSpeed));
      const hz = DRONE_HZ * Math.pow(2, (BOOST_SEMITONES * boost + BRAKE_SEMITONES * brake) / 12);

      d.out.to(ship.alive ? LEVEL * T.engineVolume : 0, ship.alive ? 0.25 : 0.08);
      d.sawA.to(hz, 0.05, 0.001);
      d.sawB.to(hz, 0.05, 0.001);
      d.sub.to(hz / 2, 0.05, 0.001);
      d.body.to(420 + 1300 * open - 150 * brake, 0.06, 0.01);
      d.bodyLevel.to(0.5 + 0.3 * open - 0.22 * brake, 0.08, 0.01);
      d.whistle.to(hz * 8, 0.05, 0.001);
      d.whistleLevel.to(0.05 + 0.12 * open, 0.08, 0.02);
      d.roarTone.to(500 + 1500 * open, 0.08, 0.01);
      d.roarLevel.to(0.55 * open * open, 0.07, 0.02);
      const wind = 0.3 * pace * pace;
      const lean = Math.max(-1, Math.min(1, ship.vel.x / 30)); // the air is louder on the side you are sliding into
      d.windL.to(wind * (1 - 0.5 * lean), 0.1, 0.02);
      d.windR.to(wind * (1 + 0.5 * lean), 0.1, 0.02);
      d.windToneL.to(700 + 1500 * pace, 0.1, 0.01);
      d.windToneR.to(820 + 1700 * pace, 0.1, 0.01);
      d.retro.to(0.9 * brake, 0.05, 0.02);
    },
    dispose() {
      p.dispose();
    },
  };
}
