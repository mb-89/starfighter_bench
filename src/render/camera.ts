// camera.ts — the chase camera (PLACEHOLDER: follow + FOV kick + a plain shake).
import type { CameraRig, Layer, RenderCtx } from "./layer.ts";
import { damp } from "./layer.ts";

export function createCameraRig(ctx: RenderCtx): Layer & CameraRig {
  const cam = ctx.camera;
  let x = 0, y = 0, fov = 68, trauma = 0, snap = true;
  return {
    name: "camera",
    shake(t) { trauma = Math.min(1, trauma + t); },
    kick() {},
    punch() {},
    reset() { snap = true; trauma = 0; },
    frame(view) {
      const { T } = view;
      const p = ctx.pose;
      const dt = view.fxDt;
      const tx = p.x * (1 - T.camLateralLead), ty = p.y * (1 - T.camLateralLead);
      const boost = Math.max(0, p.thrust), brake = Math.max(0, -p.thrust);
      const tf = T.fovBase + T.fovBoostKick * boost - T.fovBrakePinch * brake;
      if (snap) { x = tx; y = ty; fov = tf; snap = false; }
      x = damp(x, tx, T.camLerp, dt);
      y = damp(y, ty, T.camLerp, dt);
      fov = damp(fov, tf, T.fovResponse, dt);
      trauma = Math.max(0, trauma - dt * 1.6);
      const s = trauma * trauma * T.camShake;
      cam.position.set(x + (ctx.random() - 0.5) * s, y + T.camHeight + (ctx.random() - 0.5) * s, T.camDistance);
      cam.lookAt(x + Math.sin(p.yaw) * 60 * T.camAimLook, y + T.camHeight * 0.45 + Math.sin(p.pitch) * 60 * T.camAimLook, -60);
      cam.rotateZ(p.roll * T.camRollFollow);
      if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld();
    },
  };
}
