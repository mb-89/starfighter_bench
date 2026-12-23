// lie.ts — how a flying enemy lies in the air, from its state alone: for itself, and for its wreck. The order is YXZ.
import type { Euler } from "three";
import { clamp } from "../../core/math.ts";
import { K } from "../../sim/mission/types.ts";

export interface Lie { k: number; id: number; ex: number; ey: number; yaw: number; ox: number; free: 0 | 1 | 2 }
/** free: 0 on the way, 1 in the arena, 2 on the way down. */
export function lie(r: Euler, e: Lie, sec: number) {
  if (e.k === K.interceptor && e.free === 1) r.set(clamp(e.ey * 0.014, -0.5, 0.5), e.yaw, clamp(e.ox * 0.9, -1.2, 1.2));
  else if (e.k === K.interceptor) { const c = Math.cos(e.yaw); r.set(clamp(e.ey * 0.012, -0.6, 0.6) * c, e.yaw - clamp(e.ex * 0.006, -0.5, 0.5) * c, clamp(-e.ex * 0.026, -1.35, 1.35) * c); }
  else if (e.k === K.swarmer) { const c = e.free === 2 ? 1 : -1; r.set(clamp(e.ey * 0.02, -0.6, 0.6) * -c, (c > 0 ? 0 : Math.PI) - clamp(e.ex * 0.02, -0.7, 0.7) * c, sec * 5 + e.id); }
  else if (e.k === K.gunship) { const c = Math.cos(e.yaw); r.set(clamp(e.ey * 0.01, -0.4, 0.4) * c, e.yaw - clamp(e.ex * 0.004, -0.4, 0.4) * c, clamp(-e.ex * 0.012, -0.7, 0.7) * c); }
  else if (e.k === K.turret) r.set(0, e.yaw * e.ey, e.ey > 0 ? 0 : Math.PI);
  else if (e.k === K.battery) r.set(e.ey === 0 ? Math.PI / 2 : e.ey > 0 ? 0 : Math.PI, e.yaw, 0); // out of the wall, up from a deck, down from a keel
  else if (e.k === K.you) r.set(e.ex, e.yaw, e.ox);
  else r.set(0, e.yaw, 0);
}
