// queen.ts — the boss of the mine: the machine that dug it. A mining engine as large as a frigate, that the quick ones (wasp.ts) come
// from and go back to; it holds on to the station in the middle of the cavern and goes round it, always with its front to you. You fly
// freely round both, as in the reactor (flight.ts; the cavern's walls: mine.ts, CAVE).
//   1  four arms, each with a cutter. What an arm does shows on it before, and while it works its joint lies open: that is where to hit
//      it. All four gone, it lets go
//   2  the lamps are out. It hangs somewhere on the wall, and moves when it is hit. A ping shows it for a few seconds, and only then can
//      it be aimed at and locked; or when it opens its eye to shoot, which is seen in the dark
//   3  back on the station, its front torn off, and its heart in the open: shut in its cage while it fights, open when it has to cool
//   4  it comes apart, and what it held on to with it; the ship runs to the way out by itself (as after the reactor)
// Its attacks, all of them announced: a cutting beam that sweeps (over, under, or the big shield), bursts of small ones (a roll), charges
// of one colour (the shield of that colour), its young (shoot them), rings with a way through, and lances, straight at where you were.
//
// All of it lives in m.sp, numbers only:
//   ph the part, T ticks in it; a, r, y where it is round the middle, f which way it faces (a, f: 0 is on along the way, to the right);
//   arms: the ones left (bits); at the attack, u ticks in it, n how many so far, w ticks until the next; op what lies open (bits);
//   bs, be, bd the beam: its middle, how steep, which way it sweeps; k its colour; seen: ticks it is still shown; dk how dark it is;
//   ga, ta: from where to where it moves on the wall, mv ticks left of that; hot: ticks its heart stays open; went: tick of its death
// What starts with p is the tick before, for the picture.
import type { World } from "../world.ts";
import { type Enemy, type Mission, K, S, F } from "./types.ts";
import { DT, clamp, emit, rnd, rs } from "./util.ts";
import { KINDS } from "./kinds.ts";
import { foe, shootAt } from "./foes.ts";
import { bump, hurt } from "./player.ts";
import { over } from "./energy.ts";
import { loose } from "./boss.ts";
import { drift } from "./see.ts";
import { lit } from "./ping.ts";
import { CAVE, past } from "./mine.ts";

export type Sp = Record<string, number>;
type V = [number, number, number];
/** arm, brood, heart: what each takes; perch: how far from the middle it sits on the station, wall: and in the dark. */
export const Q = { arm: 50, brood: 60, heart: 250, perch: 80, wall: 510, body: 34, show: 4.2 * 120, tell: 120, sweep: 270, beam: 3.6 };
/** Its places, in its own frame: right, up, out of its front. Shoulders, where the cutters are at rest, eye, heart, where the young come from. */
export const AT = {
  joint: [[-17, 14, 12], [17, 14, 12], [-19, -9, 12], [19, -9, 12]] as V[], tip: [[-50, 36, 34], [50, 36, 34], [-52, -26, 38], [52, -26, 38]] as V[],
  eye: [0, 22, 25] as V, heart: [0, 2, 21] as V, jaw: [[-13, 13, 40], [13, 13, 40]] as V[], nest: [[-11, -26, 8], [11, -26, 8]] as V[],
};
const TAU = Math.PI * 2, wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q)), soft = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
/** Where its middle is: x, y, d. */
export const mid = (q: Sp): V => [Math.sin(q.a) * q.r, q.y, CAVE.d + Math.cos(q.a) * q.r];
/** A place of its own frame, in the cavern. */
export function on(q: Sp, p: V): V { const [x, y, d] = mid(q), c = Math.cos(q.f), s = Math.sin(q.f); return [x + p[0] * c + p[2] * s, y + p[1], d - p[0] * s + p[2] * c]; }

