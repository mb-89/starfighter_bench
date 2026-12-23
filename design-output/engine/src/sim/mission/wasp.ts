// wasp.ts — the one that waits in the quiet part of the asteroid field. It is never long where you aim: it stands still for a
// moment, and is somewhere else. Rounds glance off its shell; a missile cracks it. So it wants the ping: its echo shows the way
// it took, and an aim kept on the echo locks on to it.
//
// Whoever has shot down nearly everything in the field does not meet it. It has seen that, and is gone; what is left of it is
// its trace (ping.ts), and that leads to where it came from.
import type { World } from "../world.ts";
import { type Enemy, type Mission, K, S, F } from "./types.ts";
import { DT, emit, rnd, rs } from "./util.ts";
import { KINDS } from "./kinds.ts";
import { foe, shootAt } from "./foes.ts";
import { QUIET } from "./level1.ts";

/** So many of the field's enemies must be shot for it to flee. */
export const SWEEP = 0.9;
export const swept = (m: Mission) => m.tl[0] > 0 && m.tl[1] >= m.tl[0] * SWEEP - 1e-9;

export function waspComes(w: World) {
  const m = w.m!; if (swept(m)) { m.trail = 1; m.scent = 0; m.kscent = [1, 0]; return; }
  foe(m, K.wasp, 120, 60, m.d + 420, { vd: w.speed, cd: 260 });
}
/** One of them. mi: ticks until it goes elsewhere; ox, oy, ax: where it wants to be, in your frame. */
export function waspMoves(w: World, e: Enemy, live: boolean): boolean {
  const m = w.m!, s = w.ship;
  if (--e.mi <= 0) { // off again: to the other side, mostly
    const far = 105 + rnd(m) * 150, side = e.x - s.x > 0 ? -1 : 1, wide = 0.12 + rnd(m) * 0.2; e.ox = side * (rnd(m) < 0.8 ? 1 : -1) * far * wide; e.oy = rs(m) * far * 0.13 + 4; e.ax = far; e.mi = 78 + Math.floor(rnd(m) * 62); e.shot = m.t;
  }
  const T = e.t / 120, k = 210, c = 23, tx = s.x * 0.6 + e.ox + Math.sin(T * 9 + e.id) * 1.6, ty = s.y * 0.6 + e.oy + Math.cos(T * 7.3) * 1.4, td = m.d + (e.ax ?? 200);
  e.vx += ((tx - e.x) * k - e.vx * c) * DT; e.vy += ((ty - e.y) * k - e.vy * c) * DT; e.vd += ((td - e.d) * k - (e.vd - w.speed) * c) * DT;
  const v = Math.hypot(e.vx, e.vy, e.vd - w.speed), q = v > 330 ? 330 / v : 1; e.vx *= q; e.vy *= q; e.vd = w.speed + (e.vd - w.speed) * q; // (quick, but it flies there)
  e.x += e.vx * DT; e.y += e.vy * DT; e.d += e.vd * DT; e.yaw += (Math.PI - e.yaw) * (1 - Math.exp(-DT * 6));
  // it stings when it has just come to rest: three quick ones, and you see them coming
  if (live && m.mode !== 1 && e.d - m.d > 60) {
    if (e.s > 0) { if (--e.s === 0) { e.n = 3; e.cd = 1; } }
    else if (e.n > 0) { if (--e.cd <= 0) { shootAt(w, e, S.small, 0.012); e.n--; e.cd = e.n ? 12 : 210 + Math.floor(rnd(m) * 120); } }
    else if (--e.cd <= 0 && e.mi > 60) { e.s = 34; emit(m, F.telegraph, e.x, e.y, e.d, { a: -1 }); }
  }
  return m.route !== 0 || m.d < QUIET.out; // the field closes in: it is off
}
KINDS[K.wasp] = { hp: 24, size: 4.2, points: 5, bang: 1.4, move: waspMoves, takes: (_w, _e, amt, by) => (by === "round" ? amt * 0.06 : amt) };
