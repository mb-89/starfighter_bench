// sounds-weapons.ts — the three weapons, as sound. Each has to be recognisable
// with your eyes shut:
//   GATLING   a meaty hammer, one grain per round; a clank and a long vent of
//             steam when it overheats; a clean tick when it is clear again
//   ARTILLERY one heavy thud (sub drop, crack, the action cycling) — and then,
//             a beat later, the casing PING: the signature of this game
//   ROCKETS   a searching tick, a solid lock tone, a whoosh with a tearing motor
import { type Recipe, perc, held, glide, swell, fade } from "./dsp.ts";
import { thump, air, click, bell, debris, wobble, explosion, type Partial } from "./parts.ts";

// ── GATLING ─────────────────────────────────────────────────────────────────
const BARRELS = [1, 0.93, 1.07, 0.97]; // no two barrels speak quite alike

export const gatling: Recipe = (k, v) => {
  const tune = BARRELS[v % BARRELS.length];
  const o = k.buf(0.17);
  // the meat: a short pitched punch
  k.sine(o, glide(230 * tune, 82 * tune, 0.03), perc(0.0004, 0.026));
  k.sine(o, glide(118 * tune, 58 * tune, 0.05), perc(0.001, 0.04, 0.7));
  k.drive(o, 2.4);
  // the report: a crack of mid noise
  k.mix(o, air(k, 0.07, perc(0.0002, 0.011), "bandpass", 2100 * tune, 0.8), 1.5);
  // the hammer: the breech ringing
  k.modes(o, [[742, 0.07, 0.2], [1310, 0.05, 0.15], [2480, 0.035, 0.1]], 1, 0.001, tune);
  k.mix(o, click(k, 4500, 0.0016), 0.5);
  return k.lowpass(o, 8500);
};

/** The last rounds rolling away when the trigger comes up. */
export const gatlingTail: Recipe = (k, v) => {
  const o = k.buf(0.6);
  k.mix(o, air(k, 0.5, perc(0.002, 0.12), "bandpass", glide(1100, 320, 0.3), 0.7), 1);
  k.mix(o, thump(k, 110, 60, 0.06, 0.06), 0.35);
  return k.echo(o, 0.071 + v * 0.013, 0.32, 2200);
};

/** The trigger pulled on a gun that is locked out: nothing but the sear. */
export const gatlingDry: Recipe = (k) => {
  const o = k.buf(0.08);
  k.ring(o, 310, 0.035, 0.8);
  k.ring(o, 1240, 0.02, 0.3);
  return k.mix(o, air(k, 0.02, perc(0.0002, 0.003), "lowpass", 2400), 0.8);
};

/** Hot metal ticking as it cools. */
export const coolTick: Recipe = (k, v) => {
  const o = k.buf(0.09);
  const f = [4300, 5200, 3700][v % 3];
  k.ring(o, f, 0.045, 0.8);
  k.ring(o, f * 1.71, 0.02, 0.3);
  return k.mix(o, click(k, 6000, 0.0008), 0.5);
};

const BREECH: Partial[] = [[318, 0.5, 1], [731, 0.4, 0.7], [1180, 0.32, 0.55], [1873, 0.25, 0.4], [2790, 0.18, 0.3], [4100, 0.1, 0.2]];

export const overheat: Recipe = (k) => {
  const seconds = 2.9;
  const o = k.buf(seconds);
  // the clank: the breech slams shut on a gun too hot to fire
  k.modes(o, BREECH, 0.5);
  k.modes(o, BREECH, 0.22, 0.085, 1.31);
  k.mix(o, thump(k, 150, 62, 0.05, 0.07), 0.9);
  k.mix(o, click(k, 3000, 0.003), 0.6);
  // the vent: steam screaming out as the pressure falls, sputtering at the end
  const flutter = wobble(k, 31, 0.7, 1), gasp = wobble(k, 9, 0, 1);
  const pressure = perc(0.05, 0.8);
  const steam = air(k, seconds - 0.03, (t) => pressure(t) * flutter(t) * (t < 1.5 || gasp(t) > 0.45 ? 1 : 0.15), "bandpass", glide(7200, 3000, 2.2), 0.7);
  k.mix(o, k.highpass(steam, 1600), 1.3, 0.03);
  return fade(k.widen(o, 9, 0.3), k.sr, 0, 0.25);
};

