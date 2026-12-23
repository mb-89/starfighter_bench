// queen.ts — what lies at the bottom of the mine. It is alive, it is not from here, and they had half dug it out when it woke. It is a queen:
// the young in the deep shaft are hers, and so are the quick ones. She hangs in a great tear at the end of the hall and is only partly here;
// what is still in there cannot be hurt. When you come near she folds the hall: it runs past you and past you, and she stays before you.
//   1  she reaches through: a small tear opens in the wall ahead, then a limb comes out of it across your way. Fly round it, or shoot it
//      where it is soft. So many limbs lost, and she comes out herself
//   2  it is dark, and she goes along the walls before you. A ping shows her for a few seconds; or her eyes do, when she shoots
//   3  back in her tear, wide open. She is hardly here now, shots go through her. But the room is folded round her: of two small tears before
//      her one comes out inside her, the one with the light in it. The other gives you your shots back. And when she reaches for you she is
//      here, all of her, for some seconds
//   4  her own tear shuts on her, and draws in all that is there, you as well; and lets you out in another shaft of the mine
//
// All of it lives in m.sp, numbers only (who: 2 says that it is hers, and not the engine's, digger.ts):
//   ph the part, T ticks in it; x, y, z where she is, z ahead of you; at the attack, u ticks in it, n how many so far, w ticks until the next;
//   left limbs still to lose; a the angle on the wall in the dark, ga, ta, mv, mt from where to where she goes, z0, z1; seen ticks she still
//   shows, felt what she took since she last moved, dk how dark it is; in: how far she is here (0 … 1), hot ticks that lasts; k a colour;
//   fr which of the two tears is right (0 left, 1 right), ff ticks until they change, fl ticks since the ping showed it; fo how far they are open;
//   ws, wx, wy, wr, vs, vx, vy, vr two folds running at you (0: none); bs, be a lance's line; lw, ln ticks until the next limb, how many came; went the tick she lost; gave shots not yet given back
// What starts with p is the tick before, for the picture.
import type { World } from "../world.ts";
import { MINE } from "./spurs.ts";
import { type Mission, K, S, F } from "./types.ts";
import { DT, clamp, emit, rnd, rs } from "./util.ts";
import { KINDS } from "./kinds.ts";
import { foe, shootAt } from "./foes.ts";
import { hurt } from "./player.ts";
import { lit } from "./ping.ts";
import { hatch, meet, shift, waveAt } from "./deepplay.ts";
import { BEAT, NEST } from "./deep.ts";

export type Sp = Record<string, number>;
const A = MINE.at, TAU = Math.PI * 2, wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q));
export const soft = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
/** limbs: how many she can lose; limb, dark, last: what a limb takes, she in the dark, she at the end; most, once: what she takes at one place in the dark, and in
 *  one opening at the end, before she is gone from there; gap: how far before you she stays; fold: how far
 *  before you the two tears are, wide: beside the middle, hole: how large; show: how long a ping shows her; here: how long she is all here */
export const Q = { limbs: 12, limb: 8, dark: 160, last: 270, most: 20, once: 30, gap: 205, fold: 118, wide: 27, hole: 8.4, show: 4.2 * 120, here: 5.5 * 120, reach: 470 };
/** Her places, from her middle: right, up, towards you. The light in her; her eyes. */
export const AT = { heart: [0, -4, 14], eyes: [0, 24, 25], nest: [0, -48, 20] } as const;
/** So much larger she is than her shapes are drawn. */ export const BIG = 1.3;
/** The way her great tear shuts, in ticks: she is drawn in; you are; it is black; and you are out. */
export const END = { drawn: 250, you: 420, out: 540 } as const;

