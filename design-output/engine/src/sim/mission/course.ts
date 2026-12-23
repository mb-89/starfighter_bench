// course.ts — the two places of the training ground where you fly in a corridor: the canyon run (canyon.ts) and the test stand's
// four ducts (ducts.ts). Which corridor you are in, for the field (flight.ts); the walls and gates of the ducts, by the reactor's
// rules (room.ts); the clock; and where you start again after a crash.
import type { World } from "../world.ts";
import type { Way } from "./flight.ts";
import { type Mission, F, USED } from "./types.ts";
import { DT, clamp, emit } from "./util.ts";
import { TRAIN } from "./ground.ts";
import { nearest, spot, type Line } from "./line.ts";
import { FRAME, GO, RUN, STOP } from "./canyon.ts";
import { BELL, bell, DUCT, DUCTS, hole, type Stop, THICK } from "./ducts.ts";
import { CRASH, TOUCH } from "./room.ts";
import { bump } from "./player.ts";
import * as P from "../../core/params.ts";

/** The runs, by number: 0 the canyon, 1 … 4 the ducts. */
export const RUNS = 5;
/** What the training ground remembers of it. duct: the one you are in (−1: none); run: whose clock runs (−1: none), and for how many
 *  ticks; s: where in it you were; far: ticks you have been out of the canyon; done, time, when: the last run you finished, its ticks, and the tick you did. */
export interface Course { duct: number; run: number; t: number; s: number; far: number; done: number; time: number; when: number }
export const course = (m: Mission): Course => (m.co ??= { duct: -1, run: -1, t: 0, s: -1e4, far: 0, done: -1, time: 0, when: 0 });

const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q));
/** How far ahead you look into a bend (s of flight). */
const SEE = 0.55;
/** How fast you go in the ducts, and how wide the canyon's field is up and down: wholly there up to the first, gone at the second (m over its middle). */
const SLOW = 48, OPEN = [48, 100], UNDER = 26;

/** The corridor along a line, at s, off metres right of it and offy over it; dir −1: you fly it the other way. */
function follow(l: Line, s: number, off: number, offy: number, dir: number, c: number, v: number): Way {
  const q = spot(l, s), a = spot(l, s + dir * v * SEE), to = dir > 0 ? q.to : wrap(q.to + Math.PI);
  return { c, to, bend: q.bend * dir, off: off * dir, offy, lim: q.lim, limy: 1e3, see: dir > 0 ? a.to : wrap(a.to + Math.PI), rise: q.rise * dir, climb: a.rise * dir };
}
/** The corridor you are in, on the training ground. */
export function wayThere(w: World): Way | null {
  const m = w.m!, s = w.ship, z = m.d - TRAIN.d, x = s.x, co = m.co, v = Math.max(20, w.speed); if (m.gl || z < 300 || (m.mode !== 6 && m.mode !== 1)) return null;
  if (co && co.duct >= 0) { const l = DUCTS[co.duct].line, q = nearest(l, x, z), o = follow(l, q.s, q.off, s.y - spot(l, q.s).y, 1, 1, v); o.lim = DUCT.w - 2; o.limy = DUCT.h - 0.8; o.speed = SLOW; return o; }
  const gx = m.gv[0] / v, gz = m.gv[1] / v;
  // on your way into one of the ducts: ahead of you, not far beside it, and you fly at it
  if (z > 560 && z < DUCTS[0].line.at[0].z + 4 && x > 330 && x < 1090 && gz > 0.5) for (const { line: l } of DUCTS) {
    const p = l.at[0], before = p.z - z, off = x - p.x, offy = s.y - p.y, wide = 8 + before * 0.3; if (before < -2 || Math.abs(off) > wide || Math.abs(offy) > wide ) continue;
    const far = P.get("way.catch") * Math.min(1.9, Math.max(1, v / P.get("fly.room"))) /* (counted in time: who comes faster is taken hold of from further off) */, c = smooth(far, far * 0.2, before) * smooth(wide, wide * 0.55, Math.abs(off)) * smooth(wide, wide * 0.55, Math.abs(offy)) * smooth(0.5, 0.8, gz) * smooth(44 + before * 0.1, 16 + before * 0.1, Math.abs(off + (gx / gz) * before)); if (c <= 0) continue;
    const [bw, bh] = bell(before), more = Math.max(0, before - BELL.long) * 0.35; return { c, to: 0, bend: 0, off, offy, lim: bw - 2 + more, limy: bh - 0.8 + more, see: 0, rise: 0, climb: 0, speed: SLOW };
  }
  // straight out of one: it lets go of you softly
  if (z > 690 && z < 830 && gz < -0.6) for (const { line: l } of DUCTS) { const p = l.at[l.at.length - 1], past = p.z - z, off = p.x - x, offy = s.y - p.y; if (past < 0 || past > 90 || Math.abs(off) > 20 || Math.abs(offy) > 20) continue; const c = smooth(90, 0, past) * smooth(20, 9, Math.abs(off)) * smooth(20, 9, Math.abs(offy)); if (c > 0) return { c, to: Math.PI, bend: 0, off, offy, lim: DUCT.w + past * 0.4, limy: DUCT.h + past * 0.4, see: Math.PI, rise: 0, climb: 0, speed: SLOW }; }
  // the canyon
  if (!P.get("way.canyon") || z < 340 || x < -400 || x > 1400) return null;
  const q = nearest(RUN, x, z), L = RUN.long; if (q.s < -200 || q.s > L + 160) return null;
  const p = spot(RUN, q.s), offy = s.y - p.y, f = -gx * Math.sin(p.to) + gz * Math.cos(p.to), dir = f < 0 ? -1 : 1, ends = smooth(-180, GO - 20, q.s) * smooth(L + 140, STOP + 20, q.s), deep = ends * smooth(OPEN[1], OPEN[0], offy);
  // where the field is weak you have to fly along it to be taken along; deep in it, it holds you whichever way your nose points
  const c = deep * (deep + (1 - deep) * smooth(0.3, 0.75, Math.abs(f))) * smooth(p.lim + 60, p.lim + 10, Math.abs(q.off)); if (c <= 0) return null;
  const o = follow(RUN, q.s, q.off, offy, dir, c, v); o.lim = p.lim + (1 - ends) * 60; o.limy = 1e3; o.floor = UNDER; o.speed = P.get("fly.room"); return o;
}

