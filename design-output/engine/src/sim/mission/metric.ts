// metric.ts — how hard a bend and a track are (docs/TRACKS.md), in three measures that a person has limits for:
//   time    a bend is two inputs, turning in and letting go, and each has a window: so long may it come too early or too late before a
//           rail is hit whatever one does. The more tools (air brake, brake), the longer the windows. A bend's colour is the least tool
//           with which its windows are long enough. This counts most when one does not know the track.
//   inputs  how many a second between one bend and the next. Knowing the track does not help there.
//   stick   how far it is over on the best line: how calm the hands of somebody are who knows the track by heart.
// No test drivers here: it is quick enough to search with (bends made to order: maker.ts); test drivers (driver.ts) check what comes out.
import { alone, isBend, type Laid, type Stretch, WIDE } from "./draft.ts"; import { arrive, BUSY, inputs, letGo, put } from "./driver.ts"; import { foresee } from "./glide.ts"; import { bit } from "./track.ts"; import * as params from "../../core/params.ts";

/** What a person needs (s): about as long as it takes to react to something seen. The owner lets go up to 0.2 s after a bend is over. */
export const LIMIT = 0.24;
const LEVELS = [1, 0.85, 0.7, 0.55, 0.42, 0.3], GRID = 1 / 60, MOST = 1.2;
/** in, out: the windows (s); late: the last moment to turn in, counted from where the bend begins. */
export interface Windows { in: number; out: number; late: number }
/** Turning in: the ship comes in the middle, the stick goes over once and stays, as far as suits best, for a second or to the bend's end. enough: no need to look further. */
export function turnIn(q: Stretch, tier: number, enough = MOST): { in: number; late: number } {
  const { bends: [b] } = alone(q), v = arrive(tier), e = -Math.sign(b.turn), lean = tier & 1, w = put(b.from - 200, v), m = w.m!, p = bit(b.from - 200), far = Math.min(1, (b.to - b.from) / v + 0.1), x0 = w.ship.x, z0 = p.z; let best = 0, late = -1.2;
  const ok = (x: number, t: number) => { const d = 200 + v * t, X = x0 + p.fx * d, Z = z0 + p.fz * d; m.hs = b.from + v * t; const a = bit(m.hs), u = (X - a.x) * a.fz - (Z - a.z) * a.fx; if (Math.abs(u) > a.w - 4.2) return false; m.hand = [e * x, lean, 0, 1]; const o = foresee(m, X, far + Math.max(0, -t), Z); if (o.hit || !o.end) return !o.hit;
    // and out of it: with the stick right over it must come round before the outer rail
    const l = o.way[o.way.length - 1], z = foresee({ ...m, ...o.end, hand: [e, lean, 0, 1] } as typeof m, l[0], 0.9, l[1]); if (!z.hit) return true; const y = z.way[z.way.length - 1], c = bit(y[2]); return ((y[0] - c.x) * c.fz - (y[1] - c.z) * c.fx) * e > 0; };
  for (const x of LEVELS) { let run = 0; for (let t = -0.8; t < 0.8; t += GRID) { if (ok(x, t)) { run += GRID; if (run > best) best = run; if (t > late) late = t; if (enough < MOST && best >= enough) break; } else run = 0; } if (best >= enough) break; } return { in: Math.min(MOST, best), late };
}
export const windows = (q: Stretch, tier: number): Windows => ({ ...turnIn(q, tier), out: letGo(q, tier) });
/** Whether that tool leaves so much time (s). */
export const leaves = (q: Stretch, tier: number, time: number) => letGo(q, tier) >= time && turnIn(q, tier, time).in >= time;
export const least = (o: Windows) => Math.min(o.in, o.out);
/** The colour: the least tool that leaves enough time (0 stick, 1 air brake, 2 brake, 3 both; 4: none does), and its windows. */
export function colour(q: Stretch): Windows & { tier: number } { let o: Windows = { in: 0, out: 0, late: NaN }; for (let T = 0; T < 4; T++) if (leaves(q, T, LIMIT)) return { ...windows(q, T), tier: T }; o = windows(q, 3); return { ...o, tier: 4 }; }

/** How hard a bend is: 1 is as much as a person can do, by time or by inputs. */
export const strain = (window: number, load: number) => Math.max(LIMIT / Math.max(0.02, window), load / BUSY);
/** Inputs a second between two bends that far apart (m, middle of the hands' time: until the last moment to turn in). */
export const loadOf = (turn: number, tier: number, late: number, gap: number, turn0: number, tier0: number) => inputs(turn, tier, turn0, tier0) / Math.max(0.05, gap / 165 + late);
/** A narrow road asks for some care even where it goes straight on. */
const care = (w: number) => Math.min(1, 2.5 / Math.max(2.5, w - 4.2));

// ── over the length of a track (the owner's idea): two sums that rise and fall ──
export const BEAT = 0.1;
/** strain: rises while it is hard, cools down while it is easy; at 1 it has been too much for too long. boredom: rises while nothing happens and there is no strain left to cool down; at 1 it is boring. */
export interface Mood { strain: number; boredom: number }
/** `sec` seconds of something that hard (0 … 1). */
export function feel(m: Mood, hard: number, sec: number) {
  for (let t = 0; t < sec; t += BEAT) { m.strain = Math.max(0, m.strain + ((hard - (hard > 0.5 ? 0.5 : 0.45)) * BEAT) / (hard > 0.5 ? 5 : 6)); if (hard > 0.5) m.boredom = Math.max(0, m.boredom - 0.5 * BEAT); else if (hard > 0.3) m.boredom = Math.max(0, m.boredom - 0.25 * BEAT); else if (m.strain < 0.15) m.boredom += (0.3 - hard) * BEAT; }
}
/** Both along the track, every BEAT seconds; a ring as somebody feels it who is on the second lap. hard: by bend. */
export function moods(l: Laid, hard: number[]): Mood[] {
  const o = l.ribbon.id * 10000, m: Mood = { strain: 0, boredom: 0 }; let line: Mood[] = []; for (let lap = 0; lap < (l.ribbon.closed ? 2 : 1); lap++) { line = []; for (let s = 0; s < l.ribbon.length; s += 170 * BEAT) { let e = care(bit(o + s).w); l.bends.forEach((b, i) => { if (o + s > b.from - 70 && o + s < b.tail) e = Math.max(e, hard[i] || 0); }); feel(m, e, BEAT / 2); line.push({ ...m }); } } return line;
}
/** How hard a whole track is, 0 … 100: its hard bends (the hardest tenth), the most strain that adds up on it, and the strain over all of it. The shares are chosen, not measured. */
export function overall(hard: number[], line: Mood[]): number {
  if (!hard.length || !line.length) return 0; const h = [...hard].sort((a, b) => b - a), n = Math.max(1, Math.round(h.length / 10)), top = h.slice(0, n).reduce((a, b) => a + b, 0) / n, most = Math.max(...line.map((m) => m.strain)), mean = line.reduce((a, m) => a + m.strain, 0) / line.length; return Math.round(100 * (0.45 * Math.min(1.2, top) + 0.3 * Math.min(1.2, most) + 0.25 * Math.min(1.2, mean * 1.6)));
}
/** How much strain a track that hard may let add up before it gives a rest: an easy one little, a hard one nearly all a person has. */
export const allowed = (hard: number) => 0.15 + 0.75 * hard;
export { isBend, WIDE };
