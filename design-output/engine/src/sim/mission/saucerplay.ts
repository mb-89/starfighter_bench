// saucerplay.ts — the saucer's way as it is played: the relays, the gate, the hangar, the fight, the jump. Numbers: saucer.ts.
//
// The saucer is no enemy of the list: it cannot be shot down. It is a body with a place beside the rail, ahead of you, and a way it
// lies, kept in Mission.sp; what can be shot are its ten turrets (kind 41), five on each side, that sit on it and turn with it. A gun
// sees you, and you it, only when its side of the disc looks at you: so the ship rolls to bring its guns to bear, and gives them to you.
import type { World } from "../world.ts";
import { K, S, F, type Enemy, type Mission } from "./types.ts";
import { DT, clamp, emit, rnd } from "./util.ts";
import { SAUCER } from "./spurs.ts";
import { BEND2, frameAt, lookAt, rail3 } from "./rail.ts";
import { BERTH, DOCK, FALL, FALLS, OPENS, SPLIT, gateOpen } from "./saucer.ts";
import { KINDS } from "./kinds.ts";
import { foe, shootAt, wave } from "./foes.ts";
import { bump, hurt } from "./player.ts";
import { mark } from "./index.ts";
import { BLOW } from "./descent.ts";

const A = SAUCER.at, TAU = Math.PI * 2;
export const TURRET = 41;
/** What it is doing: lying in the dock and leaving it; the fight; every gun is gone, it makes ready; it has jumped. */
export const PH = { dock: 0, fight: 1, flee: 2, gone: 3 } as const;
/** Its size: the disc's radius, half its height at the rim and in the middle. */
export const DISC = { r: 90, rim: 9, mid: 24 };
/** Its guns, on the body (x right, y up, z aft): as saucer.js has them, GUNS. The gun's middle is a little over its barbette. */
export const GUNS: [number, number, number][] = [1, -1].flatMap((up) => Array.from({ length: 5 }, (_, i): [number, number, number] => { const a = ((36 + i * 72) / 360) * TAU; return [Math.sin(a) * 57, up > 0 ? 23.4 : -21.4, -Math.cos(a) * 57]; }));

/** On the body → beside the rail where its middle is: right, up, aft. Turned about its own axis (a), then tipped (p: its upper side towards you), then rolled (r, to the left). */
export function lying(v: readonly number[], p: number, r: number, a: number, o: number[]): number[] {
  const x = v[0] * Math.cos(a) + v[2] * Math.sin(a), z = -v[0] * Math.sin(a) + v[2] * Math.cos(a), y = v[1] * Math.cos(p) - z * Math.sin(p); o[2] = v[1] * Math.sin(p) + z * Math.cos(p);
  o[0] = x * Math.cos(r) - y * Math.sin(r); o[1] = x * Math.sin(r) + y * Math.cos(r); return o;
}
const o = [0, 0, 0];
/** Something on the body → x, y, d. */
function on(sp: Record<string, number>, v: readonly number[]): [number, number, number] {
  lying(v, sp.p, sp.r, sp.a, o); const f = frameAt(sp.d), c = Math.cos(f.h), s = Math.sin(f.h), X = sp.x + o[0], q = rail3(f.x + X * c + o[2] * s, f.z - X * s + o[2] * c, sp.d - o[2]); return [q[0], sp.y + o[1], q[1]];
}

