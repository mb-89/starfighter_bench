// marks.ts — THE JUDGE. What good handling is, in numbers, and where each number comes from (docs/HANDLING.md). Whoever tunes the ship may not change
// this file, people.ts, tasks.ts or craft.ts to make a mark better: only the ship.
//
// Marks as test pilots give them (Cooper-Harper): 1 the best … 10 the worst. Up to 3.5 is what is asked of a machine that must do its job well ("Level 1"),
// up to 6.5 it can be flown, but it is work ("Level 2"), and beyond that something is wrong. A person's mark comes from a person; these are calculated.
import * as P from "../../src/core/params.ts";
import { canyon, type Course, duct, intoCanyon, intoDuct, plain, road, sky } from "./craft.ts";
import { aim, along, answer, follow, keep, perfect, rough, slalom, sweep, tools, turnTo, wild } from "./tasks.ts";

/** [best, good (3.5), poor (6.5)]; for a number that can be too small as well as too big, both sides. */
type Band = [number, number, number]; const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const one = (v: number, [b, g, p]: Band) => { const d = g - b, t = (v - b) / d; if (!Number.isFinite(v)) return 10; if (t <= 0) return 1; if (t <= 1) return 1 + 2.5 * t; return clamp(3.5 + (3 * (v - g)) / (p - g), 3.5, 10); };
/** source: A aircraft standards and flight tests, C cars, G games (Ace Combat's own data), R compared with the ideal machine in the same person's hands, O our own judgement. */
export interface Mark { mode: Mode; what: string; value: number; unit: string; mark: number; weight: number; want: string; source: "A" | "C" | "G" | "R" | "O" }
export type Mode = "track" | "open 2D" | "corridor" | "open 3D"; export const MODES: Mode[] = ["track", "open 2D", "corridor", "open 3D"];
/** Somebody new to it: later, slower, less steady. */
const NEW = { delay: 0.28, hand: 0.14, shake: 0.16 };
const DEG = 180 / Math.PI, PULL = 0.6; // (s: longer, and it is as steep as it goes)