/** How she lies in the hall in the dark: on the wall, at this angle. */
const wall = (a: number): [number, number] => [Math.cos(a) * 47, 3 + Math.sin(a) * 30];
/** How far her eyes are open: she shoots from there. */
export const eyes = (q: Sp) => (q.at === 2 || q.at === 3 ? soft(q.u / 50) * soft((210 - q.u) / 40) : q.at === 6 ? 0.8 : 0);
/** The limb of e: from its tear in the wall [x, y], which way it reaches, how long it is, how thick; how far it is out (0 … 1), and how far its tear is open. */
export function limbOf(e: { ax?: number; t: number; ox: number; oy: number; s: number }, t = e.t): { x: number; y: number; a: number; l: number; out: number; open: number } {
  const turn = e.s ? e.s * 0.5 * Math.sin(Math.max(0, t - 190) / 75) : 0; return { x: e.ox, y: e.oy, a: (e.ax ?? 0) + turn, l: 96, out: soft((t - 110) / 55), open: soft(t / 80) };
}
export const LIMB = { thick: 4.4, soft: 34 };

const sp = (w: World) => w.m!.sp!, own = (m: Mission) => m.e.find((e) => e.k === K.queen);
KINDS[K.limb] = { hp: Q.limb, size: 7.5, points: 4, bang: 1.3, hidden: (_w, e) => e.t < 120, move: (w, e) => { if (e.d < w.m!.d - 40) return false; const L = limbOf(e), l = LIMB.soft * L.out; e.x = L.x + Math.cos(L.a) * l; e.y = L.y + Math.sin(L.a) * l; }, died: (w, e) => {
  const q = sp(w); if (q.ph === 1) q.left--; emit(w.m!, F.boom, e.x, e.y, e.d, { s: 0.5, a: K.queen });
} };
KINDS[K.queen] = { hp: Q.dark, size: 19, points: 12, bang: 3.2, move: () => {}, hidden: (w) => { const q = sp(w); return q.ph === 2 ? q.seen <= 0 && eyes(q) < 0.5 : q.ph === 3 ? q.in < 0.5 : true; }, takes: (w, _e, amt, by) => {
  const q = sp(w), a = by === "rail" ? Math.min(34, amt * 0.6) : by === "missile" ? amt * 0.8 : q.ph === 2 && eyes(q) < 0.5 ? amt * 0.5 : amt; const left = Math.max(0, (q.ph === 2 ? Q.most : Q.once) - q.felt), b = Math.min(a, left); q.felt += b; if (q.ph === 3 && left <= b && q.hot > 40) q.hot = 40; return b;
} };
/** The tear that comes out in her. What goes in there, she takes; it takes nothing itself. The other one is not here at all, to aim at (strayed). */
KINDS[K.fold] = { hp: 1, size: Q.hole, move: () => {}, hidden: (w, e) => { const q = sp(w); return e.mi !== q.fr || q.fo < 0.6 || q.in > 0.3; }, takes: (w, _e, amt) => {
  const m = w.m!, q = sp(w), e = own(m); if (e) { const a = Math.min(amt * 0.75, Math.max(0, Q.once - q.felt)); e.hp -= a; e.hit = m.t; q.felt += a; if (q.felt >= Q.once && q.ff > 70) q.ff = 69; } return 0.03 * 0;
} };

