// track.ts — the racing track of the training ground (docs/TRAINING.md), as numbers: ribbons in the world, for the glider
// (glide.ts) and for the picture (systems/desert/track*.ts) alike. All you see of it from the valley is the way in: a straight
// that runs at a tunnel, gate A. A second one, gate B, lies back in the shoulder of the ridge beside it: there a lap comes out,
// on a curve that leads on to A. Who brakes and leans hard enough gets round into B from the straight, and drives it all backwards.
// Behind the gates it goes 280 m down, into one huge cave. The main track runs straight through it; three roads branch off, each
// to practise one thing, come round and jump back onto the main track before the first of them.
// x, z, y as in terrain.ts. s: metres along a ribbon; every ribbon has its own ten thousand (RIBBON), so that one number says it
// all. u: metres to the right of its middle.
import { CELL, clamp, HALF, N, smooth } from "./shape.ts";

const DEG = Math.PI / 180;
export const STEP = 4, RIBBON = 10000;
/** One place of it: the middle, the way it goes (level), its slope, its bank (radians; + : the right side is lower), half its width, how it bends (1/m, + to the left). */
export interface Bit { x: number; z: number; y: number; fx: number; fz: number; up: number; bank: number; w: number; bend: number }
/** A piece of the way: straight on (metres; a letter: as long as it must be to end where it should), or round (radius, degrees, + to the left). */
export type Piece = number | "a" | "b" | [number, number];
/** On the practice roads a tight bend comes and goes softly: its curvature rises over EASE metres to both sides of where it begins, and falls so at its end. */
export const EASE = 28, tight = (R: number) => R < 150;
/** A bend as places every 2 m (ahead, to the left), beginning at 0, 0 straight ahead. */
export function round(R: number, deg: number, soft = true): [number, number][] {
  const L = R * Math.abs(deg) * DEG, sg = Math.sign(deg), o: [number, number][] = []; let x = 0, z = 0, t = 0;
  if (!soft || !tight(R)) { const n = Math.ceil(L / 2), q = (deg * DEG) / n, c = 2 * R * Math.sin(Math.abs(q) / 2); for (let i = 0; i < n; i++) { x += Math.cos(t + q / 2) * c; z += Math.sin(t + q / 2) * c; t += q; o.push([x, z]); } return o; }
  // (how much of the bend lies before a place: the whole, smoothed twice by EASE)
  const part = (v: number) => { const p = (d: number) => (d <= -EASE ? 0 : d >= EASE ? d : d < 0 ? (d + EASE) ** 3 / (6 * EASE * EASE) : d + (EASE - d) ** 3 / (6 * EASE * EASE)); return p(v) - p(v - L); }, all = L + 2 * EASE, n = Math.ceil(all / 2);
  for (let i = 0; i < n; i++) { const q = (sg * part(((i + 0.5) / n) * all - EASE)) / R; x += (Math.cos(q) * all) / n; z += (Math.sin(q) * all) / n; o.push([x, z]); } return o;
}
/** soil: what the road is made of, for each bit (SOILS); none: plain road all the way. */
export interface Ribbon { id: number; name: string; bits: Bit[]; length: number; closed: boolean; soil?: Uint8Array }
/** What a road can be made of. grip: how much of it holds, turn: how hard the ship can turn on it, speed: how fast it lets you go, stop: how hard it slows you down to that (m/s²), kick: how hard it pushes (m/s²). */
export interface Soil { name: string; grip: number; turn: number; speed: number; stop: number; kick: number }
export const SOILS: Soil[] = [{ name: "road", grip: 1, turn: 1, speed: 1, stop: 0, kick: 0 }, { name: "ice", grip: 0.5, turn: 1, speed: 1, stop: 0, kick: 0 }, { name: "gravel", grip: 0.8, turn: 0.9, speed: 0.6, stop: 45, kick: 0 }, { name: "boost", grip: 1, turn: 1, speed: 1.35, stop: 0, kick: 70 }];
export const soilAt = (s: number): Soil => { const r = ribbonOf(s); return r.soil ? SOILS[r.soil[clamp(Math.round((s - r.id * RIBBON) / STEP), 0, r.soil.length - 1)]] : SOILS[0]; };

