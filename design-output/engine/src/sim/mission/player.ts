// player.ts — your ship in a mission: steering and the aim point, boost, guns and heat,
// the railgun and polarity, missiles, salvage drones, and taking hits.
import { barrel, boresight, heavy, JOINT, turned } from "./attitude.ts";
import type { World } from "../world.ts";
import { BTN, has, mx, my, type Packed } from "../../core/input.ts";
import { type Mission, type Enemy, type Bolt, K, F, USED } from "./types.ts";
import { DT, along, clamp, emit, rs, rnd } from "./util.ts";
import { E, over, pay, powerButton, recharge, tipped } from "./energy.ts";
import * as params from "../../core/params.ts";
import { ROOM, SPEEDS, SOLIDS, type Solid } from "./level1.ts";

const TAU = Math.PI * 2;
params.group("nose", "Nose (turns after the guns)", [
  { id: "nose.slow", label: "How quick, for small movements", min: 2, max: 20, step: 0.5, def: 6, unit: "1/s" },
  { id: "nose.fast", label: "How quick when the guns run out of joint", min: 6, max: 40, step: 1, def: 18, unit: "1/s" },
]);
params.group("thr", "Thrusters", [{ id: "thr.drag", label: "Drag they work against (0: they only start and stop it)", min: 0, max: 5, step: 0.1, def: 1.5, unit: "1/s" }]);
params.group("bank", "Bank (ship on its side)", [
  { id: "bank.lean", label: "Leans into a turn by itself", min: 0, max: 1, step: 0.02, def: 0, unit: "rad" },
  { id: "bank.side", label: "Faster to the sides", min: 1, max: 2, step: 0.05, def: 1.35, unit: "×" },
  { id: "bank.turn", label: "How quickly it turns over", min: 4, max: 24, step: 1, def: 12 },
]);
export const G = {
  aimX: 0.36, aimY: 0.27, aimTau: 0.1, aimBack: 0.24,
  boltSpeed: 660, boltLife: 1.15,
  tap: 0.2, // shield button: shorter flips the polarity
  railRate: 0.42, railMin: 0.05, // shield (absolute) put into the rail per second; least that fires
  missiles: 6, missileTime: 18, lockFade: 4,
  radius: 1.5,
};
/** How big each kind is to a bolt. */
export const SIZE: Record<number, number> = { 0: 4.4, 1: 3.2, 2: 4.6, 3: 9, 4: 11, 5: 8, 6: 34 };
/** The frigate's hull, half its size, and the flak it lays round itself. */
export const FRIGATE = { hx: 10, hy: 11, hz: 80, flak: { x: 50, y: 40, z: 150 } };
/** Where you are in a frigate's flak: under 1 is inside. */
export const inFlak = (e: { x: number; y: number; d: number }, s: { x: number; y: number }, d: number) => Math.hypot((s.x - e.x) / FRIGATE.flak.x, (s.y - e.y) / FRIGATE.flak.y, (e.d - d) / FRIGATE.flak.z);

