// ─────────────────────────────────────────────────────────────────────────────
// dsp.ts — a pocket synthesiser that runs on plain arrays.
//
// Every one-shot in the game is computed here, sample by sample, into a
// Float32Array: no AudioContext, no browser, no files. That is what lets the
// sound bank render in the background BEFORE the player has pressed a key
// (browsers refuse to start audio earlier), render identically for the offline
// checker, and cost nothing at play time — a shot is one buffer source.
//
// A recipe asks the Kit for buffers, ADDS sources into them (oscillators, noise,
// struck modes), shapes them in place (filters, drive, echoes, a reverb) and
// returns mono or stereo samples. Envelopes are plain functions of time in
// seconds; the kit samples them at control rate, so recipes stay readable and
// the inner loops stay tight.
// ─────────────────────────────────────────────────────────────────────────────

const TAU = Math.PI * 2;
const TABLE = 4096;
const SINE = new Float32Array(TABLE + 1);
for (let i = 0; i <= TABLE; i++) SINE[i] = Math.sin((i / TABLE) * TAU);

const ATTACK = 512; // an envelope is read every 8 samples through its first 512 (where the transients live)…
const CONTROL = 8;
const CRUISE = 32; // …and every 32 after that
const SWEEP = 16; // samples between two redesigns of a swept filter
const LOOSE_END = 96; // samples at the end of a part that say whether it had finished…
const STILL_SOUNDING = 0.001; // …it had not if any of them is above this (−60 dB)…
const EASE_OUT = 0.03; // …and is then eased to zero over this many seconds (never more than its last quarter)
const COEF = new Float64Array(5); // b0 b1 b2 a1 a2 of the filter being designed

export type Env = number | ((t: number) => number);
export type Mono = Float32Array;
export type Stereo = [Mono, Mono];
export type Sound = Mono | Stereo;
export type FilterKind = "lowpass" | "highpass" | "bandpass" | "notch" | "peak" | "lowshelf" | "highshelf";
/** One sound, written down: given a kit (and which variant to make), return its samples. */
export type Recipe = (k: Kit, variant: number) => Sound;

// ── envelopes: plain functions of time (seconds) ────────────────────────────

/** Struck: up in `attack` seconds, then dying away with time constant `decay`. */
export function perc(attack: number, decay: number, level = 1): (t: number) => number {
  return (t) => (t < attack ? (t / attack) * level : level * Math.exp(-(t - attack) / decay));
}

/** Held: up in `attack`, flat until `until`, then released with time constant `release`. */
export function held(until: number, release: number, level = 1, attack = 0.002): (t: number) => number {
  return (t) => (t < attack ? (t / attack) * level : t < until ? level : level * Math.exp(-(t - until) / release));
}

/** An exponential glide from `from` to `to` over `seconds`, then flat. */
export function glide(from: number, to: number, seconds: number): (t: number) => number {
  const ratio = to / from;
  return (t) => from * Math.pow(ratio, t >= seconds ? 1 : t <= 0 ? 0 : t / seconds);
}

/** Straight lines through (time, value) pairs; flat before the first and after the last. */
export function line(...points: number[]): (t: number) => number {
  const last = points.length - 2;
  return (t) => {
    if (t <= points[0]) return points[1];
    for (let i = 0; i < last; i += 2) {
      const t1 = points[i + 2];
      if (t < t1) {
        const t0 = points[i];
        return points[i + 1] + ((points[i + 3] - points[i + 1]) * (t - t0)) / (t1 - t0);
      }
    }
    return points[last + 1];
  };
}

/** One smooth swell, 0 → level → 0 across `seconds`, cresting `crest` (0..1) of the way through. */
export function swell(seconds: number, crest = 0.5, level = 1): (t: number) => number {
  return (t) => {
    if (t <= 0 || t >= seconds) return 0;
    const u = t / seconds;
    const v = u < crest ? u / crest : (1 - u) / (1 - crest);
    return level * v * v * (3 - 2 * v);
  };
}