/** Follows the pieces from a place in a direction (degrees, 0 east, 90 north), with the two open lengths worked out so that it ends at `to`. marks: how far along each piece begins. */
export function trace(x: number, z: number, dir: number, pieces: Piece[], to?: [number, number], marks?: number[], soft = false): [number, number][] {
  const go = (a: number, b: number, out?: [number, number][]) => {
    let X = x, Z = z, t = dir * DEG, far = 0; out?.push([X, Z]);
    for (const p of pieces) {
      if (out) { marks?.push(far); far += Array.isArray(p) ? p[0] * Math.abs(p[1]) * DEG + (soft && tight(p[0]) ? 2 * EASE : 0) : p === "a" ? a : p === "b" ? b : p; }
      if (Array.isArray(p)) { const c = Math.cos(t), q = Math.sin(t), P = round(p[0], p[1], soft); for (const [f, l] of P) out?.push([X + c * f - q * l, Z + q * f + c * l]); const [f, l] = P[P.length - 1]; X += c * f - q * l; Z += q * f + c * l; t += p[1] * DEG; }
      else { const L = p === "a" ? a : p === "b" ? b : p, n = Math.max(1, Math.ceil(Math.abs(L) / 2)); for (let i = 0; i < n; i++) { X += (Math.cos(t) * L) / n; Z += (Math.sin(t) * L) / n; out?.push([X, Z]); } }
    }
    return [X, Z];
  };
  let a = 0, b = 0;
  if (to) { const o = go(0, 0), p = go(1, 0), q = go(0, 1), A = p[0] - o[0], B = q[0] - o[0], C = p[1] - o[1], D = q[1] - o[1], e = to[0] - o[0], f = to[1] - o[1], k = A * D - B * C; a = (e * D - B * f) / k; b = (A * f - C * e) / k; if (a < 0 || b < 0) console.warn(`track: a piece would run backwards (${a.toFixed(0)}, ${b.toFixed(0)})`); }
  const out: [number, number][] = []; go(a, b, out); return out;
}
const RIBBONS: Ribbon[] = [];
/** (On the practice roads the outer edge rises with what the bend asks: 240 m of radius a little, 112 m more than twice that, a hairpin most; a wide road less, or its outer edge would be a ramp.)
 * Makes a ribbon of it: evenly spaced, its bends coming and going softly. heights and widths: at [metres, value], in between softly. */
