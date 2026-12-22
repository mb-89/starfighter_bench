// kit.ts — every sound effect as a recipe. The rule for anything that hits: three layers. A
// click you feel (under 10 ms), a body with real low end (30–120 Hz), and a tail that says how
// big it was. Machines (power, locks, shield) are short, dry and mechanical, never beeps.
import { gen, noise, osc, saw, env, amp, filt, drive, add, mix, norm, fade, reverse, metal, crackle, thump, roar, buf, type Buf } from "./dsp.ts";

export interface Recipe { id: string; gain: number; make: (v: number) => Buf[]; variants?: number; loop?: boolean }
const st = (l: Buf, r: Buf) => [l, r];
const tick = (f: number, d = 0.02, seed = 3) => filt(amp(noise(d * 3, seed), env(0.0003, d)), "bp", f, 1.6);

/** A blast. k: size (1 a fighter … 4 a warship). Stereo tails, one mono core. */
function blast(k: number, seed: number): Buf[] {
  const s = 0.9 + k * 1.05, core = buf(s);
  add(core, thump(s, 150 / k ** 0.35, 30 + 14 / k, 0.05 * k ** 0.6, 0.55 + 0.45 * k, 0.35), 1.15);
  add(core, thump(s, 58, 26, 0.4, 0.9 + 0.7 * k, 0), k > 1.5 ? 0.75 : 0.25, 0.03);
  add(core, drive(roar(s, seed, 5200, 160, 0.07 * k, 0.4 + 0.42 * k), 3.2), 0.62);
  add(core, amp(noise(0.012, seed + 1), env(0.0003, 0.008)), 0.85);
  if (k > 1.5) add(core, drive(roar(s, seed + 2, 1500, 90, 0.3, 1 + 0.6 * k, 0.09), 2), 0.6, 0.11); // the second wave
  add(core, metal(s, 92 / k, 9, seed, 0.6 + 0.3 * k, 1.1), 0.22);
  drive(core, 1.9, 0.08);
  const side = (q: number) => { const t = buf(s); add(t, crackle(s, Math.round(40 + 40 * k), seed * 3 + q, 300, 5200), 0.42, 0.05); add(t, roar(s, seed * 5 + q, 900, 120, 0.4 * k, 0.8 + 0.7 * k, 0.03), 0.4, 0.03); return add(t, core, 1); };
  return st(fade(norm(filt(side(1), "hp", 22)), 0.0005, 0.2), fade(norm(filt(side(2), "hp", 22)), 0.0005, 0.2));
}
/** One round from the ship's guns: a slug thrown by a coil. b: 0 light … 1 overloaded. */
function shot(b: number, v: number): Buf[] {
  const s = 0.34 + b * 0.24, o = buf(s), j = 1 + (v - 1.5) * 0.035;
  add(o, thump(s, (190 - 50 * b) * j, 46 - 8 * b, 0.022 + b * 0.012, 0.16 + b * 0.2, 0.4), 1);
  add(o, drive(roar(s, 20 + v, 7500, 300, 0.018, 0.1 + b * 0.09), 2.6), 0.55);
  add(o, metal(s, 410 * j, 6, 5 + v, 0.09, 0.8), 0.3); add(o, tick(3400, 0.004, v + 2), 0.9);
  add(o, metal(0.1, 1250 * j, 4, 9 + v, 0.03), 0.16, 0.055); // the breech closing
  return [fade(norm(filt(drive(o, 1.7), "hp", 28)), 0.0004, 0.05)];
}
/** The same guns held down: at over 300 rounds a second you do not hear shots, you hear one tearing sound. One second of it, every
 *  round a little different, its end laid over its start. n: rounds in it; b: 0 slugs, 1 shells. */
