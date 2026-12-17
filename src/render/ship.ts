// ship.ts — the player's fighter (PLACEHOLDER: a dart with wings and two engine lights).
import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { hullMat, glowMat } from "./materials.ts";
import { HARDPOINTS } from "../hardpoints.ts";
import { PAL } from "../palette.ts";

export function createShip(ctx: RenderCtx): Layer {
  const g = new THREE.Group();
  const hull = ctx.own(hullMat(PAL.hull));
  const body = new THREE.Mesh(ctx.own(new THREE.ConeGeometry(1.0, 6.5, 6).rotateX(-Math.PI / 2)), hull);
  const wing = new THREE.Mesh(ctx.own(new THREE.BoxGeometry(8.2, 0.14, 1.7)), hull);
  wing.position.set(0, -0.1, 1.3);
  g.add(body, wing);
  const engine = ctx.own(glowMat(PAL.engine, 4));
  const nozzle = ctx.own(new THREE.SphereGeometry(0.34, 10, 8));
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(nozzle, engine);
    m.position.set(HARDPOINTS.engine.x * side, HARDPOINTS.engine.y, -HARDPOINTS.engine.z);
    g.add(m);
  }
  ctx.scene.add(g);
  return {
    name: "ship",
    frame() {
      const p = ctx.pose;
      g.visible = p.alive;
      g.position.set(p.x, p.y, 0);
      g.rotation.set(p.pitch, -p.yaw, p.roll, "YXZ");
    },
  };
}