export function ribbon(id: number, name: string, raw: [number, number][], closed: boolean, heights: (s: number, L: number) => number, widths: (s: number, L: number) => number, level: (s: number, L: number) => number): Ribbon {
  const at = [0], n = raw.length; for (let i = 0; i + 1 < n + (closed ? 1 : 0); i++) at.push(at[i] + Math.hypot(raw[(i + 1) % n][0] - raw[i][0], raw[(i + 1) % n][1] - raw[i][1]));
  const L = at[at.length - 1], m = Math.round(L / STEP), bits: Bit[] = []; let k = 0;
  for (let i = 0; i < m + (closed ? 0 : 1); i++) { const s = Math.min(L - 1e-6, (i / m) * L); while (at[k + 1] <= s) k++; const t = (s - at[k]) / (at[k + 1] - at[k] || 1), a = raw[k], b = raw[(k + 1) % n], S = i * STEP; bits.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: heights(S, m * STEP), w: widths(S, m * STEP), fx: 0, fz: 0, up: 0, bank: 0, bend: 0 }); }
  const c = bits.length, of = (v: number[], i: number) => (closed ? v[(i + c) % c] : i < 0 ? 2 * v[0] - v[Math.min(c - 1, -i)] : i >= c ? 2 * v[c - 1] - v[Math.max(0, 2 * (c - 1) - i)] : v[i]);
  const even = (key: "x" | "z" | "y" | "bend" | "bank", r: number, times: number) => { for (let t = 0; t < times; t++) { const v = bits.map((q) => q[key]); bits.forEach((q, i) => { let a = 0; for (let d = -r; d <= r; d++) a += of(v, i + d); q[key] = a / (2 * r + 1); }); } };
  const nb = (i: number) => (closed ? [bits[(i + c - 1) % c], bits[(i + 1) % c]] : [bits[Math.max(0, i - 1)], bits[Math.min(c - 1, i + 1)]]);
  even("x", 4, 3); even("z", 4, 3); even("y", 9, 3);
  bits.forEach((q, i) => { const [a, b] = nb(i), D = Math.hypot(b.x - a.x, b.z - a.z); q.fx = (b.x - a.x) / D; q.fz = (b.z - a.z) / D; q.up = (b.y - a.y) / D; });
  bits.forEach((q, i) => { const [a, b] = nb(i); q.bend = (a.fx * b.fz - a.fz * b.fx) / Math.hypot(b.x - a.x, b.z - a.z); });
  even("bend", 3, 2); bits.forEach((q, i) => { const most = 0.62 * Math.min(1, Math.sqrt(18 / q.w)); q.bank = (id > 0 && id < 4 ? clamp(-q.bend * 62, -most, most) : clamp(-q.bend * 95, -0.5, 0.5)) * level(i * STEP, m * STEP); }); even("bank", 5, 2);
  const r = { id, name, bits, length: closed ? c * STEP : (c - 1) * STEP, closed }; RIBBONS[id] = r; return r;
}
/** A soft line through [metres, value]. */
const soft = (p: [number, number][]) => (s: number) => { if (s <= p[0][0]) return p[0][1]; for (let i = 0; i + 1 < p.length; i++) if (s < p[i + 1][0]) return p[i][1] + (p[i + 1][1] - p[i][1]) * smooth(p[i][0], p[i + 1][0], s); return p[p.length - 1][1]; };
/** The same with straight lines: a slope that stays what it is (rounded off when it is made). */
const ramp = (p: [number, number][]) => (s: number) => { if (s <= p[0][0]) return p[0][1]; for (let i = 0; i + 1 < p.length; i++) if (s < p[i + 1][0]) return p[i][1] + ((p[i + 1][1] - p[i][1]) * (s - p[i][0])) / (p[i + 1][0] - p[i][0]); return p[p.length - 1][1]; };
const one = () => 1;

