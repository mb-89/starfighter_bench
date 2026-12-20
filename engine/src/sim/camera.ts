// camera.ts — the chase camera in real space: low and behind, so you mostly see
// the ship's back (owner's reference: Lylat Wars). It follows the ship, so the
// ship cannot leave the screen: its centre may reach the edge (half the ship
// out), not further. The edge comes from the camera numbers and the window's shape.

import * as P from "../core/params.ts";
import type { V3 } from "../core/math.ts";
import { T } from "./tuning.ts";

P.group("cam", "Chase camera", [
  { id: "cam.height", label: "Height above the ship", min: 0, max: 6, step: 0.05, def: 1.65 },
  { id: "cam.dist", label: "Distance behind", min: 6, max: 24, step: 0.1, def: 12 },
  { id: "cam.follow", label: "Follows the ship (1 = locked on)", min: 0.3, max: 1, step: 0.01, def: 0.8 },
  { id: "cam.look", label: "Looks above the ship", min: -2, max: 4, step: 0.05, def: 0.9 },
]);

/** Where the camera rests for a ship at (x, y): position and look target. */
export function chaseRest(x: number, y: number): { pos: V3; target: V3 } {
  const f = P.get("cam.follow"), h = P.get("cam.height");
  return { pos: [x * f, y * f + h, P.get("cam.dist")], target: [x * f, y * f + P.get("cam.look"), -40] };
}

let aspect = 16 / 9;
/** The window's shape (width / height); the page sets it when the window changes. */
export function setAspect(a: number) {
  if (a > 0.2 && a < 6) aspect = a;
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
