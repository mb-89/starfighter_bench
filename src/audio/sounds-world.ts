// sounds-world.ts — everything that happens around the ship: its own thrusters
// and shield, hits and kills (sized by what died), the debris field, and enemy
// fire. Enemy sounds are FM — glassy and a little wrong — so that by ear alone
// "theirs" never passes for "mine".
import { type Recipe, perc, held, glide, swell, fade } from "./dsp.ts";
import { thump, air, click, bell, debris, rubble, wobble, explosion, type Partial } from "./parts.ts";

// ── the ship ────────────────────────────────────────────────────────────────
/** Barrel roll: air wrapping round the airframe. The player pans it across as the ship turns over. */
export const roll: Recipe = (k, v) => {
  const span = 0.46;
  const o = k.buf(0.56);
  const arc = (t: number) => Math.sin(Math.PI * Math.min(1, t / span));
  k.mix(o, air(k, 0.5, swell(span, 0.45), "bandpass", (t) => 340 + (v === 0 ? 2100 : 1700) * arc(t) ** 2, 1.4), 1.4);
  k.mix(o, air(k, 0.5, swell(span, 0.5), "lowpass", 240), 0.5);
  return k.sine(o, (t) => 170 + 150 * arc(t), swell(span, 0.5, 0.08));
};

/** Boost lights: a shove in the back, then air. */
export const boostKick: Recipe = (k) => {
  const o = k.buf(0.95);
  k.mix(o, thump(k, 96, 44, 0.1, 0.1, 2), 0.9);
  k.mix(o, air(k, 0.7, perc(0.008, 0.2), "lowpass", glide(1900, 280, 0.3)), 0.6);
  k.mix(o, air(k, 0.6, swell(0.5, 0.6), "bandpass", glide(320, 1900, 0.4), 1.1), 0.5);
  return fade(o, k.sr, 0, 0.1);
};

export const boostOff: Recipe = (k) => {
  const o = k.buf(0.55);
  k.mix(o, air(k, 0.5, perc(0.02, 0.14), "bandpass", glide(1500, 240, 0.4), 0.9), 1);
  k.sine(o, glide(170, 72, 0.3), perc(0.01, 0.12, 0.3));
  return fade(o, k.sr, 0, 0.1);
};

/** The retros firing: two short puffs, one either side of the nose. */
export const retroBurst: Recipe = (k) => {
  const l = k.buf(0.42), r = k.buf(0.42);
  const puff = () => air(k, 0.4, perc(0.003, 0.085), "bandpass", glide(3000, 1700, 0.2), 1.1);
  k.mix(l, puff(), 1);
  k.mix(r, puff(), 1, 0.012);
  return [l, r];
};

/** The thruster gauge runs dry: a power-down that stumbles. */
export const energyEmpty: Recipe = (k) => {
  const o = k.buf(0.6);
  k.saw(o, glide(540, 88, 0.42), perc(0.004, 0.2));
  k.lowpass(o, glide(3200, 280, 0.42), 2);
  for (const at of [0.1, 0.19, 0.31]) k.mix(o, click(k, 2500, 0.002), 0.4, at);
  return fade(o, k.sr, 0, 0.05);
};

export const shieldHit: Recipe = (k, v) => {
  const o = k.buf(0.85);
  k.mix(o, thump(k, 156, 50, 0.08, 0.09, 2.2), 1);
  // the shield takes it: a detuned swell slammed shut
  const field = k.buf(0.7);
  k.saw(field, 98, perc(0.004, 0.22));
  k.saw(field, 147.6, perc(0.004, 0.2, 0.7));
  k.mix(o, k.lowpass(field, glide(2600, 190, 0.32), 2), 0.5);
  // … and crackles where the shot went in
  const arc = wobble(k, 46, 0, 1);
  k.mix(o, air(k, 0.5, (t) => (arc(t) > 0.55 ? Math.exp(-t / 0.16) : 0), "bandpass", 3300 - 400 * v, 0.9), 0.9);
  k.fm(o, glide(900, 190, 0.2), 2.7, 4, perc(0.001, 0.06, 0.25));
  return fade(k.widen(o, 13, 0.35), k.sr, 0, 0.1);
};

/** Shield under a third: two falling chirps. Played once; a single chirp repeats while it stays low. */
export const shieldLow: Recipe = (k) => {
  const o = k.buf(0.48);
  for (const at of [0, 0.24]) {
    const chirp = k.buf(0.2);
    k.square(chirp, (t) => (t < 0.07 ? 1318.5 : 987.8), held(0.15, 0.012, 0.5));
    k.mix(o, k.lowpass(chirp, 3400), 1, at);
  }
  return o;
};

export const shieldWarn: Recipe = (k) => {
  const o = k.buf(0.2);
  k.square(o, 987.8, held(0.09, 0.02, 0.5));
  return k.lowpass(o, 2600);
};