// ── where it lies ──
/** The ground at the way in; and the main track down in the cave. */
export const TOP = -22, DEEP = -300;
/** The two mouths: x, z and the way it goes there (degrees). */
const IN = { x: 1632, z: 27, dir: -14.6 }, OUT = { x: 1262, z: -123, dir: 45 };
/** Where the main track comes out into the cave, and where it leaves it again (m); half its width in the hall, where three roads fork off and come down. */
const CAVE0 = 620, CAVE1 = 3480, HALLW = 44;
/** How high the roads end over the main track when they jump back onto it. */
const HOP = 13;
/** The main track: into A, a plunge south, west through the cave, north and up again, out at B, and round to A. */
{
  const down = trace(IN.x, IN.z, IN.dir, [70, [300, -75.4], "a", [260, -90], "b", [230, -90], 20, [260, -75], 880, [260, 30], 120], [OUT.x, OUT.z]), out = trace(OUT.x, OUT.z, OUT.dir, ["a", [230, -59.6], "b"], [IN.x, IN.z]);
  const L = (p: [number, number][]) => { let a = 0; for (let i = 0; i + 1 < p.length; i++) a += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); return a; }, B = L(down);
  ribbon(0, "main", [...down, ...out.slice(1, -1)], true, ramp([[0, TOP], [90, TOP - 4], [1060, DEEP], [2760, DEEP], [B - 420, -112], [B - 80, TOP - 4], [B, TOP], [B + 900, TOP]]), soft([[0, 26], [CAVE0, 26], [CAVE0 + 220, 33], [1180, 33], [1360, HALLW], [2420, HALLW], [2720, 33], [CAVE1 - 220, 33], [CAVE1, 26], [B, 26]]), (s, l) => 1 - 0.85 * smooth(B - 120, B - 20, s) * (1 - smooth(l - 40, l, s)));
}
export const MAIN = RIBBONS[0], TRACK = MAIN.bits, LAP = MAIN.length;
/** The ribbon a place belongs to, and how far along it. */
export const ribbonOf = (s: number) => RIBBONS[Math.max(0, Math.floor((s + 500) / RIBBON))] ?? MAIN;
export const near = (s: number) => { const r = ribbonOf(s), n = r.bits.length, i = Math.round((s - r.id * RIBBON) / STEP); return r.bits[r.closed ? ((i % n) + n) % n : clamp(i, 0, n - 1)]; };
/** A place on it, between its bits. */
export function bit(s: number): Bit {
  const r = ribbonOf(s), T = r.bits, n = T.length, at = (s - r.id * RIBBON) / STEP, q = r.closed ? ((at % n) + n) % n : clamp(at, 0, n - 1.0001), i = Math.floor(q), t = q - i, a = T[i], b = T[(i + 1) % n], o = {} as Bit;
  for (const k of ["x", "z", "y", "fx", "fz", "up", "bank", "w", "bend"] as const) o[k] = a[k] + (b[k] - a[k]) * t; if (!r.closed) { const e = at * STEP < 0 ? at * STEP : Math.max(0, at * STEP - r.length); o.x += o.fx * e; o.z += o.fz * e; } return o;
}
/** Where a place in the world is on it: s and u. from: where it was a moment ago (then it looks only near there); or a ribbon, all of it. */
export function along(x: number, z: number, from?: number, of: Ribbon = MAIN): { s: number; u: number } {
  const r = from === undefined ? of : ribbonOf(from), T = r.bits, n = T.length, o = r.id * RIBBON; let best = 0, D = 1e18;
  const look = (i: number) => { const k = r.closed ? ((i % n) + n) % n : i; if (k < 0 || k >= n) return; const q = T[k], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < D) { D = d; best = k; } };
  if (from === undefined) for (let i = 0; i < n; i++) look(i); else { const c = r.closed ? Math.round((from - o) / STEP) : clamp(Math.round((from - o) / STEP), 0, n - 1); for (let i = -12; i <= 12; i++) look(c + i); }
  const q = T[best], t = (x - q.x) * q.fx + (z - q.z) * q.fz, s = best * STEP + t, p = bit(o + s); return { s: r.closed ? o + (((s % r.length) + r.length) % r.length) : o + s, u: (x - p.x) * p.fz - (z - p.z) * p.fx };
}
/** How high its surface is, so far beside its middle. */
export const surface = (b: Bit, u: number) => b.y - Math.sin(b.bank) * u;
/** Gate A is at s = 0; gate B, where a lap ends. */
export const GATE_B = Math.round(along(OUT.x, OUT.z).s / STEP) * STEP;

// ── the way in, and the hard way round into B ──
const cos = Math.cos(IN.dir * DEG), sin = Math.sin(IN.dir * DEG);
/** Where the curve out of B has come round onto the straight: from there on it is one road. */
export const JOIN = along(IN.x - cos * 45, IN.z - sin * 45).s;
{ const e = bit(JOIN), L = 760; ribbon(4, "approach", trace(e.x - cos * L, e.z - sin * L, IN.dir, [L]), false, () => TOP, soft([[0, 46], [300, 32], [L, 26]]), one);
  const x = 1310, a = bit(4 * RIBBON); ribbon(5, "hook", trace(x, a.z + ((x - a.x) * sin) / cos, IN.dir, ["a", [84, -(180 - OUT.dir + IN.dir)], "b"], [OUT.x + 60 * Math.SQRT1_2, OUT.z + 60 * Math.SQRT1_2]), false, () => TOP, () => 27, () => 0.3); }
export const APPROACH = RIBBONS[4], HOOK = RIBBONS[5];

