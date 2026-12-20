// warpin-check.ts — fly off-centre, jump into the warp, and print where the ship
// sits on screen frame by frame (−1…1 = left/bottom edge to right/top edge).
// The ship should not jump when the jump starts.
//   npx tsx tools/warpin-check.ts [x] [y] [cut|swing]
import { worldAt, step } from "../src/sim/step.ts";
import { viewOf } from "../src/render/view.ts";
import { BTN, type Packed } from "../src/core/input.ts";

const X = +(process.argv[2] ?? 40), Y = +(process.argv[3] ?? 20), variant = process.argv[4] ?? "swing";
const w = worldAt("training", 10);
for (let i = 0; i < 2000 && (Math.abs(w.ship.x - X) > 1 || Math.abs(w.ship.y - Y) > 1); i++)
  step(w, [Math.sign(X - w.ship.x) * 127 * Math.min(1, Math.abs(X - w.ship.x) / 8), -Math.sign(Y - w.ship.y) * 127 * Math.min(1, Math.abs(Y - w.ship.y) / 8), 0, 0, 0] as Packed);
// then swerve hard and boost, and jump in the middle of it (the hardest case)
for (let i = 0; i < 30; i++) step(w, [-127, 127, 255, 0, 0]);
function screen() {
  const v = viewOf(w, 1, variant), c = v.cam, s = v.ship.pos;
  // camera basis (roll ignored: it is small)
  const f = norm(sub(c.target, c.pos)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  const d = sub(s, c.pos), z = dot(d, f), t = Math.tan((c.fov * Math.PI) / 360);
  return { x: dot(d, r) / z / (t * 16 / 9), y: dot(d, u) / z / t, scene: w.scene, phase: v.phase };
}
const rows: string[] = [];
const log = (tag: string) => { const s = screen(); rows.push(`${tag.padEnd(10)} ${s.scene.padEnd(8)} ${String(s.phase).padEnd(12)} ship on screen x ${s.x.toFixed(3)} y ${s.y.toFixed(3)}`); };
for (let i = 0; i < 3; i++) { log(`flying ${i}`); step(w, [-127, 127, 255, 0, 0]); }
log("flying");
step(w, [-127, 127, 255, 0, BTN.back]);
for (let k = 0; k < 600 && w.scene === "warpin"; k++) { if (k < 4 || k % 24 === 0) log(`+${(k / 120).toFixed(3)} s`); step(w, [0, 0, 0, 0, 0]); }
log("after");
console.log(`ship at x ${X}, y ${Y}, warp ${variant}\n` + rows.join("\n"));
type V = number[];
function sub(a: V, b: V) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a: V, b: V) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: V, b: V) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a: V) { const l = Math.hypot(a[0], a[1], a[2]); return a.map((x) => x / l); }
