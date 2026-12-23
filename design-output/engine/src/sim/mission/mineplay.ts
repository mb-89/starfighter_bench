// mineplay.ts — the mine as it is played: what is special there (fences of light, curtains of charge, slits to lie on your side for),
// the quick ones along the way, the engine that guards the deep shaft (digger.ts), that shaft (deepplay.ts), who lies at its bottom (queen.ts),
// the flight out before the fire, and the end. Numbers: mine.ts, deep.ts.
import type { World } from "../world.ts";
import { MINE } from "./spurs.ts";
import { type Mission, K, F } from "./types.ts";
import { DT, clamp, emit, rnd } from "./util.ts";
import { KINDS } from "./kinds.ts";
import { foe } from "./foes.ts";
import { bump, hurt } from "./player.ts";
import { loose } from "./boss.ts";
import { mark } from "./index.ts";
import { insideAt } from "./level1.ts";
import { CURTAINS, FENCES, PLACE, SLITS, WASPS, beamAt, tubeAt } from "./mine.ts";
import { diggerStep, runOut, wake } from "./digger.ts";
import { deepStep, inDeep } from "./deepplay.ts";
import { drawnIn, queenStep, wakeQueen } from "./queen.ts";
import { DEEP, NEST } from "./deep.ts";

const A = MINE.at;
/** The machine on the wall that a fence's beams come from: where, beside the first of them. */
export const headAt = (i: number): [number, number] => { const F = FENCES[i], [w, lo, hi] = tubeAt(F.s); return [(w + 6) * Math.cos(F.a), (lo + hi) / 2 + ((hi - lo) / 2 + 6) * Math.sin(F.a)]; };
KINDS[K.head] = { hp: 7, size: 5, points: 2, bang: 1.3, move: (w, e) => e.d > w.m!.d - 160 };
/** Whether fence i burns: its machine is there. */
export const burns = (m: Mission, i: number) => m.e.some((e) => e.k === K.head && e.mi === i && e.hp > 0);

/** You are there, or there again: `cp` is the checkpoint. (All else is as after any new start.) */
export function mineBegin(w: World, cp: number): void {
  const m = w.m!, was = m.sp;
  // (the part a boss was at is kept, and which arms or limbs it had)
  if (cp === 14) { const own = was && was.who !== 2 ? was : null; wake(m, clamp(own?.ph ?? m.boss.phase, 1, 2), own?.arms ?? 15); Object.assign(m.boss, { phase: 0, t: 0, cells: 0 }); return; }
  if (cp === 18) { const own = was?.who === 2 ? was : null; wakeQueen(m, clamp(own ? (own.ph || own.from) : m.boss.phase, 1, 3), own?.left ?? 0); Object.assign(m.boss, { phase: 0, t: 0, cells: 0 }); return; }
  m.sp = {}; if (cp >= 19) flee(w);
}
/** Before the fire, with all power in the drives. */
function flee(w: World) { const m = w.m!; m.mode = 3; m.mt = 0; m.zone = 0; m.e = []; m.b = []; m.auto = 0; m.inv = 60; m.fire = m.d - 420; m.look = m.plook = 0; }
/** What came after the plug is gone: the shaft begins. */
function down(w: World) { const m = w.m!; m.auto = 0; m.inv = 90; m.e = []; m.b = []; m.sp = {}; mark(m, 15); }

