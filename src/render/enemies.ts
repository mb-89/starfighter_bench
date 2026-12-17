// enemies.ts — the drone roster (PLACEHOLDER: one coloured octahedron per kind).
// Turrets, the core and the armour plates belong to the frigate: frigate.ts draws those.
import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { place } from "./layer.ts";
import { pool } from "./pool.ts";
import { hullMat, glowMat } from "./materials.ts";
import { PAL } from "../palette.ts";

export function createEnemies(ctx: RenderCtx): Layer {
  const geo = ctx.own(new THREE.OctahedronGeometry(1, 0));
  const mats: Record<string, THREE.Material> = {
    dart: ctx.own(hullMat(PAL.enemyPlate, { emissive: PAL.enemyGlow, emissiveGlow: 0.6 })),
    striker: ctx.own(hullMat(PAL.enemyPlate, { emissive: PAL.enemyGlow2, emissiveGlow: 0.9 })),
    mine: ctx.own(hullMat(PAL.enemyHull, { emissive: PAL.fireDeep, emissiveGlow: 0.9 })),
    gunship: ctx.own(hullMat(PAL.enemyHull, { emissive: PAL.enemyGlow, emissiveGlow: 0.4 })),
  };
  const hot = ctx.own(glowMat(0xffffff, 3));
  const meshes = pool(ctx.scene, () => new THREE.Mesh(geo, mats.dart));
  return {
    name: "enemies",
    reset() { meshes.clear(); },
    frame(view) {
      meshes.begin();
      for (const e of view.w.enemies) {
        const mat = mats[e.kind];
        if (!e.alive || !mat) continue;
        const m = meshes.next();
        m.material = e.hitFlash > 0 ? hot : mat;
        place(m.position, e, view.alpha);
        m.scale.setScalar(e.radius);
        m.rotation.y = view.simTime * 1.5 + e.seed * 6;
      }
      meshes.end();
    },
  };
}
