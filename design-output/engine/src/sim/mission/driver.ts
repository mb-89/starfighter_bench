// driver.ts — hands that drive the glider, to find out how hard a road is (docs/TRACKS.md): for the track workshop and for tools/rate*.ts.
// They look at the curve drawn ahead (foresee, glide.ts) and take the stick that keeps it nearest to their line and off the rails.
import { step, worldAt } from "../step.ts";
import type { World } from "../world.ts";
import { BTN } from "../../core/input.ts";
import * as params from "../../core/params.ts";
import { newTraining } from "./index.ts";
import { TRAIN } from "./ground.ts";
import { foresee } from "./glide.ts";
import { bit, RIBBON, ribbonOf } from "./track.ts";
import { alone, type Draft, isBend, lay, type Stretch, type Turn } from "./draft.ts";

/** What each colour allows: 0 the stick, 1 the air brake too, 2 the brake, 3 both (4: nothing gets round). */
export const TIERS = ["steer", "bank", "brake", "both"] as const;
const HANDS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
let fresh = ""; const base = () => (fresh ||= (() => { const w = worldAt("level", 0); newTraining(w); return JSON.stringify(w); })());
/** Puts a ship on the road at s, in the middle, that fast. */
export function put(s: number, v = 180): World {
  const w = JSON.parse(base()) as World, m = w.m!, q = w.ship, b = bit(s); Object.assign(m, { t: 600, auth: 1, pw: [1, 0, 0], gl: 2, hs: s, way: 1, run: 3, thr: 45, hug: 1, phug: 1, d: TRAIN.d + b.z, pd: TRAIN.d + b.z, gv: [b.fx * v, b.fz * v] });
  q.x = q.px = b.x; q.y = q.py = b.y + 3.2; m.head = m.look = m.plook = Math.atan2(-b.fx, b.fz); w.speed = v; return w;
}
/** delay: how long until it answers to what has gone wrong (s); flick: how long the stick takes from one side to the other (s); err: how far off it is. What a person can do is a guess so far. */
export interface Skill { delay: number; flick: number; err: number }
export const SKILL: Record<"machine" | "good" | "ordinary" | "beginner", Skill> = { machine: { delay: 0, flick: 0.01, err: 0 }, good: { delay: 0.2, flick: 0.12, err: 0.15 }, ordinary: { delay: 0.25, flick: 0.18, err: 0.25 }, beginner: { delay: 0.3, flick: 0.25, err: 0.35 } };
/** How far (m) their line leaves the middle at the most: all of a road 32 m wide. On a wider one they keep the rest as room. */
const SWING = 10.6;
/** How long they think they will do the one thing before the other (s), and what the other may be. */
const FIRST = 0.4, THEN = [-1, -0.5, 0, 0.5, 1];
/** Which bend a bump at s belongs to: being carried wide out of one counts for that one. */
export function whose(B: Turn[], s: number): number { const j = B.findIndex((q) => s < q.tail); if (j < 0) return B.length - 1; const o = B[j - 1]; return o && s - o.tail < Math.min(110, (B[j].from - o.tail) / 2) ? j - 1 : j; }

/** Drives over all the bends, as a person who knows the road: which it hit at, and where in the road each began (−1 inside … 1 outside). tier: what each may be driven with. wide: how much of the road its line uses.
 *  blind: until so many seconds after the (only) bend has begun, the hands do nothing (below 0: before it). */
