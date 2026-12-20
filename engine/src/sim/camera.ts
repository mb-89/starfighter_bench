// camera.ts — the chase camera in real space: low and behind, so you mostly see
// the ship's back (owner's reference: Lylat Wars). It follows the ship, so the
// ship cannot leave the screen, whatever the window's shape.

import * as P from "../core/params.ts";
import type { V3 } from "../core/math.ts";

P.group("cam", "Chase camera", [
  { id: "cam.height", label: "Height above the ship", min: 0, max: 6, step: 0.05, def: 1.5 },
  { id: "cam.dist", label: "Distance behind", min: 6, max: 24, step: 0.1, def: 12 },
  { id: "cam.follow", label: "Follows the ship (1 = locked on)", min: 0.3, max: 1, step: 0.01, def: 0.82 },
  { id: "cam.look", label: "Looks above the ship", min: -2, max: 4, step: 0.05, def: 0.9 },
]);

/** Where the camera rests for a ship at (x, y): position and look target. */
export function chaseRest(x: number, y: number): { pos: V3; target: V3 } {
  const f = P.get("cam.follow"), h = P.get("cam.height");
  return { pos: [x * f, y * f + h, P.get("cam.dist")], target: [x * f, y * f + P.get("cam.look"), -40] };
}
