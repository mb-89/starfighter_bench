// line.ts — the middle of a corridor as a line through space: smooth in all three dimensions, a place every STEP metres. The
// corridor field (flight.ts) follows it. x east, z north, y up, as in terrain.ts; headings to the left of north, as m.look.
export const STEP = 2;
/** A place on it: which way it leads (to), how much it turns to the left per metre, how steeply it climbs; and how far to each side one may be. */
export interface Spot { x: number; z: number; y: number; to: number; bend: number; rise: number; lim: number }
export interface Line { at: Spot[]; long: number }

const wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q)), clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** Headings, bends and slopes for places that already lie STEP apart (in the plane). */
function finish(p: { x: number; z: number; y: number; lim: number }[]): Line {
  const n = p.length, at: Spot[] = p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { ...q, to: Math.atan2(-(b.x - a.x), b.z - a.z), bend: 0, rise: Math.atan2(b.y - a.y, d) }; });
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2); at[i].bend = wrap(at[b].to - at[a].to) / ((b - a) * STEP); }
  return { at, long: (n - 1) * STEP };
}
/** Through the plan of a few places (x, z, y, half width): a curve whose bends come and go without a jump; it passes close by them. */
export function curve(P: number[][]): Line {
  const Q = [P[0], P[0], ...P, P[P.length - 1], P[P.length - 1]], fine: number[][] = [];
  for (let i = 0; i + 3 < Q.length; i++) for (let j = 0; j < 40; j++) { const t = j / 40, w = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6]; fine.push([0, 1, 2, 3].map((k) => w[0] * Q[i][k] + w[1] * Q[i + 1][k] + w[2] * Q[i + 2][k] + w[3] * Q[i + 3][k])); }
  const o: { x: number; z: number; y: number; lim: number }[] = []; let left = 0;
  for (let i = 0; i + 1 < fine.length; i++) { const a = fine[i], b = fine[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]); while (left < d) { const t = left / d, m = (k: number) => a[k] + (b[k] - a[k]) * t; o.push({ x: m(0), z: m(1), y: m(2), lim: m(3) }); left += STEP; } left -= d; }
  return finish(o);
}
/** Laid piece by piece: how long, how far it turns to the left over that length (degrees), how much higher it is at its end. A bend and
 *  a climb both come and go softly. */
export function laid(x: number, z: number, y: number, to: number, pieces: [long: number, turn?: number, up?: number][], lim: number): Line {
  const o = [{ x, z, y, lim }];
  for (const [long, turn = 0, up = 0] of pieces) {
    const n = Math.round(long / STEP), y0 = y, ease = clamp(18 / long, 0.12, 0.5), rate = (t: number) => { const q = clamp(Math.min(t, 1 - t) / ease, 0, 1); return q * q * (3 - 2 * q); }; let all = 0; for (let i = 0; i < n; i++) all += rate((i + 0.5) / n);
    for (let i = 0; i < n; i++) { const d = (((turn * Math.PI) / 180) * rate((i + 0.5) / n)) / all; to += d / 2; x -= Math.sin(to) * STEP; z += Math.cos(to) * STEP; to += d / 2; const t = (i + 1) / n; y = y0 + up * t * t * t * (t * (t * 6 - 15) + 10); o.push({ x, z, y, lim }); }
  }
  return finish(o);
}
/** The place s metres along it; before its start and past its end it goes straight on. */
export function spot(l: Line, s: number): Spot {
  const n = l.at.length - 1, q = clamp(s, 0, l.long) / STEP, i = Math.min(n - 1, Math.floor(q)), t = q - i, a = l.at[i], b = l.at[i + 1], m = (p: number, r: number) => p + (r - p) * t, over = s - clamp(s, 0, l.long);
  const o = { x: m(a.x, b.x), z: m(a.z, b.z), y: m(a.y, b.y), to: a.to + wrap(b.to - a.to) * t, bend: over ? 0 : m(a.bend, b.bend), rise: over ? 0 : m(a.rise, b.rise), lim: m(a.lim, b.lim) };
  if (over) { o.x -= Math.sin(o.to) * over; o.z += Math.cos(o.to) * over; } return o;
}
/** Which place on it is nearest (metres along it, less than 0 before it, more than its length past it), and how far you are to the right of it there. */
export function nearest(l: Line, x: number, z: number): { s: number; off: number } {
  let k = 0, D = 1e18; const P = l.at, n = P.length; for (let i = 0; i < n; i += 12) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < D) { D = d; k = i; } }
  const a = Math.max(0, k - 12), b = Math.min(n - 1, k + 12); for (let i = a; i <= b; i++) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < D) { D = d; k = i; } }
  const q = P[k], f = -(x - q.x) * Math.sin(q.to) + (z - q.z) * Math.cos(q.to), s = k * STEP + (k === 0 ? f : k === n - 1 ? f : clamp(f / Math.max(0.2, 1 + q.bend * ((x - q.x) * Math.cos(q.to) + (z - q.z) * Math.sin(q.to))), -STEP, STEP)), r = spot(l, s);
  return { s, off: (x - r.x) * Math.cos(r.to) + (z - r.z) * Math.sin(r.to) };
}
