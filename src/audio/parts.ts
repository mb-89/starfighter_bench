// parts.ts — the stock on the sound designer's shelf. Nearly every recipe is a
// handful of the same ingredients in different proportions: a pitched drop for
// weight, a burst of shaped noise for air, struck metal for the machinery, a
// scatter of fragments, a slow random wobble to keep long sounds alive. Naming
// them once keeps the recipes short enough to read as a description of the
// sound.
import { Kit, type Env, type FilterKind, type Mono, perc, glide } from "./dsp.ts";

/** One struck mode of a metal body: [frequency in Hz, seconds to ring down, level]. */
export type Partial = readonly [number, number, number];

/** The weight under a hit: a sine dropping `from` → `to` Hz over `fall` seconds, struck, with a little grit. */
export function thump(k: Kit, from: number, to: number, fall: number, decay: number, grit = 1.5): Mono {
  const o = k.buf(decay * 7 + 0.02);
  k.sine(o, glide(from, to, fall), perc(0.0015, decay));
  return k.drive(o, grit);
}

/** Shaped noise: the air of a hit, a hiss, a whoosh. */
export function air(k: Kit, seconds: number, amp: Env, kind: FilterKind, freq: Env, q = 0.707): Mono {
  const o = k.buf(seconds);
  k.noise(o, amp);
  return k.filter(o, kind, freq, q);
}

/** A few milliseconds of bright noise: contact. */
export function click(k: Kit, above = 4000, decay = 0.002): Mono {
  return air(k, decay * 8 + 0.002, perc(0.0001, decay), "highpass", above);
}

/** A small clear bell: one FM note added into `out`, `at` seconds in, ringing for about `ring` seconds. */
export function bell(k: Kit, out: Mono, hz: number, at: number, ring: number, level = 0.8): void {
  const note = k.buf(ring * 5);
  k.fm(note, hz, 3.5, perc(0.001, ring * 0.4, 1.4), perc(0.002, ring));
  k.mix(out, note, level, at);
}

/** Fragments: `count` tiny glassy ticks between `lo` and `hi` Hz, crowded at first and thinning out over `span`. */
export function debris(k: Kit, count: number, span: number, lo: number, hi: number): Mono {
  const o = k.buf(span + 0.08);
  for (let i = 0; i < count; i++) {
    const u = k.rand();
    k.ring(o, k.range(lo, hi), k.range(0.008, 0.03), (1 - u) * k.range(0.3, 1), span * u * u);
  }
  return o;
}

/** Rubble: `count` dull knocks of filtered noise, thinning out over `span` (rock, wreckage). */
export function rubble(k: Kit, count: number, span: number, lo: number, hi: number): Mono {
  const o = k.buf(span + 0.12);
  for (let i = 0; i < count; i++) {
    const u = k.rand();
    const knock = air(k, 0.08, perc(0.0004, k.range(0.006, 0.02)), "lowpass", k.range(lo, hi));
    k.mix(o, knock, (1 - u) * k.range(0.4, 1), span * u * u);
  }
  return o;
}

/** A slow random wander between `lo` and `hi`, around `rate` Hz: flutter, heave, unsteady machinery. */
export function wobble(k: Kit, rate: number, lo: number, hi: number): (t: number) => number {
  const a = k.range(0.7, 1.3) * rate, b = k.range(1.7, 2.6) * rate, c = k.range(0.21, 0.43) * rate;
  const pa = k.rand() * 6.283, pb = k.rand() * 6.283, pc = k.rand() * 6.283;
  const mid = (lo + hi) / 2, half = (hi - lo) / 2;
  return (t) => mid + half * (0.5 * Math.sin(6.283 * a * t + pa) + 0.3 * Math.sin(6.283 * b * t + pb) + 0.2 * Math.sin(6.283 * c * t + pc));
}

/** An explosion's core: a sub drop, a body of noise closing down, a crack on top. `size` 0.5 (pop) … 2 (huge). */
export function explosion(k: Kit, seconds: number, size: number, bright: number): Mono {
  const o = k.buf(seconds);
  const sub = k.buf(Math.min(seconds, 0.4 + size * 0.9));
  k.sine(sub, glide(150 / Math.sqrt(size), 30 + 14 / size, 0.1 + 0.14 * size), perc(0.003, 0.12 + 0.24 * size));
  k.mix(o, k.drive(sub, 1.8), 1);
  k.mix(o, air(k, Math.min(seconds, 0.5 + size), perc(0.002, 0.1 + 0.2 * size), "lowpass", glide(bright, 140 + 120 / size, 0.2 + 0.3 * size)), 0.9);
  k.mix(o, air(k, 0.15, perc(0.0002, 0.012 + 0.01 * size), "bandpass", bright * 0.7, 0.6), 0.7);
  return o;
}