export function hurt(m: Mission, amt: number, kind: "small" | "heavy" | "charged" | "flak" | "crash" | "ray", pol: number, at: { x: number; y: number }, s: { rolling: boolean }): "hit" | "bounced" | "absorbed" | "none" {
  if (m.mode === 1 || m.mode === 4) return "none";
  if (kind !== "flak" && m.inv > 0) return "none";
  const p = { x: at.x, y: at.y };
  if (kind === "small" && (s.rolling || over(m, 1))) { emit(m, F.deflect, p.x, p.y, m.d, { a: s.rolling ? 0 : 1 }); return "bounced"; }
  if (kind === "charged") {
    if (pol === m.pol && m.pw[1] > 0.03 && m.rail === 0) { m.shield = Math.min(1, m.shield + 0.07 / m.pw[1]); emit(m, F.absorb, p.x, p.y, m.d, { a: pol }); return "absorbed"; }
    amt *= 2;
  }
  if (kind === "ray") { if (over(m, 1)) { emit(m, F.shieldHit, p.x, p.y, m.d, { a: m.pol, s: 1.6 }); m.shake = Math.max(m.shake, 0.15); return "bounced"; } } // the big shield goes through it, nothing less
  if (kind === "flak" && over(m, 1)) { emit(m, F.shieldHit, p.x, p.y, m.d, { a: m.pol, s: 0.5 }); m.shake = Math.max(m.shake, 0.12); return "bounced"; }
  if (tipped(m) === 1) amt *= 0.1; else if (over(m, 1)) amt *= 0.45; // the big shield also takes the sting out of big shots
  m.quiet = 0;
  const have = m.shield * m.pw[1];
  if (have >= amt) { m.shield -= amt / m.pw[1]; emit(m, F.shieldHit, p.x, p.y, m.d, { a: m.pol, s: Math.min(2, amt * 12) }); m.shake = Math.max(m.shake, 0.15 + amt * 1.5); }
  else {
    if (have > 0.004) emit(m, F.noShield, p.x, p.y, m.d);
    m.shield = 0;
    const seg = Math.min(3, Math.max(1, Math.round((amt - have) / 0.06)));
    m.hull = Math.max(0, Math.round((m.hull - seg * 0.1) * 100) / 100);
    m.inv = m.red = 42; m.shake = Math.max(m.shake, 0.7);
    emit(m, F.hullHit, p.x, p.y, m.d, { s: seg });
  }
  return "hit";
}

/** Flown into something solid: the shield takes it, if there is enough of it, and then it is a push and a ripple, no more;
 *  else it is the hull. */
export function bump(m: Mission, amt: number, at: { x: number; y: number }, s: { rolling: boolean }) {
  m.inv = 0; const h = m.hull; hurt(m, amt, "crash", -1, at, s);
  const took = m.hull === h; m.inv = took ? 60 : 110; m.shake = Math.max(m.shake, took ? 0.25 : 1);
  if (!took) emit(m, F.crash, at.x, at.y, m.d + 1.5);
  return took;
}

/** Where a target will be when a bolt gets there, seen from the ship: tangents and range. */
export function lead(w: World, e: { x: number; y: number; d: number; vx: number; vy: number; vd: number }, speed = G.boltSpeed) {
  const m = w.m!, s = w.ship, r = e.d - m.d, t = clamp(r / Math.max(80, speed + w.speed - e.vd), 0, 1.2);
  const X = e.x + e.vx * t, Y = e.y + e.vy * t, R = Math.max(4, r + (e.vd - railV(w)) * t * 0);
  return { x: (X - s.x) / R, y: (Y - s.y) / R, r: R, X, Y };
}
const railV = (w: World) => w.speed;

/** The target nearest the aim line, within the help the guns give. */
function pick(w: World, wide: number): Enemy | null {
  const m = w.m!;
  let best: Enemy | null = null, bd = 1;
  for (const e of m.e) {
    const r = e.d - m.d;
    if (r < 12 || r > 560 || e.hp <= 0) continue;
    if (e.k === K.core && m.boss.phase < 2) continue;
    if (e.k === K.emitter && r > 175) continue; // behind the core
    if (e.k === K.frigate && m.e.some((q) => q.par === e.id)) continue; // its turrets first
    const L = lead(w, e), a = Math.hypot(L.x - m.aim.x, L.y - m.aim.y), lim = wide + (SIZE[e.k] * 0.8) / r;
    const c = a / lim * (e.id === m.aim.on ? 0.75 : 1);
    if (c < bd) { bd = c; best = e; }
  }
  return best;
}

