// fx.ts — particles, flashes, shockwaves, lights (PLACEHOLDER: swelling glow balls only).
import * as THREE from "three";
import type { Burst, Fx, Layer, RenderCtx } from "./layer.ts";
import { PAL } from "../palette.ts";

interface Puff { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; life: number; size: number; z: number; world: boolean; color: THREE.Color; glow: number; }

export function createFx(ctx: RenderCtx): Layer & Fx {
  const geo = ctx.own(new THREE.SphereGeometry(1, 12, 8));
  const puffs: Puff[] = [];
  const spawn = (x: number, y: number, z: number, size: number, color: number, life: number, glow = 3, world = true) => {
    let p = puffs.find((q) => q.t >= q.life);
    if (!p) {
      if (puffs.length >= 96) return;
      const mat = ctx.own(new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      p = { mesh: new THREE.Mesh(geo, mat), mat, t: 0, life: 0, size: 1, z: 0, world: true, color: new THREE.Color(), glow: 1 };
      ctx.scene.add(p.mesh);
      puffs.push(p);
    }
    p.t = 0; p.life = life; p.size = size; p.z = z; p.world = world; p.color.setHex(color); p.glow = glow;
    p.mesh.position.set(x, y, -z);
    p.mesh.visible = true;
  };
  const none = (_x: number, _y: number, _z: number, _b: Burst) => {};
  return {
    name: "fx",
    sparks: none,
    smoke: none,
    flash: spawn,
    ring() {},
    light() {},
    debris() {},
    explosion(x, y, z, power, tint = PAL.fire) {
      spawn(x, y, z, power * 0.5, PAL.fireCore, 0.18, 6);
      spawn(x, y, z, power, tint, 0.5, 3);
    },
    reset() { for (const p of puffs) { p.t = p.life; p.mesh.visible = false; } },
    frame(view) {
      const dt = view.fxDt;
      for (const p of puffs) {
        if (p.t >= p.life) continue;
        p.t += dt;
        if (p.t >= p.life) { p.mesh.visible = false; continue; }
        const k = p.t / p.life;
        if (p.world) { p.z -= view.w.speed * dt; p.mesh.position.z = -p.z; }
        p.mesh.scale.setScalar(p.size * (0.35 + 0.65 * Math.sqrt(k)));
        p.mat.color.copy(p.color).multiplyScalar(p.glow * (1 - k) * (1 - k));
      }
    },
  };
}
