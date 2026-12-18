// aim.ts — "what you see is what you hit".
//
// The camera sits behind/above the ship and leans opposite to it, so a straight
// line out of the nose does NOT stay under the on-screen reticle: aim at a far
// enemy and you'd miss by parallax. Instead every weapon fires from the ship
// toward a convergence point that lies on the *camera's* sight-line through the
// boresight. The renderer places the reticles with these same functions, so the
// reticle and the stream of fire always agree.
import type { World, Vec3 } from "../world.ts";
import type { Tuning } from "../tuning.ts";

export const CONVERGE_Z = 170; // distance where fire crosses the sight-line exactly

/** Point at depth z (ahead of the ship) on the camera ray through the boresight. */
export function sightPoint(w: World, T: Tuning, z: number, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  const sx = w.ship.pos.x, sy = w.ship.pos.y;
  // idealised camera (the renderer chases exactly this target)
  const cx = sx * (1 - T.camLateralLead), cy = T.camHeight + sy * T.camVerticalFollow, cz = -T.camDistance;
  // boresight: a point just ahead of the nose, pulled toward centre by gatlingConverge
  const pull = 1 - T.gatlingConverge * 0.35;
  const rx = sx * pull, ry = sy * pull, rz = 40;
  const k = (z - cz) / (rz - cz);
  out.x = cx + (rx - cx) * k;
  out.y = cy + (ry - cy) * k;
  out.z = z;
  return out;
}

/** Unit direction of fire from the ship's nose. */
export function aimDir(w: World, T: Tuning): Vec3 {
  const p = sightPoint(w, T, CONVERGE_Z);
  const dx = p.x - w.ship.pos.x, dy = p.y - w.ship.pos.y, dz = p.z;
  const l = Math.hypot(dx, dy, dz) || 1;
  return { x: dx / l, y: dy / l, z: dz / l };
}

/** Where the line of fire is at depth z (for reticles, bots and lock-on). */
export function firePoint(w: World, T: Tuning, z: number): Vec3 {
  const d = aimDir(w, T);
  const k = z / d.z;
  return { x: w.ship.pos.x + d.x * k, y: w.ship.pos.y + d.y * k, z };
}
