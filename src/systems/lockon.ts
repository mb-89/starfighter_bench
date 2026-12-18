// lockon.ts — two jobs, both about "what is the nose pointing at":
//   aimId : the single enemy nearest the nose. The gatling leans toward it and
//           the far reticle ranges to it.
//   locks : rocket locks. Sweep the nose across targets to paint them (one per
//           rocket in reserve). Painted targets stay painted in a wide cone, so
//           you can paint four things and then let them all have it at once.
import type { World, Ship, Vec3 } from "../world.ts";
import { findEnemy } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { KIND } from "./combat.ts";

const _d: Vec3 = { x: 0, y: 0, z: 1 };

/** Unit vector along the nose. */
export function aimDir(ship: Ship, out: Vec3 = _d): Vec3 {
  const x = Math.tan(ship.aimYaw), y = Math.tan(ship.aimPitch);
  const l = Math.hypot(x, y, 1);
  out.x = x / l; out.y = y / l; out.z = 1 / l;
  return out;
}

export function updateLockOn(w: World, dt: number, T: Tuning) {
  const L = w.lock;
  const ship = w.ship;
  if (!w.player.alive || w.director.warpT >= 0) {
    L.aimId = 0; L.locks.length = 0;
    return;
  }
  const a = aimDir(ship);
  const cosAssist = Math.cos((T.assistConeDeg * Math.PI) / 180);
  const cosLock = Math.cos((T.lockConeDeg * Math.PI) / 180);
  const cosKeep = Math.cos((T.lockKeepConeDeg * Math.PI) / 180);

  let bestId = 0, bestDot = cosAssist;
  const want = Math.min(T.rocketMax, w.weapons.rockets);

  for (const e of w.enemies) {
    if (!e.alive || e.pos.z <= 4 || e.pos.z > T.lockRange) continue;
    const dx = e.pos.x - ship.pos.x, dy = e.pos.y - ship.pos.y, dz = e.pos.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    let dot = (a.x * dx + a.y * dy + a.z * dz) / len;
    // big things are easier to point at: widen by their angular size
    const ang = Math.atan2(e.radius * 0.8, len);
    const dotAdj = Math.min(1, dot + (1 - Math.cos(ang)));
    if (dotAdj > bestDot && !(e.kind === "boss" && e.shielded)) { bestDot = dotAdj; bestId = e.id; }

    if (!KIND[e.kind].lockable || e.shielded) continue;
    let entry = null;
    for (const l of L.locks) if (l.id === e.id) { entry = l; break; }
    if (dot > cosLock) {
      if (!entry && L.locks.length < want) {
        entry = { id: e.id, p: 0, locked: false };
        L.locks.push(entry);
      }
      if (entry && !entry.locked) {
        entry.p += dt / T.lockAcquireTime;
        if (entry.p >= 1) {
          entry.p = 1; entry.locked = true;
          let n = 0;
          for (const l of L.locks) if (l.locked) n++;
          w.events.push({ kind: "lock", a: n });
        }
      }
    } else if (entry) {
      if (!entry.locked) entry.p -= dt / (T.lockAcquireTime * 0.6);
      else if (dot < cosKeep) entry.p = -1;
    }
  }
  L.aimId = bestId;

  // prune: dead, gone, decayed, or beyond what the rack can fire
  for (let i = L.locks.length - 1; i >= 0; i--) {
    const l = L.locks[i];
    const e = findEnemy(w, l.id);
    if (!e || !e.alive || e.pos.z <= 4 || e.pos.z > T.lockRange * 1.1 || l.p < 0 || e.shielded) L.locks.splice(i, 1);
  }
  while (L.locks.length > want) L.locks.pop();
}
