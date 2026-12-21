// dsp.ts — sound from numbers: oscillators, noise, filters, envelopes, saturation. No samples,
// no WebAudio: the same code runs in the page, in a worker and in Node, where it is measured.
export const SR = 44100;
export type Buf = Float32Array;
export const len = (s: number) => Math.max(1, Math.round(s * SR));
export const buf = (s: number): Buf => new Float32Array(len(s));
export function rng(seed: number) { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Fill by a function of time. */
export function gen(s: number, f: (t: number, i: number) => number): Buf { const b = buf(s); for (let i = 0; i < b.length; i++) b[i] = f(i / SR, i); return b; }
export function noise(s: number, seed = 1): Buf { const b = buf(s), r = rng(seed); for (let i = 0; i < b.length; i++) b[i] = r() * 2 - 1; return b; }
/** An oscillator whose pitch is a function of time. shape: 0 sine … 1 richer (tanh-shaped). */
export function osc(s: number, hz: (t: number) => number, shape = 0, ph = 0): Buf { const b = buf(s); let p = ph; for (let i = 0; i < b.length; i++) { p += hz(i / SR) / SR; const v = Math.sin(p * 6.283185307); b[i] = shape ? Math.tanh(v * (1 + shape * 5)) / Math.tanh(1 + shape * 5) : v; } return b; }
/** Band-limited-enough saw (PolyBLEP). */
export function saw(s: number, hz: (t: number) => number, ph = 0): Buf { const b = buf(s); let p = ph % 1; for (let i = 0; i < b.length; i++) { const d = hz(i / SR) / SR; p += d; if (p >= 1) p -= 1; let v = 2 * p - 1; if (p < d) { const x = p / d; v -= x + x - x * x - 1; } else if (p > 1 - d) { const x = (p - 1) / d; v -= x * x + x + x + 1; } b[i] = v; } return b; }
/** Attack, then an exponential fall: `d` is the time to fall by 60 dB. */
export const env = (a: number, d: number, hold = 0) => (t: number) => (t < a ? t / a : t < a + hold ? 1 : Math.exp((-6.9 * (t - a - hold)) / d));
export function amp(b: Buf, f: ((t: number) => number) | number): Buf { if (typeof f === "number") for (let i = 0; i < b.length; i++) b[i] *= f; else for (let i = 0; i < b.length; i++) b[i] *= f(i / SR); return b; }
/** State-variable filter with a moving cutoff. q ≈ 0.7 is flat; more rings. */
export function filt(b: Buf, mode: "lp" | "hp" | "bp", hz: number | ((t: number) => number), q = 0.7): Buf {
  let a = 0, c = 0; const f = typeof hz === "number" ? null : hz; let g = Math.tan((Math.PI * Math.min(20000, typeof hz === "number" ? hz : hz(0))) / SR), k = 1 / q, d = 1 / (1 + g * (g + k));
  for (let i = 0; i < b.length; i++) {
    if (f && (i & 31) === 0) { g = Math.tan((Math.PI * Math.min(20000, Math.max(15, f(i / SR)))) / SR); d = 1 / (1 + g * (g + k)); }
    const v0 = b[i], v3 = v0 - c, v1 = d * a + g * d * v3, v2 = c + g * v1; a = 2 * v1 - a; c = 2 * v2 - c;
    b[i] = mode === "lp" ? v2 : mode === "bp" ? v1 * k : v0 - k * v1 - v2;
  }
  return b;
}
/** Soft clipping: loudness and weight without a higher peak. */
export function drive(b: Buf, k: number, bias = 0): Buf { const n = Math.tanh(k), o = Math.tanh(bias); for (let i = 0; i < b.length; i++) b[i] = (Math.tanh(b[i] * k + bias) - o) / n; return b; }
export function add(to: Buf, b: Buf, g = 1, at = 0): Buf { const o = Math.round(at * SR), n = Math.min(b.length, to.length - o); for (let i = Math.max(0, -o); i < n; i++) to[i + o] += b[i] * g; return to; }
/** Add into a loop: what runs over the end comes back at its start. */
export function wrap(to: Buf, b: Buf, g = 1, at = 0): Buf { const o = Math.round(at * SR), N = to.length; for (let i = 0; i < b.length; i++) to[(i + o + N) % N] += b[i] * g; return to; }
export function mix(s: number, ...l: [Buf, number, number?][]): Buf { const o = buf(s); for (const [b, g, at] of l) add(o, b, g, at ?? 0); return o; }
export function peak(b: Buf) { let p = 0; for (let i = 0; i < b.length; i++) { const v = Math.abs(b[i]); if (v > p) p = v; } return p; }
export function norm(b: Buf, to = 0.95): Buf { const p = peak(b); return p > 0 ? amp(b, to / p) : b; }
export function fade(b: Buf, a = 0.002, z = 0.02): Buf { const n = len(a), m = len(z); for (let i = 0; i < n && i < b.length; i++) b[i] *= i / n; for (let i = 0; i < m && i < b.length; i++) b[b.length - 1 - i] *= i / m; return b; }
export const reverse = (b: Buf): Buf => b.slice().reverse();
/** Struck metal: partials that do not fit together, each dying at its own rate. */
export function metal(s: number, hz: number, parts: number, seed: number, decay: number, spread = 1): Buf { const o = buf(s), r = rng(seed); for (let k = 0; k < parts; k++) { const f = hz * (1 + spread * (k * 1.37 + r() * 0.9)), g = 1 / (1 + k * 0.35), d = decay / (1 + k * 0.28), p = r() * 6.28; if (f > 16000) break; const w = (6.283185307 * f) / SR; for (let i = 0; i < o.length; i++) o[i] += Math.sin(i * w + p) * g * Math.exp((-6.9 * i) / (d * SR)); } return amp(o, 1 / Math.sqrt(parts)); }
/** Bits falling and burning: many tiny filtered clicks, denser at the start. */
export function crackle(s: number, n: number, seed: number, lo = 400, hi = 5000): Buf { const o = buf(s), r = rng(seed); for (let k = 0; k < n; k++) { const at = s * r() ** 2.2, f = lo * (hi / lo) ** r(), d = 0.004 + r() * 0.03, g = (0.2 + r() * 0.8) * (1 - at / s); const c = filt(amp(noise(d * 2, seed * 77 + k), env(0.0004, d)), "bp", f, 2.5); add(o, c, g, at); } return o; }
/** A falling body: the sub under every blast. */
export const thump = (s: number, from: number, to: number, bend: number, d: number, shape = 0.15): Buf => amp(osc(s, (t) => to + (from - to) * Math.exp(-t / bend), shape), env(0.0015, d));
/** Rough low noise (a brown-ish roar), its brightness falling. */
export const roar = (s: number, seed: number, from: number, to: number, bend: number, d: number, a = 0.002): Buf => amp(filt(noise(s, seed), "lp", (t) => to + (from - to) * Math.exp(-t / bend), 0.8), env(a, d));
