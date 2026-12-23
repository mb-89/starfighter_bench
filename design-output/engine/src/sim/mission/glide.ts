// glide.ts — down on the road: the ship as a glider, on the track (track.ts). A simulation in the plane,
// with the height on a spring; modelled on F-Zero:
//
//   The stick turns the body, at once, and it goes exactly where the nose points: the grip takes the sideways speed away, but
//   only so much of it (m/s²); faster than that, it is carried wide. The drift (its button, held, and the stick) turns the nose twice as
//   hard, but the grip lets go: it slides on the way it went, and its way comes after the nose a moment later (glide.drift); let go, the
//   grip takes it to where the nose points. Slower, the same turning makes a tighter bend: that is what the brake is for.
//   The pedal pushes it (off it, it rolls out and stands), boost comes in bursts, all power in the drives makes it faster.
//   It hangs over the ground on a spring; where the ground falls away it flies, and falls. The rails throw it back and take
//   little. Its own weight pulls it down a slope and into a banked bend.
import type { World } from "../world.ts";
import * as P from "../../core/params.ts";
import { DT, clamp, emit } from "./util.ts";
import { type Mission, F } from "./types.ts";
import { TRAIN } from "./ground.ts";
import { ahead, along, APPROACH, bit, branch, GATE_B, LAP, MAIN, outside, paved, railed, RIBBON, ribbonOf, soilAt, SPLITS, surface, TOP } from "./track.ts";

P.group("glide", "Glider (attached to the ground)", [
  { id: "glide.cruise", label: "Speed", min: 40, max: 250, step: 5, def: 150, unit: "m/s" },
  { id: "glide.full", label: "Speed, all power in the drives", min: 60, max: 400, step: 5, def: 180, unit: "m/s" },
  { id: "glide.boost", label: "Boost: faster by", min: 1, max: 2, step: 0.05, def: 1.45, unit: "×" },
  { id: "glide.kick", label: "Boost: how hard it pushes", min: 0.5, max: 5, step: 0.1, def: 2.4, unit: "× thrust" },
  { id: "glide.burst", label: "Boost: one press lasts", min: 0.3, max: 4, step: 0.1, def: 1.2, unit: "s" },
  { id: "glide.roll", label: "Off the pedal: slowed by", min: 0, max: 80, step: 1, def: 24, unit: "m/s²" },
  { id: "glide.brake", label: "Speed, braking", min: 10, max: 150, step: 5, def: 75, unit: "m/s" },
  { id: "glide.push", label: "Thrust", min: 10, max: 150, step: 5, def: 45, unit: "m/s²" },
  { id: "glide.stop", label: "Brake", min: 10, max: 200, step: 5, def: 95, unit: "m/s²" },
  { id: "glide.turn", label: "Turning", min: 0.3, max: 3, step: 0.01, def: 1.12, unit: "rad/s" },
  { id: "glide.fast", label: "Fast, it turns less (0: as much as ever)", min: 0, max: 1, step: 0.05, def: 0.15 },
  { id: "glide.quick", label: "How quickly it starts to turn", min: 2, max: 30, step: 1, def: 19, unit: "1/s" },
  { id: "glide.still", label: "How quickly it stops turning", min: 2, max: 30, step: 1, def: 30, unit: "1/s" },
  { id: "glide.in", label: "The stick: taken over within", min: 0.01, max: 0.3, step: 0.01, def: 0.02, unit: "s" },
  { id: "glide.out", label: "The stick, let go: gone within", min: 0.01, max: 0.4, step: 0.01, def: 0.09, unit: "s" },
  { id: "glide.lean", label: "Leaning: turns harder by", min: 1, max: 3, step: 0.05, def: 2, unit: "×" },
  { id: "glide.air", label: "A slows it too, steering or not (share of the brake)", min: 0, max: 0.8, step: 0.05, def: 0.3 },
  { id: "glide.hold", label: "Grip: the most it holds", min: 40, max: 600, step: 10, def: 200, unit: "m/s²" },
  { id: "glide.edge", label: "Grip, leaning", min: 40, max: 800, step: 10, def: 450, unit: "m/s²" },
  { id: "glide.drift", label: "Drifting: its way comes after the nose this quickly (0: at once, no drift)", min: 0, max: 15, step: 0.1, def: 4.5, unit: "1/s" },
  { id: "glide.keep", label: "The grip takes hold again: so much of the sliding becomes speed", min: 0, max: 1, step: 0.05, def: 0.85, unit: "×" },
  { id: "glide.bump", label: "A hard bump costs so much boost (a light one a little)", min: 0, max: 1, step: 0.05, def: 0.3 },
  { id: "glide.throw", label: "The rail throws it back to the middle within", min: 0.2, max: 1.2, step: 0.05, def: 0.45, unit: "s" },
  { id: "glide.cost", label: "What a bend costs of the thrust", min: 0, max: 1, step: 0.05, def: 0.15 },
  { id: "glide.high", label: "Height over the ground", min: 1.5, max: 8, step: 0.1, def: 3.2, unit: "m" },
  { id: "glide.weight", label: "Weight", min: 10, max: 150, step: 5, def: 55, unit: "m/s²" },
  { id: "glide.view", label: "How soon you look where it goes", min: 2, max: 20, step: 0.5, def: 9.5, unit: "1/s" },
  { id: "glide.soft", label: "… and how hard at most your view is swung round (0: no limit)", min: 0, max: 30, step: 0.5, def: 3.5, unit: "rad/s²" },
  { id: "glide.nose", label: "Look: with the nose (1) or the way it slides (0)", min: 0, max: 1, step: 0.05, def: 0.45 },
  { id: "glide.far", label: "Camera: how far behind", min: 0.4, max: 1.5, step: 0.05, def: 0.85, unit: "×" },
  { id: "glide.up", label: "Camera: higher by", min: -1, max: 5, step: 0.1, def: 1.3, unit: "m" },
  { id: "glide.down", label: "Camera: looks down (share of that)", min: -1, max: 4, step: 0.1, def: 1.2, unit: "×" },
  { id: "glide.wide", label: "Camera: wider when fast", min: 0, max: 40, step: 1, def: 24, unit: "°" },
  { id: "glide.tip", label: "It lies over in a bend", min: 0, max: 60, step: 1, def: 26, unit: "°" },
]);