/** Every tick on this way, whatever the mode. At its end: win(). */
export function mineStep(w: World, win: () => void): void {
  const m = w.m!, q = (m.sp ??= {}), s = w.ship, at = m.d - A, was = m.pd - A, live = m.mode === 0 || m.mode === 3;
  if (q.ph === undefined && at > PLACE.neck - 6 && at < PLACE.out && m.cp < 15 && m.mode === 0) { wake(m, 1, 15); return; }
  if (q.ph === undefined && at > DEEP.nest + 60 && at < NEST.to && m.mode === 0) { wakeQueen(m, 1, 0); return; }
  if (q.who === 2) {
    queenStep(w); if (!drawnIn(q)) return;
    m.d = m.pd = A + PLACE.shaft + 10; m.auto = 0; s.x = s.y = s.px = s.py = 0; m.sp = {}; m.fx = []; mark(m, 19); flee(w); w.speed = 120; return;
  }
  if (q.ph !== undefined) {
    diggerStep(w);
    if (q.ph === 3 && m.arena && m.mode === 0 && runOut(w)) { s.x = Math.abs(s.x) < 3 ? s.x : 0; loose(w, false); down(w); return; }
    if (m.arena || m.mode === 1) return;
  }
  if (inDeep(at)) deepStep(w, at, was);
  // the machines are there as soon as you could see them
  q.nf ??= Math.max(0, FENCES.findIndex((F) => F.s + F.n * F.step > at)); while (q.nf < FENCES.length && FENCES[q.nf].s < at + 760) { const [x, y] = headAt(q.nf); foe(m, K.head, x, y, A + FENCES[q.nf].s, { mi: q.nf }); q.nf++; }
  q.nw ??= WASPS.findIndex((v) => v > at - 200) + 1 || 99; while (q.nw <= WASPS.length && WASPS[q.nw - 1] < at) { foe(m, K.wasp, rnd(m) < 0.5 ? -40 : 40, 20, m.d + 500, { vd: w.speed, cd: 200 }); q.nw++; }
  const [hw] = tubeAt(at), roof = insideAt(m.d) > 0.5;
  for (const e of m.e) if (e.k === K.wasp) { // where there is a roof it stays under it; and it does not follow you for ever
    if (roof) { e.ox = clamp(e.ox, -hw * 0.8, hw * 0.8); e.oy = clamp(e.oy, -10, 10); }
    if (e.t > 120 * 16 || (at > PLACE.mouth - 420 && at < PLACE.mouth) || at > DEEP.nest - 500) { e.mi = 999; e.ax = (e.ax ?? 200) + 3.2; if (e.d - m.d > 1100) e.hp = 0; }
  }
  if (!live) return;
  if (m.inv <= 0) {
    // a fence: each beam a plane you go through
    for (let i = 0; i < FENCES.length; i++) {
      const L = FENCES[i]; if (at < L.s - 4 || was > L.s + L.n * L.step + 4 || !burns(m, i)) continue;
      for (let j = 0; j < L.n; j++) {
        const S = L.s + j * L.step; if (was >= S || at < S) continue; const [x0, y0, x1, y1] = beamAt(L, j, m.t), dx = x1 - x0, dy = y1 - y0, k = clamp(((s.x - x0) * dx + (s.y - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        if (Math.hypot(x0 + dx * k - s.x, y0 + dy * k - s.y) < 2.1 && m.inv <= 0) { hurt(m, 0.2, "ray", -1, s, s); m.inv = Math.max(m.inv, 55); m.shake = Math.max(m.shake, 0.5); }
      }
    }
    for (const C of CURTAINS) if (was < C.s && at >= C.s) hurt(m, 0.24, "charged", C.pol, s, s);
  }
  // the slits: on its side the ship is drawn to it a little; else it does not fit
  for (const Z of SLITS) {
    const ahead = Z.s - Z.len / 2 - at, side = Math.abs(Math.sin(s.roll)); if (ahead > 60 || at > Z.s + Z.len / 2 + 1.5) continue;
    if (side > 0.8) s.x += (Z.x - s.x) * DT * 3.4 * clamp((60 - ahead) / 30, 0, 1);
    if (ahead > 1.5) continue; const wide = 1.9 * Math.abs(Math.cos(s.roll)) + 0.45 * side, over = Math.abs(s.x - Z.x) - Math.max(0.15, Z.half - wide);
    if (over > (side > 0.8 ? 0.7 : 0.1) && m.inv <= 40) { bump(m, 0.27, s, s); w.speed *= 0.75; } s.x += clamp(Z.x - s.x, -40 * DT, 40 * DT); if (Math.abs(s.x - Z.x) < 1) s.vx *= 0.9;
  }
  if (m.mode === 3) {
    // you are out of the rock: what was in it comes after you, and that is the end of it
    if (at > PLACE.exit + 60) { m.mode = 0; m.mt = 0; m.fire = -1e6; m.kills++; emit(m, F.bigBoom, 0, 0, A + PLACE.exit - 20, { s: 11 }); q.out = m.t; m.shake = 1.3; m.inv = Math.max(m.inv, 60); }
    if (m.t % 34 === 0) emit(m, F.boom, (rnd(m) - 0.5) * 50, (rnd(m) - 0.5) * 30, m.d - 60 - rnd(m) * 160, { s: 1.6, a: K.plate });
  }
  if (at > PLACE.end && m.mode === 0) win();
}