// ── how it lies: also for the picture ──
/** Which arms an attack takes: bits. */
const works = (q: Sp) => (q.at === 1 || q.at === 7 ? 1 << q.k : q.at === 2 ? (q.arms & 5 && q.arms & 10 ? q.arms & (q.n & 1 ? 3 : 12) || q.arms : q.arms) : 0);
/** Where cutter i is, in its frame: at rest it sways; an arm that works reaches out towards you. */
export function tipOf(q: Sp, i: number, t: number): V {
  const T = AT.tip[i], w = q.at && works(q) >> i & 1 ? soft(q.u / 60) * (q.at === 2 ? soft((190 - q.u) / 50) : soft((Q.tell + Q.sweep + 50 - q.u) / 50)) : 0, s = Math.sin(t / 120 * 1.1 + i * 1.7), c = Math.cos(t / 120 * 0.8 + i * 2.3);
  return [T[0] * (1 - 0.42 * w) + 3 * s, T[1] * (1 - 0.35 * w) + 3 * c, T[2] + 26 * w + 2 * s];
}
/** The beams of this moment: from where, which way (to the right of on, and up), and whether it burns (0: only its thin line shows). */
export function beams(q: Sp, t: number): { o: V; a: number; e: number; hot: number }[] {
  if (q.at !== 1 && q.at !== 7 && q.at !== 8) return [];
  const u = q.u - Q.tell, k = clamp(u / Q.sweep, 0, 1); if (q.u < 30 || u > Q.sweep) return []; const hot = u > 0 ? 1 : 0, by = 1.0 * (2 * k - 1) * q.bd, z: { o: V; a: number; e: number; hot: number }[] = [];
  const from = (i: number): V => (q.ph === 1 ? on(q, tipOf(q, i, t)) : on(q, AT.jaw[i & 1]));
  if (q.at !== 7) z.push({ o: from(q.k), a: q.bs + by, e: q.be, hot });
  if (q.at !== 1) z.push({ o: from(q.at === 8 ? q.k ^ 1 : q.k), a: q.at === 8 ? q.b2 : q.bs, e: (q.at === 8 ? q.be : 0) + 0.75 * (1 - 2 * k), hot });
  return z;
}
/** How open its heart's cage is, 0 … 1. */
export const cage = (q: Sp) => (q.ph === 3 ? soft(Math.min(q.hot / 40, (Q3.cool - q.hot) / 40)) : q.ph === 4 ? 1 : 0);
const Q3 = { cool: 480 };
/** How far its eye is open. */
export const eye = (q: Sp) => (q.at === 2 || q.at === 3 ? soft(q.u / 50) * soft((210 - q.u) / 40) : 0);

// ── its parts ──
const only = (m: Mission, k: number) => m.e.find((e) => e.k === k);
const sp = (w: World) => w.m!.sp!;
KINDS[K.arm] = { hp: Q.arm, size: 9, points: 4, bang: 2.2, move: () => {}, takes: (w, e, amt) => amt * (sp(w).op >> e.mi & 1 ? 1 : 0.5), died: (w, e) => {
  const m = w.m!, q = sp(w); q.arms &= ~(1 << e.mi); q["f" + e.mi] = m.t; if (q.at === 1 && q.k === e.mi) { q.at = 0; q.w = 110; } emit(m, F.breach, e.x, e.y, e.d, { s: 1 });
} };
KINDS[K.brood] = { hp: Q.brood, size: 15, points: 8, bang: 2.4, move: () => {}, hidden: (w) => sp(w).seen <= 0 && eye(sp(w)) < 0.5, takes: (w, _e, amt, by) => { const q = sp(w), a = by === "round" ? amt * (eye(q) > 0.5 ? 1 : 0.35) : by === "rail" ? Math.min(38, amt * 0.5) : amt; q.felt = (q.felt ?? 0) + a; return a; } };
KINDS[K.heart] = { hp: Q.heart, size: 11, points: 20, bang: 3.4, move: () => {}, takes: (w, _e, amt) => amt * (cage(sp(w)) > 0.3 ? 1 : 0.12) };
/** Its young: they come for you, and burst on you. One or two rounds each; a roll throws them off. */
KINDS[K.mite] = { hp: 0.06, size: 3.4, points: 1, bang: 0.8, move: (w, e, live) => {
  const m = w.m!, s = w.ship; if (e.t > 120 * 13) { emit(m, F.boom, e.x, e.y, e.d, { s: 0.6, a: K.swarmer }); return false; }
  const X = s.x - e.x, Y = s.y - e.y, D = m.d - e.d, L = Math.hypot(X, Y, D) || 1, go = soft((e.t - 40) / 60), v = 34 + 72 * go, sway = Math.sin(e.t / 17 + e.id * 2.4) * 0.35 * clamp(L / 90, 0, 1), k = 1 - Math.exp(-DT * (L < 40 ? 0.6 : 2.6) * go); // (too close to turn: a dodge works)
  e.vx += ((X / L + (D / L) * sway) * v - e.vx) * k; e.vy += ((Y / L + Math.cos(e.t / 21 + e.id) * 0.2) * v - e.vy) * k; e.vd += ((D / L - (X / L) * sway) * v - e.vd) * k;
  for (const o of m.e) if (o.k === K.mite && o.id < e.id) { const x = e.x - o.x, y = e.y - o.y, d = e.d - o.d, l = Math.hypot(x, y, d) || 1; if (l < 12) { const p = (12 - l) * 5 * DT / l; e.vx += x * p; e.vy += y * p; e.vd += d * p; } }
  e.x += e.vx * DT; e.y += e.vy * DT; e.d += e.vd * DT; e.yaw = Math.atan2(-e.vx, e.vd);
  if (live && m.mode !== 1 && L < 3.8) { hurt(m, 0.08, s.rolling ? "small" : "heavy", -1, e, s); emit(m, F.boom, e.x, e.y, e.d, { s: 0.8, a: K.swarmer }); return false; }
} };

