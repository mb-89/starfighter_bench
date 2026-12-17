// sky.ts — what is out there (PLACEHOLDER: a star field on a black void).
import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { PAL } from "../palette.ts";

export function createSky(ctx: RenderCtx): Layer {
  const scene = ctx.scene as THREE.Scene; // the stage's own layers are handed the real scene
  const n = 1800;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = ctx.random() * 2 - 1, t = ctx.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    pos[i * 3] = Math.cos(t) * r * 3000;
    pos[i * 3 + 1] = u * 3000;
    pos[i * 3 + 2] = Math.sin(t) * r * 3000;
  }
  const geo = ctx.own(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = ctx.own(new THREE.PointsMaterial({ color: PAL.star, size: 1.6, sizeAttenuation: false, fog: false, depthWrite: false }));
  const stars = new THREE.Points(geo, mat);
  stars.frustumCulled = false;
  scene.add(stars);
  scene.background = new THREE.Color(PAL.void);
  return {
    name: "sky",
    frame() { stars.position.copy(ctx.camera.position); },
  };
}
