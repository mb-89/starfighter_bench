// descent.ts — the way down. Out of the carrier, along its far flank; the ship turns round to see it go, all its power goes
// into the guns, and from then on it is a turret: it flies by itself, backwards, and you shoot what comes after you. You
// cannot dodge here, so everything that is shot at you is slow enough to be shot down. The fall goes on only as far as the
// wave you have to beat; behind the last one waits the hunter (hunter.ts).
import type { World } from "../world.ts";
import { type Mission, type Enemy, K, S, F } from "./types.ts";
import { DT, clamp, emit, rnd } from "./util.ts";
import { foe } from "./foes.ts";
import { MOUNTS } from "./mounts.ts";
import { DIVE, fit } from "./weak.ts";
import { damage, hurt } from "./player.ts";
import { tipped } from "./energy.ts";
import { headingAt, frameAt, lookBack, HOME } from "./rail.ts";
import { startHunter, hunterStep } from "./hunter.ts";

/** Seconds after you are out: you turn to the carrier; they come; it breaks apart. */
export const LEAVE = { look: 1.2, turned: 4.2, armed: 5, force: 11, chase: 12.5, back: 18 };
export const BLOW = 16.5;
/** The carrier's middle in the world: what you look at. */
const MID = { x: -1500, z: -1000 };
/** Seconds since you left the carrier. It goes on dying whatever you do. */
export const outFor = (m: Mission, a = 1) => (m.out ? (m.t - 1 + a - m.out) / 120 : -1);

type Wave = { k: number; n: [number, number][] }; // how far down it is met (0…1), and what comes: kind, how many
export const WAVES: Wave[] = [
  { k: 0.07, n: [[K.interceptor, 7]] },
  { k: 0.15, n: [[K.swarmer, 14], [K.interceptor, 4]] },
  { k: 0.25, n: [[K.gunship, 1], [K.interceptor, 6]] },
  { k: 0.36, n: [[K.swarmer, 18], [K.interceptor, 5]] },
  { k: 0.46, n: [[K.gunship, 2], [K.swarmer, 10]] },
];
export const HUNT = 0.5; // from here on the hunter has you

const ease = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const near = (to: number, a: number) => a + Math.atan2(Math.sin(to - a), Math.cos(to - a));

/** How far the guns are swung round to shoot over the tail (0…1): they turn while the view does, and back at the end. */
export const swung = (m: Mission, a: number) => (m.mode !== 5 ? 0 : m.dv.phase === 3 ? 1 - ease(((m.dv.t + a) / 120 - 1.4) / 1.4) : ease(((m.mt - 1 + a) / 120 - 2.2) / 1.5));

export const dive = {
  speed: (m: Mission) => (m.mode === 4 ? 150 : 125 + 85 * ease((m.mt / 120 - 2) / 14)),
  armed: (m: Mission) => m.mt / 120 > LEAVE.armed && m.dv.phase < 3,
  /** The ship flies itself; the stick turns the view round its way back. */
  fly(w: World, ix: number) {
    const m = w.m!, s = w.ship, T = m.mt / 120, D = m.dv, on = ease((T - 3) / 5) * (D.phase === 3 ? 0 : 1);
    // (it only sways a little; round what comes at it, it goes with a jerk)
    if (D.ev) { const u = (m.t - D.ev.t) / 120; D.dg = u > PASS - 0.75 && u < PASS + 0.35 ? 1 : 0; } else D.dg = 0;
    const o = D.ev?.side ?? 1, x = on * (7 * Math.sin(T * 0.43) + 3 * Math.sin(T * 0.97 + 1)) - D.dg * o * 15, y = on * (4 * Math.sin(T * 0.36 + 0.7) + 1.5 * Math.sin(T * 0.83)) + D.dg * 9, k = 1 - Math.exp(-DT * (D.dg ? 4.2 : 1.6)), x0 = s.x, y0 = s.y;
    s.x += (x - s.x) * k; s.y += (y - s.y) * k; s.vx = (s.x - x0) / DT; s.vy = (s.y - y0) / DT;
    if (m.mt % 6 === 0) { D.tr.push(Math.round(s.x * 100) / 100, Math.round(s.y * 100) / 100, Math.round(m.d * 10) / 10); if (D.tr.length > 3 * 64) D.tr.splice(0, 3); }
    // first to the carrier, wherever it is from here; later straight back the way you came
    const f = frameAt(m.d), to = Math.atan2(f.x - MID.x, f.z - MID.z) - f.h, back = lookBack(m.d), q = ease((T - LEAVE.back + 4) / 6);
    const aim = near(to, -2.4) * (1 - q) + back * q, turn = ease((T - LEAVE.look) / (LEAVE.turned - LEAVE.look));
    D.sw = clamp(D.sw - ix * 1.45 * ease((T - LEAVE.turned) / 1) * DT, -0.6, 0.6);
    if (D.phase === 3) { D.sw *= Math.exp(-DT * 2); m.look = back * (1 - ease((D.t / 120 - 1.6) / 2.6)) + D.sw; } // and at the end round again, to where you are going
    else m.look = aim * turn + D.sw * turn;
    m.wy = (m.look - m.plook) / DT;
  },
  /** It lies into its turns, as far as the turn asks for (to the left). */
  lean(w: World) { const m = w.m!, V = w.speed, T = m.mt / 120, q = (V * (headingAt(m.d + 25) - headingAt(m.d - 25))) / 50; return clamp(Math.atan((q * V) / 34) - w.ship.vx * 0.022, -0.85, 0.85) * ease((T - 3) / 2); },
};