const G = Math.PI / 180, wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q));
/** From how far it can be pulled down. */
export const REACH = 70;
/** The way in: along the straight before the gate, going the right way, not down yet. */
export function approaching(w: World): boolean {
  const m = w.m!, s = w.ship, z = m.d - TRAIN.d; if (!m.train || m.gl || m.mode === 1) return false;
  const b = bit(APPROACH.id * RIBBON), dx = s.x - b.x, dz = z - b.z, t = dx * b.fx + dz * b.fz, u = dx * b.fz - dz * b.fx, L = APPROACH.length;
  return t > -420 && t < L - 60 && Math.abs(u) < 55 + (L - t) * 0.2 && s.y < TOP + 150 && m.gv[0] * b.fx + m.gv[1] * b.fz > 0.6 * w.speed;
}
/** Down onto the road, where it lies in the open. */
export function attach(w: World): boolean {
  const m = w.m!, s = w.ship, z = m.d - TRAIN.d; if (s.y > TOP + REACH || s.y < TOP - 4) return false; const q = paved(s.x, z); if (!q) return false; const b = bit(q.s);
  m.gl = 2; m.hs = q.s; m.beside = Math.abs(q.u); m.way = m.gv[0] * b.fx + m.gv[1] * b.fz < 0 ? -1 : 1; m.head = Math.atan2(-m.gv[0], m.gv[1]); m.om = 0; m.air = 0; m.cant = 0; m.wall = 0; m.run = 0; m.slip = 0; m.toss = 0; m.hand = [0, 0, 0, 0, 0]; m.sl = m.sb = m.jet = 0; m.side = 0; emit(m, F.tipOpen, 0, 0, m.d, { a: 0 }); return true;
}
/** Up off it again: between the gates only. (Off its edge there, it is let go by itself: by = less of a push.) */
export function release(w: World, by = 24): boolean {
  const m = w.m!; if (!outside(m.hs)) return false;
  m.gl = 0; m.run = 0; m.push = [0, by]; m.tilt = 0; m.nose.wy = m.nose.wp = 0; return true;
}

/** Which road it is on now, and where: s and u. Two roads that lie partly on each other are one, with the two outer edges; at the
 *  end of a practice road it jumps down onto the next. null: it has left the road, outside. */
