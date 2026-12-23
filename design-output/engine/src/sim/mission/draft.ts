// draft.ts — a track as it is drawn (the track workshop, docs/TRACKS.md): stretches one after the other, laid flat in place of one of the
// practice roads, so that the glider, and everybody who measures it, drives it with the game's own numbers.
import { EASE, type Ribbon, RIBBON, ribbon, SPLITS, STEP, tight, trace, type Piece } from "./track.ts";

/** One stretch: straight on (len, metres) or round (R, deg; + to the left). w: half its width; soil: what it is made of (SOILS). */
export interface Stretch { len?: number; R?: number; deg?: number; w?: number; soil?: number }
export interface Draft { name: string; way: Stretch[]; closed?: boolean }
/** A bend of it, as laid: from, to (s, where it is fully round), which stretch; tail: where it is really over. */
export interface Turn { from: number; to: number; tail: number; turn: number; R: number; i: number; w: number; soil: number }
export interface Laid { ribbon: Ribbon; /** where each stretch begins, and the end (metres) */ marks: number[]; bends: Turn[]; pts: [number, number][] }
export const WIDE = 16;
export const isBend = (q: Stretch) => q.R !== undefined;
export const piece = (q: Stretch): Piece => (isBend(q) ? [q.R!, q.deg!] : q.len!);

/** From one width to the next it goes in a soft curve, the longer the more it changes (the rails turn in by 9° at most, if there is room): on the straight, if one of the two is one, else on the wider of them. */
function widths(d: Draft, marks: number[]): (s: number) => number {
  const W = d.way.map((q) => q.w ?? WIDE), n = W.length, soft = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * x * (x * (6 * x - 15) + 10); }, own = (i: number, j: number) => (isBend(d.way[i]) !== isBend(d.way[j]) ? !isBend(d.way[i]) : W[i] > W[j]);
  const side = (i: number, j: number) => { if (j < 0 || j >= n) { if (!d.closed || n < 2) return null; j = (j + n) % n; } if (W[i] === W[j] || !own(i, j)) return null; return { to: W[j] - W[i], L: Math.max(1, Math.min((marks[i + 1] - marks[i]) / 2, Math.max(50, 12 * Math.abs(W[j] - W[i])))) }; };
  const S = W.map((_, i) => [side(i, i - 1), side(i, i + 1)]); return (s) => { let i = 0; while (i + 1 < n && marks[i + 1] <= s) i++; const [a, b] = S[i]; return W[i] + (a ? a.to * (1 - soft((s - marks[i]) / a.L)) : 0) + (b ? b.to * (1 - soft((marks[i + 1] - s) / b.L)) : 0); };
}
/** Lays it as road `id` (1–3) from a place, heading east. */
export function lay(d: Draft, id = 1): Laid {
  const marks: number[] = [], raw = trace(5000, 0, 0, d.way.map(piece), undefined, marks, true); let far = 0; for (let i = 1; i < raw.length; i++) far += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]); marks.push(far);
  const at = (s: number) => { let i = 0; while (i + 1 < d.way.length && marks[i + 1] <= s) i++; return i; }, wide = widths(d, marks);
  const r = ribbon(id, d.name, d.closed ? raw.slice(0, -1) : raw, !!d.closed, () => -300, wide, () => 1); if (d.way.some((q) => q.soil)) r.soil = Uint8Array.from(r.bits, (_, i) => d.way[at(i * STEP)].soil ?? 0);
  const sp = SPLITS[id - 1]; sp.ribbon = r; sp.nose = sp.at - 1000; sp.bends = []; // (it forks off nothing)
  const o = id * RIBBON, bends: Turn[] = []; d.way.forEach((q, i) => { if (!isBend(q)) return; const e = tight(q.R!) ? EASE : 0, from = o + marks[i] + e, to = from + (q.R! * Math.abs(q.deg!) * Math.PI) / 180; bends.push({ from, to, tail: to + (e ? EASE + 8 : 20), turn: q.deg!, R: q.R!, i, w: q.w ?? WIDE, soil: q.soil ?? 0 }); });
  return { ribbon: r, marks, bends, pts: raw };
}
/** One bend by itself on a straight road, as `id`. */
export const alone = (q: Stretch, id = 2) => lay({ name: "alone", way: [{ len: 450, w: q.w }, q, { len: 420, w: q.w }] }, id);

