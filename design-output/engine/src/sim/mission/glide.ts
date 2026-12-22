// glide.ts — down on the ground: the ship as a glider, on the desert or on the track (track.ts). A simulation in the plane,
// with the height on a spring; modelled on F-Zero:
//
//   The stick turns the body, at once, and it goes exactly where the nose points: the grip takes the sideways speed away, but
//   only so much of it (m/s²). A bend taken faster than that, on the trigger, breaks it loose: now it holds little and turns
//   more, and slides until the sideways speed is gone or you let go of the trigger. Leaning (bank) holds and turns harder and
//   costs speed. It is always pushed on; boost pushes harder, all power in the drives most.
//   It hangs over the ground on a spring; where the ground falls away it flies, and falls. The rails throw it back and take
//   little. Its own weight pulls it down a slope and into a banked bend.
import type { World } from "../world.ts";
import * as P from "../../core/params.ts";
import { DT, clamp, emit } from "./util.ts";
import { type Mission, F } from "./types.ts";
import { TRAIN } from "./ground.ts";
import { flatness, groundAt, room } from "./terrain.ts";
import { along, bit, cave, GATE_B, LAP, outside, railed, surface } from "./track.ts";

P.group("glide", "Glider (attached to the ground)", [
  { id: "glide.cruise", label: "Speed", min: 40, max: 250, step: 5, def: 125, unit: "m/s" },
  { id: "glide.full", label: "Speed, all power in the drives", min: 60, max: 400, step: 5, def: 180, unit: "m/s" },
  { id: "glide.boost", label: "Boost: faster by", min: 1, max: 2, step: 0.05, def: 1.3, unit: "×" },
  { id: "glide.brake", label: "Speed, braking", min: 10, max: 150, step: 5, def: 60, unit: "m/s" },
  { id: "glide.push", label: "Thrust", min: 10, max: 150, step: 5, def: 45, unit: "m/s²" },
  { id: "glide.stop", label: "Brake", min: 10, max: 200, step: 5, def: 70, unit: "m/s²" },
  { id: "glide.turn", label: "Turning", min: 0.3, max: 3, step: 0.05, def: 1.05, unit: "rad/s" },
  { id: "glide.fast", label: "Fast, it turns less (0: as much as ever)", min: 0, max: 1, step: 0.05, def: 0.15 },
  { id: "glide.quick", label: "How quickly it starts to turn", min: 2, max: 30, step: 1, def: 13, unit: "1/s" },
  { id: "glide.lean", label: "Leaning: turns harder by", min: 1, max: 2.5, step: 0.05, def: 1.4, unit: "×" },
  { id: "glide.hold", label: "Grip: the most it holds", min: 40, max: 600, step: 10, def: 200, unit: "m/s²" },
  { id: "glide.edge", label: "Grip, leaning", min: 40, max: 600, step: 10, def: 260, unit: "m/s²" },
  { id: "glide.slide", label: "Grip, once it has broken loose", min: 20, max: 400, step: 5, def: 95, unit: "m/s²" },
  { id: "glide.swing", label: "Loose, it turns more by", min: 1, max: 2.5, step: 0.05, def: 1.4, unit: "×" },
  { id: "glide.cost", label: "What a bend costs of the thrust", min: 0, max: 1, step: 0.05, def: 0.15 },
  { id: "glide.high", label: "Height over the ground", min: 1.5, max: 8, step: 0.1, def: 3.2, unit: "m" },
  { id: "glide.weight", label: "Weight", min: 10, max: 150, step: 5, def: 55, unit: "m/s²" },
  { id: "glide.view", label: "How soon you look where it goes", min: 2, max: 20, step: 0.5, def: 7, unit: "1/s" },
  { id: "glide.nose", label: "Look: with the nose (1) or the way it slides (0)", min: 0, max: 1, step: 0.05, def: 0.25 },
  { id: "glide.far", label: "Camera: how far behind", min: 0.4, max: 1.5, step: 0.05, def: 0.85, unit: "×" },
  { id: "glide.up", label: "Camera: higher by", min: -1, max: 5, step: 0.1, def: 1.3, unit: "m" },
  { id: "glide.down", label: "Camera: looks down (share of that)", min: -1, max: 4, step: 0.1, def: 1.2, unit: "×" },
  { id: "glide.wide", label: "Camera: wider when fast", min: 0, max: 40, step: 1, def: 24, unit: "°" },
  { id: "glide.tip", label: "It lies over in a bend", min: 0, max: 60, step: 1, def: 26, unit: "°" },
]);