function where(m: Mission, x: number, z: number): { s: number; u: number } | null {
  const q = along(x, z, m.hs); if (outside(m.hs) && (outside(q.s) || ribbonOf(q.s) !== MAIN)) return paved(x, z, m.hs);
  const r = ribbonOf(m.hs), own = SPLITS.find((t) => t.ribbon === r);
  if (own && !r.closed) { const t = q.s - r.id * RIBBON; if (t >= r.length - 2) { m.air = 9; return along(x, z, own.land); } if (t < 6 && m.way < 0) return along(x, z, own.at); }
  const lim = bit(q.s).w - EDGE, by = Math.abs(q.u) - lim; if (by <= 0) return q;
  const t = branch(q.s); if (!t) return q;
  const o = own ? along(x, z, t.at + q.s - r.id * RIBBON) : along(x, z, t.ribbon.id * RIBBON + q.s - t.at); if (!own && o.s < t.ribbon.id * RIBBON + 8) return q; /* (it has not begun yet) */ const over = Math.abs(o.u) - (bit(o.s).w - EDGE); return over < by ? o : q;
}
/** So far inside its edge the ship meets the rail. */
const EDGE = 4.2;

/** How fast it can turn (rad/s) at a speed. Speed over this is the radius of its bend: that is what the bends of the practice roads are measured by. */
const turning = (v: number, lean: boolean) => P.get("glide.turn") * (125 / Math.max(60, v)) ** P.get("glide.fast") * (lean ? P.get("glide.lean") : 1) * Math.max(0.35, Math.min(1, v / 25)); // (standing, it turns on the spot)
/** What the grip does in a time: f ahead, l sliding to the left. */
function grips(f: number, l: number, lean: boolean, soft: number, dt: number): [number, number] {
  const most = P.get(lean ? "glide.edge" : "glide.hold") * soft * dt, k = P.get("glide.drift"), by = lean && k > 0 ? clamp(l * (1 - Math.exp(-k * dt)), -most, most) : clamp(l, -most, most), n = l - by;
  return [f + P.get("glide.keep") * (Math.sqrt(f * f + l * l - n * n) - f), n];
}
/** What it goes for: the pedal (gas 0 … 1), boost, all power in the drives; the brake, and what the drift takes. */
function goal(base: number, gas: number, boosting: boolean, br: number, slows: number): number {
  const to = base * (boosting ? P.get("glide.boost") : gas), low = P.get("glide.brake"), q = to > low ? to + (low - to) * Math.max(br, slows) : to * (1 - br); return q < 1 ? 0 : q;
}
/** How far towards a rate of turning it comes in a time: it may stop quicker than it starts. */
const comes = (om: number, to: number, dt: number) => (to - om) * (1 - Math.exp(-dt * P.get(om * to >= 0 && Math.abs(to) >= Math.abs(om) ? "glide.quick" : "glide.still")));
/** Where it will go from here if the hands stay as they are: places on the ground (x, z, s), 1/60 s apart, up to the rail. hit: it ends there. */
export function foresee(m: Mission, x0: number, sec = 1.7, z0 = m.d - TRAIN.d): { way: [number, number, number][]; hit: boolean ; end: { gv: [number, number]; head: number; om: number; hs: number } | null } {
  const [x, bank, boost, full, gas = 1] = m.hand, boosting = boost > 0, lean = bank > 0, h = 1 / 60, way: [number, number, number][] = []; let X = x0, Z = z0, gx = m.gv[0], gz = m.gv[1], head = m.head, om = m.om, s = m.hs;
  const base = P.get(full ? "glide.full" : "glide.cruise"), push = P.get("glide.push") * (full ? 1.25 : 1), air = bank ? P.get("glide.air") : 0, bite = air ? BITE : 0, to = goal(base, gas, boosting, m.br, air), kick = boosting ? P.get("glide.kick") : 0.5, drag = (q: number) => push * (q < base ? (q / base) ** 2 : q / base);
  for (let t = 0; t < sec; t += h) {
    const v = Math.hypot(gx, gz), soil = soilAt(s), top = to * soil.speed; om += comes(om, -x * turning(v, lean) * soil.turn, h); head += om * h;
    const fx = -Math.sin(head), fz = Math.cos(head); let f = gx * fx + gz * fz, l = -gx * fz + gz * fx; const tired = 1 - P.get("glide.cost") * Math.min(1.5, Math.abs(om)) - (lean ? TIRE * Math.abs(x) : 0);
    f = Math.max(0, f + ((drag(top) + (f < top * 0.97 ? push * kick + soil.kick + 60 * clamp(1 - f / (0.8 * base), 0, 1) : 0)) * tired - drag(f) - (f > top + 2 ? (P.get("glide.stop") * Math.max(m.br, bite) + soil.stop + P.get("glide.roll") * (1 - (boosting ? 1 : gas))) * Math.min(1, (f - top) / 10) : 0)) * h);
    [f, l] = grips(f, l, lean, soil.grip, h); gx = f * fx - l * fz; gz = f * fz + l * fx; X += gx * h; Z += gz * h;
    const q = along(X, Z, s), r = ribbonOf(q.s); if (!r.closed && (q.s < r.id * RIBBON || q.s > r.id * RIBBON + r.length - 2)) return { way, hit: false, end: null }; s = q.s; way.push([X, Z, s]); if (Math.abs(q.u) > bit(s).w - EDGE) return { way, hit: !branch(s), end: null };
  }
  return { way, hit: false, end: { gv: [gx, gz], head, om, hs: s } };
}
/** What leaning takes of the thrust, with the stick right over. */
const TIRE = 0.12;
/** How hard the air brake slows it: a share of the brake. */
const BITE = 0.6;

