// ping.ts — the ping: a wave that leaves the ship and runs through the level. Where it is, everything shows as a grid
// (render/ping.ts draws that); what flies leaves an echo along the way it came, and the echo is there only while a wave has
// just passed it. Whoever keeps the aim on an echo gets the lock, however quick the thing itself is (player.ts, missiles).
//
// The same with the trace in the quiet part of the field: hold it, and at the end of that part you go after it (spurs.ts).
import type { World } from "../world.ts";
import { type Mission, F } from "./types.ts";
import { DT, clamp, emit } from "./util.ts";
import { frameAt } from "./rail.ts";
import { MINE } from "./spurs.ts";
import { QUIET } from "./level1.ts";
import { seen } from "./see.ts";

/** How fast it runs (m/s), how far, how often another one leaves while you hold the button (ticks), how long an echo stays (s). */
export const PING = { v: 620, far: 1900, every: 190, stay: 0.95 };
/** Another wave, from where the ship is. */
export function send(w: World) { const m = w.m!, s = w.ship; m.pg.push(m.t, s.x, s.y, m.d); emit(m, F.ping, s.x, s.y, m.d); }
/** Every tick: what has run out is gone. */
export function waves(m: Mission) { while (m.pg.length && (m.t - m.pg[0]) / 120 > PING.far / PING.v + PING.stay * 3) m.pg.splice(0, 4); }
const after = (t: number, r: number) => { const q = t - r / PING.v; return r > PING.far || q < 0 ? 0 : Math.exp(-q / PING.stay); };
/** How brightly something at (x, y, d) shows: 1 as a wave goes over it, then less and less; 0: nobody has seen it lately. */
export function lit(m: Mission, x: number, y: number, d: number, a = 1): number {
  let k = 0; for (let i = 0; i < m.pg.length; i += 4) k = Math.max(k, after((m.t - 1 + a - m.pg[i]) / 120, Math.hypot(x - m.pg[i + 1], y - m.pg[i + 2], d - m.pg[i + 3]))); return k;
}

// ── the trace ──
/** One place of it: where it is beside its way, and in the world. */
export interface Mark { x: number; y: number; d: number; wx: number; wz: number }
const f = { x: 0, z: 0, h: 0 };
/** Out of the middle of the quiet part, in swings, and then off to the side, deeper into the rocks. */
export const TRAIL: Mark[] = []; {
  const put = (x: number, y: number, d: number) => { frameAt(d, f); TRAIL.push({ x, y, d, wx: f.x + x * Math.cos(f.h), wz: f.z - x * Math.sin(f.h) }); };
  for (let d = QUIET.from + 160; d < MINE.from; d += 14) { const k = (d - QUIET.from) / (MINE.from - QUIET.from); put(34 * Math.sin(d / 74) * (1.1 - 0.5 * k) + 12 * k * k, 13 * Math.sin(d / 51 + 1) * (1 - 0.5 * k), d); }
  for (let d = 0; d < 1700; d += 14) put(12 + 16 * Math.sin(d / 120) * clamp(d / 200, 0, 1), 9 * Math.sin(d / 90 + 2), MINE.at + d);
}
/** The same for a mark. */
export function litMark(m: Mission, q: Mark, a = 1): number {
  let k = 0; for (let i = 0; i < m.pg.length; i += 4) { frameAt(m.pg[i + 3], f); const x = m.pg[i + 1]; k = Math.max(k, after((m.t - 1 + a - m.pg[i]) / 120, Math.hypot(q.wx - f.x - x * Math.cos(f.h), q.y - m.pg[i + 2], q.wz - f.z + x * Math.sin(f.h)))); } return k;
}
/** How many seconds you have to stay on it, and how near (in tangents) that is. */
export const HOLD = { s: 1.5, wide: 0.13 };
export function trailStep(w: World) {
  const m = w.m!; if (!m.trail || m.mode !== 0 || m.scent >= 1 || m.d > MINE.from || m.d < QUIET.at) return;
  let on = false; if (m.pg.length) for (const q of TRAIL) {
    const P = seen(w, q.x, q.y, q.d); if (P[2] < 30 || P[2] > 950 || Math.hypot(P[0] / P[2] - m.aim.x, P[1] / P[2] - m.aim.y) > HOLD.wide) continue;
    if (litMark(m, q) > 0.1) { on = true; break; }
  }
  m.scent = clamp(m.scent + (on ? DT / HOLD.s : -DT / 9), 0, 1);
  if (m.scent >= 1) { emit(m, F.lock, w.ship.x, w.ship.y, m.d + 60, { a: 6 }); emit(m, F.salvage, w.ship.x, w.ship.y, m.d, { a: 1 }); }
}