function saturate(x: number): number {
  if (x > 3) return 1;
  if (x < -3) return -1;
  const x2 = x * x;
  return (x * (27 + x2)) / (27 + 9 * x2);
}

function design(kind: FilterKind, freq: number, q: number, db: number, sr: number) {
  const f = freq < 10 ? 10 : freq > sr * 0.49 ? sr * 0.49 : freq;
  const w = (TAU * f) / sr;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * (q < 0.05 ? 0.05 : q));
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  if (kind === "lowpass") {
    b1 = 1 - cos; b0 = b2 = b1 / 2;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else if (kind === "highpass") {
    b1 = -(1 + cos); b0 = b2 = (1 + cos) / 2;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else if (kind === "bandpass") {
    b0 = alpha; b1 = 0; b2 = -alpha;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else if (kind === "notch") {
    b0 = 1; b1 = -2 * cos; b2 = 1;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else {
    const A = Math.pow(10, db / 40);
    if (kind === "peak") {
      b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A;
    } else {
      const beta = 2 * Math.sqrt(A) * alpha;
      const s = kind === "lowshelf" ? 1 : -1; // the two shelves mirror each other
      b0 = A * (A + 1 - s * (A - 1) * cos + beta);
      b1 = s * 2 * A * (A - 1 - s * (A + 1) * cos);
      b2 = A * (A + 1 - s * (A - 1) * cos - beta);
      a0 = A + 1 + s * (A - 1) * cos + beta;
      a1 = -s * 2 * (A - 1 + s * (A + 1) * cos);
      a2 = A + 1 + s * (A - 1) * cos - beta;
    }
  }
  const inv = 1 / a0;
  COEF[0] = b0 * inv; COEF[1] = b1 * inv; COEF[2] = b2 * inv; COEF[3] = a1 * inv; COEF[4] = a2 * inv;
}

function polyBlep(phase: number, dt: number): number {
  if (phase < dt) {
    const t = phase / dt;
    return t + t - t * t - 1;
  }
  if (phase > 1 - dt) {
    const t = (phase - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

export interface Tail {
  /** Seconds for the tail to fall by 60 dB. */
  time: number;
  /** The tail loses its top above this frequency (Hz) as it rings: lower = darker, further away. */
  damp?: number;
  /** Level of the reverberation against the dry sound. */
  mix?: number;
  /** Scales the room: bigger = slower, more distinct reflections. */
  size?: number;
}

const ROOM_MS = [29.7, 37.1, 41.1, 43.7, 53.3, 59.9, 67.7, 73.1]; // mutually awkward delay lengths

export class Kit {
  readonly sr: number;
  private seed: number;
  private scratch: Float32Array[] = [];

  constructor(sampleRate: number, seed = 1) {
    this.sr = sampleRate;
    this.seed = seed >>> 0 || 1;
  }

  /** Start a new sound: the same seed always yields the same samples. */
  reseed(seed: number): this {
    this.seed = seed >>> 0 || 1;
    return this;
  }

  // ── chance (seeded: the same recipe always renders the same samples) ──
  rand(): number {
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.rand();
  }

  // ── buffers ──
  buf(seconds: number): Mono {
    return new Float32Array(Math.max(1, Math.round(seconds * this.sr)));
  }

  /** An envelope read out at control rate into a reusable array (straight lines in between). */
  private ctl(slot: number, env: Env, n: number): Float32Array {
    let a = this.scratch[slot];
    if (!a || a.length < n) a = this.scratch[slot] = new Float32Array(Math.ceil(n * 1.25));
    if (typeof env === "number") {
      a.fill(env, 0, n);
      return a;
    }
    const sr = this.sr;
    let v0 = env(0);
    for (let i = 0; i < n; ) {
      const end = Math.min(n, i + (i < ATTACK ? CONTROL : CRUISE));
      const v1 = env(end / sr);
      const dv = (v1 - v0) / (end - i);
      let v = v0;
      for (; i < end; i++) { a[i] = v; v += dv; }
      v0 = v1;
    }
    return a;
  }

  // ── sources: each ADDS into `out` ──
  sine(out: Mono, freq: Env, amp: Env, phase = 0): Mono {
    const n = out.length, f = this.ctl(0, freq, n), a = this.ctl(1, amp, n);
    const k = TABLE / this.sr;
    let p = (((phase % 1) + 1) % 1) * TABLE;
    for (let i = 0; i < n; i++) {
      const i0 = p | 0;
      const s0 = SINE[i0];
      out[i] += (s0 + (SINE[i0 + 1] - s0) * (p - i0)) * a[i];
      p += f[i] * k;
      if (p >= TABLE) p -= TABLE;
    }
    return out;
  }

  saw(out: Mono, freq: Env, amp: Env): Mono {
    const n = out.length, f = this.ctl(0, freq, n), a = this.ctl(1, amp, n);
    const inv = 1 / this.sr;
    let p = this.rand();
    for (let i = 0; i < n; i++) {
      const dt = f[i] * inv;
      out[i] += (2 * p - 1 - polyBlep(p, dt)) * a[i];
      p += dt;
      if (p >= 1) p -= 1;
    }
    return out;
  }

  square(out: Mono, freq: Env, amp: Env, width = 0.5): Mono {
    const n = out.length, f = this.ctl(0, freq, n), a = this.ctl(1, amp, n);
    const inv = 1 / this.sr;
    let p = this.rand();
    for (let i = 0; i < n; i++) {
      const dt = f[i] * inv;
      let q = p + 1 - width;
      if (q >= 1) q -= 1;
      out[i] += ((p < width ? 1 : -1) + polyBlep(p, dt) - polyBlep(q, dt)) * a[i];
      p += dt;
      if (p >= 1) p -= 1;
    }
    return out;
  }

  /** Two-operator FM: a carrier at `freq`, bent by a modulator at `freq × ratio` with depth `index` (radians). */
  fm(out: Mono, freq: Env, ratio: number, index: Env, amp: Env): Mono {
    const n = out.length, f = this.ctl(0, freq, n), a = this.ctl(1, amp, n), d = this.ctl(2, index, n);
    const k = TABLE / this.sr, bend = TABLE / TAU;
    let pc = 0, pm = 0;
    for (let i = 0; i < n; i++) {
      const m0 = pm | 0;
      const mod = SINE[m0] + (SINE[m0 + 1] - SINE[m0]) * (pm - m0);
      let p = pc + mod * d[i] * bend;
      p -= TABLE * Math.floor(p / TABLE);
      const i0 = p | 0;
      out[i] += (SINE[i0] + (SINE[i0 + 1] - SINE[i0]) * (p - i0)) * a[i];
      const step = f[i] * k;
      pc += step;
      if (pc >= TABLE) pc -= TABLE;
      pm += step * ratio;
      while (pm >= TABLE) pm -= TABLE;
    }
    return out;
  }

  /** White noise. */
  noise(out: Mono, amp: Env): Mono {
    const n = out.length, a = this.ctl(1, amp, n);
    let s = (this.rand() * 4294967296) | 0;
    for (let i = 0; i < n; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      out[i] += (s / 2147483648) * a[i];
    }
    return out;
  }

  /** Brown noise: the weight is in the bass (rumble, wind, distant thunder). */
  rumble(out: Mono, amp: Env): Mono {
    const n = out.length, a = this.ctl(1, amp, n);
    let s = (this.rand() * 4294967296) | 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      b = (b + 0.02 * (s / 2147483648)) / 1.02;
      out[i] += b * 3.5 * a[i];
    }
    return out;
  }

  /** One struck mode: a pure tone at `freq` that rings down by 60 dB in `t60` seconds, starting at `at`. */
  ring(out: Mono, freq: number, t60: number, amp = 1, at = 0): Mono {
    const sr = this.sr;
    const w = (TAU * freq) / sr;
    const r = Math.exp(-6.9078 / (t60 * sr));
    const c = 2 * r * Math.cos(w), r2 = r * r;
    let y1 = (amp * Math.sin(-w)) / r, y2 = (amp * Math.sin(-2 * w)) / r2;
    const start = Math.round(at * sr);
    const end = Math.min(out.length, start + Math.ceil(t60 * 1.4 * sr));
    for (let i = start; i < end; i++) {
      const y = c * y1 - r2 * y2;
      out[i] += y;
      y2 = y1;
      y1 = y;
    }
    return out;
  }

  /** A struck body: several modes at once. Each entry is [frequency, t60, level]. */
  modes(out: Mono, partials: readonly (readonly [number, number, number])[], amp = 1, at = 0, tune = 1): Mono {
    for (const [f, t60, level] of partials) this.ring(out, f * tune, t60, level * amp, at);
    return out;
  }

  // ── shaping: in place ──
  filter(x: Mono, kind: FilterKind, freq: Env, q = 0.707, db = 0): Mono {
    const n = x.length, sr = this.sr;
    let z1 = 0, z2 = 0;
    for (let i = 0; i < n; ) {
      const swept = typeof freq !== "number";
      design(kind, swept ? freq(i / sr) : freq, q, db, sr);
      const b0 = COEF[0], b1 = COEF[1], b2 = COEF[2], a1 = COEF[3], a2 = COEF[4];
      const end = swept && i + SWEEP < n ? i + SWEEP : n;
      for (; i < end; i++) {
        const v = x[i];
        const y = b0 * v + z1;
        z1 = b1 * v - a1 * y + z2;
        z2 = b2 * v - a2 * y;
        x[i] = y;
      }
    }
    return x;
  }

  lowpass(x: Mono, freq: Env, q?: number): Mono { return this.filter(x, "lowpass", freq, q); }
  highpass(x: Mono, freq: Env, q?: number): Mono { return this.filter(x, "highpass", freq, q); }
  bandpass(x: Mono, freq: Env, q?: number): Mono { return this.filter(x, "bandpass", freq, q); }

  gain(x: Mono, amp: Env): Mono {
    const n = x.length, a = this.ctl(1, amp, n);
    for (let i = 0; i < n; i++) x[i] *= a[i];
    return x;
  }

  /** Multiply one signal by another: gating, tremolo, ring modulation. */
  multiply(x: Mono, by: Mono): Mono {
    const n = Math.min(x.length, by.length);
    for (let i = 0; i < n; i++) x[i] *= by[i];
    return x;
  }

  /** Soft saturation: `amount` is the gain into the curve (1 = barely touched, 4 = crushed). */
  drive(x: Mono, amount: number): Mono {
    for (let i = 0; i < x.length; i++) x[i] = saturate(x[i] * amount);
    return x;
  }

  /** Repeats that feed back on themselves, each one duller. Short times make a resonant comb. */
  echo(x: Mono, seconds: number, feedback: number, damp = 6000): Mono {
    const d = Math.max(1, Math.round(seconds * this.sr));
    const c = 1 - Math.exp((-TAU * damp) / this.sr);
    let lp = 0;
    for (let i = d; i < x.length; i++) {
      lp += c * (x[i - d] - lp);
      x[i] += lp * feedback;
    }
    return x;
  }

  reverse(x: Mono): Mono {
    x.reverse();
    return x;
  }

  /** Replay `x` at a changing speed (tape tricks: recede, wind down). Returns `seconds` of new samples. */
  warp(x: Mono, rate: Env, seconds: number): Mono {
    const out = this.buf(seconds);
    const n = out.length, r = this.ctl(0, rate, n), last = x.length - 1;
    let p = 0;
    for (let i = 0; i < n && p < last; i++) {
      const i0 = p | 0;
      out[i] = x[i0] + (x[i0 + 1] - x[i0]) * (p - i0);
      p += r[i];
    }
    return out;
  }

  /**
   * Add `src` into `out`, `at` seconds in. A part that is still sounding where it
   * runs out (its own end, or the end of `out`) is eased to zero over its last
   * moments: a swing cut off mid-air is a click, however quiet the part.
   */
  mix(out: Mono, src: Mono, gain = 1, at = 0): Mono {
    const start = Math.round(at * this.sr);
    const n = Math.min(src.length, out.length - start);
    let loose = 0;
    for (let i = Math.max(0, n - LOOSE_END); i < n; i++) loose = Math.max(loose, Math.abs(src[i]));
    const ease = loose > STILL_SOUNDING ? Math.min(n >> 2, Math.round(EASE_OUT * this.sr)) : 0;
    const body = n - ease;
    for (let i = 0; i < body; i++) out[start + i] += src[i] * gain;
    for (let i = body; i < n; i++) out[start + i] += src[i] * gain * ((n - 1 - i) / ease);
    return out;
  }

  // ── space ──
  /** Place a mono sound between the speakers (-1 left … +1 right), equal power. */
  pan(x: Mono, pan: number): Stereo {
    const a = ((pan + 1) * Math.PI) / 4;
    const gl = Math.cos(a), gr = Math.sin(a);
    const l = new Float32Array(x.length), r = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) { l[i] = x[i] * gl; r[i] = x[i] * gr; }
    return [l, r];
  }

  /** Add a mono or stereo sound into a stereo one, `at` seconds in, leaning `pan` to one side. */
  place(out: Stereo, src: Sound, gain = 1, at = 0, pan = 0): Stereo {
    const a = ((pan + 1) * Math.PI) / 4;
    const gl = Math.cos(a) * Math.SQRT2 * gain, gr = Math.sin(a) * Math.SQRT2 * gain;
    if (src instanceof Float32Array) {
      this.mix(out[0], src, gl, at);
      this.mix(out[1], src, gr, at);
    } else {
      this.mix(out[0], src[0], gl, at);
      this.mix(out[1], src[1], gr, at);
    }
    return out;
  }

  /** Mono to stereo by a short cross-delay: width that still sums cleanly to mono. */
  widen(x: Mono, ms = 11, amount = 0.4): Stereo {
    const d = Math.round((ms / 1000) * this.sr);
    const l = new Float32Array(x.length), r = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) {
      const late = i >= d ? x[i - d] * amount : 0;
      l[i] = x[i] + late;
      r[i] = x[i] - late;
    }
    return [l, r];
  }

  /**
   * A room around the sound: eight cross-fed delay lines behind two diffusers.
   * The result is as long as the input, so leave silence at the end for the tail.
   */
  reverb(src: Sound, tail: Tail): Stereo {
    const sr = this.sr;
    const inL = src instanceof Float32Array ? src : src[0];
    const inR = src instanceof Float32Array ? src : src[1];
    const n = inL.length;
    const wet = tail.mix ?? 0.25, size = tail.size ?? 1;
    const c = 1 - Math.exp((-TAU * (tail.damp ?? 5000)) / sr);
    // All eight lines live in one block of memory and the loop below is written out
    // line by line: this is the most expensive thing the kit does, by a wide margin.
    const len = ROOM_MS.map((ms) => Math.round((ms / 1000) * size * sr) | 1);
    const g = len.map((l) => Math.pow(10, (-3 * l) / (sr * tail.time)));
    const [n0, n1, n2, n3, n4, n5, n6, n7] = len;
    const [g0, g1, g2, g3, g4, g5, g6, g7] = g;
    const b1 = n0, b2 = b1 + n1, b3 = b2 + n2, b4 = b3 + n3, b5 = b4 + n4, b6 = b5 + n5, b7 = b6 + n6;
    const m = new Float32Array(b7 + n7);
    let p0 = 0, p1 = 0, p2 = 0, p3 = 0, p4 = 0, p5 = 0, p6 = 0, p7 = 0;
    let l0 = 0, l1 = 0, l2 = 0, l3 = 0, l4 = 0, l5 = 0, l6 = 0, l7 = 0;
    const d1 = new Float32Array(Math.round(0.0053 * sr)), d2 = new Float32Array(Math.round(0.0079 * sr));
    let q1 = 0, q2 = 0;
    const outL = new Float32Array(n), outR = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      // two all-pass diffusers smear the input so the tail never sounds like discrete echoes
      let x = (inL[i] + inR[i]) * 0.5;
      let y = d1[q1] - 0.6 * x;
      d1[q1] = x + 0.6 * y;
      if (++q1 === d1.length) q1 = 0;
      x = y;
      y = d2[q2] - 0.6 * x;
      d2[q2] = x + 0.6 * y;
      if (++q2 === d2.length) q2 = 0;

      const o0 = m[p0], o1 = m[b1 + p1], o2 = m[b2 + p2], o3 = m[b3 + p3];
      const o4 = m[b4 + p4], o5 = m[b5 + p5], o6 = m[b6 + p6], o7 = m[b7 + p7];
      // every line bleeds into every other, energy preserved; each loses a little top on the way round
      const spill = (o0 + o1 + o2 + o3 + o4 + o5 + o6 + o7) * 0.25;
      l0 += c * (o0 - spill - l0); m[p0] = y + l0 * g0; if (++p0 === n0) p0 = 0;
      l1 += c * (o1 - spill - l1); m[b1 + p1] = y + l1 * g1; if (++p1 === n1) p1 = 0;
      l2 += c * (o2 - spill - l2); m[b2 + p2] = y + l2 * g2; if (++p2 === n2) p2 = 0;
      l3 += c * (o3 - spill - l3); m[b3 + p3] = y + l3 * g3; if (++p3 === n3) p3 = 0;
      l4 += c * (o4 - spill - l4); m[b4 + p4] = y + l4 * g4; if (++p4 === n4) p4 = 0;
      l5 += c * (o5 - spill - l5); m[b5 + p5] = y + l5 * g5; if (++p5 === n5) p5 = 0;
      l6 += c * (o6 - spill - l6); m[b6 + p6] = y + l6 * g6; if (++p6 === n6) p6 = 0;
      l7 += c * (o7 - spill - l7); m[b7 + p7] = y + l7 * g7; if (++p7 === n7) p7 = 0;
      outL[i] = inL[i] + (o0 - o2 + o4 - o6) * wet;
      outR[i] = inR[i] + (o1 - o3 + o5 - o7) * wet;
    }
    return [outL, outR];
  }
}

// ── whole-sound finishing touches (mono or stereo) ──────────────────────────

export function channels(s: Sound): Mono[] {
  return s instanceof Float32Array ? [s] : s;
}

export function peakOf(s: Sound): number {
  let peak = 0;
  for (const ch of channels(s)) for (let i = 0; i < ch.length; i++) { const v = Math.abs(ch[i]); if (v > peak) peak = v; }
  return peak;
}

/** Scale so the loudest sample sits at `peak`. */
export function normalize<S extends Sound>(s: S, peak: number): S {
  const p = peakOf(s);
  if (p > 1e-9) for (const ch of channels(s)) { const k = peak / p; for (let i = 0; i < ch.length; i++) ch[i] *= k; }
  return s;
}

/** Linear fades at both ends: no click going in, a clean zero coming out. */
export function fade<S extends Sound>(s: S, sampleRate: number, inSeconds: number, outSeconds: number): S {
  for (const ch of channels(s)) {
    const n = ch.length;
    const a = Math.min(n, Math.round(inSeconds * sampleRate)), b = Math.min(n, Math.round(outSeconds * sampleRate));
    for (let i = 0; i < a; i++) ch[i] *= i / a;
    for (let i = 0; i < b; i++) ch[n - 1 - i] *= i / b;
  }
  return s;
}