export function flyShip(w: World, p: Packed) {
  const m = w.m!, s = w.ship, alive = m.mode !== 1;
  const pow = alive ? powerButton(m, p) : { chord: false, steer: false };
  const ix = pow.steer || !alive ? 0 : mx(p), iy = pow.steer || !alive ? 0 : -my(p);

  // ── boost and rail speed ──
  const tip = tipped(m), want = alive && p[2] > 0 && !pow.chord;
  if (m.dry && m.boost > 0.16) m.dry = 0;
  let boosting = want && (tip === 0 || (m.boost > 0 && !m.dry)) && tip !== 1 && tip !== 2;
  if (boosting && tip !== 0) {
    m.boost = Math.max(0, m.boost - (E.boostUse * DT) / Math.max(0.05, m.pw[0]) * (over(m, 0) ? 0.8 : 0.55));
    if (m.boost <= 0) { m.dry = 1; emit(m, F.empty, s.x, s.y, m.d); }
    m.used |= USED.boost;
  }
  let v = along(SPEEDS, m.d)[0];
  if (m.mode === 4) v = 125;
  if (tip === 0) v = boosting ? 188 : 172;
  else if (boosting) v += over(m, 0) ? 88 : 50;
  if (m.mode === 1) v = 26;
  const ds = v - w.speed;
  w.speed += Math.sign(ds) * Math.min(Math.abs(ds), 150 * DT);

  // ── steering: the aim point goes where you push, the ship follows it ──
  const nim = m.pw[0] < 1 / 3 ? 0.8 + 0.6 * m.pw[0] : 1 + 0.75 * (m.pw[0] - 1 / 3); // 0.8 … 1 … 1.35 (1.5 at the tip)
  const a = m.aim;
  a.px = a.x; a.py = a.y;
  const ka = (i: number) => 1 - Math.exp(-DT / (i ? G.aimTau : G.aimBack));
  a.x += (ix * G.aimX - a.x) * ka(ix); a.y += (iy * G.aimY - a.y) * ka(iy);
  const acc = 235 * nim, top = 52 * nim;
  // on its side: the wings carry it left and right, so it is faster there
  const v0x = s.vx, v0y = s.vy, n0 = { ...m.nose };
  const bank = alive ? +has(p, BTN.bankL) - +has(p, BTN.bankR) : 0, side = bank ? params.get("bank.side") : 1;
  s.vx += ix * acc * side * DT; s.vy += iy * acc * 0.86 * DT;
  const damp = Math.exp(-5.2 * DT);
  s.vx *= damp; s.vy *= damp;
  const sp = Math.hypot(s.vx / side, s.vy);
  if (sp > top && !s.rolling) { s.vx *= top / sp; s.vy *= top / sp; }
  s.x += s.vx * DT; s.y += s.vy * DT;
  const [hw, lo, hi] = along(ROOM, m.d);
  edge(s, "x", "vx", -hw, hw); edge(s, "y", "vy", lo, hi);
  if (!s.rolling) [s.roll, m.nose.wr] = heavy(s.roll, m.nose.wr, bank ? (bank * TAU) / 4 : -(s.vx / 52) * params.get("bank.lean"), params.get("bank.turn") * (bank ? 1.7 : 0.8), DT);
  if (s.rollCd > 0) s.rollCd -= DT;
  if (alive && !s.rolling && s.rollCd <= 0 && (has(p, BTN.rollL) || has(p, BTN.rollR))) {
    s.rolling = true; s.rollT = 0; s.rollDir = has(p, BTN.rollL) ? 1 : -1; s.vx -= s.rollDir * 46 * nim; emit(m, F.roll, s.x, s.y, m.d);
  }
  if (s.rolling) {
    // once round from however it lies now, so a roll out of a bank does not jump
    const more = Math.min(DT / 0.46, 1 - s.rollT);
    const by = s.rollDir * TAU * (turned(s.rollT + more) - turned(s.rollT));
    s.rollT += more; s.roll += by; m.nose.wr = by / DT;
    if (s.rollT > 1 - 1e-9) { s.rolling = false; s.rollT = 0; s.rollCd = 0.25; s.roll = Math.atan2(Math.sin(s.roll), Math.cos(s.roll)); }
  }

  // ── guns ──
  const target = pick(w, tip === 2 ? 0.14 : 0.105);
  a.on = target?.id ?? -1;
  {
    const L = target ? lead(w, target) : a, k = 1 - Math.exp(-DT / 0.03), N = m.nose;
    a.pgx = a.gx; a.pgy = a.gy; a.gx += (L.x - a.gx) * k; a.gy += (L.y - a.gy) * k;
    // the nose after the guns: slowly, and the sooner the less joint they have left
    const ty = -Math.atan(a.gx), tp = Math.atan2(a.gy, Math.hypot(1, a.gx)), far = Math.min(1, Math.max(Math.abs(ty - N.yaw), Math.abs(tp - N.pitch)) / JOINT), q = params.get("nose.slow") + (params.get("nose.fast") - params.get("nose.slow")) * far * far;
    N.pyaw = N.yaw; N.ppitch = N.pitch;
    [N.yaw, N.wy] = heavy(N.yaw, N.wy, ty, q, DT); [N.pitch, N.wp] = heavy(N.pitch, N.wp, tp, q, DT);
    s.pitch = -N.pitch; // (as the ship systems take it: down)
    // what push all this took: its acceleration, and what the drag eats while it moves; the valves take a moment
    const drag = params.get("thr.drag"), now = [(s.vx - v0x) / DT + drag * s.vx, (s.vy - v0y) / DT + drag * s.vy, (N.wy - n0.wy) / DT, (N.wp - n0.wp) / DT, (N.wr - n0.wr) / DT], kv = 1 - Math.exp(-DT / 0.03);
    m.pacc = m.acc; m.acc = m.acc.map((v, i) => v + (now[i] - v) * kv);
  }
  const fire = alive && m.mode !== 4 && has(p, BTN.fire) && !pow.chord && tip !== 0 && tip !== 1 && m.arms >= 1; // (only guns that are out can fire)
  if (m.gun > 0) m.gun--;
  if (fire && m.jam && !(m.pb & BTN.fire)) emit(m, F.empty, s.x, s.y, m.d);
  const shooting = fire && !m.jam;
  if (shooting && m.gun <= 0) {
    m.used |= USED.fire;
    const hot = m.heat > 0.7, big = over(m, 2), n = big ? 4 : hot ? 2 : 1;
    m.gun = tip === 2 ? 9 : big ? 12 : 13;
    const lie = { yaw: m.nose.yaw, pitch: m.nose.pitch, roll: s.roll }, [tx, ty] = boresight(a.gx, a.gy, lie); // along the barrels
    const len = Math.hypot(tx, ty, 1);
    for (let i = 0; i < n; i++) {
      const g = n === 4 ? i : n === 2 ? (m.gi * 2 + i) % 4 : m.gi % 4;
      const jx = n > 1 ? rs(m) * 0.004 : 0, jy = n > 1 ? rs(m) * 0.004 : 0;
      const [ox, oy, oz] = barrel(g, lie);
      // the four barrels meet at the target
      const R = target ? Math.max(40, target.d - m.d) : 260;
      m.p.push({ x: s.x + ox, y: s.y + oy, d: m.d - oz, vx: ((tx + jx - ox / R) * G.boltSpeed) / len, vy: ((ty + jy - oy / R) * G.boltSpeed) / len, vd: G.boltSpeed / len + w.speed, t: 0, dmg: big ? 1.5 : 1, g, hv: big ? 1 : 0 });
    }
    m.gi++; m.shots++;
    if (tip !== 2) m.heat += (n === 1 ? 0.0095 : n === 2 ? 0.0135 : 0.0185) / Math.max(0.06, m.pw[2]);
    if (m.heat >= 1) { m.heat = 1; m.jam = 1; emit(m, F.overheat, s.x, s.y, m.d); }
  }

  // ── shield button: tap flips the polarity, hold loads the rail ──
  const sh = alive && m.mode !== 4 && has(p, BTN.shield) && !pow.chord;
  if (sh) {
    m.rail++;
    if (m.rail > G.tap * 120) {
      const load = Math.min(m.shield * m.pw[1], (m.rail / 120 - G.tap) * G.railRate);
      if (m.rail === Math.floor(G.tap * 120) + 1) emit(m, F.railCharge, s.x, s.y, m.d);
      m.dwell = load; // how far the second marker has climbed the shield bar
    }
  } else if (m.rail > 0) {
    if (pow.chord) { /* the flick used the button */ }
    else if (m.rail <= G.tap * 120) { m.pol = 1 - m.pol; m.polT = 0; m.used |= USED.polarity; emit(m, F.polarity, s.x, s.y, m.d, { a: m.pol }); }
    else if (m.dwell >= G.railMin) rail(w, m.dwell, target);
    else emit(m, F.empty, s.x, s.y, m.d);
    m.rail = 0; m.dwell = 0;
  }
  if (pow.chord) { m.rail = 0; m.dwell = 0; }
  m.polT++;

  missiles(w, alive && m.mode !== 4 && !pow.chord && has(p, BTN.missile));
  recharge(m, shooting, boosting);
  if (m.inv > 0) m.inv--;
  if (m.red > 0) m.red--;
  m.shake *= Math.exp(-DT * 4.5);
  m.d += (m.mode === 2 ? 0 : w.speed) * DT;
}

