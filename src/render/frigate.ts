// frigate.ts — the frigate: hull, turrets, shutters, reactor core
// (PLACEHOLDER: a slab with spheres where frigate-layout.ts says things are).
import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { lerp } from "./layer.ts";
import { hullMat, glowMat } from "./materials.ts";
import { FRIGATE } from "../frigate-layout.ts";
import { PAL } from "../palette.ts";

export function createFrigate(ctx: RenderCtx): Layer {
  const g = new THREE.Group();
  g.visible = false;
  const F = FRIGATE;
  const hull = new THREE.Mesh(
    ctx.own(new THREE.BoxGeometry(F.halfWidth * 2, F.halfHeight * 2, F.length).translate(0, 0, -F.length / 2 - 8)),
    ctx.own(hullMat(PAL.enemyHull)),
  );
  g.add(hull);
  const ball = ctx.own(new THREE.SphereGeometry(1, 14, 10));
  const turretMat = ctx.own(hullMat(PAL.enemyPlate, { emissive: PAL.enemyGlow, emissiveGlow: 0.8 }));
  const deadMat = ctx.own(hullMat(0x15161b));
  const turrets = F.turrets.map((t) => {
    const m = new THREE.Mesh(ball, turretMat);
    m.position.set(t.x, t.y, -t.z);
    m.scale.setScalar(F.turretRadius);
    g.add(m);
    return m;
  });
  const coreMat = ctx.own(glowMat(PAL.core, 1));
  const core = new THREE.Mesh(ball, coreMat);
  core.position.set(F.core.x, F.core.y, -F.core.z);
  core.scale.setScalar(F.coreRadius);
  g.add(core);
  ctx.scene.add(g);
  return {
    name: "frigate",
    frame(view) {
      const b = view.w.boss;
      g.visible = !!b;
      if (!b) return;
      const a = view.alpha;
      g.position.set(lerp(b.prev.x, b.pos.x, a), lerp(b.prev.y, b.pos.y, a), -lerp(b.prev.z, b.pos.z, a));
      const open = lerp(b.prevShutter, b.shutter, a);
      coreMat.color.setHex(PAL.core).multiplyScalar(0.25 + open * 4);
      for (let i = 0; i < turrets.length; i++) {
        const id = b.turretIds[i];
        let alive = false;
        for (const e of view.w.enemies) if (e.id === id && e.alive) { alive = true; break; }
        turrets[i].material = alive ? turretMat : deadMat;
      }
    },
  };
}
