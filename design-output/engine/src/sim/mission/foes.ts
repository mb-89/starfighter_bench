// foes.ts — what the enemies do. Flyers chase a point along a path given in your frame
// (level1.ts PATHS) through a spring, so they swing wide and bank like things with mass;
// turrets ride on what carries them; every shot is announced by a glow a moment before.
import { TRAIN } from "./ground.ts";
import { groundAt } from "./terrain.ts";
import { hover } from "./training.ts";
import { inSight, MAIN, solid } from "./room.ts";
import { BATTERIES } from "./fleet.ts";
import { rail3 } from "./rail.ts";
import { dead, Nr } from "./standing.ts";
import type { World } from "../world.ts";
import { type Mission, type Enemy, K, S, F } from "./types.ts";
import { DT, clamp, emit, rnd, rs } from "./util.ts";
import { PATHS, MOUTH, FLAK, CORE, insideAt, type Ev } from "./level1.ts";
import { tipped } from "./energy.ts";
import { bump, carries, counts, hurt, HULL, SIZE, G } from "./player.ts";
import { drift, evenHere, glide, open, seen } from "./see.ts";
import { chaser, volley } from "./descent.ts";
import { launch, rocket } from "./hunter.ts";
import { MOUNTS } from "./mounts.ts";
import { KINDS } from "./kinds.ts";
import { waspComes } from "./wasp.ts";
import { fit, weakStep } from "./weak.ts";

// the small ones fall to one or two rounds of the guns (0.04 each): the stream passes over a line of them and it is gone
// (owner). There are many of them; the big ones are for missiles, the rail and staying on them
const HP: Record<number, number> = { 0: 0.06, 1: 0.04, 2: 0.06, 3: 46, 4: 140, 5: 26, 6: 1500, 8: 60, 9: 0.04, 10: 1e6, 11: 50, 12: 80, 13: 240, 14: 44, 16: 36 };
export function foe(m: Mission, k: number, x: number, y: number, d: number, o: Partial<Enemy> = {}): Enemy {
  const own = KINDS[k]; if (own && !(k in SIZE)) { SIZE[k] = own.size; if (own.hull) HULL[k] = own.hull; }
  if (counts(m, k)) m.tl[0]++;
  const e: Enemy = { id: ++m.ids, k, x, y, d, vx: 0, vy: 0, vd: 0, px: x, py: y, pd: d, hp: own?.hp ?? HP[k], max: own?.hp ?? HP[k], t: 0, s: 0, par: -1, mi: 0, yaw: 0, pol: -1, cd: 120 + Math.floor(rnd(m) * 160), n: 0, hit: -999, path: -1, ox: 0, oy: 0, tr: [], ...o };
  m.e.push(e);
  return e;
}

export function pathAt(i: number, t: number): number[] {
  const P = PATHS[i];
  if (t <= P[0][0]) return P[0].slice(1);
  for (let j = 1; j < P.length; j++) if (t <= P[j][0]) {
    const a = P[Math.max(0, j - 2)], b = P[j - 1], c = P[j], d = P[Math.min(P.length - 1, j + 1)], u = (t - b[0]) / (c[0] - b[0]);
    return [1, 2, 3].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u ** 3));
  }
  return P[P.length - 1].slice(1);
}
const lastT = (i: number) => PATHS[i][PATHS[i].length - 1][0];

export function wave(w: World, k: number, n: number, path: number, o: { from?: number[]; gap?: number; x?: number; y?: number; dx?: number; dy?: number; pol?: number } = {}) {
  const m = w.m!;
  for (let i = 0; i < n; i++) {
    const c = i - (n - 1) / 2, ox = (o.x ?? 0) + (o.dx ?? 0) * i, oy = (o.y ?? 0) + (o.dy ?? 0) * c, P = pathAt(path, 0);
    const F = o.from, fr = F ? [F[0] + c * 5, F[1], F[2] + i * 7, clamp((F[2] - m.d - P[2]) / 210, 1.8, 5)] : undefined;
    foe(m, k, F ? fr![0] : P[0] + ox, F ? fr![1] : P[1] + oy, F ? fr![2] : m.d + P[2] + i * 6, { ...(fr ? { fr } : {}), path, ox, oy, t: -Math.round(i * (o.gap ?? 0.4) * 120), vd: w.speed, pol: o.pol !== undefined && i === 0 ? o.pol : -1, cd: 150 + i * 70 + Math.floor(rnd(m) * 90) });
  }
}

