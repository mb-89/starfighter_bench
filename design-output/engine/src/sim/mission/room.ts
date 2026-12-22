// room.ts — the reactor's rooms, as numbers: the round main chamber, and four arms off it. Every arm is a U you fly through
// one way: out along a narrow passage with three gates in it, across a hall with a shield reactor at its far end, and back
// through a second passage whose door only opens from inside. There is no room to turn round: hit it, or come round again.
// Drawn by systems/level/arms.ts from the same numbers.
//
// An arm's own coordinates: p outwards from the core, u across (the way in at −LEG, the way out at +LEG), y up from its own
// height. The chamber's: x to the right, z = d − CORE along your way in.
import type { World } from "../world.ts";
import { type Mission, type Enemy, F, USED } from "./types.ts";
import { DT, clamp, emit } from "./util.ts";
import { CORE } from "./rail.ts";
import { bump } from "./player.ts";

/** r: the chamber's wall; fly: how close to it you get; y: how far up and down. */
export const MAIN = { r: 420, fly: 396, y: 148 };
/** leg: how far each passage runs beside the arm's middle; w, h: half its width and height; out: where the hall begins; far:
 *  the hall's outer wall; end: half its length; tall: half its height. cell: where the shield reactor stands. */
export const ARM = { leg: 108.7, w: 8, h: 7, in: 376, out: 600, far: 654, end: 140, tall: 13, cell: 128, door: 411 };
export const MID = (ARM.out + ARM.far) / 2;
export type Gate = { p: number; kind: "slot" | "ledge" | "shutter"; at: number };
/** az: which way it leaves the chamber (0 ahead as you come in, to the right); y: how high; k: −1 turned over, so that it runs
 *  round the other way. Each teaches one thing: lie on your side; up and down; the brake; and all of it. */
export const ARMS: { az: number; y: number; k: number; gates: Gate[]; guns: [number, number][] }[] = [
  { az: (-3 * Math.PI) / 4, y: 60, k: 1, gates: [{ p: 446, kind: "slot", at: 0 }, { p: 502, kind: "slot", at: -3.4 }, { p: 558, kind: "slot", at: 3.4 }], guns: [] },
  { az: (3 * Math.PI) / 4, y: -60, k: -1, gates: [{ p: 446, kind: "ledge", at: 4 }, { p: 502, kind: "ledge", at: -4 }, { p: 558, kind: "ledge", at: 4 }], guns: [[30, 1]] },
  { az: Math.PI / 4, y: 60, k: 1, gates: [{ p: 446, kind: "shutter", at: 0 }, { p: 502, kind: "shutter", at: 2.1 }, { p: 558, kind: "shutter", at: 4.2 }], guns: [[30, 1]] },
  { az: -Math.PI / 4, y: -60, k: -1, gates: [{ p: 446, kind: "slot", at: 0 }, { p: 502, kind: "ledge", at: -4 }, { p: 558, kind: "shutter", at: 1 }], guns: [[-20, 1], [45, -1]] },
];
const AX = ARMS.map((a) => [Math.sin(a.az), Math.cos(a.az), Math.cos(a.az) * a.k, -Math.sin(a.az) * a.k]);
/** The chamber's x, z → the arm's p, u; and back. */
export const local = (i: number, x: number, z: number): [number, number] => { const a = AX[i]; return [x * a[0] + z * a[1], x * a[2] + z * a[3]]; };
export const global = (i: number, p: number, u: number): [number, number] => { const a = AX[i]; return [p * a[0] + u * a[2], p * a[1] + u * a[3]]; };
/** Half the thickness of a gate. */
export const THICK = 3;
/** The hole in a gate now: its middle across and up, half its width and height. A ship is 2 to each side and 0.45 up and down. */
export function hole(g: Gate, t: number): { u: number; y: number; w: number; h: number } {
  if (g.kind === "slot") return { u: g.at, y: 0, w: 1.25, h: ARM.h };
  if (g.kind === "ledge") return { u: 0, y: g.at, w: ARM.w, h: 1.7 };
  const q = Math.sin((t / 120) * 1.5 + g.at); return { u: 0, y: 0, w: 6 * clamp(q * 1.6 + 0.55, 0, 1), h: ARM.h }; // open for a good two seconds of every four
}
/** Where you are in the arm: 0 the way in, 1 the hall, 2 the way out. */
export const part = (p: number, u: number) => (p >= ARM.out ? 1 : u < 0 ? 0 : 2);
/** How far the door at the end of the way out is open. */
export const exitDoor = (m: Mission, i: number) => m.boss.doors[i];

