// rocks.ts — the debris field (PLACEHOLDER: instanced icosahedra).
import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { place } from "./layer.ts";
import { hullMat } from "./materials.ts";
import { PAL } from "../palette.ts";

const MAX = 256;

export function createRocks(ctx: RenderCtx): Layer {
  const mesh = new THREE.InstancedMesh(ctx.own(new THREE.IcosahedronGeometry(1, 0)), ctx.own(hullMat(PAL.rock, { rough: 0.95, metal: 0 })), MAX);
  mesh.frustumCulled = false;
  mesh.count = 0;
  ctx.scene.add(mesh);
  const d = new THREE.Object3D();
  return {
    name: "rocks",
    frame(view) {
      let i = 0;
      for (const r of view.w.asteroids) {
        if (!r.alive || i >= MAX) continue;
        place(d.position, r, view.alpha);
        d.scale.setScalar(r.radius);
        d.rotation.set(r.seed * 6.1, r.seed * 9.7 + view.simTime * 0.2 * (r.seed - 0.5), r.seed * 3.3);
        d.updateMatrix();
        mesh.setMatrixAt(i++, d.matrix);
      }
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { mesh.dispose(); },
  };
}