/** It begins: at part `from` (1 … 3), with the arms it still had. */
export function wake(m: Mission, from: number, arms: number) {
  m.sp = { ph: 0, from, arms: from > 1 ? 0 : arms || 15, T: 0, a: Math.PI, pa: Math.PI, r: Q.perch, pr: Q.perch, y: 6, py: 6, f: Math.PI, pf: Math.PI, at: 0, u: 0, n: 0, w: 200, op: 0, bs: 0, be: 0, b2: 0, bd: 1, k: 0, seen: 0, dk: 0, pdk: 0, ga: 0, ta: 0, mv: 0, hot: 0, went: 0, felt: 0 };
}
function part(w: World, ph: number) {
  const m = w.m!, q = m.sp!; q.ph = ph; q.T = 0; q.at = 0; q.u = 0; q.n = 0; q.w = ph === 1 ? 150 : 240; q.op = 0; q.hot = 0; m.b = [];
  m.e = m.e.filter((e) => e.k === K.mite || e.k < K.wasp);
  if (ph === 1) for (let i = 0; i < 4; i++) if (q.arms >> i & 1) foe(m, K.arm, ...on(q, AT.joint[i]), { mi: i });
  if (ph === 2) { foe(m, K.brood, ...on(q, AT.heart)); leap(w, 170); emit(m, F.tipOpen, 0, 0, m.d, { a: 1 }); }
  if (ph === 3) { foe(m, K.heart, ...on(q, AT.heart)); q.ga = q.a; q.ta = q.a; q.mv = 0; }
}
/** To another place on the wall: ahead of you, somewhere to the side. */
function leap(w: World, ticks: number) {
  const m = w.m!, q = m.sp!, to = Math.atan2(w.ship.x + -Math.sin(m.look) * 330, m.d - CAVE.d + Math.cos(m.look) * 330), side = rnd(m) < 0.5 ? -1 : 1;
  q.ga = q.a; let a = to + side * (0.35 + rnd(m) * 0.75); if (Math.abs(wrap(a - q.a)) < 0.6) a = to - side * 0.9; q.ta = q.a + wrap(a - q.a); q.mv = q.mt = ticks; q.y0 = q.y; q.y1 = -40 + rnd(m) * 105; q.r0 = q.r; q.felt = 0;
}
/** Its young, n of them. */
function young(w: World, n: number) {
  const m = w.m!, q = m.sp!; n = Math.min(n, 9 - m.e.filter((e) => e.k === K.mite).length);
  for (let i = 0; i < n; i++) { const [x, y, d] = on(q, AT.nest[i & 1]), o = on(q, [AT.nest[i & 1][0] * 4 + rs(m) * 12, -40 + rs(m) * 14, 42]); foe(m, K.mite, x, y, d, { vx: o[0] - x, vy: o[1] - y, vd: o[2] - d, t: -i * 9 }); }
  if (n > 0) emit(m, F.launch, ...on(q, AT.nest[0]), { a: 1 });
}

