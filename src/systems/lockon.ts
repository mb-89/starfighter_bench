// lockon.ts — acquires the enemy nearest the aim axis, within a cone + range.
import type { World } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { aimDir } from "./aim.ts";

export function updateLockOn(w: World, dt: number, T: Tuning) {
  const cosCone = Math.cos((T.lockConeDeg * Math.PI) / 180);

  // aim axis points forward (+z) from the ship, biased by ship offset a touch
  const d = aimDir(w, T);
  const ax = d.x, ay = d.y, az = d.z;
  const aLen = Math.hypot(ax, ay, az);

  let best: number | null = null;
  let bestDot = cosCone;
  for (const e of w.enemies) {
    if (!e.alive || e.invuln || e.pos.z <= 0 || e.pos.z > T.lockRange) continue;
    const dx = e.pos.x - w.ship.pos.x;
    const dy = e.pos.y - w.ship.pos.y;
    const dz = e.pos.z;
    const dLen = Math.hypot(dx, dy, dz) || 1;
    const dot = (ax * dx + ay * dy + az * dz) / (aLen * dLen);
    if (dot > bestDot) {
      bestDot = dot;
      best = e.id;
    }
  }

  if (best !== null && best === w.lock.targetId) {
    w.lock.progress = Math.min(1, w.lock.progress + dt / T.lockAcquireTime);
  } else if (best !== null) {
    w.lock.targetId = best;
    w.lock.progress = 0;
  } else {
    w.lock.targetId = null;
    w.lock.progress = 0;
  }
  const wasLocked = w.lock.locked;
  w.lock.locked = w.lock.targetId !== null && w.lock.progress >= 1;
  if (w.lock.locked && !wasLocked && w.mode === "playing") w.events.push({ kind: "lockOn" });

  // drop lock if target died
  if (w.lock.targetId !== null) {
    const t = w.enemies.find((e) => e.id === w.lock.targetId);
    if (!t || !t.alive) {
      w.lock.targetId = null;
      w.lock.progress = 0;
      w.lock.locked = false;
    }
  }
}
