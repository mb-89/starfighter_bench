// fronts.js — other noses for Draft C (its "Front" slider; 0 = the nose as first drawn, in draftc.js).
// The hull behind the cockpit stays; each front is a table of sections that runs into it, a mouth
// (the grille), and a cockpit with frames and separate panes instead of one lid.
//   1 Chisel: a low wedge with a hard edge down each side, a slatted mouth raked back under the lip, a slit visor under a brow
//   2 Ram:    a broad blunt bow, a frowning grille across it, slanted lamps, a framed greenhouse
//   3 Fork:   the bow split into two prongs with the grille deep between them, a narrow fighter canopy
export function fronts(R, k, p, d) {
  const { loft, along, section, box, chamfer, topPlate, sidePlate, ngon, soft, lerp } = k, F = Math.round(p.front);
  const { zc0, fw, top, lo } = d, zE = zc0 + 2; // from here on the hull is Draft C's own
  // z, half width of the deck, of the side edge, deck y, keel y, side edge y
  const ROWS = { 1: [[-9.3, 1.25, 1.62, -0.28, -1.0, -0.55], [-7, 1.6, 2.3, 0.3, -1.3, -0.42], [-4, 2.15, 2.95, 1.0, -1.52, -0.25], [-1, 2.6, 3.32, 1.72, -1.6, -0.3]],
    2: [[-8.5, 1.75, 2.2, 0.12, -1.22, -0.45], [-6.9, 2.05, 2.72, 0.55, -1.45, -0.42], [-4.2, 2.4, 3.12, 1.1, -1.55, -0.38], [-1, 2.65, 3.33, 1.8, -1.6, -0.45]],
    3: [[-9.6, 1.55, 1.85, -0.3, -0.95, -0.6], [-7, 1.85, 2.45, 0.28, -1.3, -0.45], [-4, 2.25, 3.0, 0.98, -1.52, -0.3], [-1, 2.62, 3.32, 1.72, -1.6, -0.35]] }[F];
  const full = section(fw * 0.86, fw, (top - lo) / 2, 0.4, (top + lo) / 2).slice(0, 4);
  const rows = [...ROWS.map(([z, a, b, hi, l, y]) => ({ z: zc0 + z, q: [[a, hi], [a + 0.22, hi - 0.16], [b, y], [b * 0.7, l]] })), { z: zE, q: full }], tip = rows[0].z;
  const at = (z) => { let i = 0; while (i < rows.length - 2 && z > rows[i + 1].z) i++; const A = rows[i], B = rows[i + 1], t = Math.min(1, Math.max(0, (z - A.z) / (B.z - A.z))); return A.q.map((a, j) => [lerp(a[0], B.q[j][0], t), lerp(a[1], B.q[j][1], t)]); };
  const fus = (z) => { const q = at(z); return { wb: q[2][0], lo: q[3][1], hi: q[0][1], y: q[2][1] }; };
  const S = [[1, 1], [1, 1], [1, 0], [1, -1]];
  const sec = (z, g = 0) => { const q = at(z).map(([x, y], j) => [x + g * S[j][0], y + g * S[j][1]]); return { z, pts: soft([...q, ...q.map(([x, y]) => [-x, y]).reverse()], 0.14) }; };
  const zs = [...rows.slice(0, -1).map((r) => r.z), zc0, zE];
  const both = (f) => [1, -1].flatMap(f), out = [], add = (finish, ...sh) => sh.forEach((shape) => out.push({ shape, finish })), C = R.makeCompound;
  /** A cockpit: rows of [z, half width top, bottom, y bottom, y top]; g = this much larger all round. */
  const cabOf = (r, c = 0.16, rr = 0) => (g = 0) => loft(r.map(([z, a, b, l, h]) => ({ z: zc0 + z, pts: soft(section(a + g, b + g, (h - l) / 2 + g, c, (h + l) / 2), rr) })));
  const Z = (z) => zc0 + z;

  // ── the front face leans back under its lip, and the mouth goes in square to it ──
  const lean = F === 2 ? 0.55 : 0.8, lip = rows[0].q[0][1] + 0.05, chin = rows[0].q[3][1] - 0.15;
  const cuts = [sidePlate([[tip - 2, lip], [tip, lip], [tip + lean, chin], [tip - 2, chin]], 8)];
  const zAt = (y) => tip + (lean * (lip - y)) / (lip - chin); // the front face at this height
  const mouth = (a, b, y1, y0, deep) => { // trapezoid opening, half widths a (top) and b (bottom)
    const pts = [[a, y1], [b, y0], [-b, y0], [-a, y1]], zb = zAt(y0) + deep; cuts.push(along(pts, tip - 1, zb));
    add("dark", along(pts.map(([x, y]) => [x * 1.02, y + (y === y1 ? 0.02 : -0.02)]), zb - 0.03, zb + 0.03));
    return zb;
  };
  const lamp = (x, y, w, h, a) => both((s) => { // a slanted slit with a light in it
    const z = zAt(y), b = (ww, hh, dd, zz) => box(ww, hh, dd, 0, 0, 0).rotate(s * a, [0, 0, 0], [0, 0, 1]).translate(s * x, y, zz);
    cuts.push(b(w, h, 0.9, z)); add("dark", b(w + 0.02, h + 0.02, 0.05, z + 0.42)); add("glow", b(w * 0.8, h * 0.42, 0.06, z + 0.36)); return [];
  });
  let cab, glass = [], nose = [];
  if (F === 1) {
    const zb = mouth(1.12, 0.72, -0.44, -0.86, 0.7);
    for (let i = 0; i < 9; i++) { // slats, fanned like gills
      const u = (i - 4) / 4; if (i === 4) continue;
      add("metal", box(0.055, 0.62, 0.6, 0, 0, 0).rotate(u * 26, [0, 0, 0], [0, 0, 1]).translate(u * 0.92, -0.65, zb - 0.42).intersect(along([[1.12, -0.44], [0.72, -0.86], [-0.72, -0.86], [-1.12, -0.44]], tip, zb)));
    }
    add("paint", chamfer(sidePlate([[tip - 0.12, lip - 0.06], [tip + 1.3, lip + 0.3], [tip + 1.6, chin + 0.1], [zAt(chin) - 0.12, chin + 0.06]], 0.2), 0.05)); // the prow's keel
    lamp(1.3, -0.42, 0.42, 0.1, 22);
    // a hard edge along each side: a thin blade that ends in the hull
    add("plate", ...[1, -1].map((s) => topPlate([[1.5, tip + 0.9], [1.78, tip + 1.0], [3.42, Z(-1.2)], [3.2, Z(0.6)], [2.6, Z(-1)]].map(([x, z]) => [s * x, z]), 0.09, -0.4)));
    cab = cabOf([[-5.4, 0.9, 1.35, 0.3, 0.72], [-3.5, 1.4, 1.85, 0.5, 2.02], [-2.3, 1.55, 2.0, 0.6, 2.42], [1.2, 1.75, 2.15, 1, 2.62], [3.4, 1.5, 2.0, 1.2, top - 0.02]]);
    const pane = cab(0.03);
    glass = [C(both((s) => [box(1.02, 0.62, 1.7, s * 0.58, 1.52, Z(-3.95))])), C(both((s) => [[-2.75, 0.8], [-1.75, 0.95], [-0.6, 1.1]].map(([z, l]) => box(0.7, 0.5, l, s * 1.85, 1.72, Z(z)))).flat())].map((b) => pane.clone().intersect(b));
    // the brow: a plate that stands out over the panes
    nose = [["paint", chamfer(topPlate([[1.45, Z(-3.35)], [0.18, Z(-3.95)], [-0.18, Z(-3.95)], [-1.45, Z(-3.35)], [-1.72, Z(-2.2)], [1.72, Z(-2.2)]], 0.16, 2.12).rotate(-9, [0, 2.12, Z(-3)], [1, 0, 0]), 0.04)]];
  } else if (F === 2) {
    const zb = mouth(1.62, 1.12, -0.3, -1.0, 0.75), hole = along([[1.62, -0.3], [1.12, -1.0], [-1.12, -1.0], [-1.62, -0.3]], tip, zb);
    for (let i = 0; i < 4; i++) both((s) => { add("metal", chamfer(box(1.75, 0.075, 0.55, 0, 0, 0), 0.02).rotate(s * 11, [0, 0, 0], [0, 0, 1]).translate(s * 0.84, -0.33 - i * 0.18, zAt(-0.4 - i * 0.17) + 0.36).intersect(hole)); return []; });
    add("paint", chamfer(sidePlate([[tip - 0.14, lip - 0.04], [tip + 0.9, lip + 0.24], [tip + 1.2, chin + 0.12], [zAt(chin) - 0.14, chin + 0.12]], 0.34), 0.07));
    lamp(1.36, -0.1, 0.7, 0.13, 13);
    add("metal", ...[1, -1].map((s) => chamfer(box(0.24, 0.5, 0.34, s * 1.5, -1.02, tip + lean + 0.05), 0.06))); // bumpers
    cab = cabOf([[-4.7, 1.05, 1.4, 0.5, 1.02], [-3.5, 1.28, 1.72, 0.7, 2.2], [-2.6, 1.4, 1.82, 0.8, 2.66], [0.1, 1.46, 1.86, 1.1, 2.84], [2.4, 1.2, 1.7, 1.2, top - 0.02]]);
    const pane = cab(0.03);
    glass = [C([1, -1].flatMap((s) => [box(1.0, 0.95, 1.6, s * 0.57, 1.72, Z(-3.85)), box(1.02, 0.6, 0.72, s * 0.6, 2.45, Z(-3.05))])),
      C([1, -1].flatMap((s) => [[-2.95, 0.72], [-1.95, 1.02], [-0.8, 1.02]].map(([z, l]) => box(0.6, 0.72, l, s * 1.78, 2.0, Z(z))))),
      C([1, -1].flatMap((s) => [[-1.75, 0.95], [-0.6, 1.0]].map(([z, l]) => box(0.85, 0.6, l, s * 0.62, 2.85, Z(z)))))].map((b) => pane.clone().intersect(b));
    nose = [["metal", chamfer(box(2.5, 0.12, 0.2, 0, 1.12, Z(-4.72)), 0.03)]]; // the wipers' ledge
  } else {
    const slot = topPlate([[-0.98, tip - 1], [0.98, tip - 1], [0.62, tip + 3.7], [-0.62, tip + 3.7]], 6), ze = tip + 3.7;
    cuts.push(slot);
    add("dark", box(1.3, 1.95, 0.06, 0, -0.42, ze - 0.02).intersect(fusLoft(-0.04)));
    for (let i = 0; i < 7; i++) add("metal", chamfer(box(1.32, 0.09, 0.42, 0, 0, 0), 0.02).rotate(-20, [0, 0, 0], [1, 0, 0]).translate(0, -1.2 + i * 0.27, ze - 0.24));
    add("metal", box(0.1, 1.9, 0.3, 0, -0.42, ze - 0.42));
    both((s) => { // the prongs' inner faces: rails, and a lamp in each tip
      add("dark", box(0.08, 0.14, 2.5, s * 0.8, -0.35, tip + 2.3).rotate(-s * 4.4, [s * 0.8, 0, tip + 2.3], [0, 1, 0]), box(0.08, 0.14, 2.5, s * 0.8, -0.75, tip + 2.3).rotate(-s * 4.4, [s * 0.8, 0, tip + 2.3], [0, 1, 0]));
      return [];
    });
    lamp(1.38, -0.5, 0.46, 0.12, 14);
    cab = cabOf([[-4.4, 0.3, 0.5, 0.55, 0.92], [-3.4, 0.72, 0.95, 0.7, 1.72], [-2.2, 0.92, 1.18, 0.9, 2.42], [-0.6, 0.98, 1.24, 1.1, 2.78], [1.0, 0.85, 1.15, 1.2, 2.72], [3.2, 0.5, 0.8, 1.3, top - 0.02]], 0.42, 0.3);
    const all = cab(0.035);
    glass = [C([box(3, 3, 0.95, 0, 2.55, Z(-3.0)), box(3, 3, 1.7, 0, 2.95, Z(-1.55)), box(3, 3, 1.15, 0, 3.1, Z(0.02))])].map((b) => all.clone().intersect(b));
    nose = [["metal", cabOf([[-4.75, 0.45, 0.7, 0.3, 0.78], [-3.4, 0.98, 1.2, 0.5, 1.2], [-2.2, 1.18, 1.42, 0.7, 1.52], [1.2, 1.2, 1.45, 1, 2.1], [2.4, 0.9, 1.2, 1.2, top - 0.1]], 0.2)(0)]]; // the sill it sits in
  }
  function fusLoft(g = 0) { return loft([...zs.map((z) => sec(z, g))]); }
  // paint: a band behind the lip, along the slope of the bow
  const band = fusLoft(0.035).intersect(C(F === 3 ? [1, -1].map((s) => box(0.34, 6, 3.2, s * 1.5, 0.9, tip + 2.6)) : [1, -1].map((s) => topPlate([[0.35, tip + 0.75], [1.15, tip + 0.75], [1.0, tip + 3.2], [0.55, tip + 3.2]].map(([x, z]) => [s * x, z]), 3, 1.1))));
  return {
    zE, zs, tip, fus, sec, cuts,
    hullParts: () => [...out, { shape: cuts.reduce((b, c) => b.cut(c.clone()), band), finish: "stripe" }],
    cockpit: () => [{ shape: cab(0), finish: F === 3 ? "metal" : "paint" }, ...glass.map((shape) => ({ shape, finish: "glass" })), ...nose.map(([finish, shape]) => ({ shape, finish }))],
    thrusters: () => both((s) => { const z = Z(-5.2), f = fus(z); return [[s * (f.wb - 0.08), f.y + 0.32, z]]; }),
  };
}