export const playerDeath: Recipe = (k) => {
  const o = explosion(k, 3, 1.4, 5200);
  // the reactor winding down under the blast
  const dying = k.buf(2.2);
  k.saw(dying, glide(220, 30, 1.6), perc(0.02, 0.7, 0.5));
  k.saw(dying, glide(331, 44, 1.6), perc(0.02, 0.6, 0.35));
  k.mix(o, k.lowpass(dying, glide(2400, 160, 1.5), 1.5), 0.7, 0.05);
  // static as the systems drop out one by one
  const drop = wobble(k, 17, 0, 1);
  k.mix(o, air(k, 1.6, (t) => (drop(t) > 0.5 ? 0.5 * Math.exp(-t / 0.6) : 0), "bandpass", 2800, 0.6), 0.5, 0.1);
  k.mix(o, debris(k, 40, 1.2, 1500, 6000), 0.15, 0.05);
  return fade(k.reverb(o, { time: 2.2, damp: 2400, mix: 0.25 }), k.sr, 0, 0.4);
};

/** Back in the seat: the reactor spooling up, then two bright notes as the systems report in. */
export const respawn: Recipe = (k) => {
  const o = k.buf(1.5);
  const rise = swell(1.0, 0.85);
  const core = k.buf(1.05);
  k.saw(core, glide(82, 330, 0.95), rise);
  k.mix(o, k.lowpass(core, glide(300, 3600, 0.95), 2), 0.6);
  k.mix(o, air(k, 1.05, rise, "bandpass", glide(400, 5200, 0.95), 1.5), 0.25);
  bell(k, o, 1174.66, 0.95, 0.16);
  bell(k, o, 1761.99, 1.04, 0.22);
  return fade(k.reverb(o, { time: 1.0, damp: 6000, mix: 0.12 }), k.sr, 0, 0.1);
};

// ── hits and kills ──────────────────────────────────────────────────────────
/** A round going home: a tick you can count. */
export const hitTick: Recipe = (k, v) => {
  const o = k.buf(0.075);
  const f = [3400, 2900, 3900, 3150][v % 4];
  k.ring(o, f, 0.04, 0.7);
  k.ring(o, f * 1.52, 0.025, 0.4);
  k.ring(o, 820, 0.02, 0.5);
  return k.mix(o, click(k, 5000, 0.001), 0.6);
};

/** A round skidding off armour: a whine that goes somewhere, and a dull thud from the plate. */
export const ricochet: Recipe = (k, v) => {
  const o = k.buf(0.5);
  const [from, to] = [[5200, 2100], [3800, 6400], [4600, 1700]][v % 3];
  k.sine(o, glide(from, to, 0.2), perc(0.001, 0.085, 0.5));
  k.modes(o, [[2870, 0.2, 0.3], [4410, 0.14, 0.2]], 1, 0, 1 + 0.07 * v);
  k.mix(o, click(k, 5000, 0.0012), 0.5);
  k.mix(o, thump(k, 180, 82, 0.04, 0.045), 0.8);
  return k.mix(o, air(k, 0.08, perc(0.0005, 0.012), "lowpass", 900), 0.9);
};

const WRECK: Partial[] = [[283, 0.3, 1], [617, 0.24, 0.8], [1090, 0.18, 0.6], [1730, 0.14, 0.45], [2920, 0.09, 0.3]];

/** A dart: a pop, a spray of fragments, its circuits letting go. */
export const killSmall: Recipe = (k, v) => {
  const o = explosion(k, 0.95, 0.5 + 0.08 * v, 6000);
  k.mix(o, debris(k, 18, 0.5, 2400, 8000), 0.2, 0.02);
  k.fm(o, glide(1900, 240, 0.1), 2.3, 3, perc(0.001, 0.035, 0.25));
  k.echo(o, 0.09, 0.2, 2500);
  return fade(o, k.sr, 0, 0.1);
};

/** A striker or a turret: a real explosion, with torn metal in it. */
export const killMedium: Recipe = (k, v) => {
  const o = explosion(k, 1.5, 0.85 + 0.1 * v, 5000);
  k.modes(o, WRECK, 0.2, 0.01, 0.7 + 0.1 * v);
  k.mix(o, debris(k, 28, 0.8, 1800, 7000), 0.18, 0.03);
  return fade(k.reverb(o, { time: 1.1, damp: 3200, mix: 0.16 }), k.sr, 0, 0.2);
};

