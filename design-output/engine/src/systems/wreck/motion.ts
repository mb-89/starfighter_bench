// motion.ts — how a wreck flies: a plain function of which way it breaks, its seed and its age. Nothing is remembered from
// one picture to the next, so a paused, rewound or replayed frame shows the same wreck.
//
// A wreck is a tree of rigid bodies. A body is a set of pieces flying as one; at its moment it comes apart into smaller
// ones. Each takes over the speed it had there (the body's own, and what its spin gives it), is pushed away from the point
// where it broke, light ones faster than heavy ones, and tumbles on. The pushes add up to nothing, so the middle of all the
// pieces goes on along the ship's own way. That is space: straight on. In air (Medium) each body is slowed and falls. Metres and seconds of the game; model metres times `scale`.
import { rng } from "../../core/math.ts";

export type V3 = [number, number, number];
export type Q4 = [number, number, number, number];
export interface PieceNote { id: string; mid: V3; mass: number; cuts: { id: number; n: V3; at: number }[] }
interface Then { t: number; from: V3; push: number; spin: number; into: Into[] | "each" }
interface Into { set: string[]; push?: number; spin?: number; roll?: V3; /** bolted to what does not break: it stays there */ hold?: boolean; then?: Then }
export interface Way { id: string; label: string; all: { then: Then } }
/** unit: how coarse the ship is (1: a fighter); life: seconds a piece flies on before it burns up, the largest twice as long. */
export interface Notes { unit: number; life: number; pieces: PieceNote[]; cuts: string[]; ways: Way[] }

/** What a wreck flies through. In space there is none (null): straight on, for ever. In air (0 … 1 of the ground's) every body
 *  is slowed, small ones sooner, and falls; `down` is what pulls it (m/s²), in the wreck's own frame like everything here;
 *  `floor`: how high a place lies over the ground: there it comes down, slides a little and lies still. */
export interface Medium { air: number; down: V3; floor?: (p: V3) => number }
/** k: how the air slows it (1/s); land: when it comes down */
interface Body { t0: number; t1: number; x: V3; v: V3; q: Q4; w: V3; c: V3; k: number; land: number; down: V3; up: V3 }
/** One break of a wreck: all an explosion has to know. Where (`at`) and when (`t`, seconds of the wreck's age), the speed it
 *  drifts on with, how large what breaks is (m across), the energy the pieces take (volume · (m/s)² / 2), a seed of its own,
 *  and which way each piece goes: direction, speed gained, share of the volume. */
export interface Break { t: number; at: V3; v: V3; push: number; size: number; energy: number; seed: number; out: { dir: V3; speed: number; share: number }[] }
export interface Plan { chain: Body[][]; mids: V3[]; sizes: number[]; open: number[][]; ends: number[]; breaks: Break[]; scale: number; air: Medium | null }

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const mulQ = (a: Q4, b: Q4): Q4 => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const turned = (q: Q4, v: V3): V3 => { const u: V3 = [q[0], q[1], q[2]], t = cross(u, v).map((x) => x * 2) as V3; return add(add(v, t, q[3]), cross(u, t)); };
const spun = (w: V3, t: number): Q4 => { const l = len(w), h = (l * t) / 2, s = l > 1e-9 ? Math.sin(h) / l : 0; return [w[0] * s, w[1] * s, w[2] * s, Math.cos(h)]; };

/** How far something gets in T seconds that starts with speed 1 and is slowed by k. Straight on in space, ever slower in air. */
export const way = (k: number, T: number) => (k > 1e-4 ? (1 - Math.exp(-k * T)) / k : T);
/** The way something falls in T seconds, for a pull of 1. The same sum as the smoke's (blast/types.ts, pieceAt), so that smoke stays on its piece. */
const drop = (k: number, T: number) => (k > 1e-4 ? (T - way(k, T)) / k : (T * T) / 2);
/** How the air slows a body of this size (m across): a plate of 2 m to half its speed in two seconds, a hull of 30 m in seven. */
export const slows = (air: number, size: number) => (air * 0.5) / Math.sqrt(Math.max(0.3, size));
const flying = (b: Body, T: number): V3 => add(add(b.x, b.v, way(b.k, T)), b.down, drop(b.k, T));
const SLIDE = 3, slid = (T: number) => (1 - Math.exp(-SLIDE * T)) / SLIDE;
const speed = (b: Body, T: number): V3 => { const a = b.land - b.t0, F = (t: number) => add(b.v.map((v) => v * Math.exp(-b.k * t)) as V3, b.down, way(b.k, t)); if (T <= a) return F(T); const v = F(a), n = v[0] * b.up[0] + v[1] * b.up[1] + v[2] * b.up[2]; return add(v, b.up, -n).map((q) => q * 0.4 * Math.exp(-SLIDE * (T - a))) as V3; };
/** Where a body is T seconds after it began, and how far it has turned (as seconds of its spin). */
const place = (b: Body, T: number): V3 => { const a = b.land - b.t0; if (T <= a) return flying(b, T); const v = speed(b, a + 1e-9); return add(flying(b, a), v, slid(T - a)); };
const turns = (b: Body, T: number) => { const a = b.land - b.t0, k = b.k * 0.5; return T <= a ? way(k, T) : way(k, a) + Math.exp(-k * a) * 0.15 * (1 - Math.exp(-6 * (T - a))) / 6; };
const spins = (b: Body, T: number) => { const a = b.land - b.t0, k = b.k * 0.5; return T <= a ? Math.exp(-k * T) : Math.exp(-k * a) * 0.15 * Math.exp(-6 * (T - a)); };