/** One tick on the ground. x: the stick, bank: whether it drifts, air: whether that button is down (it slows it, steering or not), gas: the pedal, 0 … 1. */
export function race(w: World, x: number, bank: boolean, boosting: boolean, full: boolean, air = bank, gas = 1) {
  const m = w.m!, s = w.ship, g = m.gv, dead = m.mode === 1, z = m.d - TRAIN.d, weight = P.get("glide.weight");
  // ── what lies under it ──
  const v0 = Math.hypot(g[0], g[1]) || 1, dx = g[0] / v0, dz = g[1] / v0, q = where(m, s.x, z); if (!q) { release(w, 16); return; }
  if (ribbonOf(q.s) !== ribbonOf(m.hs) && ribbonOf(q.s).id > 0 && !outside(q.s)) m.run = 3; // (into a practice road: the clock stands still)
  const b = bit(q.s), u = q.u, c = dx * b.fx + dz * b.fz, r = dx * b.fz - dz * b.fx; m.beside = Math.abs(u); lap(m, q.s); m.hs = q.s; if (Math.abs(c) > 0.2) m.way = Math.sign(c);
  const next = ahead(q.s, m.way), D = next.far, t = -Math.sin(b.bank), y0 = surface(b, clamp(u, -b.w, b.w)), slope = b.up * c + t * r, hx = -Math.sin(m.look), hz = Math.cos(m.look), side = t * (hx * b.fx + hz * b.fz) - b.up * (hx * b.fz - hz * b.fx);
  // ── height ──
  const H = P.get("glide.high"), h = s.y - y0, rise = slope * v0; let up = -weight;
  if (h < H * 1.6) { up = 130 * (H - h) - 17 * (s.vy - rise); if (h < H) up = Math.max(up, -weight); m.air = 0; } else m.air++;
  if (m.air > 30 && h < H * 1.7 && s.vy < -14) m.shake = Math.max(m.shake, Math.min(0.5, -s.vy * 0.012));
  s.vy = clamp(s.vy + up * DT, -90, 90); if (h < 1.2) { s.y = y0 + 1.2; s.vy = Math.max(s.vy, rise); }
  // ── turning ──
  const soft = m.air > 8 ? 0.4 : 1, lean = bank && x !== 0;
  const slows = air ? P.get("glide.air") : 0; m.hand = [x, lean ? 1 : air ? -1 : 0, boosting ? 1 : 0, full ? 1 : 0, gas]; m.slip = lean && P.get("glide.drift") > 0 ? 1 : 0; const soil = soilAt(q.s), turn = turning(v0, lean) * soil.turn;
  m.om += comes(m.om, -x * turn * soft, DT); m.head += m.om * DT;
  // ── the push, and the slide ──
  const fx = -Math.sin(m.head), fz = Math.cos(m.head); let f = g[0] * fx + g[1] * fz, l = -g[0] * fz + g[1] * fx; // ahead, and to the left
  const base = full ? P.get("glide.full") : P.get("glide.cruise"), push = P.get("glide.push") * (full ? 1.25 : 1); let to = dead ? 0 : goal(base, gas, boosting, m.br, slows) * soil.speed;
  const shut = next.gate !== 0 && (next.gate > 0 ? m.door : m.doorB) < 0.6; if (shut) to = Math.min(to, Math.sqrt(Math.max(0, D - 34) * 2 * 45)); // the gate is shut: it waits before it
  const drag = (q: number) => push * (q < base ? (q / base) ** 2 : q / base), tired = 1 - P.get("glide.cost") * Math.min(1.5, Math.abs(m.om)) - (lean ? TIRE * Math.abs(x) : 0);
  const thr = (drag(to) + (f < to * 0.97 ? push * (boosting ? P.get("glide.kick") : 0.5) + soil.kick + 60 * clamp(1 - f / (0.8 * base), 0, 1) : 0)) * tired; m.thr += (thr - m.thr) * (thr < m.thr || boosting ? 1 : 1 - Math.exp(-DT * 6)); // (it comes, and goes at once)
  let acc = m.thr - drag(Math.max(0, f)) - (to > 0 || f > 6 ? weight * 0.5 * slope / Math.hypot(1, slope) : 0); if (f > to + 2) acc -= (P.get("glide.stop") * Math.max(m.br, slows ? BITE : 0, dead ? 1 : 0, shut && D < 700 ? 1 : 0) + soil.stop + P.get("glide.roll") * (1 - (boosting ? 1 : gas))) * Math.min(1, (f - to) / 10);
  f = Math.max(0, f + acc * DT); if (to === 0 && f < 6) f = Math.max(0, f - 12 * DT); // (off the pedal it comes to a stand)
  [f, l] = grips(f, l, lean, soft * soil.grip, DT);
  l -= weight * 0.35 * Math.sin(b.bank) * DT; // the banked road carries it round
  g[0] = f * fx - l * fz; g[1] = f * fz + l * fx;
  if (m.toss) { // the rail has just thrown it back: along the road, and over to its middle, whatever the hands do
    const T = P.get("glide.throw"), e = Math.sign(m.toss), left = Math.abs(m.toss) / T; if (ribbonOf(q.s) !== ribbonOf(m.hs) || !railed(q.s) || m.air > 20 || u * e < b.w * 0.12) m.toss = 0; else { const v = Math.max(v0, Math.hypot(g[0], g[1])), back = Math.min(v * 0.5, (2 * (b.w - EDGE - b.w * 0.12) / T) * left), on = Math.sqrt(v * v - back * back) * m.way; g[0] = b.fx * on - b.fz * e * back; g[1] = b.fz * on + b.fx * e * back; m.head = Math.atan2(-b.fx * m.way, b.fz * m.way); m.om = v * b.bend * m.way; m.toss = Math.abs(m.toss) > DT ? m.toss - e * DT : 0; }
  }
  s.x += (g[0] + Math.cos(m.look) * m.push[0]) * DT; m.d += (g[1] + Math.sin(m.look) * m.push[0]) * DT; s.y += s.vy * DT; s.vx = 0;
  rails(w);
  // ── where you look: between the nose and the way it goes; and how it lies ──
  const v = Math.hypot(g[0], g[1]), go = v > 8 ? Math.atan2(-g[0], g[1]) : m.head, N = P.get("glide.nose"), eye = go + wrap(m.head - go) * N, k = P.get("glide.view");
  const round = clamp(k * wrap(eye - m.look), -4, 4), hard = P.get("glide.soft") * DT; m.wy = hard > 0 ? m.wy + clamp(round - m.wy, -hard, hard) : round; m.look += m.wy * DT; m.ptilt = m.tilt; m.tilt += (clamp(Math.atan(slope) * 0.8, -0.5, 0.5) - m.tilt) * (1 - Math.exp(-DT * 6)); m.pcant = m.cant; m.cant += (Math.atan(side) - m.cant) * (1 - Math.exp(-DT * 8));
  m.lean += (-x * P.get("glide.tip") * G * (bank ? 1.8 : 1) - m.lean) * (1 - Math.exp(-DT * 9));
  m.psurge = m.surge; m.surge += (clamp((v - w.speed) / DT, -90, 130) - m.surge) * (1 - Math.exp(-DT * 5)); w.speed = v; m.psway = m.sway; m.sway += (clamp(-m.wy * 0.9, -1.6, 1.6) - m.sway) * (1 - Math.exp(-DT * 5));
}