/** One tick of it. */
export function queenStep(w: World) {
  const m = w.m!, q = m.sp!, s = w.ship; if (q.ph === undefined) return;
  q.pa = q.a; q.pr = q.r; q.py = q.y; q.pf = q.f; q.pdk = q.dk; q.T++;
  const live = m.mode === 0, z = m.d - CAVE.d;
  if (q.ph === 0) { if (!m.arena && live && z > -CAVE.fly + 4) loose(w, true); if (m.arena && q.T > 1 && !q.on) { q.on = 1; q.T = 0; } if (q.on && q.T === 60) emit(m, F.telegraph, ...on(q, AT.eye), { a: -1, s: 3 }); if (q.on && q.T > 210) part(w, q.from); }
  if (m.arena && !m.auto) cavern(w);
  // ── where it is ──
  const you = Math.atan2(s.x, z);
  if (q.ph === 2) {
    if (q.mv > 0) { q.mv--; const k = soft(1 - q.mv / q.mt); q.a = q.ga + (q.ta - q.ga) * k; q.r = q.r0 + (Q.wall - q.r0) * k - 46 * Math.sin(Math.PI * k); q.y = q.y0 + (q.y1 - q.y0) * k; const f = q.a + Math.PI; q.f += wrap(f - q.f) * (1 - Math.exp(-DT * 3)); if (q.mv === 0) emit(m, F.crash, ...mid(q)); }
    else q.f += wrap(q.a + Math.PI - q.f) * (1 - Math.exp(-DT * 4));
  } else if (q.ph !== 4) {
    // round the station, after you: a little slower than you can be
    const most = q.ph === 3 ? 0.36 : q.ph === 1 ? 0.24 : 0.1, busy = q.at === 1 || q.at >= 6 ? 0.25 : 1, by = clamp(wrap(you - q.a) * 1.4, -most, most) * busy; q.av = (q.av ?? 0) + (by - (q.av ?? 0)) * (1 - Math.exp(-DT * 2.5)); q.a = wrap(q.a + q.av * DT); if (Math.abs(q.a - q.pa) > 3) q.pa += Math.sign(q.a - q.pa) * TAU;
    q.f = q.pf + wrap(q.a - q.pf) * (1 - Math.exp(-DT * (q.ph === 3 && q.T < 200 ? 3 : 12))); q.r += (Q.perch - q.r) * (1 - Math.exp(-DT * 2.2));
    const Y = q.ph === 0 ? 6 : clamp(s.y * 0.5, -42, 50); q.y += clamp((Y - q.y) * 0.9, -11, 11) * DT;
  }
  q.dk = clamp(q.dk + (q.ph === 2 ? DT / 1.1 : -DT / 0.8), 0, 1);
  // ── its parts go with it ──
  if (q.ph < 4) for (const e of m.e) {
    const p = e.k === K.arm ? AT.joint[e.mi] : e.k === K.brood || e.k === K.heart ? AT.heart : null; if (!p) continue;
    [e.x, e.y, e.d] = on(q, p); if (e.t > 1) { e.vx = (e.x - e.px) * 120; e.vy = (e.y - e.py) * 120; e.vd = (e.d - e.pd) * 120; } else { e.px = e.x; e.py = e.y; e.pd = e.d; } e.yaw = -q.f;
  }
  if (q.seen > 0) q.seen--;
  if (q.ph === 2) { const c = mid(q); if (lit(m, ...c) > 0.08 || lit(m, ...on(q, AT.eye)) > 0.08) q.seen = Q.show; }
  if (live && m.arena && q.ph >= 1 && q.ph <= 3) { attack(w); body(w); }
  // ── from part to part ──
  if (q.ph === 1 && !q.arms) { q.fell = m.t; part(w, 2); m.shake = 1; }
  else if (q.ph === 2) {
    if (q.T > 2 && !only(m, K.brood)) { emit(m, F.breach, ...mid(q), { s: 1.8 }); m.shake = 1.1; part(w, 3); q.torn = m.t; }
    else if (q.mv === 0 && q.T > 200 && (q.felt > 13 || q.u === 0 && q.at === 0 && q.n > 0 && q.n % 3 === 0 && q.w === 60)) { if (q.felt > 13) young(w, 3); q.at = 0; q.w = 190; leap(w, 190); }
  } else if (q.ph === 3 && q.T > 2 && !only(m, K.heart)) {
    q.ph = 4; q.T = 0; q.at = 0; q.went = m.t; m.b = []; m.r = []; for (const e of m.e) if (e.k === K.mite) emit(m, F.boom, e.x, e.y, e.d, { s: 0.8, a: K.swarmer }); m.e = [];
    m.auto = 1; m.wall = 0; m.locks = []; emit(m, F.coreDeath, ...on(q, AT.heart), { s: 1.6 }); m.shake = 1.6; m.inv = 1e5;
  }
  if (q.ph === 4) { m.shake = Math.max(m.shake, 0.22); if (m.t % 19 === 0 && q.T < 640) { const p = mid(q); emit(m, F.boom, p[0] + rs(m) * 34, p[1] + rs(m) * 38, p[2] + rs(m) * 34, { s: 1.2 + rnd(m) * 1.4, a: K.plate }); } if (q.T === 150) emit(m, F.bigBoom, 0, q.y, CAVE.d, { s: 5 }); if (q.T === 330) emit(m, F.bigBoom, 0, -90, CAVE.d, { s: 7 }); }
}
/** You fly into it: it is steel. */
function body(w: World) {
  const m = w.m!, s = w.ship, c = mid(m.sp!), x = s.x - c[0], y = (s.y - c[1]) * 0.8, d = m.d - c[2], R = Math.hypot(x, y, d) || 1; if (R > Q.body + 1.5) return;
  if (m.inv <= 0) bump(m, 0.27, s, s); const k = (Q.body + 1.5) / R; s.x = c[0] + x * k; m.d = c[2] + d * k; const o = (x * m.gv[0] + d * m.gv[1]) / R; if (o < 0) { m.gv[0] += (x / R) * (22 - o); m.gv[1] += (d / R) * (22 - o); m.stun = Math.max(m.stun, 18); }
}

