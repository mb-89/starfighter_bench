// sounds-frigate.ts — the final exam. The frigate is the one thing on the range
// bigger than you, and it has to sound it: everything here lives an octave under
// the rest of the game, takes its time, and leaves a long dark tail. (The lance's
// rising whine and the beam itself are continuous and live in loop-frigate.ts;
// these are the moments around them.)
import { type Recipe, perc, held, glide, swell, fade } from "./dsp.ts";
import { thump, air, click, debris, wobble, explosion, type Partial } from "./parts.ts";

const HULL: Partial[] = [[87, 0.9, 1], [203, 0.7, 0.8], [361, 0.5, 0.6], [588, 0.4, 0.45], [947, 0.28, 0.3], [1490, 0.18, 0.2]];

/** The warning: three blasts of a horn built on a tritone — the one interval nobody mistakes for good news. */
export const klaxon: Recipe = (k) => {
  const o = k.buf(2.9);
  for (const at of [0, 0.8, 1.6]) {
    const horn = k.buf(0.62);
    const bend = glide(0.94, 1, 0.08), blow = held(0.46, 0.03, 1, 0.02);
    k.saw(horn, (t) => 233.08 * bend(t), blow);
    k.saw(horn, (t) => 329.63 * bend(t), blow);
    k.gain(horn, (t) => 0.8 + 0.2 * Math.sin(6.2832 * 28 * t));
    k.mix(o, k.bandpass(k.drive(horn, 2.5), 1100, 1.1), 1, at);
  }
  return fade(k.reverb(o, { time: 1.4, damp: 3000, mix: 0.2 }), k.sr, 0, 0.3);
};

/** It arrives: a bass drop you feel in the desk, a hull groaning as it settles. */
export const frigateArrive: Recipe = (k) => {
  const seconds = 4.4;
  const o = k.buf(seconds);
  const drop = k.buf(3.6);
  k.sine(drop, glide(140, 28, 1.6), (t) => (t < 0.05 ? t / 0.05 : t < 1.3 ? 1 : Math.exp(-(t - 1.3) / 0.8)));
  k.mix(o, k.lowpass(k.drive(drop, 2.6), 520), 1);
  k.mix(o, explosion(k, 1.6, 1.6, 2600), 0.6);
  k.fm(o, glide(190, 58, 2.6), 1.37, 2.5, swell(3.2, 0.2, 0.28));
  k.mix(o, air(k, 1.6, perc(0.05, 0.5), "bandpass", glide(3000, 300, 1.2), 0.8), 0.35);
  const floor = k.buf(seconds);
  k.rumble(floor, perc(0.2, 1.4));
  k.mix(o, k.lowpass(floor, 130), 1.1);
  return fade(k.reverb(o, { time: 3, damp: 1800, mix: 0.25, size: 1.4 }), k.sr, 0, 0.6);
};

/** The lance begins to charge: a relay the size of a bus closing. */
export const lanceCharge: Recipe = (k) => {
  const o = k.buf(0.7);
  k.modes(o, HULL, 0.35, 0, 2.2);
  k.mix(o, thump(k, 120, 50, 0.05, 0.06), 0.6);
  k.sine(o, glide(210, 900, 0.42), swell(0.45, 0.7, 0.14));
  const hum = k.buf(0.5);
  k.saw(hum, 55, swell(0.45, 0.3));
  return k.mix(o, k.bandpass(k.drive(hum, 3), 220, 1), 0.3);
};

/** The lance fires: the crack that opens the beam. */
export const lanceFire: Recipe = (k) => {
  const o = k.buf(1.6);
  k.mix(o, air(k, 0.2, perc(0.0002, 0.035), "highpass", 800), 0.9);
  k.mix(o, thump(k, 165, 38, 0.2, 0.3, 2.4), 1);
  const tear = k.buf(1.2), chop = k.buf(1.2).fill(0.5);
  k.noise(tear, perc(0.005, 0.4));
  k.multiply(tear, k.saw(chop, 47, 0.5));
  k.mix(o, k.bandpass(k.drive(tear, 3), 1400, 0.5), 0.7);
  k.fm(o, glide(3000, 280, 0.3), 1.41, 4, perc(0.001, 0.1, 0.3));
  return fade(k.reverb(o, { time: 1.4, damp: 3000, mix: 0.2 }), k.sr, 0, 0.2);
};

/** The beam cuts out: a power-down with the last of it still sizzling. */
export const lanceEnd: Recipe = (k) => {
  const o = k.buf(1);
  k.saw(o, glide(700, 60, 0.6), perc(0.005, 0.28, 0.6));
  k.lowpass(o, glide(4000, 200, 0.6), 1.5);
  const spit = wobble(k, 38, 0, 1);
  k.mix(o, air(k, 0.8, (t) => (spit(t) > 0.5 ? Math.exp(-t / 0.25) : 0), "bandpass", 5000, 0.9), 0.35);
  return fade(o, k.sr, 0, 0.2);
};