/** Two of the straights get the length that brings it back to where it began; the shortest way to do that. null: cannot be done with these. */
const meet = (way: Stretch[], keep = 0): Stretch[] | null => meets(way, keep)[0]?.way ?? null;
/** Every way to do that, the least change first. fixed: this one stays as it is. */
function meets(way: Stretch[], keep = 0, fixed = -1): { way: Stretch[]; cost: number }[] {
  const ids = way.map((_, i) => i).filter((i) => i >= keep && i !== fixed && !isBend(way[i])), p = trace(0, 0, 0, way.map(piece), undefined, undefined, true), [x, z] = p[p.length - 1]; let t = 0; const out: { way: Stretch[]; cost: number }[] = [], dir = way.map((q) => { const a = (t * Math.PI) / 180; t += q.deg ?? 0; return a; });
  for (const a of ids) for (const b of ids) { if (a >= b) continue; const A = [Math.cos(dir[a]), Math.sin(dir[a])], C = [Math.cos(dir[b]), Math.sin(dir[b])], k = A[0] * C[1] - A[1] * C[0]; if (Math.abs(k) < 0.15) continue; const p = (-x * C[1] + z * C[0]) / k, q = (-A[0] * z + A[1] * x) / k, la = way[a].len! + p, lb = way[b].len! + q; const min = keep ? 150 : 40; if (la < (a ? min : 200) || lb < min || la > 4000 || lb > 4000) continue; const cost = Math.abs(p) + Math.abs(q) + 0.5 * (p + q) + (fixed < 0 ? 0 : 6 * (Math.max(0, Math.min(way[a].len!, 250) - la) + Math.max(0, Math.min(way[b].len!, 250) - lb))); /* mending: no straight made so short that the bend after it comes too soon */ out.push({ cost, way: way.map((o, i) => (i === a ? { ...o, len: la } : i === b ? { ...o, len: lb } : o)) }); }
  return out.sort((a, b) => a.cost - b.cost);
}
/** The same track as a ring. If it does not come round by itself, bends and straights are added at its end: the shortest way round that does not run over itself. null: there is none. keep: so many stretches at its beginning stay as they are. */
export function close(d: Draft, keep = 0): Draft | null {
  const way = d.way.map((q) => ({ ...q })), sum = way.reduce((v, q) => v + (q.deg ?? 0), 0), w = way[way.length - 1]?.w, more = w ? { w } : {}; let best: Stretch[] | null = null, B = 1e18; const near = [360, -360].find((o) => Math.abs(o - sum) < 0.5);
  if (near) { if (isBend(way[way.length - 1])) way.push({ len: 200, ...more }); const m = meet(way, keep); return m ? { ...d, way: m, closed: true } : null; }
  const long = (q: Stretch[]) => q.reduce((v, o) => v + (isBend(o) ? (o.R! * Math.abs(o.deg!) * Math.PI) / 180 : o.len!), 0), over = (q: Stretch[]) => crossing(lay({ name: "", way: q, closed: true }, 3)) !== null;
  const end = way.length && isBend(way[way.length - 1]) ? [{ len: 150, ...more }] : [];
  for (const whole of [360, -360]) { const rest = whole - sum; for (const n of [1, 2, 3, 4]) { if (Math.abs(rest) / n > 170 || Math.abs(rest) / n < 20) continue; for (const f of n === 1 ? [1] : [1, 0.7, 1.3]) for (const R of [180, 240]) for (const L of [100, 300]) {
    const D = Array.from({ length: n }, (_, i) => (i ? (rest - (f * rest) / n) / (n - 1) : (f * rest) / n)); if (D.some((q) => Math.abs(q) > 170)) continue; const m = meet([...way, ...end, ...D.flatMap((deg) => [{ R, deg, ...more }, { len: L, ...more }])], keep); if (!m) continue; const c = long(m); if (c < B && !over(m)) { B = c; best = m; } } } }
  return best ? { ...d, way: best, closed: true } : null;
}
/** A ring of which stretch `at` has just been changed: that stays as it is, and the others give way: two straights, and if it was a bend's angle, another bend. The least change that does not run over itself. null: there is none. */
export function mend(d: Draft, at: number): Draft | null {
  const sum = d.way.reduce((v, q) => v + (q.deg ?? 0), 0), whole = sum < 0 ? -360 : 360, diff = whole - sum, tries: Stretch[][] = []; if (Math.abs(diff) < 0.5) tries.push(d.way); else d.way.forEach((q, j) => { if (j === at || !isBend(q)) return; const deg = q.deg! + diff; if (Math.sign(deg) === Math.sign(q.deg!) && Math.abs(deg) >= 15 && Math.abs(deg) <= 170) tries.push(d.way.map((o, i) => (i === j ? { ...o, deg } : o))); });
  const all = tries.flatMap((t) => meets(t, 0, at)).sort((a, b) => a.cost - b.cost), free = all.slice(0, 40).find((o) => crossing(lay({ name: "", way: o.way, closed: true }, 3)) === null) ?? all[0]; // (if every one runs over itself, that is said on the page)
  return free ? { ...d, way: free.way, closed: true } : null;
}
/** How far apart, at the least, the track is from itself (metres between the middles), and where; places that follow each other do not count. */
export function crossing(l: Laid): number | null {
  const b = l.ribbon.bits, n = b.length; for (let i = 0; i < n; i += 3) for (let j = i + 60; j < n; j += 3) { if (l.ribbon.closed && n - j + i < 60) continue; if ((b[i].x - b[j].x) ** 2 + (b[i].z - b[j].z) ** 2 < (b[i].w + b[j].w) ** 2 * 0.7) return j * STEP; } return null;
}
