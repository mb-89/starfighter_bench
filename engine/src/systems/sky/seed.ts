// seed — the sky every series-1 entry started from: 1,400 white points in a
// box that scrolls with distance flown, on near-black. Kept for comparison.

import * as THREE from "three";
import type { SkyImpl } from "./index.ts";
import { rng } from "../../core/math.ts";

export function createSeedSky(): SkyImpl {
  const r = rng(3);
  const N = 1400, W = 5200, H = 3400, D = 2400;
  const base = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    base[i * 3] = (r() - 0.5) * W;
    base[i * 3 + 1] = (r() - 0.5) * H;
    base[i * 3 + 2] = r() * D;
  }
  const pos = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, depthWrite: false, depthTest: false });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  const bg = new THREE.Mesh(
    new THREE.SphereGeometry(4000, 16, 8),
    new THREE.MeshBasicMaterial({ color: 0x05060a, side: THREE.BackSide, depthWrite: false, depthTest: false }),
  );
  bg.renderOrder = 0;
  pts.renderOrder = 1;
  const g = new THREE.Group();
  g.add(bg, pts);
  return {
    object: g,
    update(v) {
      for (let i = 0; i < N; i++) {
        pos[i * 3] = base[i * 3];
        pos[i * 3 + 1] = base[i * 3 + 1];
        pos[i * 3 + 2] = ((base[i * 3 + 2] + v.sky.travel) % D) - D;
      }
      geo.attributes.position.needsUpdate = true;
    },
    dispose() {
      geo.dispose(); mat.dispose(); bg.geometry.dispose(); (bg.material as THREE.Material).dispose();
    },
  };
}
