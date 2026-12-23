// boss.ts — the reactor. You fly freely in its chamber (player.ts, room.ts): the stick turns you, and you go where you point.
// The core hangs in the middle in two rings, one inside the other as in a gyroscope, and each ring throws a sheet of plasma
// outwards from its own rim, all the way to the wall, and takes it along as it tumbles. Only the big shield gets through a
// sheet; they do not reach into the arms.
//   1  a shield lies round the core, fed by pylons in four side chambers, each on a way of its own (room.ts). One sheet; guns by
//      the ways in
//   2  all four are gone, the shield falls. The second sheet, and fighters. Only the weapons with all the power harm the core,
//      and with all the power in the weapons you are a turret: the drives are off, and the sheets come to you
//   3  the armour round the core is gone: faster, and it spits rings
//   4  it goes up; the ship runs round it to the far gate by itself
import type { World } from "../world.ts";
import { type Mission, K, S, F, USED } from "./types.ts";
import { DT, clamp, emit, rnd } from "./util.ts";
import { closeTip, over, tipped } from "./energy.ts";
import { CORE, TUNNEL_END } from "./level1.ts";
import { ARMS, HEART, MAIN, alive, armOf, at, confine, place } from "./room.ts";
import { foe } from "./foes.ts";
import { hurt } from "./player.ts";
import { drift, seen } from "./see.ts";

/** core: what it takes; at three the last part begins. cell: what the shield pylons of one hall take together. rim: where each ring's sheet begins.
 *  shield: how large the shield round the core is. early: how long before a sheet is on you that you are told. */