export function startDescent(w: World, wave = 0) {
  const m = w.m!, late = m.cp >= 9 && m.mode !== 3;
  m.mode = 5; m.mt = 0; m.zone = 2; m.b = []; m.e = []; m.shield = 1;
  m.dv = { k: 0, pk: 0, wave, t: 0, sw: 0, phase: 0, tr: [], ev: null, dg: 0 };
  if (!m.out) { m.out = m.t; m.kcp = m.kills; m.cp = 9; }
  if (late) { m.mt = Math.round(LEAVE.back * 120); m.look = m.plook = -Math.PI; m.pw = [0, 0, 1]; m.d = m.pd = HOME + 900; if (wave) { m.dv.k = m.dv.pk = wave >= WAVES.length ? HUNT : WAVES[wave].k - 0.04; } }
}

/** A wave comes up from behind, out of what is left up there. */
function come(w: World, v: Wave) {
  const m = w.m!; let i = 0;
  for (const [k, n] of v.n) for (let j = 0; j < n; j++, i++) {
    const side = j % 2 ? 1 : -1, r = k === K.gunship ? 520 : 430 + j * 16, x = side * (20 + rnd(m) * 90), y = 20 + rnd(m) * 60, late = k === K.swarmer ? 60 + j * 38 : j * 22;
    const e = foe(m, k, x, y, m.d - r, { vd: w.speed + 40, t: -late, cd: 200 + i * 80 + Math.floor(rnd(m) * 80), ox: rnd(m) * 6.28, oy: j });
    if (k === K.gunship) { e.hp = e.max = 70; MOUNTS.gunship.forEach((_, q) => foe(m, K.turret, x, y, m.d - r, { par: e.id, mi: q, cd: 240 + q * 90 })); fit(m, e, DIVE); }
  }
}