/** Keep the ship inside without a bounce: near the edge the outward speed fades. */
function edge(s: World["ship"], a: "x" | "y", v: "vx" | "vy", lo: number, hi: number) {
  const zone = Math.min(9, (hi - lo) * 0.2), out = s[v] > 0 ? hi - s[a] : s[a] - lo;
  if (out < zone) s[v] *= clamp(out / zone, 0, 1);
  // the room can narrow round you: it nudges, it does not snap
  const k = 1 - Math.exp(-DT * 9);
  if (s[a] > hi) s[a] += (hi - s[a]) * k;
  if (s[a] < lo) s[a] += (lo - s[a]) * k;
}

/** One hit-scan shot through everything on the line, as strong as the shield spent on it. */
function rail(w: World, spent: number, target: Enemy | null) {
  const m = w.m!, s = w.ship;
  m.shield = Math.max(0, m.shield - spent / Math.max(0.05, m.pw[1])); m.quiet = 0; m.used |= USED.rail;
  let tx = m.aim.x, ty = m.aim.y;
  if (target) { tx = (target.x - s.x) / (target.d - m.d); ty = (target.y - s.y) / (target.d - m.d); }
  const dmg = 10 + 150 * spent;
  emit(m, F.rail, s.x, s.y, m.d + 3, { vx: tx, vy: ty, vd: 1, s: spent, a: m.pol });
  m.shake = Math.max(m.shake, 0.35 + spent * 0.6);
  for (const e of m.e) {
    const r = e.d - m.d;
    if (r < 5 || r > 700) continue;
    // a frigate is long: the line may meet it anywhere along its hull
    let hit = Math.hypot(s.x + tx * r - e.x, s.y + ty * r - e.y) < SIZE[e.k] + 1.5;
    if (e.k === K.frigate) for (let q = -FRIGATE.hz; q <= FRIGATE.hz && !hit; q += 10) { const R = r + q; hit = R > 0 && Math.abs(s.x + tx * R - e.x) < FRIGATE.hx + 3 && Math.abs(s.y + ty * R - e.y) < FRIGATE.hy + 3; }
    if (hit) damage(w, e, dmg, e.x, e.y, e.d, true);
  }
  // the shots in its way are swept aside
  m.b = m.b.filter((b) => { const r = b.d - m.d; return r < 0 || Math.hypot(s.x + tx * r - b.x, s.y + ty * r - b.y) > 5; });
}

