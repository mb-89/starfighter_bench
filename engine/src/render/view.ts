// view.ts — everything the renderer needs for one frame, as plain numbers.
// Scenes and the warp timeline produce a View; the renderer only draws it.
// A View is a pure function of (world, alpha, variants), so a paused frame
// always looks the same, and the frame tool can render any frame headless.

import type { V3 } from "../core/math.ts";
import { lerp, lerpAngle, clamp } from "../core/math.ts";
import type { World, SceneId } from "../sim/world.ts";
import { T } from "../sim/tuning.ts";
import { titleView, warpOutView, warpInView, PLANET_FINAL } from "../systems/warp/timeline.ts";

export interface View {
  scene: SceneId;
  frame: number; // sceneTick shown on screen
  t: number; // seconds into the scene (interpolated)
  phase: string; // name of the timeline phase, for talking about it
  cam: { pos: V3; target: V3; roll: number; fov: number };
  ship: { pos: V3; pitch: number; yaw: number; roll: number; glow: number };
  /** Window of real space in the void: everything within `theta` of `dir` is real. π = all real. */
  cap: { dir: V3; theta: number; rim: number };
  points: { front: number; behind: number }; // the two lights in the void
  voidLight: number; // 0 = sun lighting, 1 = the void's fluorescent light
  speed: number; // units/s for dust and streaks
  travel: number; // distance, drives dust positions
  planet: { dir: V3; theta: number; spin: number };
  sky: { x: number; y: number; travel: number }; // parallax drivers
  title: number; // title text opacity
}

export function base(): View {
  return {
    scene: "training", frame: 0, t: 0, phase: "",
    cam: { pos: [0, T.camHeight, T.camDistance], target: [0, 0, -40], roll: 0, fov: T.fovBase },
    ship: { pos: [0, 0, 0], pitch: 0, yaw: 0, roll: 0, glow: 1.6 },
    cap: { dir: [0, 0, -1], theta: Math.PI, rim: 0 },
    points: { front: 0, behind: 0 },
    voidLight: 0,
    speed: T.cruiseSpeed, travel: 0,
    planet: { dir: PLANET_FINAL.dir, theta: PLANET_FINAL.theta, spin: 0 },
    sky: { x: 0, y: 0, travel: 0 },
    title: 0,
  };
}

export function viewOf(w: World, alpha: number, warpVariant: string): View {
  // frame N is the state after N ticks; between ticks we interpolate
  const t = Math.max(0, (w.sceneTick - 1 + alpha) / 120);
  let v: View;
  switch (w.scene) {
    case "title": v = titleView(base(), t); break;
    case "warpout": v = warpOutView(base(), t, warpVariant, w.from.titleT); break;
    case "warpin": v = warpInView(base(), t, w); break;
    default: v = trainingView(base(), w, alpha);
  }
  v.scene = w.scene;
  v.frame = w.sceneTick;
  v.t = w.sceneTick === 0 ? 0 : t;
  return v;
}

function trainingView(v: View, w: World, a: number): View {
  const s = w.ship, c = w.cam;
  const x = lerp(s.px, s.x, a), y = lerp(s.py, s.y, a);
  v.phase = "free flight";
  v.ship.pos = [x, y, 0];
  v.ship.roll = lerpAngle(s.proll, s.roll, a);
  v.ship.pitch = lerp(s.ppitch, s.pitch, a);
  const boostF = clamp((w.speed - T.cruiseSpeed) / (T.boostSpeed - T.cruiseSpeed));
  v.ship.glow = 1.6 + boostF * 2.4;
  v.cam.pos = [lerp(c.px, c.x, a), lerp(c.py, c.y, a), lerp(c.pz, c.z, a)];
  v.cam.target = [x * 0.25, y * 0.25, -40];
  v.cam.fov = lerp(c.pfov, c.fov, a);
  v.speed = w.speed;
  v.travel = lerp(w.pdist, w.dist, a);
  v.planet.spin = v.travel * 0.00004;
  v.sky = { x: v.cam.pos[0], y: v.cam.pos[1] - T.camHeight, travel: v.travel };
  return v;
}
