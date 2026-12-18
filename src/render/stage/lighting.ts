// lighting.ts — where the light comes from, and how distance swallows it.
//
// Three sources, three jobs:
//   SUN   warm and hard, from ahead-left (SUN_DIR — the disc in the sky is drawn
//         at the same place). Seen from the chase camera it is a back light: it
//         rims silhouettes and glints off a banked wing.
//   KEY   cool, from over the camera's right shoulder: it lights the faces the
//         player actually looks at, so a hull reads as form, not as a cut-out.
//   FILL  sky above, violet nebula below — colour in the shadows instead of black.
//
// CALIBRATION: with these strengths a white hullMat facet peaks just under 1.0
// (0.96 where it squarely faces the key), which is where the bloom threshold
// sits. The sun is the one to watch: from behind, its glint off a level wing top
// climbs faster than anything the key does (0.83 with the ship at the left edge
// of its box). They are tuning numbers (sunLight, keyLight, fillLight) so the
// look can be pushed live — check with ?zebra after.
//
// HAZE: fog from a fraction of T.enemySpawnZ out to just past it, so whatever
// arrives at the spawn line fades in instead of popping.
import * as THREE from "three";
import type { FrameView } from "../../loop.ts";
import { SUN_DIR, type Layer } from "../layer.ts";
import { PAL } from "../../palette.ts";

const KEY_COLOR = 0xcfe6ff;
const KEY_FROM = new THREE.Vector3(0.33, 0.58, 0.74); // behind the camera, above, to the right
const FILL_SKY = 0x6fb6d6;

export function createLighting(scene: THREE.Scene): Layer {
  const sun = new THREE.DirectionalLight(PAL.sun, 1);
  sun.position.set(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z).multiplyScalar(100);
  const key = new THREE.DirectionalLight(KEY_COLOR, 1);
  key.position.copy(KEY_FROM).multiplyScalar(100);
  const fill = new THREE.HemisphereLight(FILL_SKY, PAL.nebulaViolet, 1);
  const haze = new THREE.Fog(PAL.haze, 100, 300);
  scene.add(sun, key, fill);
  scene.fog = haze;

  return {
    name: "light",
    frame(view: FrameView) {
      const { T } = view;
      sun.intensity = T.sunLight;
      key.intensity = T.keyLight;
      fill.intensity = T.fillLight;
      // fog works on distance from the lens, which rides behind the ship
      haze.near = T.enemySpawnZ * T.hazeStart + T.camDistance;
      haze.far = Math.max(haze.near + 1, T.enemySpawnZ * 1.04 + T.camDistance);
    },
    dispose() {
      scene.remove(sun, key, fill);
      scene.fog = null;
    },
  };
}
