// dust — specks of real space streaming past the ship. At cruise they are short
// dashes that sell speed; at warp speed the same specks are long lines.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { rng } from "../../core/math.ts";

const N = 900;
const DEPTH = 1400; // the specks cycle through this depth
const NEAR = 30; // and pass this far behind the ship before wrapping

export interface Dust { object: THREE.LineSegments; update(v: View): void }

export function createDust(): Dust {
  const r = rng(7);
  const base = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    // a tube round the flight path, kept clear of the ship's lane
    const a = r() * Math.PI * 2, rad = 6 + Math.pow(r(), 0.7) * 180;
    base[i * 3] = Math.cos(a) * rad;
    base[i * 3 + 1] = Math.sin(a) * rad * 0.8;
    base[i * 3 + 2] = r() * DEPTH;
  }
  const pos = new Float32Array(N * 6);
  const col = new Float32Array(N * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const object = new THREE.LineSegments(geo, mat);
  object.frustumCulled = false;

  return {
    object,
    update(v) {
      const len = Math.min(420, Math.max(0.6, v.speed * 0.014));
      const bright = v.speed > 2000 ? 1.0 : 0.55;
      for (let i = 0; i < N; i++) {
        const z = ((base[i * 3 + 2] + v.travel) % DEPTH) - DEPTH + NEAR;
        const x = base[i * 3], y = base[i * 3 + 1];
        // fade in far away, fade out as they pass the camera
        const f = Math.min(1, (z + DEPTH - NEAR) / 300) * Math.min(1, (NEAR - z) / 12) * bright;
        const j = i * 6;
        pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
        pos[j + 3] = x; pos[j + 4] = y; pos[j + 5] = z - len;
        col[j] = 0.75 * f; col[j + 1] = 0.85 * f; col[j + 2] = 1.0 * f;
        col[j + 3] = 0; col[j + 4] = 0.05 * f; col[j + 5] = 0.15 * f; // tail fades
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      object.visible = v.speed > 1;
    },
  };
}
