// ─────────────────────────────────────────────────────────────────────────────
// scene.ts — PERCEPTUAL layer: the renderer's composition root.
//
// Reads world state, draws it. Owns no game logic. main.ts rebuilds this whole
// module graph when any file under render/ changes (a heavier reload than a
// tuning edit: the scene is rebuilt, the world is untouched).
//
// Everything you see is a LAYER (layer.ts) in its own file. This file only:
//   • creates the WebGL renderer, the scene and the camera
//   • works out the ship's interpolated pose once per frame
//   • runs the layers — each one fenced, so a crash in one never blanks the rest
//   • hands the HUD a way to project world points to screen pixels
//
// THE STAGE is the part of the picture that is always there, whatever is flying
// through it: the camera (camera.ts), the light and haze (stage/lighting.ts), the
// sky, the dust and the rocks, and the HDR chain every pixel leaves through
// (post.ts). The models and the effects are mounted on top of it.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { GameEvent, World, Vec3 } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";
import { lerp, type CameraRig, type Layer, type PostFx, type RenderCtx, type ShipPose } from "./layer.ts";
import { createPost } from "./post.ts";
import { createCameraRig } from "./camera.ts";
import { createLighting } from "./stage/lighting.ts";
import { createFx } from "./fx.ts";
import { createSky } from "./sky.ts";
import { createDust } from "./dust.ts";
import { createRocks } from "./rocks.ts";
import { createFrigate } from "./frigate.ts";
import { createEnemies } from "./enemies.ts";
import { createShip } from "./ship.ts";
import { createProjectiles } from "./projectiles.ts";
import { createChoreography } from "./events.ts";

/** A rail-space point projected to CSS pixels (origin = top-left of the canvas). */
export interface ScreenPoint { x: number; y: number; visible: boolean; }

/** Cost of the last frame, for the HUD's performance readout. */
export interface RenderInfo {
  drawCalls: number;
  triangles: number;
  /** Internal resolution scale in use (1 = native; drops when the frame rate sags). */
  scale: number;
}

export interface Engine {
  event(ev: GameEvent, w: World, T: Tuning): void;
  frame(view: FrameView): void;
  /** Rail space (x, y, z ahead) → CSS pixels. `visible` is false behind the camera. */
  project(x: number, y: number, z: number, out: ScreenPoint): ScreenPoint;
  info(): RenderInfo;
  /**
   * Look-dev: park the camera at a rail-space position looking at a rail-space
   * target (fov in degrees), overriding the chase camera. Pass null to hand it back.
   */
  debugCamera(pos: Vec3 | null, target?: Vec3, fov?: number): void;
  /**
   * Look-dev: the camera feedback and the screen feedback, to fire by hand —
   * __sf.engine.rig.shake(0.6), __sf.engine.post.shock(0.5, 0.5, 1). (In the game
   * only the choreography, events.ts, calls them.)
   */
  rig: CameraRig;
  post: PostFx;
  dispose(): void;
}

const COSMETIC_SEED = 0x2f6e2b1;