const CLEAR: Partial[] = [[3350, 0.16, 1], [5210, 0.1, 0.5], [7480, 0.06, 0.3], [930, 0.03, 0.4]];

/** Clear to fire: two clean metallic ticks, the second a touch higher. */
export const gatlingReady: Recipe = (k) => {
  const o = k.buf(0.38);
  k.modes(o, CLEAR, 0.6);
  k.modes(o, CLEAR, 0.75, 0.058, 1.19);
  k.mix(o, click(k, 5000, 0.0012), 0.5);
  return k.mix(o, click(k, 5000, 0.0012), 0.5, 0.058);
};

// ── ARTILLERY ───────────────────────────────────────────────────────────────
const ACTION: Partial[] = [[196, 0.22, 1], [412, 0.16, 0.8], [973, 0.12, 0.6], [1640, 0.09, 0.45], [2470, 0.06, 0.3]];

export const artyLaunch: Recipe = (k, v) => {
  const o = k.buf(1.5);
  // the sub drop: felt before it is heard
  const sub = k.buf(1.3);
  k.sine(sub, glide(122, 37, 0.17), perc(0.002, 0.3));
  k.sine(sub, glide(244, 74, 0.17), perc(0.002, 0.14, 0.55));
  k.mix(o, k.lowpass(k.drive(sub, 1.7), 260), 1);
  // …and its growl: the same drop driven hard, kept where a small speaker can still say it
  const growl = k.buf(0.6);
  k.sine(growl, glide(122, 37, 0.17), perc(0.002, 0.16));
  k.mix(o, k.filter(k.drive(growl, 6), "bandpass", 330, 0.8), 0.75);
  // the punch, the crack on top, and the report rolling off after it
  k.mix(o, thump(k, 270, 84, 0.045, 0.04, 2), 1.2);
  k.mix(o, air(k, 0.12, perc(0.0002, 0.018), "bandpass", 3200, 0.7), 2.0);
  k.mix(o, air(k, 0.7, perc(0.001, 0.15), "lowpass", glide(4200, 420, 0.2)), 2.0);
  // the action: the recoil slide, then the breech dropping open for the casing
  const tune = v === 0 ? 1 : 0.94;
  k.modes(o, ACTION, 0.28, 0.085, tune);
  k.modes(o, ACTION, 0.22, 0.15, tune * 0.8);
  k.mix(o, air(k, 0.14, swell(0.12, 0.4), "bandpass", glide(1100, 2700, 0.12), 2.5), 0.25, 0.09);
  // the floor it shakes
  const floor = k.buf(1.2);
  k.rumble(floor, perc(0.01, 0.3));
  k.mix(o, k.lowpass(floor, 150), 0.5);
  return fade(k.reverb(o, { time: 0.9, damp: 1600, mix: 0.12 }), k.sr, 0, 0.1);
};

/** D7: the tonic of the score, three octaves up — the ping lands in key. */
const PING_HZ = 2349.32;

export const ping: Recipe = (k, v) => {
  const seconds = 3.1;
  const f0 = PING_HZ * [1, 1.0029, 0.9971][v % 3];
  const o = k.buf(seconds);
  // the casing falls away behind the ship: the note sinks a few cents as it goes
  const recede = (t: number) => 1 - 0.0035 * (1 - Math.exp(-t / 0.45));
  const partial = (ratio: number, t60: number, level: number, at = 0) => {
    const tone = k.buf(Math.min(seconds - at, t60 * 1.3));
    k.sine(tone, (t) => f0 * ratio * recede(t + at), (t) => level * Math.exp((-6.908 * t) / t60));
    k.mix(o, tone, 1, at);
  };
  partial(1, 2.7, 1);
  partial(1.0011, 2.3, 0.5); // a twin a hair sharp: the slow shimmer of real brass
  partial(2.756, 1.2, 0.26);
  partial(2.763, 0.9, 0.12);
  partial(5.404, 0.5, 0.1);
  partial(8.933, 0.22, 0.05);
  // the strike: the ejector kicking it clear
  k.mix(o, air(k, 0.03, perc(0.0001, 0.0025), "bandpass", 5200, 1.2), 0.9);
  k.ring(o, 640, 0.04, 0.2);
  // it tumbles once off the hull on the way out
  const bounce = [0.14, 0.18, 0.12][v % 3];
  partial(1, 0.9, 0.22, bounce);
  partial(2.756, 0.6, 0.3, bounce);
  k.mix(o, click(k, 6000, 0.001), 0.25, bounce);
  partial(2.756, 0.4, 0.1, bounce * 2.6);
  return fade(k.reverb(o, { time: 2.2, damp: 9000, mix: 0.1 }), k.sr, 0, 0.3);
};

