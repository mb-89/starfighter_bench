// training.ts — the training ground: a desert with a base in the middle (terrain.ts), where you fly as you like. A course of
// rings, rows of targets and a few fighters that do not shoot. Flown into a wall, you are back in the air a moment later,
// a little before the place where it went wrong.
import type { World } from "../world.ts";
import { type Enemy, type Mission, F, K } from "./types.ts";
import { DT, clamp, emit } from "./util.ts";
import { foe } from "./foes.ts";
import { gate } from "./glide.ts";
import { afresh, confineThere, courseStep } from "./course.ts";
import { BALLOONS, RINGS, TRAIN } from "./ground.ts";
import { GATE, groundAt, outward, room } from "./terrain.ts";

const ROWS: [number, number, number, number, number][] = [[620, 760, 40, 14, 3], [640, 830, 62, 14, -3], [660, 900, 30, 13, 5], [60, 640, 36, 0, 15]]; // the first one's x, z and height, and the step to the next (x, z)
const EACH = 9;

/** How fast you come out of the warp (m/s). The air takes it from there (flight.ts). */
const OUT = 480;
export function startTraining(w: World) {
  const m = w.m!; m.mode = 6; m.train = 1; m.mt = 0; m.arena = 1; m.look = m.plook = 0; m.e = []; m.b = []; m.ring = 0; m.ringT = 0; m.back = []; arrive(w, 0); w.cam.y = w.cam.py = w.ship.y + (w.cam.y - w.ship.y);
}
/** On the way out of the warp, so many seconds before the gate: straight on. */
export function arrive(w: World, before: number) { const m = w.m!; m.pd = m.d; m.d = TRAIN.d + GATE.z - OUT * before; if (Math.abs(m.d - m.pd) > OUT) m.pd = m.d; m.gv = [0, OUT]; w.speed = OUT; m.auth = 0; }
/** How far the ship is in your hands, 0…1: not at once when you come out of the warp; and shortly before you go back into it, it holds its line. */
export function hands(w: World) {
  const m = w.m!, s = w.ship; if (!m.train) { m.auth = Math.min(1, m.auth + DT / 1.4); return m.auth * m.auth * (3 - 2 * m.auth); }
  const z = m.d - TRAIN.d - GATE.z, t = m.gv[1] ? -z / m.gv[1] : -1, home = m.t > 480 && t > 0 && t < 1.1 && Math.hypot(s.x + m.gv[0] * t, s.y + s.vy * t) < GATE.R * 0.85 && Math.abs(m.gv[1]) > 0.8 * w.speed;
  const to = home ? clamp((t - 0.25) / 0.85, 0, 1) : 1; m.auth = m.auth > to ? Math.max(to, m.auth - DT * 4) : Math.min(to, m.auth + DT / 2);
  const q = clamp((m.auth - 0.12) / 0.88, 0, 1); return q * q * (3 - 2 * q);
}
const ringY = (i: number) => groundAt(RINGS[i][0], RINGS[i][1]) + RINGS[i][2];
/** The middle of a ring: x, y, z. */
export const ringAt = (i: number): [number, number, number] => { const q = i % RINGS.length; return [RINGS[q][0], ringY(q), RINGS[q][1]]; };

/** The middle of a golden balloon: x, y, z. */
export const balloonAt = (i: number): [number, number, number] => [BALLOONS[i][0], groundAt(BALLOONS[i][0], BALLOONS[i][1]) + BALLOONS[i][2], BALLOONS[i][1]];

export function trainingStep(w: World) {
  const m = w.m!, s = w.ship, z = m.d - TRAIN.d; m.shield = Math.max(m.shield, 0.4); if (m.hull > 0) m.hull = 1;
  gate(m); courseStep(w);
  // through the next ring?
  const q = ringAt(m.ring); m.ringT++;
  if (Math.hypot(s.x - q[0], s.y - q[1], z - q[2]) < TRAIN.ring) { m.ring++; m.ringT = 0; m.boost = Math.min(1, m.boost + 0.25); emit(m, F.salvage, s.x, s.y, m.d, { a: 0 }); }
  // back into the gate, from either side: home (not right after you came out of it)
  const was = m.pd - TRAIN.d - GATE.z, now = z - GATE.z; if (m.t > 480 && was * now <= 0 && was !== now && Math.hypot(s.x, s.y) < GATE.R) m.leave = 1;
  // a golden balloon: it is yours
  BALLOONS.forEach((b, i) => { if (m.gold & (1 << i) || Math.abs(b[0] - s.x) > 20 || Math.abs(b[1] - z) > 20) return; const p = balloonAt(i); if (Math.hypot(p[0] - s.x, p[1] - s.y, p[2] - z) < 13) { m.gold |= 1 << i; m.boost = 1; emit(m, F.salvage, p[0], p[1], m.d, { a: 0 }); } });
  // the way you came, where there was room: once a second
  if (m.t % 120 === 0 && room(s.x, s.y, z) > 22) { m.back.push(s.x, s.y, z, m.look); if (m.back.length > 24) m.back.splice(0, 4); }
  // the targets come back when a row is gone
  if (m.mt % 120 === 1) ROWS.forEach((r, i) => { if (!m.e.some((e) => e.path === 100 + i)) for (let j = 0; j < EACH; j++) { const x = r[0] + r[3] * j, Z = r[1] + r[4] * j; foe(m, K.swarmer, x, groundAt(x, Z) + r[2], TRAIN.d + Z, { path: 100 + i, mi: j }); } });
  if (m.mt % 600 === 1) for (let i = m.e.filter((e) => e.k === K.interceptor).length; i < 3; i++) { const x = 900 + i * 60, Z = 260 + i * 70; foe(m, K.interceptor, x, groundAt(x, Z) + 90, TRAIN.d + Z, { yaw: i * 2, mi: 0 }); }
}
/** A target: it hangs there, and bobs. */
export function hover(e: Enemy) { const vy = Math.cos(e.t / 60 + e.mi * 0.6) * 5; e.vx = e.vd = 0; e.vy = vy; e.y += vy * DT; e.yaw += DT * 0.4; }

