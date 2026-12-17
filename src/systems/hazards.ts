// hazards.ts — the debris field (STUB: replaced by the full module).
import type { World } from "../world.ts";
import type { Tuning } from "../tuning.ts";

export function updateHazards(w: World, dt: number, _T: Tuning) {
  for (const a of w.asteroids) {
    a.pos.x += a.vel.x * dt;
    a.pos.y += a.vel.y * dt;
    a.pos.z += (a.vel.z - w.speed) * dt;
    if (a.pos.z < -40) a.alive = false;
  }
}