export function spawn(w: World, ev: Ev) {
  const m = w.m!;
  if ("wave" in ev) wave(w, K[ev.wave], ev.n, ev.path, ev);
  else if ("platform" in ev) { const e = foe(m, K.platform, ev.x, ev.y, ev.d, { yaw: ev.yaw ?? 0 }); MOUNTS.platform.forEach((_, i) => foe(m, K.turret, ev.x, ev.y, ev.d, { par: e.id, mi: i, cd: 100 + i * 60 })); fit(m, e); }
  else if ("frigate" in ev) { const e = foe(m, K.frigate, ev.x, ev.y, ev.d, { yaw: ev.yaw ?? 0, vd: ev.vd }); MOUNTS.frigate.forEach((_, i) => foe(m, K.turret, ev.x, ev.y, ev.d, { par: e.id, mi: i, cd: 90 + i * 37, pol: i % 4 === 1 ? (i >> 2) % 2 : -1 })); fit(m, e); }
  else if ("gunship" in ev) { const P = pathAt(ev.path, 0), e = foe(m, K.gunship, P[0] + (ev.x ?? 0), P[1] + (ev.y ?? 0), m.d + P[2], { path: ev.path, ox: ev.x ?? 0, oy: ev.y ?? 0, vd: w.speed }); MOUNTS.gunship.forEach((_, i) => foe(m, K.turret, e.x, e.y, e.d, { par: e.id, mi: i, cd: 150 + i * 70, pol: i === 1 ? ev.pol ?? -1 : -1 })); fit(m, e); }
  else if ("turret" in ev) { if (ev.on === undefined || !dead(m, Nr.reactor(ev.on))) foe(m, K.turret, ev.x, ev.y + (ev.up > 0 ? -1 : 1), ev.d, { mi: ev.up > 0 ? 0 : 1, pol: ev.pol ?? -1, cd: 60 + Math.floor(rnd(m) * 80), ...(ev.on === undefined ? {} : { on: ev.on }) }); }
  else if ("wasp" in ev) waspComes(w);
  else if ("flakAt" in ev) { /* read from the script by mission.ts */ }
}

/** Which way a mount faces (up), and where it is: used by the sim and the renderer. */
export function mountAt(par: Enemy, mi: number): { x: number; y: number; d: number; up: number } {
  const set = par.k === K.platform ? MOUNTS.platform : par.k === K.gunship ? MOUNTS.gunship : MOUNTS.frigate, q = set[mi], c = Math.cos(par.yaw), s = Math.sin(par.yaw);
  return { x: par.x + q[0] * c + q[2] * s, y: par.y + q[1], d: par.d - (-q[0] * s + q[2] * c), up: q[3] };
}

const SPEED = { small: 215, heavy: 170, charged: 150 }; // how fast a shot closes on you at cruise
/** A shot from e to where you will be. It flies straight; on the rail it takes the ship's cruise along, so that it closes on
 *  you as fast as it should. */
function shoot(w: World, e: { x: number; y: number; d: number }, k: number, spread: number, faster = 1) {
  const m = w.m!, s = w.ship, v = (k === S.small ? SPEED.small : k === S.heavy ? SPEED.heavy : SPEED.charged) * faster, eye = open(w), P = seen(w, e.x, e.y, e.d), D = Math.hypot(...P), t = D / v, q = drift(w);
  const own = eye.toPic(q[0], q[1], m.arena ? q[2] : 0, m.d, [0, 0, 0]), ride = eye.toPic(0, 0, m.arena ? 0 : 60, m.d, [0, 0, 0]), miss = spread * D;
  const X = own[0] * t * 0.55 + rs(m) * miss - P[0], Y = own[1] * t * 0.55 + rs(m) * miss - P[1], Z = own[2] * t * 0.55 + P[2], L = Math.hypot(X, Y, Z);
  const V = eye.toRail((X / L) * v + ride[0], (Y / L) * v, (Z / L) * v + ride[2], e.d, [0, 0, 0]);
  m.b.push({ x: e.x, y: e.y, d: e.d, vx: V[0], vy: V[1], vd: V[2], k, t: 0, id: ++m.ids });
  emit(m, F.enemyShot, e.x, e.y, e.d, { a: k });
}
export const shootAt = shoot;