// ── the practice roads: what each asks of you, and the bends to do it in (how fast one can be taken: glide.ts) ──
/** steer: the stick is enough. bank: only with the air brake. brake: only slower. both: only slower, and with the air brake. */
export type Ask = "steer" | "bank" | "brake" | "both";
/** A bend to practise: from, to (s), what it asks, its (smallest) radius, how far round (degrees, + left). */
export interface Bend { from: number; to: number; ask: Ask; R: number; turn: number }
/** A road that leaves the main track: at s there, which side (−1 left, 1 right), what it teaches; where it comes down again. */
export interface Split { ribbon: Ribbon; ask: Ask; side: number; at: number; nose: number; land: number; bends: Bend[]; /** the pieces it is made of, all lengths worked out */ way: Piece[] }
export const SPLITS: Split[] = [];
/** The straight through the cave, from where to where. */
const HALL = (() => { let a = 0; const n = TRACK.length; for (let i = 0; i < n; i++) if (Math.abs(TRACK[i].fx + 1) < 1e-4) { a = i; break; } let b = a; while (Math.abs(TRACK[b + 1].fx + 1) < 1e-4) b++; return { from: a * STEP, to: b * STEP }; })();
/** A piece of it, what it asks, and whether the bend began with the piece before. */
type Lesson = [Piece, Ask?, true?];
/** land: where it comes down again (s, on whichever ribbon), beside: so far to the right of its middle. high: [share of its way, height over the cave's road]. */
function split(id: number, name: string, ask: Ask, side: number, at: number, land: number, beside: number, way: Lesson[], w: number, high: [number, number][], thin = 0) {
  const s0 = HALL.from + at, a = bit(s0), e = bit(land), off = side * (a.w - w), marks: number[] = [];
  const pts = trace(a.x + a.fz * off, a.z - a.fx * off, 180, way.map((q) => q[0]), [e.x + e.fz * beside, e.z - e.fx * beside], marks, true);
  const r = ribbon(id, name, pts, false, (s, L) => ramp([[0, DEEP], [190, DEEP], ...high.map(([t, y]) => [t * L, DEEP + y] as [number, number]), [L - 90, e.y + HOP], [L, e.y + HOP]])(s), (s, L) => w - thin * smooth(L - 400, L - 200, s), (s) => smooth(250, 310, s)); // (flat as long as it still lies on the main track)
  const o = id * RIBBON, bends: Bend[] = []; way.forEach(([p, ask, on], i) => { if (!ask || !Array.isArray(p)) return; const q = on ? (way[i - 1][0] as [number, number]) : null; const e = tight(p[0]) ? EASE : 0; bends.push({ from: o + marks[q ? i - 1 : i] + e, to: o + marks[i] + e + p[0] * Math.abs(p[1]) * DEG, ask, R: p[0], turn: p[1] + (q ? q[1] : 0) }); });
  let nose = s0; for (let s = s0; s < s0 + 400; s += STEP) { const b = bit(s), q = along(b.x, b.z, undefined, r); if (Math.abs(q.u) > b.w + w) { nose = s; break; } }
  const all = pts.reduce((v, p, i) => v + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0); SPLITS.push({ way: way.map(([p], i) => (p === "a" || p === "b" ? Math.round((marks[i + 1] ?? all) - marks[i]) : p)), ribbon: r, ask, side, at: s0, nose, land, bends });
}
// (1 and 2 come down side by side: so both get narrower towards their ends)
// (a road leaves with 20° over 400 m radius, slowly enough to change your mind)
// 66 m wide, as wide as seven ships look on it. What a bend asks is worked out (metric.ts, tools/training.ts) for the ship whose air brake slows it, too ("air",
// models.ts). The first road is blue all along; on the second the red bends get harder one by one; on the third a red one, then two pairs of hairpins for
// both tools: on a road that wide no bend wants the brake alone. Their shapes were searched for (clear of each other and of the main track).
split(1, "stick", "steer", -1, 430, HALL.from + 100, -22, [[60], [[400, 20]], [40], [[260, 70], "steer"], [120], [[260, 90], "steer"], ["a"], [[230, -60], "steer"], [120], [[240, 150], "steer"], ["b"], [[230, 90], "steer"], [260]], 33, [[0.17, 18], [0.5, 16], [0.62, 4], [0.8, 4], [0.9, 26], [0.945, 26]], 12);
split(2, "air brake", "bank", 1, 720, HALL.from + 60, 22, [[60], [[400, -20]], [40], [[230, -135], "steer"], [170], [[130, -115], "bank"], [160], [[90, 83], "bank"], ["a"], [[250, 85], "steer"], ["b"], [[90, -90], "bank"], [190], [[70, -80], "bank"], [150], [[260, -88], "steer"], [260]], 33, [[0.3, 10], [0.55, -14], [0.85, 26], [0.92, 26]], 12);
split(3, "brake", "both", -1, 1000, RIBBON + 2810, 0, [[60], [[400, 20]], [40], [[240, 65], "steer"], [180], [[90, 90], "bank"], [300], [[250, 45], "steer"], ["a"], [[40, -147], "both"], [150], [[40, 147], "both"], [160], [[250, -35], "steer"], ["b"], [[40, -147], "both"], [178], [[40, 147], "both"], [150], [[200, 85], "steer"], [140]], 33, [[0.15, -20], [0.27, -34], [0.52, -36], [0.92, 20]], 7);

