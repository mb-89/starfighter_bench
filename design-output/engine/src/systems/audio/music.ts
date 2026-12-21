// music.ts — the score, drums first. Each piece is a set of layers of the same length that loop
// together; the game fades layers in and out with the fight, always on the beat they share.
//   level   140 bpm, eight bars: war drums, a running ostinato, a hard bass that comes last
//   boss    its own theme: 132 bpm in seven, a bell-metal anvil and a falling three-note call
//   escape  172 bpm: no rest anywhere
// The title and the warp have no music.
import { osc, saw, noise, env, amp, filt, drive, add, wrap, mix, norm, metal, thump, roar, buf, rng, len, type Buf } from "./dsp.ts";

export interface Layer { id: string; piece: "level" | "boss" | "escape"; gain: number; make: () => Buf[] }
export const TEMPO = { level: 140, boss: 132, escape: 172 };
const STEPS = { level: 128, boss: 112, escape: 128 }; // sixteenths in the loop (boss: eight bars of 7/8)
export const LENGTH = { level: (128 * 15) / 140, boss: (112 * 15) / 132, escape: (128 * 15) / 172 };

// ── the drums: skins with a pitch that drops, wood on the rim, iron ──
const cache = new Map<string, Buf>();
const once = (k: string, f: () => Buf) => { let b = cache.get(k); if (!b) cache.set(k, (b = norm(f(), 1))); return b; };
const daiko = (v = 0) => once("d" + v, () => drive(mix(1.6, [thump(1.6, 118 + v * 5, 43 + v * 2, 0.035, 1.25, 0.25), 1.2], [thump(1.6, 205, 88, 0.02, 0.5, 0.1), 0.45], [roar(1.6, 900 + v, 2100, 160, 0.03, 0.28), 0.55], [amp(noise(0.01, 903 + v), env(0.0003, 0.006)), 0.5]), 1.7));
const taiko = (hz: number, v = 0) => once(`t${hz}_${v}`, () => drive(mix(0.7, [thump(0.7, hz * 1.9, hz, 0.018, 0.42, 0.15), 1], [thump(0.7, hz * 3.1, hz * 1.62, 0.012, 0.2), 0.4], [roar(0.7, 910 + v, 3400, 260, 0.014, 0.12), 0.6]), 1.6));
const rim = (v = 0) => once("r" + v, () => mix(0.09, [amp(filt(noise(0.09, 920 + v), "bp", 1750 + v * 160, 3), env(0.0004, 0.05)), 1], [amp(osc(0.09, () => 830 + v * 40), env(0.0005, 0.04)), 0.5]));
const hat = (v = 0) => once("h" + v, () => amp(filt(noise(0.07, 930 + v), "hp", 6500), env(0.001, 0.05)));
const kick = () => once("k", () => drive(mix(0.38, [thump(0.38, 230, 47, 0.017, 0.3, 0.2), 1.2], [amp(noise(0.006, 940), env(0.0002, 0.004)), 0.6]), 1.8));
const snare = (v = 0) => once("s" + v, () => drive(mix(0.4, [thump(0.4, 240, 150, 0.012, 0.16), 0.7], [amp(filt(noise(0.4, 945 + v), "bp", 2100, 0.6), env(0.0008, 0.26)), 1]), 1.8));
const anvil = (v = 0) => once("a" + v, () => mix(0.9, [metal(0.9, 480 + v * 55, 9, 950 + v, 0.7, 0.72), 0.7], [thump(0.9, 170, 80, 0.012, 0.18, 0.2), 0.6]));
const crash = () => once("c", () => mix(2.6, [amp(filt(noise(2.6, 955), "hp", 3200), env(0.002, 2.2)), 0.6], [metal(2.6, 610, 14, 956, 1.9, 0.6), 0.5]));
const hz = (n: number) => 36.708 * 2 ** (n / 12); // from low D
/** Low brass, many of it: detuned saws that open and close. */
const braam = (n: number, s: number, bright = 1) => once(`b${n}_${s}_${bright}`, () => { const o = buf(s + 0.6); for (const [m, g] of [[1, 1], [2, 0.8], [3, 0.35], [4, 0.3]] as const) for (const d of [-0.006, 0.0015, 0.007]) add(o, saw(s + 0.6, () => hz(n) * m * (1 + d), 0.37 * m + d * 50), g / 3); return drive(amp(filt(o, "lp", (t) => 140 + 1500 * bright * Math.min(1, t / 0.07) * Math.exp(-t * (1.6 / s)), 1.1), (t) => Math.min(1, t / 0.03) * (t < s ? 1 : Math.max(0, 1 - (t - s) / 0.55))), 2.2); });