/** The rails: they throw it back into the middle third of the road, headed along it (so there is a way out of every wall), and take a little of its speed. What they cost is boost, never the ship: with none
 *  left it goes on just the same, only without. */
function rails(w: World) {
  const m = w.m!, s = w.ship, z = m.d - TRAIN.d; if (!railed(m.hs)) return; const q = where(m, s.x, z); if (!q || ribbonOf(q.s) !== ribbonOf(m.hs)) return; // (over an open edge onto the other road)
  const b = bit(q.s), u = q.u, lim = b.w - EDGE; if (Math.abs(u) <= lim) return;
  const e = Math.sign(u), by = Math.abs(u) - lim, nx = b.fz * e, nz = -b.fx * e, into = m.gv[0] * nx + m.gv[1] * nz; s.x -= nx * by; m.d -= nz * by; if (into <= 0) return;
  const v = Math.hypot(m.gv[0], m.gv[1]), t0 = m.gv[0] * b.fx + m.gv[1] * b.fz, t = Math.sign(t0) * Math.max(Math.abs(t0), v * 0.92), keep = 0.97 - 0.13 * clamp((into - 8) / 80, 0, 1), back = into * 0.3 + 6; m.gv[0] = b.fx * t * keep - nx * back; m.gv[1] = b.fz * t * keep - nz * back;
  { const rise = b.up * t * keep + Math.sin(b.bank) * e * back; if (s.vy > rise) s.vy = rise; } // (what carried it up the bank ends here, too: it does not sail over the rail)
  if (into > 3 && m.mode !== 1) { const c = Math.min(m.boost, P.get("glide.bump") * clamp(into / 70, 0.12, 1)); m.boost -= c; m.knock = Math.min(1, m.knock + c); if (m.boost <= 0 && !m.dry) { m.dry = 1; emit(m, F.empty, s.x, s.y, m.d); } }
  const way = Math.atan2(-b.fx * m.way, b.fz * m.way), off = wrap(m.head - way); if (Math.abs(off) < 1.5) m.head -= off * clamp(0.25 + into / 90, 0, 0.8); m.om *= 0.4; m.push = [0, 0]; if (Math.abs(t) > 30 && m.mode !== 1) m.toss = e * P.get("glide.throw");
  m.shake = Math.max(m.shake, 0.08 + into * 0.008); if (into > 6) emit(m, into > 40 ? F.crash : F.spark, s.x + nx * 3, s.y, m.d + nz * 3, { a: 1, s: 0.25 }); // (a small flash: a rail must not blind you)
}