/** Is there a wall here? For shots. In the chamber, in one of the arms, and not in a gate or a closed door. */
export function solid(m: Mission, x: number, y: number, z: number): boolean {
  const R = Math.hypot(x, z); if (R < MAIN.r - 3) return Math.abs(y) > 156 + clamp((MAIN.r - R) * 0.64, 0, 86) || (R < 36 && Math.abs(y) > 88);
  for (let i = 0; i < 4; i++) {
    const [p, u] = local(i, x, z), v = y - ARMS[i].y; if (p < 300) continue;
    const s = part(p, u);
    if (s === 1) { if (p < ARM.far && Math.abs(u) < ARM.end && Math.abs(v) < ARM.tall) return false; continue; }
    if (Math.abs(Math.abs(u) - ARM.leg) > ARM.w || Math.abs(v) > ARM.h) continue;
    if (s === 2) return Math.abs(p - ARM.door) < THICK && m.boss.doors[i] < 0.8;
    for (const g of ARMS[i].gates) if (Math.abs(p - g.p) < THICK) { const h = hole(g, m.t); return Math.abs(u + ARM.leg - h.u) > h.w || Math.abs(v - h.y) > h.h; }
    return false;
  }
  return true;
}
/** Which arm something belongs to that stands in one (−1: the chamber). */
export const armOf = (e: Enemy) => (e.path >= 10 ? e.path - 10 : -1);
/** Nothing stands between you and it: both in the chamber, or both in the same hall. */
export function inSight(w: World, e: Enemy): boolean {
  const m = w.m!; if (!m.arena) return true; const a = armOf(e); if (a !== m.arm) return false; if (a < 0) return true;
  return local(a, w.ship.x, m.d - CORE)[0] > ARM.out - 14;
}
/** Where the way into an arm is, in the chamber. */
export const mouth = (i: number): [number, number, number] => { const [x, z] = global(i, 404, -ARM.leg); return [x, ARMS[i].y, CORE + z]; };

const TURN = 1.7; // rad/s, what the ship itself does when it turns you along a wall (player.ts)
/** Turn towards a heading in the arm (0 outwards, +90° across towards the way out), this strongly. */
const towards = (w: World, i: number, want: number, k: number) => {
  const m = w.m!, a = ARMS[i], [fp, fu] = [-Math.sin(m.look) * AX[i][0] + Math.cos(m.look) * AX[i][1], -Math.sin(m.look) * AX[i][2] + Math.cos(m.look) * AX[i][3]], now = Math.atan2(fu, fp);
  const q = Math.atan2(Math.sin(want - now), Math.cos(want - now)), to = -Math.sign(q) * a.k; // to the left is +
  if (m.aim.x * to > 0.1) k *= 0.35; // you hold against it: your word counts more
  return to * k * clamp(Math.abs(q) * 3, 0, 1);
};

