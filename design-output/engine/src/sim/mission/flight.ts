// flight.ts — how the ship flies when it flies freely: a simulation. A corridor is a field on top of it.
//
//   The stick moves the aim. The nose turns after it, with the torque its thrusters have (nose). What moves the ship are forces:
//     v' = thrust·cos β − drag(v) − airbrake − turning drag − g·sin γ       how fast (cruising is where thrust and drag are even)
//     χ' = lift sideways / (v·cos γ),  γ' = lift upwards / v            where to (heading and climb)
//     lift = what the ship can do · tanh(β / β₀), towards the nose;   β: the angle between the nose and the way it flies
//     what it can do = jets + wings · (v / cruise)² · how the wings lie: turning needs them on their side, so it rolls into turns
//   So it has a mass: it slides on where it was going, a turn costs speed, climbing too, diving gives it, fast it turns wide.
//   Not as in the world: the jets carry most of its weight when it is slow, letting go levels it out, close over flat ground
//   it is held up, and at the edge of the world it turns back by itself.
//   You look where it flies, a little late, so the ship goes ahead of you into a turn.
//
//   A corridor (Way) adds: it turns your view along itself, draws you to its middle while you do not steer, and takes the
//   speed out of any move towards its side. So you cannot leave it, and you cannot turn round in it, however hard you brake.
import type { World } from "../world.ts";
import * as P from "../../core/params.ts";
import { DT, clamp } from "./util.ts";
import { MAIN, wayAt, intoMouth } from "./room.ts";
import { CORE } from "./rail.ts";
import { TRAIN } from "./ground.ts";
import { EDGE, FLOOR } from "./terrain.ts";
import { cushion } from "./training.ts";

P.group("fly", "Free flight", [
  { id: "fly.cruise", label: "Speed", min: 30, max: 160, step: 2, def: 80, unit: "m/s" },
  { id: "fly.boost", label: "Speed, boosting", min: 60, max: 300, step: 5, def: 160, unit: "m/s" },
  { id: "fly.brake", label: "Speed, braking", min: 5, max: 80, step: 1, def: 32, unit: "m/s" },
  { id: "fly.thrust", label: "Thrust: how soon it has its speed back", min: 10, max: 80, step: 1, def: 30, unit: "m/s²" },
  { id: "fly.air", label: "Airbrake", min: 0, max: 120, step: 5, def: 42, unit: "m/s²" },
  { id: "fly.jets", label: "Turning: what the jets do", min: 10, max: 150, step: 5, def: 45, unit: "m/s²" },
  { id: "fly.wing", label: "Turning: what the wings do, at cruising speed", min: 0, max: 250, step: 5, def: 85, unit: "m/s²" },
  { id: "fly.most", label: "Turning: the most it stands", min: 50, max: 400, step: 10, def: 150, unit: "m/s²" },
  { id: "fly.slip", label: "How far it slides (nose off its way, for full lift)", min: 5, max: 60, step: 1, def: 20, unit: "°" },
  { id: "fly.cost", label: "What turning costs in speed", min: 0, max: 0.4, step: 0.01, def: 0.08, unit: "×" },
  { id: "fly.weight", label: "Weight: climbing slows, diving speeds up", min: 0, max: 40, step: 1, def: 18, unit: "m/s²" },
  { id: "fly.sink", label: "Slow, it sinks: share of its weight", min: 0, max: 1, step: 0.05, def: 0.3, unit: "×" },
  { id: "fly.torque", label: "Nose: how hard it is turned", min: 3, max: 60, step: 1, def: 16, unit: "rad/s²" },
  { id: "fly.spin", label: "Nose: how fast at most", min: 0.5, max: 8, step: 0.1, def: 3, unit: "rad/s" },
  { id: "fly.lean", label: "Rolls into a turn", min: 0, max: 80, step: 1, def: 52, unit: "°" },
  { id: "fly.rolls", label: "How quickly it rolls into it", min: 2, max: 20, step: 0.5, def: 9, unit: "1/s" },
  { id: "fly.view", label: "How soon you look where it flies", min: 1, max: 10, step: 0.1, def: 3.2, unit: "1/s" },
  { id: "fly.level", label: "Let go, it levels out", min: 0, max: 4, step: 0.1, def: 1.1, unit: "1/s" },
  { id: "fly.tilt", label: "How steeply you look up and down with it", min: 0, max: 60, step: 1, def: 32, unit: "°" },
  { id: "fly.sway", label: "The ship moves aside in the picture", min: 0, max: 5, step: 0.1, def: 1.6, unit: "m" },
  { id: "fly.horizon", label: "The horizon leans with the ship", min: 0, max: 0.6, step: 0.01, def: 0.16, unit: "×" },
  { id: "fly.far", label: "Fast you are further behind it, braking closer", min: 0, max: 3, step: 0.1, def: 1, unit: "×" },
  { id: "fly.surge", label: "Speeding up, it draws away from you", min: 0, max: 0.06, step: 0.002, def: 0.02, unit: "s²" },
  { id: "way.speed", label: "In a corridor: speed", min: 20, max: 100, step: 1, def: 48, unit: "m/s" },
  { id: "way.pull", label: "In a corridor: drawn to the middle", min: 0, max: 5, step: 0.1, def: 1.3, unit: "1/s" },
  { id: "way.side", label: "In a corridor: how far the nose moves you aside", min: 0.1, max: 1, step: 0.05, def: 0.5, unit: "×" },
]);

