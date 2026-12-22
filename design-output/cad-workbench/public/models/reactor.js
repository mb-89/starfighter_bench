// reactor.js — the dreadnought's heart: a chamber you circle inside, and in its middle a
// caged sun. Parts: the chamber's wall segment and cap, the core's armour petals (they
// open), two gyroscope rings, the emitters that hold it, the sun itself.
import { FLEET, kit } from "./fleetlib.js";
export const CHAMBER = { r: 420, segs: 24, h: 340 };
/** The arms off it (engine/src/sim/mission/room.ts has the same numbers): half width and height of a passage, how thick its gates are. */
export const ARM = { leg: 108.7, w: 8, h: 7, in: 405.7, out: 600, far: 654, end: 140, tall: 13, thick: 6, mod: 28 };
export const model = {
  name: "Fleet: reactor", units: "m", game: { scale: 1, tolerance: 0.12, wear: { panel: 8, windows: 1.5, edge: 0.26, grime: 0.5, relief: 0.6 } },
  params: [{ id: "petals", label: "Petals", group: "Core", min: 4, max: 10, step: 1, def: 6 }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, cyl, tube, loft, poly, sidePlate, topPlate, chamfer, mx, my, greeble, ngon, along, turned, moved } = K;
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nZ = [0, 0, -1];
    const H = CHAMBER, W = 2 * H.r * Math.tan(Math.PI / H.segs) + 1;
    const LEDGE = [100, 0, -104];                                    // guns stand on the upper two
    // wall segment: its inner face at z = 0, looking to +z (toward the core). kind 0 plain, 1 the way through, 2 the way into an arm
    // (15° off the wall's own direction: the passages run along the arm, not square to the wall), 3 the way out of it
    const seg = (kind) => { const o = [], A = ARM, my0 = 60;
      let slab = block(W, H.h, 12, 0, 0, -6);
      if (kind === 1) slab = slab.cut(block(126, 86, 60, 0, 0, 0));
      if (kind > 1) slab = slab.cut(block(2 * A.w + 1.2, 2 * A.h + 1.2, 80, 0, my0, 0).rotate(kind === 2 ? -15 : 15, [0, my0, 0], Y));
      o.push(...P("paint", slab));
      for (const x of [-W / 2, W / 2]) o.push(...P("paint", chamfer(block(13, H.h, 15, x, 0, 3), 2)), ...P("plate", ...[-140, -76, -24, 28, 76, 140].map((y) => chamfer(block(15, 34, 19, x, y, 3), 1.8))), ...P("glow", block(2, H.h * 0.94, 1, x, 0, 12.4)));
      for (const y of LEDGE) { if (kind === 1 && y === 0) continue; o.push(...P("metal", block(W, 2.4, 22, 0, y, 11), cyl(2.6, W, [-W / 2, y - 7, 4], X)), ...P("glow", block(W * 0.86, 0.6, 0.6, 0, y - 1.6, 21.6)), ...P("plate", ...[-38, 0, 38].map((x) => block(5, 12, 14, x, y - 7, 7)))); }
      const tile = (n, y, h) => greeble(n, W * 0.76, h, { at: [0, y, 0], u: X, v: Y, n: Z, size: 14, height: 10, density: 0.86, lights: 0.28 });
      o.push(...tile(142, 134, 46), ...tile(144, -138, 48));
      if (kind === 0) o.push(...tile(141, 47, 74), ...tile(143, -54, 72), ...P("glow", block(W * 0.5, 1.8, 1, 0, 90, 1.2), block(W * 0.5, 1.8, 1, 0, -96, 1.2)));
      else if (kind === 1) o.push(...P("plate", chamfer(block(150, 10, 16, 0, 48, 4), 2), chamfer(block(150, 10, 16, 0, -48, 4), 2)), ...P("stripe", block(9, 86, 13, 67, 0, 4), block(9, 86, 13, -67, 0, 4)));
      else { // a deep frame round the mouth, its guide lights, and over it the head that feeds the core's shield
        o.push(...tile(143, -54, 72));
        const fr = (w, h, d, z) => block(w, h, d, 0, my0, z).cut(block(2 * A.w + 3.4, 2 * A.h + 3.4, 60, 0, my0, 0).rotate(kind === 2 ? -15 : 15, [0, my0, 0], Y));
        o.push(...P("plate", fr(44, 36, 9, 4)), ...P("stripe", fr(31, 26, 11.6, 4)), ...P("glow", fr(23.6, 20.2, 1, 10.2)), ...P("metal", ...[-1, 1].flatMap((q) => [block(5, 40, 13, q * 27, my0, 5), cyl(1.8, 50, [q * 34, my0 - 34, 5], Y)])));
        for (const q of [-1, 1]) for (let i = 0; i < 3; i++) o.push(...P(kind === 2 ? "glow" : "stripe", block(1.6, 9 - i * 2, 3, q * (40 + i * 5), my0, 2)));
        if (kind === 2) o.push(...P("paint", chamfer(block(18, 13, 16, 0, my0 + 27, 8), 3)), ...P("metal", cyl(4.6, 9, [0, my0 + 27, 14], Z), cyl(6.4, 2.4, [0, my0 + 27, 18], Z)), ...P("hot", cyl(3, 2, [0, my0 + 27, 22.4], Z)));
      }
      return o; };
    // cap: a stepped cone with conduits running to the axis (y up; mirrored for the floor)
    const cap = () => { const up = (secs, n = H.segs) => { const s = secs.map(([y, r]) => poly(ngon(n, r)).sketchOnPlane("XZ", -y)); return s[0].loftWith(s.slice(1), { ruled: true }); }, t = 0.7 * H.r;
      const o = [...P("paint", up([[158, H.r + 16], [248, t], [256, t]]).cut(up([[150, H.r + 6], [240, t - 12], [242, t - 12]]))), ...P("dark", cyl(t, 6, [0, 243, 0], Y))];
      const sl = (r) => 154 + (H.r - r) * 0.655, spoke = [...P("metal", loft([{ z: 28, pts: ngon(8, 6, 0, 206) }, { z: 288, pts: ngon(8, 7, 0, 234) }]), cyl(1.8, 262, [11, 231, 26], Z), cyl(1.8, 262, [-11, 231, 26], Z)), ...P("plate", block(28, 14, 40, 0, 236, 150), block(28, 14, 40, 0, 236, 250)), ...P("glow", block(1.6, 1, 220, 17, 239, 160))];
      for (let i = 0; i < 6; i++) o.push(...turned(spoke, i * 60 + 30, [0, 0, 0], Y));
      // ribs down the slope, a line of light on every other one
      for (let i = 0; i < H.segs; i++) { const z0 = 300, z1 = 416, q = (w, h, d) => loft([{ z: z0, pts: [[-w, sl(z0) - h], [w, sl(z0) - h], [w, sl(z0) + d], [-w, sl(z0) + d]] }, { z: z1, pts: [[-w, sl(z1) - h], [w, sl(z1) - h], [w, sl(z1) + d], [-w, sl(z1) + d]] }]); o.push(...turned([...P(i % 2 ? "metal" : "plate", q(i % 2 ? 2 : 6, 6, 2)), ...(i % 2 ? [] : P("glow", q(0.8, 6.8, -5.6)))], (i + 0.5) * (360 / H.segs), [0, 0, 0], Y)); }
      o.push(...P("paint", up([[92, 17], [106, 27], [246, 40]], 12)), ...P("plate", up([[112, 31], [128, 34], [131, 31]], 12), up([[170, 38], [192, 41], [195, 37]], 12)), ...P("glow", cyl(31, 1.8, [0, 142, 0], Y), cyl(36.5, 1.8, [0, 203, 0], Y)), ...P("metal", up([[74, 6], [92, 12]], 12)), ...P("hot", cyl(4.5, 2, [0, 72, 0], Y)));
      return o; };

    // ═══ an arm: z outwards is −p, x is across (the way in at −x), y from the arm's own height ═══
    // a passage, one module long, its middle at z = 0: four walls, a rib at each end, light along the floor's edges
    const duct = () => { const w = ARM.w + 0.3, h = ARM.h + 0.3, L = ARM.mod, o = [], flat4 = (t, l, z) => [block(2 * (w + t), t, l, 0, h + t / 2, z), block(2 * (w + t), t, l, 0, -h - t / 2, z), block(t, 2 * h, l, w + t / 2, 0, z), block(t, 2 * h, l, -w - t / 2, 0, z)];
      o.push(...P("paint", ...flat4(1.4, L, 0)));
      for (const z of [-L / 2 + 1.6, L / 2 - 1.6]) o.push(...P("plate", block(2 * w, 0.8, 3, 0, h - 0.2, z), block(2 * w, 0.8, 3, 0, -h + 0.2, z), block(0.8, 2 * h, 3, w - 0.2, 0, z), block(0.8, 2 * h, 3, -w + 0.2, 0, z)));
      for (const s of [-1, 1]) o.push(...P("glow", block(0.3, 0.5, L - 7, s * (w - 0.1), -h + 1.6, 0), block(0.5, 0.3, 9, s * 3, h - 0.1, 0)), ...P("metal", cyl(0.45, L, [s * (w - 0.5), h - 1.6, -L / 2], Z), cyl(0.3, L, [s * (w - 0.4), h - 2.7, -L / 2], Z)), ...P("dark", block(0.3, 5, 8, s * (w - 0.05), 0.4, -6)), ...P("plate", block(0.5, 6.4, 9, s * (w - 0.1), 0.4, 5.6)));
      return [...o, ...P("metal", ...seq(5, (i) => block(9, 0.3, 1, 0, -h + 0.1, -9 + i * 4.5)))]; };
    const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    // the hall across the end of both passages, in one piece: its middle at the origin
    const hall = () => { const D = (ARM.far - ARM.out) / 2, E = ARM.end, T = ARM.tall, o = [], n = 10, pitch = (2 * E) / n;
      o.push(...P("paint", block(2 * E + 4, 2, 2 * D + 4, 0, T + 1, 0), block(2 * E + 4, 2, 2 * D + 4, 0, -T - 1, 0), block(2 * E + 4, 2 * T, 2, 0, 0, -D - 1), block(2, 2 * T, 2 * D, E + 1, 0, 0), block(2, 2 * T, 2 * D, -E - 1, 0, 0)));
      o.push(...P("paint", block(2 * E + 4, 2 * T, 2, 0, 0, D + 1).cut(block(2 * ARM.w + 0.6, 2 * ARM.h + 0.6, 9, ARM.leg, 0, D)).cut(block(2 * ARM.w + 0.6, 2 * ARM.h + 0.6, 9, -ARM.leg, 0, D))));
      for (let i = 1; i < n; i++) { const x = -E + i * pitch; o.push(...P("plate", block(4, 1.4, 2 * D, x, T - 0.6, 0), block(4, 2 * T, 1.4, x, 0, -D + 0.6)), ...P("metal", block(4, 0.8, 2 * D, x, -T + 0.3, 0)), ...(Math.abs(Math.abs(x) - ARM.leg) < 12 ? [] : P("plate", block(4, 2 * T, 1.4, x, 0, D - 0.6)))); }
      for (let i = 0; i < n; i++) { const x = -E + (i + 0.5) * pitch; o.push(...P("glow", block(pitch - 9, 0.4, 1.2, x, T - 0.3, -9), block(pitch - 9, 0.4, 1.2, x, T - 0.3, 9)), ...P("stripe", block(pitch * 0.4, 0.2, 1.2, x, -T + 0.15, -D + 3.6), block(pitch * 0.4, 0.2, 1.2, x, -T + 0.15, D - 3.6)));
        o.push(...greeble(160 + (i % 3), pitch - 7, 17, { at: [x, 0, -D], u: X, v: Y, n: Z, size: 5, height: 1.6, density: 0.8, lights: 0.25 })); }
      for (const s of [-1, 1]) o.push(...P("metal", cyl(1.1, 2 * E, [-E, s * (T - 2.4), -D + 2], X), cyl(0.7, 2 * E, [-E, s * (T - 5), -D + 1.6], X)), ...P("stripe", ...[-1, 1].map((q) => block(1.2, 2 * ARM.h + 3, 0.5, s * ARM.leg + q * (ARM.w + 1.6), 0, D - 0.3))));
      // the mains that run along the floor to the reactor
      return [...o, ...P("metal", block(2 * E, 0.8, 5, 0, -T + 0.4, 0)), ...P("hot", block(2 * E - 30, 0.3, 0.7, 12, -T + 0.9, 1.2), block(2 * E - 30, 0.3, 0.7, 12, -T + 0.9, -1.2))]; };
    // gates: a slab across the passage with a hole of one shape in it, edged with light and hazard stripes on the side you come from (+z)
    const rim = (w, h, t) => [...P("stripe", block(w * 2 + 2.6 * t, h * 2 + 2.6 * t, 0.5, 0, 0, ARM.thick / 2 + 0.1).cut(block(w * 2 + 0.5, h * 2 + 0.5, 3, 0, 0, ARM.thick / 2))), ...P("glow", block(w * 2 + 0.5, h * 2 + 0.5, 0.5, 0, 0, ARM.thick / 2 + 0.35).cut(block(w * 2, h * 2, 3, 0, 0, ARM.thick / 2))), ...P("metal", block(w * 2 + 0.3, h * 2 + 0.3, ARM.thick, 0, 0, 0).cut(block(w * 2, h * 2, ARM.thick + 3, 0, 0, 0)))];
    const slot = () => [...P("paint", block(27, 17, ARM.thick, 0, 0, 0).cut(block(2.6, 30, 20, 0, 0, 0))), ...P("plate", ...[-1, 1].flatMap((s) => [-4.4, 0, 4.4].map((y) => chamfer(block(6.4, 3.6, ARM.thick + 0.9, s * 6.2, y, 0), 0.4)))), ...rim(1.25, 9, 0.6)];
    const ledge = () => [...P("paint", block(18, 28, ARM.thick, 0, 0, 0).cut(block(40, 3.5, 20, 0, 0, 0))), ...P("plate", ...[-1, 1].flatMap((s) => [-5.2, 0, 5.2].map((x) => chamfer(block(4.4, 5.4, ARM.thick + 0.9, x, s * 6.2, 0), 0.4)))), ...rim(10, 1.75, 0.6)];
    // one leaf: it covers from its edge (x = 0) outwards to +x
    const leaf = () => [...P("paint", block(9.4, 17, ARM.thick - 1, 4.7, 0, 0)), ...P("plate", ...[-4.6, 0, 4.6].map((y) => chamfer(block(5.6, 3.8, ARM.thick, 4.9, y, 0), 0.4))), ...P("glow", block(0.5, 15, ARM.thick, 0.2, 0, 0)), ...P("stripe", ...seq(5, (i) => block(1.3, 1.5, ARM.thick - 0.4, 1.3, -6 + i * 3, 0)))];
    // a shield reactor: a column from floor to ceiling, in its middle the heart in a cage
    const cell = () => { const T = ARM.tall, half = [...P("paint", loftY([[-T, 7.6], [-T + 2.4, 7.6], [-T + 4.4, 5]], 8)), ...P("plate", loftY([[-T + 3.6, 5.8], [-T + 5, 5.8], [-T + 6, 4.6]], 8)), ...P("metal", cyl(3.4, 3, [0, -T + 5, 0], Y)), ...P("glow", cyl(6, 0.6, [0, -T + 3, 0], Y))];
      const o = [...half, ...half.map((q) => ({ ...q, shape: q.shape.clone().rotate(180, [0, 0, 0], X) }))];
      for (let i = 0; i < 4; i++) o.push(...turned([...P("paint", chamfer(block(1.5, 15, 2.2, 6.3, 0, 0), 0.4)), ...P("plate", block(2.2, 4, 2.8, 6.4, 0, 0, 0.4))], i * 90 + 45, [0, 0, 0], Y));
      return o; };
    const loftY = (secs, n) => { const s = secs.map(([y, r]) => poly(ngon(n, r)).sketchOnPlane("XZ", -y)); return s[0].loftWith(s.slice(1), { ruled: true }); };
    const heart = () => [...P("hot", loftY([[-4.6, 1.2], [-2.4, 3.9], [2.4, 3.9], [4.6, 1.2]], 10)), ...P("metal", ...[-3.2, 3.2].map((y) => cyl(4.4, 0.7, [0, y - 0.35, 0], Y))), ...P("glow", cyl(4.6, 0.6, [0, -0.3, 0], Y))];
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
    return { notes: { chamber: H, arm: ARM }, parts: [
      { id: "seg", label: "Chamber wall", make: () => seg(0) }, { id: "gate", label: "Chamber wall with the way through", make: () => seg(1) }, { id: "mouth", label: "Chamber wall: into an arm", make: () => seg(2) }, { id: "back", label: "Chamber wall: out of an arm", make: () => seg(3) }, { id: "cap", label: "Cap", make: cap },
      { id: "petal", label: "Armour petal", make: petal }, { id: "ring1", label: "Inner ring", make: () => ring(46, 1) }, { id: "ring2", label: "Outer ring", make: () => ring(60, 2) },
      { id: "emitter", label: "Emitter", make: emitter },
      { id: "duct", label: "Arm: passage", make: duct }, { id: "hall", label: "Arm: hall", make: hall }, { id: "slot", label: "Arm: upright gap", make: slot }, { id: "ledge", label: "Arm: flat gap", make: ledge }, { id: "leaf", label: "Arm: leaf of a shutter", make: leaf },
      { id: "cell", label: "Shield reactor", make: cell }, { id: "heart", label: "Shield reactor: its heart", make: heart },
    ] };
  },
};
