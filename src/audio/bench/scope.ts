// ─────────────────────────────────────────────────────────────────────────────
// scope.ts — the checker's ears, as numbers.
//
// Nobody can listen to a headless run. So every stretch of sound the bench
// renders (a Take) is measured here instead: how loud, how bright, where the
// weight sits, whether anything clipped or came out silent — and, for the
// sounds this game is known by, the things a listener would notice: is the ping
// one pure note, how long does it ring, does the gatling keep time.
//
// Plain arithmetic on sample arrays, no Web Audio. Not part of the game: only
// the bench and tools/audio-check.mjs load it.
// ─────────────────────────────────────────────────────────────────────────────

/** A labelled moment in a take: drawn as a tick on its picture. */
export interface Mark {
  at: number; // seconds into the take
  label: string;
}

/** One finding about a take: a rule it was held against, and how it did. */
export interface Verdict {
  rule: string;
  ok: boolean;
  detail: string;
}

/** A stretch of rendered sound, with what the bench knows about it. */
export interface Take {
  name: string;
  group: string;
  about: string; // one line: what you are listening to
  rate: number; // samples per second
  left: Float32Array;
  right: Float32Array;
  marks: Mark[];
  /** True when the rules say this take must be silence (a mute, the score's deliberate rest). */
  silent: boolean;
  /** Which sounds the voices asked the bank for while it played, and how often. */
  heard: Record<string, number>;
  verdicts: Verdict[];
}

export interface Reading {
  seconds: number;
  peak: number; // the loudest sample (1 = full scale)
  rms: number; // level over the whole stretch
  loud: number; // the same, as the ear takes it (A-weighted; a full-scale sine at 1 kHz reads 1)
  centroid: number; // Hz: where the spectrum balances — "how bright"
  low: number; // share of the energy below 250 Hz, 0..1 — "how heavy"
  clipped: number; // samples at or beyond full scale
  broken: number; // samples that are not numbers at all
}

const TAU = Math.PI * 2;
const FULL_SCALE = 0.999;
const LOW_BELOW = 250;
const SNAP_SPAN = 48; // samples either side that a jump is held against
const SNAP_FACTOR = 16; // a snap is this many times the ordinary step around it…
const SNAP_FLOOR = 0.002; // …and at least this big (−54 dB): smaller ones are nobody's click

export const decibels = (x: number) => 20 * Math.log10(Math.max(x, 1e-9));

// ── the transform ───────────────────────────────────────────────────────────
interface Plan {
  cos: Float64Array;
  sin: Float64Array;
  swap: Uint32Array; // bit-reversed index of every sample
  window: Float32Array; // Hann
  re: Float64Array;
  im: Float64Array;
}
const plans = new Map<number, Plan>();

function planFor(n: number): Plan {
  let p = plans.get(n);
  if (p) return p;
  const bits = Math.round(Math.log2(n));
  p = {
    cos: new Float64Array(n / 2), sin: new Float64Array(n / 2), swap: new Uint32Array(n),
    window: new Float32Array(n), re: new Float64Array(n), im: new Float64Array(n),
  };
  for (let k = 0; k < n / 2; k++) {
    p.cos[k] = Math.cos((TAU * k) / n);
    p.sin[k] = Math.sin((TAU * k) / n);
  }
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    p.swap[i] = r;
    p.window[i] = 0.5 - 0.5 * Math.cos((TAU * i) / n);
  }
  plans.set(n, p);
  return p;
}

/**
 * The spectrum of `n` samples of `x` centred on sample `centre` (silence beyond
 * the ends), into out[0 … n/2). `n` is a power of two. Scaled so that a
 * full-scale sine reads 1 in its bin.
 */
export function spectrum(x: Float32Array, centre: number, n: number, out: Float32Array): void {
  const p = planFor(n);
  const { re, im, cos, sin } = p;
  const start = Math.round(centre - n / 2);
  for (let i = 0; i < n; i++) {
    const j = start + i;
    re[p.swap[i]] = j >= 0 && j < x.length ? x[j] * p.window[i] : 0;
  }
  im.fill(0);
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, stride = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += stride) {
        const a = i + j, b = a + half;
        const tr = re[b] * cos[k] + im[b] * sin[k], ti = im[b] * cos[k] - re[b] * sin[k];
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
  const scale = 4 / n;
  for (let k = 0; k < n / 2; k++) out[k] = Math.hypot(re[k], im[k]) * scale;
}

