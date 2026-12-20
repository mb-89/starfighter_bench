// view.ts — everything the renderer needs for one frame, as plain numbers.
// Scenes and the warp timeline produce a View; the renderer only draws it.
// A View is a pure function of (world, alpha, variants), so a paused frame
// always looks the same, and the frame tool can render any frame headless.

import type { V3 } from "../core/math.ts";
import { lerp, lerpAngle, clamp } from "../core/math.ts";
import type { World, SceneId } from "../sim/world.ts";
import { T } from "../sim/tuning.ts";
import { chaseRest } from "../sim/camera.ts";
import * as P from "../core/params.ts";
import { titleView, warpOutView, warpInView, physics, planetFrom } from "../systems/warp/timeline.ts";
import type { Game } from "../sim/game/types.ts";
import { sectionAt } from "../sim/level/index.ts";

export interface View {
  scene: SceneId;
  frame: number; // sceneTick shown on screen
  t: number; // seconds into the scene (interpolated)
  phase: string; // name of the timeline phase, for talking about it
  cam: { pos: V3; target: V3; roll: number; fov: number };
  ship: { pos: V3; pitch: number; yaw: number; roll: number; glow: number };
  /** Window of real space in the void: everything within `theta` of `dir` is real. π = all real. */
  cap: { dir: V3; theta: number; rim: number; seed: number };
  points: { front: number; behind: number }; // the two lights in the void
  voidLight: number; // 0 = sun lighting, 1 = the void's fluorescent light
  speed: number; // units/s for dust and streaks
  travel: number; // distance, drives dust positions
  planet: { dir: V3; theta: number; spin: number; axis: V3 }; // spin: radians round the orbit, about axis
  sky: { x: number; y: number; travel: number }; // parallax drivers
  title: number; // title text opacity
  warp: number; // the ship's switchover: 0 = battle, 1 = warp (guns in, flaps up, iris open)
  burn: number; // afterburner 0…1 (boost; leaving for the warp)
  throttle: number; // how hard the drives push, 0…1
  wake: [number, number, number]; // where the exhaust goes in the world: back (+z), slanted by sideways speed
  /** The level in play: the renderer, the reticle and the music read it (never write). */
  level: { g: Game; d: number; alpha: number; scene: SceneId } | null;
  /** Ship poses on top of its mode (guns stowed, heat, shield, rail, rockets, drones), or null. */
  pose: Record<string, number> | null;
  /** The drives' share of the power (opens the iris); −1: the "Drives" slider. */
  drive: number;
}

export function base(): View {
  return {
    scene: "training", frame: 0, t: 0, phase: "",
    cam: { ...chaseRest(0, 0), roll: 0, fov: T.fovBase },
    ship: { pos: [0, 0, 0], pitch: 0, yaw: 0, roll: 0, glow: 1.6 },
    cap: { dir: [0, 0, -1], theta: Math.PI, rim: 0, seed: 0 },
    points: { front: 0, behind: 0 },
    voidLight: 0,
    speed: T.cruiseSpeed, travel: 0,
    planet: planetFrom(0, 0),
    sky: { x: 0, y: 0, travel: 0 },
    title: 0,
    warp: 0, burn: 0, throttle: 0.8, wake: [0, 0, 1],
    level: null, pose: null, drive: -1,
  };
}

export function viewOf(w: World, alpha: number, warpVariant: string): View {
  // frame N is the state after N ticks; between ticks we interpolate
  const t = Math.max(0, (w.sceneTick - 1 + alpha) / 120);
  let v: View;
  switch (w.scene) {
    case "title": v = titleView(base(), t); break;
    case "warpout": v = warpOutView(base(), t, warpVariant, w, alpha); break;
    case "warpin": v = warpInView(base(), t, warpVariant, w, alpha); break;
    case "level": v = levelView(trainingView(base(), w, alpha), w, alpha); break;
    default: v = trainingView(base(), w, alpha);
  }
  if (w.game && w.scene === "warpin") v.level = { g: w.game, d: w.game.d, alpha, scene: w.scene };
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
  v.burn = boostF;
  v.throttle = 0.8 + 0.2 * boostF;
  // the gas stays where the ship was: sideways speed against forward speed slants the trail
  v.wake = [-s.vx / w.speed, -s.vy / w.speed, 1];
  v.cam.pos = [lerp(c.px, c.x, a), lerp(c.py, c.y, a), lerp(c.pz, c.z, a)];
  v.cam.target = chaseRest(x, y).target;
  v.cam.fov = lerp(c.pfov, c.fov, a);
  v.warp = lerp(w.pfold, w.fold, a);
  v.sky = { x: v.cam.pos[0], y: v.cam.pos[1] - P.get("cam.height"), travel: 0 };
  physics(v, w, a);
  return v;
}

/** The level on top of free flight: the ship's shape shows the power split. */
function levelView(v: View, w: World, a: number): View {
  const g = w.game!, e = g.e;
  v.level = { g, d: lerp(g.pd, g.d, a), alpha: a, scene: w.scene };
  v.phase = g.won ? "won" : g.lost ? "lost" : sectionAt(g.d).name;
  v.drive = e.pt[0];
  const pose: Record<string, number> = {
    heat: e.bar[2], shield: e.pt[1] > 0 ? 0.25 + 0.75 * e.bar[1] : 0, rail: g.rail,
    ready: g.misN / 6, drones: g.drones.length ? 1 : 0,
  };
  // weapons off (a tip elsewhere): the guns go into the bay; full shields: it hunkers down
  if (e.pt[2] === 0) Object.assign(pose, { guns: 0, barrel: 0, doors: 0 });
  if (e.tip === 1) Object.assign(pose, { wings: 1, shield: 1 });
  if (e.tip === 0) { v.burn = 1; v.ship.glow = 4.6; }
  v.pose = pose;
  if (g.lost) {
    const t = g.endT / 120;
    v.ship.roll += t * 2.2;
    v.ship.pitch -= t * 0.4;
    v.ship.pos = [v.ship.pos[0], v.ship.pos[1] - t * t * 3, v.ship.pos[2]];
    v.ship.glow = Math.max(0, 1.6 - t);
    v.throttle = 0.2;
  }
  return v;
}