/** How they fly after you: each on a way of its own, in front of your guns, and back again until you have it. */
export function chaser(w: World, e: Enemy) {
  const m = w.m!, s = w.ship, T = e.t / 120, u = e.ox;
  if (e.t < 0) { e.d = m.d - 480; e.vd = w.speed; return; }
  let x = 0, y = 0, r = 0, kp = 3.2;
  if (e.k === K.interceptor) {
    // closer, a pass across, and away again
    const q = (T * 0.115 + u) % 1, c = Math.cos(q * 6.283); r = 235 + 95 * c * (T < 5 ? 1 : 1) + 60 * Math.max(0, 1 - T / 3);
    x = Math.sin(T * 0.45 + u * 3) * (36 + r * 0.17); y = 14 + Math.sin(T * 0.61 + u * 5) * (14 + r * 0.06) + (1 + c) * 8;
  } else if (e.k === K.gunship) { r = 300 - 85 * ease(T / 9) + 25 * Math.sin(T * 0.3 + u); x = (e.oy ? 1 : -1) * 55 * Math.cos(T * 0.23) + 25 * Math.sin(T * 0.41 + u); y = 16 + 14 * Math.sin(T * 0.33 + u); kp = 1.6; }
  else { // a swarmer: it comes, weaving, and wants to hit you
    r = Math.max(-20, 430 - T * 66); const k = clamp(r / 160, 0, 1); x = s.x + Math.cos(T * 2.3 + u * 7) * 46 * k + Math.sin(u * 9) * 60 * k; y = s.y + Math.sin(T * 1.9 + u * 5) * 26 * k + 18 * k;
  }
  const C = 2 * Math.sqrt(kp) * 0.9;
  e.vx += ((x - e.x) * kp - e.vx * C) * DT; e.vy += ((y - e.y) * kp - e.vy * C) * DT; e.vd += ((m.d - r - e.d) * kp - (e.vd - w.speed) * C) * DT;
  e.x += e.vx * DT; e.y += e.vy * DT; e.d += e.vd * DT; e.yaw = 0;
  if (e.k === K.swarmer && r < -14) { e.hp = 0; return; } // past you
  if (e.k === K.swarmer && Math.hypot(e.x - s.x, e.y - s.y, e.d - m.d) < 5) { hurt(m, 0.06, "heavy", -1, e, s); e.hp = 0; emit(m, F.boom, e.x, e.y, e.d, { vd: w.speed * 0.8, s: 0.8, a: K.swarmer }); }
}
/** Seconds until the piece is beside you, and until it is where they are. */
const PASS = 1.7;
function junk(w: World) {
  const m = w.m!, D = m.dv, v = D.ev!, e = m.e.find((q) => q.id === v.id), u = (m.t - v.t) / 120; if (!e) { D.ev = null; return; }
  const to = m.e.find((q) => q.id === v.to && q.hp > 0), r = -330 + (330 / PASS) * u, R = to ? m.d - to.d : 330, k = ease(r / R), x0 = v.side * 9, y0 = -13;
  const x = x0 + ((to ? to.x : x0 * 5) - x0) * k, y = y0 + ((to ? to.y : -30) - y0) * k, d = m.d - r; e.vx = (x - e.x) / DT; e.vy = (y - e.y) / DT; e.vd = (d - e.d) / DT; e.x = x; e.y = y; e.d = d;
  if (u > PASS - 0.05 && u < PASS + 0.05) m.shake = Math.max(m.shake, 0.3);
  if (r > R - 5) { if (to) { damage(w, to, 1e4, e.x, e.y, e.d, false, true); emit(m, F.bigBoom, e.x, e.y, e.d, { vd: w.speed * 0.8, s: 1.3, a: 1 }); } emit(m, F.boom, e.x, e.y, e.d, { vd: w.speed * 0.7, s: 2, a: 1 }); m.e = m.e.filter((q) => q !== e); D.ev = null; }
}
/** What they shoot: one slow round at a time, that you can shoot down on its way. */
export function volley(w: World, e: Enemy, x: number, y: number, d: number, v = 92) {
  const m = w.m!, s = w.ship, dx = s.x - x, dy = s.y - y, dd = m.d - d, L = Math.hypot(dx, dy, dd) || 1, t = L / v;
  // (the ship's own swing is known to them: they lead it a little)
  m.b.push({ x, y, d, vx: (dx + s.vx * Math.min(t, 1) * 0.5) / t, vy: (dy + s.vy * Math.min(t, 1) * 0.5) / t, vd: w.speed + dd / t, k: S.heavy, t: 0, id: ++m.ids });
  e.shot = m.t; emit(m, F.enemyShot, x, y, d, { a: S.heavy });
}

export function descentStep(w: World) {
  const m = w.m!, D = m.dv, T = m.mt / 120; D.t++; D.pk = D.k;
  // all power into the guns: you do it, as the sign says; if not, the ship does
  if (T > LEAVE.force && tipped(m) !== 2) { m.zone = 2; m.pw = [0, 0, 1]; emit(m, F.overload, 0, 0, m.d, { a: 2 }); }
  if (D.phase === 0 && T > LEAVE.chase) { D.phase = 1; D.t = 0; D.wave--; }
  const left = m.e.some((e) => e.hp > 0 && (e.k === K.interceptor || e.k === K.swarmer || e.k === K.gunship));
  if (D.phase === 1 && !left) {
    if (D.t > 90 || D.wave < 0) {
      D.wave++; D.t = 0;
      if (D.wave >= WAVES.length) { D.phase = 2; m.hull = 1; m.cp = 10; m.kcp = m.kills; startHunter(w); }
      else come(w, WAVES[D.wave]);
    }
  } else if (D.phase === 1) D.t = 0;
  if (D.phase === 1) {
    // now and then something big comes the other way: the ship swings round it, and it goes into one of them
    if (!D.ev && m.mt % 60 === 0 && D.wave > 0 && m.t % 1920 < 60) { const e = m.e.find((q) => q.hp > 0 && q.t > 300 && (q.k === K.interceptor || q.k === K.gunship)); if (e) { const r = foe(m, K.debris, 0, -14, m.d + 330, { vd: 20, ox: rnd(m) * 6 }); D.ev = { t: m.t, id: r.id, to: e.id, side: rnd(m) < 0.5 ? -1 : 1 }; } }
  }
  if (D.ev) junk(w);
  if (D.phase === 2) hunterStep(w);
  // down: quickly to where the next fight is, slower and slower towards its end
  const lim = D.phase === 0 ? 0.02 : D.phase === 1 ? WAVES[D.wave]?.k ?? HUNT : D.phase === 2 ? HUNT + 0.3 * (1 - m.hn.left) : 1;
  D.k += clamp((lim - D.k) * (D.phase === 3 ? 0.6 : 0.3), 0, D.phase === 3 ? 0.075 : 0.014) * DT;
  if (D.phase === 3 && D.t > 4.6 * 120) { m.mode = 4; m.mt = 0; emit(m, F.win, 0, 0, m.d); }
}

