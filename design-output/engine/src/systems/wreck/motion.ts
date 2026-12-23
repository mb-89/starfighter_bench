// motion.ts — how a wreck flies: a plain function of which way it breaks, its seed and its age. Nothing is remembered from
// one picture to the next, so a paused, rewound or replayed frame shows the same wreck.
//
// A wreck is a tree of rigid bodies. A body is a set of pieces flying as one; at its moment it comes apart into smaller
// ones. Each takes over the speed it had there (the body's own, and what its spin gives it), is pushed away from the point
// where it broke, light ones faster than heavy ones, and tumbles on. The pushes add up to nothing, so the middle of all the
// pieces goes on along the ship's own way. Metres and seconds of the game; model metres times `scale`.
import { rng } from "../../core/math.ts";

export type V3 = [number, number, number];
export type Q4 = [number, number, number, number];
export interface PieceNote { id: string; mid: V3; mass: number; cuts: { id: number; n: V3; at: number }[] }
interface Then { t: number; from: V3; push: number; spin: number; into: Into[] | "each" }
interface Into { set: string[]; push?: number; spin?: number; roll?: V3; /** bolted to what does not break: it stays there */ hold?: boolean; then?: Then }
export interface Way { id: string; label: string; all: { then: Then } }
/** unit: how coarse the ship is (1: a fighter); life: seconds a piece flies on before it burns up, the largest twice as long. */
export interface Notes { unit: number; life: number; pieces: PieceNote[]; cuts: string[]; ways: Way[] }

interface Body { t0: number; t1: number; x: V3; v: V3; q: Q4; w: V3; c: V3 }
/** One break of a wreck: all an explosion has to know. Where (`at`) and when (`t`, seconds of the wreck's age), the speed it
 *  drifts on with, how large what breaks is (m across), the energy the pieces take (volume · (m/s)² / 2), a seed of its own,
 *  and which way each piece goes: direction, speed gained, share of the volume. */
export interface Break { t: number; at: V3; v: V3; push: number; size: number; energy: number; seed: number; out: { dir: V3; speed: number; share: number }[] }
export interface Plan { chain: Body[][]; mids: V3[]; sizes: number[]; open: number[][]; ends: number[]; breaks: Break[]; scale: number }

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const mulQ = (a: Q4, b: Q4): Q4 => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const turned = (q: Q4, v: V3): V3 => { const u: V3 = [q[0], q[1], q[2]], t = cross(u, v).map((x) => x * 2) as V3; return add(add(v, t, q[3]), cross(u, t)); };
const spun = (w: V3, t: number): Q4 => { const l = len(w), h = (l * t) / 2, s = l > 1e-9 ? Math.sin(h) / l : 0; return [w[0] * s, w[1] * s, w[2] * s, Math.cos(h)]; };

