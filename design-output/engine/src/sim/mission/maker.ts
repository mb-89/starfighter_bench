// maker.ts — bends and tracks made to order (docs/TRACKS.md): what the player is to do, and how hard, is fixed; the shape follows from it.
import * as params from "../../core/params.ts"; import { BENDS } from "./bends.ts"; import { close, crossing, isBend, lay, type Stretch } from "./draft.ts"; import { BUSY, inputs } from "./driver.ts"; import { allowed, colour, feel, least, leaves, LIMIT, loadOf, type Mood, moods, strain } from "./metric.ts";

export type Free = "R" | "deg" | "w";
/** From easy to hard. */
const RANGE: Record<Free, [number, number]> = { R: [420, 25], deg: [12, 165], w: [50, 8] };
export interface Made { q: Stretch; tier: number; hard: number; /** the last moment to turn in (s) */ late: number }
/** The bend that asks for that tool, and is that hard with it (0 … 1: as much as a person can do): one of its numbers is searched for, the others stay. null: there is none.
 *  Where that cannot be had, it is as near to it as such a bend gets. */
export function order(q: Stretch, tool: number, hard: number, free: Free): Made | null {
  const [a, z] = RANGE[free], sign = Math.sign(q.deg ?? 1) || 1, at = (t: number): Stretch => { const v = a + (z - a) * t; return { ...q, [free]: free === "deg" ? sign * v : v }; }, need = LIMIT / Math.max(0.1, Math.min(1, hard));
  /** The first place on the way from easy to hard from which on it holds. */
  const from = (f: (s: Stretch) => boolean): number => { const N = 8; let i = 0; while (i <= N && !f(at(i / N))) i++; if (!i) return 0; if (i > N) return 2; let lo = (i - 1) / N, hi = i / N; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (f(at(m))) hi = m; else lo = m; } return hi; };
  const least1 = tool ? from((s) => { for (let T = 0; T < tool; T++) if (leaves(s, T, LIMIT)) return false; return true; }) : 0, right = from((s) => !leaves(s, tool, need)), t = Math.max(least1, right > 1 ? (tool ? least1 : 1) : right);
  for (const k of [t, t + 0.01, t - 0.01, t - 0.02, t + 0.03]) { if (k > 1 || k < 0) continue; const s = at(k); s[free] = free === "w" ? Math.round(s.w! * 2) / 2 : Math.round(s[free]!); const c = colour(s); if (c.tier === tool) return { q: s, tier: tool, hard: LIMIT / least(c), late: c.late }; } return null;
}