function grid(piece: keyof typeof STEPS) {
  const L = buf(LENGTH[piece]), R = buf(LENGTH[piece]), dt = 15 / TEMPO[piece], r = rng(STEPS[piece] + piece.length);
  /** Place a hit on sixteenth k; a human hand is never exactly on it. */
  const hit = (b: Buf, k: number, g: number, pan = 0, tight = 0.002) => { const at = k * dt + (r() - 0.3) * tight, h = g * (0.92 + r() * 0.16); wrap(L, b, h * Math.sqrt((1 - pan) / 2) * 1.414, at); wrap(R, b, h * Math.sqrt((1 + pan) / 2) * 1.414, at); };
  return { L, R, dt, r, hit, out: (k = 1.3) => { const p = Math.max(1e-6, L.reduce((a, v) => Math.max(a, Math.abs(v)), 0), R.reduce((a, v) => Math.max(a, Math.abs(v)), 0)); amp(L, 1 / p); amp(R, 1 / p); return [drive(L, k), drive(R, k)]; } };
}
/** A bass line on sixteenths: short, hard notes with a fast filter. */
function bass(piece: keyof typeof STEPS, note: (k: number) => [number, number] | null, cut: (k: number) => number): Buf {
  const o = buf(LENGTH[piece]), dt = 15 / TEMPO[piece];
  for (let k = 0; k < STEPS[piece]; k++) { const n = note(k); if (!n) continue; const s = dt * 1.05, f = hz(n[0]), c = cut(k); const b = mix(s, [saw(s, () => f), 0.7], [osc(s, () => f, 0.35), 0.8]); wrap(o, amp(filt(b, "lp", (t) => 90 + c * Math.exp(-t / 0.035), 1.7), (t) => Math.min(1, t / 0.002) * Math.min(1, Math.max(0, (s - t) / 0.012)) * Math.exp(-t * 5)), n[1], k * dt); }
  return drive(norm(o), 1.9);
}
const ROOTS = [0, 0, 0, 1, 0, 0, -4, -2]; // eight bars over low D: D D D E♭ D D B♭ C

