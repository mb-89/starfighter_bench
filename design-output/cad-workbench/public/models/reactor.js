// reactor.js — the dreadnought's heart: a chamber you circle inside, and in its middle a
// caged sun. Parts: the chamber's wall segment and cap, the core's armour petals (they
// open), two gyroscope rings, the emitters that hold it, the sun itself.
import { FLEET, kit } from "./fleetlib.js";
export const CHAMBER = { r: 660, segs: 36, h: 400 };
// (The four side chambers off it, their portals in this wall and the pylons in them are made in the engine: src/systems/level/passages.ts.)
export const model = {
  name: "Fleet: reactor", units: "m", game: { scale: 1, tolerance: 0.12, wear: { panel: 8, windows: 1.5, edge: 0.26, grime: 0.5, relief: 0.6 } },
  params: [{ id: "petals", label: "Petals", group: "Core", min: 4, max: 10, step: 1, def: 6 }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, cyl, tube, loft, poly, sidePlate, topPlate, chamfer, mx, my, greeble, ngon, along, turned, moved } = K;
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nZ = [0, 0, -1];
    const H = CHAMBER, W = 2 * H.r * Math.tan(Math.PI / H.segs) + 1;
    const LEDGE = [130, 0, -134];                                    // guns stand on them (engine: boss.ts)
    // wall segment: its inner face at z = 0, looking to +z (toward the core). kind 0 plain, 1 the way through
    const seg = (kind) => { const o = [];
      let slab = block(W, H.h, 12, 0, 0, -6);
      if (kind === 1) slab = slab.cut(block(126, 86, 60, 0, 0, 0));
      o.push(...P("paint", slab));
      for (const x of [-W / 2, W / 2]) o.push(...P("paint", chamfer(block(13, H.h, 15, x, 0, 3), 2)), ...P("plate", ...[-170, -96, -30, 34, 92, 168].map((y) => chamfer(block(15, 34, 19, x, y, 3), 1.8))), ...P("glow", block(2, H.h * 0.94, 1, x, 0, 12.4)));
      for (const y of LEDGE) { if (kind === 1 && y === 0) continue; o.push(...P("metal", block(W, 2.4, 22, 0, y, 11), cyl(2.6, W, [-W / 2, y - 7, 4], X)), ...P("glow", block(W * 0.86, 0.6, 0.6, 0, y - 1.6, 21.6)), ...P("plate", ...[-38, 0, 38].map((x) => block(5, 12, 14, x, y - 7, 7)))); }
      const tile = (n, y, h) => greeble(n, W * 0.76, h, { at: [0, y, 0], u: X, v: Y, n: Z, size: 14, height: 10, density: 0.86, lights: 0.28 });
      o.push(...tile(142, 165, 46), ...tile(144, -170, 46));
      if (kind === 0) o.push(...tile(141, 62, 92), ...tile(143, -70, 90), ...P("glow", block(W * 0.5, 1.8, 1, 0, 116, 1.2), block(W * 0.5, 1.8, 1, 0, -122, 1.2)));
      else o.push(...P("plate", chamfer(block(150, 10, 16, 0, 48, 4), 2), chamfer(block(150, 10, 16, 0, -48, 4), 2)), ...P("stripe", block(9, 86, 13, 67, 0, 4), block(9, 86, 13, -67, 0, 4)));
      return o; };
    // cap: a stepped cone with conduits running to the axis (y up; mirrored for the floor)
    const cap = () => { const up = (secs, n = H.segs) => { const s = secs.map(([y, r]) => poly(ngon(n, r)).sketchOnPlane("XZ", -y)); return s[0].loftWith(s.slice(1), { ruled: true }); }, t = H.r - 198;
      const o = [...P("paint", up([[H.h / 2 + 3, H.r + 16], [H.h / 2 + 138, t], [H.h / 2 + 146, t]]).cut(up([[H.h / 2 - 5, H.r + 6], [H.h / 2 + 130, t - 12], [H.h / 2 + 132, t - 12]]))), ...P("dark", cyl(t, 6, [0, H.h / 2 + 133, 0], Y))];
      const top = H.h / 2, mid = top + 130, sl = (r) => top - 1 + (H.r - r) * 0.655, spoke = [...P("metal", loft([{ z: 40, pts: ngon(8, 9, 0, mid - 40) }, { z: 452, pts: ngon(8, 10, 0, mid - 8) }]), cyl(2.6, 412, [16, mid - 12, 40], Z), cyl(2.6, 412, [-16, mid - 12, 40], Z)), ...P("plate", block(40, 18, 56, 0, mid - 7, 220), block(40, 18, 56, 0, mid - 7, 380)), ...P("glow", block(2.4, 1.4, 350, 25, mid - 3, 250))];
      for (let i = 0; i < 6; i++) o.push(...turned(spoke, i * 60 + 30, [0, 0, 0], Y));
      // ribs down the slope, a line of light on every other one
      for (let i = 0; i < H.segs; i++) { const z0 = t + 4, z1 = H.r - 4, q = (w, h, d) => loft([{ z: z0, pts: [[-w, sl(z0) - h], [w, sl(z0) - h], [w, sl(z0) + d], [-w, sl(z0) + d]] }, { z: z1, pts: [[-w, sl(z1) - h], [w, sl(z1) - h], [w, sl(z1) + d], [-w, sl(z1) + d]] }]); o.push(...turned([...P(i % 2 ? "metal" : "plate", q(i % 2 ? 2 : 6, 6, 2)), ...(i % 2 ? [] : P("glow", q(0.8, 6.8, -5.6)))], (i + 0.5) * (360 / H.segs), [0, 0, 0], Y)); }
      o.push(...P("paint", up([[134, 25], [154, 39], [mid + 4, 58]], 12)), ...P("plate", up([[164, 45], [186, 49], [190, 45]], 12), up([[236, 54], [262, 57], [266, 52]], 12)), ...P("glow", cyl(45.5, 2.6, [0, 206, 0], Y), cyl(52.5, 2.6, [0, 284, 0], Y)), ...P("metal", up([[108, 9], [134, 18]], 12)), ...P("hot", cyl(6.5, 3, [0, 105, 0], Y)));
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
      { id: "seg", label: "Chamber wall", make: () => seg(0) }, { id: "gate", label: "Chamber wall with the way through", make: () => seg(1) }, { id: "cap", label: "Cap", make: cap },
      { id: "petal", label: "Armour petal", make: petal }, { id: "ring1", label: "Inner ring", make: () => ring(46, 1) }, { id: "ring2", label: "Outer ring", make: () => ring(60, 2) },
      { id: "emitter", label: "Emitter", make: emitter },
    ] };
  },
};
