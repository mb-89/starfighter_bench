// flight.ts — how the ship flies when it flies freely. One physics; a corridor is the same physics with a field on top.
//
//   The stick swings the nose, up to some 50° off where you look (it is the aim: player.ts, aimFor). The ship flies where the
//   nose points, a little late (grip). Where you look comes round after the nose, the faster the further it is off; let go,
//   and nose and flight level out. Banking turns harder, the brake makes the circle small. It never stands still, and nothing
//   steers for you, except at the edge of the world, where the ship turns back by itself (as in Lylat Wars, whose all-range
//   mode this is modelled on: stick → nose offset, heading follows the offset, velocity along the nose, turn-back at the edge).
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
  { id: "fly.cruise", label: "Speed", min: 30, max: 160, step: 2, def: 78, unit: "m/s" },
  { id: "fly.boost", label: "Speed, boosting", min: 60, max: 300, step: 5, def: 150, unit: "m/s" },
  { id: "fly.brake", label: "Speed, braking", min: 5, max: 80, step: 1, def: 30, unit: "m/s" },
  { id: "fly.turn", label: "How fast you turn, stick right over", min: 0.4, max: 3, step: 0.05, def: 1.15, unit: "rad/s" },
  { id: "fly.bank", label: "Turning on its side: harder by", min: 1, max: 3, step: 0.05, def: 1.65, unit: "×" },
  { id: "fly.tight", label: "Turning on the brake: harder by", min: 1, max: 3, step: 0.05, def: 1.5, unit: "×" },
  { id: "fly.grip", label: "How soon it flies where the nose points", min: 1, max: 15, step: 0.25, def: 5, unit: "1/s" },
  { id: "fly.climb", label: "How steeply it climbs and dives", min: 0.3, max: 1.5, step: 0.05, def: 1, unit: "×" },
  { id: "fly.lean", label: "Leans into a turn", min: 0, max: 60, step: 1, def: 24, unit: "°" },
  { id: "fly.sway", label: "The ship moves aside in the picture", min: 0, max: 5, step: 0.1, def: 1.6, unit: "m" },
  { id: "way.speed", label: "In a corridor: speed", min: 20, max: 100, step: 1, def: 48, unit: "m/s" },
  { id: "way.pull", label: "In a corridor: drawn to the middle", min: 0, max: 5, step: 0.1, def: 1.3, unit: "1/s" },
  { id: "way.side", label: "In a corridor: how far the nose moves you aside", min: 0.1, max: 1, step: 0.05, def: 0.5, unit: "×" },
]);

/** What a corridor does at a place: c how strongly (0…1), to: where it leads (m.look), bend: how much it turns per metre;
 *  off, offy: how far you are right of and above its middle; lim, limy: how far you may be. */
export interface Way { c: number; to: number; bend: number; off: number; offy: number; lim: number; limy: number }
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const NOSE = 0.88; // atan of the aim at the edge of the picture: the nose as far over as it goes

/** The speed it goes for. */
export function pace(w: World, boosting: boolean, full: boolean): number {
  const m = w.m!, c = wayAt(w)?.c ?? 0, free = P.get("fly.cruise"), v = free + (P.get("way.speed") - free) * c;
  if (boosting) return v * (P.get("fly.boost") / free);
  return v * (full ? 0.6 : 1) * (1 + (P.get("fly.brake") / free - 1) * m.br); // all power in the weapons: slower, but it flies
}

/** One tick: turns you, and moves you. */
export function fly(w: World, bank: number) {
  const m = w.m!, s = w.ship, a = m.aim, way = wayAt(w), c = way?.c ?? 0, V = w.speed;
  const nose = Math.atan(a.x), up = Math.atan2(a.y, Math.hypot(1, a.x)), side = Math.cos(up);
  // ── where you look ──
  let turn = -(nose / NOSE) * P.get("fly.turn") * (bank ? P.get("fly.bank") : 1) * (1 + (P.get("fly.tight") - 1) * m.br);
  if (way) { const q = turnTo(m.look, way.to); turn = turn * (1 - c) * (1 - c) + c * (clamp(q * 6, -3, 3) + way.bend * V); }
  back(w); if (m.wall) turn = m.wall * 2.4;
  m.wy += (turn - m.wy) * (1 - Math.exp(-DT * 9)); m.look += m.wy * DT;
  // ── where you fly: along the nose; in a corridor less far aside, and never on into its side ──
  const gain = 1 + (P.get("way.side") - 1) * c; let r = Math.sin(nose) * side * V * gain, h = Math.sin(up) * V * P.get("fly.climb") * gain, f = Math.cos(nose) * side * V;
  if (way) {
    f += (V - f) * c; const ease = (v: number, off: number, lim: number) => (v * off > 0 ? v * (1 - c * clamp(Math.abs(off) / Math.max(0.1, lim), 0, 1) ** 2) : v), idle = (q: number) => (1 - 0.8 * Math.min(1, Math.abs(q))) * c * P.get("way.pull");
    r = ease(r, way.off, way.lim) - way.off * idle(a.sx); h = ease(h, way.offy, way.limy) - way.offy * idle(a.sy);
  }
  if (m.wall) r = 0;
  if (m.train) h = cushion(w, h, V);
  const go = 1 - Math.exp(-DT * (P.get("fly.grip") + 6 * c)), n = Math.sin(m.look), k = Math.cos(m.look);
  m.gv[0] += (r * k - f * n - m.gv[0]) * go; m.gv[1] += (r * n + f * k - m.gv[1]) * go; s.vy += (h - s.vy) * go; s.vx = 0;
  s.x += (m.gv[0] + k * m.push[0]) * DT; m.d += (m.gv[1] + n * m.push[0]) * DT; s.y += (s.vy + m.push[1]) * DT;
  // ── floor and ceiling: it levels out ──
  if (m.train) { const up = FLOOR + TRAIN.top - s.y; if (s.vy > 0 && up < 60) s.vy *= clamp(up / 60, 0, 1); }
  else if (m.arm < 0) { const Y = MAIN.y, left = s.vy > 0 ? Y - s.y : s.y + Y; if (left < 40) s.vy *= clamp(left / 40, 0, 1); s.y = clamp(s.y, -Y, Y); }
  m.psway = m.sway; m.sway += ((m.arm < 0 ? -m.wy / 1.2 : a.sx * 0.5) * P.get("fly.sway") - m.sway) * (1 - Math.exp(-DT * 3.5));
}
/** How far it leans, for a turn this fast. */
export const leaning = (w: World) => (w.m!.wy / P.get("fly.turn")) * ((P.get("fly.lean") * Math.PI) / 180);

/** At the edge of the world it turns back by itself, unless you are on your way into an arm. */
function back(w: World) {
  const m = w.m!, s = w.ship; if (m.arm >= 0) { m.wall = 0; return; }
  const T = m.train === 1, z = m.d - (T ? TRAIN.d : CORE), lim = T ? EDGE : MAIN.fly, R = Math.hypot(s.x, z) || 1, ox = s.x / R, oz = z / R, out = -Math.sin(m.look) * ox + Math.cos(m.look) * oz;
  if (m.wall) { if (out < -0.35 || R < lim - 170) m.wall = 0; return; }
  const v = m.gv[0] * ox + m.gv[1] * oz; if (v <= 0 || out < 0.05 || R + v * 0.75 + 8 < lim || (!T && intoMouth(w) >= 0)) return;
  m.wall = -Math.cos(m.look) * ox - Math.sin(m.look) * oz < 0 ? 1 : -1;
}