function burst(n: number, b: number): Buf[] {
  const tail = 0.25, o = buf(1 + tail), one = [0, 1, 2, 3].map((v) => { const s = 0.2, q = buf(s); add(q, thump(s, (230 - 70 * b) * (1 + (v - 1.5) * 0.05), 52 - 12 * b, 0.012, 0.045 + 0.03 * b, 0.4), 1); add(q, drive(roar(s, 40 + v, 6800 - 1500 * b, 420, 0.008, 0.035 + 0.02 * b), 2.4), 0.6); add(q, tick(3100 - 700 * b, 0.003, v + 2), 0.7); return q; });
  const dice = noise(1, 91); for (let i = 0; i < n; i++) add(o, one[i % 4], 0.78 + 0.3 * Math.abs(dice[i * 37] ?? 0), i / n + (dice[i * 53] ?? 0) * 0.0009);
  add(o, metal(1, 330, 5, 17, 0.8, 0.5), 0.05); const l = o.slice(0, 44100); for (let i = 0; i < tail * 44100; i++) l[i] += o[44100 + i] ?? 0;
  const twice = buf(2); twice.set(l); twice.set(l, 44100); // filtered as if it had run for a while: no seam
  return [norm(filt(drive(twice, 1.5), "hp", 32).slice(44100, 88200), 0.8)];
}
const servo = (s: number, a: number, b: number, seed: number) => filt(amp(saw(s, (t) => a + (b - a) * (t / s) ** 0.6), (t) => Math.sin(Math.PI * Math.min(1, t / s)) ** 0.5), "bp", (t) => (a + (b - a) * (t / s)) * 3.1, 1.4 + seed * 0.1);
const clunk = (hz: number, seed: number) => drive(mix(0.3, [thump(0.3, hz * 2.6, hz, 0.012, 0.13, 0.3), 1], [metal(0.3, hz * 5.3, 6, seed, 0.1), 0.45], [tick(2300, 0.005, seed), 0.7]), 1.6);

/** Loops: rendered longer, their end cross-faded into their start. */
function loop(s: number, f: (len: number) => Buf): Buf { const x = 0.35, b = f(s + x), o = b.slice(0, Math.round(s * 44100)), n = Math.round(x * 44100); for (let i = 0; i < n; i++) { const t = i / n; o[i] = o[i] * Math.sqrt(t) + (b[o.length + i] ?? 0) * Math.sqrt(1 - t); } return norm(o, 0.8); }