export function judge(only: Mode[] = MODES): Mark[] {
  const out: Mark[] = []; const f = (n: number) => String(+n.toFixed(2));
  const put = (mode: Mode, what: string, value: number, unit: string, source: Mark["source"], weight: number, hi: Band | null, lo: Band | null = null) => { out.push({ mode, what, value, unit, weight, source, mark: Math.max(hi ? one(value, hi) : 1, lo ? one(value, lo) : 1), want: lo && hi ? `${f(lo[1])} … ${f(hi[1])}` : hi ? `up to ${f(hi[1])}` : `at least ${f(lo![1])}` }); };
  const times = (mode: Mode, what: string, ours: number, best: number, w: number, floor: number, b: Band = [1.15, 1.7, 3]) => put(mode, what, ours / Math.max(best, floor), "×", "R", w, b);
  const at = (L: Course, s: number) => { const q = L.at(s); return { x: q.x, y: q.y, z: q.z, dir: q.to, pitch: q.rise }; };

  if (only.includes("track") || only.includes("open 2D")) {
    const full = P.get("glide.full"), a = answer(plain), h = answer(plain, 0.5), q = answer(plain, 0.25), A = answer(plain, 1, "x", true);
    if (only.includes("track")) {
      const M = "track", s = sweep(plain), r = road(), o = { lean: r.lean, flat: true, start: 40 }, ours = keep(r.make, r.course, 200, r.long, o), best = keep(perfect(a.rate, 0, full * 0.95, A.rate / a.rate, at(r.course, 40)), r.course, 200, r.long, o);
      put(M, "begins to turn after", Math.max(a.nose, a.way), "s", "A", 1, [0.03, 0.1, 0.2]);
      put(M, "turns fully after (63 %)", a.rise, "s", "C", 1, [0.15, 0.25, 0.45], [0.1, 0.06, 0.03]);
      put(M, "let go: still turns on for", a.coast, "s", "G", 1.5, [0.12, 0.22, 0.4], [0.05, 0.02, 0]);
      put(M, "with A, let go: still turns on for", A.coast, "s", "G", 1, [0.12, 0.22, 0.4], [0.05, 0.02, 0]);
      put(M, "overshoot", a.over, "share", "C", 0.7, [0.03, 0.16, 0.37]);
      put(M, "bandwidth", s.band, "rad/s", "A", 1, null, [6.5, 2.5, 1.5]); put(M, "phase delay", s.delay, "s", "A", 0.7, [0.04, 0.12, 0.2]);
      put(M, "the view follows after", a.view, "s", "O", 1, [0.1, 0.2, 0.4], [0.03, 0.01, 0]);
      put(M, "a quarter of the stick turns", q.rate / a.rate, "of all", "O", 0.7, [0.25, 0.35, 0.5], [0.14, 0.08, 0.03]); put(M, "half the stick turns", h.rate / a.rate, "of all", "O", 0.7, [0.5, 0.62, 0.8], [0.4, 0.28, 0.15]);
      put(M, "the fastest it turns, against before", a.rate / 1.09, "×", "O", 1, [1.06, 1.15, 1.4], [0.97, 0.9, 0.75]);
      times(M, "off the line in bends, against the ideal", ours.off, best.off, 2.5, 2); put(M, "stick turned round so often", ours.work, "1/s", "O", 0.7, [1.6, 2.6, 4]);
      const g = tools(plain); put(M, "the view jerks, stick to and fro, by", rough(plain(), 5, wild()).view, "rad/s²", "O", 1, [3.2, 6, 12]); put(M, "on the brake its bend is as wide as", g.tighter, "×", "O", 0.7, [0.45, 0.65, 0.95]); put(M, "boost is there after", g.soon, "s", "O", 0.7, [0.7, 1.4, 3]);
    }
    if (only.includes("open 2D")) {
      const M = "open 2D", v = plain().see().v, I = perfect(a.rate, 0, v), w = a.rate * 0.4, F = follow(plain, w, 0), G = follow(I, w, 0), t = turnTo(plain, 0.7), T = turnTo(I, 0.7), cr = () => plain(P.get("glide.cruise")), c = answer(cr), S = slalom(plain, 1.3, 14), J = slalom(I, 1.3, 14);
      times(M, "following something that swerves, against the ideal", F.off, G.off, 2, 0.02); put(M, "forgiving: ways of pushing that do, against the ideal", F.easy / G.easy, "×", "O", 0.7, null, [1, 0.6, 0.2]); times(M, "the same, somebody new to it", follow(plain, w, 0, NEW).off, follow(I, w, 0, NEW).off, 1.5, 0.02);
      times(M, "turning to a new direction", t.sec, T.sec, 1.5, 0.5, [1.1, 1.45, 2.2]); put(M, "and past it by", t.past * DEG, "°", "A", 1, [1, 3.5, 8]);
      times(M, "slalom, gates every 1.3 s", S.off, J.off, 2, 2); put(M, "slower, it turns as fast", c.rate / a.rate, "×", "G", 1, [1.15, 1.4, 2], [1, 0.85, 0.6]); put(M, "slower, let go: still turns on for", c.coast, "s", "G", 0.7, [0.12, 0.22, 0.4], [0.05, 0.02, 0]);
    }
  }
  if (only.includes("corridor") || only.includes("open 3D")) {
    const a = answer(sky), u = answer(sky, 1, "y", false, PULL), v = sky().see().v;
    if (only.includes("open 3D")) {
      const M = "open 3D", h = answer(sky, 0.5), q = answer(sky, 0.25), A = answer(sky, 1, "x", true), hu = answer(sky, 0.5, "y", false, PULL), sx = sweep(sky), sy = sweep(sky, "y"), I = perfect(a.rate, u.rate, v), w = a.rate * 0.35, F = follow(sky, w, w * 0.4), G = follow(I, w, w * 0.4), t = turnTo(sky, 0.7), T = turnTo(I, 0.7), y = turnTo(sky, 0.45, "y"), Y = turnTo(I, 0.45, "y"), wide = v / 80, S = slalom(sky, 1.5, 10 * wide, 6 * wide), J = slalom(I, 1.5, 10 * wide, 6 * wide) /* (the gates stand as far apart as it flies in 1.5 s; so they are as far aside, too: the same weave at any speed) */, g = aim(sky, w), fast = () => sky(P.get("fly.boost") * 0.9), b = answer(fast);
      put(M, "the nose begins to turn after", Math.max(a.nose, u.nose), "s", "A", 0.7, [0.03, 0.1, 0.2]); put(M, "nose, sideways: bandwidth", sx.band, "rad/s", "A", 0.7, null, [6.5, 2.5, 1.5]); put(M, "nose, up and down: bandwidth", sy.band, "rad/s", "A", 0.7, null, [6.5, 2, 1]); put(M, "phase delay", Math.max(sx.delay, sy.delay), "s", "A", 0.7, [0.04, 0.12, 0.2]);
      put(M, "its way turns fully after, sideways", a.rise, "s", "G", 1.5, [0.2, 0.32, 0.6], [0.1, 0.06, 0.03]); put(M, "half over: the same", h.rise, "s", "G", 0.7, [0.2, 0.32, 0.6], [0.1, 0.06, 0.03]); put(M, "up and sideways differ by", Math.max(a.rise / u.rise, u.rise / a.rise), "×", "A", 0.7, [1.2, 2, 3.5]);
      put(M, "let go: still turns on for", a.coast, "s", "G", 1, [0.12, 0.22, 0.4], [0.05, 0.02, 0]); put(M, "pulled up and let go: falls back by", Math.max(u.back, hu.back), "share", "A", 1.5, [0.03, 0.12, 0.35]);
      { const c = sky(); for (let i = 0; i < 60; i++) c.act({ x: 0, y: 0.8 }); let top = 0; for (let i = 0; i < 660; i++) { c.act({ x: 0, y: 0 }); top = Math.max(top, c.see().pathY); } put(M, "hands off for 5 s: still climbs by", c.see().pathY / top, "share", "G", 1, [0.35, 0.6, 1]); }
      put(M, "a quarter of the stick turns", q.rate / a.rate, "of all", "O", 0.7, [0.25, 0.35, 0.5], [0.12, 0.07, 0.03]); put(M, "half the stick turns", h.rate / a.rate, "of all", "O", 1, [0.5, 0.62, 0.8], [0.38, 0.26, 0.12]); put(M, "half the stick pulls up", hu.rate / u.rate, "of all", "O", 0.7, [0.5, 0.62, 0.8], [0.38, 0.26, 0.12]);
      put(M, "the fastest it turns", a.rate * DEG, "°/s", "O", 1, [75, 90, 130], [62, 52, 35]); put(M, "with A, against without", A.rate / a.rate, "×", "O", 0.7, [1.8, 2.3, 3], [1.35, 1.15, 0.95]); put(M, "boosting, it turns", b.rate / a.rate, "×", "G", 1, [1.1, 1.3, 1.8], [0.8, 0.6, 0.35]);
      put(M, "nose off its way in a turn", a.slide * DEG, "°", "O", 1, [24, 34, 60], [10, 5, 0]); put(M, "speed left after a hard turn", A.kept, "share", "O", 0.7, [0.93, 0.99, 1.1], [0.8, 0.6, 0.35]); put(M, "the view follows after", a.view, "s", "O", 1, [0.2, 0.32, 0.6], [0.08, 0.04, 0]);
      times(M, "following something that swerves, against the ideal", F.off, G.off, 2, 0.02); put(M, "forgiving: ways of pushing that do, against the ideal", F.easy / G.easy, "×", "O", 0.7, null, [1, 0.6, 0.2]); times(M, "the same, somebody new to it", follow(sky, w, w * 0.4, NEW).off, follow(I, w, w * 0.4, NEW).off, 1.5, 0.02);
      const k = tools(sky); put(M, "the view jerks, stick to and fro, by", rough(sky(), 5, wild(0.7)).view, "rad/s²", "O", 1, [3, 5.5, 11]); put(M, "on the brake its bend is as wide as", k.tighter, "×", "O", 0.7, [0.45, 0.65, 0.95], [0.18, 0.1, 0.03]); put(M, "boost is there after", k.soon, "s", "O", 0.7, [1.2, 2, 4]);
      times(M, "turning to a new direction", t.sec, T.sec, 1.5, 0.5, [1.15, 1.6, 2.6]); put(M, "and past it by", t.past * DEG, "°", "A", 1, [1, 3.5, 8]); times(M, "climbing to a new direction", y.sec, Y.sec, 1.5, 0.5, [1.15, 1.6, 2.6]);
      times(M, "slalom, up and down too, gates every 1.5 s", S.off / wide, J.off / wide, 2, 1.5); put(M, "guns on something that flies about", g.off, "×", "R", 1.5, [1.1, 1.6, 2.6]);
    }
    if (only.includes("corridor")) {
      const M = "corridor", c = canyon(330), O = { start: 330 }, n = keep(c.make, c.course, 420, 1350, O), V = n.off < 90 ? 1020 / n.sec : v, N = keep(perfect(a.rate, u.rate, V, 1, at(c.course, 330)), c.course, 420, 1350, O), d = duct(1);
      const off = (q: number[], k: number) => (s: number) => k * q[Math.floor(Math.max(0, s) / 75) % 6], o = { start: 0, u: off([0, 1, -1, 1, 0, -1], 3.2), v: off([0, 0, 1, -1, -1, 1], 2.6) }, [D, E, L] = d.bare(() => [keep(d.make, d.course, 40, 420, o), keep(perfect(a.rate, u.rate, 48, 1, at(d.course, 0)), d.course, 40, 420, o), keep(d.make, d.course, 40, 420, { start: 0 })]), B = keep(c.make, c.course, 420, 1350, { ...O, boost: true });
      const Q = keep(perfect(a.rate, u.rate, B.off < 90 ? 1020 / B.sec : 127, 1, at(c.course, 330)), c.course, 420, 1350, O), idle = c.make(); let wide = 0, s = 330; for (let i = 0; i < 960; i++) { const q = idle.see(); s = c.course.near(q.x, q.z, s); const p = c.course.at(s); wide = Math.max(wide, Math.abs((q.x - p.x) * Math.cos(p.to) - (q.z - p.z) * Math.sin(p.to))); idle.act({ x: 0, y: 0 }); }
      if (P.get("way.canyon")) { times(M, "canyon: off the middle, against the ideal", n.off, N.off, 2.5, 1.5); times(M, "canyon, boosting", B.off, Q.off, 1.5, 3); } /* (flown freely it has no middle to keep to: that it can be flown without touching it is what counts, below) */ times(M, "duct: from hole to hole, against the ideal", D.off, E.off, 2.5, 2, [1.05, 1.4, 2]); put(M, "duct: just keeping to the middle, off by", L.off, "m", "O", 1, [0.4, 1, 2.2]);
      put(M, "touched the walls", n.hits + B.hits + D.hits + L.hits, "times", "O", 1.5, [0, 0.5, 2]); put(M, "stick turned round so often", D.work, "1/s", "O", 0.7, [1.9, 2.8, 4]); put(M, "hands off, it is thrown wide by", wide, "m", "O", 1, null, [15, 10, 5]);
      const ways = [1.6, 2.5, 3.5].flatMap((p) => { const e = intoCanyon(); return [...(P.get("way.canyon") ? [rough(e.c, 14, along(e.course, e.from, e.c.dir, p))] : []) /* (flown freely nothing takes hold there; hands that never brake hit its rock) */, ...[0, 1, 2, 3].map((i) => { const e = intoDuct(i); return e.bare(() => rough(e.c, 9, along(e.course, e.from, e.c.dir, p))); })]; });
      put(M, "on the way in the view jerks by", Math.max(...ways.map((q) => q.view)), "rad/s²", "O", 1.5, [4, 8, 14]); put(M, "and the hardest knock is", Math.max(...ways.map((q) => q.knock + 900 * q.dead)), "m/s²", "O", 1.5, [100, 220, 500]);
      put(M, "canyon takes", (n.sec * P.get("fly.cruise")) / 80, "s at 80 m/s", "O", 0.7, [15.5, 17.5, 22], [13, 11, 8]);
    }
  }
  return out;
}
/** One mark for a mode: a bad one weighs more than a good one makes up for. */
export const mark = (m: Mark[]) => { let a = 0, n = 0; for (const q of m) { a += q.weight * q.mark ** 2; n += q.weight; } return Math.sqrt(a / n); };
export const level = (q: number) => (q <= 3.5 ? "good" : q <= 6.5 ? "work" : "bad");