/** Everything about one wreck that does not depend on its age. v, w: the speed (m/s) and spin (rad/s) it had when it was hit. */
export function plan(N: Notes, way: Way, seed: number, scale: number, v: V3 = [0, 0, 0], w: V3 = [0, 0, 0]): Plan {
  const r = rng(seed * 2654435 + 17), P = N.pieces, n = P.length, chain: Body[][] = P.map(() => []), breaks: Break[] = [];
  // half of them the other way round: the left wing in place of the right one
  const flip = r() < 0.5 && P.some((p) => p.id.endsWith("R")), other = (id: string) => (flip ? (id.endsWith("R") && P.some((p) => p.id === id.slice(0, -1) + "L") ? id.slice(0, -1) + "L" : id.endsWith("L") && P.some((p) => p.id === id.slice(0, -1) + "R") ? id.slice(0, -1) + "R" : id) : id);
  const mir = (a: V3, axial = false): V3 => (flip ? (axial ? [a[0], -a[1], -a[2]] : [-a[0], a[1], a[2]]) : a), any = (): V3 => { const z = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };
  const M = (s: number[]) => s.reduce((a, i) => a + P[i].mass, 0), mid = (s: number[]): V3 => { const m = M(s); return s.reduce((a, i) => add(a, P[i].mid, (P[i].mass / m) * scale), [0, 0, 0] as V3); };
  const fly = (set: number[], b: Body, then?: Then) => {
    for (const i of set) chain[i].push(b);
    if (!then) return;
    const t = b.t0 + (b.t0 || then.t ? then.t * (0.75 + r() * 0.5) : 0), T = t - b.t0, q = mulQ(spun(b.w, T), b.q), x = add(b.x, b.v, T), from = mir(then.from).map((k) => k * scale) as V3; b.t1 = t;
    const left = new Set(set), parts: { set: number[]; o: Into }[] = then.into === "each" ? set.map((i) => ({ set: [i], o: { set: [] } })) : then.into.map((o) => { const s = o.set[0] === "*" ? [...left] : o.set.map((id) => P.findIndex((p) => p.id === other(id))).filter((i) => left.has(i)); s.forEach((i) => left.delete(i)); return { set: s, o }; }).filter((p) => p.set.length);
    const loose = parts.filter((p) => !p.o.hold), m0 = loose.reduce((a, p) => a + M(p.set), 0) / Math.max(1, loose.length), kids = parts.map(({ set: s, o }) => {
      const c = mid(s), m = M(s), arm = turned(q, add(c, b.c, -1)), out = turned(q, add(c, from, -1)), l = len(out) || 1, dir = add(out.map((k) => k / l) as V3, any(), 0.28);
      const dv = dir.map((k) => k * (o.hold ? 0 : 1) * then.push * (o.push ?? 1) * Math.pow(m0 / m, 0.45) * (0.75 + r() * 0.5)) as V3;
      const spin = o.hold ? b.w : add(add(b.w, any(), then.spin * (o.spin ?? 1) * Math.pow(m0 / m, 0.35) * (0.6 + r() * 0.8)), turned(q, mir(o.roll ?? [0, 0, 0], true)));
      return { s, o, c, m, dv, spin, x: add(x, arm), v: add(b.v, cross(b.w, arm)) };
    });
    const all = m0 * loose.length || 1, drift = kids.length > loose.length ? ([0, 0, 0] as V3) : kids.reduce((a, k) => add(a, k.dv, k.m / all), [0, 0, 0] as V3); // (what is bolted down takes the push away)
    const out = kids.map((k) => { const g = add(k.dv, drift, -1), l = len(g) || 1; return { dir: g.map((c) => c / l) as V3, speed: l, share: k.m / all }; });
    breaks.push({ t, at: add(x, turned(q, add(from, b.c, -1))), v: b.v, push: then.push, size: 2 * Math.cbrt((all * scale ** 3 * 3) / 12.566), energy: out.reduce((a, o) => a + (o.share * all * scale ** 3 * o.speed ** 2) / 2, 0), seed: seed * 16 + breaks.length, out });
    for (const k of kids) fly(k.s, { t0: t, t1: Infinity, x: k.x, v: add(add(k.v, k.dv), drift, -1), q, w: k.spin, c: k.c }, k.o.then);
  };
  const all = P.map((_, i) => i), c = mid(all); fly(all, { t0: 0, t1: Infinity, x: c, v, q: [0, 0, 0, 1], w, c }, way.all.then);
  // when each cut of each piece opens: the first moment a piece from across that cut flies in another body
  const open = P.map((p, i) => p.cuts.map((c) => { const side = (q: PieceNote) => q.mid[0] * c.n[0] + q.mid[1] * c.n[1] + q.mid[2] * c.n[2] > c.at; let t = Infinity; P.forEach((q, j) => { if (j === i || side(q) === side(p) || !q.cuts.some((k) => k.id === c.id)) return; for (let k = 0; k < Math.max(chain[i].length, chain[j].length); k++) if (chain[i][k] !== chain[j][k]) { t = Math.min(t, (chain[i][k] ?? chain[j][k]).t0); break; } }); return t; }));
  const last = P.map((_, i) => chain[i][chain[i].length - 1].t0), biggest = Math.max(...P.map((p) => p.mass)); // the small ones burn up first
  return { chain, mids: P.map((p) => p.mid.map((k) => k * scale) as V3), sizes: P.map((p) => 2 * Math.cbrt((p.mass * scale ** 3 * 3) / 12.566)), open, ends: P.map((p, i) => last[i] + N.life * (1 + Math.cbrt(p.mass / biggest) + r() * 0.36)), breaks: breaks.sort((a, b) => a.t - b.t), scale };
}
/** Where piece i is at this age: writes place and turn; the piece's own model coordinates (times scale) go in. */
export function pose(p: Plan, i: number, age: number, x: V3, q: Q4) {
  const c = p.chain[i]; let k = c.length - 1; while (k > 0 && c[k].t0 > age) k--;
  const b = c[k], T = Math.max(0, age - b.t0), Q = mulQ(spun(b.w, T), b.q), m = turned(Q, b.c);
  for (let j = 0; j < 3; j++) { x[j] = b.x[j] + b.v[j] * T - m[j]; } for (let j = 0; j < 4; j++) q[j] = Q[j];
}
export interface PieceState { at: V3; v: V3; spin: V3; size: number; heat: number; burning: number; gone: boolean }
/** How hot a cut is, t seconds after it opened: over 1 white, 0.5 orange, 0 cold. */
export const heatAt = (t: number) => (t < 0 ? 0 : Math.max(1.35 * Math.exp(-t * 3.2), 0.8 * Math.exp(-t * 0.62), 0.02));
/** Piece i at this age, for smoke, fire or sound that follows it: its middle, speed (m/s), spin (rad/s), size (m across),
 *  the heat of its hottest cut, and how far it has burnt away (0 … 1). */
export function piece(p: Plan, i: number, age: number): PieceState {
  const c = p.chain[i]; let k = c.length - 1; while (k > 0 && c[k].t0 > age) k--;
  const b = c[k], T = Math.max(0, age - b.t0), arm = turned(mulQ(spun(b.w, T), b.q), add(p.mids[i], b.c, -1)), left = p.ends[i] - age;
  return { at: add(add(b.x, b.v, T), arm), v: add(b.v, cross(b.w, arm)), spin: b.w, size: p.sizes[i], heat: Math.max(0, ...p.open[i].map((t) => heatAt(age - t))), burning: Math.min(1, Math.max(0, 1 - left / BURN)), gone: left <= 0 };
}
export const BURN = 1.5; // seconds a piece takes to burn away, once it starts (`ends` is when it is gone)
export const lasts = (p: Plan) => Math.max(...p.ends);