/** She wakes: at part `from` (1 … 3), with the limbs she had left. */
export function wakeQueen(m: Mission, from: number, left: number) {
  m.sp = { who: 2, ph: 0, from, left: from > 1 ? 0 : left || Q.limbs, T: 0, x: 0, px: 0, y: 4, py: 4, z: NEST.lies + A - m.d, pz: NEST.lies + A - m.d, at: 0, u: 0, n: 0, w: 160, a: 1.57, ga: 0, ta: 0, mv: 0, mt: 1, z0: 0, z1: 0, seen: 0, felt: 0, dk: 0, pdk: 0, in: 0, pin: 0, hot: 0, k: 0, fr: 0, ff: 0, fl: 0, fo: 0, ws: 0, wx: 0, wy: 0, wr: 0, vs: 0, vx: 0, vy: 0, vr: 0, bs: 0, be: 0, went: 0, gave: 0, full: 0, free: 0, lw: 40, ln: 0 };
}
function part(w: World, ph: number) {
  const m = w.m!, q = m.sp!; Object.assign(q, { ph, T: 0, at: 0, u: 0, n: 0, w: ph === 1 ? 60 : 210, felt: 0, in: 0, hot: 0, ws: 0, vs: 0, full: ph === 3 ? 1 : 0 }); m.b = [];
  m.e = m.e.filter((e) => e.k === K.brood || (e.k === K.limb && ph === 1));
  if (ph === 2) { const e = foe(m, K.queen, q.x, q.y, m.d + q.z); e.hp = e.max = Q.dark; q.z0 = q.z; q.a = 1.57; leap(w, 200); emit(m, F.tipOpen, 0, 0, m.d, { a: 1 }); }
  if (ph === 3) { const e = foe(m, K.queen, q.x, q.y, m.d + q.z); e.hp = e.max = Q.last; q.fr = rnd(m) < 0.5 ? 0 : 1; q.ff = 1100; q.fo = 0; for (const i of [0, 1]) foe(m, K.fold, 0, 0, m.d + Q.fold, { mi: i }); }
}
/** To another place on the walls. */
function leap(w: World, ticks: number) {
  const m = w.m!, q = m.sp!; q.ga = q.a; let by = (rnd(m) < 0.5 ? -1 : 1) * (0.9 + rnd(m) * 1.6); if (Math.sin(q.a + by) < -0.55) by = -by; q.ta = q.a + by; q.mv = q.mt = ticks; q.z0 = q.z; q.z1 = 130 + rnd(m) * 105; q.felt = 0;
}
/** Where the two tears are, beside the way. */
export const foldAt = (q: Sp, i: number, t: number): [number, number] => { const a = t / 120 * 0.42; return [(i ? 1 : -1) * Q.wide + 5 * Math.sin(a * 1.7 + i * 2), 4 + 11 * Math.sin(a + i * Math.PI)]; };

