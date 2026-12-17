// bolts.ts — enemy fire. Spawning helpers for the AI, plus per-tick motion.
// (Hits on the ship, and the barrel-roll deflect, are resolved in collision.ts.)
import type { World, Bolt, EnemyKind } from "../world.ts";
import type { Tuning } from "../tuning.ts";

export function spawnBolt(
  w: World, kind: Bolt["kind"],
  x: number, y: number, z: number,
  vx: number, vy: number, vz: number,
  T: Tuning, from: EnemyKind,
): Bolt {
  const b: Bolt = {
    id: w.nextId++,
    kind,
    pos: { x, y, z },
    prev: { x, y, z },
    vel: { x: vx, y: vy, z: vz },
    life: 6,
    damage: kind === "orb" ? T.orbDamage : T.boltDamage,
    radius: kind === "orb" ? 1.5 : 0.8,
    deflected: false,
  };
  w.bolts.push(b);
  w.events.push({ kind: "enemyFire", x, y, z, enemy: from, bolt: kind });
  return b;
}

/**
 * Fire one shot from (x,y,z) at the player.
 *   lead      0 = at where the ship is now … 1 = at where it will be if it holds its course
 *   offX/offY aim-point offset in the ship's plane (spread patterns, bracketing shots)
 */
export function fireAtShip(
  w: World, kind: Bolt["kind"],
  x: number, y: number, z: number,
  T: Tuning, from: EnemyKind,
  lead = 0, offX = 0, offY = 0,
): Bolt {
  const s = w.ship;
  const speed = kind === "orb" ? T.orbSpeed : T.boltSpeed;
  const eta = Math.max(0.05, z / Math.max(1, speed));
  const tx = s.pos.x + s.vel.x * eta * lead + offX;
  const ty = s.pos.y + s.vel.y * eta * lead + offY;
  const dx = tx - x, dy = ty - y, dz = -z;
  const len = Math.hypot(dx, dy, dz) || 1;
  return spawnBolt(w, kind, x, y, z, (dx / len) * speed, (dy / len) * speed, (dz / len) * speed, T, from);
}

export function updateBolts(w: World, dt: number, _T: Tuning) {
  for (const b of w.bolts) {
    b.pos.x += b.vel.x * dt;
    b.pos.y += b.vel.y * dt;
    b.pos.z += b.vel.z * dt;
    b.life -= dt;
  }
}
