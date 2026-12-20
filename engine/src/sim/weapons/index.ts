// sim/weapons — the ship's guns (fire, heat, overheat), the shield button (tap: polarity,
// hold: railgun), the missile button (hold: ping, lock; press again: fire) and the
// salvage drones. Reads the energy split, never changes how it is set.
//
// Interface: weaponsStep(g, ctl) once a tick, launchDrone(g, ...) on a kill.

import type { Game } from "../game/types.ts";
import { damageFoe, lockable } from "../enemies/index.ts";
import { type Energy, WEAPONS, SHIELDS, over, share, addHeat, shieldAbs, spendShield, payDrone } from "../energy/index.ts";

const HZ = 120;
const DT = 1 / HZ;
const SHOT_V = 540; // rounds fly this much faster than the ship
const RANGE = 900;
const GUN_X = 0.62, GUN_Y = 0.12;
const TAP = 26; // a shorter shield press flips polarity
const MIS_MAX = 6, MIS_EVERY = 6 * HZ;

export interface WeaponsIn {
  sx: number; sy: number; speed: number;
  fire: boolean; // held, and not selecting with the power button
  shield: boolean; shieldUp: boolean; // held; released this tick
  missile: boolean; missileDown: boolean; missileUp: boolean;
  powerHeld: boolean;
}

/** Damage of one round, from the weapons' share: overload hits much harder. */
export const roundDamage = (e: Energy) => (over(e, WEAPONS) ? 2.2 : 0.6 + 1.2 * share(e, WEAPONS));
/** Rounds per volley: 1, 2 when the guns run hot (heat above 70 %), doubled in overload. */
export const guns = (e: Energy) => (e.bar[2] > 0.7 ? 2 : 1) * (over(e, WEAPONS) ? 2 : 1);