function missiles(w: World, down: boolean) {
  const m = w.m!, was = (m.pb & BTN.missile) !== 0, s = w.ship;
  m.locks = m.locks.filter((id) => m.e.some((e) => e.id === id));
  m.mis = Math.min(G.missiles, m.mis + DT / G.missileTime);
  if (down && !was && m.locks.length) {
    // fire what is locked
    m.locks.forEach((id, i) => {
      if (m.mis < 1) return;
      m.mis -= 1;
      const side = i % 2 ? 1 : -1;
      m.r.push({ x: s.x + side * 1.2, y: s.y - 0.4, d: m.d, vx: side * (20 + rnd(m) * 16) + s.vx, vy: 14 + rnd(m) * 16 + s.vy, vd: w.speed + 24, t: -i * 7, to: id, cell: i, tr: [] });
      emit(m, F.launch, s.x, s.y, m.d, { a: i, t: m.t + i * 7 });
    });
    m.locks = []; m.ping = -1; m.used |= USED.missile;
  } else if (down && m.ping >= 0) {
    if (m.ping === 0) emit(m, F.ping, s.x, s.y, m.d);
    m.ping++; m.lockT = 0;
    if (m.locks.length < Math.floor(m.mis + 1e-6)) {
      let best: Enemy | null = null, bd = 1;
      for (const e of m.e) {
        const r = e.d - m.d;
        if (e.par >= 0 && m.e.some((q) => q.id === e.par && q.k === K.frigate)) continue; // not its guns: the ship, with all you have
        if (r < 15 || r > 640 || m.locks.includes(e.id) && e.max < 20 || (e.k === K.core && m.boss.phase < 2) || (e.k === K.emitter && r > 175) || r > m.ping * 9) continue;
        const near = (x: number, y: number, q: number) => Math.hypot((x - s.x) / q - m.aim.x, (y - s.y) / q - m.aim.y) / (0.1 + (SIZE[e.k] * 0.6) / q);
        let a = near(e.x, e.y, r);
        if (e.k === K.frigate) for (let q = -60; q <= 60; q += 20) if (r + q > 15) a = Math.min(a, near(e.x, e.y, r + q));
        for (let i = 0; i < e.tr.length; i += 3) { const q = e.tr[i + 2] - m.d; if (q > 15) a = Math.min(a, near(e.tr[i], e.tr[i + 1], q) * 1.25); }
        if (a < bd) { bd = a; best = e; }
      }
      if (m.launchT > 0) m.launchT--; // a moment between locks
      else if (best) { m.locks.push(best.id); m.launchT = 13; emit(m, F.lock, best.x, best.y, best.d, { a: m.locks.length }); }
    }
  } else if (!down) {
    m.ping = 0;
    if (m.locks.length && ++m.lockT > G.lockFade * 120) m.locks = [];
  }
  const keep = [];
  for (const r of m.r) {
    r.t++;
    if (r.t <= 0) { r.x = s.x + (r.cell % 2 ? 1.2 : -1.2); r.y = s.y - 0.4; r.d = m.d; keep.push(r); continue; }
    let e = m.e.find((q) => q.id === r.to);
    if (!e) { let bd = 260; for (const q of m.e) { if (q.k === K.core && m.boss.phase < 2) continue; const c = Math.hypot(q.x - r.x, q.y - r.y, q.d - r.d); if (c < bd) { bd = c; e = q; } } if (e) r.to = e.id; }
    const sec = r.t / 120, spd = w.speed + 60 + Math.min(1, sec * 1.6) * 330;
    if (sec > 0.12) {
      let gx = 0, gy = 0, gd = 1;
      if (e) { const D = Math.hypot(e.x - r.x, e.y - r.y, e.d - r.d), t = D / Math.max(60, spd - 60); gx = e.x + e.vx * t - r.x; gy = e.y + e.vy * t - r.y; gd = e.d + e.vd * t - r.d; }
      const L = Math.hypot(gx, gy, gd) || 1, k = 1 - Math.exp(-DT * (3 + sec * 9));
      r.vx += ((gx / L) * spd - r.vx) * k; r.vy += ((gy / L) * spd - r.vy) * k; r.vd += ((gd / L) * spd - r.vd) * k;
    }
    r.x += r.vx * DT; r.y += r.vy * DT; r.d += r.vd * DT;
    if (r.t % 5 === 0) { r.tr.push(r.x, r.y, r.d); if (r.tr.length > 54) r.tr.splice(0, 3); }
    // a frigate is hit wherever its hull is met
    if (e && (Math.hypot(e.x - r.x, e.y - r.y, e.d - r.d) < SIZE[e.k] + 3.5 || (e.k === K.frigate && Math.abs(e.x - r.x) < FRIGATE.hx + 2 && Math.abs(e.y - r.y) < FRIGATE.hy + 2 && Math.abs(e.d - r.d) < FRIGATE.hz))) {
      emit(m, F.boom, r.x, r.y, r.d, { s: 0.8, a: 1 });
      for (const q of [...m.e]) { const c = Math.hypot(q.x - r.x, q.y - r.y, q.d - r.d) - SIZE[q.k]; if (q === e || c < 9) damage(w, q, q === e ? 15 : 5, r.x, r.y, r.d, false, q === e); }
      continue;
    }
    if (sec < 4.5) keep.push(r); else emit(m, F.boom, r.x, r.y, r.d, { s: 0.4, a: 1 });
  }
  m.r = keep;
}