export const B = { core: 800, three: 390, cell: 23, rim: [93, 72], shield: 68, early: 1.6, spin: [0.12, 0.16, 0.21] };
type V = [number, number, number];
const unit = (az: number, el: number): V => [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
/** Which way the two sheets face (x, y, d): 0 the outer ring's, 1 the inner's. The inner ring hangs in the outer one, about
 *  square to it: they never close on each other further than some 45°. */
export const sheets = (q: number): [V, V] => [unit(q, 0.34 * Math.sin(q * 1.7)), unit(q + 1.571 + 0.62 * Math.sin(q * 1.13 + 0.6), 0.42 * Math.sin(q * 2.3 + 1))];
const rate = (m: Mission) => B.spin[clamp(m.boss.phase, 1, 3) - 1];
/** How far each sheet has grown out of its ring, 0…1; it burns when it has reached the wall. */
export function grown(m: Mission, a = 1): [number, number] {
  const b = m.boss, t = clamp((b.t - 1 + a) / 110, 0, 1), e = t * t * (3 - 2 * t);
  return b.phase === 1 ? [e, 0] : b.phase === 2 ? [1, e] : b.phase === 3 ? [1, 1] : b.phase === 4 ? [1 - e, 1 - e] : [0, 0];
}
/** The sheet that is on you next: which, in how many seconds, and where it is best seen from where you fly. */
export function nextSheet(w: World): { i: number; t: number; at: V } | null {
  const m = w.m!, s = w.ship, g = grown(m); if (!m.arena || m.mode !== 2 || m.arm >= 0) return null;
  const v = drift(w), h = 0.05, p: V = [s.x, s.y, m.d - CORE], q: V = [p[0] + v[0] * h, p[1] + v[1] * h, p[2] + v[2] * h], now = sheets(m.boss.ray), then = sheets(m.boss.ray + rate(m) * h);
  let best: { i: number; t: number; at: V } | null = null;
  for (let i = 0; i < 2; i++) {
    if (g[i] < 0.99) continue;
    const n = now[i], a = n[0] * p[0] + n[1] * p[1] + n[2] * p[2], b = then[i][0] * q[0] + then[i][1] * q[1] + then[i][2] * q[2], t = Math.abs(a) < 3 ? 0 : a * b < 0 ? 0 : Math.abs(b) < Math.abs(a) ? (Math.abs(a) / (Math.abs(a) - Math.abs(b))) * h : 99;
    if (best && best.t <= t) continue;
    // ahead of you, if you fly into it; else its nearest place, a little ahead
    const f: V = [-Math.sin(m.look), 0, Math.cos(m.look)], nf = n[0] * f[0] + n[2] * f[2], k = -a / (nf || 1e-9), far = k > 0 && k < 200 ? k : 0;
    const at: V = far ? [p[0] + f[0] * far, p[1], p[2] + f[2] * far] : [p[0] - n[0] * a + f[0] * 45, p[1] - n[1] * a, p[2] - n[2] * a + f[2] * 45];
    best = { i, t, at: [at[0], at[1], CORE + at[2]] };
  }
  return best;
}
export const rayIn = (w: World) => nextSheet(w)?.t ?? 99;
export const rayNear = (w: World) => rayIn(w) < B.early;
/** The core is before your guns, and nothing is about to sweep over you. */
export const coreOpen = (w: World) => { const m = w.m!; if (m.mode !== 2 || !m.arena || m.arm >= 0 || m.boss.phase < 2 || m.boss.phase > 3) return false; const P = seen(w, 0, 0, CORE); return P[2] > 40 && P[2] < 600 && Math.abs(P[0]) < P[2] * 0.7; };

/** Into free flight, or back onto the rail. The picture stays where it is: only what is counted changes. */
export function loose(w: World, on: boolean) {
  const m = w.m!, s = w.ship, c = w.cam; if (!!m.arena === on) return;
  m.arena = on ? 1 : 0; const k = on ? -1 : 1; c.x += k * s.x; c.px += k * s.px;
  m.gv = [0, w.speed]; m.wy = 0; m.wall = 0; m.arm = -1; m.push = [0, 0]; if (!on) { m.look = m.plook = 0; m.auto = 0; }
}
/** On the ledges round the wall: which way (degrees from ahead, to the right), and on which ledge. */
const LEDGES = [131.4, 1.4, -132.6], GUNS: [number, number][] = [[50, 1], [90, 0], [130, 1], [-130, 1], [-90, 0], [-50, 1]];
const onWall = (m: Mission, a: number, l: number, cd: number, pol = -1) => { const q = (a * Math.PI) / 180, r = MAIN.r - 12; foe(m, K.turret, Math.sin(q) * r, LEDGES[l], CORE + Math.cos(q) * r, { mi: 0, cd, pol }); };
/** What stands in the side chambers that still feed the shield: the pylons, the guns in the hall, and two more by the way in. */
function furnish(m: Mission) {
  ARMS.forEach((A, i) => {
    if (!alive(m, i) || m.e.some((e) => e.k === K.cell && armOf(e) === i)) return;
    A.cells.forEach(([q, off, up], j) => { const [x, y, z] = place(i, q, off, up), hp = B.cell / A.cells.length; foe(m, K.cell, x, y, CORE + z, { path: 10 + i, mi: j, hp, max: hp }); });
    for (const [q, off, up] of A.guns) { const [x, y, z] = place(i, q, off, -up * (at(i, q).t - 0.6)); foe(m, K.turret, x, y, CORE + z, { mi: up > 0 ? 0 : 1, cd: 150, pol: -1, path: 10 + i }); }
    const a = Math.round((Math.atan2(A.x[0], A.z[0]) * 180) / Math.PI), l = A.y[0] > 40 ? 0 : A.y[0] > -40 ? 1 : 2; for (const k of [-1, 1]) onWall(m, a + k * 10, l, 420 + i * 90 + k * 40);
  });
}
export function startBoss(w: World, phase: number) {
  const m = w.m!;
  m.mode = 2; m.mt = 0;
  m.boss.phase = 0; m.boss.t = 0; m.boss.open = m.boss.popen = phase > 2 ? 1 : 0;
  m.boss.beam = Math.max(1, phase); // the phase to start at, kept here until the entry is over
  m.e = []; m.b = [];
}
function begin(w: World, phase: number) {
  const m = w.m!, b = m.boss;
  b.phase = phase; b.t = 0; b.beam = 0;
  if (!m.e.some((e) => e.k === K.core)) foe(m, K.core, 0, 0, CORE);
  const core = m.e.find((e) => e.k === K.core)!;
  core.max = B.core; core.hp = Math.min(core.hp, phase > 2 ? B.three : B.core);
  if (phase === 1) furnish(m); else b.cells = 0;
  if (phase > 1 && m.e.filter((e) => e.k === K.turret).length < 3) GUNS.forEach(([a, l], i) => onWall(m, a, l, 260 + i * 130, i === 2 ? 0 : i === 5 ? 1 : -1));
}
/** Fighters: out of the wall on the far side from you. */
function send(w: World, n: number) {
  const m = w.m!, a = Math.atan2(-w.ship.x, CORE - m.d);
  for (let i = 0; i < n; i++) { const q = a + (i - (n - 1) / 2) * 0.35; const r = MAIN.fly - 40, e = foe(m, K.interceptor, Math.sin(q) * r, -20 + i * 18, CORE + Math.cos(q) * r, { yaw: Math.atan2(Math.sin(q), -Math.cos(q)), cd: 200 + i * 90 }); emit(m, F.telegraph, e.x, e.y, e.d, { a: -1, s: 2 }); }
}

export function bossStep(w: World) {
  const m = w.m!, b = m.boss, s = w.ship;
  b.t++; b.pa = b.a; b.popen = b.open;
  const T = b.t / 120;
  if (!m.arena && b.phase < 4 && m.d > TUNNEL_END + 14) loose(w, true);
  if (b.phase === 0 && T > 2.4 && m.arena) begin(w, b.beam || 1);
  const core = m.e.find((e) => e.k === K.core);

  if (m.arena && !m.auto) confine(w);
  if (!core) return;
  core.x = 0; core.y = 0; core.d = CORE; core.vx = core.vy = core.vd = 0;
  b.pray = b.ray;
  if (b.phase >= 1 && b.phase <= 3) {
    const was = sheets(b.ray); b.ray += rate(m) * DT; const now = sheets(b.ray), g = grown(m), v = drift(w);
    if (b.beam > 0) b.beam--;
    const p: V = [s.x, s.y, m.d - CORE], q: V = [p[0] - v[0] * DT, p[1] - v[1] * DT, p[2] - v[2] * DT], at = (n: V, c: V) => n[0] * c[0] + n[1] * c[1] + n[2] * c[2];
    for (let i = 0; i < 2; i++) if (m.arena && m.arm < 0 && g[i] > 0.98 && b.beam === 0 && m.mode === 2 && at(was[i], q) * at(now[i], p) <= 0) { b.beam = 60; if (over(m, 1)) m.inv = 0; hurt(m, 0.4, "ray", -1, s, s); }
  }
  const few = m.e.filter((e) => e.k === K.interceptor).length;
  if (b.phase === 1) {
    for (let i = 0; i < 4; i++) if (alive(m, i) && !m.e.some((e) => e.k === K.cell && armOf(e) === i)) { b.cells &= ~(1 << i); emit(m, F.breach, 0, 0, CORE, { s: 0.8 }); } // the shield flickers
    if (b.t % 1700 === 1300 && few < 2 && m.arm < 0) send(w, 2);
    if (!b.cells) { begin(w, 2); emit(m, F.breach, 0, 0, CORE, { s: 1.8 }); m.shake = 1; }
  } else if (b.phase === 2) {
    b.open = Math.min(0.6, b.open + DT * 0.4);
    if (b.t % 1300 === 200 && few < 3) send(w, 3);
    if (core.hp <= B.three) { begin(w, 3); emit(m, F.breach, 0, 0, CORE, { s: 1.8 }); m.shake = 1; }
  } else if (b.phase === 3) {
    b.open = Math.min(1, b.open + DT * 1.6);
    if (b.t % 1400 === 500 && few < 2) send(w, 2);
    // it spits rings; there is always a way through them
    const u = b.t % 420, P: V = [s.x, s.y, m.d - CORE], D = Math.hypot(...P);
    if (u === 180) emit(m, F.telegraph, 0, 0, CORE, { a: -1, s: 2 });
    if (u === 250 && D > HEART.near + 30) {
      const n = 11, off = rnd(m) * 6.28, v = drift(w), t = (D - 45) / 170, L = Math.hypot(P[0], P[2]) || 1, side = [P[2] / L, -P[0] / L];
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * Math.PI * 2, r = 15 + 5 * (i % 2), c = Math.cos(a), o = Math.sin(a), k = 45 / D, x = P[0] * k + side[0] * c * 14, y = P[1] * k + o * 14, z = P[2] * k + side[1] * c * 14;
        m.b.push({ x, y, d: CORE + z, vx: (P[0] + v[0] * t * 0.6 + side[0] * c * r - x) / t, vy: (P[1] + o * r - y) / t, vd: (P[2] + v[2] * t * 0.6 + side[1] * c * r - z) / t, k: S.heavy, t: 0, id: ++m.ids });
      }
      emit(m, F.enemyShot, 0, 0, CORE, { a: S.heavy, s: 2 });
    }
    if (core.hp <= 0) {
      b.phase = 4; b.t = 0; m.kills++; m.zone = -1; closeTip(m); m.b = []; m.e = [core]; m.auto = 1; m.wall = 0;
      emit(m, F.coreDeath, 0, 0, CORE, { s: 3 }); m.shake = 1.6;
    }
  } else if (b.phase === 4) {
    m.shake = Math.max(m.shake, 0.25);
    runOut(w, T);
  }
  b.hp = b.phase < 2 ? 1 : b.phase === 4 ? 0 : Math.max(0, core.hp / B.core);
}