export const artyImpact: Recipe = (k, v) => {
  const seconds = 3.9;
  const o = k.buf(seconds);
  const tune = [1, 0.9, 1.1][v % 3];
  // the heart of it
  const sub = k.buf(2);
  k.sine(sub, glide(96 * tune, 30, 0.36), perc(0.004, 0.55));
  k.mix(o, k.drive(sub, 1.9), 1);
  const body = air(k, 2.2, perc(0.003, 0.48), "lowpass", glide(2600, 150, 0.7));
  k.mix(o, body, 0.9);
  k.mix(o, air(k, 0.2, perc(0.0003, 0.03), "bandpass", 1700, 0.6), 0.5);
  // the blast folding back off whatever is out there
  for (const [at, level, dull] of [[0.21, 0.36, 900], [0.47, 0.22, 600], [0.83, 0.14, 380]]) {
    k.mix(o, k.lowpass(body.slice(), dull), level, at * k.range(0.9, 1.1));
  }
  // the roll: thunder that takes its time
  const heave = wobble(k, 4.3, 0.5, 1), swellOut = perc(0.06, 1.15);
  const roll = k.buf(seconds);
  k.rumble(roll, (t) => swellOut(t) * heave(t));
  k.mix(o, k.lowpass(roll, glide(700, 70, 2.8)), 1.6);
  k.mix(o, k.highpass(debris(k, 26, 0.9, 2200, 7000), 2000), 0.07, 0.04);
  return fade(k.reverb(o, { time: 2.8, damp: 2200, mix: 0.22, size: 1.3 }), k.sr, 0, 0.5);
};

const LOCKWORK: Partial[] = [[228, 0.14, 1], [517, 0.11, 0.8], [881, 0.09, 0.6], [1420, 0.07, 0.4], [2310, 0.05, 0.25]];

/** The breech locking on a fresh shell: slide, clack, CLUNK. */
export const artyReady: Recipe = (k) => {
  const o = k.buf(0.6);
  k.mix(o, air(k, 0.1, swell(0.09, 0.6), "bandpass", glide(700, 1900, 0.09), 2), 0.5);
  k.modes(o, LOCKWORK, 0.35, 0.09);
  k.mix(o, thump(k, 140, 70, 0.03, 0.03), 0.4, 0.09);
  k.mix(o, click(k, 3500, 0.0015), 0.4, 0.09);
  k.modes(o, LOCKWORK, 0.5, 0.17, 0.8);
  k.mix(o, thump(k, 112, 54, 0.04, 0.05), 0.7, 0.17);
  k.mix(o, click(k, 3000, 0.002), 0.5, 0.17);
  return k.ring(o, 1900, 0.22, 0.03, 0.17);
};

/** Not yet: a dry click, no tail at all. */
export const artyDenied: Recipe = (k) => {
  const o = k.buf(0.09);
  k.ring(o, 410, 0.035, 0.6);
  return k.mix(o, air(k, 0.03, perc(0.0001, 0.004), "bandpass", 1500, 1.5), 1.6);
};

// ── LOCK-ON ─────────────────────────────────────────────────────────────────
export const lockTick: Recipe = (k) => {
  const o = k.buf(0.05);
  k.sine(o, 2093, perc(0.0005, 0.011));
  return k.mix(o, click(k, 5000, 0.0006), 0.3);
};

/** Locked: a fifth, struck firmly and held — it lands with the box turning red. */
export const lockAcquired: Recipe = (k) => {
  const o = k.buf(0.5);
  k.square(o, 1174.66, held(0.17, 0.045, 0.3));
  k.lowpass(o, 4200);
  k.sine(o, 1761.99, held(0.17, 0.06, 0.42));
  k.sine(o, 587.33, perc(0.001, 0.09, 0.5));
  k.mix(o, thump(k, 230, 110, 0.02, 0.02), 0.45);
  return k.mix(o, click(k, 4000, 0.001), 0.35);
};