// ── a take as one channel ───────────────────────────────────────────────────
const mids = new WeakMap<Take, Float32Array>();

/** Left and right averaged: what the analysis listens to. */
export function midOf(take: Take): Float32Array {
  let m = mids.get(take);
  if (!m) {
    m = new Float32Array(take.left.length);
    for (let i = 0; i < m.length; i++) m[i] = (take.left[i] + take.right[i]) * 0.5;
    mids.set(take, m);
  }
  return m;
}

function span(take: Take, from: number, to: number): [number, number] {
  const n = take.left.length;
  const a = Math.max(0, Math.min(n, Math.round(from * take.rate)));
  const b = Math.max(a, Math.min(n, Math.round(Math.min(to, n / take.rate) * take.rate)));
  return [a, b];
}

/** The average power in every bin over a stretch of the take: power[k] for k < size / 2. */
function averagePower(take: Take, from: number, to: number, size: number): Float64Array {
  const [a, b] = span(take, from, to);
  const mid = midOf(take);
  const power = new Float64Array(size / 2);
  const frame = new Float32Array(size / 2);
  const hop = size / 2;
  // half-overlapping frames across the stretch; a stretch shorter than one frame gets a single frame around its middle
  const first = b - a <= size ? a + (b - a) / 2 : a + hop;
  let frames = 0;
  for (let centre = first; frames === 0 || centre <= b - hop; centre += hop) {
    spectrum(mid, centre, size, frame);
    for (let k = 1; k < frame.length; k++) power[k] += frame[k] * frame[k];
    frames++;
  }
  for (let k = 1; k < power.length; k++) power[k] /= frames;
  return power;
}

/** How much of a tone at `hz` the ear takes in at an ordinary listening level (the A-weighting curve, as a power gain). */
function earGain(hz: number): number {
  const f2 = hz * hz;
  const r = (148693636 * f2 * f2) / ((f2 + 424.36) * Math.sqrt((f2 + 11599.29) * (f2 + 544496.41)) * (f2 + 148693636));
  return r * r * 1.5849; // +2 dB: the curve is pinned to 0 dB at 1 kHz
}

/** The basic reading of a stretch of a take (all of it unless `from` / `to` say otherwise). */
export function measure(take: Take, from = 0, to = Infinity): Reading {
  const [a, b] = span(take, from, to);
  let peak = 0, sum = 0, clipped = 0, broken = 0;
  for (const ch of [take.left, take.right]) {
    for (let i = a; i < b; i++) {
      const v = Math.abs(ch[i]);
      if (!(v <= 8)) { broken++; continue; } // NaN, infinities, and anything absurd
      if (v > peak) peak = v;
      if (v >= FULL_SCALE) clipped++;
      sum += v * v;
    }
  }
  const power = averagePower(take, from, to, 4096);
  const hzPerBin = take.rate / 4096;
  let all = 0, weighted = 0, low = 0, heard = 0;
  for (let k = 1; k < power.length; k++) {
    all += power[k];
    heard += power[k] * earGain(k * hzPerBin);
    weighted += power[k] * k * hzPerBin;
    if (k * hzPerBin < LOW_BELOW) low += power[k];
  }
  return {
    seconds: (b - a) / take.rate,
    peak, rms: Math.sqrt(sum / Math.max(1, 2 * (b - a))), loud: Math.sqrt(heard / 1.5), // (a Hann window spreads one tone's power over a bin and a half)
    centroid: all > 0 ? weighted / all : 0, low: all > 0 ? low / all : 0,
    clipped, broken,
  };
}

/** The level of one frequency band over a stretch of the take, as an amplitude (a full-scale sine inside the band reads 1). */
export function band(take: Take, from: number, to: number, lowHz: number, highHz: number): number {
  const size = 2048;
  const power = averagePower(take, from, to, size);
  const hzPerBin = take.rate / size;
  let sum = 0;
  for (let k = Math.max(1, Math.floor(lowHz / hzPerBin)); k <= Math.min(power.length - 1, Math.ceil(highHz / hzPerBin)); k++) sum += power[k];
  return Math.sqrt(sum / 1.5); // a Hann window spreads one tone's power over a bin and a half
}

