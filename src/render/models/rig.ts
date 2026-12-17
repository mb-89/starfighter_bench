// rig.ts — rigid moving parts without paying a draw call for each.
//
// A model's barrels, flaps, shutters and turrets are all sculpted into the same
// geometry; each face names the PART that moves it (sculpt.part(i)). A Rig gives
// every part a pivot you can turn, slide and scale like any scene object, and the
// GPU moves the faces — so the fighter's whole hull, spinning cannon and all, is
// still one draw call. (Under the hood this is three's own skinning with one bone
// per vertex: it keeps working under fog, depth passes and override materials.)
import * as THREE from "three";
import type { RenderCtx } from "../layer.ts";
import type { P3 } from "./sculpt.ts";

export interface Rig {
  /** Place and orient the whole model with this. */
  root: THREE.Group;
  /** parts[i] moves every face sculpted with .part(i). At rest each sits on its pivot, unrotated. */
  parts: THREE.Bone[];
  /** A mesh of this rig: geometry built with sculpt.build(true). */
  skin(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.SkinnedMesh;
}

/**
 * `pivots` are in authoring space (x right, y up, z toward the nose), one per part.
 * `parents[i]` names the part that part i rides on — an earlier one — or is −1 /
 * missing for a part that hangs off the model itself.
 */
export function createRig(ctx: RenderCtx, pivots: readonly P3[], parents: readonly number[] = []): Rig {
  const root = new THREE.Group();
  const parts: THREE.Bone[] = [];
  const rest: THREE.Matrix4[] = [];
  pivots.forEach(([x, y, z], i) => {
    const bone = new THREE.Bone();
    const parent = parents[i] ?? -1;
    if (parent >= 0) {
      const [px, py, pz] = pivots[parent];
      bone.position.set(x - px, y - py, pz - z);
      parts[parent].add(bone);
    } else {
      bone.position.set(x, y, -z);
      root.add(bone);
    }
    parts.push(bone);
    rest.push(new THREE.Matrix4().makeTranslation(-x, -y, z));
  });
  const skeleton = ctx.own(new THREE.Skeleton(parts, rest));
  const identity = new THREE.Matrix4();
  return {
    root,
    parts,
    skin(geometry, material) {
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.bind(skeleton, identity);
      // the parts move the faces well outside the rest-pose bounds: never cull by them
      mesh.frustumCulled = false;
      root.add(mesh);
      return mesh;
    },
  };
}
