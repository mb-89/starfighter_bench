// falling.ts — water in the air. A parcel leaves the edge as fast as the river runs, falls, is braked by the air (the smaller
// it is the more), drifts with the wind, strikes rock, splashes and goes on. tools/terrain/rivers.ts uses it to find where a
// fall comes down and what it wears away, systems/desert/falls.ts to work out the ways its picture follows.
export const FALL = {
  g: 9.81,
  /** how fast parcels of each kind fall at the most (m/s): the solid stream, clumps, spray, mist */ limit: [42, 24, 10, 2.2],
  /** the wind (m/s; right, up, ahead) */ wind: [1.6, 0, -1.1] as [number, number, number],
  /** what is left of the speed into the rock, and along it, after a splash */ bounce: 0.16, slide: 0.55,
};
export interface Fall { /** the middle of the edge */ x: number; y: number; z: number; /** which way it goes (x, z; length 1) */ dx: number; dz: number; /** m/s there */ v: number; wide: number; /** m³/s */ q: number; /** where the river goes on */ ex: number; ey: number; ez: number }
/** How far a falling sheet of water holds together (Horeni): m, for q m² a second. */
export const holds = (q: number) => 6 * q ** 0.32;
/** Follows a parcel for `secs`, in steps of `dt`: calls `at(…)` at each; `hit(…)` where it strikes (true: go on). Ends below `end`. Gives back how long it took. */
export function drop(p: [number, number, number], v: [number, number, number], limit: number, dt: number, secs: number, land: (x: number, z: number) => number, end: number, at: (t: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, struck: number) => void, hit?: (x: number, y: number, z: number, speed: number) => boolean): number {
  let [x, y, z] = p, [vx, vy, vz] = v, struck = 0; const k = FALL.g / (limit * limit), W = FALL.wind;
  for (let t = 0; t <= secs; t += dt) {
    at(t, x, y, z, vx, vy, vz, struck); const ax = vx - W[0], ay = vy - W[1], az = vz - W[2], s = Math.sqrt(ax * ax + ay * ay + az * az);
    vx -= k * s * ax * dt; vy -= (FALL.g + k * s * ay) * dt; vz -= k * s * az * dt; x += vx * dt; y += vy * dt; z += vz * dt; if (y < end) return t;
    const h = land(x, z); if (y >= h) continue;
    const e = 2, a = (land(x + e, z) - land(x - e, z)) / (2 * e), b = (land(x, z + e) - land(x, z - e)) / (2 * e), L = Math.sqrt(1 + a * a + b * b), nx = -a / L, ny = 1 / L, nz = -b / L, into = vx * nx + vy * ny + vz * nz; if (hit && !hit(x, h, z, Math.sqrt(vx * vx + vy * vy + vz * vz))) return t;
    struck++; const out = Math.min(4, (h - y) * ny) + 0.05; x += nx * out; y += ny * out; z += nz * out; if (into < 0) { const q = FALL.slide, r = into * (q + FALL.bounce); vx = vx * q - nx * r; vy = vy * q - ny * r; vz = vz * q - nz * r; }
  }
  return secs;
}
