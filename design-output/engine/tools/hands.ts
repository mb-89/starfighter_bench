// hands.ts — hands on the stick for the corridors of the training ground, without a picture: an ordinary player, who sees everything a
// quarter of a second late and does not hold quite still; the same one cutting the corners; and the simple ones, for what the field does by itself.
import { step, worldAt } from "../src/sim/step.ts";
import { newTraining } from "../src/sim/mission/index.ts";
import { TRAIN } from "../src/sim/mission/ground.ts";
import { seen } from "../src/sim/mission/see.ts";
import { stickFor } from "../src/sim/mission/player.ts";
import { nearest, spot, type Line } from "../src/sim/mission/line.ts";
import { room } from "../src/sim/mission/terrain.ts";
import { DUCTS, inside } from "../src/sim/mission/ducts.ts";
import { hole } from "../src/sim/mission/ducts.ts";
import { BTN } from "../src/core/input.ts";
import type { World } from "../src/sim/world.ts";

export const wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q)), clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** A ship on the training ground, standing somewhere and flying. */
export function ship(x: number, y: number, z: number, look: number, V = 78): World {
  const w = worldAt("level", 0); newTraining(w); const m = w.m!, s = w.ship; m.t = 600; s.x = s.px = x; s.y = s.py = y; m.d = m.pd = TRAIN.d + z; m.look = m.plook = look; m.gv = [-Math.sin(look) * V, Math.cos(look) * V]; w.speed = V; m.auth = 1; s.vy = 0; return w;
}
export interface Hands { /** stick, −1 … 1, right and up, if it is not steered by eye */ x?: number; y?: number; /** how far to the inside of the bends it goes, as a share of the room there */ cut?: number; boost?: boolean; brake?: boolean; /** brakes for what lies aside: as one has to where nothing carries it round */ eases?: boolean; btn?: number;
  /** the stick only from here on, by eye before that (s) */ from?: number; /** how late (ticks), how unsteady, how far ahead it looks (s) */ late?: number; shake?: number; ahead?: number; /** what else it does, by its place */ also?: (w: World, s: number) => { u?: number; v?: number; btn?: number; brake?: boolean } }
/** What they sent last: stick right, down, boost, brake, buttons. */
export let sent: number[] = [];
/** One tick of these hands along a line. */
export function hands(h: Hands, l: Line) {
  const late: number[][] = [], lag = h.late ?? 30;
  return (w: World) => {
    const m = w.m!, z = m.d - TRAIN.d, q = nearest(l, w.ship.x, z), more = h.also?.(w, q.s) ?? {}; let X = h.x ?? 0, Y = h.y ?? 0;
    if (h.x === undefined || q.s < (h.from ?? -1e9)) {
      const far = Math.max(16, w.speed * (h.ahead ?? 0.8)), a = spot(l, q.s + far), b = spot(l, q.s + far * 1.3), u = more.u ?? (h.cut ? -Math.sign(b.bend) * Math.min(1, Math.abs(b.bend) * 120) * a.lim * h.cut : 0), P = seen(w, a.x + Math.cos(a.to) * u, a.y + (more.v ?? 0), TRAIN.d + a.z + Math.sin(a.to) * u), L = Math.hypot(P[0], P[2]) || 1;
      late.push([clamp(P[2] > 0 ? P[0] / P[2] : Math.sign(P[0]) * 9, -3, 3), clamp(P[1] / L, -1, 1)]); const g = late.length > lag ? late.shift()! : [0, 0]; [X, Y] = stickFor(w, g[0] + Math.sin(w.tick / 31) * (h.shake ?? 0.05), g[1]);
    }
    if (more.btn && more.btn & BTN.bank && !m.side && Math.abs(X) < 0.4) X = 0.4 * (Math.sign(X) || 1); const slow = h.eases && Math.abs(late[late.length - 1]?.[0] ?? 0) > 0.3 && w.speed > 60;
    sent = [Math.round(X * 127), Math.round(-Y * 127), h.boost ? 255 : 0, (h.brake && q.s >= (h.from ?? -1e9)) || more.brake || slow ? 255 : 0, (h.btn ?? 0) | (more.btn ?? 0)]; step(w, sent as never);
  };
}
/** Through the gates of a duct: to the hole, on its side for the upright ones, on the brake while it is not in front of one or that is shut. */
export const gates = (i: number) => (w: World, s: number) => {
  const m = w.m!, g = DUCTS[i].gates.find((q) => q.s > s + 1); if (!g || g.s - s > 75) return {}; const G = g, far = g.s - s, h = hole(G, m.t), then = hole(G, m.t + (far / Math.max(12, w.speed)) * 120), q = inside(i, w.ship.x, w.ship.y, m.d - TRAIN.d), off = Math.hypot(q.u - h.u, q.v - h.y);
  return { u: h.u, v: h.y, btn: g.kind === "slot" && far < 60 ? BTN.bank : 0, brake: far < 45 && (off > (g.kind === "slot" ? 1 : 1.6) || (g.kind === "shutter" && then.w < 3)) };
};
/** What happened on the way from a to b along it: the time, how often it touched something, crashes, how far aside it was (share of the room, at most, and 90 % of the time less than), how far off the way it pointed at most,
 *  the mean speed, how quickly the view's turning changed at most (rad/s²), and how it leaned in the bends (mean, rad, inwards). */
