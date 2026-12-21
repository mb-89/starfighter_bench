// boss.ts — the reactor: you circle it, it turns under your guns. What stands in the chamber
// is computed from the angle you have flown round it (boss.a), so nothing here is keyed.
//   1  four emitters hold the core's field; each has a polarity and shoots with it
//   2  the petals open a gap: only the rail gets deep enough. A sheet of light sweeps over you;
//      with the shield on its colour you drink it, and that is the rail's ammunition
//   3  the petals are gone: weapons' tip
//   4  it goes up; you have a moment
import type { World } from "../world.ts";
import { type Mission, K, S, F, USED } from "./types.ts";
import { DT, emit, rnd } from "./util.ts";
import { ARENA, CORE } from "./level1.ts";
import { foe, shootAt, wave } from "./foes.ts";
import { hurt } from "./player.ts";
import { closeTip } from "./energy.ts";

export const B = { emitterR: 88, turn: 0.2, core: 430, sweep: 3.1, rest: 2.5, two: 150 };
/** The sheet of light: how far across it is (x where it meets you), or null while it rests. */
export function beamAt(t: number): { x: number; on: number; warn: number } {
  const P = B.sweep + B.rest, u = t % P, dir = Math.floor(t / P) % 2 ? -1 : 1;
  if (u < B.rest) return { x: -78 * dir, on: 0, warn: Math.max(0, (u - (B.rest - 1.2)) / 1.2) };
  return { x: dir * (-78 + 156 * ((u - B.rest) / B.sweep)), on: 1, warn: 0 };
}

export function startBoss(w: World, phase: number) {
  const m = w.m!;
  m.mode = 2; m.mt = 0;
  m.boss.phase = 0; m.boss.t = 0; m.boss.open = m.boss.popen = phase > 2 ? 1 : 0;
  m.boss.beam = Math.max(1, phase); // the phase to start at, kept here until the entry is over
  m.e = m.e.filter((e) => e.k <= K.swarmer);
}
function begin(w: World, phase: number) {
  const m = w.m!, b = m.boss;
  b.phase = phase; b.t = 0; b.beam = 0;
  if (!m.e.some((e) => e.k === K.core)) foe(m, K.core, 0, 0, CORE);
  const core = m.e.find((e) => e.k === K.core)!;
  core.max = B.core;
  if (phase === 1) { core.hp = B.core; for (let i = 0; i < 4; i++) foe(m, K.emitter, 0, 0, CORE, { mi: i, pol: i % 2, cd: 120 + i * 50 }); }
  if (phase === 2) core.hp = B.core;
  if (phase === 3) { core.hp = B.core - B.two; m.zone = 2; }
}

