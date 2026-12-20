// lib.js — helpers for model files. Plain JS, no imports: it runs in the
// browser and in Node. `R` is the replicad namespace (real CAD, OpenCascade).
//
// Conventions: metres; x right, y up, -z forward (the "front" view looks
// from -z). 2D sketches are given in the coordinates of the view they are
// drawn in: side view (z, y), top view (x, z), front view / sections (x, y).

export function helpers(R) {
  /** A closed polygon drawing from 2D points. */
  const poly = (pts) => {
    let p = R.draw(pts[0]);
    for (const q of pts.slice(1)) p = p.lineTo(q);
    return p.close();
  };

  /** A chamfered trapezoid cross-section: half-widths at top and bottom, half-height, chamfer. */
  const section = (wt, wb, h, c, y = 0, x = 0) => {
    c = Math.max(0.001, Math.min(c, h * 0.95, wt * 0.95, wb * 0.95));
    return [
      [x + wt - c, y + h], [x + wt, y + h - c], [x + wb, y - h + c], [x + wb - c, y - h],
      [x - wb + c, y - h], [x - wb, y - h + c], [x - wt, y + h - c], [x - wt + c, y + h],
    ];
  };

  /** A regular polygon, as 2D points. */
  const ngon = (n, r, x = 0, y = 0, a0 = Math.PI / n) =>
    Array.from({ length: n }, (_, i) => [x + Math.cos(a0 + (i / n) * 2 * Math.PI) * r, y + Math.sin(a0 + (i / n) * 2 * Math.PI) * r]);

  /** Loft through cross-sections: [{ z, pts: [[x, y], …] }, …] along z. Ruled = flat faces. */
  const loft = (secs, ruled = true) => {
    const sk = secs.map((s) => poly(s.pts).sketchOnPlane("XY", s.z));
    return sk[0].loftWith(sk.slice(1), { ruled });
  };

  /** A cross-section extruded along z from z0 to z1 (z1 > z0). */
  const along = (pts, z0, z1) => poly(pts).sketchOnPlane("XY", z0).extrude(z1 - z0);

  /** A side-view outline (z, y) made into a plate `t` thick, centred on x = cx. */
  const sidePlate = (pts, t, cx = 0) => poly(pts).sketchOnPlane("ZY", -(cx + t / 2)).extrude(t);

  /** A top-view outline (x, z) made into a plate `t` thick, centred on y = cy. */
  const topPlate = (pts, t, cy = 0) => poly(pts.map(([x, z]) => [z, x])).sketchOnPlane("ZX", cy - t / 2).extrude(t);

  /** A box centred on (x, y, z). */
  const box = (w, h, d, x = 0, y = 0, z = 0) => R.makeBaseBox(w, h, d).translate(x, y, z - d / 2);

  /** Chamfer every edge; if OpenCascade refuses (tiny faces), keep the shape as it is. */
  const chamfer = (shape, c, filter) => {
    if (c <= 0) return shape;
    try { return filter ? shape.chamfer(c, filter) : shape.chamfer(c); } catch { return shape; }
  };

  /** Cut many tools out of a shape in one boolean (much faster than one cut each). */
  const cutAll = (shape, tools) => (tools.length ? shape.cut(tools.length === 1 ? tools[0] : R.makeCompound(tools)) : shape);

  /** The mirror image across x = 0 (the other side of the ship). */
  const mirrorX = (shape) => shape.clone().mirror("YZ");

  return { R, poly, section, ngon, loft, along, sidePlate, topPlate, box, chamfer, cutAll, mirrorX };
}

/** A motion: a pose value 0…1 turns a part about an axis through a pivot. */
export const turn = (pose, axis, pivot, from, to) => ({ pose, rotate: { axis, pivot, from, to } });
/** A motion: a pose value 0…1 moves a part by a vector (0 → nothing, 1 → all of it). */
export const slide = (pose, by) => ({ pose, move: by });
/** A motion: a pose value 0…1 scales a part about a pivot (from → to per axis). */
export const stretch = (pose, pivot, from, to) => ({ pose, scale: { pivot, from, to } });
