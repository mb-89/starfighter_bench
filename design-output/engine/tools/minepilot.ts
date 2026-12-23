// minepilot.ts — somebody who knows the mine: a pilot for its fences, crushers and slits, for the deep shaft, and for its two bosses
// (tools/mine.ts). It sees the world 170 ms late, its aim is a little off, it holds the stick with
// a thumb. What moves by a clock it reckons ahead a second and a half, as one does who has seen the beat of it.
import type { World } from "../src/sim/world.ts";
import { BTN, type Packed } from "../src/core/input.ts";
import { K, type Enemy } from "../src/sim/mission/types.ts";
import { SIZE, lead, rockHits, solidAt, stickFor } from "../src/sim/mission/player.ts";
import { roomAt, SOLIDS } from "../src/sim/mission/level1.ts";
import { over, tipped } from "../src/sim/mission/energy.ts";
import { seen } from "../src/sim/mission/see.ts";
import { MINE } from "../src/sim/mission/spurs.ts";
import { CAVE, CURTAINS, FENCES, SLITS, beamAt } from "../src/sim/mission/mine.ts";
import { burns } from "../src/sim/mission/mineplay.ts";
import { beams, cage, mid } from "../src/sim/mission/digger.ts";
import { FOLDS, HOLES, SLAB, SLABS, WAVES, inSlot } from "../src/sim/mission/deep.ts";
import { LIMB, lance, limbOf } from "../src/sim/mission/queen.ts";
import { KINDS } from "../src/sim/mission/kinds.ts";
import { inSight } from "../src/sim/mission/room.ts";

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), A = MINE.at;
export function createMinePilot(seed: number, delay = 20) {
  let a = seed >>> 0; const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const q: Packed[] = []; let n = 0, ex = 0, ey = 0, tx = 0, ty = 0, cost = 0, chord: { axis: number; t: number } | null = null, flickAt = -99, tap = 0, ping = 0, fired = -999, cur: Packed = [0, 0, 0, 0, 0], away = 0, hole = 0, side = 1, orb = 1, load = 0, railed = 0, tapped = -99;

  /** What it costs to go to (x, y) from here, over the next second and a half. */
  function price(w: World, near: { d: number; f: (x: number, y: number, t: number) => number }[], x: number, y: number): number {
    const m = w.m!, s = w.ship, late = delay / 120; let c = 0; for (const h of near) {
      const r = h.d - m.d, t = r / Math.max(30, w.speed), u = Math.max(0, t - late), go = 42 * u, sx = s.x + s.vx * Math.min(late, t), sy = s.y + s.vy * Math.min(late, t), X = x - sx, Y = y - sy, px = sx + clamp(X, -go, go), py = sy + clamp(Y, -go * 0.86, go * 0.86);
      c += h.f(px, py, m.t + t * 120) * (1.2 - Math.min(1, t / 2));
    } return c;
  }
  const soft = (gap: number, want: number) => (gap >= want ? 0 : gap <= 0 ? 10 + -gap * 0.3 : 10 * (1 - gap / want));
  function onRail(w: World): Packed {
    const m = w.m!, s = w.ship, at = m.d - A, [hw, lo, hi] = roomAt(m.d + 30); let btn = 0, boost = 0, br = 0, want = -1, bank = false;
    const near: { d: number; f: (x: number, y: number, t: number) => number }[] = [], R = Math.max(100, w.speed * 1.75);
    SOLIDS.forEach((o, i) => { const r = o.d - m.d; if (r < -o.hd - 2 || r > (o.mine === "jaw" ? 210 : R) || o.mine === "slit") return; if (o.t === "rock") { if (rockHits(m, i) >= 3) return; near.push({ d: Math.max(m.d, o.d), f: (x, y) => soft(Math.hypot(x - o.x, y - o.y) - o.r! * 0.93 - 1.5, 4) }); if (o.r! > 9) near.push({ d: Math.max(m.d, o.d - o.r! * 0.5), f: (x, y) => soft(Math.hypot(x - o.x, y - o.y) - o.r! * 0.85 - 1.5, 3) }); }
      else for (const k of [-1, 1]) near.push({ d: Math.max(m.d, o.d + k * o.hd), f: (x, y, t) => { const c = solidAt(o, { t }); return soft(Math.max(Math.abs(x - c.x) - o.hw, Math.abs(y - c.y) - o.hh) - 1.6, 3.5); } }); });
    FENCES.forEach((F, i) => { if (!burns(m, i)) return; for (let j = 0; j < F.n; j++) { const S = A + F.s + j * F.step; if (S < m.d || S > m.d + R) continue; near.push({ d: S, f: (x, y, t) => { const [x0, y0, x1, y1] = beamAt(F, j, t), dx = x1 - x0, dy = y1 - y0, k = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1); return soft(Math.hypot(x0 + dx * k - x, y0 + dy * k - y) - 2.2, 4); } }); } });
    for (const b of m.b) { const v = w.speed - b.vd, t = (b.d - m.d) / Math.max(20, v); if (t > 0.05 && t < 1.2) near.push({ d: m.d + t * w.speed, f: (x, y) => soft(Math.hypot(x - b.x - b.vx * t, y - b.y - b.vy * t) - 2.3, 3) * 0.6 }); }
    for (const L of SLABS) for (const k of [-1, 1]) { const S = A + L.s + k * SLAB.thick; if (S > m.d && S < m.d + R) near.push({ d: S, f: (x, y, t) => soft(-inSlot(L, x, y, t) - 1.5, 2.6) }); }
    const o = m.sp ?? {}, folds: [number, number, number, number][] = o.who === 2 ? [[o.ws, o.wx, o.wy, o.wr], [o.vs, o.vx, o.vy, o.vr]] : WAVES.map((v) => [v.s, v.x, v.y, v.r]);
    for (const [S, X, Y, r] of folds) if (S > at && S < at + 240) near.push({ d: A + S, f: (x, y) => soft(r - 1 - Math.hypot(x - X, y - Y), 3) });
    for (const e of m.e) if (e.k === K.limb && e.hp > 0 && e.d > m.d && e.d < m.d + 260) near.push({ d: e.d, f: (x, y, t) => { const L = limbOf(e, e.t + t - m.t), c = Math.cos(L.a), k = Math.sin(L.a), l = clamp((x - L.x) * c + (y - L.y) * k, 0, L.l); return soft(Math.hypot(x - L.x - c * l, y - L.y - k * l) - LIMB.thick - 1.6, 4); } });
    if (o.who === 2) { const l = lance(o); if (l && l.near > 0.5) near.push({ d: m.d + 25, f: (x, y) => soft(Math.hypot(x - l.x, y - l.y) - 2.5, 4) }); }
    if (n % 5 === 0) {
      let bc = price(w, near, tx, ty) - 0.6; const px = tx, py = ty; let X = tx, Y = ty;
      for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) { const x = (i / 4) * hw * 0.95, y = (lo + hi) / 2 + (j / 3) * ((hi - lo) / 2) * 0.93, c = price(w, near, x, y) + Math.hypot(x - s.x, y - s.y) * 0.012 + Math.hypot(x, y - 2) * 0.004; if (c < bc) { bc = c; X = x; Y = y; } }
      for (let i = 0; i < 12; i++) { const an = rnd() * 6.28, l = 3 + rnd() * 12, x = clamp(px + Math.cos(an) * l, -hw, hw), y = clamp(py + Math.sin(an) * l, lo, hi), c = price(w, near, x, y) + Math.hypot(x - s.x, y - s.y) * 0.012; if (c < bc) { bc = c; X = x; Y = y; } }
      tx = X; ty = Y; cost = bc;
    }
    if (cost > 4 && m.mode !== 3) br = 1; // no way through yet: slower, and it will open
    const Z = SLITS.find((z) => z.s + z.len / 2 + 3 > at && z.s - at < 105); if (Z) { tx = Z.x; if (Z.s - at < 78) bank = true; br = Math.abs(s.x - Z.x) > 1.5 ? 1 : 0.4; }
    const H = FOLDS.find((f) => f.s > at && f.s - at < 230); if (H) { const j = o.fl > 0 ? o.fr : hole; tx = HOLES.x[j]; ty = HOLES.y[j]; cost = Math.min(cost, 0.9); } else if (n % 200 === 0) hole = Math.floor(rnd() * 3);
    const C = CURTAINS.find((c) => c.s > at && c.s - at < 90); if (C && m.pol !== C.pol && n - tapped > 50) { tap = 8; tapped = n; }
    // guns: whatever stands best
    let best: Enemy | null = null, bs = 9e9; for (const e of m.e) { if (e.hp <= 0 || e.t < 0 || KINDS[e.k]?.hidden?.(w, e)) continue; const P = seen(w, e.x, e.y, e.d); if (P[2] < 25 || P[2] > 560) continue; const c = Math.hypot(P[0], P[1]) / P[2] * 300 + P[2] * 0.4 - (e.k === K.head ? 150 : e.k === K.veil ? 260 : e.k === K.queen ? 160 : e.k === K.limb ? 130 : e.k === K.fold ? 60 : e.k === K.brood ? 120 : 0); if (c < bs) { bs = c; best = e; } }
    let X = clamp((tx - s.x - s.vx * 0.17) / 9, -1, 1), Y = clamp((ty - s.y - s.vy * 0.17) / 9, -1, 1);
    if (best) { const L = lead(w, best), ax = L.x + ex, ay = L.y + ey; if (cost < 0.8 && !Z) { const [u, v] = stickFor(w, ax, ay); X = clamp(X * 0.35 + u, -1, 1); Y = clamp(Y * 0.35 + v, -1, 1); } if (Math.hypot(ax - m.aim.x, ay - m.aim.y) < 0.09 + SIZE[best.k] / L.r && m.heat < 0.93 && !m.jam) btn |= BTN.fire; }
    if (o.who === 2 || (H && !(o.fl > 0)) || (at > 9200 && at < 10400)) { // the ping, and what it has found
      if (m.locks.length && ping > 0 && ping < 9000) { ping = 0; fired = n; } if (fired >= 0 && n - fired === 8) btn |= BTN.missile; else if (n - fired > 100) { btn |= BTN.missile; ping++; if (ping > 330) { ping = 0; fired = n + 20 - 100; } } }
    if (o.full && best && (best.k === K.queen || best.k === K.fold) && m.hull > 0.35) want = 2; else if (m.b.some((b) => b.k >= 2 && b.k - 2 !== m.pol && b.d - m.d < 130 && b.d > m.d) && n - tapped > 60) { tap = 8; tapped = n; }
    if (m.b.some((b) => b.k < 2 && Math.hypot(b.x - s.x, b.y - s.y) < 6 && b.d > m.d && b.d - m.d < 70) && rnd() < 0.08) btn |= BTN.dash;
    if (bank) { btn |= BTN.bank; if (!m.side) X = Math.abs(X) > 0.3 ? X : 0.35 * (Z!.x > s.x ? 1 : -1); else if (Math.abs(s.x - Z!.x) < 0.6) X = 0; }
    if (m.mode === 3) { want = 0; boost = Z || cost > 1 ? 0 : 255; br = 0; } else if (m.hull < 0.5 && m.shield < 0.5) want = 1;
    return keys(w, X, Y, br, boost, btn, want);
  }
  function free(w: World): Packed {
    const m = w.m!, s = w.ship, o = m.sp!, z = m.d - CAVE.d, c = mid(o); let btn = 0, want = -1, br = 0, boost = 0, x = 0, y = 0;
    const P = seen(w, ...c), D = Math.hypot(...P), dir = (P: number[]) => Math.atan2(P[0], P[2]);
    let e: Enemy | null = null, bs = 9e9;
    for (const q of m.e) { if (q.hp <= 0 || !inSight(w, q)) continue; const V = seen(w, q.x, q.y, q.d), L = Math.hypot(...V); if (V[2] < 15 || L > 560) continue; const k = Math.abs(dir(V)) * 260 + L * 0.3 - (q.k === K.arm && o.op >> q.mi & 1 ? 200 : 0) - (q.k === K.heart && cage(o) > 0.3 ? 300 : 0); if (k < bs) { bs = k; e = q; } }
    // in at it, and off to the side before it is too close; then round
    const R = Math.hypot(s.x, z); if (D < 135) { if (!away) side = P[0] > 0 ? -1 : 1; away = 1; } else if (R > 430 || (R > 330 && Math.abs(dir(P)) < 1)) away = 0; if (n % 1500 === 0) side = rnd() < 0.5 ? -1 : 1;
    let goal = dir(P); if (away > 0) goal = D < 190 ? dir(P) + side * 1.9 : dir(P) + side * 2.6;
    if (R < CAVE.near + 45) { const V = seen(w, 0, s.y, CAVE.d); goal = dir(V) + (V[0] > 0 ? -1 : 1) * 1.7; }
    x = Math.tan(clamp(Math.atan2(Math.sin(goal), Math.cos(goal)), -1.1, 1.1)) * 1.2; let gy = away > 0 ? c[1] + 30 : c[1];
    // what burns: over it or under it, or the shield
    const B = beams(o, m.t); if (B.length) { const b = B[0], L = Math.hypot(s.x - b.o[0], m.d - b.o[2]), by = b.o[1] + Math.tan(b.e) * L; gy = Math.abs(s.y - by) < 1 ? s.y + 30 * orb : by + Math.sign(s.y - by) * 34; if (gy > CAVE.hi - 6) { gy = by - 34; } if (gy < CAVE.lo + 6) gy = by + 34; if (b.hot || o.u > 90) { const off = Math.abs(s.y - by); if (off < 9 || B.length > 1 || o.at === 7) want = 1; } }
    y = clamp((gy - s.y - s.vy * 0.4) / 110, -0.6, 0.6);
    if (e) { const L = lead(w, e), ax = L.x + ex, ay = L.y + ey, off = Math.hypot(ax - m.aim.x, ay - m.aim.y), close = Math.hypot(L.x, L.y) < 1; if (close && !B.some((b) => b.hot) && away <= 0) { x = ax; if (!B.length) y = ay; } if (off < 0.06 + (SIZE[e.k] * 0.9) / Math.max(30, L.r) && m.heat < 0.95 && !m.jam) btn |= BTN.fire; if (want < 0 && ((e.k === K.arm && o.op >> e.mi & 1) || (e.k === K.heart && cage(o) > 0.2))) want = 2; }
    // charges: the shield of their colour; the small ones: a roll
    for (const b of m.b) { const V = [s.x - b.x, s.y - b.y, m.d - b.d], L = Math.hypot(V[0], V[1], V[2]), v = Math.hypot(b.vx - m.gv[0], b.vy, b.vd - m.gv[1]), t = L / v; if (t > 0.7) continue; if (b.k >= 2) { if (b.k - 2 !== m.pol && n - tapped > 50 && rnd() < 0.3) { tap = 8; tapped = n; } } else if (t < 0.4 && rnd() < (b.k ? 0.03 : 0.06)) btn |= BTN.dash; }
    if (m.hull < 0.4 && m.shield < 0.5 && want !== 2) want = 1;
    // the ping, and what it has found
    if (m.mis > 2 || m.locks.length) { if (m.locks.length && ping > 0) { ping = 0; fired = n; } if (fired >= 0 && n - fired === 8) { btn |= BTN.missile; } else if (n - fired > 100 && m.mis >= 1) { btn |= BTN.missile; ping++; if (ping > 330) { ping = 0; fired = n + 20 - 100; } } }
    // the rail, when it is before the guns: load, let go
    if (load > 0) { load--; btn &= ~BTN.fire; if (load > 0) btn |= BTN.shield; } else if (e && e.k === K.arm && o.op >> e.mi & 1 && m.shield > 0.75 && m.pw[1] > 0.3 && !m.b.length && !B.length && n - railed > 500 && Math.hypot(lead(w, e).x, lead(w, e).y) < 0.2) { load = 100; railed = n; }
    const [X, Y] = stickFor(w, x, y); if (!away && (Math.abs(goal) > 0.9 || (D < 330 && Math.abs(goal) < 0.4))) br = 1; if (away && Math.abs(goal) < 0.8 && !m.dry) boost = 255; return keys(w, X, Y, br, boost, btn, want);
  }
  function keys(w: World, X: number, Y: number, br: number, boost: number, btn: number, want: number): Packed {
    const m = w.m!, has = (want >= 0 && m.zone === want) || (m.zone === 3 && want > 0) ? tipped(m) === want : want < 0 ? ![0, 1, 2].some((i) => over(m, i)) : over(m, want);
    if (!has && !chord && n - flickAt > 40) { chord = { axis: want, t: 0 }; flickAt = n; }
    if (chord) { btn &= BTN.bank; load = 0; const t = chord.t++; if (chord.axis < 0) { if (t < 9) btn |= BTN.power; } else { if (t < 20) btn |= BTN.power; if (t >= 5 && t < 14) { if (chord.axis === 2) btn |= BTN.fire; else if (chord.axis === 1) btn |= BTN.shield; else boost = 255; } } if (t > 24) chord = null; }
    else if (tap > 0 && !load) { tap--; if (tap > 0) btn |= BTN.shield; }
    return [Math.round(X * 127), Math.round(-Y * 127), boost, Math.round(br * 255), btn];
  }
  return function pilot(w: World): Packed {
    n++; if (n % 50 === 0) { ex = (rnd() * 2 - 1) * 0.02; ey = (rnd() * 2 - 1) * 0.02; orb = rnd() < 0.5 ? -1 : 1; }
    if (w.scene !== "level" || !w.m) return [0, 0, 0, 0, 0];
    q.push(w.m.mode === 1 ? [0, 0, 0, 0, 0] : w.m.arena ? free(w) : onRail(w)); if (q.length > delay) cur = q.shift()!; return cur;
  };
}