/**
 * How LOUD a stretch sounds, as an amplitude (a full-scale sine at 1 kHz reads 1).
 * RMS weighs a 40 Hz rumble like a 2 kHz crack; ears do not. Balance between
 * sounds — is the score under the guns? — is judged with this, never with RMS.
 */
export const loudness = (take: Take, from = 0, to = Infinity): number => measure(take, from, to).loud;

/**
 * How loud the LOUDEST MOMENT of a stretch sounds, on the same scale: the highest
 * reading of a sound-level meter set to FAST — an eighth of a second of the ear's
 * memory. This is how a single strike is weighed (a thud, a boom): an average
 * over any longer stretch dilutes it with the quiet around it. A steady sound
 * reads the same either way.
 */
export function loudest(take: Take, from = 0, to = Infinity): number {
  const size = 16384, hop = 1024; // a Hann frame this long weighs about an eighth of a second
  const [a, b] = span(take, from, to);
  const mid = midOf(take), frame = new Float32Array(size / 2), hzPerBin = take.rate / size;
  let top = 0;
  for (let centre = a; centre <= b; centre += hop) {
    spectrum(mid, centre, size, frame);
    let heard = 0;
    for (let k = 1; k < frame.length; k++) heard += frame[k] * frame[k] * earGain(k * hzPerBin);
    if (heard > top) top = heard;
  }
  return Math.sqrt(top / 1.5);
}

/**
 * The strongest steady tone in a stretch, looking only between `lowHz` and
 * `highHz`: its frequency, and the share of the energy in that range that lies
 * within 3 % of it (1 = a pure note). `size` is the analysis frame in samples: a
 * long one for a held note, a short one to catch a tone that is on the move.
 */
export function tone(take: Take, from = 0, to = Infinity, lowHz = 20, highHz = Infinity, size = 16384): { hz: number; share: number } {
  const power = averagePower(take, from, to, size);
  const hzPerBin = take.rate / size;
  const first = Math.max(1, Math.ceil(lowHz / hzPerBin)), last = Math.min(power.length - 2, Math.floor(highHz / hzPerBin));
  let best = first, all = 0;
  for (let k = first; k <= last; k++) {
    all += power[k];
    if (power[k] > power[best]) best = k;
  }
  // the true peak lies between bins: fit a parabola through the three around the best one
  const l = Math.log(power[best - 1] + 1e-30), c = Math.log(power[best] + 1e-30), r = Math.log(power[Math.min(power.length - 1, best + 1)] + 1e-30);
  const shift = l - 2 * c + r !== 0 ? (0.5 * (l - r)) / (l - 2 * c + r) : 0;
  const hz = (best + shift) * hzPerBin;
  let near = 0;
  for (let k = Math.max(first, Math.floor((hz * 0.97) / hzPerBin)); k <= Math.min(last, Math.ceil((hz * 1.03) / hzPerBin)); k++) near += power[k];
  return { hz, share: all > 0 ? near / all : 0 };
}

/** The level of the take in steps of `hop` seconds (RMS over a window twice that long). */
export function envelope(take: Take, hop: number, from = 0, to = Infinity, aboveHz = 0): Float32Array {
  const [a, b] = span(take, from, to);
  const mid = midOf(take);
  const step = Math.max(1, Math.round(hop * take.rate));
  const out = new Float32Array(Math.max(1, Math.floor((b - a) / step)));
  // optionally listen through a one-pole high-pass, so a bass note does not hide the clicks riding on it
  const keep = aboveHz > 0 ? Math.exp((-TAU * aboveHz) / take.rate) : 0;
  let low = 0;
  const squares = new Float32Array(b - a);
  for (let i = a; i < b; i++) {
    let v = mid[i];
    if (aboveHz > 0) {
      low = v + (low - v) * keep;
      v -= low;
    }
    squares[i - a] = v * v;
  }
  for (let j = 0; j < out.length; j++) {
    let sum = 0;
    const s = j * step, e = Math.min(squares.length, s + 2 * step);
    for (let i = s; i < e; i++) sum += squares[i];
    out[j] = Math.sqrt(sum / Math.max(1, e - s));
  }
  return out;
}