/** You, in the rooms: walls you slide along, gates that stop you, corners it helps you round. After you have moved. */
export function confine(w: World) {
  const m = w.m!, s = w.ship; let z = m.d - CORE;
  const c = Math.abs(Math.cos(s.roll)), n = Math.abs(Math.sin(s.roll)), wide = 2 * c + 0.45 * n, high = 2 * n + 0.45 * c, f = [-Math.sin(m.look), Math.cos(m.look)];
  m.wall = 0;
  for (let i = 0; i < 4; i++) { const on = m.arm === i && part(...local(i, s.x, z)) > 0; m.boss.doors[i] = clamp(m.boss.doors[i] + (on ? DT * 1.6 : -DT * 1.2), 0, 1); }
  if (m.arm < 0) {
    for (let i = 0; i < 4; i++) {
      // the way in: from here on you belong to the arm; close to it, it draws you to its middle
      const [p, u] = local(i, s.x, z), du = u + ARM.leg, dy = s.y - ARMS[i].y, ahead = f[0] * AX[i][0] + f[1] * AX[i][1]; if (p < 250) continue;
      if (Math.abs(du) < 34 && Math.abs(dy) < 30 && ahead > 0.85) {
        const k = clamp((p - 250) / 90, 0, 1) * DT * 1.9, [gx, gz] = global(i, 0, -du * k); s.x += gx; m.d += gz; z = m.d - CORE; s.y -= dy * k;
        if (Math.hypot(s.x, z) > MAIN.fly - 3 && Math.abs(du) < ARM.w && Math.abs(dy) < ARM.h) { m.arm = i; return; }
        if (Math.abs(du) < 16 && Math.abs(dy) < 14) return wallAt(w, z, true);
      }
    }
    return wallAt(w, z, false);
  }
  const i = m.arm, a = ARMS[i], v = w.speed; let [p, u] = local(i, s.x, z), y = s.y - a.y;
  if (p < ARM.in) { m.arm = -1; m.was = []; return; }
  const [fp, fu] = [f[0] * AX[i][0] + f[1] * AX[i][1], f[0] * AX[i][2] + f[1] * AX[i][3]], where = part(p, u), [pp, pu] = m.was[0] === i ? [m.was[1], m.was[2]] : [p, u];
  let hit = 0, tall = ARM.h;
  /** Met a wall that way, this fast. */
  const met = (speed: number) => { hit = Math.max(hit, speed); };
  if (where === 1) {
    tall = ARM.tall; const mouth = Math.abs(Math.abs(u) - ARM.leg) < ARM.w - wide;
    if (p > ARM.far - wide - 1) { p = ARM.far - wide - 1; met(fp * v); }
    if (p < ARM.out + wide && !mouth) { p = ARM.out + wide; met(-fp * v); }
    if (Math.abs(u) > ARM.end - 3) { met(Math.sign(u) * fu * v); u = Math.sign(u) * (ARM.end - 3); }
    { const du = u - ARM.cell, dp = p - MID, R = Math.hypot(du, dp); if (R < 9) { u = ARM.cell + (du / (R || 1)) * 9; p = MID + (dp / (R || 1)) * 9; met(v * 0.6); } }
    if (u > ARM.leg - 40 && fp < -0.4 && p < MID) u += (ARM.leg - u) * DT * 1.6; // and into the mouth of the way out
    // round the corners: into the hall, and out of it in front of the reactor
    const r = v / TURN;
    if (u < 0 && fp > 0.25 && p > MID - r) m.wall = towards(w, i, Math.PI / 2, 1);
    else if (u > ARM.leg - r - 3 && fp > -0.99) m.wall = towards(w, i, Math.atan2(ARM.leg - u, ARM.out - 40 - p), 1);
    else { const side = fp > 0 ? ARM.far - p : p - ARM.out, t = side / Math.max(1, Math.abs(fp) * v); if (t < 0.7) m.wall = towards(w, i, fu > -0.2 ? Math.PI / 2 : -Math.PI / 2, clamp((0.7 - t) / 0.45, 0, 1)); }
  } else {
    const mid = where ? ARM.leg : -ARM.leg, lim = ARM.w - wide, out = u - mid;
    if (Math.abs(out) > lim) { u = mid + Math.sign(out) * lim; met(Math.sign(out) * fu * v); }
    const r = v / TURN, t = (lim - Math.sign(fu) * (u - mid)) / Math.max(0.5, Math.abs(fu) * v);
    if (!where && fp > 0.3 && p > MID - r) m.wall = towards(w, i, Math.PI / 2, 1);
    else if (t < 0.8) m.wall = towards(w, i, fp > 0 ? 0 : Math.PI, clamp((0.8 - t) / 0.5, 0, 1));
    // the next gate on your way: it draws you to its hole a little; and it stops you if you miss it
    if (!where) for (const g of a.gates) {
      const h = hole(g, m.t), q = (g.p - p) * Math.sign(fp || 1);
      if (q > THICK && q < 60) { const k = DT * 1.5 * clamp((60 - q) / 25, 0, 1); u += (mid + h.u - u) * k; y += (h.y - y) * k * 1.6; }
      if (Math.abs(p - g.p) < THICK + 1.5) {
        if (g.kind === "slot" && n > 0.9) m.used |= USED.bank;
        // how far beside the hole you are; a wing's breadth of it only scrapes: you slip in
        const fits = h.w > wide - 0.35 && h.h > high - 0.35, by = Math.max(Math.abs(u - mid - h.u) - Math.max(0.2, h.w - wide), Math.abs(y - h.y) - Math.max(0.2, h.h - high)), inside = Math.abs(pp - g.p) < THICK + 1.45 && Math.abs(pu - mid - h.u) < h.w + 3;
        if (fits && by <= 0) continue;
        if (fits && by < 1.2 && !inside) met(TOUCH + 4 * by);
        if (!inside && !(fits && by < 1.2)) { p = g.p + Math.sign(pp - g.p || -1) * (THICK + 1.5); met(Math.abs(fp) * v); }
        else { u = mid + h.u + clamp(u - mid - h.u, -Math.max(0, h.w - wide), Math.max(0, h.w - wide)); y = h.y + clamp(y - h.y, -Math.max(0, h.h - high), Math.max(0, h.h - high)); if (g.kind === "shutter" && h.w < wide) met(CRASH + 1); }
        break;
      }
    }
    if (where && fp < 0 && m.boss.doors[i] < 0.6 && p - ARM.door < THICK + 1.5 && p > ARM.door) { p = ARM.door + THICK + 1.5; met(-fp * v); }
  }
  if (Math.abs(y) > tall - high) { met(Math.min(Math.abs(s.vy), CRASH - 4)); y = Math.sign(y) * (tall - high); if (s.vy * y > 0) s.vy = 0; if (m.push[1] * y > 0) m.push[1] = 0; }
  const [x1, z1] = global(i, p, u); s.x = x1; m.d = CORE + z1; s.y = a.y + y; m.was = [i, p, u];
  strike(w, hit);
}
/** How fast you may meet a wall, straight on: up to TOUCH it costs nothing (braking, you can feel your way along), above
 *  CRASH it is the end of the ship. In between you scrape along it, and it hurts a little. */