/** A gunship: it goes twice, and the hull groans apart. */
export const killLarge: Recipe = (k, v) => {
  const o = explosion(k, 2.6, 1.5, 4200);
  k.mix(o, explosion(k, 1.2, 0.8, 5200), 0.7, 0.17 + 0.05 * v);
  k.fm(o, glide(130, 46, 1.2), 1.37, 2.5, perc(0.05, 0.5, 0.3));
  k.modes(o, WRECK, 0.2, 0.02, 0.5);
  k.mix(o, debris(k, 40, 1.4, 1500, 6500), 0.16, 0.05);
  return fade(k.reverb(o, { time: 1.9, damp: 2600, mix: 0.2 }), k.sr, 0, 0.3);
};

/** A mine's fuse snapping: the blast itself follows as its own event. */
export const killMine: Recipe = (k) => {
  const o = k.buf(0.26);
  k.mix(o, air(k, 0.08, perc(0.0002, 0.014), "highpass", 2000), 1);
  return k.fm(o, glide(1800, 300, 0.05), 1.41, 4, perc(0.0005, 0.04, 0.6));
};

/** A mine going up: a boom with an electric snarl in it. */
export const blast: Recipe = (k, v) => {
  const o = explosion(k, 1.9, 1.05 + 0.1 * v, 3600);
  const snarl = k.buf(0.5);
  k.fm(snarl, glide(2600, 190, 0.26), 0.71, 5, perc(0.001, 0.1));
  k.mix(o, snarl, 0.25);
  k.echo(o, 0.13, 0.25, 1500);
  return fade(k.reverb(o, { time: 1.4, damp: 2600, mix: 0.2 }), k.sr, 0, 0.3);
};

// ── the debris field ────────────────────────────────────────────────────────
export const rockHit: Recipe = (k, v) => {
  const o = k.buf(0.14);
  k.mix(o, air(k, 0.08, perc(0.0003, 0.011), "lowpass", 2200), 1.2);
  const f = [610, 540, 700][v % 3];
  k.ring(o, f, 0.03, 0.4);
  return k.ring(o, f * 1.87, 0.02, 0.25);
};

export const rockBreak: Recipe = (k, v) => {
  const o = k.buf(1.35);
  k.mix(o, air(k, 0.2, perc(0.0005, 0.028), "lowpass", 3400), 1.2);
  k.mix(o, thump(k, 135, 48, 0.09, 0.1), 0.9);
  k.mix(o, rubble(k, 26 + 6 * v, 0.9, 500, 2600), 0.7, 0.02);
  k.mix(o, air(k, 1.0, perc(0.01, 0.22), "lowpass", glide(1400, 300, 0.6)), 0.35);
  return fade(o, k.sr, 0, 0.15);
};

// ── enemy fire ──────────────────────────────────────────────────────────────
export const boltZap: Recipe = (k, v) => {
  const o = k.buf(0.3);
  const tune = [1, 1.12, 0.9][v % 3];
  k.fm(o, glide(2600 * tune, 520 * tune, 0.11), 1.41, (t) => 3 * Math.exp(-t / 0.05) + 0.5, perc(0.001, 0.065));
  k.mix(o, click(k, 3500, 0.0015), 0.4);
  return k.bandpass(o, 1800, 0.5);
};

export const orbThrum: Recipe = (k, v) => {
  const o = k.buf(0.75);
  const rise = swell(0.6, 0.2);
  k.fm(o, v === 0 ? 92 : 104, 0.5, 4, (t) => rise(t) * (0.6 + 0.4 * Math.sin(6.2832 * 23 * t)));
  return fade(k.lowpass(o, 950), k.sr, 0, 0.1);
};

/** A shot that just missed: it whips past one ear. */
export const nearMiss: Recipe = (k, v) => {
  const o = k.buf(0.42);
  const top = [4200, 5200, 3500][v % 3];
  const pass = (t: number) => (t < 0.06 ? t / 0.06 : Math.exp(-(t - 0.06) / 0.085));
  k.mix(o, air(k, 0.4, pass, "bandpass", glide(top, 480, 0.24), 2.2), 2.2);
  k.saw(o, glide(top * 0.45, top * 0.09, 0.2), (t) => 0.12 * pass(t));
  return fade(k.lowpass(o, 7000), k.sr, 0, 0.05);
};

/** A bolt batted back by a barrel roll: a zap played backwards — it gathers, then snaps shut on the hull. */
export const deflect: Recipe = (k, v) => {
  const o = k.buf(0.55);
  const zap = k.buf(0.2);
  k.fm(zap, glide(3800 + 500 * v, 520, 0.2), 1.41, 3, perc(0.001, 0.07));
  k.mix(zap, air(k, 0.2, perc(0.001, 0.05), "highpass", 3000), 0.3);
  k.mix(o, k.reverse(zap), 1);
  k.modes(o, [[3120, 0.3, 0.6], [4680, 0.22, 0.4], [7250, 0.12, 0.2]], 1, 0.2, 1 + 0.06 * v);
  return k.mix(o, click(k, 5000, 0.0015), 0.7, 0.2);
};