export function through(B: Turn[], tier: number[], k: Skill, seed = 1, wide = 0.3, s0 = 0, blind = -99): { hit: boolean[]; at: number[] } {
  const o = ribbonOf(B[0].from).id * RIBBON, w = put(o + Math.max(s0, 10)), m = w.m!, s = w.ship, slow = params.get("glide.brake"), hit = B.map(() => false), at = B.map(() => NaN), end = B[B.length - 1].tail; let r = seed * 7919 + 13; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const go = 2 / k.flick / 120, queue: { t: number; x: number; lean: number; br: number }[] = []; let x = 0, off = 0, late = 0, now = { x: 0, lean: 0, br: 0 }, to = now, was = 0;
  /** Where it wants to be: a little wide before the bend, close to its inside in the middle, back after it. */
  const line = (S: number) => { let u = 0; for (const q of B) { const t = (S - q.from) / (q.to - q.from), e = Math.sign(q.turn); if (t > 0 && t < 1) return -Math.sin(t * Math.PI) * wide * e; if (t <= 0) { const far = (q.from - S) / 110; if (far < 1) u = wide * 0.5 * e * Math.sin(far * Math.PI); break; } } return u; };
  for (let i = 0; i < 120 * 90; i++) {
    const v = w.speed, S = m.hs; if (S < was - 500 || S > end) break; was = S; const j = B.findIndex((q) => S < q.tail), q = B[Math.max(0, j)], here = bit(S), u = (s.x - here.x) * here.fz - (m.d - TRAIN.d - here.z) * here.fx; if (Number.isNaN(at[j]) && S >= q.from) at[j] = (u / (here.w - 4.2)) * Math.sign(q.turn);
    const awake = blind < -90 || S - B[0].from > blind * v; if (i % 24 === 0) { off = gauss() * k.err; late = k.delay * (1 + 0.3 * gauss() * Math.sign(k.err)); }
    if (i % 6 === 0 && awake) { // it decides for the moment when that will take effect (what it has decided already is on its way: it reckons with that)
      let M = m, X0 = s.x, Z0 = m.d - TRAIN.d;
      if (k.delay) { const c = JSON.parse(JSON.stringify(w)) as World; let px = x, h = now, n = 0; for (let t = 1; t <= k.delay * 120; t++) { while (n < queue.length && queue[n].t <= i + t) h = queue[n++]; px += Math.max(-go, Math.min(go, h.x - px)); step(c, [Math.round(px * 127), 0, 0, h.br * 255, h.lean && Math.abs(px) > 0.05 ? BTN.bank : 0]); } M = c.m!; X0 = c.ship.x; Z0 = M.d - TRAIN.d; }
      const near = B.find((o) => M.hs < o.tail) ?? q, n = B.indexOf(near), last = B[n - 1], T = Math.min(3, tier[n]) | (last && M.hs < last.tail + 60 ? Math.min(3, tier[n - 1]) & 1 : 0); let best = 1e18, c0 = { x: 0, lean: 0 };
      /** What a stretch of the way costs: how far off the line; and a rail, the sooner the worse. */
      const cost = (o: ReturnType<typeof foresee>, t0: number) => { let c = 0; for (let h = 2; h < o.way.length; h += 6) { const p = bit(o.way[h][2]); c += ((o.way[h][0] - p.x) * p.fz - (o.way[h][1] - p.z) * p.fx - line(o.way[h][2]) * Math.min(SWING, p.w - 5.4)) ** 2; } return c / 11 + (o.hit ? 2.4e5 / Math.max(1, t0 + o.way.length) : 0); };
      // two moves: what to do now, and what after that ("right now, and left in a moment")
      for (const A of T & 1 ? [0, 1] : [0]) for (const X of HANDS) { if (A && !X) continue; M.hand = [X, A, 0, 1]; const a = foresee(M, X0, FIRST, Z0), ca = cost(a, 0) + (X - to.x) ** 2; if (ca >= best) continue; if (!a.end) { best = ca; c0 = { x: X, lean: A }; continue; }
        const L = a.way[a.way.length - 1]; for (const A2 of T & 1 ? [0, 1] : [0]) for (const X2 of THEN) { if (A2 && Math.abs(X2) < 0.9) continue; const c = ca + cost(foresee({ ...M, ...a.end, hand: [X2, A2, 0, 1] } as typeof M, L[0], 1.1 - FIRST, L[1]), a.way.length); if (c < best) { best = c; c0 = { x: X, lean: A }; } } }
      queue.push({ t: i + late * 120, ...c0, br: T & 2 && v > slow + 2 && M.hs > near.from - (v * v - slow * slow) / 185 - 12 && M.hs < near.to - 20 ? 1 : 0 });
    }
    while (queue.length && queue[0].t <= i) to = now = queue.shift()!;
    const aim = Math.max(-1, Math.min(1, now.x + (awake ? off * (0.35 + Math.abs(now.x)) : 0))); x += Math.max(-go, Math.min(go, aim - x)); const shake = m.shake; step(w, [Math.round(x * 127), 0, 0, now.br * 255, now.lean && Math.abs(x) > 0.05 ? BTN.bank : 0]); if (m.shake > shake + 0.01) hit[whose(B, S)] = true;
  } return { hit, at };
}

