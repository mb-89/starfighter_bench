// trackboxes.ts — what of gate B's bunker one can fly into, as boxes (no three here: the simulation may use it). World
// coordinates as in sim/mission/terrain.ts (z ahead). Its picture is made in trackgate.ts: change both together.
import { bit, GATE_B } from "./track.ts";

/** Middle, size, and turn: at `yaw` its width w lies along (cos yaw, sin yaw) in x and z, its depth d along (−sin yaw, cos yaw). */
export interface SolidBox { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number }
export function gateBoxes(): SolidBox[] {
  const o: SolidBox[] = [], low = -20;
  // u: to the right of the way, y: over the road, a: ahead along it, seen from the place `at` metres from gate B (the bunker lies behind it, in the bend)
  const box = (u0: number, u1: number, y0: number, y1: number, a0: number, a1: number, at = 0) => { const b = bit(GATE_B + at), u = (u0 + u1) / 2, a = (a0 + a1) / 2; o.push({ x: b.x + b.fz * u + b.fx * a, y: b.y + (y0 + y1) / 2, z: b.z - b.fx * u + b.fz * a, w: Math.abs(u1 - u0), h: y1 - y0, d: Math.abs(a1 - a0), yaw: Math.atan2(-b.fx, b.fz) }); };
  for (const e of [-1, 1]) {
    box(e * 34, e * 69, low, 41, -7, 8); box(e * 69, e * 72, low, 30, -5, 5); box(e * 29, e * 34, 24, 30, -7, 8); // the blocks the leaves run into, the vault's shoulders
    for (const [x, t, z] of [[40, 6.4, 22], [51.8, 5.4, 18], [63.2, 6.4, 20]]) { box(e * x, e * (x + t), low, 16, 8, z - 2.5); box(e * x, e * (x + t), 16, 39, 8, z - 7); } // fins
    for (const at of [-12, -23, -34]) { box(e * 34, e * 43, low, 24, -6.5, 6.5, at); box(e * 29, e * 34, 24, 30, -6.5, 6.5, at); } box(e * 34, e * 47, low, 39, -7, 4, -40); // the bunker's walls, its back portal
    let a = 72, top = 24.6; for (let i = 0; i < 4; i++) { box(e * a, e * (a + 12), low, Math.max(top, -6), -4.5 - i * 1.5, 4 - i * 1.5); a += 12; top -= 7; }
  }
  box(-34, 34, 30, 41, -7, 8); box(-45, 45, 33.6, 47, -2, 15); for (const at of [-12, -23, -34]) box(-36, 36, 30, 36, -6.5, 6.5, at); box(-46, 46, 30, 40.4, -8, 3, -40); // the lintels, the roof
  box(-67, -47, 41, 52, -7, 11); // the control room (left of the way out, right for who comes in from the open)
  return o;
}
