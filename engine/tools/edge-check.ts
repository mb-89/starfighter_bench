// edge-check.ts — fly hard into each screen edge and report where the ship
// stops, as a fraction of the way from the screen centre to the edge
// (1 = its centre is on the edge, so half the ship is out).
//   npx tsx tools/edge-check.ts [aspect]
import { worldAt, step } from "../src/sim/step.ts";
import { setAspect, screenBox } from "../src/sim/camera.ts";
import { T } from "../src/sim/tuning.ts";
import type { Packed } from "../src/core/input.ts";

const aspect = Number(process.argv[2] ?? 16 / 9);
setAspect(aspect);
const half = (T.fovBase * Math.PI) / 360;
for (const [name, p] of [["right", [127, 0, 0, 0, 0]], ["up", [0, -127, 0, 0, 0]], ["down", [0, 127, 0, 0, 0]]] as [string, Packed][]) {
  const w = worldAt("training", 10);
  let maxV = 0;
  for (let i = 0; i < 600; i++) step(w, p);
  // overshoot check: release and see if it bounces back
  const at = { x: w.ship.x, y: w.ship.y };
  for (let i = 0; i < 120; i++) { step(w, [0, 0, 0, 0, 0]); maxV = Math.max(maxV, Math.hypot(w.ship.vx, w.ship.vy)); }
  const c = w.cam, s = w.ship;
  const pitch = Math.atan2(0.9 - 1.65, 52);
  const dx = s.x - c.x, dy = s.y - c.y, dz = c.z; // the ship flies at z = 0
  const sx = Math.atan2(dx, dz) / Math.atan(Math.tan(half) * aspect);
  const sy = (Math.atan2(dy, dz) - pitch) / half;
  console.log(`${name.padEnd(6)} stopped at x ${at.x.toFixed(1)} y ${at.y.toFixed(1)}; on screen ${name === "right" ? sx.toFixed(2) : sy.toFixed(2)} of the way to the edge; drift after letting go ${maxV.toFixed(2)} m/s`);
}
console.log("box", screenBox());