/** Hurt an enemy. What hits a frigate's gun hits the frigate too (but not twice, for what hits both anyway). */
export function damage(w: World, e: Enemy, amt: number, x: number, y: number, d: number, rail = false, through = true) {
  const by = through && !rail && e.par >= 0 && e.hp > 0 ? w.m!.e.find((q) => q.id === e.par && q.k === K.frigate) : null;
  wound(w, e, amt, x, y, d, rail);
  if (by) wound(w, by, amt, x, y, d, false);
}
/** The kill, its salvage and what goes down with it. */
function wound(w: World, e: Enemy, amt: number, x: number, y: number, d: number, rail: boolean) {
  const m = w.m!;
  if (e.hp <= 0) return;
  if (e.k === K.core) {
    if (m.boss.phase < 2 || m.boss.phase > 3) { emit(m, F.armour, x, y, d); return; }
    if (rail || !over(m, 2)) { emit(m, F.armour, x, y, d); return; } // only with all power in the weapons
  }
  e.hp -= amt; e.hit = m.t;
  if (e.hp > 0) return;
  e.hp = 0;
  if (e.k === K.core) return; // boss.ts takes it from here
  const big = e.k === K.platform || e.k === K.frigate || e.k === K.emitter;
  m.kills++;
  emit(m, big ? F.bigBoom : F.boom, e.x, e.y, e.d, { vx: e.vx * 0.5, vy: e.vy * 0.5, vd: e.vd * (e.k <= 1 ? 0.75 : 1), s: e.k === K.frigate ? 2.6 : e.k === K.platform ? 1.7 : e.k === K.swarmer ? 0.75 : 1, a: e.k });
  const pd = Math.hypot(e.x - w.ship.x, e.y - w.ship.y, e.d - m.d);
  m.shake = Math.max(m.shake, clamp((big ? 60 : 16) / (pd + 20), 0, 0.8));
  if (m.dr.length < 6) m.dr.push({ x: w.ship.x, y: w.ship.y + 0.6, d: m.d, vx: rs(m) * 20, vy: 24, vd: w.speed, t: 0, tx: e.x, ty: e.y, td: e.d, back: 0, pay: [...m.pw], big: big ? 1 : 0 });
  if (big) for (const q of m.e) if (q.par === e.id && q.hp > 0) { q.hp = 0; m.kills++; emit(m, F.boom, q.x, q.y, q.d, { vd: q.vd, a: q.k, s: 0.9, t: m.t + Math.floor(rnd(m) * 50) }); }
}