/** One tick of her. */
export function queenStep(w: World) {
  const m = w.m!, q = m.sp!, live = m.mode === 0; let at = m.d - A;
  q.px = q.x; q.py = q.y; q.pz = q.z; q.pdk = q.dk; q.pin = q.in; q.T++;
  if (q.ph === 0) { q.z = NEST.lies + A - m.d; q.x += (0 - q.x) * DT; if (q.z < NEST.near && live) { q.free = m.t; m.shake = 0.9; emit(m, F.telegraph, 0, q.y, m.d + q.z, { a: -1, s: 3 }); emit(m, F.boom, 0, -10, m.d + q.z - 20, { s: 1.4, a: K.queen }); part(w, q.from); } else return; }
  // the hall runs past, again and again
  if (at > NEST.to && q.ph < 4) { shift(w, -NEST.loop); at -= NEST.loop; if (q.ws) q.ws -= NEST.loop; if (q.vs) q.vs -= NEST.loop; }
  // ── where she is ──
  const T = q.T / 120;
  if (q.ph === 2) {
    if (q.mv > 0) { q.mv--; const k = soft(1 - q.mv / q.mt); q.a = q.ga + (q.ta - q.ga) * k; q.z = q.z0 + (q.z1 - q.z0) * k; if (q.mv === 0) emit(m, F.crash, q.x, q.y, m.d + q.z); }
    const [X, Y] = wall(q.a), k = 1 - Math.exp(-DT * 4); q.x += (X - q.x) * k; q.y += (Y - q.y) * k;
  } else if (q.ph < 4) {
    const near = q.ph === 3 && q.hot > 0 ? 70 * soft(Math.min((Q.here - q.hot) / 90, q.hot / 90)) : 0, k = 1 - Math.exp(-DT * 1.6);
    q.x += (9 * Math.sin(T * 0.37) - q.x) * k; q.y += (5 + 5 * Math.sin(T * 0.51 + 1) - q.y) * k; q.z += (Q.gap - near - q.z) * (1 - Math.exp(-DT * 2.4));
  }
  q.dk = clamp(q.dk + (q.ph === 2 ? DT / 1.1 : -DT / 0.9), 0, 1);
  const e = own(m); if (e && q.ph < 4) { const h = q.ph === 3 ? AT.heart : [0, 4, 6]; e.x = q.x + h[0]; e.y = q.y + h[1]; e.d = m.d + q.z - h[2]; e.vx = (q.x - q.px) * 120; e.vy = (q.y - q.py) * 120; e.vd = w.speed - (q.z - q.pz) * -120; e.yaw = Math.PI; }
  if (q.seen > 0) q.seen--; if (q.ph === 2 && lit(m, q.x, q.y, m.d + q.z) > 0.08) q.seen = Q.show;
  if (q.ph === 3) folds(w);
  if (q.ph === 1) for (const o of m.e) if (o.k === K.limb && o.hp > 0 && m.pd < o.d && m.d >= o.d && m.inv <= 0) { // against a limb
    const L = limbOf(o), dx = w.ship.x - L.x, dy = w.ship.y - L.y, c = Math.cos(L.a), n = Math.sin(L.a), l = clamp(dx * c + dy * n, 0, L.l * L.out); if (Math.hypot(dx - c * l, dy - n * l) < LIMB.thick + 1) { hurt(m, 0.24, "crash", -1, w.ship, w.ship); m.inv = Math.max(m.inv, 70); m.shake = Math.max(m.shake, 0.8); w.ship.vx = -n * 40; w.ship.vy = c * 40; }
  }
  for (const [s, x, y, r] of [["ws", "wx", "wy", "wr"], ["vs", "vx", "vy", "vr"]]) if (q[s] && at >= q[s]) { if (live) meet(w, q[x], q[y], q[r]); q[s] = 0; }
  if (live && q.ph >= 1 && q.ph <= 3) attack(w, at);
  // ── from part to part ──
  if (q.ph === 1 && q.left <= 0) { emit(m, F.boom, q.x, q.y, m.d + q.z - 10, { s: 1.4, a: K.queen }); m.shake = 1; part(w, 2); }
  else if (q.ph === 2 && q.T > 2) {
    if (!e || e.hp <= 0) { emit(m, F.boom, q.x, q.y, m.d + q.z, { s: 1.6, a: K.queen }); m.shake = 1; part(w, 3); }
    else if (q.mv === 0 && (q.felt >= Q.most || (q.at === 0 && q.w === 40 && q.n % 2 === 0))) { if (q.felt >= Q.most) { hatch(m, 3, q.x, q.y, m.d + q.z - 10); q.seen = 0; } q.at = 0; q.w = 150; leap(w, 170); }
  } else if (q.ph === 3 && q.T > 2 && (!e || e.hp <= 0)) {
    Object.assign(q, { ph: 4, T: 0, at: 0, ws: 0, vs: 0, went: m.t, full: 0 }); m.b = []; m.r = []; for (const o of m.e) if (o.k === K.brood) emit(m, F.boom, o.x, o.y, o.d, { s: 0.6, a: K.brood }); m.e = []; m.auto = 1; m.locks = []; m.inv = 1e5; m.kills += 12;
    emit(m, F.boom, q.x, q.y, m.d + q.z - 12, { s: 5, a: K.queen }); m.shake = 1.6;
  }
  if (q.ph === 4) { // all of it is drawn in
    m.shake = Math.max(m.shake, 0.2 + 0.4 * clamp(q.T / END.you, 0, 1)); const s = w.ship, k = 1 - Math.exp(-DT * 1.2); s.x += (q.x - s.x) * k; s.y += (q.y - s.y) * k; s.vx *= 0.95; s.vy *= 0.95;
    const u = clamp((q.T - 60) / (END.you - 60), 0, 1); q.z = Q.gap * (1 - u * u * u); if (q.T % 23 === 0 && q.T < 220) emit(m, F.boom, q.x + rs(m) * 30, q.y + rs(m) * 30, m.d + q.z + rs(m) * 10, { s: 0.9 + rnd(m), a: K.queen });
  }
}
/** She is gone, and you are through: true, and you are to come out again. */
export const drawnIn = (q: Sp) => q.who === 2 && q.ph === 4 && q.T >= END.out;