/** The lance is spent and the core vents through its open shutters: this is your window. */
export const vent: Recipe = (k) => {
  const o = k.buf(2.2);
  k.modes(o, HULL, 0.4);
  k.mix(o, thump(k, 96, 42, 0.1, 0.12), 0.7);
  k.fm(o, glide(70, 112, 1.2), 2.01, 1.5, swell(1.4, 0.3, 0.25));
  const hiss = swell(2.0, 0.12);
  k.mix(o, air(k, 2.1, hiss, "bandpass", glide(5200, 2000, 1.5), 0.7), 0.7, 0.05);
  return fade(k.reverb(o, { time: 1.6, damp: 3500, mix: 0.18 }), k.sr, 0, 0.3);
};

/** Core exposed: a rising pair of tones — the range telling you to shoot. */
export const coreExposed: Recipe = (k) => {
  const o = k.buf(0.7);
  for (const [at, hz] of [[0, 659.26], [0.11, 987.77], [0.3, 659.26], [0.41, 987.77]]) {
    const tone = k.buf(0.12);
    k.square(tone, hz, held(0.08, 0.012, 0.45));
    k.mix(o, k.lowpass(tone, 3200), 1, at);
  }
  return o;
};

/** The shutters slam shut: the window is closed. */
export const shutterShut: Recipe = (k) => {
  const o = k.buf(0.9);
  k.modes(o, HULL, 0.5, 0, 1.4);
  k.mix(o, thump(k, 110, 44, 0.06, 0.1), 0.8);
  k.mix(o, click(k, 2500, 0.003), 0.4);
  return fade(k.reverb(o, { time: 1.2, damp: 2600, mix: 0.2 }), k.sr, 0, 0.2);
};

/**
 * The frigate starts to die: the hull tearing along its length, its power grid
 * arcing out. The charges cooking off are the sim's own blast events; this is the
 * bed they land on. Written long, because the kill-cam plays it back slowed.
 */
export const frigateBreakup: Recipe = (k) => {
  const seconds = 3.6;
  const out: [Float32Array, Float32Array] = [k.buf(seconds), k.buf(seconds)];
  for (const [at, from, to, side] of [[0, 240, 70, 0.5], [0.8, 180, 50, -0.5], [1.6, 130, 38, 0]]) {
    const groan = k.buf(1.9);
    k.fm(groan, glide(from, to, 1.5), 1.37, 3, swell(1.8, 0.25));
    k.place(out, k.bandpass(groan, 700, 0.5), 0.6, at, side);
  }
  const arc = wobble(k, 29, 0, 1);
  k.place(out, air(k, 3.2, (t) => (arc(t) > 0.62 ? 1 : 0), "highpass", 3000), 0.14, 0.1, 0);
  const heave = k.buf(seconds);
  k.rumble(heave, swell(3.4, 0.6));
  k.place(out, k.lowpass(heave, 110), 0.9, 0, 0);
  return fade(k.reverb(out, { time: 2.4, damp: 2000, mix: 0.22, size: 1.3 }), k.sr, 0, 0.6);
};

/** …and then the reactor goes: the biggest sound in the game, and the longest tail. */
export const frigateDeath: Recipe = (k) => {
  const seconds = 4.8;
  const out: [Float32Array, Float32Array] = [k.buf(seconds), k.buf(seconds)];
  const core = explosion(k, 3.2, 2, 3000);
  const heave = wobble(k, 3.7, 0.5, 1), fall = perc(0.05, 1.1);
  const roll = k.buf(3.3);
  k.rumble(roll, (t) => fall(t) * heave(t));
  k.mix(core, k.lowpass(roll, glide(600, 60, 2.6)), 1.6);
  k.place(out, core, 1.5, 0, 0);
  k.place(out, thump(k, 96, 26, 0.5, 0.9, 2), 1, 0, 0);
  k.place(out, explosion(k, 1.6, 1.2, 4200), 0.5, 0.22, -0.6);
  k.place(out, explosion(k, 1.6, 1.3, 4200), 0.5, 0.5, 0.6);
  k.place(out, debris(k, 70, 2.2, 1200, 6000), 0.12, 0.1, 0);
  return fade(k.reverb(out, { time: 3.4, damp: 2000, mix: 0.25, size: 1.4 }), k.sr, 0, 0.8);
};

/** It jumps out: the drive winding up, a crack, and nothing where a ship was. */
export const frigateEscape: Recipe = (k) => {
  const o = k.buf(2.8);
  const wind = swell(1.15, 0.92);
  const drive = k.buf(1.2);
  k.saw(drive, glide(110, 880, 1.1), wind);
  k.mix(o, k.lowpass(drive, glide(500, 6000, 1.1), 2), 0.6);
  k.mix(o, air(k, 1.2, wind, "bandpass", glide(500, 6000, 1.1), 1.2), 0.4);
  k.mix(o, air(k, 0.2, perc(0.0002, 0.03), "highpass", 1000), 1, 1.15);
  k.mix(o, thump(k, 124, 40, 0.1, 0.16, 2), 0.9, 1.15);
  const gone = k.buf(0.9);
  k.saw(gone, glide(900, 90, 0.5), perc(0.003, 0.22, 0.5));
  k.mix(o, k.lowpass(gone, 3000), 0.6, 1.15);
  k.mix(o, click(k, 3000, 0.002), 0.5, 1.15);
  return fade(k.reverb(o, { time: 1.8, damp: 3200, mix: 0.22 }), k.sr, 0, 0.4);
};