/** The drones fetch what is left of a kill and pay it out by the split you had when they left. */
export function drones(w: World) {
  const m = w.m!, s = w.ship;
  m.dr = m.dr.filter((q) => {
    q.t++;
    const back = q.back === 1, gx = back ? s.x : q.tx, gy = back ? s.y + 0.3 : q.ty, gd = back ? m.d - 1 : q.td;
    const dx = gx - q.x, dy = gy - q.y, dd = gd - q.d, L = Math.hypot(dx, dy, dd) || 1, v = Math.min(330, 40 + L * 5);
    const k = 1 - Math.exp(-DT * 7);
    q.vx += ((dx / L) * v - q.vx) * k; q.vy += ((dy / L) * v - q.vy) * k; q.vd += ((dd / L) * v + (back ? w.speed : 0) - q.vd) * k;
    q.x += q.vx * DT; q.y += q.vy * DT; q.d += q.vd * DT;
    if (!back && (L < 6 || q.d < m.d - 12 || q.t > 420)) q.back = 1;
    if (back && (L < 3.2 || q.t > 900)) {
      const k2 = q.big ? 0.16 : 0.055;
      pay(m, [q.pay[0] * k2, q.pay[1] * k2, q.pay[2] * k2]); emit(m, F.salvage, s.x, s.y, m.d, { a: q.pay[0] > q.pay[1] && q.pay[0] > q.pay[2] ? 0 : q.pay[1] > q.pay[2] ? 1 : 2 });
      return false;
    }
    return true;
  });
}