export function weaponsStep(g: Game, c: WeaponsIn) {
  const e = g.e;
  // ── guns ──
  if (g.gunCd > 0) g.gunCd--;
  if (c.fire && !c.powerHeld && !e.locked && share(e, WEAPONS) > 0 && g.gunCd <= 0) {
    const n = guns(e), dmg = roundDamage(e);
    for (let i = 0; i < n; i++) {
      g.gunSide = (g.gunSide + 1) % 4;
      const sx = g.gunSide & 1 ? GUN_X : -GUN_X, sy = g.gunSide & 2 ? GUN_Y : -GUN_Y;
      g.shots.push({ x: c.sx + sx, y: c.sy + sy, a: g.d + 1.5, vx: 0, vy: 0, va: c.speed + SHOT_V, dmg, life: Math.round((RANGE / SHOT_V) * HZ), k: n });
    }
    addHeat(e, (over(e, WEAPONS) ? 1.3 : 2.6) * n);
    if (e.locked) g.ev.overheat++;
    g.gunCd = 13;
    g.ev.shots++;
  }
  // rounds fly and hit the first thing in their way
  for (const s of g.shots) {
    const a0 = s.a;
    s.a += s.va * DT;
    s.life--;
    for (const f of g.foes) {
      if (f.hp <= 0 || f.t === "wall") continue;
      if (f.a < a0 - f.r || f.a > s.a + f.r) continue;
      const dx = f.x - s.x, dy = f.y - s.y, r = f.r + 0.35;
      if (dx * dx + dy * dy < r * r) {
        damageFoe(g, f, s.dmg);
        s.life = 0;
        g.fx.push({ k: "spark", x: s.x, y: s.y, a: f.a - f.r * 0.6, t: 0, s: 0.6 });
        break;
      }
    }
  }
  g.shots = g.shots.filter((s) => s.life > 0);

  // ── shield button: tap flips polarity; hold charges the railgun, release fires it ──
  if (c.shield && !c.powerHeld) {
    g.shHold++;
    if (g.shHold > TAP) g.rail = Math.min(e.bar[1], g.rail + 0.75 * DT);
  }
  if (c.shieldUp || (c.powerHeld && g.shHold > 0)) {
    if (!c.powerHeld && g.shHold > 0 && g.shHold <= TAP) g.pol = g.pol === 1 ? 2 : 1;
    else if (!c.powerHeld && g.shHold > TAP && g.rail > 0.02) rail(g, c);
    g.shHold = 0;
    g.rail = 0;
  }

  // ── missiles ──
  if (g.misN < MIS_MAX && --g.misT <= 0) { g.misN++; g.misT = MIS_EVERY; }
  g.locks = g.locks.filter((id) => g.foes.some((f) => f.id === id && f.hp > 0));
  if (c.missileDown && !c.powerHeld) {
    if (g.locks.length) {
      for (const id of g.locks) {
        if (g.misN <= 0) break;
        g.misN--;
        const side = g.mis.length % 2 ? 1 : -1;
        g.mis.push({ x: c.sx + side * 0.9, y: c.sy + 0.5, a: g.d, vx: side * 18, vy: 26, va: c.speed + 40, tgt: id, life: 5 * HZ, trail: [] });
        g.ev.launch++;
      }
      g.locks = [];
      g.misFired = true;
    } else g.ping = 1;
  }
  if (c.missile && !g.misFired && g.ping > 0) {
    g.ping++;
    for (const f of g.foes) {
      const rel = f.a - g.d;
      if (!lockable(f) || rel < 20 || rel > RANGE || g.locks.length >= g.misN || g.locks.includes(f.id)) continue;
      const cone = (x: number, y: number, r2: number) => Math.hypot(x - c.sx, y - c.sy) < 3.5 + f.r + r2 * 0.045;
      // on the mark, or on its trail (where it was, fixed in space)
      let hit = cone(f.x, f.y, rel);
      for (let i = 0; !hit && i < f.hist.length; i += 3) { const r2 = f.hist[i + 2] - g.d; hit = r2 > 20 && cone(f.hist[i], f.hist[i + 1], r2); }
      if (hit) { g.locks.push(f.id); g.ev.locks++; }
    }
  }
  if (c.missileUp) {
    if (g.ping > 0) { g.pingFade = HZ; g.lockT = 4 * HZ; }
    g.ping = 0;
    g.misFired = false;
  }
  if (g.pingFade > 0) g.pingFade--;
  if (g.ping === 0 && g.locks.length && --g.lockT <= 0) g.locks = [];
  for (const m of g.mis) {
    const f = g.foes.find((x) => x.id === m.tgt && x.hp > 0);
    m.life--;
    if (f) {
      const dx = f.x - m.x, dy = f.y - m.y, da = f.a - m.a, L = Math.hypot(dx, dy, da) || 1;
      const k = 1 - Math.exp(-7 * DT), v = 300;
      m.vx += ((dx / L) * v - m.vx) * k;
      m.vy += ((dy / L) * v - m.vy) * k;
      m.va += (f.va + (da / L) * v - m.va) * k;
      if (L < f.r + 1.6) { damageFoe(g, f, 9); m.life = 0; g.fx.push({ k: "boom", x: m.x, y: m.y, a: m.a, t: 0, s: 1.2 }); }
    }
    m.x += m.vx * DT; m.y += m.vy * DT; m.a += m.va * DT;
    if (m.life % 3 === 0) { m.trail.push(Math.round(m.x * 10) / 10, Math.round(m.y * 10) / 10, Math.round(m.a * 10) / 10); if (m.trail.length > 45) m.trail.splice(0, 3); }
  }
  g.mis = g.mis.filter((m) => m.life > 0);

  // ── salvage drones: out to the wreck, back to the ship, pay by the split at launch ──
  for (const d of g.drones) {
    const tx = d.back ? c.sx : d.tx, ty = d.back ? c.sy - 0.4 : d.ty, ta = d.back ? g.d : d.ta;
    const dx = tx - d.x, dy = ty - d.y, da = ta - d.a, L = Math.hypot(dx, dy, da);
    const v = (d.back ? c.speed + 220 : 260) * DT;
    if (L <= v + 0.8) {
      if (!d.back) d.back = true;
      else { payDrone(e, 7, d.split); g.ev.drone++; d.ta = NaN; }
    } else { d.x += (dx / L) * v; d.y += (dy / L) * v; d.a += (da / L) * v; }
  }
  g.drones = g.drones.filter((d) => !Number.isNaN(d.ta));
}

/** The railgun: one hit-scan round along the aim line, as strong as the shield spent on it. */
function rail(g: Game, c: WeaponsIn) {
  const e = g.e;
  const spent = Math.min(shieldAbs(g.e), g.rail * share(e, SHIELDS) * 100);
  spendShield(e, spent);
  const dmg = 3 + spent * 1.4;
  let best = null as null | (typeof g.foes)[number];
  for (const f of g.foes) {
    const rel = f.a - g.d;
    if (f.hp <= 0 || f.t === "wall" || rel < 0 || rel > RANGE * 1.3) continue;
    if (Math.hypot(f.x - c.sx, f.y - c.sy) < f.r + 1.2 && (!best || f.a < best.a)) best = f;
  }
  if (best) damageFoe(g, best, dmg);
  g.fx.push({ k: "rail", x: c.sx, y: c.sy, a: g.d + 2, t: 0, s: spent, x2: c.sx, y2: c.sy, a2: best ? best.a : g.d + RANGE * 1.3 });
  g.ev.rail++;
}

/** A kill sends a drone from the ship to the wreck (at most six out). */
export function launchDrone(g: Game, sx: number, sy: number, x: number, y: number, a: number) {
  if (g.drones.length >= 6) return;
  g.drones.push({ x: sx, y: sy - 0.4, a: g.d, tx: x, ty: y, ta: a, back: false, split: [...g.e.pt] });
}