/** Everything about one wreck that does not depend on its age. v, w: the speed (m/s) and spin (rad/s) it had when it was hit. */
export function plan(N: Notes, how: Way, seed: number, scale: number, v: V3 = [0, 0, 0], w: V3 = [0, 0, 0], air: Medium | null = null): Plan {
  const pull: V3 = air ? air.down : [0, 0, 0], g = len(pull), up = g > 0 ? (pull.map((k) => -k / g) as V3) : ([0, 1, 0] as V3), across = (m: number) => 2 * Math.cbrt((m * scale ** 3 * 3) / 12.566);
  const body = (t0: number, x: V3, v: V3, q: Q4, w: V3, c: V3, m: number, held = false): Body => ({ t0, t1: Infinity, x, v, q, w, c, k: air && !held ? slows(air.air, across(m)) : 0, land: Infinity, down: air && !held ? pull : [0, 0, 0], up });
  /** When the first of its pieces meets the ground, before it breaks again: looked for in steps, then halved down. */
  const ground = (b: Body, set: number[]) => {
    if (!air?.floor || !g || !len(b.down)) return; const over = (T: number) => { const x = flying(b, T), q = mulQ(spun(b.w, way(b.k * 0.5, T)), b.q); let l = Infinity; for (const i of set) l = Math.min(l, air.floor!(add(x, turned(q, add(P[i].mid.map((k) => k * scale) as V3, b.c, -1)))) - across(P[i].mass) * 0.22); return l; }, most = Math.min(b.t1 - b.t0, 22); let a = 0; if (over(0) <= 0 && speed(b, 0).reduce((s, k, j) => s + k * up[j], 0) <= 0) { b.land = b.t0; return; }
    for (let T = 0.08; T <= most; T += 0.08) { if (over(T) <= 0) { let z = T; for (let i = 0; i < 12; i++) { const h = (a + z) / 2; if (over(h) <= 0) z = h; else a = h; } b.land = b.t0 + a; return; } a = T; }
  };
  const r = rng(seed * 2654435 + 17), P = N.pieces, n = P.length, chain: Body[][] = P.map(() => []), breaks: Break[] = [];
  // half of them the other way round: the left wing in place of the right one
  const flip = r() < 0.5 && P.some((p) => p.id.endsWith("R")), other = (id: string) => (flip ? (id.endsWith("R") && P.some((p) => p.id === id.slice(0, -1) + "L") ? id.slice(0, -1) + "L" : id.endsWith("L") && P.some((p) => p.id === id.slice(0, -1) + "R") ? id.slice(0, -1) + "R" : id) : id);
  const mir = (a: V3, axial = false): V3 => (flip ? (axial ? [a[0], -a[1], -a[2]] : [-a[0], a[1], a[2]]) : a), any = (): V3 => { const z = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };
  const M = (s: number[]) => s.reduce((a, i) => a + P[i].mass, 0), mid = (s: number[]): V3 => { const m = M(s); return s.reduce((a, i) => add(a, P[i].mid, (P[i].mass / m) * scale), [0, 0, 0] as V3); };
  const fly = (set: number[], b: Body, then?: Then) => {
    for (const i of set) chain[i].push(b);
    if (!then) { ground(b, set); return; }
    const t = b.t0 + (b.t0 || then.t ? then.t * (0.75 + r() * 0.5) : 0), T = t - b.t0; b.t1 = t; ground(b, set); const q = mulQ(spun(b.w, turns(b, T)), b.q), x = place(b, T), vb = speed(b, T), wb = b.w.map((k) => k * spins(b, T)) as V3, from = mir(then.from).map((k) => k * scale) as V3;
    const left = new Set(set), parts: { set: number[]; o: Into }[] = then.into === "each" ? set.map((i) => ({ set: [i], o: { set: [] } })) : then.into.map((o) => { const s = o.set[0] === "*" ? [...left] : o.set.map((id) => P.findIndex((p) => p.id === other(id))).filter((i) => left.has(i)); s.forEach((i) => left.delete(i)); return { set: s, o }; }).filter((p) => p.set.length);
    const loose = parts.filter((p) => !p.o.hold), m0 = loose.reduce((a, p) => a + M(p.set), 0) / Math.max(1, loose.length), kids = parts.map(({ set: s, o }) => {
      const c = mid(s), m = M(s), arm = turned(q, add(c, b.c, -1)), out = turned(q, add(c, from, -1)), l = len(out) || 1, dir = add(out.map((k) => k / l) as V3, any(), 0.28);
      const dv = dir.map((k) => k * (o.hold ? 0 : 1) * then.push * (o.push ?? 1) * Math.pow(m0 / m, 0.45) * (0.75 + r() * 0.5)) as V3;
      const spin = o.hold ? wb : add(add(wb, any(), then.spin * (o.spin ?? 1) * Math.pow(m0 / m, 0.35) * (0.6 + r() * 0.8)), turned(q, mir(o.roll ?? [0, 0, 0], true)));
      return { s, o, c, m, dv, spin, x: add(x, arm), v: add(vb, cross(wb, arm)) };
    });
    const all = m0 * loose.length || 1, drift = kids.length > loose.length ? ([0, 0, 0] as V3) : kids.reduce((a, k) => add(a, k.dv, k.m / all), [0, 0, 0] as V3); // (what is bolted down takes the push away)
    const out = kids.map((k) => { const g = add(k.dv, drift, -1), l = len(g) || 1; return { dir: g.map((c) => c / l) as V3, speed: l, share: k.m / all }; });
    breaks.push({ t, at: add(x, turned(q, add(from, b.c, -1))), v: vb, push: then.push, size: 2 * Math.cbrt((all * scale ** 3 * 3) / 12.566), energy: out.reduce((a, o) => a + (o.share * all * scale ** 3 * o.speed ** 2) / 2, 0), seed: seed * 16 + breaks.length, out });
    for (const k of kids) fly(k.s, body(t, k.x, k.o.hold && air ? [0, 0, 0] : add(add(k.v, k.dv), drift, -1), q, k.spin, k.c, k.m, k.o.hold), k.o.then);
  };
  const all = P.map((_, i) => i), c = mid(all); fly(all, body(0, c, v, [0, 0, 0, 1], w, c, M(all)), how.all.then);
  // when each cut of each piece opens: the first moment a piece from across that cut flies in another body
  const open = P.map((p, i) => p.cuts.map((c) => { const side = (q: PieceNote) => q.mid[0] * c.n[0] + q.mid[1] * c.n[1] + q.mid[2] * c.n[2] > c.at; let t = Infinity; P.forEach((q, j) => { if (j === i || side(q) === side(p) || !q.cuts.some((k) => k.id === c.id)) return; for (let k = 0; k < Math.max(chain[i].length, chain[j].length); k++) if (chain[i][k] !== chain[j][k]) { t = Math.min(t, (chain[i][k] ?? chain[j][k]).t0); break; } }); return t; }));
  const last = P.map((_, i) => chain[i][chain[i].length - 1].t0), biggest = Math.max(...P.map((p) => p.mass)); // the small ones burn up first
  return { chain, mids: P.map((p) => p.mid.map((k) => k * scale) as V3), sizes: P.map((p) => 2 * Math.cbrt((p.mass * scale ** 3 * 3) / 12.566)), open, ends: P.map((p, i) => last[i] + N.life * (1 + Math.cbrt(p.mass / biggest) + r() * 0.36)), breaks: breaks.sort((a, b) => a.t - b.t), scale, air };
}
/** Where piece i is at this age: writes place and turn; the piece's own model coordinates (times scale) go in. */
export function pose(p: Plan, i: number, age: number, x: V3, q: Q4) {
  const c = p.chain[i]; let k = c.length - 1; while (k > 0 && c[k].t0 > age) k--;
  const b = c[k], T = Math.max(0, age - b.t0), Q = mulQ(spun(b.w, turns(b, T)), b.q), m = turned(Q, b.c), X = place(b, T);
  for (let j = 0; j < 3; j++) { x[j] = X[j] - m[j]; } for (let j = 0; j < 4; j++) q[j] = Q[j];
}
export interface PieceState { at: V3; v: V3; spin: V3; size: number; heat: number; burning: number; gone: boolean }
/** How hot a cut is, t seconds after it opened: over 1 white, 0.5 orange, 0 cold. */
export const heatAt = (t: number) => (t < 0 ? 0 : Math.max(1.35 * Math.exp(-t * 3.2), 0.8 * Math.exp(-t * 0.62), 0.02));
/** Piece i at this age, for smoke, fire or sound that follows it: its middle, speed (m/s), spin (rad/s), size (m across),
 *  the heat of its hottest cut, and how far it has burnt away (0 … 1). */
export function piece(p: Plan, i: number, age: number): PieceState {
  const c = p.chain[i]; let k = c.length - 1; while (k > 0 && c[k].t0 > age) k--;
  const b = c[k], T = Math.max(0, age - b.t0), arm = turned(mulQ(spun(b.w, turns(b, T)), b.q), add(p.mids[i], b.c, -1)), wn = b.w.map((k) => k * spins(b, T)) as V3, left = p.ends[i] - age;
  return { at: add(place(b, T), arm), v: add(speed(b, T), cross(wn, arm)), spin: wn, size: p.sizes[i], heat: Math.max(0, ...p.open[i].map((t) => heatAt(age - t))), burning: Math.min(1, Math.max(0, 1 - left / BURN)), gone: left <= 0 };
}
export const BURN = 1.5; // seconds a piece takes to burn away, once it starts (`ends` is when it is gone)
export const lasts = (p: Plan) => Math.max(...p.ends);