/** The carrier's batteries: while you fly along its flank they shoot at you, in turn, from far away: you see each one coming. */
export function batteries(w: World) {
  const m = w.m!; if (m.mode !== 0 || m.d < 7600 || m.d > 8900 || m.t % 84) return;
  const n = Math.floor(m.t / 84), l = BATTERIES.map((_, i) => i).filter((i) => Math.abs(muzzles[i][1] - m.d - 120) < 620); if (!l.length) return;
  const i = l[(n * 5) % l.length], q = muzzles[i]; if (dead(m, Nr.battery(i))) return; shoot(w, { x: q[0], y: BATTERIES[i][1], d: q[1] }, S.heavy, 0.006, 1.75);
}
/** Where they are, along your way. */
const muzzles = BATTERIES.map((q) => rail3(q[0], q[2] + 50, 8200));

/** A fighter in the reactor's chamber: it flies as you do, always forward. It comes at you, breaks off, and comes again. */
function prowl(w: World, e: Enemy) {
  const m = w.m!, s = w.ship, T = m.train === 1, z = e.d - (T ? TRAIN.d : CORE), W = T ? 1300 : MAIN.fly - 70, R = Math.hypot(e.x, z) || 1, dx = s.x - e.x, dd = m.d - e.d, D = Math.hypot(dx, dd), f = [-Math.sin(e.yaw), Math.cos(e.yaw)], left = [-f[1], f[0]];
  if (e.t % 420 === 0 || D < 45) e.mi = 150; // away from you for a while
  if (e.mi > 0) e.mi--;
  let tx = e.mi ? -dx : dx, td = e.mi ? -dd : dd; const L = Math.hypot(tx, td) || 1; tx /= L; td /= L;
  if (m.arm >= 0) { tx = -z / R; td = e.x / R; } // you are in an arm: it circles until you come out
  if (R > W) { const k = (R - W) / 22; tx -= (e.x / R) * k; td -= (z / R) * k; }
  if (!T && R < 215) { const k = (215 - R) / 30, o = e.x * f[1] - z * f[0] > 0 ? 1 : -1; tx += (e.x / R) * k + (z / R) * 0.5 * k * o * 0; td += (z / R) * k; }
  const side = tx * left[0] + td * left[1], ahead = tx * f[0] + td * f[1], turn = clamp(Math.atan2(side, ahead) * 2.2, -1.25, 1.25);
  e.ox += (turn - e.ox) * (1 - Math.exp(-DT * 4)); e.yaw += e.ox * DT; // ox: how fast it turns (it banks with it)
  const low = T ? groundAt(e.x + e.vx, z + e.vd) + 45 : -170, y = clamp((m.arm < 0 ? s.y : 0) + Math.sin(e.t / 90 + e.id) * 12, low, T ? low + 170 : 170); e.vy += ((y - e.y) * 1.6 - e.vy * 2.2) * DT;
  e.vx = -Math.sin(e.yaw) * 72; e.vd = Math.cos(e.yaw) * 72;
  e.x += e.vx * DT; e.y += e.vy * DT; e.d += e.vd * DT;
  if (T) return;
  // it can only shoot where it points
  gun(w, e, dx * f[0] + dd * f[1] > D * 0.93 ? D : 0, 70, 260);
}