function folds(w: World) {
  const m = w.m!, q = m.sp!; const want = q.hot > 0 || q.T < 170 ? 0 : q.ff < 70 ? 0 : 1; q.fo = clamp(q.fo + (want ? DT / 0.8 : -DT / 0.6), 0, 1);
  if (--q.ff <= 0) { q.ff = 1000 + Math.floor(rnd(m) * 300); if (rnd(m) < 0.65) q.fr = 1 - q.fr; q.fl = 0; q.felt = 0; }
  for (const e of m.e) if (e.k === K.fold) { const [x, y] = foldAt(q, e.mi, m.t); e.vx = (x - e.x) * 120; e.vy = (y - e.y) * 120; if (e.t < 3) { e.px = x; e.py = y; e.pd = m.d + Q.fold; e.vx = e.vy = 0; } e.x = x; e.y = y; e.d = m.d + Q.fold; e.vd = w.speed; }
  if (q.fl > 0) q.fl--; { const [x, y] = foldAt(q, q.fr, m.t); if (lit(m, x, y, m.d + Q.fold) > 0.1) q.fl = 420; }
  if (q.fo < 0.5) return;
  // the wrong one: what goes in there comes out again, at you
  const [x, y] = foldAt(q, 1 - q.fr, m.t), D = m.d + Q.fold; m.p = m.p.filter((b) => { if (b.d < D || b.d - b.vd * DT > D || Math.hypot(b.x - x, b.y - y) > Q.hole) return true; q.gave += b.dmg * 5; return false; });
  if (q.gave >= 1 && m.t % 9 === 0) { q.gave = Math.min(q.gave - 1, 3); const [X, Y] = foldAt(q, 1 - q.fr, m.t); shootAt(w, { x: X, y: Y, d: D - 2 }, S.small, 0.02, 1); }
}