// ── what is round it ──
/** The room it has: in a tunnel (half width, height, as a vault), in the open, or in the great cave and its side caves. */
export type Place = "tunnel" | "open" | "cave";
export const CAVES = (() => { let a = 0, b = GATE_B; while (bit(a).y > -178) a += STEP; while (bit(b).y > -190) b -= STEP; return [{ from: 0, to: a, wide: 34, high: 30 }, { from: b, to: GATE_B, wide: 34, high: 30 }]; })(); // (they open high up in the great cave's walls)
/** The tunnel at s: how wide (half) and how high it is there, or null. */
export function cave(s: number): { w: number; h: number } | null { if (s < 0 || s >= RIBBON) return null; for (const c of CAVES) if (s >= c.from && s <= c.to) return { w: c.wide, h: c.high }; return null; }
export const placeOf = (s: number): Place => (outside(s) ? "open" : cave(s) ? "tunnel" : "cave");
/** Between the gates, on the outside: here you may get off the ground. */
export const outside = (s: number) => { const r = ribbonOf(s); return r === MAIN ? s >= GATE_B : r === APPROACH || r === HOOK; };
export const railed = (s: number) => !outside(s) || (s < RIBBON && (s < GATE_B + 24 || s > LAP - 40));
/** The ground between the three roads outside, paved too: x, z all round. */
const YARD: [number, number][] = (() => { const o: [number, number][] = [], push = (s: number) => { const b = bit(s); o.push([b.x, b.z]); }; for (let s = 5 * RIBBON; s <= 5 * RIBBON + HOOK.length; s += 12) push(s); for (let s = along(o[o.length - 1][0], o[o.length - 1][1]).s; s < JOIN; s += 12) push(s); return o; })();
/** Whether a place outside lies on the road: which ribbon, s and u; or null. from: the ribbon it is on, which it keeps as long as it can. */
export function paved(x: number, z: number, from?: number): { s: number; u: number } | null {
  const own = from === undefined ? null : ribbonOf(from); let far: { s: number; u: number } | null = null;
  for (const r of own ? [own, APPROACH, MAIN, HOOK] : [APPROACH, MAIN, HOOK]) {
    const q = r === own ? along(x, z, from) : along(x, z, r === MAIN ? OPEN_MID : undefined, r); if (r === MAIN && r !== own) { const c = openAt(x, z); q.s = c.s; q.u = c.u; }
    if (!outside(q.s) || (!r.closed && (q.s < r.id * RIBBON - 4 || q.s > r.id * RIBBON + r.length + 4))) continue; if (Math.abs(q.u) <= bit(q.s).w) return q; if (r === own) far = q;
  }
  let inn = false; for (let i = 0, j = YARD.length - 1; i < YARD.length; j = i++) { const a = YARD[i], b = YARD[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inn = !inn; }
  return inn ? far ?? along(x, z, undefined, APPROACH) : null;
}
const OPEN_MID = (GATE_B + LAP) / 2;
/** The nearest place on the main track's open part. */
function openAt(x: number, z: number) { let s = GATE_B, D = 1e18; for (let i = GATE_B / STEP; i < TRACK.length; i++) { const q = TRACK[i], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < D) { D = d; s = i * STEP; } } return along(x, z, s); }