const RUN = 240, TRIES = 8, ENOUGH = 6;
/** A bend by itself, driven by somebody: whether it hit. It lays its own road (2). */
export const solo = (q: Stretch, tier: number, k: Skill, seed: number, wide: number) => through(alone(q).bends, [tier], k, seed, wide, RUN).hit[0];
/** A bend by itself. tier: its colour: the least that gets a good driver through who comes in the middle, three times out of four (4: nothing gets round, not even without human limits).
 *  Not perfect on purpose: with a perfect line every bend can be done with one tool less. late: the last moment to act, in seconds after it has begun (below 0: before it). */
export function measure(q: Stretch): { tier: number; late: number } {
  const good = (T: number) => { let miss = 0; for (let i = 0; i < TRIES; i++) if (solo({ ...q, deg: Math.abs(q.deg!) * (i % 2 ? -1 : 1) }, T, SKILL.good, i + 1, 0) && ++miss > TRIES - ENOUGH) return false; return true; }, ok = (T: number, blind = -99) => !through(alone(q).bends, [T], SKILL.machine, 1, 0, RUN, blind).hit[0];
  let tier = 0; while (tier < 3 && !good(tier)) tier++; if (tier > 2 && !ok(3)) return { tier: 4, late: NaN };
  let a = -1.2, b = 1.2; if (ok(tier, b)) return { tier, late: b }; for (let i = 0; i < 6; i++) { const c = (a + b) / 2; if (ok(tier, c)) a = c; else b = c; } return { tier, late: a };
}

// ── a whole track, in jobs small enough for a background thread (tools/workshop/worker.ts) and for the command line (tools/rate.ts) ──
/** For the rating a track needs a run-up and a way out; one that is a ring is driven on to its first bend again, which then counts as that first bend. first: how many stretches were put before it. */
export function forRating(d: Draft): { d: Draft; first: number; ring: boolean } {
  const way = d.way.map((q) => ({ ...q })), ring = !!d.closed, k = way.findIndex(isBend); let first = 0; if (ring && k >= 0) way.push(...way.slice(0, k + 1)); if (!way.length || isBend(way[0]) || way[0].len! < 60) { way.unshift({ len: 200 }); first = 1; } if (isBend(way[way.length - 1]) || way[way.length - 1].len! < 200) way.push({ len: 300 });
  return { d: { name: d.name, way }, first, ring: ring && k >= 0 };
}
export const LINES = [0.15, 0.3, 0.45, 0.6];
/** One drive over the whole of it: for each bend of the track whether it hit. */
export function lap(d: Draft, tier: number[], who: keyof typeof SKILL, seed: number, wide: number): { hit: boolean[]; at: number[] } {
  const f = forRating(d), l = lay(f.d); if (!l.bends.length) return { hit: [], at: [] }; const T = f.ring ? [...tier, tier[0]] : tier, o = through(l.bends, T, SKILL[who], seed, wide); if (f.ring) { o.hit[0] = o.hit.pop()!; o.at.pop(); } return o;
}
/** own: its colour, what it needs by itself; tier: what it needs here, after the bend before. ms: from when the hands are free to the last moment to act. The rest: how often it is hit, out of 1; alone: a good driver, the bend by itself. */
export interface Grade { tier: number; own: number; late: number; ms: number; machine: number; good: number; alone: number; ordinary: number; /** the stick has to go to the other side for it, and it is no blue bend */ change: boolean }
/** Less time than this for that is too little (ms). From one player so far: the owner found the two places on loop 2 with 600 and 900 ms next to impossible, though they can be driven. */
export const HURRY = 1000;
export const hurried = (g: Grade): boolean => g.change && g.ms < HURRY;
export type Verdict = "fine" | "tight" | "unfair" | "broken";
/** A colour is a promise: a bend that needs more here than its colour says is unfair (brake, or brake and A, are both black). */
export const lies = (g: Grade): boolean => Math.min(2, g.tier) > Math.min(2, g.own);
export function verdict(g: Grade): Verdict { return g.own > 3 || g.machine >= 0.75 ? "broken" : lies(g) || hurried(g) || g.machine >= 0.5 || g.good - g.alone >= 0.5 ? "unfair" : g.good - g.alone >= 0.3 || g.alone >= 0.5 ? "tight" : "fine"; }
