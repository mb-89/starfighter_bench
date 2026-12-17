// frigate-layout.ts — the frigate as numbers. Engine-free.
//
// The sim (systems/boss.ts) hangs its turrets, reactor core and armour plates on
// these offsets; the renderer (render/frigate.ts) builds the model from the same
// numbers — so what you see is exactly what your shots collide with.
//
// The frigate faces YOU: it backs away down the rail, bow toward the player, at
// T.bossHoldZ. Offsets are from boss.pos — the lance aperture at the centre of the
// bow — in rail space: +x right, +y up, +z further away from the player (deeper
// into the hull, toward its stern).
import type { Vec3 } from "./world.ts";

export const FRIGATE = {
  /** Reactor core / lance aperture, recessed behind the bow shutters. Only exposed while they are open. */
  core: { x: 0, y: 0, z: 5 } as Vec3,
  coreRadius: 5.5,

  /** Four hard points on the bow quarters. They die first; then the shutters start cycling. */
  turrets: [
    { x: -25, y: 10, z: 3 },
    { x: 25, y: 10, z: 3 },
    { x: -18, y: -11, z: 1 },
    { x: 18, y: -11, z: 1 },
  ] as Vec3[],
  turretRadius: 3.4,

  /**
   * Armour: invisible spheres that fill out the bow so shells burst ON the hull
   * instead of sailing through it. Shots spark off them; they cannot be locked.
   * (Kept clear of the core and the turrets, which sit proud of the plating.)
   */
  plates: [
    { x: -22, y: 0, z: 18, r: 13 },
    { x: 22, y: 0, z: 18, r: 13 },
    { x: 0, y: 14, z: 19, r: 11 },
    { x: 0, y: -14, z: 19, r: 11 },
    { x: -38, y: 2, z: 30, r: 12 },
    { x: 38, y: 2, z: 30, r: 12 },
  ] as { x: number; y: number; z: number; r: number }[],

  /** Overall hull envelope (model + framing): bow face at z = 0, running `length` back. */
  halfWidth: 46,
  halfHeight: 17,
  length: 170,

  /** How far the shutters slide apart at boss.shutter = 1 (world units, each way). */
  shutterTravel: 7,
} as const;