export function bossStep(w: World) {
  const m = w.m!, b = m.boss, s = w.ship;
  b.t++; b.pa = b.a; b.popen = b.open;
  const T = b.t / 120;
  // you come to rest a little way from the core, and circle
  m.d += (ARENA - m.d) * (1 - Math.exp(-DT * 1.5));
  const core = m.e.find((e) => e.k === K.core);
  if (b.phase === 0) {
    if (T > 2.2) begin(w, b.beam || 1);
    b.a += B.turn * DT * Math.min(1, T);
  } else if (b.phase < 4) b.a += B.turn * (0.6 + 0.4 * (w.speed / 60)) * DT;
  else { const k = Math.round(b.a / Math.PI) * Math.PI; b.a += (k - b.a) * (1 - Math.exp(-DT * 2.2)); }

  for (const e of m.e) if (e.k === K.emitter) {
    const a = e.mi * (Math.PI / 2) + b.a * 2.1, pr = e.d;
    const nx = Math.sin(a) * B.emitterR, ny = Math.sin(m.t / 150 + e.mi * 2) * 11 + (e.mi % 2 ? 9 : -9);
    e.vx = (nx - e.x) / DT; e.vy = (ny - e.y) / DT; if (e.t < 3) e.vx = e.vy = 0;
    e.x = nx; e.y = ny; e.d = CORE - Math.cos(a) * B.emitterR; e.vd = 0; void pr;
    if (Math.cos(a) > 0.25 && b.phase === 1 && m.mode === 2) {
      if (e.s > 0) { if (--e.s === 0) { shootAt(w, e, S.blue + e.pol, 0.012); e.cd = 150 + Math.floor(rnd(m) * 90); } }
      else if (--e.cd <= 0) { e.s = 54; emit(m, F.telegraph, e.x, e.y, e.d, { a: e.pol }); }
    }
  }
  if (!core) return;
  core.x = 0; core.y = 0; core.d = CORE; core.vx = core.vy = core.vd = 0;
  if (b.phase === 1) {
    if (b.t % 1560 === 900) wave(w, K.interceptor, 3, 8, { gap: 1.1, dy: 10 });
    if (!m.e.some((e) => e.k === K.emitter)) { begin(w, 2); emit(m, F.breach, 0, 0, CORE, { s: 1.4 }); m.shake = 1; }
  } else if (b.phase === 2) {
    b.open = Math.min(0.55, b.open + DT * 0.5);
    const q = beamAt(T);
    if (q.warn > 0 && b.beam === 0) { b.beam = 1; b.beamPol = rnd(m) < 0.7 ? 1 - m.pol : m.pol; emit(m, F.telegraph, 0, 0, CORE, { a: b.beamPol, s: 3 }); }
    if (q.on) b.beam = 2; else if (q.warn === 0) b.beam = 0;
    if (q.on && Math.abs(q.x - s.x) < 7) {
      if (b.beamPol === m.pol && m.rail === 0) { m.shield = Math.min(1, m.shield + (DT * 0.9) / m.pw[1]); if (b.t % 14 === 0) emit(m, F.absorb, s.x, s.y, m.d, { a: m.pol, s: 1.4 }); }
      else if (b.t % 14 === 0) hurt(m, 0.045, "charged", 1 - m.pol, s, s);
    }
    if (b.t % 1500 === 700) wave(w, K.swarmer, 6, 7, { gap: 0.25, dx: 8, x: -20 });
    if (core.hp <= B.core - B.two) { begin(w, 3); emit(m, F.breach, 0, 0, CORE, { s: 1.8 }); m.shake = 1; }
  } else if (b.phase === 3) {
    b.open = Math.min(1, b.open + DT * 1.6);
    // it spits rings; there is always a way through them
    const every = 250, u = b.t % every;
    if (u === 60) emit(m, F.telegraph, 0, 0, CORE, { a: -1, s: 2 });
    if (u === 120 && T > 1) {
      const n = 11, off = rnd(m) * 6.28;
      for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2, R = 15 + 5 * (i % 2); m.b.push({ x: Math.cos(a) * 14, y: Math.sin(a) * 14, d: CORE - 28, vx: (s.x + Math.cos(a) * R - Math.cos(a) * 14) / 1.05, vy: (s.y + Math.sin(a) * R - Math.sin(a) * 14) / 1.05, vd: -(CORE - 28 - m.d) / 1.05, k: S.heavy, t: 0, id: ++m.ids }); }
      emit(m, F.enemyShot, 0, 0, CORE, { a: S.heavy, s: 2 });
    }
    if (core.hp <= 0) {
      b.phase = 4; b.t = 0; m.kills++; m.zone = -1; closeTip(m); m.b = []; m.e = m.e.filter((e) => e.k === K.core);
      emit(m, F.coreDeath, 0, 0, CORE, { s: 3 }); m.shake = 1.6;
    }
  } else if (b.phase === 4) {
    m.shake = Math.max(m.shake, 0.25);
    if (T > 2.6) startEscape(w);
  }
  b.hp = b.phase === 0 ? 1 : b.phase === 4 ? 0 : b.phase === 1 ? 0.5 + 0.5 * (m.e.filter((e) => e.k === K.emitter).reduce((a, e) => a + e.hp / e.max, 0) / 4) : 0.5 * Math.max(0, core.hp / B.core);
}

export function startEscape(w: World) {
  const m = w.m!;
  m.mode = 3; m.mt = 0; m.zone = 0; m.cp = 8; m.kcp = m.kills; m.e = []; m.b = []; m.boss.a = m.boss.pa = Math.round(m.boss.a / Math.PI) * Math.PI;
  m.fire = m.d - 420;
}
export const bossUsed = USED;
export type { Mission };
