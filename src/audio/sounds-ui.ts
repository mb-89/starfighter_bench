// sounds-ui.ts — the instrument panel: combo steps, banners, the debrief stamp,
// and the few percussion hits the score borrows. Everything pitched here is in D,
// the key of the score and of the casing ping, so the panel never sounds like it
// belongs to a different game.
import { type Recipe, perc, glide, swell, fade } from "./dsp.ts";
import { thump, air, click, bell } from "./parts.ts";

const D5 = 587.33;
const up = (semitones: number) => D5 * 2 ** (semitones / 12);

/** Kill-chain step. Variant 0…6 is multiplier ×2…×8: the second note climbs further each time. */
export const combo: Recipe = (k, v) => {
  const o = k.buf(0.6);
  bell(k, o, D5, 0, 0.09, 0.6);
  bell(k, o, up([3, 5, 7, 10, 12, 15, 19][Math.min(6, v)]), 0.07, 0.13, 0.8);
  return o;
};

export const comboLost: Recipe = (k) => {
  const o = k.buf(0.42);
  k.sine(o, up(-5), perc(0.003, 0.07, 0.6));
  const low = k.buf(0.3);
  k.sine(low, up(-9), perc(0.003, 0.1, 0.6));
  return k.lowpass(k.mix(o, low, 1, 0.09), 1800);
};

/** A new phase: a low hit, a brass stab opening out, two notes of the tonic and fifth. */
export const phaseSting: Recipe = (k) => {
  const o = k.buf(2.0);
  k.mix(o, thump(k, 84, 40, 0.2, 0.18), 0.8);
  const brass = k.buf(1.4);
  for (const hz of [146.83, 220, 293.66]) k.saw(brass, hz, perc(0.008, 0.4, 0.33));
  k.mix(o, k.lowpass(brass, glide(2600, 480, 0.5), 1.2), 0.7);
  k.mix(o, air(k, 1.2, swell(1.1, 0.25, 0.4), "bandpass", glide(1200, 5000, 1.0), 0.8), 0.3);
  bell(k, o, D5, 0.12, 0.2, 0.3);
  bell(k, o, up(7), 0.24, 0.3, 0.3);
  return fade(k.reverb(o, { time: 1.6, damp: 4500, mix: 0.22 }), k.sr, 0, 0.3);
};

export const hint: Recipe = (k) => {
  const o = k.buf(0.25);
  k.sine(o, up(14), perc(0.002, 0.03, 0.7));
  const hi = k.buf(0.15);
  k.sine(hi, up(19), perc(0.002, 0.04, 0.7));
  return k.mix(o, hi, 1, 0.07);
};

/** Two soft notes. Variant 0 falls (pause), variant 1 rises (resume). */
export const pauseBlip: Recipe = (k, v) => {
  const o = k.buf(0.3);
  const [first, second] = v === 0 ? [up(7), D5] : [D5, up(7)];
  const note = (hz: number, at: number) => {
    const n = k.buf(0.18);
    k.sine(n, hz, perc(0.003, 0.045, 0.7));
    k.sine(n, hz * 3, perc(0.003, 0.02, 0.08));
    k.mix(o, n, 1, at);
  };
  note(first, 0);
  note(second, 0.085);
  return o;
};

/** Sortie start: the reactor coming up to power, a clunk as the range goes live, a chord. */
export const sortieStart: Recipe = (k) => {
  const o = k.buf(2.2);
  const rise = swell(0.75, 0.9);
  const core = k.buf(0.8);
  k.sine(core, glide(55, 220, 0.7), rise);
  k.mix(o, k.drive(core, 2), 0.5);
  k.mix(o, air(k, 0.8, rise, "bandpass", glide(300, 4200, 0.7), 1.2), 0.3);
  k.mix(o, thump(k, 124, 44, 0.12, 0.14, 2), 0.9, 0.7);
  k.mix(o, click(k, 3000, 0.002), 0.4, 0.7);
  const chord = k.buf(1.4);
  for (const hz of [146.83, 220, 293.66, 349.23]) k.saw(chord, hz, perc(0.005, 0.45, 0.25));
  k.mix(o, k.lowpass(chord, glide(3000, 560, 0.6), 1.2), 0.6, 0.7);
  return fade(k.reverb(o, { time: 1.5, damp: 4200, mix: 0.2 }), k.sr, 0, 0.3);
};

/** The debrief stamp. Variant 0…3 is rank S, A, B, C: the better the sortie, the further the bells climb. */
export const debrief: Recipe = (k, v) => {
  const o = k.buf(2.2);
  k.mix(o, thump(k, 130, 52, 0.08, 0.1, 2), 0.8);
  k.modes(o, [[196, 0.22, 1], [412, 0.16, 0.8], [973, 0.12, 0.6]], 0.3);
  // S and A resolve to the major third; B stays open; C falls to the minor
  const climb = [[0, 4, 7, 12, 16], [0, 7, 12, 16], [0, 7, 12], [0, -2]][Math.min(3, v)];
  const pace = v === 3 ? 0.22 : 0.075;
  for (let i = 0; i < climb.length; i++) bell(k, o, up(climb[i] + (v === 3 ? -12 : 0)), 0.12 + pace * i, 0.22 + 0.06 * i, 0.6);
  return fade(k.reverb(o, { time: 1.8 - 0.3 * v, damp: 7000 - 1200 * v, mix: 0.2 }), k.sr, 0, 0.3);
};

// ── percussion for the score: soft on purpose — the weapons own the transients ──
export const kick: Recipe = (k) => {
  const o = k.buf(0.3);
  k.sine(o, glide(118, 46, 0.06), perc(0.002, 0.1));
  return k.mix(o, air(k, 0.03, perc(0.0005, 0.004), "lowpass", 1200), 0.25);
};

export const hat: Recipe = (k) => {
  const o = air(k, 0.07, perc(0.0005, 0.016), "highpass", 7000);
  return k.bandpass(o, 9500, 0.8);
};

/** A dry mechanical tick: the score's snare, as a relay closing. */
export const rim: Recipe = (k) => {
  const o = k.buf(0.07);
  k.ring(o, 1750, 0.03, 0.7);
  k.ring(o, 2640, 0.02, 0.4);
  return k.mix(o, click(k, 4000, 0.0008), 0.4);
};

export const tom: Recipe = (k) => {
  const o = k.buf(0.55);
  k.sine(o, glide(112, 60, 0.12), perc(0.003, 0.19));
  return k.mix(o, air(k, 0.1, perc(0.001, 0.02), "lowpass", 420), 0.3);
};