/** You, in a duct: its walls, its gates, and out at its end. After you have moved. Everything as in the reactor (room.ts, confine). */
export function confineThere(w: World): boolean {
  const m = w.m!, s = w.ship, co = course(m); let z = m.d - TRAIN.d;
  if (co.duct < 0) {
    if (m.mode !== 6 || z < 780 || z > 860 || m.gv[1] < 5) return false;
    for (let i = 0; i < DUCTS.length; i++) { const p = DUCTS[i].line.at[0]; if (z >= p.z && z < p.z + 12 && Math.abs(s.x - p.x) < DUCT.w && Math.abs(s.y - p.y) < DUCT.h && m.pd - TRAIN.d < p.z + 1) { Object.assign(co, { duct: i, run: i + 1, t: 0, s: 0, far: 0 }); emit(m, F.lock, s.x, s.y, m.d); m.wall = 0; break; } }
    if (co.duct < 0) return false;
  }
  const { line: l, gates } = DUCTS[co.duct], at = nearest(l, s.x, z), was = co.s; let q = spot(l, at.s), S = at.s, u = at.off, y = s.y - q.y, hit = 0;
  const met = (v: number) => { hit = Math.max(hit, v); };
  if (S > l.long) { Object.assign(co, { done: co.run, time: co.t, when: m.t, duct: -1, run: -1, s: -1e4 }); emit(m, F.salvage, s.x, s.y, m.d, { a: 0 }); return true; }
  const c = Math.abs(Math.cos(s.roll)), n = Math.abs(Math.sin(s.roll)), wide = 2 * c + 0.45 * n, high = 2 * n + 0.45 * c, R = [Math.cos(q.to), Math.sin(q.to)], fu = m.gv[0] * R[0] + m.gv[1] * R[1], fs = -m.gv[0] * R[1] + m.gv[1] * R[0];
  if (S < 0.5) { S = 0.5; if (fs < 0) { m.gv[0] += R[1] * fs * 1.2; m.gv[1] -= R[0] * fs * 1.2; } }
  { const lim = DUCT.w - wide; if (Math.abs(u) > lim) { u = Math.sign(u) * lim; met(Math.min(TOUCH, Math.sign(u) * fu)); if (fu * u > 0) { m.gv[0] -= R[0] * fu; m.gv[1] -= R[1] * fu; } } }
  for (const g of gates) {
    const h = hole(g, m.t), far = g.s - S;
    if (far > THICK && far < 60) { const k = DT * 2 * clamp((60 - far) / 25, 0, 1) * clamp(2 - Math.hypot(h.u - u, h.y - y) / 1.6, 0, 1); u += (h.u - u) * k; y += (h.y - y) * k * 1.6; } // it draws you to its hole, but only the last bit: here you learn to do it yourself
    if (Math.abs(far) >= THICK + 1.5) continue;
    if (g.kind === "slot" && n > 0.9) m.used |= USED.bank;
    const fits = h.w > wide - 0.35 && h.h > high - 0.35, by = Math.max(Math.abs(u - h.u) - Math.max(0.2, h.w - wide), Math.abs(y - h.y) - Math.max(0.2, h.h - high)), within = Math.abs(was - g.s) < THICK + 1.45 && Math.abs(u - h.u) < h.w + 3;
    if (fits && by <= 0) continue;
    if (fits && by < 1.2 && !within) met(TOUCH + 4 * by);
    if (!within && !(fits && by < 1.2)) { S = g.s + Math.sign(was - g.s || -1) * (THICK + 1.5); met(Math.abs(fs)); }
    else { u = h.u + clamp(u - h.u, -Math.max(0, h.w - wide), Math.max(0, h.w - wide)); y = h.y + clamp(y - h.y, -Math.max(0, h.h - high), Math.max(0, h.h - high)); if (g.kind === "shutter" && h.w < wide) met(CRASH + 1); }
    break;
  }
  const up = s.vy - Math.tan(q.rise) * Math.max(0, fs); if (Math.abs(y) > DUCT.h - high) { y = Math.sign(y) * (DUCT.h - high); if (up * y > 0) { met(Math.min(Math.abs(up), CRASH - 4)); s.vy -= up; } if (m.push[1] * y > 0) m.push[1] = 0; }
  q = spot(l, S); s.x = q.x + Math.cos(q.to) * u; m.d = TRAIN.d + q.z + Math.sin(q.to) * u; s.y = q.y + y; co.s = S; strike(w, hit); return true;
}
/** (as in room.ts, which keeps it to itself) */
function strike(w: World, v: number) {
  const m = w.m!, s = w.ship; if (v <= 0 || m.mode !== 6) return;
  if (v > CRASH && m.inv <= 0) { m.hull = 0; m.shake = 1; }
  else if (v > TOUCH && m.inv <= 0) { bump(m, 0.04 + 0.08 * clamp((v - TOUCH) / (CRASH - TOUCH), 0, 1), s, s); m.gv[0] *= 0.6; m.gv[1] *= 0.6; }
  else if (m.t % 5 === 0 && v > 5) { emit(m, F.spark, s.x + Math.cos(m.look), s.y - 0.4, m.d + Math.sin(m.look), { a: 1 }); m.shake = Math.max(m.shake, 0.1); }
}