/** What a corridor does at a place: c how strongly (0…1), to: where it leads (m.look), bend: how much it turns per metre;
 *  off, offy: how far you are right of and above its middle; lim, limy: how far you may be. */
export interface Way { c: number; to: number; bend: number; off: number; offy: number; lim: number; limy: number }

/** The speed it goes for. */
export function pace(w: World, boosting: boolean, full: boolean): number {
  const m = w.m!, c = wayAt(w)?.c ?? 0, free = P.get("fly.cruise"), v = free + (P.get("way.speed") - free) * c;
  if (boosting) return v * (P.get("fly.boost") / free);
  return v * (full ? 0.6 : 1) * (1 + (P.get("fly.brake") / free - 1) * m.br); // all power in the weapons: slower, but it flies
}

/** How quickly its way may turn at most (rad/s). */
const SPIN = 2.1;
/** Faster than any drive makes it, out of the warp: the air brakes it hard down to here. */
const RUSH = { v: 175, k: 1.5 };
const G = Math.PI / 180, wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q));
/** A nose with a mass: turned towards `to` with so much torque, and stopped in time with the same. */
export function torque(q: number, rate: number, to: number, hard: number, most: number): [number, number] {
  const e = to - q, L = Math.abs(e), want = Math.sign(e) * Math.min(most, Math.sqrt(1.5 * hard * L), 14 * L), r = rate + clamp(want - rate, -hard * DT, hard * DT);
  return [q + r * DT, r];
}