/** The next gate, going that way: 1 A, −1 B, 0 none; and how far it is. */
export function ahead(s: number, way: number): { gate: number; far: number } {
  const r = ribbonOf(s), t = s - r.id * RIBBON; if (r === APPROACH) return way > 0 ? { gate: 1, far: r.length - t + LAP - JOIN } : { gate: 0, far: 1e9 };
  if (r === HOOK) return way > 0 ? { gate: -1, far: r.length - t + 60 } : { gate: 0, far: 1e9 };
  return outside(s) ? (way > 0 ? { gate: 1, far: LAP - s } : { gate: -1, far: s - GATE_B }) : { gate: 0, far: 1e9 };
}

/** Where the ribbons meet inside: on the main track between `at` and a little past the nose, a road lies partly on it. */
export function branch(s: number): Split | null { for (const q of SPLITS) { if (s < RIBBON) { if (s > q.at - 30 && s < q.nose + 60) return q; } else if (ribbonOf(s) === q.ribbon) return s - q.ribbon.id * RIBBON < q.nose - q.at + 60 ? q : null; } return null; }

/** The ground is made to fit it, once (g: the heights, as in terrain.ts): level with it where it lies open, so that you can come
 *  down onto it from anywhere; cut away before the mouths; and kept over the roofs of the tunnels. */
export function* bed(g: Float32Array): Generator<void, void> {
  const S = N + 1, low = new Float32Array(S * S).fill(1e9), high = new Float32Array(S * S).fill(-1e9), flat = new Float32Array(S * S); let c = 0;
  for (const r of [MAIN, APPROACH, HOOK]) for (let i = 0; i < r.bits.length; i++) {
    const s = r.id * RIBBON + i * STEP, b = r.bits[i], k = cave(s), open = outside(s), deep = k && s > 40 && s < GATE_B - 40, R = deep ? k.w + 40 : 150; if (!open && (!k || b.y + k.h < -120)) continue;
    const i0 = Math.ceil((b.x - R + HALF) / CELL), i1 = Math.floor((b.x + R + HALF) / CELL), j0 = Math.ceil((b.z - R + HALF) / CELL), j1 = Math.floor((b.z + R + HALF) / CELL);
    for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) {
      const x = q * CELL - HALF - b.x, z = j * CELL - HALF - b.z, end = r !== MAIN && (i === 0 || i === r.bits.length - 1); if (!end && Math.abs(x * b.fx + z * b.fz) > STEP) continue; // (every place by the bit beside it)
      const u = x * b.fz - z * b.fx, e = end ? Math.hypot(x, z) : Math.abs(u), n = j * S + q;
      if (deep) { const h = e / (k.w + 6), t = b.y + k.h * Math.sqrt(Math.max(0, 1 - h * h)) + 9 - Math.max(0, e - k.w - 6) * 1.6; if (t > high[n]) high[n] = t; continue; }
      if (open) { const t = r === MAIN ? Math.min(smooth(GATE_B - 8, GATE_B + 60, s), smooth(LAP + 8, LAP - 60, s)) : 1, w = (1 - smooth(b.w + 5, b.w + 14 + 90 * t, e)); if (w > flat[n]) flat[n] = w; }
      low[n] = Math.min(low[n], b.y - 0.7 + Math.max(0, e - b.w - 9) * (open ? 1.1 : 2.4));
    }
    if (++c % 30 === 0) yield;
  }
  for (let j = 0; j < S; j++) for (let q = 0; q < S; q++) { const x = q * CELL - HALF, z = j * CELL - HALF; if (x > 1250 && x < IN.x && z > -130 && z < 130 && !flat[j * S + q] && paved(x, z)) flat[j * S + q] = 1; }
  for (let k = 0; k < g.length; k++) { if (g[k] < high[k]) g[k] = high[k]; if (flat[k]) g[k] += (TOP - 0.7 - g[k]) * flat[k]; if (g[k] > low[k]) g[k] = low[k]; }
}