export const KIT: Recipe[] = [
  { id: "shot", gain: 0.34, variants: 4, make: (v) => shot(0, v) },
  { id: "guns", gain: 0.42, loop: true, make: () => burst(332, 0) },
  { id: "shells", gain: 0.55, loop: true, make: () => burst(332, 1) },
  { id: "shotBig", gain: 0.5, variants: 4, make: (v) => shot(1, v) },
  { id: "eshot", gain: 0.26, variants: 3, make: (v) => { const o = mix(0.3, [amp(osc(0.3, (t) => 300 + 1500 * Math.exp(-t / 0.03) + v * 30, 0.6), env(0.001, 0.13)), 0.6], [thump(0.3, 130, 60, 0.02, 0.16, 0.3), 0.8], [roar(0.3, 40 + v, 4000, 400, 0.02, 0.09), 0.6]); return [fade(norm(drive(o, 2)))]; } },
  { id: "eheavy", gain: 0.55, variants: 2, make: (v) => { const o = mix(0.9, [thump(0.9, 120, 38, 0.05, 0.6, 0.5), 1], [amp(filt(saw(0.9, (t) => 90 + 420 * Math.exp(-t / 0.05)), "lp", (t) => 300 + 3000 * Math.exp(-t / 0.08), 1.5), env(0.001, 0.35)), 0.6], [roar(0.9, 50 + v, 3000, 150, 0.05, 0.4), 0.7]); return [fade(norm(drive(o, 2.2)))]; } },
  { id: "echarge", gain: 0.42, variants: 2, make: (v) => { const f = v ? 146 : 220, o = mix(0.8, [amp(osc(0.8, (t) => f * (1 + 2.4 * Math.exp(-t / 0.045)), 0.5), env(0.001, 0.42)), 0.7], [amp(osc(0.8, (t) => f * 1.503 * (1 + 1.5 * Math.exp(-t / 0.05)), 0.3), env(0.001, 0.3)), 0.4], [thump(0.8, 110, 44, 0.03, 0.35, 0.3), 0.9], [roar(0.8, 60 + v, 6000, 500, 0.03, 0.14), 0.4]); return [fade(norm(drive(o, 1.8)))]; } },
  { id: "boom", gain: 0.72, variants: 4, make: (v) => blast(0.95 + v * 0.1, 101 + v) },
  { id: "bigBoom", gain: 1, variants: 3, make: (v) => blast(2.3 + v * 0.25, 131 + v) },
  { id: "breach", gain: 1.05, make: () => { const [l, r] = blast(3.2, 151), m = drive(mix(4.2, [metal(4.2, 41, 16, 7, 3.2, 0.9), 1], [filt(amp(saw(4.2, (t) => 47 - 9 * t / 4 + Math.sin(t * 17) * 3), env(0.02, 2.6)), "bp", 240, 2), 0.7]), 2); return st(norm(add(l, m, 0.5)), norm(add(r, m, 0.46, 0.011))); } }, // steel tearing
  { id: "coreDeath", gain: 1.15, make: () => { const s = 6.5, up = amp(filt(noise(1.1, 9), "bp", (t) => 90 + 1600 * (t / 1.1) ** 3, 1.2), (t) => (t / 1.1) ** 3); const make = (q: number) => { const o = buf(s); add(o, up, 0.8); for (const [at, k, sd] of [[1.1, 4, 171], [1.75, 2.6, 172], [2.3, 3.2, 173]] as const) add(o, blast(k, sd)[q], at === 1.1 ? 1 : 0.6, at); return fade(norm(drive(o, 1.5)), 0.001, 0.8); }; return st(make(0), make(1)); } },
  { id: "giant", gain: 1.25, make: () => { const s = 10, make = (q: number) => { const o = buf(s); add(o, thump(s, 46, 21, 1.4, 8, 0.25), 1.1, 0.02); add(o, drive(roar(s, 190 + q, 2600, 60, 1.1, 8, 0.01), 2.4), 0.9); for (let k = 0; k < 7; k++) add(o, blast(2.6 + (k % 3) * 0.6, 200 + k)[q], 0.65 - k * 0.05, k ? 0.35 + k * 0.62 : 0); add(o, crackle(s, 260, 230 + q, 150, 2600), 0.4, 0.2); return fade(norm(drive(o, 1.7)), 0.001, 2.5); }; return st(make(0), make(1)); } },
  { id: "flak", gain: 0.5, variants: 4, make: (v) => { const o = mix(1.1, [thump(1.1, 105 + v * 6, 40, 0.03, 0.45, 0.4), 1], [drive(roar(1.1, 80 + v, 1900, 130, 0.06, 0.6), 2.5), 0.7], [crackle(1.1, 24, 90 + v, 900, 5000), 0.25, 0.03]); return [fade(norm(drive(o, 1.8)))]; } },
  { id: "spark", gain: 0.2, variants: 4, make: (v) => [fade(norm(mix(0.22, [metal(0.22, 620 + v * 90, 7, 300 + v, 0.11), 0.6], [thump(0.22, 210, 90, 0.01, 0.07), 0.7], [tick(4200, 0.006, v), 0.8])))] },
  { id: "armour", gain: 0.3, variants: 3, make: (v) => [fade(norm(mix(0.6, [metal(0.6, 330 + v * 60, 9, 320 + v, 0.45, 0.7), 0.8], [amp(osc(0.5, (t) => 2300 * Math.exp(-t * 2.4) + 500), env(0.004, 0.32)), 0.12, 0.02], [thump(0.6, 160, 70, 0.012, 0.1), 0.8])))] },
  { id: "deflect", gain: 0.42, variants: 3, make: (v) => [fade(norm(mix(0.55, [amp(osc(0.55, (t) => 380 + v * 40 + 900 * t, 0.2), env(0.002, 0.26)), 0.45], [metal(0.55, 720 + v * 70, 6, 340 + v, 0.3, 0.6), 0.5], [thump(0.55, 170, 60, 0.02, 0.15, 0.2), 0.9], [roar(0.55, 350 + v, 9000, 1200, 0.03, 0.12), 0.35])))] },
  { id: "shieldHit", gain: 0.6, variants: 3, make: (v) => { const z = gen(0.7, (t) => Math.sin(6.283 * (62 + v * 4) * t) * (0.5 + 0.5 * Math.sign(Math.sin(6.283 * 117 * t)))); return [fade(norm(drive(mix(0.7, [amp(filt(z, "lp", (t) => 300 + 2600 * Math.exp(-t / 0.06), 1.2), env(0.001, 0.4)), 0.9], [thump(0.7, 140, 48, 0.03, 0.35, 0.3), 1], [roar(0.7, 360 + v, 5200, 300, 0.03, 0.16), 0.5]), 1.8)))]; } },
  { id: "hullHit", gain: 0.95, variants: 3, make: (v) => [fade(norm(drive(mix(1.2, [thump(1.2, 125, 36, 0.045, 0.7, 0.5), 1.2], [metal(1.2, 71 + v * 7, 12, 380 + v, 0.9, 0.9), 0.65], [drive(roar(1.2, 390 + v, 3300, 150, 0.04, 0.35), 3), 0.8], [crackle(1.2, 30, 395 + v, 700, 4200), 0.4, 0.06]), 2.3)))] },
  { id: "crash", gain: 1.05, variants: 2, make: (v) => [fade(norm(drive(mix(1.9, [thump(1.9, 100, 30, 0.07, 1.1, 0.5), 1.2], [metal(1.9, 49 + v * 5, 15, 400 + v, 1.5, 0.95), 0.9], [amp(filt(noise(1.9, 410 + v), "bp", (t) => 900 - 350 * t, 1.1), (t) => env(0.002, 0.9)(t) * (0.6 + 0.4 * Math.sin(t * 61))), 0.7], [roar(1.9, 414 + v, 5000, 160, 0.05, 0.5), 0.8]), 2.5)))] },
  { id: "rail", gain: 1.1, make: () => { const s = 3.2, core = drive(mix(s, [thump(s, 210, 27, 0.075, 2.0, 0.4), 1.25], [drive(roar(s, 430, 12000, 200, 0.05, 0.7), 4), 0.75], [amp(noise(0.02, 431), env(0.0002, 0.012)), 1], [amp(filt(saw(s, (t) => 55 + 700 * Math.exp(-t / 0.05)), "lp", (t) => 200 + 5000 * Math.exp(-t / 0.12), 1.6), env(0.001, 0.9)), 0.6]), 2.2), side = (q: number) => add(add(buf(s), core, 1), amp(filt(noise(s, 440 + q), "bp", (t) => 2600 * Math.exp(-t * 1.1) + 200, 1.3), env(0.05, 2.4)), 0.3, 0.03); return st(fade(norm(side(1)), 0.0003, 0.4), fade(norm(side(2)), 0.0003, 0.4)); } },
  { id: "railCharge", gain: 0.5, loop: true, make: () => [loop(1.6, (s) => drive(mix(s, [filt(saw(s, () => 55), "lp", 420, 2), 0.7], [saw(s, () => 55.6), 0.2], [amp(osc(s, () => 220, 0.7), (t) => 0.55 + 0.45 * Math.sign(Math.sin(6.283 * 20 * t))), 0.28], [filt(noise(s, 450), "bp", 1700, 3), 0.3]), 1.6))] },
  { id: "absorb", gain: 0.55, variants: 2, make: (v) => [fade(norm(mix(0.5, [reverse(amp(filt(noise(0.24, 460 + v), "bp", (t) => 2600 - 7000 * t, 1.5), env(0.004, 0.24))), 0.6], [amp(osc(0.5, (t) => (v ? 98 : 131) * (1 + t * 0.8), 0.5), env(0.12, 0.3)), 0.6], [thump(0.4, 120, 52, 0.02, 0.24, 0.2), 1, 0.17])))] },
  { id: "launch", gain: 0.55, variants: 3, make: (v) => { const s = 1.0; return [fade(norm(mix(s, [clunk(74, 470 + v), 0.8], [drive(amp(filt(noise(s, 475 + v), "bp", (t) => 500 + 2200 * Math.min(1, t * 5) - 1200 * t, 0.9), env(0.05, 0.8)), 2), 0.75, 0.05], [thump(s, 92, 45, 0.1, 0.5, 0.4), 0.7, 0.05])))]; } },
  { id: "flick0", gain: 0.5, make: () => [fade(norm(mix(0.42, [clunk(66, 500), 1], [servo(0.26, 90, 260, 1), 0.5, 0.01], [roar(0.4, 501, 2600, 300, 0.1, 0.35, 0.03), 0.4])))] },
  { id: "flick1", gain: 0.5, make: () => [fade(norm(mix(0.46, [clunk(52, 503), 1], [amp(osc(0.4, () => 104, 0.6), env(0.02, 0.4)), 0.4], [servo(0.2, 210, 120, 2), 0.35, 0.02])))] },
  { id: "flick2", gain: 0.5, make: () => [fade(norm(mix(0.36, [clunk(84, 505), 1], [clunk(112, 506), 0.8, 0.075], [servo(0.14, 160, 320, 3), 0.35])))] },
  { id: "flickMid", gain: 0.4, make: () => [fade(norm(mix(0.3, [clunk(72, 507), 1])))] },
  { id: "overload", gain: 0.85, variants: 3, make: (v) => { const f = [55, 41.2, 49][v], s = 1.7; return [fade(norm(drive(mix(s, [thump(s, f * 3, f * 0.72, 0.09, 1.1, 0.4), 1.2], [amp(filt(saw(s, (t) => f * (1 + 0.5 * Math.min(1, t * 4))), "lp", (t) => 250 + 3200 * Math.exp(-((t - 0.16) ** 2) / 0.03), 2), env(0.09, 1.1)), 0.8], [amp(filt(saw(s, (t) => f * 1.503 * (1 + 0.5 * Math.min(1, t * 4))), "lp", 1200), env(0.09, 0.9)), 0.35], [clunk(60, 510 + v), 0.9]), 2)), 0.001, 0.2)]; } },
  { id: "overheat", gain: 0.6, make: () => [fade(norm(mix(1.3, [clunk(58, 520), 1], [clunk(70, 521), 0.7, 0.11], [amp(filt(noise(1.3, 522), "bp", (t) => 5200 - 2600 * t, 0.9), env(0.05, 1.1)), 0.5, 0.05], [amp(osc(0.5, () => 185, 0.8), (t) => (t % 0.16 < 0.09 ? 0.6 : 0)), 0.3, 0.1])))] },
  { id: "cooled", gain: 0.42, make: () => [fade(norm(mix(0.36, [clunk(88, 530), 0.8], [clunk(118, 531), 1, 0.09])))] },
  { id: "lock", gain: 0.32, make: () => [fade(norm(mix(0.13, [amp(osc(0.13, () => 620, 0.7), env(0.001, 0.06)), 0.4], [clunk(150, 540), 0.7])))] },
  { id: "ping", gain: 0.5, make: () => [fade(norm(mix(1.3, [amp(osc(1.3, (t) => 233 + 30 * Math.exp(-t / 0.03), 0.2), env(0.002, 1.0)), 0.7], [amp(osc(1.3, () => 466.5), env(0.002, 0.5)), 0.25], [thump(0.5, 130, 50, 0.03, 0.3), 0.8])))] },
  { id: "polarity", gain: 0.55, variants: 2, make: (v) => [fade(norm(mix(0.4, [clunk(v ? 58 : 78, 550 + v), 0.9], [amp(filt(saw(0.4, (t) => (v ? 196 - 330 * Math.min(0.2, t) : 130 + 330 * Math.min(0.2, t))), "lp", 1300, 1.6), env(0.01, 0.32)), 0.5])))] },
  { id: "noShield", gain: 0.75, make: () => [fade(norm(drive(mix(1.2, [amp(filt(saw(1.2, (t) => 190 * Math.exp(-t * 1.9) + 24), "lp", (t) => 2400 * Math.exp(-t * 2.5) + 120, 1.7), env(0.002, 1.1)), 0.9], [crackle(0.8, 26, 560, 1500, 7000), 0.6], [thump(1.2, 110, 34, 0.06, 0.6, 0.3), 1]), 1.6)))] },
  { id: "salvage", gain: 0.42, make: () => [fade(norm(mix(0.4, [clunk(96, 570), 1], [amp(osc(0.32, (t) => 165 * (1 + Math.min(0.5, t * 4)), 0.5), env(0.01, 0.26)), 0.45, 0.03])))] },
  { id: "tipOpen", gain: 0.7, make: () => [fade(norm(mix(1.4, [amp(filt(saw(1.4, () => 73.4), "lp", (t) => 200 + 2600 * Math.min(1, t * 2.4), 2), (t) => (t < 0.6 ? (t / 0.6) ** 2 : Math.exp(-(t - 0.6) * 5))), 0.7], [amp(filt(saw(1.4, () => 110.2), "lp", 1500), (t) => (t < 0.6 ? (t / 0.6) ** 2 : Math.exp(-(t - 0.6) * 5))), 0.4], [thump(0.8, 110, 37, 0.05, 0.6, 0.3), 1.1, 0.58])))] },
  { id: "dead", gain: 1.1, make: () => { const [l, r] = blast(2.8, 590), d = amp(filt(saw(2.6, (t) => 150 * Math.exp(-t * 1.5) + 18), "lp", (t) => 1600 * Math.exp(-t * 1.4) + 90, 1.5), env(0.01, 2.4)); return st(norm(add(l, d, 0.6, 0.1)), norm(add(r, d, 0.6, 0.12))); } },
  { id: "respawn", gain: 0.7, make: () => [fade(norm(mix(1.1, [reverse(roar(0.7, 600, 2600, 100, 0.2, 0.7)), 0.8], [thump(0.5, 120, 38, 0.04, 0.45, 0.3), 1.2, 0.62])))] },
  { id: "roll", gain: 0.5, variants: 2, make: (v) => [fade(norm(mix(0.6, [amp(filt(noise(0.6, 610 + v), "bp", (t) => 260 + 1900 * Math.sin(Math.PI * Math.min(1, t / 0.5)), 1.1), (t) => Math.sin(Math.PI * Math.min(1, t / 0.55)) ** 1.5), 0.8], [thump(0.6, 80, 45, 0.12, 0.4, 0.3), 0.6], [clunk(80, 612), 0.4])))] },
  { id: "telegraph", gain: 0.55, make: () => [fade(norm(mix(0.8, [amp(filt(saw(0.8, (t) => 73 * (1 + 1.4 * (t / 0.8) ** 2)), "lp", (t) => 300 + 2600 * (t / 0.8) ** 2, 2.2), (t) => (t / 0.8) ** 1.6), 0.8], [amp(filt(noise(0.8, 620), "bp", (t) => 600 + 3400 * (t / 0.8) ** 2, 2), (t) => (t / 0.8) ** 2), 0.35])), 0.01, 0.05)] },
  { id: "empty", gain: 0.35, make: () => [fade(norm(mix(0.12, [clunk(130, 640), 1])))] },
  { id: "win", gain: 0.9, make: () => { const s = 7, side = (q: number) => { const o = buf(s); for (const [f, g] of [[36.7, 1], [73.4, 0.7], [110, 0.5], [146.8, 0.42], [185, 0.3], [220, 0.3]] as const) for (const d of [-1, 1]) add(o, amp(filt(saw(s, () => f * (1 + d * 0.0025 * (1 + q * 0.4))), "lp", (t) => 180 + 1500 * Math.exp(-((t - 0.7) ** 2) / 1.3), 0.9), (t) => Math.min(1, t / 0.25) * Math.exp(-Math.max(0, t - 1.5) * 0.75)), g * 0.3); return fade(norm(add(o, blast(3, 650)[q], 0.8)), 0.001, 1.5); }; return st(side(0), side(1)); } },
  { id: "warn", gain: 0.3, make: () => [fade(norm(mix(0.34, ...[0, 0.15].map((at): [Float32Array, number, number] => [amp(filt(saw(0.11, () => 740), "bp", 900, 1.4), env(0.004, 0.1)), 1, at]))))] },
  // ── what runs all the time ──
  { id: "engine", gain: 0.2, loop: true, make: () => [loop(3, (s) => drive(mix(s, [filt(saw(s, () => 41), "lp", 190, 1.2), 0.8], [filt(saw(s, () => 41.7), "lp", 240, 1.2), 0.6], [filt(noise(s, 700), "lp", 150), 1.6], [filt(noise(s, 701), "bp", 700, 0.8), 0.12]), 1.5))] },
  { id: "boost", gain: 0.5, loop: true, make: () => [1, 2].map((q) => loop(3, (s) => drive(mix(s, [filt(noise(s, 710 + q), "lp", 420, 0.9), 1.6], [filt(noise(s, 713 + q), "bp", 1300, 0.7), 0.35], [filt(saw(s, () => 55), "lp", 300, 1.5), 0.7]), 2.2))) },
  { id: "hum", gain: 0.3, loop: true, make: () => [loop(2, (s) => mix(s, [osc(s, () => 60, 0.6), 0.7], [osc(s, () => 120, 0.4), 0.3], [amp(filt(noise(s, 720), "bp", 2200, 3), (t) => 0.6 + 0.4 * Math.sin(6.283 * 7.5 * t)), 0.18]))] },
  { id: "reactor", gain: 0.6, loop: true, make: () => [1, 2].map((q) => loop(4, (s) => drive(mix(s, [amp(osc(s, () => 36.7, 0.4), (t) => 0.62 + 0.38 * Math.sin(6.283 * 1.25 * t)), 1], [amp(filt(saw(s, () => 73.4 + q * 0.3), "lp", 520, 2), (t) => 0.6 + 0.4 * Math.sin(6.283 * 1.25 * t + 0.6)), 0.55], [filt(noise(s, 730 + q), "bp", 240, 1.2), 0.5]), 1.5))) },
  { id: "beam", gain: 0.6, loop: true, make: () => [loop(2, (s) => drive(mix(s, [filt(saw(s, () => 82), "lp", 1300, 1.4), 0.8], [saw(s, () => 82.8), 0.35], [filt(noise(s, 740), "bp", 2600, 1.4), 0.35], [osc(s, () => 41, 0.3), 0.9]), 2.4))] },
  { id: "fire", gain: 0.8, loop: true, make: () => [1, 2].map((q) => loop(4, (s) => drive(add(mix(s, [filt(noise(s, 750 + q), "lp", 210, 0.8), 2.2], [amp(filt(noise(s, 753 + q), "bp", 620, 0.8), (t) => 0.7 + 0.3 * Math.sin(t * 13 + q) * Math.sin(t * 7.1)), 0.6]), crackle(s, 90, 757 + q, 400, 4200), 0.3), 2.2))) },
];

/** The room: what every sound is sent through. metal: a steel tunnel; open: just a slap of size. */
export function room(kind: "metal" | "open"): Buf[] { return [1, 2].map((q) => { const s = kind === "metal" ? 2.4 : 1.5, b = filt(amp(noise(s, 800 + q), env(0.004, kind === "metal" ? 2.2 : 1.3)), "lp", (t) => (kind === "metal" ? 3800 : 1500) * Math.exp(-t * 1.6) + 260); if (kind === "metal") { add(b, metal(s, 131, 10, 803 + q, 1.6, 0.8), 0.22); for (let k = 1; k < 7; k++) add(b, tick(1500 / k + 300, 0.006, k + q), 1.2 / k, k * 0.043 + q * 0.004); } return norm(filt(b, "hp", 70), 0.5); }); }
void reverse;
