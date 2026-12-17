// hardpoints.ts — where things sit on the player ship, in SHIP-LOCAL rail
// coordinates (x = right, y = up, z = toward the nose; the origin is the point
// the sim calls ship.pos). Engine-free.
//
// The sim spawns rounds from these points and the renderer builds the model
// around them, so a tracer always leaves the barrel it appears to leave.
// (Shots spawn at the un-rotated offset: the ship's nose angles are small.)
import type { Vec3 } from "./world.ts";

export const HARDPOINTS = {
  /** Chin-mounted rotary cannon: the muzzle. */
  gatling: { x: 0, y: -0.45, z: 2.6 } as Vec3,
  /** Dorsal artillery piece along the spine: the muzzle. */
  artillery: { x: 0, y: 0.55, z: 3.0 } as Vec3,
  /** Where the spent artillery casing leaves the breech (the *ping*). */
  casing: { x: 0, y: 0.7, z: 0.4 } as Vec3,
  /** Right wing rocket pod (mirror x for the left one). */
  rocketPod: { x: 2.3, y: -0.35, z: 1.2 } as Vec3,
  /** Right main engine nozzle (mirror x for the left one). */
  engine: { x: 0.85, y: 0.05, z: -2.7 } as Vec3,
  /** Right wingtip (mirror x): vapour trails in a hard bank or a barrel roll. */
  wingtip: { x: 4.1, y: -0.1, z: -1.3 } as Vec3,
  /** Right retro thruster, facing forward (mirror x): lights up on brake. */
  retro: { x: 1.5, y: 0.0, z: 1.0 } as Vec3,
} as const;

/** Rough half-extents of the ship (for framing and FX scale): wingspan ≈ 8.2, length ≈ 6.5. */
export const SHIP_SIZE = { halfSpan: 4.1, halfLength: 3.25, halfHeight: 0.9 } as const;