// ── the attack of the ring: it is run up, the ship stands on its edge, and a sheet of plasma leaves the slot all round, flat as a blade ──
/** Seconds: the ship puts its edge on you and follows; it holds still; the sheet; over. Half as thick as the sheet kills. */
export const SHEET = { aim: 1.9, hold: 2.75, fire: 3.7, end: 4.6, half: 3.4, reach: 430 };
/** From a place beside the rail where the saucer is to your ship: right, up, aft, as the saucer's own frame lies. */
function toYou(w: World, x: number, y: number, d: number, you: { x: number; y: number } = w.ship): [number, number, number] {
  const m = w.m!, h = frameAt(m.sp!.d).h, a = frameAt(d), b = frameAt(m.d), c = Math.cos(h), s = Math.sin(h), wx = b.x + you.x * Math.cos(b.h) - a.x - x * Math.cos(a.h), wz = b.z - you.x * Math.sin(b.h) - a.z + x * Math.sin(a.h);
  return [wx * c - wz * s, you.y - y, wx * s + wz * c];
}
/** How far you are from the plane of the disc. */
export function offPlane(w: World): number { const sp = w.m!.sp!, q = toYou(w, sp.x, sp.y, sp.d); lying([0, 1, 0], sp.p, sp.r, 0, o); return q[0] * o[0] + q[1] * o[1] + q[2] * o[2]; }
/** The sheet is coming or there: 0 no, 1 it is aimed, 2 it burns. */
export const sheet = (m: Mission): 0 | 1 | 2 => { const sp = m.sp; if (m.route !== 2 || !sp || sp.ph !== PH.fight || !sp.edge || m.mode === 1) return 0; const T = sp.t / 120; return T > SHEET.end || T < 0.7 ? 0 : T >= SHEET.hold && T < SHEET.fire ? 2 : T < SHEET.fire ? 1 : 0; };

// ── how it flies while you fight it. Each turn shows one side (g: 1 the upper, −1 the lower); [x, y, how far ahead, p, r] ──
type Pose = [number, number, number, number, number];
const TURNS: { sec: number; at: (u: number, g: number, k: number, w: World) => Pose }[] = [
  /* 0 it climbs away before you: the whole side lies open */ { sec: 10, at: (u, g, k) => [24 * k * Math.sin(u * 0.7), -8 * g, 178, 1.0 * g, 0.42 * k * Math.sin(u * 0.9)] },
  /* 1 close under you, or over you */ { sec: 11, at: (u, g, k) => { const c = 0.5 - 0.5 * Math.cos((u / 11) * TAU); return [16 * k * Math.sin(u * 0.5), -g * (14 + 50 * c), 178 - 92 * c, g * (0.95 - 0.42 * c), 0.25 * k * Math.sin(u * 0.8)]; } },
  /* 2 beside you, on its edge like a wheel */ { sec: 10, at: (u, g, k) => [k * (62 + 8 * Math.sin(u * 0.8)), 10 * Math.sin(u * 0.6), 150, 0.55 * g, k * g * 0.95] },
];
/** Which turn comes when; 9: the sheet. */
const ORDER = [0, 1, 9, 2, 0, 9, 1, 2, 9];
/** How the disc stands for the sheet, in turn: flat (up or down out of it), leaning, nearly upright (to the side). */
const EDGE = [0.08, 0.75, -0.7, 1.35, -0.15, -1.3];

const side = (g: number, m: Mission) => m.e.filter((e) => e.k === TURRET && e.hp > 0 && (GUNS[e.mi][1] > 0 ? 1 : -1) === g).length;
function next(m: Mission) {
  const sp = m.sp!, now = ORDER[sp.n % ORDER.length]; sp.n++; sp.t = 0; sp.edge = now === 9 ? 1 : 0;
  if (now === 9) { sp.lean = EDGE[sp.es++ % EDGE.length]; return; }
  // the other side from last time, if there is a gun left on it
  sp.mv = now; sp.k = -sp.k; const g = -sp.g; sp.g = side(g, m) ? g : side(-g, m) ? -g : g;
}