/** Straight into something solid, faster than this, is the end of the ship: across its way (m/s) and as a share of its speed.
 *  All else knocks it away, with a part of the speed it came with. */
const HARD = { v: 60, share: 0.82, any: 140 }, SPRING = 0.45, RUB = 0.1;
/** The ground and all that stands on it. After you have moved. */
export function touchGround(w: World, knock: (hard: number) => void) {
  const m = w.m!, s = w.ship, R = m.gl ? 1.6 : 2.4; if (m.gl === 2 || confineThere(w)) return; // (on the track its rails do it; in a duct its walls: course.ts)
  for (let i = 0; i < 2; i++) {
    const z = m.d - TRAIN.d, c = room(s.x, s.y, z) - R; if (c >= 0) return;
    const n = outward(s.x, s.y, z), g = m.gv, into = -(g[0] * n[0] + s.vy * n[1] + g[1] * n[2]), v = Math.hypot(g[0], s.vy, g[1]), k = Math.min(3, -c + 0.02);
    s.x += n[0] * k; s.y += n[1] * k; m.d += n[2] * k;
    if (into <= 0) continue;
    if ((into > HARD.v && into > HARD.share * v) || into > HARD.any) { m.hull = 0; return; }
    // the knock: back out of the wall, some of its speed along it is rubbed off, and it is thrown off its balance for a moment
    const out = into * (1 + SPRING) + Math.min(6, into), rub = 1 - RUB * clamp(into / 30, 0, 1); g[0] = (g[0] + n[0] * out) * rub; s.vy = (s.vy + n[1] * out) * rub; g[1] = (g[1] + n[2] * out) * rub;
    if (into > 4) { const side = n[0] * Math.cos(m.look) + n[2] * Math.sin(m.look), h = clamp(into / 40, 0, 1); m.stun = Math.max(m.stun, Math.round(14 + 30 * h)); if (!s.rolling) m.nose.wr -= side * (2 + 5 * h); m.nose.wy -= side * 3 * h; m.push = [0, 0]; if (m.gl) m.head = Math.atan2(-g[0], g[1]); m.aim.sx *= 1 - h; m.aim.sy *= 1 - h; knock(into); }
  }
  // still inside something: straight up and out
  const z = m.d - TRAIN.d; if (room(s.x, s.y, z) < 0) s.y = Math.max(s.y, groundAt(s.x, z) + R);
}
/** In the air again, some seconds before it went wrong. */
export function again(w: World) {
  const m = w.m!, s = w.ship, b = m.back, k = Math.max(0, b.length - 12), there = afresh(w), V = there ? there[4] : 60, at = there ?? (b.length ? b.slice(k, k + 4) : [0, 0, GATE.z + 120, 0]);
  Object.assign(s, { x: at[0], px: at[0], y: at[1], py: at[1], vx: 0, vy: 0, roll: 0, proll: 0, pitch: 0, ppitch: 0, rolling: false, rollT: 0, rollCd: 0 });
  m.mode = 6; m.mt = 2; m.d = m.pd = TRAIN.d + at[2]; m.look = m.plook = at[3]; m.wy = 0; m.wall = 0; m.sl = m.sb = 0; m.tilt = m.ptilt = 0; m.thr = 30; m.surge = m.psurge = 0; m.stun = 0; m.gl = 0; m.run = 0; m.auth = 0.6; Object.assign(m.nose, { yaw: 0, pitch: 0, pyaw: 0, ppitch: 0, wy: 0, wp: 0, wr: 0 }); m.side = 0; m.sway = m.psway = 0; m.push = [0, 0]; w.speed = V; m.gv = [-Math.sin(at[3]) * V, Math.cos(at[3]) * V];
  Object.assign(m.aim, { x: 0, y: 0, px: 0, py: 0, sx: 0, sy: 0, cx: 0, cy: 0, pcx: 0, pcy: 0 }); m.hull = 1; m.inv = 60; m.shield = 1; m.heat = 0; m.jam = 0; m.shake = 0; m.red = 0; m.back = b.slice(0, k + 4); m.p = []; m.b = [];
  const c = w.cam; c.x = c.px = 0; c.y = c.py = s.y + (c.y - c.py) * 0; emit(m, F.respawn, s.x, s.y, m.d);
}
/** Close over ground that is not steep, the ship levels out by itself: how fast it may go down (−) or must climb (+), or null. */
export function cushion(w: World, h: number, V: number): number {
  const m = w.m!, s = w.ship, z = m.d - TRAIN.d; let left = 1e9;
  for (const t of [0, 0.25, 0.55, 0.9]) {
    const x = s.x + m.gv[0] * t, Z = z + m.gv[1] * t, a = groundAt(x + 7, Z) - groundAt(x - 7, Z), b = groundAt(x, Z + 7) - groundAt(x, Z - 7);
    if (Math.hypot(a, b) / 14 > 0.45) break; // a wall is a wall
    left = Math.min(left, s.y - groundAt(x, Z));
  }
  if (left > 34) return h;
  return Math.max(h, left < 7 ? (7 - left) * 2.4 : h < 0 ? h * clamp((left - 7) / 27, 0, 1) : h, -V);
}
