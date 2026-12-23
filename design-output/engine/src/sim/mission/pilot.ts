// pilot.ts — a pilot with human limits, for the bench and for ?demo. It sees the world as it
// was 250 ms ago, its aim is off by up to 3 % (a new error every half second), and it has a
// keyboard: every control is on or off. It does not know the level; it does what the game shows.
import type { World } from "../world.ts";
import { type Packed, BTN } from "../../core/input.ts";
import { K, S, type Enemy } from "./types.ts";
import { lead, solidAt, rockHits, G, SIZE, stickFor } from "./player.ts";
import { SOLIDS, ROOM, CORE } from "./level1.ts";
import { over, tipped } from "./energy.ts";
import { rayNear, coreOpen } from "./boss.ts";
import { seen } from "./see.ts";
import { along, clamp } from "./util.ts";
import { shown, weak } from "./weak.ts";
import { ARM, ARMS, MID, THICK, armOf, global, hole, inSight, local, part } from "./room.ts";

export function createPilot(seed: number, delay = 30) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const q: Packed[] = []; // decisions wait here for the reaction time
  let n = 0, ex = 0, ey = 0, kx = 0, ky = 0, chord: { axis: number; t: number } | null = null, tap = 0, railT = 0, misT = 0, misHold = 0, flickAt = -999, flakT = 0, away = false, goal = -1, lined = false;
  let cur: Packed = [0, 0, 0, 0, 0];

  function decide(w: World): Packed {
    const m = w.m!, s = w.ship;
    if (n % 60 === 0) { ex = (rnd() * 2 - 1) * 0.03; ey = (rnd() * 2 - 1) * 0.03; }
    let btn = 0, boost = 0;
    // ── where to be ──
    const [hw, lo, hi] = along(ROOM, m.d);
    let tx = 0, ty = 2, urgent = 0;
    let best = null as null | (typeof m.e)[number], bs = 1e9;
    const free = m.arena === 1, down = m.mode === 5;
    for (const e of m.e) {
      if (e.hp <= 0 || e.t < 0 || e.k === K.hunter || (e.k >= K.node && e.k <= K.spine && e.s) || (weak(e) && !shown(w, e))) continue; if (e.k === K.cell) { const P = seen(w, e.x, e.y, e.d); if (P[2] > 12 && inSight(w, e)) { best = e; bs = -1e9; } continue; }
      const P = seen(w, e.x, e.y, e.d), r = P[2];
      if (r < 20 || r > 520 || (e.k === K.core && tipped(m) !== 2) || !inSight(w, e)) continue;
      // on the way down: what will reach you first, then what is nearest to where you aim
      const L = lead(w, e), c = Math.hypot(L.x - (down ? m.aim.x : 0), L.y - (down ? m.aim.y : 0)) * 260 + r * (e.k === K.rocket || e.k === K.swarmer ? 0.6 : 0.35) - (e.k === K.rocket ? 260 - r * 0.4 : e.k === K.swarmer ? 60 : e.k === K.core ? 900 : 0) + (e.k === K.platform || e.k === K.frigate ? 90 : 0);
      if (c < bs) { bs = c; best = e; }
    }
    let ax = 0, ay = 0;
    if (best) {
      const L = lead(w, best);
      ax = L.x + ex; ay = L.y + ey;
      // fly so that the target sits ahead; big ones from the side
      tx = Math.max(-hw, Math.min(hw, L.X)); ty = Math.max(lo, Math.min(hi, L.Y));
      if (best.k >= K.turret && best.k <= K.frigate) { tx = L.X * 0.6; ty = L.Y * 0.7; }
    }
    if (free || down) return turret(w, best, ax, ay);
    // what is in the way: keep the nearest clear spot
    for (let i = 0; i < SOLIDS.length; i++) {
      const o = SOLIDS[i], r = o.d - m.d, see = Math.max(110, w.speed * 1.9);
      if (r < -o.hd || r > see + o.hd) continue;
      if (o.t === "rock") {
        if (rockHits(m, i) >= 3) continue;
        const D = Math.hypot(s.x - o.x, s.y - o.y), need = o.r! + 6;
        const t = Math.max(0.1, r / w.speed), px = s.x + s.vx * Math.min(t, 0.5), py = s.y + s.vy * Math.min(t, 0.5);
        if (Math.hypot(px - o.x, py - o.y) < need && r < 120) { urgent = 2; const k = need * 1.6 / (D || 1); tx = o.x + (s.x - o.x || 1) * k; ty = o.y + (s.y - o.y) * k; }
      } else if (o.t !== "bow" && o.t !== "stern") {
        const c = solidAt(o, m), my = o.hh + 6, mx = o.hw + 6;
        if (Math.abs(ty - c.y) < my && Math.abs(tx - c.x) < mx) {
          urgent = 1;
          if (o.hw >= o.hh * 1.2 || o.hw > 58) { const up = c.y + my, dn = c.y - my; ty = (up <= hi && (dn < lo || Math.abs(up - s.y) < Math.abs(dn - s.y))) ? up : dn; }
          else { const rt = c.x + mx, lt = c.x - mx; tx = rt <= hw && (lt < -hw || Math.abs(rt - s.x) < Math.abs(lt - s.x)) ? rt : lt; }
        }
      } else if (r < 160) { const c = solidAt(o, m); if (Math.abs(tx - c.x) < o.hw + 8) { urgent = 1; tx = c.x + Math.sign(-c.x || 1) * (o.hw + 12); } }
    }
    for (const e of m.e) {
      const r = e.d - m.d;
      if ((e.k === K.frigate && Math.abs(r) < 170) && Math.abs(tx - e.x) < 20) { urgent = 1; tx = e.x - Math.sign(e.x || 1) * 26; }
      if ((e.k === K.platform && r > -20 && r < 160) && Math.abs(tx - e.x) < 24 && Math.abs(s.y - e.y) < 16) { urgent = 1; tx = e.x - Math.sign(e.x || 1) * 30; }
    }
    // shots about to hit: step aside
    for (const b of m.b) {
      const r = b.d - m.d, v = Math.max(30, w.speed - b.vd);
      if (r < 4 || r > 90) continue;
      const t = r / v, X = b.x + b.vx * t - s.x - s.vx * t * 0.6, Y = b.y + b.vy * t - s.y - s.vy * t * 0.6;
      if (b.k >= S.blue) { if (b.k - S.blue !== m.pol && t < 0.7 && Math.hypot(X, Y) < 5 && tap <= 0 && rnd() < 0.5) tap = 8; continue; }
      if (Math.hypot(X, Y) < 4.5) { if (!urgent) { tx = s.x - Math.sign(X || rnd() - 0.5) * 16; ty = s.y - Math.sign(Y || rnd() - 0.5) * 9; } if (b.k === S.small && rnd() < 0.02) btn |= BTN.dash; }
    }
    // ── keys: pushed or not ──
    const dx = tx - (s.x + s.vx * 0.16), dy = ty - (s.y + s.vy * 0.16), dead = urgent ? 1.6 : 3.2;
    kx = Math.abs(dx) < dead ? 0 : Math.sign(dx); ky = Math.abs(dy) < dead ? 0 : Math.sign(dy);
    const aiming = best && !urgent && Math.hypot(ax, ay) < 0.4;
    if (aiming) { if (Math.abs(ax) > 0.08) kx = Math.abs(ax - m.aim.x) > 0.05 && Math.abs(ax) > Math.abs(m.aim.x) ? Math.sign(ax) : 0; if (Math.abs(ay) > 0.08) ky = Math.abs(ay - m.aim.y) > 0.05 && Math.abs(ay) > Math.abs(m.aim.y) ? Math.sign(ay) : 0; }
    // ── guns ──
    if (best && Math.hypot(ax - m.aim.x, ay - m.aim.y) < 0.24 && m.heat < 0.93 && !m.jam && railT <= 0) btn |= BTN.fire;
    // ── power: what the moment asks for ──
    let want = -1;
    if (m.zone >= 0) want = m.zone;
    else if (m.flak > 0 || m.hint === 2 || flakT > 0) { want = 1; flakT = m.flak > 0 || m.hint === 2 ? 150 : flakT - 1; }
    else if (m.hull < 0.45 && m.shield < 0.4) want = 1;
    else if (best && (best.k === K.platform || best.k === K.frigate || best.k === K.emitter) && m.shield * m.pw[1] > 0.05) want = 2;
    const has = m.zone >= 0 ? tipped(m) === want : want < 0 ? !over(m, 0) && !over(m, 1) && !over(m, 2) : over(m, want);
    if (!has && !chord && n - flickAt > 90) { chord = { axis: want, t: 0 }; flickAt = n; }
    if (chord) {
      btn &= ~(BTN.fire | BTN.shield | BTN.missile); boost = 0;
      const t = chord.t++;
      if (chord.axis < 0) { if (t < 9) btn |= BTN.power; }
      else { if (t < 30) btn |= BTN.power; if (t >= 10 && t < 22) { if (chord.axis === 2) btn |= BTN.fire; else if (chord.axis === 1) btn |= BTN.shield; else boost = 255; } }
      if (t > 36) chord = null;
    } else {
      if (tap > 0) { tap--; if (tap > 0 && railT <= 0) btn |= BTN.shield; }
      if (railT > 0) { railT--; if (railT > 8) btn |= BTN.shield; }
      if (m.mode === 3 || (m.mode === 0 && m.boost > 0.9 && !best && !urgent && m.d > 6900 && m.d < 7200)) boost = 255;
      // missiles at clusters and the big ones
      if (misHold > 0) { misHold--; btn |= BTN.missile; if (misHold === 0) misT = 24; }
      else if (misT > 0) { misT--; if (misT < 9 && m.locks.length) btn |= BTN.missile; if (misT === 0) flickAt = n; }
      else if (m.mis >= 4 && best && n - flickAt > 160 && m.mode !== 3) misHold = 70;
    }
    return [kx * 127, -ky * 127, boost, 0, btn];
  }
  /** Flying freely in the reactor, and as a gun: the stick turns the view (and aims within it). */
  function turret(w: World, best: Enemy | null, ax: number, ay: number): Packed {
    const m = w.m!, s = w.ship, free = m.arena === 1, gun = tipped(m) === 2; let btn = 0, boost = 0;
    let want = free ? (rayNear(w) ? 1 : coreOpen(w) || (gun && m.risk === 3) ? 2 : -1) : 2, X = 0, Y = 0, br = 0;
    const inArm = free && m.arm >= 0;
    if (inArm) {
      // in an arm: from gate to gate, slowly where it has to be, on its side where it is narrow
      const i = m.arm, [p, u] = local(i, s.x, m.d - CORE), where = part(p, u); let to = [p, u], y = 0, bank = false, aimed = false; want = -1;
      if (where === 0) {
        const g = ARMS[i].gates.find((q) => q.p + THICK > p); to = [p + 40, -ARM.leg];
        if (g) { const h = hole(g, m.t), then = hole(g, m.t + ((g.p - p) / Math.max(12, w.speed)) * 120); to = [Math.max(g.p, p + 12), -ARM.leg + h.u]; y = h.y; bank = g.kind === "slot" && g.p - p < 75; const off = Math.abs(u - to[1]) + Math.abs(s.y - ARMS[i].y - y); br = g.p - p < (g.kind === "slot" ? 40 : 52) && (off > (g.kind === "slot" ? 0.7 : 1.4) || (g.kind === "shutter" && (then.w < 3 || h.w < 2.4))) ? 1 : 0; }
        else if (p > ARM.out - 30) br = 0.6;
      } else if (where === 1) { const alive = (m.boss.cells >> i) & 1; to = u < ARM.leg - 28 ? [MID, ARM.cell] : [p - 30, ARM.leg]; br = alive && u < ARM.leg - 28 && u > -70 ? 1 : 0.6; if (alive && best && armOf(best) === i && u < ARM.leg - 28) { [X, Y] = stickFor(w, ax * 1.0, ay * 1.0); if (Math.hypot(ax - m.aim.x, ay - m.aim.y) < 0.14 && m.heat < 0.93 && !m.jam) btn |= BTN.fire; aimed = true; } }
      else to = [p - 40, ARM.leg];
      if (!aimed) {
        const [gx, gz] = global(i, to[0], to[1]), q = turnTo(w, gx, gz); X = clamp(q * 2.2, -1, 1); if (Math.abs(q) < 0.03) X = 0; const dy = ARMS[i].y + y - s.y - s.vy * 0.4; Y = Math.abs(dy) < 0.5 ? 0 : clamp(dy * 0.4, -1, 1);
        if (bank) { btn |= BTN.bank; if (!m.side) X = 0.4 * (Math.sign(X) || 1); }
      }
    } else if (free && !gun && m.boss.cells && want < 0) {
      // to the next shield reactor: round the core, before the way in, and in
      if (goal < 0 || !((m.boss.cells >> goal) & 1)) { let bd = 1e9; for (let i = 0; i < 4; i++) if ((m.boss.cells >> i) & 1) { const [x, z] = global(i, 280, -ARM.leg), D = Math.hypot(x - s.x, z - m.d + CORE); if (D < bd) { bd = D; goal = i; } } }
      // the reticle goes on its mouth, the ship follows; round the core if that stands between; from too close beside it, out again first
      const z = m.d - CORE, [p, u] = local(goal, s.x, z), off = Math.abs(u + ARM.leg); if (off > 45 && p > 250) lined = false; else if (off < 45 + Math.max(0, 200 - p) * 0.8 || p < 60) lined = true;
      let [gx, gz] = global(goal, lined ? 392 : 90, -ARM.leg), gy = ARMS[goal].y;
      const dx = gx - s.x, dz = gz - z, L = Math.hypot(dx, dz) || 1, k = clamp(-(s.x * dx + z * dz) / (L * L), 0, 1), cx = s.x + dx * k, cz = z + dz * k, C = Math.hypot(cx, cz); if (C < 105 && L > 60 && k > 0) { gx = (cx / (C || 1)) * 170; gz = (cz / (C || 1)) * 170; }
      const q = turnTo(w, gx, gz), D = Math.hypot(gx - s.x, gz - z); [X, Y] = stickFor(w, Math.tan(clamp(q, -1.1, 1.1)) * 1.3, clamp(((gy - s.y - s.vy * 0.3) / Math.max(40, D)) * 1.4, -0.7, 0.7)); br = Math.abs(q) > 1 ? 1 : 0;
      if (best && Math.hypot(ax - m.aim.x, ay - m.aim.y) < 0.15 && m.heat < 0.93 && !m.jam) btn |= BTN.fire;
    } else if (free) {
      // runs at the core: in with all power in the guns, past it before you are on it, out, round, and in again
      const z = m.d - CORE, R = Math.hypot(s.x, z), P = seen(w, 0, 0, CORE); if (R < 130) away = true; else if (R > 270) away = false;
      const side = P[0] > 0 ? -1 : 1, q = away ? Math.atan2(P[0], P[2]) + side * 1.9 : Math.atan2(P[0], P[2]); let y = clamp(((away ? 20 : 0) - s.y - s.vy * 0.3) / 120, -0.6, 0.6), x = Math.tan(clamp(Math.atan2(Math.sin(q), Math.cos(q)), -1.1, 1.1)) * 1.3;
      want = rayNear(w) ? 1 : !away && Math.abs(q) < 0.8 ? 2 : gun ? 2 : -1;
      if (best && (!away || best.k !== K.core)) { x = ax; y = ay; if (Math.hypot(ax - m.aim.x, ay - m.aim.y) < 0.1 + (SIZE[best.k] * 0.6) / Math.max(30, seen(w, best.x, best.y, best.d)[2]) && !m.jam && m.heat < 0.95) btn |= BTN.fire; }
      [X, Y] = stickFor(w, x, y); br = !away && Math.abs(q) > 1 ? 1 : 0;
    } else if (best) {
      // (a thumb on a stick: it can hold any place, a little late and a little off)
      const wide = SIZE[best.k] * 0.6 / Math.max(30, seen(w, best.x, best.y, best.d)[2]);
      [X, Y] = stickFor(w, ax, ay);
      if (Math.hypot(ax - m.aim.x, ay - m.aim.y) < 0.1 + wide) btn |= BTN.fire;
    } else if (m.look !== undefined && Math.abs(m.dv.sw) > 0.1) X = Math.sign(m.dv.sw);
    const has = want < 0 ? !over(m, 0) && !over(m, 1) && !over(m, 2) : tipped(m) === want;
    if (!has && !chord && n - flickAt > 45 && (free || m.mt > 5.5 * 120)) { chord = { axis: want, t: 0 }; flickAt = n; }
    if (chord) {
      btn = 0; const t = chord.t++;
      if (chord.axis < 0) { if (t < 9) btn |= BTN.power; }
      else { if (t < 30) btn |= BTN.power; if (t >= 10 && t < 22) { if (chord.axis === 2) btn |= BTN.fire; else if (chord.axis === 1) btn |= BTN.shield; else boost = 255; } }
      if (t > 36) chord = null;
    }
    return [Math.round(X * 127), Math.round(-Y * 127), boost, br * 255, btn];
  }
  /** How far to the right you have to turn to fly there (x, z in the chamber). */
  const turnTo = (w: World, x: number, z: number) => { const dx = x - w.ship.x, dz = z - (w.m!.d - CORE), l = w.m!.look, f = -Math.sin(l) * dx + Math.cos(l) * dz, r = Math.cos(l) * dx + Math.sin(l) * dz; return Math.atan2(r, f) + w.m!.wy * 0.25; };

  /** The keys at this tick. */
  return function pilot(w: World): Packed {
    n++;
    if (w.scene === "title") return n % 120 === 60 ? [0, 0, 0, 0, BTN.start | BTN.game] : [0, 0, 0, 0, 0];
    if (w.scene !== "level" || !w.m) { q.length = 0; return [0, 0, 0, 0, 0]; }
    q.push(decide(w));
    if (q.length > delay) cur = q.shift()!;
    return cur;
  };
}
void G;