/** The gun looks at you, and you at it. */
export function faces(w: World, e: Enemy): boolean {
  const m = w.m!, sp = m.sp; if (!sp || sp.ph !== PH.fight) return false; lying([0, GUNS[e.mi][1] > 0 ? 1 : -1, 0], sp.p, sp.r, sp.a, o); const [X, Y, Z] = toYou(w, e.x, e.y, e.d);
  return (X * o[0] + Y * o[1] + Z * o[2]) / (Math.hypot(X, Y, Z) || 1) > 0.13;
}
/** A turret: it sits on the ship. While it sees you it aims, glows, fires, waits; only two of them at a time. */
function gun(w: World, e: Enemy, live: boolean) {
  const m = w.m!, sp = m.sp; if (!sp || m.route !== 2) return false;
  const [x, y, d] = on(sp, GUNS[e.mi]); e.vx = (x - e.x) / DT; e.vy = (y - e.y) / DT; e.vd = (d - e.d) / DT; e.x = x; e.y = y; e.d = d;
  if (!live || m.mode === 1 || sp.ph !== PH.fight || sp.edge || !faces(w, e) || d - m.d < 60) { e.s = e.n = 0; e.cd = Math.max(e.cd, 70); return; }
  if (e.n > 0) { if (--e.cd > 0) return; e.n--; e.shot = m.t; shootAt(w, e, e.pol >= 0 ? S.blue + e.pol : S.heavy, 0.018, 1.1); e.cd = e.n ? 22 : 150 + Math.floor(rnd(m) * 130); return; }
  if (e.s > 0) { if (--e.s === 0) { e.n = e.pol >= 0 ? 1 : 3; e.cd = 1; } return; }
  if (--e.cd > 0) return;
  if (m.e.filter((q) => q.k === TURRET && (q.s > 0 || q.n > 0)).length >= 3) { e.cd = 20 + Math.floor(rnd(m) * 40); return; }
  e.s = 62; emit(m, F.telegraph, e.x, e.y, e.d, { a: e.pol, s: e.pol >= 0 ? 1.4 : 1 });
}
KINDS[TURRET] = { hp: 5, size: 6, points: 5, bang: 1.5, move: gun, hidden: (w, e) => !faces(w, e), died(w, e) {
  // its salvage, as any large one's
  const m = w.m!; if (m.dr.length < 6) m.dr.push({ x: w.ship.x, y: w.ship.y + 0.6, d: m.d, vx: 0, vy: 24, vd: w.speed, t: 0, tx: e.x, ty: e.y, td: e.d, back: 0, pay: [...m.pw], big: 1 });
} };

/** You are there, or there again: `cp` is the checkpoint. */
export function saucerBegin(w: World, cp: number): void {
  const m = w.m!, was = m.sp?.gate ?? -9999, again = m.mode === 0;
  const sp: Record<string, number> = m.sp = { ph: PH.dock, gate: was, T: 0, t: 0, n: 0, es: 0, mv: 0, k: 1, g: 1, edge: 0, lean: 0, ax: 0, ay: 0, x: 0, y: BERTH.y, d: A + BERTH.s, vx: 0, vy: 0, vd: 0, p: 0, r: 0, a: 0, vp: 0, vr: 0, w: 0.25, q: 0, esc: 0, fire: 0, jd: 0, jt: -1, bang: 0 };
  if (cp === 20) {
    // again from where the ways part: still flying from the fire, all power in the drives, and the gate stands open
    if (again) { m.mode = 3; m.mt = 0; m.zone = 0; m.pw = [1, 0, 0]; m.fire = m.d - 330; w.speed = 172; }
  } else { sp.ph = PH.fight; sp.d = m.d + 225; sp.y = 6; sp.p = 0.15; sp.vd = 0; sp.T = 9999; sp.bang = 1; next(m); if (cp >= 22) { sp.n = 4; sp.g = 1; next(m); } }
  for (const [i, v] of GUNS.entries()) if (cp < 22 || v[1] < 0) { const [x, y, d] = on(sp, v); foe(m, TURRET, x, y, d, { mi: i, pol: [0, -1, 1, -1, 0][i % 5], cd: 160 + i * 47 }); }
  keep(sp);
}
/** What the picture needs from the tick before. */
const KEEP = ["x", "y", "d", "p", "r", "a", "q"] as const;
function keep(sp: Record<string, number>) { for (const k of KEEP) sp[`_${k}`] = sp[k]; }

/** Every tick on the main way: the gate, when all the relays are gone. It opens while you come, and as nothing is in the way any more
 *  you go on looking straight ahead there, not into the bend. */
export function relayStep(w: World): void {
  const m = w.m!; if (m.mode !== 3 || !gateOpen(m) || m.d < BEND2 - OPENS.at - 20) return;
  m.sp ??= {}; if (!m.sp.gate && m.d > BEND2 - OPENS.at) { m.sp.gate = m.t; m.shake = Math.max(m.shake, 0.4); emit(m, F.crash, 0, 0, BEND2 + DOCK.gate); }
  if (m.d < BEND2) { m.veer = -lookAt(m.d); m.look = 0; }
}