const G = Math.PI / 180, wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q));
/** From how far it can be pulled down. */
export const REACH = 70;
/** The way in: over the straight before the gate, going the right way, not attached yet. */
export function approaching(w: World): boolean {
  const m = w.m!, s = w.ship, z = m.d - TRAIN.d; if (!m.train || m.gl || m.mode === 1) return false;
  return s.x > 420 && s.x < 1380 && Math.abs(z - 290) < 60 + (1500 - s.x) * 0.22 && s.y < 130 && m.gv[0] > 0.6 * w.speed;
}
/** Where the ground is even enough, and near: attach. */
export function attach(w: World): boolean {
  const m = w.m!, s = w.ship, z = m.d - TRAIN.d, q = along(s.x, z), on = Math.abs(q.u) < bit(q.s).w && !railed(q.s) && Math.abs(s.y - bit(q.s).y) < REACH;
  if (!on && (s.y - groundAt(s.x, z) > REACH || flatness(s.x, z) < 0.8 || room(s.x, s.y, z) < 2)) return false;
  m.gl = 1; m.hs = q.s; m.beside = Math.abs(q.u); m.way = m.gv[0] * bit(q.s).fx + m.gv[1] * bit(q.s).fz < 0 ? -1 : 1; m.head = Math.atan2(-m.gv[0], m.gv[1]); m.om = 0; m.air = 0; m.cant = 0; m.wall = 0; m.run = 0; m.slip = 0; emit(m, F.tipOpen, 0, 0, m.d, { a: 0 }); return true;
}
/** Off the ground again. Not on the track itself: only between the gates, and on open ground. */
export function release(w: World): boolean {
  const m = w.m!; if (m.gl === 2 && !outside(m.hs)) return false;
  m.gl = 0; m.run = 0; m.push = [0, 24]; m.tilt = 0; m.nose.wy = m.nose.wp = 0; return true;
}

