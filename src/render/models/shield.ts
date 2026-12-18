// ─────────────────────────────────────────────────────────────────────────────
// shield.ts — the fighter's shield: the one part of the ship that is not metal.
//
// It is invisible until something lands on it. Then a shell of light stands
// around the hull for a few tenths of a second — a honeycomb, brightest where
// you look along its surface, with a ripple running from the nose to the tail —
// and the pilot knows the hit was taken by the shield and not by the airframe.
// The same shell is what the ship condenses out of when it is put back on the
// range after a loss.
//
// One additive draw call, and only while it is lit. The honeycomb costs no
// geometry: every triangle of a geodesic ball carries its own corner weights,
// and the walls are drawn where the two largest of them are equal. That is the
// dual of the triangulation — hexagons (and twelve pentagons) with no seam and
// no pinched pole, however the ball is stretched.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { RenderCtx } from "../layer.ts";
import { glowMat } from "../materials.ts";
import { SHIP_SIZE } from "../../hardpoints.ts";
import { after, patch } from "./live.ts";

/** Half-extents of the shell: the hull's own, with room for the fins, the pods and both guns. */
const RADII = { x: SHIP_SIZE.halfSpan + 0.8, y: SHIP_SIZE.halfHeight + 1.0, z: SHIP_SIZE.halfLength + 0.85 };
/** The hull sits low in it: the fins stand taller than the belly hangs. */
const LIFT = 0.3;
/** Subdivisions of the ball: this many cells across is a pattern you can still read from the chase camera. */
const DETAIL = 3;

export interface Shield {
  mesh: THREE.Mesh;
  /**
   * Light it for this frame. `flash` is the hit (0..1 and beyond: it blooms from
   * about 0.3), `shimmer` the steady glow of a shell that is merely up, `front`
   * where the ripple stands (−1 = at the nose … +1 = at the tail; beyond either,
   * off the shell), `swell` the size of the shell (1 = fitted to the hull).
   */
  set(flash: number, shimmer: number, front: number, swell: number, color: THREE.Color): void;
}

export function createShield(ctx: RenderCtx): Shield {
  const geometry = ctx.own(new THREE.IcosahedronGeometry(1, DETAIL));
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const cell = new Float32Array(position.count * 3);
  const n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    // a stretched ball's normal is its direction squashed the other way
    n.set(x / RADII.x, y / RADII.y, z / RADII.z).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
    position.setXYZ(i, x * RADII.x, y * RADII.y + LIFT, z * RADII.z);
    cell[i * 3 + (i % 3)] = 1; // corner weights: (1, 0, 0), (0, 1, 0), (0, 0, 1) round each triangle
  }
  geometry.setAttribute("cell", new THREE.BufferAttribute(cell, 3));
  geometry.deleteAttribute("uv");
  geometry.computeBoundingSphere();

  // x = flash, y = shimmer, z = where the ripple stands along the hull (scene z)
  const state = new THREE.Vector3(0, 0, 0);
  const material = ctx.own(glowMat(0xffffff, 1, { additive: true, fog: false }));
  patch(material, "shield", (shader) => {
    shader.uniforms.uShell = { value: state };
    shader.vertexShader = after(
      after(shader.vertexShader, "common", "attribute vec3 cell;\nvarying vec3 vCell;\nvarying vec3 vShellNormal;\nvarying vec3 vShellEye;\nvarying float vShellZ;"),
      "project_vertex", "vCell = cell;\nvShellNormal = normalMatrix * normal;\nvShellEye = -mvPosition.xyz;\nvShellZ = position.z;",
    );
    shader.fragmentShader = after(
      after(shader.fragmentShader, "common", "varying vec3 vCell;\nvarying vec3 vShellNormal;\nvarying vec3 vShellEye;\nvarying float vShellZ;\nuniform vec3 uShell;"),
      "color_fragment", `
        float cellLow = min(vCell.x, min(vCell.y, vCell.z));
        float cellHigh = max(vCell.x, max(vCell.y, vCell.z));
        float seam = 2.0 * cellHigh + cellLow - 1.0; // 0 on a wall of the honeycomb, 1 at the heart of a cell
        float wall = 1.0 - smoothstep(0.0, 0.05 + 1.5 * fwidth(seam), seam);
        float graze = 1.0 - abs(dot(normalize(vShellNormal), normalize(vShellEye)));
        float rim = graze * graze * graze;
        float ripple = exp(-pow((vShellZ - uShell.z) * 1.15, 2.0));
        diffuseColor.rgb *= uShell.x * (rim * 1.5 + wall * (0.22 + 1.7 * ripple) + ripple * 0.2)
          + uShell.y * (rim * 0.6 + wall * 0.2);`,
    );
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;

  return {
    mesh,
    set(flash, shimmer, front, swell, color) {
      mesh.visible = flash > 0.004 || shimmer > 0.004;
      if (!mesh.visible) return;
      state.set(flash, shimmer, front * RADII.z); // the nose is toward −z
      mesh.scale.setScalar(swell);
      material.color.copy(color);
    },
  };
}
