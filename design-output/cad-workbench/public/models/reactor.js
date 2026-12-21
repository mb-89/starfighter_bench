// reactor.js — the dreadnought's heart: a chamber you circle inside, and in its middle a
// caged sun. Parts: the chamber's wall segment and cap, the core's armour petals (they
// open), two gyroscope rings, the emitters that hold it, the sun itself.
import { FLEET, kit } from "./fleetlib.js";
export const CHAMBER = { r: 250, segs: 20, h: 260 };
export const model = {
  name: "Fleet: reactor", units: "m", game: { scale: 1, tolerance: 0.12, wear: { panel: 8, windows: 1.5, edge: 0.26, grime: 0.5, relief: 0.6 } },
  params: [{ id: "petals", label: "Petals", group: "Core", min: 4, max: 10, step: 1, def: 6 }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, cyl, tube, loft, poly, sidePlate, topPlate, chamfer, mx, my, greeble, ngon, along, turned, moved } = K;
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nZ = [0, 0, -1];
    const H = CHAMBER, W = 2 * H.r * Math.tan(Math.PI / H.segs) + 1;
    // wall segment: its inner face at z = 0, looking to +z (toward the core)
    const seg = (gate) => { const o = [];
      const slab = block(W, H.h, 12, 0, 0, -6), hole = block(126, 86, 60, 0, 0, 0);
      o.push(...P("paint", gate ? slab.cut(hole) : slab));
      for (const x of [-W / 2, W / 2]) o.push(...P("paint", chamfer(block(12, H.h, 15, x, 0, 3), 2)), ...P("plate", ...[-90, -30, 30, 90].map((y) => chamfer(block(14, 32, 18, x, y, 3), 1.6))), ...P("glow", block(2, H.h * 0.9, 1, x, 0, 12.2)));
      if (!gate) { o.push(...P("glow", block(W * 0.5, 1.6, 1, 0, 40, 1.2), block(W * 0.5, 1.6, 1, 0, -44, 1.2)),
        ...greeble(141, W * 0.72, 62, { at: [0, 0, 0], u: X, v: Y, n: Z, size: 11, height: 10, density: 0.88, lights: 0.3 }), ...greeble(142, W * 0.72, 50, { at: [0, 84, 0], u: X, v: Y, n: Z, size: 14, height: 9, density: 0.8, lights: 0.25 }), ...greeble(143, W * 0.72, 50, { at: [0, -84, 0], u: X, v: Y, n: Z, size: 14, height: 9, density: 0.8, lights: 0.25 })); }
      else o.push(...P("plate", chamfer(block(146, 9, 14, 0, 47, 4), 2), chamfer(block(146, 9, 14, 0, -47, 4), 2)), ...P("stripe", block(9, 86, 13, 67, 0, 4), block(9, 86, 13, -67, 0, 4)));
      o.push(...P("metal", block(W, 2, 10, 0, 52, 6), block(W, 2, 10, 0, -56, 6), cyl(2.6, W, [-W / 2, 60, 5], X), cyl(1.8, W, [-W / 2, -62, 5], X), ...[-24, 0, 24].map((x) => cyl(0.3, 6, [x, 53, 10], Y)), block(W, 0.5, 0.5, 0, 59, 10)));
      return o; };
    // cap: a stepped cone with conduits running to the axis (y up; mirrored for the floor)
    const cap = () => { const up = (secs) => { const s = secs.map(([y, r]) => poly(ngon(H.segs, r)).sketchOnPlane("XZ", -y)); return s[0].loftWith(s.slice(1), { ruled: true }); };
      const o = [...P("paint", up([[118, H.r + 14], [190, H.r * 0.7], [200, H.r * 0.7]]).cut(up([[110, H.r + 4], [184, H.r * 0.66], [186, H.r * 0.66]]))), ...P("dark", cyl(H.r * 0.7, 6, [0, 188, 0], Y))];
      const spoke = [...P("metal", loft([{ z: 24, pts: ngon(8, 5, 0, 150) }, { z: 170, pts: ngon(8, 6, 0, 176) }]), cyl(1.6, 150, [9, 172, 20], Z), cyl(1.6, 150, [-9, 172, 20], Z)), ...P("plate", block(24, 14, 34, 0, 178, 120, 0)), ...P("glow", block(1.4, 1, 120, 14, 180, 90))];
      for (let i = 0; i < 6; i++) o.push(...turned(spoke, i * 60 + 30, [0, 0, 0], Y));
      o.push(...P("paint", up([[90, 17], [104, 27], [190, 34]])), ...P("plate", up([[108, 30], [122, 32], [124, 30]]), up([[140, 34], [156, 36], [158, 33]])), ...P("glow", cyl(28.5, 1.6, [0, 131, 0], Y)), ...P("metal", up([[74, 6], [90, 12]])), ...P("hot", cyl(4.5, 2, [0, 72, 0], Y)));
      return o; };
    // a petal of the core's armour: a slice of a sphere's shell, hinged at the equator's far end
    const petal = () => { const n = p.petals, a = Math.PI / n, r = 33, o = [], pts = (R0, y, k) => { const q = Math.sqrt(Math.max(1, R0 * R0 - y * y)) , b = a * k; return [[-Math.sin(b) * q, Math.cos(b) * q], [0, q * 1.03], [Math.sin(b) * q, Math.cos(b) * q], [0, 2]]; };
      const shell = (R0, k, ys) => { const s = ys.map((y) => poly(pts(R0, y, k)).sketchOnPlane("XZ", -y)); return s[0].loftWith(s.slice(1), { ruled: true }); };
      const inner = R.makeSphere(r - 5.5), ys = [2, 11, 20, 27, 31.5];
      o.push(...P("paint", shell(r, 0.95, ys).cut(inner)), ...P("plate", shell(r + 1.6, 0.6, [6, 13, 20, 25]).cut(R.makeSphere(r - 2))), ...P("stripe", shell(r + 1.9, 0.18, [8, 14, 19]).cut(R.makeSphere(r))));
      o.push(...P("metal", block(4, 3, 7, 0, 3, r + 1, 0.6)), ...P("glow", shell(r + 0.7, 0.88, [24.5, 25.6]).cut(inner)));
      return o; };
    const ring = (r, seed) => { const o = [], n = 16, ws = 2 * r * Math.tan(Math.PI / n);
      for (let i = 0; i < n; i++) o.push(...turned([...P("paint", chamfer(block(ws + 0.6, 7, 8, 0, 0, r), 1.2)), ...P(i % 4 ? "plate" : "stripe", chamfer(block(ws * 0.72, 8.6, 5, 0, 0, r + 2.2), 0.8)), ...P("glow", block(ws * 0.6, 1, 0.8, 0, 0, r - 4.2)), ...(i % 2 ? P("metal", block(3, 10, 11, ws / 2, 0, r, 0.6)) : [])], (i / n) * 360, [0, 0, 0], Y));
      return o; };
    // an emitter: the fork again, a crystal between two arms; it holds the core's field
    const emitter = () => { const arm = [...P("paint", chamfer(sidePlate([[14, 4], [15, 12], [6, 15], [-10, 11], [-17, 6], [-9, 7], [2, 8.5], [6, 4]], 6), 0.8)), ...P("plate", sidePlate([[12.6, 8], [13, 11.5], [6, 13.8], [-7, 10.6], [2, 10]], 7.4)), ...P("glow", sidePlate([[2, 8.2], [-13, 6.6], [-13, 7], [2, 8.9]], 3))];
      return [...arm, ...my(arm), ...P("paint", chamfer(block(11, 13, 14, 0, 0, 11), 2)), ...P("metal", cyl(3.4, 8, [0, 0, 16], Z), cyl(5.2, 2, [0, 0, 19], Z), block(16, 3, 5, 0, 0, 10, 0.6)), ...P("hot", loft([{ z: -9, pts: ngon(6, 0.7) }, { z: -3, pts: ngon(6, 3.4) }, { z: 5, pts: ngon(6, 2.2) }]))]; };
    return { notes: { chamber: H }, parts: [
      { id: "seg", label: "Chamber wall", make: () => seg(false) }, { id: "gate", label: "Chamber wall with the way through", make: () => seg(true) }, { id: "cap", label: "Cap", make: cap },
      { id: "petal", label: "Armour petal", make: petal }, { id: "ring1", label: "Inner ring", make: () => ring(46, 1) }, { id: "ring2", label: "Outer ring", make: () => ring(60, 2) },
      { id: "emitter", label: "Emitter", make: emitter },
    ] };
  },
};