export const SCORE: Layer[] = [
  { id: "level.ground", piece: "level", gain: 0.5, make: () => { const { L, R, hit, out, dt } = grid("level"); // the drone and the great drum
    for (let b = 0; b < 8; b++) { hit(daiko(0), b * 16, 1); if (b % 2) hit(daiko(1), b * 16 + 10, 0.72); hit(daiko(2), b * 16 + 13, 0.5); if (b === 7) for (const k of [8, 11, 14]) hit(daiko(1), 112 + k, 0.85);
      for (const [q, B] of [[0, L], [1, R]] as const) { const s = 16 * dt + 0.3, f = hz(ROOTS[b] + 12); wrap(B, amp(filt(mix(s, [saw(s, () => f * (1 + 0.003 * (q ? 1 : -1))), 0.6], [saw(s, () => f * 1.4983), 0.3], [saw(s, () => f * 0.5), 0.5]), "lp", (t) => 230 + 170 * Math.sin((3.1416 * t) / s), 1.1), (t) => Math.min(1, t / 0.25) * Math.min(1, (s - t) / 0.3)), 0.24, b * 16 * dt); } }
    return out(1.4); } },
  { id: "level.run", piece: "level", gain: 0.42, make: () => { const { hit, out } = grid("level"); // the ostinato: a gallop passed between the hands
    const A = [1, 0, 0.55, 0.6, 0.9, 0, 0.5, 0, 0.95, 0.45, 0.55, 0, 0.9, 0, 0.6, 0.7], B = [1, 0.4, 0, 0.7, 0, 0.7, 0.9, 0, 0.6, 0.5, 0.95, 0, 0.8, 0.5, 0.7, 0.8];
    for (let k = 0; k < 128; k++) { const b = k >> 4, p = b % 4 === 3 ? B : A, v = p[k & 15]; if (v) hit(taiko(k % 4 === 0 ? 86 : k % 3 ? 118 : 104, k % 3), k, v * 0.85, k % 2 ? 0.45 : -0.45); if (k % 4 === 2) hit(rim(k % 3), k, 0.34, 0.6); if (b === 7 && (k & 15) > 7) hit(taiko(140, 1), k, 0.4 + 0.07 * (k & 7), -0.2); }
    return out(1.4); } },
  { id: "level.drive", piece: "level", gain: 0.44, make: () => { const { L, R, hit, out } = grid("level"); // kick on every beat, the bass between
    const b = bass("level", (k) => (k % 4 === 0 ? null : [ROOTS[k >> 4] + ((k & 15) === 14 ? 12 : (k & 31) === 27 ? 3 : 0), 1]), (k) => 900 + 700 * Math.sin((k / 128) * 6.283) + (k % 4 === 3 ? 500 : 0)); add(L, b, 0.62); add(R, b, 0.62);
    for (let k = 0; k < 128; k += 4) { hit(kick(), k, 1, 0, 0); if (k % 8 === 4) hit(snare(k % 3), k, 0.5); hit(hat(k % 2), k + 2, 0.32, 0.3); } for (let k = 1; k < 128; k += 2) hit(hat(1), k, 0.13, -0.4);
    return out(1.6); } },
  { id: "level.war", piece: "level", gain: 0.42, make: () => { const { hit, out } = grid("level"); // everything: brass and iron
    [[0, 0, 5], [16, 0, 3], [28, 1, 2], [48, 1, 5], [64, 0, 5], [80, 7, 3], [96, -4, 5], [112, -2, 5]].forEach(([k, n, s], i) => { hit(braam(n + 12, s * 0.25), k, 0.8, -0.35); hit(braam(n + 12.06, s * 0.25), k, 0.8, 0.35); hit(anvil(i % 3), k, 0.4, 0.5); }); hit(crash(), 0, 0.5, 0.2); hit(crash(), 64, 0.4, -0.3); for (let k = 0; k < 128; k += 16) for (const o of [3, 6, 11]) hit(taiko(72, 2), k + o, 0.75, o % 2 ? 0.3 : -0.3);
    return out(1.5); } },
  // the reactor: seven eighths to a bar, so it never sits still
  { id: "boss.ground", piece: "boss", gain: 0.52, make: () => { const { L, R, hit, out, dt } = grid("boss");
    for (let b = 0; b < 8; b++) { const k = b * 14; hit(daiko(0), k, 1); hit(daiko(1), k + 4, 0.7); hit(daiko(2), k + 8, 0.8); hit(daiko(1), k + 11, 0.5); hit(anvil(b % 3), k, 0.42, 0.5); hit(anvil(2), k + 8, 0.2, -0.5);
      for (const [q, B] of [[0, L], [1, R]] as const) { const s = 14 * dt + 0.2; wrap(B, amp(filt(mix(s, [saw(s, () => hz(12) * (1 + 0.004 * (q ? 1 : -1))), 0.5], [saw(s, () => hz(13) * (1 - 0.002 * q)), 0.3], [osc(s, () => hz(0), 0.5), 0.7]), "lp", (t) => 200 + 260 * (t / s) ** 2, 1.4), (t) => Math.min(1, t / 0.1) * Math.min(1, (s - t) / 0.2)), 0.26, b * 14 * dt); } }
    return out(1.5); } },
  { id: "boss.call", piece: "boss", gain: 0.46, make: () => { const { hit, out } = grid("boss"); // the call: D, E♭ falling to A, then lower each time
    const call = [[0, 12, 6], [8, 13, 5], [14, 7, 12]]; for (let p = 0; p < 4; p++) for (const [k, n, s] of call) { const m = n - [0, 0, 1, 4][p]; hit(braam(m, s * 0.12, 1.5), p * 28 + k, 1, -0.4); hit(braam(m + 0.07, s * 0.12, 1.5), p * 28 + k, 1, 0.4); hit(braam(m - 12, s * 0.12, 0.8), p * 28 + k, 0.8); }
    hit(crash(), 0, 0.4, 0.3); return out(1.6); } },
  { id: "boss.run", piece: "boss", gain: 0.46, make: () => { const { L, R, hit, out } = grid("boss");
    const b = bass("boss", (k) => { const j = k % 14; return j === 0 || j === 4 || j === 8 ? null : [[0, 0, 0, 1, 0, 0, -1, -4][Math.floor(k / 14)] + (j === 13 ? 6 : 0), 1]; }, (k) => 1100 + 900 * ((k % 28) / 28)); add(L, b, 0.6); add(R, b, 0.6);
    for (let k = 0; k < 112; k++) { const j = k % 14; if (j === 0 || j === 4 || j === 8) hit(kick(), k, 1, 0, 0); if (j === 6 || j === 11) hit(snare(k % 2), k, 0.55); hit(taiko(j % 3 ? 122 : 92, k % 3), k, j % 2 ? 0.32 : 0.55, k % 2 ? 0.55 : -0.55); if (k % 2) hit(hat(0), k, 0.16, 0.4); }
    return out(1.6); } },
  { id: "escape.run", piece: "escape", gain: 0.56, make: () => { const { L, R, hit, out } = grid("escape");
    const b = bass("escape", (k) => (k % 4 === 0 ? null : [[0, 0, 3, 3, 5, 5, 6, 7][k >> 4], 1]), (k) => 900 + 1700 * (k / 128)); add(L, b, 0.6); add(R, b, 0.6);
    for (let k = 0; k < 128; k++) { if (k % 4 === 0) hit(kick(), k, 1, 0, 0); if (k % 8 === 4) hit(snare(k % 3), k, 0.6); hit(taiko([88, 124, 104, 140][k % 4], k % 3), k, [0.75, 0.35, 0.55, 0.45][k % 4], k % 2 ? 0.6 : -0.6); if (k % 4 === 2) hit(hat(0), k, 0.3, 0.3); if (k % 16 === 0) hit(daiko(k % 3), k, 0.9); if (k >= 112 && k % 2 === 0) hit(snare(1), k, 0.3 + (k - 112) * 0.03); }
    return out(1.7); } },
  { id: "escape.war", piece: "escape", gain: 0.44, make: () => { const { hit, out } = grid("escape");
    [0, 0, 3, 3, 5, 5, 6, 7].forEach((n, b) => { for (const [k, s] of [[0, 0.5], [6, 0.35], [12, 0.25]]) { hit(braam(n + 12, s, 1.6), b * 16 + k, 0.8, -0.4); hit(braam(n + 12.07, s, 1.6), b * 16 + k, 0.8, 0.4); } hit(anvil(b % 3), b * 16, 0.4, 0.4); hit(anvil(1), b * 16 + 10, 0.25, -0.4); }); hit(crash(), 0, 0.5); hit(crash(), 64, 0.5, 0.3);
    return out(1.6); } },
];
void len;
