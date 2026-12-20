// test.js — does real CAD (OpenCascade via replicad) do what the garage needs?
// The same code runs in Node (npm-installed replicad) and in the artifact page.
// Each step is timed and caught on its own, so one failure doesn't hide the rest.

/** A chamfered trapezoid: half-width wt on top, wb at the bottom, half-height h, chamfer c. */
export function sectionPts(wt, wb, h, c, y = 0) {
  return [
    [wt - c, y + h], [wt, y + h - c], [wb, y - h + c], [wb - c, y - h],
    [-wb + c, y - h], [-wb, y - h + c], [-wt, y + h - c], [-wt + c, y + h],
  ];
}

export async function runTest(R, log = () => {}) {
  const { draw } = R;
  const results = [];
  const step = (name, f) => {
    const t0 = performance.now();
    try {
      const out = f();
      const ms = Math.round(performance.now() - t0);
      results.push({ name, ok: true, ms });
      log(`ok   ${name}  ${ms} ms`);
      return out;
    } catch (e) {
      const ms = Math.round(performance.now() - t0);
      results.push({ name, ok: false, ms, error: String(e?.message ?? e).slice(0, 300) });
      log(`FAIL ${name}  ${ms} ms  ${e?.message ?? e}`);
      return null;
    }
  };
  const poly = (pts) => {
    let p = draw(pts[0]);
    for (const q of pts.slice(1)) p = p.lineTo(q);
    return p.close();
  };

  // 1. a sketch, extruded: a plate (the CAD way: 2D outline → solid)
  const plate = step("sketch + extrude (plate)", () =>
    poly([[-3, 0], [3, 0], [2, 6], [-2, 6]]).sketchOnPlane("XZ").extrude(0.4));

  // 2. a loft through sections: an engine pod (z along the pod, forward is -z)
  const L = 24;
  const secs = [[-L / 2, 1.5, 1.6, 1.4], [-L / 2 + 3, 1.6, 1.8, 1.55], [L / 2 - 1, 1.5, 1.7, 1.4], [L / 2, 1.4, 1.55, 1.3]];
  let pod = step("loft through 4 sections (pod)", () => {
    const sk = secs.map(([z, wt, wb, h]) => poly(sectionPts(wt, wb, h, 0.35)).sketchOnPlane("XY", z));
    return sk[0].loftWith(sk.slice(1), { ruled: true });
  });

  // 3. cut an intake into the front (a pocket)
  if (pod) pod = step("boolean cut: intake pocket", () => {
    const tool = poly(sectionPts(1.05, 1.2, 1.0, 0.25)).sketchOnPlane("XY", -L / 2 - 1).extrude(3.5);
    return pod.cut(tool);
  }) ?? pod;

  // 4. cut six vent slots into the flank
  if (pod) pod = step("boolean cut: 6 vent slots (one sketch, one cut)", () => {
    // all six slots in one sketch, extruded once, cut once
    let d = R.drawRoundedRectangle(0.25, 1.4, 0.05);
    for (let i = 1; i < 6; i++) d = d.fuse(R.drawRoundedRectangle(0.25, 1.4, 0.05).translate(i * 0.7, 0));
    const slots = d.translate(-2, 0).sketchOnPlane("YZ", 1.65).extrude(0.5);
    return pod.cut(slots);
  }) ?? pod;

  // 5. fuse a fin onto the top (sketch → extrude → fuse)
  if (pod && plate) pod = step("fin: sketch, extrude, chamfer all its edges, fuse on top", () =>
    pod.fuse(poly([[0, 5], [0, 11], [4.5, 13], [4.5, 9]]).sketchOnPlane("YZ", -0.2).extrude(0.4).chamfer(0.08).translate(0, 1.2, 0))) ?? pod;

  // 6. chamfer the fin's edges only (a filter on edges)
  step("chamfer with an edge filter (a box's edges along z)", () => R.makeBaseBox(4, 3, 8).chamfer(0.3, (e) => e.inDirection("Z")));

  // 7. a fillet-free chamfer of every edge of a box (rugged look)
  step("chamfer all edges of a box", () => R.makeBaseBox(4, 3, 8).chamfer(0.3));

  // 8. mesh the result, and the sharp edges as lines
  const mesh = pod ? step("mesh (faces)", () => pod.mesh({ tolerance: 0.02, angularTolerance: 15 })) : null;
  const edges = pod ? step("mesh (edges)", () => pod.meshEdges({ tolerance: 0.02, angularTolerance: 15 })) : null;

  // 9. worn-edge mask: each vertex's distance to the nearest B-rep edge
  let mask = null;
  if (mesh && edges) mask = step("edge-distance mask per vertex", () => edgeDistance(mesh.vertices, edges.lines));

  return {
    results,
    mesh, edges, mask, shape: pod,
    stats: mesh ? { triangles: mesh.triangles.length / 3, vertices: mesh.vertices.length / 3, faces: mesh.faceGroups.length, edgeSegments: edges ? edges.lines.length / 6 : 0 } : null,
  };
}

/** Distance from each vertex to the nearest edge segment, on a grid of cells. */
export function edgeDistance(verts, lines, reach = 0.6) {
  const cell = reach;
  const grid = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;
  for (let i = 0; i < lines.length; i += 6) {
    const a = [lines[i], lines[i + 1], lines[i + 2]], b = [lines[i + 3], lines[i + 4], lines[i + 5]];
    const lo = a.map((v, k) => Math.floor((Math.min(v, b[k]) - reach) / cell));
    const hi = a.map((v, k) => Math.floor((Math.max(v, b[k]) + reach) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const k = key(x, y, z);
      let l = grid.get(k);
      if (!l) grid.set(k, (l = []));
      l.push(i);
    }
  }
  const out = new Float32Array(verts.length / 3).fill(reach);
  for (let v = 0; v < verts.length; v += 3) {
    const p = [verts[v], verts[v + 1], verts[v + 2]];
    const segs = grid.get(key(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)));
    if (!segs) continue;
    let best = reach;
    for (const i of segs) {
      const ax = lines[i], ay = lines[i + 1], az = lines[i + 2];
      const dx = lines[i + 3] - ax, dy = lines[i + 4] - ay, dz = lines[i + 5] - az;
      const l2 = dx * dx + dy * dy + dz * dz || 1;
      let t = ((p[0] - ax) * dx + (p[1] - ay) * dy + (p[2] - az) * dz) / l2;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(p[0] - ax - dx * t, p[1] - ay - dy * t, p[2] - az - dz * t);
      if (d < best) best = d;
    }
    out[v / 3] = best;
  }
  return out;
}
