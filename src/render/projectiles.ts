// projectiles.ts — everything in flight: tracers, shells, rockets, enemy bolts, the lance
// (PLACEHOLDER: glowing boxes and balls).
import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { lerp, place } from "./layer.ts";
import { pool } from "./pool.ts";
import { glowMat } from "./materials.ts";
import { PAL } from "../palette.ts";

export function createProjectiles(ctx: RenderCtx): Layer {
  const box = ctx.own(new THREE.BoxGeometry(0.22, 0.22, 5));
  const ball = ctx.own(new THREE.SphereGeometry(1, 10, 8));
  const mTracer = ctx.own(glowMat(PAL.tracer, 4));
  const mShell = ctx.own(glowMat(PAL.shell, 5));
  const mRocket = ctx.own(glowMat(PAL.rocketFlame, 5));
  const mBolt = ctx.own(glowMat(PAL.bolt, 4));
  const mOrb = ctx.own(glowMat(PAL.orb, 4));
  const mBack = ctx.own(glowMat(PAL.deflected, 4));
  const mBeam = ctx.own(glowMat(PAL.beam, 6, { additive: true }));
  const tracers = pool(ctx.scene, () => new THREE.Mesh(box, mTracer));
  const balls = pool(ctx.scene, () => new THREE.Mesh(ball, mShell));
  const beam = new THREE.Mesh(ctx.own(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).rotateX(Math.PI / 2)), mBeam);
  beam.visible = false;
  ctx.scene.add(beam);
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  return {
    name: "projectiles",
    reset() { tracers.clear(); balls.clear(); beam.visible = false; },
    frame(view) {
      const { w, alpha: a, T } = view;
      tracers.begin();
      balls.begin();
      for (const p of w.projectiles) {
        if (p.kind === "gatling") {
          const m = tracers.next();
          place(m.position, p, a);
          from.set(p.vel.x, p.vel.y, -p.vel.z).add(m.position);
          m.lookAt(from);
        } else {
          const m = balls.next();
          m.material = p.kind === "artillery" ? mShell : mRocket;
          place(m.position, p, a);
          m.scale.setScalar(p.kind === "artillery" ? 0.75 : 0.45);
        }
      }
      for (const b of w.bolts) {
        const m = balls.next();
        m.material = b.deflected ? mBack : b.kind === "orb" ? mOrb : mBolt;
        place(m.position, b, a);
        m.scale.setScalar(b.radius);
      }
      tracers.end();
      balls.end();

      const boss = w.boss;
      beam.visible = !!boss && (boss.beamOn || boss.beamCharge > 0);
      if (boss && beam.visible) {
        from.set(lerp(boss.prev.x, boss.pos.x, a), lerp(boss.prev.y, boss.pos.y, a), -lerp(boss.prev.z, boss.pos.z, a));
        to.set(lerp(boss.prevBeamX, boss.beamX, a), lerp(boss.prevBeamY, boss.beamY, a), 0);
        const len = from.distanceTo(to) * 1.5;
        const r = boss.beamOn ? T.bossBeamRadius : 0.15 + boss.beamCharge * 0.4;
        beam.position.copy(from).lerp(to, 0.75);
        beam.scale.set(r, r, len);
        beam.lookAt(to);
      }
    },
  };
}