export function foes(w: World, live: boolean) {
  const m = w.m!, s = w.ship;
  const gone = new Set<number>();
  for (const e of m.e) {
    e.px = e.x; e.py = e.y; e.pd = e.d;
    e.t++;
    const r = e.d - m.d;
    if (KINDS[e.k]) { if (KINDS[e.k].move?.(w, e, live) === false) gone.add(e.id); trace(e); continue; } // (kinds.ts)
    if (e.k >= K.hunter) continue; // hunter.ts, boss.ts
    if (e.k === K.rocket) { rocket(w, e); continue; }
    if ((m.mode === 5 || (m.mode === 1 && m.out && !m.route)) && e.k !== K.turret) {
      chaser(w, e); trace(e);
      if (e.t > 0 && e.k !== K.swarmer) {
        const D = m.d - e.d;
        if (e.k === K.gunship) { if (e.t % 760 === 400 || e.t % 760 === 440) launch(w, e.x + (e.t % 760 === 400 ? -12 : 12), e.y, e.d, e.t % 760 === 400 ? -1 : 1); }
        else if (e.s > 0) { if (--e.s === 0) { volley(w, e, e.x, e.y, e.d + 3); e.cd = 420 + Math.floor(rnd(m) * 300); } }
        else if (--e.cd <= 0 && D > 130 && m.b.length < 6) { e.s = 50; emit(m, F.telegraph, e.x, e.y, e.d, { a: -1 }); }
      }
      continue;
    }
    if (m.train && e.k === K.swarmer) { hover(e); continue; }
    if (m.arena && e.k === K.interceptor) { prowl(w, e); trace(e); continue; }
    if (e.k === K.interceptor || e.k === K.swarmer) {
      if (e.t < 0) { if (!e.fr) e.d = m.d + pathAt(e.path, 0)[2] + -e.t * 0.2; e.vd = w.speed; continue; }
      const J = e.fr ? e.fr[3] : 0, T = e.t / 120 - J, P = pathAt(e.path, Math.max(0, T));
      if (T < 0) {
        // it launches, and flies to where its attack begins
        const u = 1 + T / J, k = u * u * (3 - 2 * u), F = e.fr!, x = F[0] + (P[0] * 0.68 + e.ox + s.x * 0.7 - F[0]) * k, y = F[1] + (P[1] * 0.75 + e.oy + s.y * 0.7 - F[1]) * k, d = F[2] + (m.d + P[2] - F[2]) * k;
        e.vx = (x - e.x) / DT; e.vy = (y - e.y) / DT; e.vd = (d - e.d) / DT; e.x = x; e.y = y; e.d = d; e.yaw = Math.atan2(-e.vx, e.vd || 1); trace(e); continue;
      }
      let tx = P[0] * 0.68 + e.ox + s.x * 0.7, ty = P[1] * 0.75 + e.oy + s.y * 0.7;
      if (e.k === K.swarmer) {
        // a swarm: each weaves its own way, then goes for you
        const go = clamp((T - 2.6) / 2, 0, 1), a = e.id * 2.4 + T * 2.6;
        tx = (e.ox * (1 - go * 0.8) + s.x) + Math.cos(a) * 9 * (1 - go * 0.75); ty = (e.oy * (1 - go * 0.8) + s.y) + Math.sin(a * 1.3) * 7 * (1 - go * 0.75);
        if (r < 34) { tx = e.x + e.vx; ty = e.y + e.vy; } // too close to turn: a dodge works
      }
      if (m.route ? insideAt(m.d) > 0.3 : m.d > MOUTH - 200) { tx = clamp(tx, -48, 48); ty = clamp(ty, -29, 40); }
      const Kp = e.k === K.swarmer ? 7 : 8, C = 4.6;
      e.vx += ((tx - e.x) * Kp - e.vx * C) * DT; e.vy += ((ty - e.y) * Kp - e.vy * C) * DT;
      const td = m.d + P[2];
      e.vd += ((td - e.d) * 10 - (e.vd - w.speed) * 6) * DT;
      e.x += e.vx * DT; e.y += e.vy * DT; e.d += e.vd * DT;
      if (T > lastT(e.path) || r < -60) gone.add(e.id);
      if (e.k === K.swarmer && live && Math.hypot(e.x - s.x, e.y - s.y, r) < 3.6 && m.mode !== 1) { hurt(m, 0.075, s.rolling ? "small" : "heavy", -1, e, s); e.hp = 0; emit(m, F.boom, e.x, e.y, e.d, { vd: w.speed * 0.7, s: 0.8, a: K.swarmer }); }
      // it turns to face you to shoot, and when it comes at you
      const face = e.s > 0 || e.n > 0 || e.vd - w.speed < -12 ? Math.PI : 0;
      e.yaw += (face - e.yaw) * (1 - Math.exp(-DT * 5));
      if (e.k === K.interceptor && live) gun(w, e, r, 70, 400);
    } else if (e.k === K.turret) {
      const par = e.par >= 0 ? m.e.find((q) => q.id === e.par) : null;
      if (par) { const q = mountAt(par, e.mi); e.x = q.x; e.y = q.y; e.d = q.d; e.vd = par.vd; }
      if (m.mode === 5) { // on the way down its guns fire like everything there: slowly, one round at a time
        if (e.s > 0) { if (--e.s === 0) { volley(w, e, e.x, e.y, e.d); e.cd = 560 + Math.floor(rnd(m) * 300); } } else if (--e.cd <= 0 && m.b.length < 6) { e.s = 50; emit(m, F.telegraph, e.x, e.y, e.d, { a: -1 }); }
      } else if (live) gun(w, e, m.arena ? Math.hypot(...seen(w, e.x, e.y, e.d)) : e.d - m.d, 40, 430);
      if (r < -80 && !m.arena && m.mode !== 5) gone.add(e.id);
    } else if (e.k === K.gunship) { // it flies ahead of you for a while, heavy, and shows you its guns
      if (e.t < 0) { e.vd = w.speed; continue; }
      const T = e.t / 120, P = pathAt(e.path, T), Kp = 1.5, C = 2.3;
      e.vx += ((P[0] + e.ox - e.x) * Kp - e.vx * C) * DT; e.vy += ((P[1] + e.oy - e.y) * Kp - e.vy * C) * DT; e.vd += ((m.d + P[2] - e.d) * Kp - (e.vd - w.speed) * C) * DT;
      e.x += e.vx * DT; e.y += e.vy * DT; e.d += e.vd * DT;
      e.yaw += ((e.vd - w.speed < -14 ? Math.PI : 0) - e.yaw) * (1 - Math.exp(-DT * 1.4));
      if (T > lastT(e.path) || r < -120) { gone.add(e.id); for (const q of m.e) if (q.par === e.id) gone.add(q.id); }
      if (live && m.mode !== 1 && Math.abs(r) < HULL[8].hz && Math.abs(s.x - e.x) < HULL[8].hx && Math.abs(s.y - e.y) < HULL[8].hy && m.inv <= 0) { bump(m, 0.3, s, s); s.vx = Math.sign(s.x - e.x || 1) * 60; }
    } else if (e.k === K.platform || e.k === K.frigate) {
      e.d += e.vd * DT;
      if (r < -260) gone.add(e.id);
      if (live && m.mode !== 1) {
        const hit = e.k === K.platform ? Math.abs(r) < 15 && Math.abs(s.x - e.x) < 15 && Math.abs(s.y - e.y) < 5 : Math.abs(r) < HULL[4].hz && Math.abs(s.x - e.x) < HULL[4].hx && Math.abs(s.y - e.y) < HULL[4].hy;
        if (hit && m.inv <= 0) { bump(m, 0.3, s, s); s.vx = Math.sign(s.x - e.x || 1) * 60; s.vy = Math.sign(s.y - e.y || 1) * 30; }
      }
    }
    trace(e);
  }
  if (m.mode === 5) for (const e of m.e) if (e.k === K.turret && e.par >= 0 && !m.e.some((q) => q.id === e.par && q.hp > 0)) gone.add(e.id); // the guns go with their ship
  m.e = m.e.filter((e) => (e.hp > 0 || e.k === K.core || (e.k >= K.hunter && e.k !== K.cell && !KINDS[e.k])) && !gone.has(e.id));
  weakStep(w);
}