export interface Wish { /** how long (s) */ sec: number; /** how hard at the beginning and at the end (0 … 1) */ from: number; to: number; /** the usual half width */ w: number; /** the most it may ask for (0 stick … 3 both) */ tools: number; /** narrow places */ narrow: boolean; seed: number }
/** Longer (m) it must not get: the workshop lays 9 km at most. */
export const LONGEST = 8800;
/** A whole track to order: a ring that does not run over itself. (The way home is made of easy bends; of a few tries the one that is least boring and never too much is taken.) */
export function course(o: Wish): Stretch[] {
  o = { ...o, sec: Math.min(o.sec, LONGEST / 170 - 4) }; const metres = (w: Stretch[]) => w.reduce((v, q) => v + (isBend(q) ? (q.R! * Math.abs(q.deg!) * Math.PI) / 180 + 56 : q.len!), 0);
  let best: Stretch[] = [], B = 1e9; const t0 = Date.now(); for (let i = 0; i < 60; i++) { const way = part({ ...o, seed: o.seed + i * 101 }), c = close({ name: "", way }, way.length - 1); if (!c || metres(c.way) > LONGEST) { if (!best.length && !c && metres(way) < LONGEST) best = way; continue; } const f = moods(lay({ name: "", way: c.way, closed: true }, 3), hardness(c.way)), H = hardness(c.way), most = allowed(Math.max(o.from, o.to)), cost = Math.max(...f.map((q) => q.boredom)) + Math.max(0, Math.max(...f.map((q) => q.strain)) - most) * 2 + Math.max(0, Math.max(...H) - 1) * 5; if (cost < B) { B = cost; best = c.way; } if (cost < 0.65 || Date.now() - t0 > 12000) break; } return best;
}
const seen = new Map<string, ReturnType<typeof colour>>();
/** How hard each bend of a ring is, coming from the one before. */
export function hardness(way: Stretch[]): number[] {
  const l = lay({ name: "", way, closed: true }, 3), C = l.bends.map((b) => { const q = { R: way[b.i].R, deg: Math.abs(way[b.i].deg!), w: way[b.i].w, soil: way[b.i].soil }, k = JSON.stringify(q); if (!seen.has(k)) seen.set(k, colour(q)); return seen.get(k)!; }); lay({ name: "", way, closed: true }, 3);
  return l.bends.map((b, i) => { const n = l.bends.length, p = (i + n - 1) % n, a = l.bends[p], gap = b.from - a.tail + (i ? 0 : l.ribbon.length); return strain(least(C[i]), n > 1 ? loadOf(b.turn, C[i].tier, C[i].late, gap, a.turn, C[p].tier) : 0); });
}
/** What the catalogue (bends.ts, made by tools/bends.ts) was worked out for: other handling, and it does not count. */
export const handling = () => ["turn", "fast", "quick", "lean", "hold", "edge", "drift", "keep", "kick", "boost", "full", "cruise", "brake", "push", "cost", "stop", "air"].map((q) => params.get(`glide.${q}`)).join();
/** All that `part` may ask for on a road that wide. */
export const asks = (w: number): [Stretch, number, Free][] => [...BLUE.map((deg): [Stretch, number, Free] => [{ deg, w }, 0, "R"]), ...[1, 2, 3].flatMap((tool) => (tool === 1 ? RED : BLACK).map((R): [Stretch, number, Free] => [{ R, w }, tool, "deg"])), ...SLIM.flatMap((R) => SLIMDEG.flatMap((deg) => [0, 1].map((tool): [Stretch, number, Free] => [{ R, deg }, tool, "w"])))];
const BLUE = [50, 70, 90], RED = [70, 90, 110, 130], BLACK = [40, 50, 60], SLIM = [240, 300], SLIMDEG = [35, 50];
const made = new Map<string, Made | null>();
/** The ship handles in another way now: what was worked out no longer holds. */
export function forget() { made.clear(); seen.clear(); }
/** The part of it that is made to order; about a sixth of the time is left for the way home. */
function part(o: Wish): Stretch[] {
  let r = (o.seed * 7919 + 17) % 2147483647; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647, pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)], way: Stretch[] = [{ len: 300, w: o.w }]; let t = 300 / 170, feels: Mood = { strain: 0, boredom: 0 }, turn0 = 0, tier0 = 0, tries = 0, stuck = 0, resting = false; const steps: { n: number; turn: number; tier: number; feels: Mood }[] = [];
  const long = (q: Stretch) => (isBend(q) ? (q.R! * Math.abs(q.deg!) * Math.PI) / 180 : q.len!);
  // it wanders along a big circle that comes back to the beginning: of the two ways round a bend mostly the one that ends nearer to it
  const round = pick([1, -1]), T = o.sec * 0.86, rho = (o.sec * 170 * 0.72) / (2 * Math.PI), end = (more: Stretch[]) => { let x = 0, z = 0, d = 0; for (const q of [...way, ...more]) { if (isBend(q)) { const e = Math.sign(q.deg!), k = d + (q.deg! * Math.PI) / 180; x += q.R! * e * (Math.sin(k) - Math.sin(d)); z -= q.R! * e * (Math.cos(k) - Math.cos(d)); d = k; } else { x += Math.cos(d) * q.len!; z += Math.sin(d) * q.len!; } } return [x, z, d]; };
  const away = (more: Stretch[]) => { const [x, z, d] = end([...more, { len: 150 }]), p = Math.min(0.97, (t + more.reduce((v, q) => v + long(q) / 170, 0) + 0.9) / o.sec) * 2 * Math.PI, gx = rho * Math.sin(p), gz = round * rho * (1 - Math.cos(p)); return Math.hypot(x - gx, z - gz) / 260 + Math.abs(d - round * p) / 1.1; };
  const first = (make: (e: number) => Stretch[]) => { const A = [1, -1].map((e) => ({ e, more: make(e) })).sort((a, b) => away(a.more) - away(b.more)); return rnd() < 0.88 ? A : A.reverse(); };
  const get = (q: Stretch, tool: number, hard: number, free: Free) => { const h = Math.round(hard * 10) / 10, k = JSON.stringify([q, tool, h, free]); if (!made.size) for (const [a, b] of Object.entries(BENDS[handling()] ?? {})) made.set(a, b); if (!made.has(k)) made.set(k, order(q, tool, h, free)); return made.get(k)!; };
  const fits = (more: Stretch[]) => crossing(lay({ name: "", way: [...way, ...more] }, 3)) === null, put = (more: Stretch[], hard: number) => { stuck = 0; steps.push({ n: more.length, turn: turn0, tier: tier0, feels: { ...feels } }); way.push(...more); for (const q of more) { t += long(q) / 170; feel(feels, isBend(q) ? hard : 0.09, Math.max(0, long(q) + (isBend(q) ? 110 : -110)) / 170); } }; // (one is busy with a bend from 70 m before it to 40 m after)
  while (t < T && tries++ < 400) {
    // nowhere to go: two steps back
    if (stuck > 3 && steps.length) { for (let i = 0; i < 2 && steps.length; i++) { const u = steps.pop()!; turn0 = u.turn; tier0 = u.tier; feels = u.feels; for (const q of way.splice(-u.n)) t -= long(q) / 170; } stuck = 0; }
    stuck++; const h = Math.max(0.2, Math.min(1, o.from + (o.to - o.from) * (t / T) + (rnd() - 0.5) * 0.15));
    if (feels.strain > allowed(h) || (resting && feels.strain > allowed(h) * 0.45)) { resting = true; const calm = first((e) => [{ len: 260, w: o.w }, { R: 380, deg: e * 35, w: o.w }, { len: 260, w: o.w }]).map((q) => q.more).find(fits); if (calm) { put(calm, 0.35); turn0 = 0; tier0 = 0; continue; } } else resting = false;
    // the harder it may be, the more tools
    const tool = rnd() < 0.35 ? 0 : Math.min(o.tools, Math.floor(rnd() * (1 + 3.4 * h))), slim = o.narrow && rnd() < 0.2, M = slim ? get({ R: pick(SLIM), deg: pick(SLIMDEG) }, Math.min(tool, 1), h, "w") : tool === 0 ? get({ deg: pick(BLUE), w: o.w }, 0, h, "R") : get({ R: pick(tool === 1 ? RED : BLACK), w: o.w }, tool, h, "deg"); if (!M || (tool === 0 && M.q.R! < 80)) continue; // (a kink that one cuts straight through is no bend)
    const more0 = Math.floor(rnd() * 4) * 20; for (const { e, more } of first((e) => { const n = inputs(e, M.tier, turn0, tier0), gap = Math.max(60, Math.round(((n / (BUSY * h) - M.late) * 165) / 5) * 5) + more0; return [{ len: slim ? Math.max(gap, 220) : gap, w: o.w }, { ...M.q, deg: e * Math.abs(M.q.deg!) }]; })) { if (fits([...more, { len: 420, w: o.w }])) { put(slim ? [...more, { len: 160, w: o.w }] : more, M.hard); turn0 = e; tier0 = M.tier; break; } }
  }
  way.push({ len: 320, w: o.w }); return way.reduce<Stretch[]>((all, q) => { const p = all[all.length - 1]; if (p && !isBend(p) && !isBend(q) && p.w === q.w) p.len = p.len! + q.len!; else all.push({ ...q }); return all; }, []);
}
