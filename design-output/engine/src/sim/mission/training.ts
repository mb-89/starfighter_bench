// training.ts — a place to learn to fly: open space before the asteroid field. Big rocks, a course of rings, rows of
// targets and a few fighters that do not shoot. Nothing here can end the ship. x to the right, y up, z = d − TRAIN.d.
import type { World } from "../world.ts";
import { type Enemy, F, K } from "./types.ts";
import { DT, emit } from "./util.ts";
import { foe } from "./foes.ts";
import { RINGS, TRAIN } from "./ground.ts";

const ROWS: [number, number, number, number, number][] = [[-120, 30, 250, 14, 0], [330, 20, 190, 0, 14], [-250, -20, -190, 14, 5], [200, 80, -330, 12, -8]]; // first one, and the step to the next (x, z)
const EACH = 8;

export function startTraining(w: World) {
  const m = w.m!; m.mode = 6; m.mt = 0; m.arena = 1; m.d = m.pd = TRAIN.d - 640; m.look = m.plook = 0; m.gv = [0, 78]; w.speed = 78; m.e = []; m.b = []; m.ring = 0; m.ringT = 0;
}
export function trainingStep(w: World) {
  const m = w.m!, s = w.ship, z = m.d - TRAIN.d; m.hull = 1; m.shield = Math.max(m.shield, 0.4);
  // through the next ring?
  const q = RINGS[m.ring % RINGS.length]; m.ringT++;
  const D = Math.hypot(s.x - q[0], s.y - q[1], z - q[2]);
  if (D < TRAIN.ring) { m.ring++; m.ringT = 0; m.boost = Math.min(1, m.boost + 0.25); emit(m, F.salvage, s.x, s.y, m.d, { a: 0 }); }
  // the targets come back when a row is gone
  if (m.mt % 120 === 1) ROWS.forEach((r, i) => { if (!m.e.some((e) => e.path === 100 + i)) for (let j = 0; j < EACH; j++) foe(m, K.swarmer, r[0] + r[3] * j, r[1], TRAIN.d + r[2] + r[4] * j, { path: 100 + i, mi: j }); });
  if (m.mt % 600 === 1) for (let i = m.e.filter((e) => e.k === K.interceptor).length; i < 3; i++) foe(m, K.interceptor, Math.sin(i * 2.1) * 500, i * 30, TRAIN.d + Math.cos(i * 2.1) * 500, { yaw: i * 2, mi: 0 });
}
/** A target: it hangs there, and bobs. */
export function hover(e: Enemy) { const vy = Math.cos(e.t / 60 + e.mi * 0.6) * 5; e.vx = e.vd = 0; e.vy = vy; e.y += vy * DT; e.yaw += DT * 0.4; }
