// camera.ts — the chase camera in real space: low and behind, so you mostly see
// the ship's back (owner's reference: Lylat Wars). It follows the ship, so the
// ship cannot leave the screen: its centre may reach the edge (half the ship
// out), not further. The edge comes from the camera numbers and the window's shape.

import * as P from "../core/params.ts";
import type { V3 } from "../core/math.ts";
import { T } from "./tuning.ts";

P.group("cam", "Chase camera", [
  { id: "cam.height", label: "Height above the ship", min: 0, max: 6, step: 0.05, def: 2 },
  { id: "cam.dist", label: "Distance behind", min: 4, max: 24, step: 0.1, def: 6 },
  { id: "cam.follow", label: "Follows the ship (1 = locked on)", min: 0.3, max: 1, step: 0.005, def: 0.93 },
  { id: "cam.look", label: "Looks above the ship", min: -2, max: 4, step: 0.05, def: 0.9 },
]);

/** Where the camera rests for a ship at (x, y): position and look target. free: there is no middle to stay near, it goes along wholly. */
export function chaseRest(x: number, y: number, free = false): { pos: V3; target: V3 } {
  const f = free ? 1 : P.get("cam.follow"), h = P.get("cam.height");
  return { pos: [x * f, y * f + h, P.get("cam.dist")], target: [x * f, y * f + P.get("cam.look"), -40] };
}

let aspect = 16 / 9;
/** The window's shape (width / height); the page sets it when the window changes. */
export function setAspect(a: number) {
  if (a > 0.2 && a < 6) aspect = a;
}

/** How far from its place on the screen the ship may drift, in metres at its own distance: to the sides, up, down. The
 *  camera lags behind a fast ship; this close it would lose it. Softly: it slows down towards the limit. */
const DRIFT = { side: 3.6, up: 2.6, down: 0.75 };
const soft = (v: number, m: number) => m * Math.tanh(v / m);
/** The camera's x and y for a ship at (x, y), from where it has got to (cx, cy). */
export function keepIn(x: number, y: number, cx: number, cy: number): [number, number] {
  const h = P.get("cam.height"), k = P.get("cam.dist") / 6, dy = y - (cy - h);
  return [x - soft(x - cx, DRIFT.side * k), y + h - soft(dy, (dy > 0 ? DRIFT.up : DRIFT.down) * k)];
}

/**
 * How far the ship may fly: where its centre reaches the edge of the screen,
 * for the chase camera at rest (it follows by cam.follow, so the ship moves
 * on screen by only 1 - follow of its own move).
 */
export function screenBox(): { x: number; yLo: number; yHi: number } {
  const f = P.get("cam.follow"), h = P.get("cam.height"), d = P.get("cam.dist");
  const free = Math.max(0.05, 1 - f);
  const half = (T.fovBase * Math.PI) / 360;
  const pitch = Math.atan2(P.get("cam.look") - h, 40 + d);
  const x = (d * Math.tan(half) * aspect) / free;
  return { x, yLo: (h + d * Math.tan(pitch - half)) / free, yHi: (h + d * Math.tan(pitch + half)) / free };
}

/** Where a place on the screen (−1…1, right and up) lies, as you aim: tangents to the right and up, from straight ahead.
 *  `yaw`, `pitch`: how far the camera looks to the right and up; `fov` in degrees. */
export function through(nx: number, ny: number, yaw: number, pitch: number, fov: number): [number, number] {
  const t = Math.tan((fov * Math.PI) / 360), X = nx * t * aspect, Y = ny * t, cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const y = Y * cp + sp, z = cp - Y * sp, x = X * cy + z * sy, f = Math.max(0.15, z * cy - X * sy);
  return [x / f, y / f];
}