/** Where a solid is now (some slide). */
export function solidAt(q: Solid, m: { t: number }): { x: number; y: number } {
  if (!q.mv) return q;
  const o = q.mv.amp * Math.sin((q.mv.w * m.t) / 120 + q.mv.ph);
  return q.mv.ax === "x" ? { x: q.x + o, y: q.y } : { x: q.x, y: q.y + o };
}
export const rockHits = (m: Mission, i: number) => { for (let k = 0; k < m.rk.length; k += 2) if (m.rk[k] === i) return m.rk[k + 1]; return 0; };
const SMALL_ROCK = 9;

/** Bolts fly, hit enemies, chip rocks, and stop at walls. */
export function bolts(w: World) {
  const m = w.m!, near: number[] = [];
  for (let i = 0; i < SOLIDS.length; i++) { const q = SOLIDS[i]; if (q.d > m.d - 40 && q.d < m.d + 760) near.push(i); }
  const boxed = m.e;
  m.p = m.p.filter((b: Bolt) => {
    b.t++;
    const d0 = b.d;
    b.x += b.vx * DT; b.y += b.vy * DT; b.d += b.vd * DT;
    if (b.t > G.boltLife * 120) return false;
    for (const e of boxed) {
      if (e.hp <= 0) continue;
      const r = SIZE[e.k];
      if (e.k === K.frigate) {
        if (Math.abs(b.x - e.x) < FRIGATE.hx && Math.abs(b.y - e.y) < FRIGATE.hy && Math.abs(b.d - e.d) < FRIGATE.hz + 3) { damage(w, e, b.dmg, b.x, b.y, b.d); emit(m, F.spark, b.x, b.y, d0, { vd: e.vd, s: b.hv ? 1.5 : 1 }); return false; }
        continue;
      }
      if (b.d + 1 < e.d - r * 0.6 || d0 > e.d + r * 0.6) continue;
      if (Math.hypot(b.x - e.x, b.y - e.y) > r) continue;
      damage(w, e, b.dmg, b.x, b.y, b.d);
      emit(m, F.spark, b.x * 0.6 + e.x * 0.4, b.y * 0.6 + e.y * 0.4, e.d - r * 0.4, { vx: e.vx, vy: e.vy, vd: e.vd, s: b.hv ? 1.5 : 1 });
      return false;
    }
    for (const i of near) {
      const q = SOLIDS[i];
      if (b.d + 1 < q.d - q.hd || d0 > q.d + q.hd) continue;
      if (q.t === "rock") {
        if (Math.hypot(b.x - q.x, b.y - q.y) > q.r! * 0.95 || rockHits(m, i) >= 3) continue;
        emit(m, F.spark, b.x, b.y, q.d - q.r! * 0.7, { a: 1 });
        if (q.r! < SMALL_ROCK) { let k = m.rk.indexOf(i); while (k >= 0 && k % 2) k = m.rk.indexOf(i, k + 1); if (k < 0) m.rk.push(i, 1); else if (++m.rk[k + 1] === 3) emit(m, F.boom, q.x, q.y, q.d, { a: K.rock, s: 0.5 + q.r! * 0.1 }); }
        return false;
      }
      const c = solidAt(q, m);
      if (Math.abs(b.x - c.x) < q.hw && Math.abs(b.y - c.y) < q.hh) { emit(m, F.spark, b.x, b.y, q.d - q.hd - 0.3, { a: 1 }); return false; }
    }
    if (m.d > 8800 && b.y < -39.5) { emit(m, F.spark, b.x, -39.4, b.d, { a: 1 }); return false; }
    return true;
  });
}
