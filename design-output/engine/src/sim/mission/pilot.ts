// pilot.ts — a pilot with human limits, for the bench and for ?demo. It sees the world as it
// was 250 ms ago, its aim is off by up to 3 % (a new error every half second), and it has a
// keyboard: every control is on or off. It does not know the level; it does what the game shows.
import type { World } from "../world.ts";
import { type Packed, BTN } from "../../core/input.ts";
import { K, S, type Enemy } from "./types.ts";
import { lead, solidAt, rockHits, G, SIZE, stickFor } from "./player.ts";
import { SOLIDS, roomAt, CORE } from "./level1.ts";
import { over, tipped } from "./energy.ts";
import { rayNear, coreOpen } from "./boss.ts";
import { seen } from "./see.ts";
import { clamp } from "./util.ts";
import { KINDS } from "./kinds.ts";
import { TURRET } from "./saucerplay.ts";
import { shown, weak } from "./weak.ts";
import { ARMS, HEART, alive, armOf, at, find, hole, inSight, part, place } from "./room.ts";

export function createPilot(seed: number, delay = 30) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const q: Packed[] = []; // decisions wait here for the reaction time
  let last = -1, n = 0, ex = 0, ey = 0, kx = 0, ky = 0, chord: { axis: number; t: number } | null = null, tap = 0, railT = 0, misT = 0, misHold = 0, flickAt = -999, flakT = 0, away = false, goal = -1, lined = false;
  let cur: Packed = [0, 0, 0, 0, 0];

  function decide(w: World): Packed {
    const m = w.m!, s = w.ship;
    if (n % 60 === 0) { ex = (rnd() * 2 - 1) * 0.03; ey = (rnd() * 2 - 1) * 0.03; }
    let btn = 0, boost = 0;
    // ── where to be ──
    const [hw, lo, hi] = roomAt(m.d);
    let tx = 0, ty = 2, urgent = 0;
    let best = null as null | (typeof m.e)[number], bs = 1e9;
    const free = m.arena === 1, down = m.mode === 5;
    for (const e of m.e) {
      if (e.hp <= 0 || e.t < 0 || e.k === K.hunter || (e.k >= K.node && e.k <= K.spine && e.s) || (weak(e) && !shown(w, e)) || KINDS[e.k]?.hidden?.(w, e)) continue; if (e.k === K.cell) { const P = seen(w, e.x, e.y, e.d); if (P[2] > 12 && inSight(w, e)) { best = e; bs = -1e9; } continue; }
      const P = seen(w, e.x, e.y, e.d), r = P[2];
      if (r < 20 || r > 520 || (e.k === K.core && tipped(m) !== 2) || !inSight(w, e)) continue;
      // on the way down: what will reach you first, then what is nearest to where you aim
      const L = lead(w, e), c = Math.hypot(L.x - (down ? m.aim.x : 0), L.y - (down ? m.aim.y : 0)) * 260 + r * (e.k === K.rocket || e.k === K.swarmer ? 0.6 : 0.35) - (e.k === K.rocket ? 260 - r * 0.4 : e.k === K.swarmer ? 60 : e.k === K.core ? 900 : 0) + (e.k === K.platform || e.k === K.frigate ? 90 : e.k === TURRET ? (e.id === last ? -170 : -90) : 0);
      if (c < bs) { bs = c; best = e; }
    }
    last = best ? best.id : -1; // (it stays with one of the saucer's guns until that is gone)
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
    else if (best && (best.k === K.platform || best.k === K.frigate || best.k === K.emitter || best.k === TURRET) && m.shield * m.pw[1] > 0.05) want = 2;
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
      const i = m.arm, A = ARMS[i], dir = m.was[3] ?? 1, [S, off, up] = find(i, s.x, s.y, m.d - CORE, m.was[1] ?? 0), where = part(i, S), stands = alive(m, i); let go = 26, side = 0, y = 0, bank = false, aimed = false; want = -1;
      if (where !== 1) {
        const g = A.gates.filter((q) => (q.s - S) * dir > -q.len / 2 - 1).sort((p, q) => (p.s - q.s) * dir)[0], far = g ? (g.s - S) * dir - g.len / 2 : 999;
        // a press: whether it stands open for as long as you need to get through, from here with that much brake (a person sees it from afar and feels that)
        const open = (v: number, b: number) => { let x = 0, t = 0; const to = 48 - 29 * b, end = far + g!.len + 3; while (x < end && t < 8) { v += clamp(to - v, -1.4, 0.7); x += v * 0.05; t += 0.05; if (x > far - 2 && hole(i, g!, m.t + t * 120).w < 2.9) return false; } return true; };
        if (g && far < 85) { const h = hole(i, g, m.t), miss = g.kind === "shutter" ? Math.abs(off) - 3 : Math.abs(off - h.u) + Math.abs(up - h.y); side = h.u * dir; y = h.y; bank = g.kind === "slot" && far < 62; go = clamp(far + 4, 12, 26); br = far > 0 && ((far < (g.kind === "slot" ? 34 : 46) && miss > (g.kind === "slot" ? 0.8 : 1.6)) || (g.kind === "shutter" && far < 80 && !open(w.speed, 0) && (open(w.speed, 1) || !open(w.speed, 0.5)))) ? 1 : 0; }
        else if ((where === 0 && S > A.hall[0] - 30) || (dir < 0 && where === 2 && stands && S < A.hall[1] + 40)) br = 0.6;
      } else {
        const left = m.e.filter((e) => e.k === K.cell && armOf(e) === i && (A.cells[e.mi][0] - S) * dir > 12), c = A.cells.find((q) => (q[0] - S) * dir > -8); if (c) side = (c[1] > 0 ? -1 : 1) * dir * Math.max(0, A.r + 7 - Math.abs(c[1]));
        br = stands && left.length ? 1 : 0.4; if (stands && left.length && best && armOf(best) === i) { [X, Y] = stickFor(w, ax, ay); if (Math.hypot(ax - m.aim.x, ay - m.aim.y) < 0.14 && m.heat < 0.93 && !m.jam) btn |= BTN.fire; const near = c ? (c[0] - S) * dir : 99; aimed = near > 34; }
      }
      if (!aimed) {
        const [gx, gy, gz] = place(i, S + go * dir, side * dir, y), q = turnTo(w, gx, gz); X = clamp(q * 2.2, -1, 1); if (Math.abs(q) < 0.03) X = 0; Y = stickFor(w, 0, clamp((gy - s.y - s.vy * 0.12) / Math.max(20, go), -0.6, 0.6))[1]; if (bank && Math.abs(up) < A.t[0] * 0.5) Y = 0;
        if (bank) { btn |= BTN.bank; if (!m.side) X = 0.4 * (Math.sign(X) || 1); }
      }
    } else if (free && !gun && m.boss.cells && want < 0) {
      // to the next shield reactor: round the core, before the way in, and in
      const z = m.d - CORE, way = (i: number) => { const back = m.boss.doors[i] > 0.95, S = back ? ARMS[i].len : 0, q = at(i, S), k = back ? -1 : 1; return { x: q.x, y: q.y, z: q.z, fx: -Math.sin(q.h) * k, fz: Math.cos(q.h) * k }; };
      if (goal < 0 || !alive(m, goal)) { let bd = 1e9; for (let i = 0; i < 4; i++) if (alive(m, i)) { const q = way(i), D = Math.hypot(q.x - q.fx * 200 - s.x, q.z - q.fz * 200 - z); if (D < bd) { bd = D; goal = i; } } }
      // the reticle goes on its mouth, the ship follows; round the core if that stands between; from too close beside it, out again first
      const W = way(goal), dx0 = s.x - W.x, dz0 = z - W.z, far = -(dx0 * W.fx + dz0 * W.fz), off = Math.abs(dx0 * W.fz - dz0 * W.fx); if (off > 45 && far < 170) lined = false; else if (off < 45 + Math.max(0, far - 200) * 0.5) lined = true;
      let gx = lined ? W.x + W.fx * 12 : W.x - W.fx * 330, gz = lined ? W.z + W.fz * 12 : W.z - W.fz * 330, gy = W.y;
      const dx = gx - s.x, dz = gz - z, L = Math.hypot(dx, dz) || 1, k = clamp(-(s.x * dx + z * dz) / (L * L), 0, 1), cx = s.x + dx * k, cz = z + dz * k, C = Math.hypot(cx, cz); if (C < HEART.near + 25 && L > 60 && k > 0) { gx = (cx / (C || 1)) * 230; gz = (cz / (C || 1)) * 230; }
      const q = turnTo(w, gx, gz), D = Math.hypot(gx - s.x, gz - z); [X, Y] = stickFor(w, Math.tan(clamp(q, -1.1, 1.1)) * 1.3, clamp(((gy - s.y - s.vy * 0.3) / Math.max(40, D)) * 1.4, -0.7, 0.7)); br = Math.abs(q) > 1 ? 1 : 0;
      if (best && Math.hypot(ax - m.aim.x, ay - m.aim.y) < 0.15 && m.heat < 0.93 && !m.jam) btn |= BTN.fire;
    } else if (free) {
      // runs at the core: in with all power in the guns, past it before you are on it, out, round, and in again
      const z = m.d - CORE, R = Math.hypot(s.x, z), P = seen(w, 0, 0, CORE); if (R < HEART.near + 70) away = true; else if (R > 460) away = false;
      const side = P[0] > 0 ? -1 : 1, q = away ? Math.atan2(P[0], P[2]) + side * 1.9 : Math.atan2(P[0], P[2]); let y = clamp(((away ? 20 : 0) - s.y - s.vy * 0.3) / 120, -0.6, 0.6), x = Math.tan(clamp(Math.atan2(Math.sin(q), Math.cos(q)), -1.1, 1.1)) * 1.3;
      want = rayNear(w) ? 1 : !away && Math.abs(q) < 0.8 ? 2 : gun ? 2 : -1;
      if (best && (best.k === K.core ? !away : Math.hypot(ax - x, ay - y) < (away ? 0.7 : 0.25))) { x = ax; y = ay; if (Math.hypot(ax - m.aim.x, ay - m.aim.y) < 0.1 + (SIZE[best.k] * 0.6) / Math.max(30, seen(w, best.x, best.y, best.d)[2]) && !m.jam && m.heat < 0.95) btn |= BTN.fire; }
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