/** The dock: where the ship is, seconds after you went through where the ways part. It is let go, rises off its cradle, and slides out aft, faster and faster. */
export function leaving(T: number): [number, number, number] {
  const u = clamp((T - 0.2) / 2.6, 0, 1), t = Math.max(0, T - 1.7), fast = 130 / BERTH.push; return [0, BERTH.y + (BERTH.y * -1 + 10) * u * u * (3 - 2 * u), BERTH.s + (t < fast ? (BERTH.push * t * t) / 2 : (BERTH.push * fast * fast) / 2 + 130 * (t - fast))];
}
/** What goes off in the hangar as you fly through: you are so far; then there: side, height, ahead of you, how large. */
const BANGS: [number, number, number, number, number][] = [[395, 0, 128, 60, 1.6], [430, 150, -60, 190, 3], [480, -165, 20, 230, 2.6], [520, 120, 150, 260, 3.4], [560, -150, -90, 200, 3], [600, 170, 60, 240, 2.8], [650, -120, 140, 250, 3.6], [690, 160, -90, 210, 3.2], [740, -170, 40, 220, 3.4], [790, 90, 160, 190, 3], [830, -150, -80, 200, 4], [880, 175, 50, 170, 3.6], [930, -175, 90, 140, 3.6], [975, 140, -100, 90, 3.2]];