/** The gates and the clock: s, where it is on the track now (m.hs: a tick ago). In through one, out through the other: a lap. */
function lap(m: Mission, s: number) {
  const was = outside(m.hs), is = outside(s), inn = ribbonOf(s) === MAIN && s < LAP / 2 ? 1 : -1, out = ribbonOf(m.hs) === MAIN && m.hs < LAP / 2 ? -1 : 1;
  if (was && !is) { m.dirn = inn; m.run = 2; m.lapT = 0; }
  else if (!was && is) { if (m.run === 2 && out === m.dirn) { m.last1 = m.lapT; const k = out > 0 ? "best" : "bestB"; if (!m[k] || m.lapT < m[k]) m[k] = m.lapT; m.lapF = 1; } m.run = 0; }
  else if (m.run === 2) m.lapT++;
  if (is) m.run = m.pw[0] >= 0.99 ? 1 : 0; // all power in the drives, between the gates: the one you go for opens
}
/** The gates themselves, every tick: the one you go for, when you may; both while somebody is in there. */
export function gate(m: Mission) {
  const on = m.gl === 2, inside = on && !outside(m.hs), to = on && m.run === 1 ? ahead(m.hs, m.way).gate : 0, move = (q: number, open: boolean) => clamp(q + (open ? DT / 0.8 : -DT / 1.2), 0, 1); if (!m.gl) m.run = 0;
  m.phug = m.hug; m.hug = clamp(m.hug + (m.gl ? DT / 0.7 : -DT / 0.6), 0, 1);
  m.door = move(m.door, inside || to > 0); m.doorB = move(m.doorB, inside || to < 0); m.lapF = Math.max(0, m.lapF - DT / 3); m.knock *= 1 - 2.2 * DT; if (m.knock < 0.004) m.knock = 0;
}
/** Where all power may go into the drives. */
export const fullHere = (m: Mission) => m.gl === 2;
