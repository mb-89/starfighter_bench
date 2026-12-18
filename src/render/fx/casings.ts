// casings.ts — the artillery's spent brass: the visual twin of the ping.
//
// A beat after the shell leaves, the breech throws one casing clear. It is the
// only thing in the whole show that is allowed to hang about: for half a second
// it keeps pace with the ship, tumbling end over end and catching the sun, then
// the world takes it and it is gone astern past the lens. That lingering is the
// point — the eye gets something to follow while the ear gets the ping.
//
// It is debris like any other (fx/debris.ts), with a shape of its own and a drag
// that hands it from the ship's frame to the scenery's.
import * as THREE from "three";
import type { RenderCtx } from "../layer.ts";
import { hullMat } from "../materials.ts";
import { PAL } from "../../palette.ts";
import { createDebris } from "./debris.ts";

export interface Casings {
  /**
   * Throw one casing from (x, y, z), rail space. (vx, vy, vz) is how it leaves the
   * breech, relative to the ship; `speed` is the world scroll it is keeping pace with.
   */
  eject(x: number, y: number, z: number, vx: number, vy: number, vz: number, speed: number): void;
  frame(dt: number, speed: number): void;
  flush(): void;
  dispose(): void;
}

/** How quickly a casing gives up the ship's pace and joins the scenery (1/s). */
export const CASING_DRAG = 2.3;
const LENGTH = 1.25;
const RADIUS = 0.21;
const LIFE = 1.6;
/** Rim, extractor groove, body, shoulder, neck: [radius, station along the case], both 0..1. */
const PROFILE: [number, number][] = [[0, 0], [1.08, 0], [1.08, 0.05], [0.9, 0.065], [1, 0.1], [1, 0.7], [0.72, 0.83], [0.72, 1], [0.5, 1]];

export function createCasings(ctx: RenderCtx): Casings {
  const outline = PROFILE.map(([r, s]) => new THREE.Vector2(r, s - 0.5));
  const brass = hullMat(0xffffff, { rough: 0.3, metal: 0.8, flat: false, emissive: PAL.brass, emissiveGlow: 0.22 });
  const pool = createDebris(ctx, { capacity: 4, geometry: new THREE.LatheGeometry(outline, 10), material: brass, drag: CASING_DRAG });
  const color = new THREE.Color(PAL.brass);

  return {
    eject(x, y, z, vx, vy, vz, speed) {
      pool.spawn(x, y, z, vx, vy, vz + speed, RADIUS, LENGTH, RADIUS, color, LIFE);
    },
    frame: pool.frame,
    flush: pool.flush,
    dispose: pool.dispose,
  };
}
