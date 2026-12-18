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
  /** It drops out of its jump this far above the rail and settles onto it (the sim flies it, the effects mark the spot). */
  arriveDrop: 26,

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
   * Armour: invisible spheres laid along the plating the model shows, so a round
   * sparks ON the hull — not metres inside it, not in the air beside it — and a
   * shell bursts on it instead of sailing through. Nothing hurts them and they
   * cannot be locked. None of them stands in front of a turret or the open eye.
   */
  plates: [
    // the keep around the eye: brow, chin, a cheek either side
    { x: 0, y: 12.2, z: 2.1, r: 4.8 },
    { x: -8.6, y: 10.3, z: 1.4, r: 4.3 },
    { x: 8.6, y: 10.3, z: 1.4, r: 4.3 },
    { x: 0, y: -11.9, z: 2.6, r: 5 },
    { x: -7.6, y: -11, z: 1.7, r: 4.6 },
    { x: 7.6, y: -11, z: 1.7, r: 4.6 },
    { x: -11.4, y: 0, z: 0.8, r: 3.7 },
    { x: 11.4, y: 0, z: 0.8, r: 3.7 },
    // the shoulders, swept back from the keep to the wing tips
    { x: -17.3, y: -0.1, z: 10.7, r: 9.4 },
    { x: 17.3, y: -0.1, z: 10.7, r: 9.4 },
    { x: -27.1, y: 0.7, z: 12.5, r: 7.5 },
    { x: 27.1, y: 0.7, z: 12.5, r: 7.5 },
    { x: -34.3, y: 1, z: 17.5, r: 5.3 },
    { x: 34.3, y: 1, z: 17.5, r: 5.3 },
    { x: -40.1, y: 2, z: 23.3, r: 3.3 },
    { x: 40.1, y: 2, z: 23.3, r: 3.3 },
    // the horns the turrets stand on: still there when a turret is not
    { x: -25, y: 4.4, z: 3.8, r: 4 },
    { x: 25, y: 4.4, z: 3.8, r: 4 },
    { x: -17.2, y: -5.3, z: 3.1, r: 5.1 },
    { x: 17.2, y: -5.3, z: 3.1, r: 5.1 },
    // the stump under each turret's head. It lies wholly inside the turret's own
    // sphere, so a turret that still stands always takes the shot.
    { x: -25, y: 9, z: 3, r: 2 },
    { x: 25, y: 9, z: 3, r: 2 },
    { x: -18, y: -10, z: 1, r: 2 },
    { x: 18, y: -10, z: 1, r: 2 },
    // the floor of the eye socket, behind the reactor: a round that goes in
    // through the open eye and misses the core still strikes something
    { x: 0, y: 0, z: 25.7, r: 14 },
  ] as { x: number; y: number; z: number; r: number }[],

  /**
   * The two lids of the eye are plating too, and they move. These plates ride
   * them — y > 0 the upper lid, y < 0 the lower — and slide apart with it, by
   * shutterTravel · boss.shutter: sealed they cover the aperture, open they are
   * up behind the brow and down behind the chin, out of the line of fire.
   */
  shutterPlates: [
    { x: -5.4, y: 3.9, z: 3.1, r: 3.6 },
    { x: 0, y: 3.9, z: 3.1, r: 3.6 },
    { x: 5.4, y: 3.9, z: 3.1, r: 3.6 },
    { x: -5.4, y: -3.9, z: 3.1, r: 3.6 },
    { x: 0, y: -3.9, z: 3.1, r: 3.6 },
    { x: 5.4, y: -3.9, z: 3.1, r: 3.6 },
  ] as { x: number; y: number; z: number; r: number }[],

  /** Overall hull envelope (model + framing): bow face at z = 0, running `length` back. */
  halfWidth: 46,
  halfHeight: 17,
  length: 170,

  /** How far the shutters slide apart at boss.shutter = 1 (world units, each way). */
  shutterTravel: 7,
} as const;