export function createEngine(parent: HTMLElement): Engine {
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.info.autoReset = false;
  parent.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 1, 0.5, 4000);

  // ── resources + cosmetic randomness ──
  const owned: { dispose(): void }[] = [];
  let seed = COSMETIC_SEED;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // ── the ship's pose, shared by every layer ──
  const pose: ShipPose = { x: 0, y: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vy: 0, speed: 0, thrust: 0, alive: true };
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const poseRot = new THREE.Matrix4();
  const v3 = new THREE.Vector3();
  const shipPoint = (local: Vec3, out: Vec3, side = 1): Vec3 => {
    v3.set(local.x * side, local.y, -local.z).applyMatrix4(poseRot);
    out.x = pose.x + v3.x;
    out.y = pose.y + v3.y;
    out.z = -v3.z;
    return out;
  };

  const ctx = {
    renderer, scene, camera, pose, shipPoint,
    size: { width: 1, height: 1, pixelRatio: renderer.getPixelRatio() },
    own<R extends { dispose(): void }>(r: R): R { owned.push(r); return r; },
    random,
  } as unknown as RenderCtx; // rig / post / fx are attached just below, before any other layer is built

  // ── layers ──
  // Each drawn layer gets its own group to build into, so `?hide=fx,dust` (comma-separated
  // layer names) can switch any of them off: look-dev, screenshots, hunting a frame-rate thief.
  // A hidden layer is neither drawn nor run.
  const hidden = new Set((new URLSearchParams(location.search).get("hide") ?? "").split(",").filter(Boolean));
  const mount = <L extends Layer>(name: string, make: (c: RenderCtx) => L): L => {
    const group = new THREE.Group();
    group.name = name;
    group.visible = !hidden.has(name);
    scene.add(group);
    const layer = make(Object.create(ctx, { scene: { value: group } }) as RenderCtx);
    if (layer.name !== name) throw new Error(`layer "${layer.name}" mounted as "${name}"`);
    return layer;
  };

  // the three services every other layer may call are attached to the context first
  const post = createPost(ctx);
  ctx.post = post;
  const rig = createCameraRig(ctx);
  ctx.rig = rig;
  const fx = mount("fx", createFx);
  ctx.fx = fx;

  // in draw-preparation order: the camera first (later layers billboard against it), the HDR chain last
  const drawn: Layer[] = [
    mount("sky", createSky),
    mount("dust", createDust),
    mount("rocks", createRocks),
    mount("frigate", createFrigate),
    mount("enemies", createEnemies),
    mount("ship", createShip),
    mount("projectiles", createProjectiles),
    fx,
    mount("events", createChoreography),
  ];
  const layers: Layer[] = [rig, createLighting(scene), ...drawn.filter((l) => !hidden.has(l.name)), post];
  const switchedOff = drawn.filter((l) => hidden.has(l.name)); // built all the same, so still owed a dispose()

  // ── fences ──
  const faults = new Map<string, number>();
  const fault = (layer: Layer, what: string, err: unknown) => {
    const n = (faults.get(layer.name) ?? 0) + 1;
    faults.set(layer.name, n);
    if (n <= 2) console.error(`[render:${layer.name}] ${what} failed`, err);
  };

  const resize = () => {
    const width = Math.max(1, parent.clientWidth || window.innerWidth);
    const height = Math.max(1, parent.clientHeight || window.innerHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    ctx.size.width = width;
    ctx.size.height = height;
    ctx.size.pixelRatio = pixelRatio;
    for (const l of layers) {
      try { l.resize?.(width, height, pixelRatio); } catch (e) { fault(l, "resize", e); }
    }
  };
  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
  observer?.observe(parent);
  window.addEventListener("resize", resize);
  resize();

  let epoch = -1;
  const info: RenderInfo = { drawCalls: 0, triangles: 0, scale: 1 };
  const proj = new THREE.Vector3();
  let debugCam: { px: number; py: number; pz: number; tx: number; ty: number; tz: number; fov: number } | null = null;

  return {
    event(ev, w, T) {
      for (const l of layers) {
        if (!l.event) continue;
        try { l.event(ev, w, T); } catch (e) { fault(l, `event ${ev.kind}`, e); }
      }
    },

    frame(view) {
      if (view.epoch !== epoch) {
        // a different world: nothing visual carries over
        epoch = view.epoch;
        seed = COSMETIC_SEED;
        for (const l of layers) {
          try { l.reset?.(); } catch (e) { fault(l, "reset", e); }
        }
      }

      const s = view.w.ship;
      const a = view.alpha;
      pose.x = lerp(s.prevPos.x, s.pos.x, a);
      pose.y = lerp(s.prevPos.y, s.pos.y, a);
      pose.yaw = lerp(s.prevAim.x, s.aim.x, a);
      pose.pitch = lerp(s.prevAim.y, s.aim.y, a);
      pose.roll = lerp(s.prevRoll, s.roll, a);
      pose.vx = s.vel.x;
      pose.vy = s.vel.y;
      pose.speed = view.w.speed;
      pose.thrust = s.thrust;
      pose.alive = s.alive;
      euler.set(pose.pitch, -pose.yaw, pose.roll, "YXZ");
      poseRot.makeRotationFromEuler(euler);

      for (const l of layers) {
        try { l.frame(view); } catch (e) { fault(l, "frame", e); }
        if (l === rig && debugCam) {
          camera.position.set(debugCam.px, debugCam.py, -debugCam.pz);
          camera.up.set(0, 1, 0);
          camera.lookAt(debugCam.tx, debugCam.ty, -debugCam.tz);
          if (camera.fov !== debugCam.fov) { camera.fov = debugCam.fov; camera.updateProjectionMatrix(); }
          camera.updateMatrixWorld();
        }
      }

      if (view.draw) {
        renderer.info.reset();
        try { post.render(); } catch (e) { fault(post, "render", e); }
        info.drawCalls = renderer.info.render.calls;
        info.triangles = renderer.info.render.triangles;
        info.scale = post.scale();
      }
    },

    project(x, y, z, out) {
      proj.set(x, y, -z).project(camera);
      out.x = (proj.x * 0.5 + 0.5) * ctx.size.width;
      out.y = (-proj.y * 0.5 + 0.5) * ctx.size.height;
      out.visible = proj.z > -1 && proj.z < 1;
      return out;
    },

    info: () => info,

    debugCamera(pos, target = { x: 0, y: 0, z: 0 }, fov = 40) {
      debugCam = pos ? { px: pos.x, py: pos.y, pz: pos.z, tx: target.x, ty: target.y, tz: target.z, fov } : null;
    },

    rig,
    post,

    dispose() {
      observer?.disconnect();
      window.removeEventListener("resize", resize);
      for (const l of [...layers, ...switchedOff]) {
        try { l.dispose?.(); } catch (e) { fault(l, "dispose", e); }
      }
      for (const r of owned) {
        try { r.dispose(); } catch { /* already gone */ }
      }
      owned.length = 0;
      renderer.dispose();
      // give the GPU its memory back now, not when the collector gets round to the canvas: every hot
      // reload builds a new renderer, and a browser only lets a page hold so many live contexts
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