/** One tick: the forces, and what they do. */
export function fly(w: World, boosting = false, full = false) {
  const m = w.m!, s = w.ship, a = m.aim, N = m.nose, way = wayAt(w), c = way?.c ?? 0, V0 = P.get("fly.cruise"), dead = m.mode === 1;
  back(w);
  let v = Math.max(8, Math.hypot(m.gv[0], s.vy, m.gv[1])), chi = Math.atan2(-m.gv[0], m.gv[1]), gam = Math.asin(clamp(s.vy / v, -0.98, 0.98));
  // ── lift: from the way it flies towards the nose ──
  const bh = wrap((m.wall ? chi + m.wall * 0.9 : m.look + N.yaw) - chi) * Math.cos(gam), bv = N.pitch - gam, b = Math.hypot(bh, bv) || 1e-6;
  const wing = P.get("fly.wing") * (v / V0) ** 2, lie = Math.sin(s.rolling ? 0 : s.roll) ** 2, jets = P.get("fly.jets"), most = P.get("fly.most"), lift = (Math.tanh(b / (P.get("fly.slip") * G)) / b) * (m.stun > 0 ? 0.25 : 1);
  const ah = bh * lift * (m.wall ? 260 : Math.min(most, jets + wing * lie)), g = m.train ? P.get("fly.weight") : 0;
  const av = bv * lift * Math.min(most, jets + wing * (1 - lie)) - g * P.get("fly.sink") * clamp(1 - (v / (0.75 * V0)) ** 2, 0, 1);
  // ── thrust, drag, weight ──
  const drag = (v: number) => P.get("fly.thrust") * (v < V0 ? (v / V0) ** 2 : v / V0), to = dead ? 26 : pace(w, boosting, full), over = v > to ? Math.max(c, m.br, dead ? 1 : 0) : 0;
  m.thr += (drag(to) + (v < 0.9 * to ? 18 * (1 - Math.max(0, Math.sin(gam))) : 0) - m.thr) * (1 - Math.exp(-DT * 7)); // the drives take a moment, and push harder while there is much to make up
  const along = m.thr * Math.cos(Math.min(1.4, b)) - drag(v) - over * P.get("fly.air") * Math.min(1, (v - to) / 12) - RUSH.k * Math.max(0, v - RUSH.v) - P.get("fly.cost") * Math.hypot(ah, av) - g * Math.sin(gam);
  v = Math.max(12, v + along * DT); chi += clamp(ah / (v * Math.max(0.25, Math.cos(gam))), -SPIN, SPIN) * DT; /* (never quicker than the view can follow, or it goes round on the spot for ever) */ gam = clamp(gam + (av / v) * DT, -1.35, 1.35);
  m.gv[0] = -Math.sin(chi) * Math.cos(gam) * v; m.gv[1] = Math.cos(chi) * Math.cos(gam) * v; s.vy = Math.sin(gam) * v; s.vx = 0;
  // ── where you look: where it flies, a little late; let go, it comes level ──
  const see = P.get("fly.view"); let turn = clamp(see * wrap(chi - m.look), -3.5, 3.5);
  if (way) turn = turn * (1 - c) * (1 - c) + c * (clamp(wrap(way.to - m.look) * 6, -3, 3) + way.bend * w.speed);
  m.wy += (turn - m.wy) * (1 - Math.exp(-DT * 12)); m.look += m.wy * DT;
  m.ptilt = m.tilt; const far = P.get("fly.tilt") * G; m.tilt = m.train ? clamp(m.tilt + (0.8 * see * (gam - m.tilt) - P.get("fly.level") * m.tilt * (1 - Math.min(1, Math.abs(a.sy) * 1.5))) * DT, -far, far) : 0;
  if (way) corridor(w, way);
  // ── ground and ceiling: it levels out ──
  if (m.train) { s.vy += (cushion(w, s.vy, v) - s.vy) * (1 - Math.exp(-DT * 10)); const up = FLOOR + TRAIN.top - s.y; if (s.vy > 0 && up < 60) s.vy *= clamp(up / 60, 0, 1); }
  s.x += (m.gv[0] + Math.cos(m.look) * m.push[0]) * DT; m.d += (m.gv[1] + Math.sin(m.look) * m.push[0]) * DT; s.y += (s.vy + m.push[1]) * DT;
  if (!m.train && m.arm < 0) { const Y = MAIN.y, left = s.vy > 0 ? Y - s.y : s.y + Y; if (left < 40) s.vy *= clamp(left / 40, 0, 1); s.y = clamp(s.y, -Y, Y); }
  const now = Math.hypot(m.gv[0], s.vy, m.gv[1]); m.psurge = m.surge; m.surge += (clamp((now - w.speed) / DT, -90, 130) - m.surge) * (1 - Math.exp(-DT * 5)); w.speed = now; if (m.stun > 0) m.stun--;
  m.psway = m.sway; m.sway += ((m.arm < 0 ? -m.wy / 1.4 : a.sx * 0.5) * P.get("fly.sway") - m.sway) * (1 - Math.exp(-DT * 3.5));
}
/** What a corridor does to it: along the way, less far aside, and never on into its side. */
function corridor(w: World, way: Way) {
  const m = w.m!, s = w.ship, a = m.aim, c = way.c, V = w.speed, nose = Math.atan(a.x), up = Math.atan2(a.y, Math.hypot(1, a.x)), side = Math.cos(up), gain = 1 + (P.get("way.side") - 1) * c;
  const ease = (v: number, off: number, lim: number) => (v * off > 0 ? v * (1 - c * clamp(Math.abs(off) / Math.max(0.1, lim), 0, 1) ** 2) : v), idle = (q: number) => (1 - 0.8 * Math.min(1, Math.abs(q))) * c * P.get("way.pull");
  const f = Math.cos(nose) * side * V, F = f + (V - f) * c, r = ease(Math.sin(nose) * side * V * gain, way.off, way.lim) - way.off * idle(a.sx), h = ease(Math.sin(up) * V * gain, way.offy, way.limy) - way.offy * idle(a.sy);
  const go = c * (1 - Math.exp(-DT * 11)), n = Math.sin(m.look), k = Math.cos(m.look);
  m.gv[0] += (r * k - F * n - m.gv[0]) * go; m.gv[1] += (r * n + F * k - m.gv[1]) * go; s.vy += (h - s.vy) * go;
}
/** How far it leans: as far as the nose is off, so that the wings carry it round. */
export const leaning = (w: World) => clamp(w.m!.nose.yaw / 0.55, -1, 1) * P.get("fly.lean") * G;

/** At the edge of the world it turns back by itself, unless you are on your way into an arm. */
function back(w: World) {
  const m = w.m!, s = w.ship; if (m.arm >= 0) { m.wall = 0; return; }
  const T = m.train === 1, z = m.d - (T ? TRAIN.d : CORE), lim = T ? EDGE : MAIN.fly, R = Math.hypot(s.x, z) || 1, ox = s.x / R, oz = z / R, out = -Math.sin(m.look) * ox + Math.cos(m.look) * oz;
  if (m.wall) { if (out < -0.35 || R < lim - 170) m.wall = 0; return; }
  const v = m.gv[0] * ox + m.gv[1] * oz; if (v <= 0 || out < 0.05 || R + v * 0.75 + 8 < lim || (!T && intoMouth(w) >= 0)) return;
  m.wall = -Math.cos(m.look) * ox - Math.sin(m.look) * oz < 0 ? 1 : -1;
}
