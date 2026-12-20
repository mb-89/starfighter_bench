// ship — the seed's primitive ship, plus two light rigs: the sun for real
// space and a tired fluorescent tube for the void. The renderer blends them.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { flicker } from "../warp/timeline.ts";
import { SUN_DIR } from "../sky/index.ts";
import { register } from "../../core/variants.ts";

register("ship", "Ship", [{ id: "seed", label: "Seed", note: "the seed's cone-and-wings ship" }]);

export interface Ship {
  scene: THREE.Scene;
  update(v: View): void;
}

export function createShip(): Ship {
  const scene = new THREE.Scene();
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 4.2, 5),
    new THREE.MeshStandardMaterial({ color: 0xcfd8e6, metalness: 0.5, roughness: 0.35 }),
  );
  body.rotation.x = -Math.PI / 2;
  g.add(body);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x8894a8, metalness: 0.4, roughness: 0.5 });
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 1.3), wingMat);
  wingL.position.set(-1.7, 0, 0.4);
  wingL.rotation.z = 0.18;
  g.add(wingL);
  const wingR = wingL.clone();
  wingR.position.x = 1.7;
  wingR.rotation.z = -0.18;
  g.add(wingR);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 12), new THREE.MeshBasicMaterial({ color: 0x35c9ff }));
  glow.position.set(0, 0, 2.1);
  g.add(glow);
  g.rotation.order = "YXZ";
  scene.add(g);

  // real space: sun + faint blue bounce from the planet
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(...SUN_DIR).multiplyScalar(50);
  const bounce = new THREE.DirectionalLight(0x4c7cff, 0.5);
  bounce.position.set(0.4, -1, -0.3).multiplyScalar(50);
  const amb = new THREE.AmbientLight(0x8090b0, 0.35);
  // the void: hard light from straight above, sickly, plus a cold rim from behind
  const tube = new THREE.DirectionalLight(0xd9e6a2, 2.2);
  tube.position.set(0.15, 1, 0.1).multiplyScalar(50);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 0.9);
  rim.position.set(0, 0.2, 1).multiplyScalar(50);
  scene.add(sun, sun.target, bounce, bounce.target, amb, tube, tube.target, rim, rim.target);

  return {
    scene,
    update(v) {
      g.position.set(...v.ship.pos);
      g.rotation.set(-v.ship.pitch, v.ship.yaw, v.ship.roll);
      glow.scale.set(1, 1, v.ship.glow);
      const k = v.voidLight;
      sun.intensity = 2.6 * (1 - k);
      bounce.intensity = 0.5 * (1 - k);
      amb.intensity = 0.35 * (1 - k) + 0.04 * k;
      tube.intensity = 2.2 * k * flicker(v.t);
      rim.intensity = 0.9 * k * (0.4 + v.points.behind * 0.6);
    },
  };
}