/** Where it was: the ping shows it. */
function trace(e: Enemy) { if (e.t % 12 === 0 && (e.k <= K.turret || KINDS[e.k]?.move)) { e.tr.push(Math.round(e.x * 10) / 10, Math.round(e.y * 10) / 10, Math.round(e.d * 10) / 10); if (e.tr.length > 60) e.tr.splice(0, 3); } }

/** Whatever is shot at you can be dodged: nobody fires from so close that it would arrive sooner than this (s). What
 *  cannot be dodged is flak, and that the full shield holds off completely (player.ts, hurt). */
export const DODGE = 0.7;
/** Aim, glow, fire a burst, wait. */
function gun(w: World, e: Enemy, r: number, lo: number, hi: number) {
  const m = w.m!, tur = e.k === K.turret;
  if (!inSight(w, e)) { e.n = e.s = 0; e.cd = Math.max(e.cd, 80); return; }
  // as a turret you can neither dodge nor shield: then only what stands before your guns shoots, and that you can shoot down
  if (m.arena && tipped(m) === 2) { const P = seen(w, e.x, e.y, e.d); if (P[2] < 40 || Math.abs(P[0]) > P[2] * 0.75) { e.n = e.s = 0; e.cd = Math.max(e.cd, 70); return; } }
  lo = Math.max(lo, DODGE * (e.pol >= 0 ? SPEED.charged : tur ? SPEED.heavy : SPEED.small));
  if (e.n > 0) {
    if (--e.cd > 0) return;
    if (r < lo) { e.n = 0; e.s = 0; e.cd = 120; return; }
    e.n--;
    const src = tur ? { x: e.x, y: e.y + (upOf(m, e) > 0 ? 2.4 : -2.4), d: e.d } : e;
    shoot(w, src, e.pol >= 0 ? S.blue + e.pol : tur ? S.heavy : S.small, tur ? 0.02 : 0.03);
    e.shot = m.t;
    e.cd = e.n > 0 ? (tur ? 26 : 13) : 190 + Math.floor(rnd(m) * 190);
    e.s = 0;
    return;
  }
  if (e.s > 0) { if (--e.s === 0) { e.n = e.pol >= 0 ? 1 : tur ? 2 : 3; e.cd = 1; } return; }
  if (r < lo || r > hi) return;
  if (!m.arena && (m.flak > 0.3 || (m.d > FLAK.at - 220 && m.d < FLAK.to))) return; // nobody shoots into their own flak
  if (--e.cd > 0) return;
  // not everyone at once: a few guns at a time
  if (m.e.filter((q) => q.s > 0 || q.n > 0).length >= 4) { e.cd = 20 + Math.floor(rnd(m) * 40); return; }
  // a frigate has eight: one at a time, and then the ship takes a breath. All of them together ate a full shield in a second
  if (e.par >= 0 && m.e.some((q) => q.par === e.par && (q.s > 0 || q.n > 0 || (q.shot ?? -999) > m.t - 130))) { e.cd = 30 + Math.floor(rnd(m) * 50); return; }
  e.s = tur ? 60 : 44;
  emit(m, F.telegraph, e.x, e.y, e.d, { a: e.pol });
}
export const upOf = (m: Mission, e: Enemy) => { if (e.par < 0) return e.mi === 0 ? 1 : -1; const p = m.e.find((q) => q.id === e.par); return p ? mountAt(p, e.mi).up : 1; };