/** Seconds from the loudest moment of the take until its level has fallen `db` below that for good. */
export function decay(take: Take, db: number): number {
  const hop = 0.01;
  const level = envelope(take, hop);
  let top = 0;
  for (let i = 1; i < level.length; i++) if (level[i] > level[top]) top = i;
  const floor = level[top] * Math.pow(10, -db / 20);
  let last = top;
  for (let i = top; i < level.length; i++) if (level[i] >= floor) last = i;
  return (last - top) * hop;
}

/**
 * The moments something STRIKES in a stretch of the take: times (seconds into the
 * take) at which the level above `aboveHz` jumps. Two strikes closer than
 * `apart` seconds count as one. `tape` is how fast the tape ran while the take
 * was made (1 = normal): a slowed take is listened to as slowly, lower and longer.
 */
export function strikes(take: Take, from: number, to: number, aboveHz: number, apart: number, tape = 1): number[] {
  const hop = 0.001 / tape;
  const level = envelope(take, hop, from, to, aboveHz * tape);
  let top = 0;
  for (let i = 0; i < level.length; i++) if (level[i] > top) top = level[i];
  const times: number[] = [];
  const least = top * 0.2;
  for (let i = 3; i < level.length - 1; i++) {
    const rise = level[i] - level[i - 3];
    if (level[i] < least || rise < least * 0.6 || level[i + 1] > level[i]) continue; // a strike is a jump, and we want its crest
    const at = from + i * hop;
    if (times.length && at - times[times.length - 1] < apart) continue;
    times.push(at);
  }
  return times;
}

/**
 * How strongly the level above `aboveHz` PULSES at each of `rates` (Hz) over a
 * stretch: the spectrum of the envelope itself, as a share of its mean. A gun
 * that keeps time shows one tall line at its rate of fire; a gun that stutters
 * with the frame rate shows a second one, lower down.
 */
export function pulse(take: Take, from: number, to: number, aboveHz: number, rates: number[]): number[] {
  const hop = 0.001;
  const level = envelope(take, hop, from, to, aboveHz);
  let mean = 0;
  for (let i = 0; i < level.length; i++) mean += level[i];
  mean /= level.length;
  return rates.map((hz) => {
    let re = 0, im = 0;
    for (let i = 0; i < level.length; i++) {
      const turn = TAU * hz * i * hop;
      re += (level[i] - mean) * Math.cos(turn);
      im += (level[i] - mean) * Math.sin(turn);
    }
    return (2 * Math.hypot(re, im)) / (level.length * Math.max(mean, 1e-12));
  });
}

/**
 * Where a channel SNAPS: times (seconds) at which one sample jumps away from both
 * its neighbourhoods. That is the mark a part leaves when it is cut off mid-swing
 * — a click. An attack is not a snap (the sound carries on after it), and neither
 * is noise (its neighbours jump just as far).
 */
export function snaps(x: Float32Array, rate: number): number[] {
  const steps = new Float64Array(x.length + 1); // running sum of the squared sample-to-sample steps
  for (let i = 1; i < x.length; i++) steps[i + 1] = steps[i] + (x[i] - x[i - 1]) * (x[i] - x[i - 1]);
  const found: number[] = [];
  for (let n = SNAP_SPAN + 2; n < x.length - SNAP_SPAN - 2; n++) {
    const jump = Math.abs(x[n] - x[n - 1]);
    if (jump < SNAP_FLOOR) continue;
    const before = Math.sqrt((steps[n - 1] - steps[n - 1 - SNAP_SPAN]) / SNAP_SPAN);
    const after = Math.sqrt((steps[n + 2 + SNAP_SPAN] - steps[n + 2]) / SNAP_SPAN);
    if (jump < SNAP_FACTOR * before || jump < SNAP_FACTOR * after) continue;
    if (!found.length || n / rate - found[found.length - 1] > 0.005) found.push(n / rate);
  }
  return found;
}

/** The gaps between successive times: their mean, and how much they scatter (standard deviation). */
export function spacing(times: number[]): { mean: number; scatter: number; count: number } {
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i++) gaps.push(times[i] - times[i - 1]);
  if (!gaps.length) return { mean: 0, scatter: 0, count: 0 };
  const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  const scatter = Math.sqrt(gaps.reduce((s, g) => s + (g - mean) * (g - mean), 0) / gaps.length);
  return { mean, scatter, count: gaps.length };
}