/** Every tick on the saucer's way, whatever the mode. At its end: win(). */
export function saucerStep(w: World, win: () => void): void {
  const m = w.m!, sp = m.sp!, s = m.d - A, ship = w.ship; if (m.mode === 4 && sp.ph !== PH.gone) return; keep(sp); sp.T += DT; sp.t++; const T = sp.t / 120;

  // ── the hangar ──
  if (m.mode === 3 && s > DOCK.gate + 40) { m.mode = 0; m.next = Math.max(m.next, 0); } // the gate is behind you: the drives need not be torn open any longer
  if (sp.ph === PH.dock || s < DOCK.to + 200) {
    if (m.mode === 0 && s < DOCK.to + 30) { // the fire comes through the gate after you, and as it has more room it is slower
      m.fire = Math.max(m.fire + (s > DOCK.from ? 84 : 118) * DT, m.d - 330); m.shake = Math.max(m.shake, 0.14 + 0.36 * clamp(1 - (m.d - m.fire) / 240, 0, 1)); if (m.fire > m.d - 9 && s < DOCK.to - 20) m.hull = 0;
    }
    if (m.mode !== 1) for (const [i, q] of BANGS.entries()) if (i === sp.fire && s > q[0]) { sp.fire++; emit(m, F.bigBoom, q[1], q[2], m.d + q[3], { s: q[4], a: 0 }); }
    for (const [i, f] of FALLS.entries()) { const k = `f${i}`; if (!sp[k] && s > f.s - f.at) { sp[k] = m.t; for (const x of [-1, 1]) emit(m, F.bigBoom, x * 160, f.from, A + f.s, { s: 1.8, a: 0 }); } else if (sp[k] && m.t - sp[k] === Math.round(FALL * 120)) { m.shake = Math.max(m.shake, 0.5); emit(m, F.crash, 0, f.to, A + f.s); for (const x of [-1, 1]) emit(m, F.boom, x * 170, f.to, A + f.s, { s: 1.6 }); } }
    if (!sp.bang && s > DOCK.to + 90) { sp.bang = 1; m.fire = -1e6; for (const [x, y, d, k] of [[0, 10, -40, 9], [-90, 60, -10, 5], [100, -40, -10, 5]]) emit(m, F.bigBoom, x, y, A + DOCK.to + d, { s: k, a: 0 }); m.shake = 1.2; } // the hangar goes behind you
  }
  // and the carrier with it, a little later, beside you
  if (!m.out && m.mode !== 1 && s > SPLIT - BLOW * 60) m.out = m.t;
  if (m.out && m.t === m.out + Math.round(BLOW * 120)) { emit(m, F.giant, 0, 0, m.d); m.shake = Math.max(m.shake, 0.6); }

  // ── the saucer ──
  sp.q = (sp.q + sp.w * DT) % TAU; // its ring
  if (sp.ph === PH.dock) {
    const p = leaving(sp.T), v = leaving(sp.T + DT); sp.x = 0; sp.y = p[1]; sp.d = Math.max(A + p[2], m.d + 130); sp.vd = (v[2] - p[2]) / DT - w.speed; sp.p = 0.05 * Math.sin(sp.T * 2) * clamp(sp.T, 0, 1); sp.w += (1.2 - sp.w) * DT;
    if (s > DOCK.to + 40 && sp.d > A + DOCK.to + 160) { sp.ph = PH.fight; next(m); }
  } else if (sp.ph === PH.fight) {
    const left = side(1, m) + side(-1, m); if (m.cp < 22 && left <= 5 && m.mode === 0) mark(m, 22);
    let to: Pose, kp = 2.6, cp = 3.1; const tr = TURNS[sp.mv];
    if (sp.edge) { // on its edge: the plane of the disc goes through you, until it holds still
      if (T < SHEET.aim) { sp.ax = ship.x; sp.ay = ship.y; } const f = toYou(w, sp.x, sp.y, sp.d, { x: sp.ax, y: sp.ay }), lean = sp.r, tip = Math.atan2(Math.sin(lean) * f[0] - Math.cos(lean) * f[1], f[2]);
      to = [0, 4, 172, tip, sp.lean]; kp = 26; cp = 9.5;
      sp.w += ((T < SHEET.fire ? 11 : 1) - sp.w) * DT * 1.8;
      if (T > 0.65 && T - DT <= 0.65) emit(m, F.telegraph, sp.x, sp.y, sp.d, { s: 3, a: 1 });
      if (T >= SHEET.hold && T - DT < SHEET.hold) { sp.hit = 0; m.shake = Math.max(m.shake, 0.45); emit(m, F.overload, sp.x, sp.y, sp.d, { a: 2 }); }
      if (sheet(m) === 2 && T > SHEET.hold + 0.16 && !sp.hit && m.mode === 0 && Math.abs(offPlane(w)) < SHEET.half) { sp.hit = 1; if (hurt(m, 0.42, "ray", -1, ship, ship) === "hit") { lying([0, 1, 0], sp.p, sp.r, 0, o); const k = offPlane(w) > 0 ? -1 : 1; ship.vx += o[0] * k * 34; ship.vy += o[1] * k * 34; } }
      if (T > SHEET.end) next(m);
    } else {
      to = tr.at(T, sp.g, sp.k, w); sp.w += (0.9 - sp.w) * DT; sp.a += (0.13 + 0.05 * sp.k) * DT;
      if (T > tr.sec || (T > 1.5 && !side(sp.g, m))) next(m);
    }
    fly(w, to, kp, cp);
    // now and then it launches a few of its own
    if (m.mode === 0 && !sp.edge && T > 2.2 && T - DT <= 2.2 && m.e.filter((e) => e.k < 2).length < 4) { const n = sp.esc++; if (n % 2 === 0) wave(w, K.interceptor, 2 + (n > 1 ? 1 : 0), n % 4 ? 4 : 3, { from: [sp.x, sp.y, sp.d], gap: 0.5 }); else wave(w, K.swarmer, 5, 7, { from: [sp.x, sp.y, sp.d], gap: 0.22, dx: 4, dy: 3 }); }
    if (!left) { sp.ph = PH.flee; sp.t = 0; m.b = []; m.shake = Math.max(m.shake, 0.5); }
  } else if (sp.ph === PH.flee) {
    // every gun is gone: it lies straight, its keel ahead, the ring runs up; then it cuts space open before it, and is through
    const home = Math.round(sp.a / TAU) * TAU; sp.a += (home - sp.a) * (1 - Math.exp(-DT * 1.7)); sp.w += ((T < 1 ? 3 : 26) - sp.w) * DT * 0.9;
    if (T < JUMP.cut + 1.05) fly(w, [0, 4, 235, 0.2, 0], 2.6, 3.1);
    if (sp.jt < 0 && T > JUMP.cut) { sp.jt = m.t; sp.jd = Math.round((sp.d + JUMP.ahead) * 100) / 100; emit(m, F.railCharge, sp.x, sp.y, sp.d); }
    if (T % 0.7 < DT && T < 2.6) { const v = GUNS[Math.floor(T / 0.7) * 3 % 10], p = on(sp, v); emit(m, F.boom, p[0], p[1], p[2], { s: 1.3, vd: w.speed }); }
    if (T > JUMP.cut + JUMP.go) { sp.ph = PH.gone; sp.t = 0; m.shake = Math.max(m.shake, 0.5); emit(m, F.breach, 0, 0, sp.jd, { s: 0 }); m.e = m.e.filter((e) => e.k !== TURRET && e.k > 1); m.b = []; }
  } else if (m.mode === 0) {
    // the tear it left stays open for a breath: your ship is drawn after it
    w.speed = Math.max(w.speed, Math.min(270, 60 + T * 190)); ship.vx -= ship.x * 2.2 * DT; ship.vy -= (ship.y - 4) * 2.2 * DT; m.inv = Math.max(m.inv, 30); if (m.d >= sp.jd) win();
  }
  if (sp.ph === PH.fight || sp.ph === PH.flee) stop(w);
}
/** The jump, in seconds: every gun gone → the cut; the cut → it goes; and how it does. ahead: where the tear opens, before its middle. */
export const JUMP = { cut: 3.6, open: 0.75, go: 1.5, ahead: 175, R: 74 };