const WATCH = 1.9, OUTRUN = 5;
/** The core is going: you see it come apart, pushed back by it; then round it, faster and faster, to the far gate. */
function runOut(w: World, T0: number) {
  const m = w.m!, s = w.ship, z = m.d - CORE, R = Math.hypot(s.x, z) || 1, T = T0 - WATCH;
  if (T < 0) {
    const out = R < MAIN.fly - 60 ? 26 + 60 * clamp((260 - R) / 100, 0, 1) : 0, k = 1 - Math.exp(-DT * 2.5); m.gv[0] += ((s.x / R) * out - m.gv[0]) * k; m.gv[1] += ((z / R) * out - m.gv[1]) * k; s.x += m.gv[0] * DT; m.d += m.gv[1] * DT; s.y += (0 - s.y) * (1 - Math.exp(-DT)); s.vy *= 0.97;
    const q = Math.atan2(s.x, -z) - m.look; m.look += Math.atan2(Math.sin(q), Math.cos(q)) * (1 - Math.exp(-DT * 5)); w.speed += (Math.hypot(m.gv[0], m.gv[1]) - w.speed) * k; return;
  }
  const a = Math.atan2(s.x, z), left = Math.max(DT, OUTRUN - T);
  // angle to go, spread over the time that is left: slow, fast, slow
  const u = clamp(T / OUTRUN, 0, 1), k = Math.min(1, ((30 * u * u * (1 - u) * (1 - u)) / Math.max(1e-4, 1 - u * u * u * (u * (u * 6 - 15) + 10))) * (DT / OUTRUN));
  const a2 = a * (1 - k), R2 = R + ((u < 0.5 ? 400 : MAIN.r - 100) - R) * (1 - Math.exp(-DT * (u < 0.5 ? 1.4 : 2))), x = Math.sin(a2) * R2, d = CORE + Math.cos(a2) * R2, vx = (x - s.x) / DT, vd = (d - m.d) / DT, V = Math.hypot(vx, vd);
  s.x = x; m.d = d; s.y += (0 - s.y) * (1 - Math.exp(-DT * 1.5)); s.vy *= 0.97; m.gv = [vx, vd];
  // it points where it goes, and at the end down the tunnel
  const to = V > 25 && u < 0.72 ? Math.atan2(-vx, vd) : 0, q = Math.atan2(Math.sin(to - m.look), Math.cos(to - m.look)); m.look += q * (1 - Math.exp(-DT * (u < 0.72 ? 5 : 7)));
  w.speed += (clamp(V, 40, 190) - w.speed) * (1 - Math.exp(-DT * 6));
  if (T >= OUTRUN) startEscape(w);
}

export function startEscape(w: World) {
  const m = w.m!, s = w.ship;
  s.x = Math.abs(s.x) < 3 ? s.x : 0; loose(w, false);
  m.mode = 3; m.mt = 0; m.zone = 0; m.cp = 8; m.kcp = m.kills; m.ktl = [...m.tl]; m.e = []; m.b = []; m.boss.a = m.boss.pa = 0; m.look = m.plook = 0;
  m.fire = m.d - 420;
}
export const bossUsed = USED;
export type { Mission };