export const TOUCH = 16, CRASH = 30;
function strike(w: World, v: number) {
  const m = w.m!, s = w.ship; if (v <= 0 || m.mode !== 2) return;
  if (v > CRASH && m.inv <= 0) { m.hull = 0; m.shake = 1; }
  else if (v > TOUCH && m.inv <= 0) { bump(m, 0.04 + 0.08 * clamp((v - TOUCH) / (CRASH - TOUCH), 0, 1), s, s); m.gv[0] *= 0.6; m.gv[1] *= 0.6; }
  else if (m.t % 5 === 0 && v > 5) { emit(m, F.spark, s.x + Math.cos(m.look), s.y - 0.4, m.d + Math.sin(m.look), { a: 1 }); m.shake = Math.max(m.shake, 0.1); }
}
/** Round the chamber: near the wall, and near the core, the ship is turned along it. in: it flies into an arm. */
function wallAt(w: World, z: number, into: boolean) {
  const m = w.m!, s = w.ship, R = Math.hypot(s.x, z) || 1, ox = s.x / R, oz = z / R, f = [-Math.sin(m.look), Math.cos(m.look)], l = [-Math.cos(m.look), -Math.sin(m.look)];
  const outward = f[0] * ox + f[1] * oz, side = l[0] * ox + l[1] * oz, turret = w.speed < 9, D = Math.hypot(R, s.y), near = 84, from = MAIN.fly - 30 - w.speed * 0.7;
  m.wall = turret ? 0 : !into && outward > -0.1 && R > from ? (side < 0 ? 1 : -1) * clamp((R - from) / 45, 0, 1) * clamp(outward + 0.35, 0, 1) : outward < 0 && D < 150 ? (side > 0 ? 1 : -1) * clamp((150 - D) / 45, 0, 1) * clamp(-outward, 0, 1) : 0;
  if (R > MAIN.fly) { strike(w, outward * w.speed); s.x = ox * MAIN.fly; m.d = CORE + oz * MAIN.fly; const o = m.gv[0] * ox + m.gv[1] * oz; if (o > 0) { m.gv[0] -= ox * o; m.gv[1] -= oz * o; } }
  if (Math.abs(s.y) > 66 && R < 46) { s.x = ox * 46; m.d = CORE + oz * 46; } // the column over the core
  if (D < near) { const k = near / (D || 1); s.x *= k; s.y *= k; m.d = CORE + z * k; }
}