const HAND = [[], [1, 2, 3, 4, 2, 7, 3], [2, 3, 2], [8, 5, 6, 3, 4, 8, 6, 5]];
function attack(w: World) {
  const m = w.m!, q = m.sp!, s = w.ship, P: V = [s.x, s.y, m.d];
  if (q.hot > 0) { q.hot--; if (q.hot === 0) q.w = 70; return; }
  if (!q.at) {
    if (q.mv > 0 || q.T < 170) return; if (--q.w > 0) return;
    if (q.ph === 3 && q.n && q.n % 2 === 0 && !q.rest) { q.rest = 1; q.hot = Q3.cool; emit(m, F.cooled, ...on(q, AT.heart)); return; } q.rest = 0;
    q.at = HAND[q.ph][(q.n + (q.ph === 1 ? 4 - bits(q.arms) : 0)) % HAND[q.ph].length]; q.u = 0; q.n++;
    if (q.at === 1 || q.at === 7) { const l = [0, 1, 2, 3].filter((i) => q.arms >> i & 1); q.k = l[Math.floor(rnd(m) * l.length)] ?? 0; } else q.k = q.at === 8 ? 0 : Math.floor(rnd(m) * 2);
    q.bd = rnd(m) < 0.5 ? -1 : 1; if (q.at === 3 || q.at === 2) q.n0 = 0;
    emit(m, F.telegraph, ...on(q, q.at === 1 || q.at === 7 ? tipOf(q, q.k, m.t) : AT.eye), { a: q.at === 3 ? q.k : -1, s: 2 });
  }
  q.u++; q.op = q.ph === 1 ? works(q) : 0; const u = q.u, end = (wait: number) => { q.at = 0; q.u = 0; q.op = 0; q.w = wait; };
  const toYou = (o: V): [number, number] => { const x = P[0] - o[0], y = P[1] - o[1], d = P[2] - o[2]; return [Math.atan2(x, d), Math.atan2(y, Math.hypot(x, d))]; }, near = (o: V) => Math.hypot(P[0] - o[0], P[1] - o[1], P[2] - o[2]) < 105;
  if (q.at === 1 || q.at === 7 || q.at === 8) {
    // the beam's line follows you, thin; for its last third of a second it stays where it is; then it burns, and goes across
    if (u < Q.tell - 40) { const [a, e] = toYou(q.ph === 1 ? on(q, tipOf(q, q.k, m.t)) : on(q, AT.jaw[q.k & 1])), v = drift(w), L = Math.hypot(P[0], P[2] - CAVE.d) || 1, turn = (v[0] * (P[2] - CAVE.d) - v[2] * P[0]) / (L * L); q.bs = a + turn * 1.2; q.b2 = q.bs + turn * 0.5; q.be = e; }
    if (u === Q.tell) emit(m, F.enemyShot, ...on(q, AT.eye), { a: S.heavy, s: 2 });
    if (m.inv <= 0) for (const b of beams(q, m.t)) if (b.hot) {
      const c = Math.cos(b.e), n: V = [Math.sin(b.a) * c, Math.sin(b.e), Math.cos(b.a) * c], x = P[0] - b.o[0], y = P[1] - b.o[1], d = P[2] - b.o[2], l = x * n[0] + y * n[1] + d * n[2]; if (l < 0) continue;
      if (Math.hypot(x - n[0] * l, y - n[1] * l, d - n[2] * l) < Q.beam && past(b.o, P) >= 1) { hurt(m, 0.4, "ray", -1, s, s); m.inv = Math.max(m.inv, 70); }
    }
    if (u > Q.tell + Q.sweep + 50) end(q.ph === 3 ? 50 : 110);
  } else if (q.at === 2) {
    // bursts: from the cutters; in the dark from its eye
    const from = q.ph === 1 ? [0, 1, 2, 3].filter((i) => q.op >> i & 1).map((i) => on(q, tipOf(q, i, m.t))) : [on(q, AT.eye)];
    if (u >= 66 && u < 150 && (u - 66) % 12 === 0 && from.length) { const o = from[((u - 66) / 12) % from.length]; if (!near(o)) shootAt(w, { x: o[0], y: o[1], d: o[2] }, S.small, 0.016, 1.15); }
    if (u > 200) end(q.ph === 2 ? 60 : 100);
  } else if (q.at === 3) {
    // four charges of one colour, and then one of the other
    const o = on(q, AT.eye), i = [70, 92, 114, 136, 176].indexOf(u); if (i >= 0 && !near(o)) shootAt(w, { x: o[0], y: o[1], d: o[2] }, S.blue + (i < 4 ? q.k : 1 - q.k), 0.004, 1.1); if (i === 3) emit(m, F.telegraph, ...o, { a: 1 - q.k, s: 1.4 });
    if (u > 214) end(q.ph === 2 ? 60 : 90);
  } else if (q.at === 4) { if (u === 40) young(w, q.ph === 3 ? 6 : 5); if (u > 90) end(120); }
  else if (q.at === 5) {
    // two rings, one after the other: through the middle, or round them
    const o = on(q, AT.heart), D = Math.hypot(P[0] - o[0], P[1] - o[1], P[2] - o[2]);
    if ((u === 80 || u === 150) && D > 120) {
      const n = 12, off = rnd(m) * TAU, v = drift(w), t = D / 165, x = P[0] - o[0] + v[0] * t * 0.6, y = P[1] - o[1], d = P[2] - o[2] + v[2] * t * 0.6, L = Math.hypot(x, d) || 1, side = [d / L, -x / L];
      for (let i = 0; i < n; i++) { const a = off + (i / n) * TAU, r = i % 2 ? 26 : 17, c = Math.cos(a), h = Math.sin(a); m.b.push({ x: o[0] + side[0] * c * 9, y: o[1] + h * 9, d: o[2] + side[1] * c * 9, vx: (x + side[0] * c * (r - 9)) / t, vy: (y + h * (r - 9)) / t, vd: (d + side[1] * c * (r - 9)) / t, k: S.heavy, t: 0, id: ++m.ids }); }
      emit(m, F.enemyShot, ...o, { a: S.heavy, s: 2 });
    }
    if (u > 190) end(60);
  } else if (q.at === 6) {
    // lances: a line to where you will be, a moment, and it comes along it
    const k = u % 84, o = on(q, AT.jaw[Math.floor(u / 84) & 1]);
    if (k < 48) { const v = drift(w), t = 0.5, [a, e] = toYou([o[0] - v[0] * t, o[1] - v[1] * t, o[2] - v[2] * t]); q.bs = a; q.be = e; }
    if (k === 1) emit(m, F.telegraph, ...o, { a: -1, s: 1.5 });
    if (k === 74 && !near(o)) { const c = Math.cos(q.be), v = 470; m.b.push({ x: o[0], y: o[1], d: o[2], vx: Math.sin(q.bs) * c * v, vy: Math.sin(q.be) * v, vd: Math.cos(q.bs) * c * v, k: S.heavy, t: 0, id: ++m.ids }); emit(m, F.enemyShot, ...o, { a: S.heavy, s: 1.6 }); }
    if (u >= 84 * 4) end(70);
  } else end(60);
}
/** Where a lance is about to go: from where, which way; null: none. */
export const lance = (q: Sp): { o: V; a: number; e: number; near: number } | null => (q.at === 6 && q.u % 84 > 4 && q.u % 84 < 75 && q.u < 336 ? { o: on(q, AT.jaw[Math.floor(q.u / 84) & 1]), a: q.bs, e: q.be, near: (q.u % 84) / 74 } : null);
const bits = (n: number) => { let c = 0; for (; n; n >>= 1) c += n & 1; return c; };

