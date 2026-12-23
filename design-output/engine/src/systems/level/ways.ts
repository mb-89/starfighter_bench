// ways.ts — what the level's two other ways out draw of their own (mineway.ts, saucerway.ts): made once when the models are there,
// then told every frame where you are. Things are placed with render/bend.ts, as everything in the level is.
import type * as THREE from "three";
import type { Fleet, FleetModel } from "../fleet/models.ts";
import type { View } from "../../render/view.ts";
import type { Mission } from "../../sim/mission/types.ts";
import type { hullMaterial } from "../fleet/hull.ts";
export type Hull = ReturnType<typeof hullMaterial>;
/** What they may use: the models, the scene, the carrier's own surfaces, the rocks' */
export interface Kit { fleet: Fleet; root: THREE.Object3D; mats: Record<string, Hull>; rock: THREE.Material; geo: (m: FleetModel, id: string) => THREE.BufferGeometry }
/** One frame. a: how far between the last two ticks; d: how far along; sec: the mission's clock; pix: how large a metre away a pixel is. */
export interface Now { v: View; m: Mission; a: number; d: number; sec: number; cam: THREE.PerspectiveCamera; pix: number }
export interface Way {
  update(n: Now): void;
  /** After the level's own light (lamps: three, already placed for your surroundings; head: the ship's lamp). */ light?(n: Now, l: { lamps: THREE.PointLight[]; head: THREE.SpotLight; fog: THREE.Fog }): void;
}
