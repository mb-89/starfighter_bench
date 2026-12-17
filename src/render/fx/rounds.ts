// rounds.ts — the solid part of what the ship fires: a rocket's body, the artillery's slug.
//
// Most of a round in flight is light (fx/streaks.ts), but a rocket hangs in view
// for a beat before its motor catches, and a shell leaves the barrel a few
// lengths from the lens: for those moments there has to be an object there, lit
// by the same sun and the same muzzle flash as the hull it just left.
//
// One pointed, faceted body, instanced; refilled from the world every frame.
import * as THREE from "three";
import type { RenderCtx } from "../layer.ts";
import { hullMat } from "../materials.ts";

export interface Rounds {
  begin(): void;
  /** Rail space: where it is and which way it points (need not be unit length); half-width and length in world units. */
  add(x: number, y: number, z: number, dx: number, dy: number, dz: number, radius: number, length: number, color: THREE.Color): void;
  end(): void;
  dispose(): void;
}

/** The body's outline from tail to nose: [radius, station along the axis], both 0..1. */
const PROFILE: [number, number][] = [[0, 0], [0.78, 0], [1, 0.08], [1, 0.62], [0.55, 0.86], [0, 1]];

export function createRounds(ctx: RenderCtx, capacity: number): Rounds {
  const outline = PROFILE.map(([r, s]) => new THREE.Vector2(r, s - 0.5));
  // lathed around +Y, then laid down with the nose toward −Z like every other model
  const geo = ctx.own(new THREE.LatheGeometry(outline, 7).rotateX(-Math.PI / 2));
  const mat = ctx.own(hullMat(0xffffff, { rough: 0.45, metal: 0.6 }));
  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  ctx.scene.add(mesh);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const NOSE = new THREE.Vector3(0, 0, -1);
  let count = 0;

  return {
    begin() {
      count = 0;
    },

    add(x, y, z, dx, dy, dz, radius, length, color) {
      if (count >= capacity) return;
      dir.set(dx, dy, -dz);
      if (dir.lengthSq() < 1e-8) dir.copy(NOSE);
      q.setFromUnitVectors(NOSE, dir.normalize());
      p.set(x, y, -z);
      s.set(radius, radius, length);
      m.compose(p, q, s).toArray(mesh.instanceMatrix.array, count * 16);
      color.toArray(mesh.instanceColor!.array, count * 3);
      count++;
    },

    end() {
      mesh.count = count;
      mesh.visible = count > 0;
      if (count === 0) return;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    },

    dispose() {
      mesh.dispose();
    },
  };
}
