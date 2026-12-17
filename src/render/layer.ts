// ─────────────────────────────────────────────────────────────────────────────
// layer.ts — the contract between the renderer's parts. Types + tiny math only.
//
// scene.ts is the composition root: it owns the WebGL renderer, builds a
// RenderCtx, and runs a list of LAYERS. Every visual thing is a layer in its own
// file (sky, rocks, ship, enemies, projectiles, particles, …). A layer:
//   • READS the world (never writes it — the sim does not know the renderer exists)
//   • interpolates with view.alpha, animates with view.fxDt (sim seconds: FX freeze
//     on pause, crawl in slow-mo, and repeat exactly in the screenshot harness)
//   • reacts to GameEvents ("what happened") with whatever sells it
//
// COORDINATES. The sim's RAIL SPACE is x = right, y = up, z = distance AHEAD.
// three.js looks down −Z, so a rail point (x, y, z) is drawn at (x, y, −z):
// models are built with the nose toward −Z. The player ship sits at z = 0 and the
// world scrolls toward the camera at view.w.speed.
//
// LIGHT. Linear HDR all the way to the final tone-map. Lit surfaces stay ≤ 1.0;
// anything meant to glow is a colour × `glow` multiplier (3+ blooms). See
// materials.ts.
// ─────────────────────────────────────────────────────────────────────────────

import type * as THREE from "three";
import type { GameEvent, World, Vec3 } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";

/** Direction TOWARD the sun, in scene space (unit length): ahead, up and to the left. */
export const SUN_DIR = { x: -0.5145, y: 0.3430, z: -0.7860 } as const;

/** The player ship as drawn this frame (interpolated between two sim steps). Rail space. */
export interface ShipPose {
  x: number;
  y: number;
  yaw: number; // + = nose right
  pitch: number; // + = nose up
  roll: number; // + = left wing down (bank + barrel-roll spin)
  vx: number; // lateral velocity
  vy: number;
  speed: number; // forward speed (u/s)
  thrust: number; // −1 full brake … +1 full boost
  alive: boolean;
}

export interface Layer {
  /** Shown in error reports: a crash in one layer is caught and the others keep drawing. */
  name: string;
  /** Something happened in the sim. Called for every event, in order, before frame(). */
  event?(ev: GameEvent, w: World, T: Tuning): void;
  /** Once per rendered frame, before the draw. */
  frame(view: FrameView): void;
  /** The world was replaced (restart, save-state load): drop instances, trails, particles. */
  reset?(): void;
  resize?(width: number, height: number, pixelRatio: number): void;
  /** Free what ctx.own() doesn't know about (DOM nodes, listeners). */
  dispose?(): void;
}

/** Camera feedback. The camera decides HOW it moves; callers only say how hard it was hit. */
export interface CameraRig {
  /** Trauma, 0..1: adds up, decays on its own; shake = trauma². Scaled by T.camShake. */
  shake(trauma: number): void;
  /** Recoil impulse in camera space (world units / radians); springs home. Scaled by T.camRecoil. */
  kick(back: number, up?: number, roll?: number): void;
  /** A momentary FOV pop in degrees that eases back out. */
  punch(fovDeg: number): void;
}

/** Whole-screen feedback (lives in the post-processing chain). */
export interface PostFx {
  /** Additive full-screen flash; `strength` 0..1 fades over `life` seconds. */
  flash(color: number, strength: number, life?: number): void;
  /** The ship took a hit: damage vignette + a jolt of chromatic split, 0..1. */
  hurt(strength: number): void;
  /** A shockwave ripple across the screen from a point in normalised screen space (0..1, y down). */
  shock(sx: number, sy: number, strength: number): void;
}