export interface Trip { done: boolean; sec: number; hits: number; deaths: number; aside: number; often: number; off: number; /** where it was in the bends (mean, share of the room, inwards) */ inner: number; speed: number; jerk: number; lean: number; s: number; w: World }
export function trip(w: World, l: Line, h: Hands, a: number, b: number, sec = 90, each?: (w: World, s: number) => void): Trip {
  const m = w.m!, go = hands(h, l), r: number[] = [], o: Trip = { done: false, sec: 0, hits: 0, deaths: 0, aside: 0, often: 0, off: 0, inner: 0, speed: 0, jerk: 0, lean: 0, s: 0, w }; let t = -1, n = 0, wy = m.wy, stun = 0, lean = 0, bends = 0;
  for (let i = 0; i < sec * 120 && w.scene === "level"; i++) {
    const d = m.deaths; go(w); if (m.deaths > d) o.deaths++; if (m.stun > stun) o.hits++; stun = m.stun; const z = m.d - TRAIN.d, q = nearest(l, w.ship.x, z), p = spot(l, q.s); o.s = q.s; each?.(w, q.s); if (![w.ship.x, w.ship.y, m.d, m.look, w.speed].every(Number.isFinite)) throw new Error("not a number");
    if (t < 0 && q.s >= a) t = i; if (t < 0 || m.mode !== 6) { wy = m.wy; continue; } n++; o.speed += w.speed; const u = Math.abs(q.off) / p.lim; r.push(u); o.aside = Math.max(o.aside, u); o.off = Math.max(o.off, Math.abs(wrap(Math.atan2(-m.gv[0], m.gv[1]) - p.to))); if (i > 5) o.jerk = Math.max(o.jerk, Math.abs(m.wy - wy) * 120); wy = m.wy; if (Math.abs(p.bend) > 0.006) { lean += w.ship.roll * Math.sign(p.bend); o.inner -= (q.off / p.lim) * Math.sign(p.bend); bends++; }
    if (q.s >= b) { o.done = true; o.sec = (i - t) / 120; break; }
  }
  o.speed /= n || 1; o.inner /= bends || 1; o.lean = lean / (bends || 1); r.sort((a, b) => a - b); o.often = r[Math.floor(r.length * 0.9)] ?? 0; return o;
}
export const show = (o: Trip) => `${o.done ? o.sec.toFixed(1) + " s" : `not (at ${o.s.toFixed(0)})`}, ${o.speed.toFixed(0)} m/s, ${o.hits} hits, ${o.deaths} lost, aside ${o.often.toFixed(2)} (most ${o.aside.toFixed(2)}, in bends ${o.inner.toFixed(2)}), off its way ${(o.off * 57.3).toFixed(0)}°, view ${o.jerk.toFixed(0)} rad/s², leans ${(o.lean * 57.3).toFixed(0)}°`;
export { BTN, room };