/** The cavern holds you: its wall, and the station in the middle. You slide along both. */
function cavern(w: World) {
  const m = w.m!, s = w.ship, z = m.d - CAVE.d, R = Math.hypot(s.x, z) || 1, ox = s.x / R, oz = z / R;
  const lim = R > CAVE.fly ? CAVE.fly : R < CAVE.near ? CAVE.near : 0; if (!lim) return; const sign = R > CAVE.fly ? 1 : -1;
  s.x = ox * lim; m.d = CAVE.d + oz * lim; const v = (m.gv[0] * ox + m.gv[1] * oz) * sign; if (v > 0) { m.gv[0] -= ox * v * sign; m.gv[1] -= oz * v * sign; } if (v > 40 && m.t % 6 === 0) { emit(m, F.crash, s.x, s.y, m.d); m.shake = Math.max(m.shake, 0.3); }
}
const WATCH = 2.7, RUN = 4.6;
/** It is gone, and the station goes: you see it, pushed back; then round it, faster and faster, to the way out. True: you are there. */
export function runOut(w: World): boolean {
  const m = w.m!, s = w.ship, q = m.sp!, z = m.d - CAVE.d, R = Math.hypot(s.x, z) || 1, T = q.T / 120 - WATCH;
  if (T < 0) {
    const out = R < CAVE.fly - 50 ? 24 + 60 * clamp((230 - R) / 100, 0, 1) : 0, k = 1 - Math.exp(-DT * 2.5); m.gv[0] += ((s.x / R) * out - m.gv[0]) * k; m.gv[1] += ((z / R) * out - m.gv[1]) * k; s.x += m.gv[0] * DT; m.d += m.gv[1] * DT; s.y += (q.y * 0.5 - s.y) * (1 - Math.exp(-DT)); s.vy *= 0.97;
    const c = mid(q), l = Math.atan2(s.x - c[0], c[2] - m.d) - m.look; m.look += wrap(l) * (1 - Math.exp(-DT * 5)); m.tilt = 0; w.speed += (Math.hypot(m.gv[0], m.gv[1]) - w.speed) * k; return false;
  }
  const a = wrap(Math.atan2(s.x, z)), left = clamp(T / RUN, 0, 1), k = Math.min(1, ((30 * left * left * (1 - left) * (1 - left)) / Math.max(1e-4, 1 - left ** 3 * (left * (left * 6 - 15) + 10))) * (DT / RUN));
  const a2 = a * (1 - k), R2 = R + ((left < 0.5 ? 330 : CAVE.fly - 6) - R) * (1 - Math.exp(-DT * (left < 0.5 ? 1.4 : 2.4))), x = Math.sin(a2) * R2, d = CAVE.d + Math.cos(a2) * R2, vx = (x - s.x) / DT, vd = (d - m.d) / DT, v = Math.hypot(vx, vd);
  s.x = x; m.d = d; s.y += (0 - s.y) * (1 - Math.exp(-DT * 1.5)); s.vy *= 0.97; m.gv = [vx, vd];
  const to = v > 25 && left < 0.72 ? Math.atan2(-vx, vd) : 0; m.look += wrap(to - m.look) * (1 - Math.exp(-DT * (left < 0.72 ? 5 : 7)));
  w.speed += (clamp(v, 40, 190) - w.speed) * (1 - Math.exp(-DT * 6)); return T >= RUN;
}
/** A beam is on its way to you: for the hint, that the big shield would do. */
export const beamNear = (m: Mission) => { const q = m.sp; return !!q && (q.at === 1 || q.at === 7 || q.at === 8) && q.u > 30 && q.u < Q.tell + Q.sweep; };
void over;
export type { Enemy };