/** For the camera: a place, moved so that it lies within the duct you are in (x, y, z). */
export function inDuct(m: Mission, x: number, y: number, z: number): [number, number, number] {
  const l = DUCTS[m.co!.duct].line, n = nearest(l, x, z), q = spot(l, n.s), more = Math.max(0, -n.s) * 0.5, u = clamp(n.off, -DUCT.w + 1.8 - more, DUCT.w - 1.8 + more); return [x + Math.cos(q.to) * (u - n.off), clamp(y, q.y - DUCT.h + 1.6 - more, q.y + DUCT.h - 1.3 + more), z + Math.sin(q.to) * (u - n.off)];
}
/** The gate ahead in the duct you are in, and what it asks for that you have not done yet here ("Bank", "Brake" or ""). */
export function gateAhead(m: Mission): { duct: number; gate: Stop; ask: string } | null {
  const co = m.co; if (!co || co.duct < 0 || m.mode === 1) return null; const g = DUCTS[co.duct].gates.find((q) => q.s > co.s + 1); if (!g || g.s - co.s > 110) return null;
  const l = DUCTS[co.duct].line, seen = Math.abs(wrap(spot(l, g.s).to - spot(l, co.s).to)) < 0.4; // (not through the wall, round a bend)
  return { duct: co.duct, gate: g, ask: !seen ? "" : g.kind === "slot" && !(m.used & USED.bank) ? "Bank" : g.kind === "shutter" && !(m.used & USED.brake) ? "Brake" : "" };
}

/** The clock: once a tick. */
export function courseStep(w: World) {
  const m = w.m!, s = w.ship, co = course(m); if (co.run >= 0) co.t++; if (co.duct >= 0) return;
  const z = m.d - TRAIN.d; if (z < 480 || s.x < -250 || s.x > 1350 || m.gl) { if (co.run === 0) co.run = -1; co.s = -1e4; return; }
  const q = nearest(RUN, s.x, z), was = co.s, y = s.y - spot(RUN, q.s).y; co.s = q.s; if (Math.abs(q.s - was) > 60) return; const through = Math.abs(q.off) < FRAME.w && Math.abs(y) < FRAME.h;
  if (was < GO && q.s >= GO && through) { co.run = 0; co.t = 0; co.far = 0; emit(m, F.lock, s.x, s.y, m.d); }
  else if (co.run === 0) {
    if (was < STOP && q.s >= STOP && through) { Object.assign(co, { done: 0, time: co.t, when: m.t, run: -1 }); m.boost = 1; emit(m, F.salvage, s.x, s.y, m.d, { a: 0 }); }
    co.far = y > OPEN[1] || q.s < GO - 5 || q.s > STOP + 30 ? co.far + 1 : 0; if (co.far > 180) co.run = -1; // you have flown away: it stops
  }
}
/** Where you start again: before the duct you were in, or on the line of the canyon a little before the place. x, y, z, look; null: as anywhere else. */
export function afresh(w: World): [number, number, number, number, number] | null {
  const m = w.m!, co = m.co; if (!co) return null;
  if (co.duct >= 0) { const p = DUCTS[co.duct].line.at[0]; Object.assign(co, { duct: -1, run: -1, s: -1e4 }); return [p.x, p.y, p.z - 150, 0, 60]; }
  if (co.run === 0) { const S = Math.max(GO - 60, co.s - 70), q = spot(RUN, S); if (S < GO) co.run = -1; co.t += 180; /* (the time you were gone) */ co.s = S; return [q.x, q.y, q.z, q.to, 78]; }
  return null;
}
