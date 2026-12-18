// bow.ts — what the player actually SEES of the frigate's bow, measured off the
// real model (render/models/frigate.ts) instead of read off its source by eye.
//
// Rasterises the hull triangles straight down the rail (orthographic, along +z)
// into a depth map: for every (x, y) the layout-space z of the first surface a
// straight round would meet, and the rigid part that surface belongs to.
// The plate fit (fit.ts) and its report are scored against this map.
import { buildFrigate, PART } from "../../src/render/models/frigate.ts";

export interface DepthMap {
  x0: number; y0: number; step: number; cols: number; rows: number;
  z: Float32Array; // front depth per cell (Infinity = nothing there)
  part: Int16Array; // PART index of that surface (−1 = nothing)
}

export const LID_UP = PART.lidUp, LID_DOWN = PART.lidDown, TURRET0 = PART.turret;

/**
 * `maxZ`: ignore surfaces deeper than this (the neck and the stern are far behind
 * the bow and deep in the haze). `skip`: parts to leave out (turret heads).
 * `lift`: how far to slide a part up (+) or down (−) first — the lids of the eye, opened.
 */
export function depthMap(step = 0.5, maxZ = 60, skip: (part: number) => boolean = () => false, lift: (part: number) => number = () => 0): DepthMap {
  const model = buildFrigate();
  const pos = model.hull.getAttribute("position").array as Float32Array;
  const skin = model.hull.getAttribute("skinIndex").array as Uint8Array;
  const x0 = -56, y0 = -30, x1 = 56, y1 = 40;
  const cols = Math.round((x1 - x0) / step) + 1, rows = Math.round((y1 - y0) / step) + 1;
  const z = new Float32Array(cols * rows).fill(Infinity);
  const part = new Int16Array(cols * rows).fill(-1);
  for (let t = 0; t < pos.length / 9; t++) {
    const p = skin[t * 12]; // 3 vertices × 4 bone slots; the first slot of the first vertex is the part
    if (skip(p)) continue;
    const up = lift(p);
    const ax = pos[t * 9], ay = pos[t * 9 + 1] + up, az = -pos[t * 9 + 2];
    const bx = pos[t * 9 + 3], by = pos[t * 9 + 4] + up, bz = -pos[t * 9 + 5];
    const cx = pos[t * 9 + 6], cy = pos[t * 9 + 7] + up, cz = -pos[t * 9 + 8];
    if (Math.min(az, bz, cz) > maxZ) continue;
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(det) < 1e-9) continue; // edge-on: no area in this projection
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / step)), i1 = Math.min(cols - 1, Math.floor((Math.max(ax, bx, cx) - x0) / step));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / step)), j1 = Math.min(rows - 1, Math.floor((Math.max(ay, by, cy) - y0) / step));
    for (let j = j0; j <= j1; j++) {
      const y = y0 + j * step;
      for (let i = i0; i <= i1; i++) {
        const x = x0 + i * step;
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
        const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
        const w = 1 - u - v;
        if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
        const d = u * az + v * bz + w * cz;
        if (d > maxZ) continue;
        const k = j * cols + i;
        if (d < z[k]) { z[k] = d; part[k] = p; }
      }
    }
  }
  return { x0, y0, step, cols, rows, z, part };
}

export function at(m: DepthMap, x: number, y: number): number {
  const i = Math.round((x - m.x0) / m.step), j = Math.round((y - m.y0) / m.step);
  if (i < 0 || j < 0 || i >= m.cols || j >= m.rows) return Infinity;
  return m.z[j * m.cols + i];
}

export function partAt(m: DepthMap, x: number, y: number): number {
  const i = Math.round((x - m.x0) / m.step), j = Math.round((y - m.y0) / m.step);
  if (i < 0 || j < 0 || i >= m.cols || j >= m.rows) return -1;
  return m.part[j * m.cols + i];
}