/** One tick on the ground. x: the stick, bank: whether it leans in. */
export function race(w: World, x: number, bank: boolean, boosting: boolean, full: boolean) {
  const m = w.m!, s = w.ship, g = m.gv, dead = m.mode === 1, z = m.d - TRAIN.d, weight = P.get("glide.weight");
  // ── what lies under it: the track, or the ground, a little evened out ──
  let y0: number, slope: number, side: number, D = 1e9, over = -1e9, to_ = m.way || 1, b = null as ReturnType<typeof bit> | null, u = 0; const v0 = Math.hypot(g[0], g[1]) || 1, dx = g[0] / v0, dz = g[1] / v0;
  { const q = along(s.x, z, m.gl === 2 ? m.hs : undefined); b = bit(q.s); u = q.u; m.beside = Math.abs(u);
    if (m.gl === 1 && Math.abs(u) < b.w && !cave(q.s) && s.y > surface(b, u) - 2 && s.y < surface(b, u) + REACH && !railed(q.s)) m.gl = 2; // onto it
    else if (m.gl === 2 && Math.abs(u) > b.w + 2 && !railed(q.s)) m.gl = 1; // off it
    const c = dx * b.fx + dz * b.fz; if (m.gl === 2) { lap(m, q.s); if (Math.abs(c) > 0.2) to_ = Math.sign(c); D = c > 0 ? LAP - q.s : q.s - GATE_B; if (!outside(q.s)) D = 1e9; }
    else { over = !cave(q.s) && Math.abs(u) < b.w + 4 ? surface(b, u) : -1e9; b = null; if (!fullHere(m)) m.run = 0; } m.hs = q.s; }
  if (b) { const c = dx * b.fx + dz * b.fz, r = dx * b.fz - dz * b.fx, t = -Math.sin(b.bank); y0 = surface(b, clamp(u, -b.w, b.w)); slope = b.up * c + t * r; const hx = -Math.sin(m.look), hz = Math.cos(m.look), hc = hx * b.fx + hz * b.fz, hr = hx * b.fz - hz * b.fx; side = t * hc - b.up * hr; m.way = to_; }
  else { const a = 7, h = (f: number, r: number) => groundAt(s.x + dx * f + dz * r, z + dz * f - dx * r), mid = h(0, 0), f = h(a * 2, 0), k = h(-a, 0), r = h(0, a), l = h(0, -a); y0 = Math.max(mid, (mid + f + k + r + l) / 5); slope = clamp((f - k) / (3 * a), -1, 1); if (over > y0) y0 = over; /* (across the road) */ side = clamp((r - l) / (2 * a), -0.7, 0.7); }
  // ── height ──
  const H = P.get("glide.high"), h = s.y - y0, rise = slope * v0; let up = -weight;
  if (h < H * 1.6) { up = 130 * (H - h) - 17 * (s.vy - rise); if (h < H) up = Math.max(up, -weight); m.air = 0; } else { m.air++; if (m.gl === 1 && h < REACH && m.air < 3) m.air = 3; }
  if (m.air > 30 && h < H * 1.7 && s.vy < -14) m.shake = Math.max(m.shake, Math.min(0.5, -s.vy * 0.012));
  s.vy = clamp(s.vy + up * DT, -90, 90); if (h < 1.2) { s.y = y0 + 1.2; s.vy = Math.max(s.vy, rise); }
  // ── turning ──
  const soft = m.air > 8 ? 0.4 : 1, off = Math.abs(wrap(m.head - Math.atan2(-g[0], g[1]))), lean = bank && x !== 0;
  const turn = P.get("glide.turn") * (125 / Math.max(60, v0)) ** P.get("glide.fast") * (lean ? P.get("glide.lean") : 1) * (m.slip ? P.get("glide.swing") * clamp(1 - off / 0.7, 0, 1) : 1) * (1 + 0.25 * m.br) * Math.min(1, v0 / 25);
  m.om += (-x * turn * soft - m.om) * (1 - Math.exp(-DT * P.get("glide.quick"))); m.head += m.om * DT;
  // ── the push, and the slide ──
  const fx = -Math.sin(m.head), fz = Math.cos(m.head); let f = g[0] * fx + g[1] * fz, l = -g[0] * fz + g[1] * fx; // ahead, and to the left
  const base = full ? P.get("glide.full") : P.get("glide.cruise"), push = P.get("glide.push") * (full ? 1.25 : 1); let to = dead ? 0 : base * (boosting ? P.get("glide.boost") : 1); to += (P.get("glide.brake") - to) * m.br;
  const shut = !!b && (m.way > 0 ? m.door : m.doorB) < 0.6; if (shut) to = Math.min(to, Math.sqrt(Math.max(0, D - 34) * 2 * 45)); // the gate is shut: it waits before it
  const drag = (q: number) => push * (q < base ? (q / base) ** 2 : q / base), tired = 1 - P.get("glide.cost") * Math.min(1.5, Math.abs(m.om)) - (lean ? 0.2 * Math.abs(x) : 0);
  const thr = (drag(to) + (f < to * 0.97 ? push * (boosting ? 0.9 : 0.5) + 60 * clamp(1 - f / (0.8 * base), 0, 1) : 0)) * tired; m.thr += (thr - m.thr) * (thr < m.thr ? 1 : 1 - Math.exp(-DT * 6)); // (it comes, and goes at once)
  let acc = m.thr - drag(Math.max(0, f)) - weight * 0.5 * slope / Math.hypot(1, slope); if (f > to + 2) acc -= P.get("glide.stop") * Math.max(m.br, dead ? 1 : 0, shut && D < 700 ? 1 : 0) * Math.min(1, (f - to) / 10);
  f = Math.max(0, f + acc * DT);
  const firm = P.get(lean ? "glide.edge" : "glide.hold") * soft, loose = P.get("glide.slide") * soft;
  if (!m.slip && Math.abs(l) > firm * DT + 0.6 && boosting && v0 > 60) m.slip = 1; else if (m.slip && (!boosting || Math.abs(l) < loose * DT + 1.5)) m.slip = 0;
  l -= clamp(l, -DT * (m.slip ? loose : firm), DT * (m.slip ? loose : firm));
  if (b) l -= weight * 0.35 * Math.sin(b.bank) * DT; // the banked road carries it round
  g[0] = f * fx - l * fz; g[1] = f * fz + l * fx;
  s.x += (g[0] + Math.cos(m.look) * m.push[0]) * DT; m.d += (g[1] + Math.sin(m.look) * m.push[0]) * DT; s.y += s.vy * DT; s.vx = 0;
  if (b) rails(w, b);
  // ── where you look: between the nose and the way it goes; and how it lies ──
  const v = Math.hypot(g[0], g[1]), go = v > 8 ? Math.atan2(-g[0], g[1]) : m.head, N = P.get("glide.nose"), eye = go + wrap(m.head - go) * N, k = P.get("glide.view");
  m.wy = clamp(k * wrap(eye - m.look), -4, 4); m.look += m.wy * DT; m.ptilt = m.tilt; m.tilt += (clamp(Math.atan(slope) * 0.8, -0.5, 0.5) - m.tilt) * (1 - Math.exp(-DT * 6)); m.pcant = m.cant; m.cant += (Math.atan(side) - m.cant) * (1 - Math.exp(-DT * 8));
  m.lean += (-x * P.get("glide.tip") * G * (bank ? 1.8 : 1) - m.lean) * (1 - Math.exp(-DT * 9));
  m.psurge = m.surge; m.surge += (clamp((v - w.speed) / DT, -90, 130) - m.surge) * (1 - Math.exp(-DT * 5)); w.speed = v; m.psway = m.sway; m.sway += (clamp(-m.wy * 0.9, -1.6, 1.6) - m.sway) * (1 - Math.exp(-DT * 5));
}

