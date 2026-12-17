// lockon.ts — acquires the enemy nearest the nose line, within a cone + range.
// A held target is sticky: it may wander a little outside the cone, and a rival
// has to be clearly closer to the nose line before the lock jumps to it.
import type { World, Vec3 } from "../world.ts";
import { aimDir, findEnemy } from "../world.ts";
import type { Tuning } from "../tuning.ts";

const _aim: Vec3 = { x: 0, y: 0, z: 1 };
const DEG = Math.PI / 180;

export function updateLockOn(w: World, dt: number, T: Tuning) {
  const lock = w.lock;
  const ship = w.ship;

  if (!ship.alive) {
    if (lock.targetId !== null) w.events.push({ kind: "lockLost" });
    lock.targetId = null; lock.progress = 0; lock.locked = false;
    return;
  }

  const cosCone = Math.cos(T.lockConeDeg * DEG);
  const cosStick = Math.cos((T.lockConeDeg + T.lockStickDeg) * DEG);
  aimDir(ship.aim, _aim);

  let best: number | null = null;
  let bestDot = cosCone;
  let heldDot = -1; // how well the currently held target still lines up
  for (const e of w.enemies) {
    if (!e.alive || !e.lockable || e.pos.z <= 4 || e.pos.z > T.lockRange) continue;
    const dx = e.pos.x - ship.pos.x;
    const dy = e.pos.y - ship.pos.y;
    const dz = e.pos.z;
    const dLen = Math.hypot(dx, dy, dz) || 1;
    const dot = (_aim.x * dx + _aim.y * dy + _aim.z * dz) / dLen;
    if (e.id === lock.targetId) heldDot = dot;
    if (dot > bestDot) {
      bestDot = dot;
      best = e.id;
    }
  }

  const hadTarget = lock.targetId;
  const wasLocked = lock.locked;

  // stickiness: keep the held target unless it left the wider cone, or a rival
  // is meaningfully closer to the nose line
  if (hadTarget !== null && heldDot >= cosStick) {
    const rivalClearlyBetter = best !== null && best !== hadTarget && bestDot - heldDot > 0.004;
    if (!rivalClearlyBetter) best = hadTarget;
  }

  if (best !== null && best === lock.targetId) {
    lock.progress = Math.min(1, lock.progress + dt / Math.max(0.01, T.lockAcquireTime));
  } else if (best !== null) {
    lock.targetId = best;
    lock.progress = 0;
    w.events.push({ kind: "lockStart", id: best });
  } else {
    lock.targetId = null;
    lock.progress = 0;
  }

  // drop the lock if the target died or despawned this tick
  if (lock.targetId !== null && !findEnemy(w, lock.targetId)) {
    lock.targetId = null;
    lock.progress = 0;
  }

  lock.locked = lock.targetId !== null && lock.progress >= 1;
  if (lock.locked && (!wasLocked || lock.targetId !== hadTarget)) {
    w.events.push({ kind: "lockAcquired", id: lock.targetId! });
  }
  if (hadTarget !== null && lock.targetId === null) w.events.push({ kind: "lockLost" });
}