/** A heavy ship: it is drawn to where it wants to be, and to how it wants to lie, and never overshoots. */
function fly(w: World, to: Pose, kp: number, cp: number) {
  const m = w.m!, sp = m.sp!; sp.vx += ((to[0] - sp.x) * 2 - sp.vx * 2.9) * DT; sp.vy += ((to[1] - sp.y) * 2 - sp.vy * 2.9) * DT; sp.vd += ((m.d + to[2] - sp.d) * 1.6 - sp.vd * 2.6) * DT; // (vd: against you)
  sp.x += sp.vx * DT; sp.y += sp.vy * DT; sp.d += (w.speed + sp.vd) * DT;
  sp.vp += ((to[3] - sp.p) * kp - sp.vp * cp) * DT; sp.vr += ((to[4] - sp.r) * kp - sp.vr * cp) * DT; sp.p += sp.vp * DT; sp.r += sp.vr * DT;
}
/** Its hull stops what hits it: rounds throw sparks off the armour. And you do not fly through it. */
function stop(w: World) {
  const m = w.m!, sp = m.sp!, f = frameAt(sp.d, F0), inv = (x: number, y: number, d: number): boolean => {
    if (Math.abs(d - sp.d) > DISC.r + 8) return false; const g = frameAt(d, F1), wx = g.x + x * Math.cos(g.h) - f.x, wz = g.z - x * Math.sin(g.h) - f.z, X = wx * Math.cos(f.h) - wz * Math.sin(f.h) - sp.x, Z = wx * Math.sin(f.h) + wz * Math.cos(f.h), Y = y - sp.y;
    // back out of its roll and its tip: then only how high over the disc, and how far from its axis
    const y1 = -X * Math.sin(sp.r) + Y * Math.cos(sp.r), x1 = X * Math.cos(sp.r) + Y * Math.sin(sp.r), h = y1 * Math.cos(sp.p) + Z * Math.sin(sp.p), z1 = -y1 * Math.sin(sp.p) + Z * Math.cos(sp.p), R = Math.hypot(x1, z1);
    return R < DISC.r && Math.abs(h) < DISC.rim + (DISC.mid - DISC.rim) * (1 - R / DISC.r);
  };
  m.p = m.p.filter((b) => { if (!inv(b.x, b.y, b.d)) return true; if (m.t % 3 === 0) emit(m, F.spark, b.x, b.y, b.d, { vd: w.speed + sp.vd, a: 1 }); return false; });
  if (m.mode === 0 && m.inv <= 0 && inv(w.ship.x, w.ship.y, m.d)) { bump(m, 0.3, w.ship, w.ship); w.ship.vy = (w.ship.y > sp.y ? 1 : -1) * 55; m.inv = 60; }
}
const F0 = { x: 0, z: 0, h: 0 }, F1 = { x: 0, z: 0, h: 0 };