/** One burst of particles. Positions and directions are in rail space. */
export interface Burst {
  count: number;
  /** Launch speed in u/s; each particle gets speed × (1 − jitter · rand). */
  speed: number;
  jitter?: number; // default 0.6
  /** Cone axis (need not be unit length). Omit for a full sphere. */
  dir?: Vec3;
  /** Cone half-angle in radians around `dir` (default 0.5). */
  cone?: number;
  /** Velocity added to every particle (e.g. the velocity of the thing that blew up). */
  inherit?: Vec3;
  life: number; // seconds (the emitter varies it ±30 %)
  size: number; // world units at birth
  grow?: number; // size multiplier reached at death (smoke 3–5, sparks 0.2; default 1)
  color: number; // sRGB hex at birth
  fade?: number; // sRGB hex at death (default = color)
  glow?: number; // HDR multiplier at birth (default 1; 3+ blooms)
  drag?: number; // velocity damping, 1/s (default 0)
  /**
   * true (default): the burst belongs to the WORLD — it is swept back past the ship
   * at the world scroll speed, like the wreck that made it.
   * false: it rides in the ship's frame (muzzle flash, engine wash).
   */
  world?: boolean;
}

/** The particle/flash toolbox every layer may use. Rail-space positions. */
export interface Fx {
  /** Additive, velocity-stretched streaks. */
  sparks(x: number, y: number, z: number, b: Burst): void;
  /** Soft alpha-blended puffs (never bloom; `glow` is ignored). */
  smoke(x: number, y: number, z: number, b: Burst): void;
  /** One camera-facing additive glow that swells and dies. */
  flash(x: number, y: number, z: number, size: number, color: number, life: number, glow?: number, world?: boolean): void;
  /** A shockwave ring expanding to `radius`, facing the camera. */
  ring(x: number, y: number, z: number, radius: number, color: number, life: number, glow?: number, world?: boolean): void;
  /** A pooled point light that fades out (a handful may be live at once; extra calls steal the weakest). */
  light(x: number, y: number, z: number, color: number, intensity: number, range: number, life: number, world?: boolean): void;
  /** Tumbling lit shards (always world-anchored). */
  debris(x: number, y: number, z: number, count: number, speed: number, size: number, color: number, life: number, inherit?: Vec3): void;
  /** The composed fireball. `power` ≈ blast radius in world units (2 = a pop … 22 = an artillery shell). */
  explosion(x: number, y: number, z: number, power: number, tint?: number): void;
}

/** What scene.ts hands to every layer factory. */
export interface RenderCtx {
  renderer: THREE.WebGLRenderer;
  /** Add your objects here. (A group of your own inside the real scene: `?hide=<layer name>` switches it off.) */
  scene: THREE.Object3D;
  camera: THREE.PerspectiveCamera;
  /** This frame's interpolated ship (filled by scene.ts before any layer runs). */
  pose: ShipPose;
  /** Ship-local hardpoint (hardpoints.ts) → rail space, through this frame's pose. `side` −1 mirrors x. */
  shipPoint(local: Vec3, out: Vec3, side?: number): Vec3;
  rig: CameraRig;
  post: PostFx;
  fx: Fx;
  /** Viewport in CSS pixels and the device-pixel ratio in use. */
  size: { width: number; height: number; pixelRatio: number };
  /** Register a GPU resource (geometry, material, texture, render target): freed when the renderer is rebuilt. Returns it. */
  own<R extends { dispose(): void }>(resource: R): R;
  /** Cosmetic randomness, 0..1, seeded (never Math.random in a layer: screenshots must repeat). */
  random(): number;
}

// ── tiny math ───────────────────────────────────────────────────────────────
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Frame-rate independent approach: `current` chases `target` at `rate` (1/s). */
export function damp(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

/** Interpolated rail position of anything with pos/prev → a three.js position (x, y, −z). */
export function place(
  target: { set(x: number, y: number, z: number): unknown },
  o: { pos: Vec3; prev: Vec3 },
  alpha: number,
): void {
  target.set(lerp(o.prev.x, o.pos.x, alpha), lerp(o.prev.y, o.pos.y, alpha), -lerp(o.prev.z, o.pos.z, alpha));
}