export const lockLost: Recipe = (k) => {
  const o = k.buf(0.24);
  k.sine(o, glide(1400, 620, 0.16), perc(0.002, 0.07));
  return k.lowpass(o, 3000);
};

// ── ROCKETS ─────────────────────────────────────────────────────────────────
export const rocketLaunch: Recipe = (k, v) => {
  const seconds = 1.9;
  const o = k.buf(seconds);
  // off the rail: clamps, kick
  k.mix(o, thump(k, 190, 70, 0.05, 0.05), 0.6);
  k.modes(o, ACTION, 0.12, 0, 1.6);
  k.mix(o, click(k, 3500, 0.002), 0.5);
  // the whoosh: air torn open, then falling away as it leaves
  const rush = (t: number) => 480 + 2700 * Math.exp(-(((t - 0.13) / 0.11) ** 2)) + 500 * Math.exp(-t / 0.5);
  k.mix(o, air(k, seconds, (t) => (t < 0.035 ? t / 0.035 : Math.exp(-(t - 0.035) / 0.42)), "bandpass", rush, 0.9), 1.3);
  // the motor: a low rasp that tears, sinking as it recedes
  const pitch = (t: number) => (v === 0 ? 132 : 148) * (1 - 0.38 * Math.min(1, t / 1.3));
  const rip = wobble(k, 140, 0.25, 1), burn = (t: number) => (t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) / 0.5));
  const motor = k.buf(seconds);
  k.saw(motor, pitch, (t) => burn(t) * rip(t));
  k.bandpass(k.drive(motor, 4), 850, 0.6);
  k.mix(o, motor, 0.9);
  const tear = k.buf(seconds), chop = k.buf(seconds).fill(0.5);
  k.noise(tear, burn);
  k.multiply(tear, k.square(chop, pitch, 0.5)); // the exhaust chopped at the motor's own rate
  k.mix(o, k.highpass(tear, 1500), 0.3);
  k.lowpass(o, (t) => 700 + 9000 * Math.exp(-t / 0.5));
  return fade(k.reverb(o, { time: 1.2, damp: 3000, mix: 0.1 }), k.sr, 0, 0.2);
};

export const rocketImpact: Recipe = (k, v) => {
  const seconds = 2.4;
  const o = explosion(k, seconds, v === 0 ? 0.9 : 1.05, 5200);
  k.mix(o, air(k, 0.1, perc(0.0002, 0.016), "highpass", 1400), 0.6);
  k.mix(o, debris(k, 30, 0.6, 2500, 9000), 0.12, 0.02);
  k.mix(o, air(k, 0.9, perc(0.01, 0.22), "bandpass", 6000, 0.8), 0.3);
  k.echo(o, 0.16, 0.22, 1800);
  return fade(k.reverb(o, { time: 1.6, damp: 3500, mix: 0.2 }), k.sr, 0, 0.3);
};

/** One more in the rack: the round seating, then two rising notes. */
export const rocketRegen: Recipe = (k) => {
  const o = k.buf(0.85);
  k.modes(o, LOCKWORK, 0.25, 0, 1.5);
  k.mix(o, click(k, 3500, 0.0015), 0.3);
  bell(k, o, 1174.66, 0.05, 0.1);
  bell(k, o, 1761.99, 0.16, 0.14);
  return fade(k.reverb(o, { time: 0.8, damp: 6000, mix: 0.1 }), k.sr, 0, 0.1);
};

/** No lock: two short flat buzzes. */
export const deniedNoLock: Recipe = (k) => {
  const o = k.buf(0.2);
  k.square(o, 196, (t) => (t < 0.045 || (t > 0.075 && t < 0.12) ? 0.6 : 0));
  return fade(k.lowpass(o, 1800), k.sr, 0.001, 0.02);
};

/** Empty rack: a hollow clunk and the latch falling back. */
export const deniedEmpty: Recipe = (k) => {
  const o = k.buf(0.24);
  k.ring(o, 182, 0.09, 0.9);
  k.ring(o, 471, 0.05, 0.5);
  k.mix(o, click(k, 2000, 0.002), 0.5);
  k.ring(o, 640, 0.03, 0.3, 0.075);
  return k.mix(o, click(k, 3000, 0.001), 0.25, 0.075);
};
