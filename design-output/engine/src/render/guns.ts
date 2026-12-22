// guns.ts — where the great guns point. The picture of a turret (systems/level) and the fire that leaves it (systems/fx/flak.ts)
// ask here, so that nothing is ever fired from where no gun is, or past where it points.
import { BATTERIES, BATTERY } from "../sim/mission/fleet.ts";
import { FLAK } from "../sim/mission/level1.ts";
import { frameAt } from "../sim/mission/rail.ts";
import { rail } from "./bend.ts";

const f = { x: 0, z: 0, h: 0 }, F = { x: 0, z: 0, h: 0 }; frameAt((FLAK.at + FLAK.to) / 2, F);
/** A battery's aim, as a direction in the carrier's frame: the field while they lay it, then you. */
export function batteryAim(i: number, d: number, sx: number, sy: number): [number, number, number] {
  frameAt(d + 160, f); const q = BATTERIES[i], k = Math.min(1, Math.max(0, (d - FLAK.to + 120) / 150)), c = Math.cos(f.h), s = Math.sin(f.h); void rail;
  const x = F.x + (f.x + sx * c - F.x) * k - q[0], y = sy * k - q[1], z = Math.max(60, F.z + (f.z - sx * s - F.z) * k - q[2] - 7.4 * BATTERY), L = Math.hypot(x, y, z);
  return [x / L, y / L, z / L];
}
/** Its muzzle. */
export function batteryMuzzle(i: number, d: number, sx: number, sy: number): [number, number, number] { const a = batteryAim(i, d, sx, sy), q = BATTERIES[i], l = 20 * BATTERY; return [q[0] + a[0] * l, q[1] + a[1] * l, q[2] + 7.4 * BATTERY + a[2] * l]; }

/** A frigate's turrets lay flak all round it: each sweeps its own part of the sky. In the picture: x, y, z. */
export function sweep(id: number, mi: number, up: number, sec: number): [number, number, number] {
  const az = mi * 2.4 + id + 1.1 * Math.sin(sec * 0.8 + mi), el = 0.5 + 0.32 * Math.sin(sec * 1.1 + mi * 1.7), c = Math.cos(el);
  return [Math.sin(az) * c, up * Math.sin(el), -Math.cos(az) * c];
}
