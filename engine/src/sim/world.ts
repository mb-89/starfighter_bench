// world.ts — the whole simulation state as plain JSON. The recorder clones it,
// claude.hot carries it across a republish. Bump WORLD_V when its shape changes
// (an old saved world is then dropped instead of misread).

import { T } from "./tuning.ts";
import { chaseRest } from "./camera.ts";
import { type Approach, settled, type Tear, noTear } from "./warp.ts";
import type { Game } from "./game/types.ts";

export const WORLD_V = 7;

export type SceneId = "title" | "warpout" | "level" | "training" | "warpin";
export const SCENES: SceneId[] = ["title", "warpout", "level", "training", "warpin"];

export interface Ship {
  x: number; y: number; vx: number; vy: number;
  roll: number; pitch: number;
  rolling: boolean; rollT: number; rollDir: number; rollCd: number;
  // previous tick, for render interpolation
  px: number; py: number; proll: number; ppitch: number;
}

export interface Cam { x: number; y: number; z: number; fov: number; px: number; py: number; pz: number; pfov: number }

export interface World {
  v: number;
  tick: number; // timeline index (the recorder's clock)
  scene: SceneId;
  sceneTick: number; // ticks since this scene began: the "frame" you talk about
  speed: number;
  dist: number; // distance flown (drives dust and parallax)
  pdist: number;
  spin: number; // how far round the orbit you have flown (radians of planet)
  pspin: number;
  tear: Tear; // the window you drop out of the warp through
  ap: Approach; // the planet approach: distance to the orbit and speed, in planet radii
  /** The ship's configuration: 0 = battle (guns out, flaps out), 1 = warp (all in, iris open). */
  fold: number;
  pfold: number;
  ship: Ship;
  cam: Cam;
  /** The level's seed (enemy choices, rocks); the bench and ?seed= set it. */
  seed: number;
  /** The level in play (from the drop until back on the title), or null. */
  game: Game | null;
  /** Pose handed from one scene to the next (warp in starts where you were). */
  from: {
    x: number; y: number; vx: number; vy: number; roll: number; pitch: number; speed: number; titleT: number;
    /** the camera relative to the ship, and its field of view, when the warp in began */
    cx: number; cy: number; cz: number; fov: number;
  };
}

export function newShip(): Ship {
  return { x: 0, y: 0, vx: 0, vy: 0, roll: 0, pitch: 0, rolling: false, rollT: 0, rollDir: 1, rollCd: 0, px: 0, py: 0, proll: 0, ppitch: 0 };
}

export function newCam(): Cam {
  const r = chaseRest(0, 0).pos;
  const c = { x: r[0], y: r[1], z: r[2], fov: T.fovBase };
  return { ...c, px: c.x, py: c.y, pz: c.z, pfov: c.fov };
}

export function newWorld(scene: SceneId = "title", tick = 0): World {
  return {
    v: WORLD_V, tick, scene, sceneTick: 0,
    speed: T.cruiseSpeed, dist: 0, pdist: 0, spin: 0, pspin: 0, tear: noTear(), ap: settled(), fold: 1, pfold: 1,
    ship: newShip(), cam: newCam(), seed: 1, game: null,
    from: { x: 0, y: 0, vx: 0, vy: 0, roll: 0, pitch: 0, speed: T.cruiseSpeed, titleT: 0, cx: 0, cy: 0, cz: 0, fov: T.fovBase },
  };
}
