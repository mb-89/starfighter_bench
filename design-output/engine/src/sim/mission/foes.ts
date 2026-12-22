// foes.ts — what the enemies do. Flyers chase a point along a path given in your frame
// (level1.ts PATHS) through a spring, so they swing wide and bank like things with mass;
// turrets ride on what carries them; every shot is announced by a glow a moment before.
import type { World } from "../world.ts";
import { type Mission, type Enemy, K, S, F } from "./types.ts";
import { DT, clamp, emit, rnd, rs } from "./util.ts";
import { PATHS, DREAD, FLAK, type Ev } from "./level1.ts";
import { hurt, SIZE, FRIGATE, G } from "./player.ts";
import { MOUNTS } from "./mounts.ts";

const HP: Record<number, number> = { 0: 4, 1: 2, 2: 8, 3: 46, 4: 140, 5: 26, 6: 430 };
export function foe(m: Mission, k: number, x: number, y: number, d: number, o: Partial<Enemy> = {}): Enemy {
  const e: Enemy = { id: ++m.ids, k, x, y, d, vx: 0, vy: 0, vd: 0, px: x, py: y, pd: d, hp: HP[k], max: HP[k], t: 0, s: 0, par: -1, mi: 0, yaw: 0, pol: -1, cd: 120 + Math.floor(rnd(m) * 160), n: 0, hit: -999, path: -1, ox: 0, oy: 0, tr: [], ...o };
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

export function wave(w: World, k: number, n: number, path: number, o: { gap?: number; x?: number; y?: number; dx?: number; dy?: number; pol?: number } = {}) {
  const m = w.m!;
  for (let i = 0; i < n; i++) {
    const c = i - (n - 1) / 2, ox = (o.x ?? 0) + (o.dx ?? 0) * i, oy = (o.y ?? 0) + (o.dy ?? 0) * c, P = pathAt(path, 0);
    foe(m, k, P[0] + ox, P[1] + oy, m.d + P[2] + i * 6, { path, ox, oy, t: -Math.round(i * (o.gap ?? 0.4) * 120), vd: w.speed, pol: o.pol !== undefined && i === 0 ? o.pol : -1, cd: 150 + i * 70 + Math.floor(rnd(m) * 90) });
  }
}

export function spawn(w: World, ev: Ev) {
  const m = w.m!;
  if ("wave" in ev) wave(w, K[ev.wave], ev.n, ev.path, ev);
  else if ("platform" in ev) { const e = foe(m, K.platform, ev.x, ev.y, ev.d, { yaw: ev.yaw ?? 0 }); MOUNTS.platform.forEach((_, i) => foe(m, K.turret, ev.x, ev.y, ev.d, { par: e.id, mi: i, cd: 100 + i * 60 })); }
  else if ("frigate" in ev) { const e = foe(m, K.frigate, ev.x, ev.y, ev.d, { yaw: ev.yaw ?? 0, vd: ev.vd }); MOUNTS.frigate.forEach((_, i) => foe(m, K.turret, ev.x, ev.y, ev.d, { par: e.id, mi: i, cd: 90 + i * 37, pol: i % 4 === 1 ? (i >> 2) % 2 : -1 })); }
  else if ("turret" in ev) foe(m, K.turret, ev.x, ev.y + (ev.up > 0 ? -1 : 1), ev.d, { mi: ev.up > 0 ? 0 : 1, pol: ev.pol ?? -1, cd: 60 + Math.floor(rnd(m) * 80) });
  else if ("flakAt" in ev) { /* read from the script by mission.ts */ }
}

/** Which way a mount faces (up), and where it is: used by the sim and the renderer. */
export function mountAt(par: Enemy, mi: number): { x: number; y: number; d: number; up: number } {
  const set = par.k === K.platform ? MOUNTS.platform : MOUNTS.frigate, q = set[mi], c = Math.cos(par.yaw), s = Math.sin(par.yaw);
  return { x: par.x + q[0] * c + q[2] * s, y: par.y + q[1], d: par.d - (-q[0] * s + q[2] * c), up: q[3] };
}

const SPEED = { small: 215, heavy: 170, charged: 150 }; // how fast a shot closes on you at cruise
function shoot(w: World, e: { x: number; y: number; d: number }, k: number, spread: number) {
  const m = w.m!, s = w.ship, r = e.d - m.d, v = k === S.small ? SPEED.small : k === S.heavy ? SPEED.heavy : SPEED.charged;
  const boss = m.mode === 2, D = Math.hypot(e.x - s.x, e.y - s.y, r), t = D / v;
  const X = s.x + s.vx * t * 0.55 + rs(m) * spread * D, Y = s.y + s.vy * t * 0.55 + rs(m) * spread * D;
  const dx = X - e.x, dy = Y - e.y, L = Math.hypot(dx, dy, r);
  m.b.push({ x: e.x, y: e.y, d: e.d, vx: (dx / L) * v, vy: (dy / L) * v, vd: (-r / L) * v + (boss ? 0 : 60), k, t: 0, id: ++m.ids });
  emit(m, F.enemyShot, e.x, e.y, e.d, { a: k });
}
export const shootAt = shoot;

export function foes(w: World, live: boolean) {
  const m = w.m!, s = w.ship;
  const gone = new Set<number>();
  for (const e of m.e) {
    e.px = e.x; e.py = e.y; e.pd = e.d;
    e.t++;
    const r = e.d - m.d;
    if (e.k === K.interceptor || e.k === K.swarmer) {
      if (e.t < 0) { e.d = m.d + pathAt(e.path, 0)[2] + -e.t * 0.2; e.vd = w.speed; continue; }
      const T = e.t / 120, P = pathAt(e.path, T);
      let tx = P[0] * 0.68 + e.ox + s.x * 0.7, ty = P[1] * 0.75 + e.oy + s.y * 0.7;
      if (e.k === K.swarmer) {
        // a swarm: each weaves its own way, then goes for you
        const go = clamp((T - 2.6) / 2, 0, 1), a = e.id * 2.4 + T * 2.6;
        tx = (e.ox * (1 - go * 0.8) + s.x) + Math.cos(a) * 9 * (1 - go * 0.75); ty = (e.oy * (1 - go * 0.8) + s.y) + Math.sin(a * 1.3) * 7 * (1 - go * 0.75);
        if (r < 34) { tx = e.x + e.vx; ty = e.y + e.vy; } // too close to turn: a dodge works
      }
      if (m.d > DREAD - 200) { tx = clamp(tx, -48, 48); ty = clamp(ty, -29, 40); }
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
      if (live) gun(w, e, e.d - m.d, 40, 430);
      if (r < -80) gone.add(e.id);
    } else if (e.k === K.platform || e.k === K.frigate) {
      e.d += e.vd * DT;
      if (r < -260) gone.add(e.id);
      if (live && m.mode !== 1) {
        const hit = e.k === K.platform ? Math.abs(r) < 15 && Math.abs(s.x - e.x) < 15 && Math.abs(s.y - e.y) < 5 : Math.abs(r) < FRIGATE.hz && Math.abs(s.x - e.x) < FRIGATE.hx && Math.abs(s.y - e.y) < FRIGATE.hy;
        if (hit && m.inv <= 0) { hurt(m, 0.3, "crash", -1, s, s); m.inv = 90; s.vx = Math.sign(s.x - e.x || 1) * 60; s.vy = Math.sign(s.y - e.y || 1) * 30; emit(m, F.crash, s.x, s.y, m.d); }
      }
    }
    if (e.t % 12 === 0 && e.k <= K.turret) { e.tr.push(Math.round(e.x * 10) / 10, Math.round(e.y * 10) / 10, Math.round(e.d * 10) / 10); if (e.tr.length > 60) e.tr.splice(0, 3); }
  }
  m.e = m.e.filter((e) => (e.hp > 0 || e.k === K.core) && !gone.has(e.id));
}

/** Whatever is shot at you can be dodged: nobody fires from so close that it would arrive sooner than this (s). What
 *  cannot be dodged is flak, and that the full shield holds off completely (player.ts, hurt). */
export const DODGE = 0.7;
/** Aim, glow, fire a burst, wait. */
function gun(w: World, e: Enemy, r: number, lo: number, hi: number) {
  const m = w.m!, tur = e.k === K.turret;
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
  if (m.flak > 0.3 || (m.d > FLAK.at - 220 && m.d < FLAK.to)) return; // nobody shoots into their own flak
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
  m.b = m.b.filter((b) => {
    b.t++;
    b.x += b.vx * DT; b.y += b.vy * DT; b.d += b.vd * DT;
    const r = b.d - m.d;
    if (r < -14 || b.t > 720) return false;
    if (m.mode === 1 || Math.abs(r) > 2.6) return true;
    const big = b.k === S.small ? 1.7 : 2.3;
    if (Math.hypot(b.x - s.x, b.y - s.y) > big) return true;
    const res = hurt(m, DMG[b.k], b.k === S.small ? "small" : b.k === S.heavy ? "heavy" : "charged", b.k - S.blue, b, s);
    if (res === "bounced") { b.vx = (b.x - s.x) * 60 + rs(m) * 60; b.vy = (b.y - s.y) * 60 + rs(m) * 60; b.vd = w.speed + 160; b.t = 660; return true; }
    return res === "none";
  });
}
void SIZE; void G;