/** The rails: they throw it back, and take little of its speed along them. */
function rails(w: World, b: ReturnType<typeof bit>) {
  const m = w.m!, s = w.ship, z = m.d - TRAIN.d; if (!railed(m.hs)) return;
  const u = (s.x - b.x) * b.fz - (z - b.z) * b.fx, lim = b.w - 4.2; if (Math.abs(u) <= lim) return;
  const e = Math.sign(u), by = Math.abs(u) - lim, nx = b.fz * e, nz = -b.fx * e, into = m.gv[0] * nx + m.gv[1] * nz; s.x -= nx * by; m.d -= nz * by; if (into <= 0) return;
  const t = m.gv[0] * b.fx + m.gv[1] * b.fz, keep = 0.99 - 0.22 * clamp((into - 12) / 80, 0, 1), back = into * 0.6 + 2; m.gv[0] = b.fx * t * keep - nx * back; m.gv[1] = b.fz * t * keep - nz * back;
  const way = Math.atan2(-b.fx * m.way, b.fz * m.way), off = wrap(m.head - way); if (Math.abs(off) < 1.5) m.head -= off * clamp(0.25 + into / 90, 0, 0.8); m.om *= 0.4; m.push = [0, 0];
  m.shake = Math.max(m.shake, 0.08 + into * 0.008); if (into > 6) emit(m, into > 40 ? F.crash : F.spark, s.x + nx * 3, s.y, m.d + nz * 3, { a: 1 });
}

/** The gates and the clock: s, where it is on the track now (m.hs: a tick ago). In through one, out through the other: a lap. */
function lap(m: Mission, s: number) {
  const was = outside(m.hs), is = outside(s);
  if (was && !is) { m.dirn = m.hs > (GATE_B + LAP) / 2 ? 1 : -1; m.run = 2; m.lapT = 0; }
  else if (!was && is) { const by = s > (GATE_B + LAP) / 2 ? -1 : 1; if (m.run === 2 && by === m.dirn) { m.last1 = m.lapT; const k = by > 0 ? "best" : "bestB"; if (!m[k] || m.lapT < m[k]) m[k] = m.lapT; m.lapF = 1; } m.run = 0; }
  else if (m.run === 2) m.lapT++;
  if (is) m.run = m.pw[0] >= 0.99 ? 1 : 0; // all power in the drives, between the gates: the one you go for opens
}
/** The gates themselves, every tick: the one you go for, when you may; both while somebody is in there. */
export function gate(m: Mission) {
  const on = m.gl === 2, inside = on && !outside(m.hs), move = (q: number, open: boolean) => clamp(q + (open ? DT / 0.8 : -DT / 1.2), 0, 1); if (!m.gl) m.run = 0;
  m.phug = m.hug; m.hug = clamp(m.hug + (m.gl ? DT / 0.7 : -DT / 0.6), 0, 1);
  m.door = move(m.door, inside || (on && m.run > 0 && m.way > 0)); m.doorB = move(m.doorB, inside || (on && m.run > 0 && m.way < 0)); m.lapF = Math.max(0, m.lapF - DT / 3);
}
/** Where all power may go into the drives: on the track, and on the ground beside it between the gates. */
export function fullHere(m: Mission) { return m.gl === 2 || (m.gl === 1 && outside(m.hs) && m.beside < 150); }