const DMG: Record<number, number> = { 0: 0.045, 1: 0.1, 2: 0.075, 3: 0.075 };
export function shots(w: World) {
  const m = w.m!, s = w.ship;
  const room = m.arena === 1, down = m.mode === 5, even = down || evenHere(w); // (on the way down what is after you goes with your turns)
  m.b = m.b.filter((b) => {
    b.t++;
    glide(b, even);
    const r = b.d - m.d;
    if ((room ? solid(m, b.x, b.y, b.d - CORE) : down ? r > 20 : r < -14) || b.t > 720) return false;
    const big = b.k === S.small ? 1.7 : 2.3;
    if (m.mode === 1 || Math.abs(r) > 2.6 || Math.hypot(b.x - s.x, b.y - s.y) > big) return true;
    const res = hurt(m, down ? 0.045 : room && tipped(m) === 2 ? 0.06 : DMG[b.k], b.k === S.small ? "small" : b.k === S.heavy ? "heavy" : "charged", b.k - S.blue, b, s);
    if (res === "bounced") { b.vx = (b.x - s.x) * 60 + rs(m) * 60; b.vy = (b.y - s.y) * 60 + rs(m) * 60; b.vd = drift(w)[2] + 160; b.t = 660; return true; }
    return res === "none";
  });
}
void SIZE; void G; void carries;