const HAND = [[], [2, 3, 4, 2, 5, 3], [2, 4, 3, 6, 2, 3], [5, 6, 10, 4, 5, 3, 10, 6, 5, 10]];
function attack(w: World, at: number) {
  const m = w.m!, q = m.sp!, s = w.ship; if (q.hot > 0) { q.hot--; q.in = soft(Math.min((Q.here - q.hot) / 60, q.hot / 40)); if (q.hot === 0) { q.in = 0; q.w = 60; } } else q.in = 0;
  if (q.ph === 1 && --q.lw <= 0) { // a limb: across the way, from a side; every third one swings. They come whatever else she does
    q.ln++;
    const a = [0.2, 2.6, 4.3, 5.6, 1.5, 3.6][(q.ln * 5 + Math.floor(rnd(m) * 2)) % 6] + rs(m) * 0.2, x = Math.cos(a) * 74, y = 3 + Math.sin(a) * 55, tx = s.x * 0.45 + rs(m) * 10, ty = s.y * 0.45 + 3 + rs(m) * 8;
    foe(m, K.limb, x, y, m.d + Q.reach, { ox: x, oy: y, ax: Math.atan2(ty - y, tx - x), s: q.ln % 3 === 0 ? (rnd(m) < 0.5 ? -1 : 1) : 0, mi: q.ln % 4 }); emit(m, F.telegraph, x, y, m.d + Q.reach, { a: -1, s: 2 }); q.lw = q.left < 9 && q.ln % 2 ? 60 : 330; // (later two at a time)
  }
  if (!q.at) {
    if (q.mv > 0 || q.T < (q.ph === 1 ? 50 : 200) || q.hot > 0) return; if (--q.w > 0) return;
    q.at = HAND[q.ph][q.n % HAND[q.ph].length]; q.u = 0; q.n++; q.k = Math.floor(rnd(m) * 2);
    emit(m, F.telegraph, q.x + AT.eyes[0], q.y + AT.eyes[1], m.d + q.z - AT.eyes[2], { a: q.at === 3 ? q.k : -1, s: q.at === 10 ? 3 : 2 });
  }
  q.u++; const u = q.u, end = (wait: number) => { q.at = 0; q.u = 0; q.w = wait; }, eye = { x: q.x + AT.eyes[0], y: q.y + AT.eyes[1] * (q.ph === 2 ? 0.3 : 1), d: m.d + q.z - AT.eyes[2] }, off = q.dk > 0.5 ? 60 : 70;
  if (q.at === 2) { if (u >= 66 && u < 162 && (u - 66) % 12 === 0) shootAt(w, eye, S.small, 0.016, 1.1); if (u > 200) end(off); }
  else if (q.at === 3) { const i = [70, 92, 114, 136, 176].indexOf(u); if (i >= 0) shootAt(w, eye, S.blue + (i < 4 ? q.k : 1 - q.k), 0.004, 1.05); if (i === 3) emit(m, F.telegraph, eye.x, eye.y, eye.d, { a: 1 - q.k, s: 1.4 }); if (u > 214) end(off); }
  else if (q.at === 4) { if (u === 40) hatch(m, q.ph === 1 ? 5 : 6, q.x + AT.nest[0], q.y + AT.nest[1], m.d + q.z - AT.nest[2]); if (u > 90) end(120); }
  else if (q.at === 5) { // two folds of the hall, as in the shaft
    if (u === 30 || u === 120) { const a = rnd(m) * TAU, S = at + BEAT.see, x = clamp(s.x * 0.5 + Math.cos(a) * 26, -40, 40), y = clamp(s.y * 0.5 + 2 + Math.sin(a) * 18, -24, 30), r = 10; if (u === 30) { q.ws = S; q.wx = x; q.wy = y; q.wr = r; } else { q.vs = S; q.vx = clamp(q.wx + Math.cos(a) * 24, -40, 40); q.vy = clamp(q.wy + Math.sin(a) * 18, -24, 30); q.vr = r; } emit(m, F.telegraph, x, y, A + waveAt(S, at), { a: -1, s: 1.6 }); }
    if (u > 480) end(40);
  } else if (q.at === 6) { // lances: a line to where you will be, a moment, and it comes along it
    const k = u % 84, X = s.x + s.vx * 0.5, Y = s.y + s.vy * 0.5; if (k < 48) { q.bs = X; q.be = Y; } if (k === 1) emit(m, F.telegraph, eye.x, eye.y, eye.d, { a: -1, s: 1.5 });
    if (k === 74) { const v = 430, t = (eye.d - m.d) / v; m.b.push({ x: eye.x, y: eye.y, d: eye.d, vx: (q.bs - eye.x) / t, vy: (q.be - eye.y) / t, vd: w.speed - v, k: S.heavy, t: 0, id: ++m.ids }); emit(m, F.enemyShot, eye.x, eye.y, eye.d, { a: S.heavy, s: 1.6 }); }
    if (u >= 84 * 4) end(60);
  } else if (q.at === 10) { if (u === 1) { q.hot = Q.here; q.felt = 0; } if (u === 200 || u === 420) hatch(m, 3, q.x, q.y + AT.nest[1], m.d + q.z - 14); if (u > 60 && q.hot <= 0) end(40); }
  else end(60);
}
/** Where a lance is about to go: from where to where (beside the way), and how soon (0 … 1); null: none. */
export const lance = (q: Sp): { x: number; y: number; near: number } | null => (q.at === 6 && q.u % 84 > 4 && q.u % 84 < 75 && q.u < 336 ? { x: q.bs, y: q.be, near: (q.u % 84) / 74 } : null);
