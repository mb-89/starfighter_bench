// saucer.js — the ship that hides in the carrier's stern: 176 m across, two armoured dishes laid face to face, and held
// between them, in the slot that runs round the whole rim, the ring. The fleet's tuning fork turned into a disc: two halves
// and something bright between them.
//   ring      turns in the slot. It is the jump drive: twenty-four coils; spun up it charges the keel
//   keel      a blade ahead, in a notch through both dishes: with it the ship cuts space open (the carrier's bow has a larger one)
//   crown     the bridge, on top; under the ship the lift drive, eight nozzles round a ninth
//   stern     three drives in the slot, where the ring runs behind an armoured shroud
//   guns      five barbettes on each dish, between the ribs; the turrets on them are the fleet's own (turret.js), GUNS says where
// Origin in the middle, the keel to −z, one unit is one metre.
import { FLEET, kit } from "./fleetlib.js";

/** The guns' places: how far out, how high the barbette's top is over the middle plane (up, down), the angle of the first (degrees from the bow). */
export const GUNS = { r: 57, up: 19.6, down: -17.6, a: 36 };
const N = 24;
/** The dishes from the rim to the middle: radius, height. */
const TOP = [[86, 5], [88, 7], [83, 11], [46, 19.4], [30, 22.4]], LOW = [[86, -5], [88, -7], [81, -11], [46, -17.4], [28, -19.4]];

export const model = {
  name: "Fleet: the saucer", units: "m", game: { scale: 1, tolerance: 0.2, angular: 24, wear: { panel: 9, windows: 1.6, edge: 0.34, grime: 0.6, relief: 0.6 } },
  params: [{ id: "crown", label: "Crown: height over the dish", group: "Hull", min: 6, max: 24, step: 1, def: 13, unit: "m" }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, solid, slab, turned, moved, cyl, tube, ngon, chamfer, engine, my } = K, Y = [0, 1, 0], O = [0, 0, 0];
    const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    // k counts round from the bow (−z), to the right
    const at = (r, y, k) => { const a = (k / N) * Math.PI * 2; return [Math.sin(a) * r, y, -Math.cos(a) * r]; };
    const round = (r, y, o = 0) => seq(N, (i) => at(r, y, i + o));
    const dish = (S) => solid(S.map(([r, y]) => round(r, y)));
    const notch = () => block(13, 80, 74, 0, 0, -73), away = (k) => { const q = ((k % N) + N) % N; return Math.min(q, N - q); };
    /** The piece of a dish's cone between sections i and i + 1, from k to k + n sectors. */
    const face = (S, i, k, n = 1) => [at(...S[i], k), at(...S[i], k + n), at(...S[i + 1], k + n), at(...S[i + 1], k)];
    const gunAt = (k) => seq(5, (i) => ((GUNS.a + i * 72) / 360) * N).some((g) => Math.abs(k + 0.5 - g) < 1.3);

    const half = (S, up) => {
      const o = [...P("paint", dish(S).cut(notch()))], s = Math.sign(up);
      // the rim's armour: twenty-four shoes, every fourth in the squadron's colour; between them the slot's light gets out
      for (let k = 0; k < N; k++) {
        const open = away(k + 0.5) < 0.9; if (!open) o.push(...P(k % 6 === 3 ? "stripe" : "plate", slab(face(S, 1, k), [0.05, 0.95, 0.06, 0.94], 1.5, { bev: 0.5, sink: 0.6 })));
        if (open) continue;
        // the wide cone: long plates, broken where a barbette stands; ribs run out between them from the crown to the rim
        if (gunAt(k)) o.push(...P("plate", slab(face(S, 2, k), [0.06, 0.94, 0.04, 0.16], 1.1, { bev: 0.4, sink: 0.6 })), ...P("dark", slab(face(S, 2, k), [0.0, 1, 0.2, 0.98], 0.35, { sink: 0.4 })));
        else { o.push(...P(k % 3 === 1 ? "paint" : "plate", slab(face(S, 2, k), [0.05, 0.95, 0.04, 0.5], 1.3, { bev: 0.45, sink: 0.6 })), ...P(k % 3 === 1 ? "plate" : "paint", slab(face(S, 2, k), [0.05, 0.95, 0.55, 0.95], 1.0, { bev: 0.4, sink: 0.6 })));
          if (k % 3 === 0) o.push(...P("dark", slab(face(S, 2, k), [0.3, 0.7, 0.14, 0.4], 1.5, { sink: 0 })), ...P("metal", ...seq(4, (i) => slab(face(S, 2, k), [0.32, 0.68, 0.16 + i * 0.062, 0.185 + i * 0.062], 1.9, { sink: 0 })))); }
      }
      // ribs every third sector: a girder with a lamp slit along its flank
      for (let k = 0; k < N; k += 3) { if (away(k) < 0.5) continue; const a = -(k / N) * 360, rib = [...P("metal", block(2.6, 3.6, 34, 0, s * 17.2 - (s < 0 ? -1.4 : 0.2), -64)), ...P("paint", block(4.2, 2, 30, 0, s * 15.0, -64)), ...P("glow", block(0.6, 0.7, 26, 1.75, s * 16.6, -64), block(0.6, 0.7, 26, -1.75, s * 16.6, -64))]; o.push(...turned(turned(rib, s * 11.6, [0, s * 15.6, -64], [1, 0, 0]), a, O, Y)); }
      // the barbettes
      for (let i = 0; i < 5; i++) { const k = ((GUNS.a + i * 72) / 360) * N, [x, , z] = at(GUNS.r, 0, k), y = up > 0 ? GUNS.up : GUNS.down, r8 = (r, h) => ngon(12, r).map(([a, b]) => [x + a, h, z + b]);
        o.push(...P("metal", solid([r8(9.4, y - s * 7), r8(9.4, y - s * 2.6), r8(7.6, y)])), ...P("stripe", solid([r8(9.9, y - s * 4.6), r8(9.9, y - s * 3.4)]))); }
      return o;
    };
    const hull = () => {
      const o = [...half(TOP, 1), ...half(LOW, -1)];
      // the slot between the dishes: a dark drum, with the coils' feeds round it
      o.push(...P("dark", solid([round(74, -5.4), round(74, 5.4)]).cut(notch())), ...P("glow", solid([round(74.4, -0.7), round(74.4, 0.7)]).cut(notch())));
      // the keel in its notch: a blade between two rails, hot along its edge
      o.push(...P("metal", block(3.4, 9, 54, 0, 0, -62), ...[-1, 1].flatMap((s) => [block(1.4, 3, 50, s * 5.2, 9.5, -62), block(1.4, 3, 50, s * 5.2, -9.5, -62)])), ...P("hot", solid([[[-0.5, 3.4, -89], [0.5, 3.4, -89], [0.5, 3.4, -40], [-0.5, 3.4, -40]], [[-0.5, 5.6, -87], [0.5, 5.6, -87], [0.5, 5.6, -40], [-0.5, 5.6, -40]]])), ...P("paint", ...seq(5, (i) => block(11.4, 3, 2.4, 0, 0, -44 - i * 9))), ...P("glow", block(0.6, 1, 50, 1.9, 0, -62), block(0.6, 1, 50, -1.9, 0, -62)));
      o.push(...P("plate", ...[-1, 1].flatMap((s) => [1, -1].map((u) => solid([[[s * 6.4, u * 8, -84], [s * 11, u * 8, -83], [s * 9, u * 17.4, -48], [s * 6.4, u * 17.4, -48]], [[s * 6.4, u * 11, -84], [s * 9.4, u * 11, -83], [s * 8.4, u * 20.4, -48], [s * 6.4, u * 20.4, -48]]])))));
      // the crown: three steps, the bridge's window all the way round, two masts
      const c = p.crown, st = (r, y) => ngon(12, r).map(([a, b]) => [a, y, b]);
      o.push(...P("paint", solid([st(30, 20), st(28, 24), st(24, 25.4)])), ...P("plate", solid([st(24, 24), st(23, 24 + c * 0.42), st(19, 24 + c * 0.56)])), ...P("glow", solid([st(18.4, 24 + c * 0.5), st(17.8, 24 + c * 0.74)])), ...P("paint", solid([st(19, 24 + c * 0.72), st(17, 24 + c * 0.9), st(9, 24 + c)])), ...P("metal", ...seq(12, (i) => { const a = (i / 12) * 6.2832; return block(1.2, c * 0.3, 1.2, Math.sin(a) * 18.6, 24 + c * 0.62, -Math.cos(a) * 18.6); }), cyl(0.35, 16, [6, 24 + c * 0.9, 4], Y), cyl(0.3, 11, [-7, 24 + c * 0.9, 2], Y)));
      for (let i = 0; i < 6; i++) o.push(...turned(P(i % 2 ? "plate" : "stripe", block(9, 2.4, 6, 0, 24.6, 26.4, 0.6)), i * 60 + 30, O, Y));
      // under it: the lift drive
      o.push(...P("paint", solid([st(28, -18), st(27, -23), st(22, -25)])), ...P("dark", solid([st(20.5, -24.6), st(20.5, -25.6)])), ...P("hot", solid([st(7, -25), st(7, -26)])));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + 0.39, x = Math.cos(a) * 14.2, z = Math.sin(a) * 14.2; o.push(...P("metal", tube(4.7, 3.7, 6, [x, -22.5, z], [0, -1, 0])), ...P("hot", cyl(3.6, 0.5, [x, -25.6, z], [0, -1, 0])), ...P("plate", block(2.2, 4, 2.2, Math.cos(a + 0.39) * 23, -25, Math.sin(a + 0.39) * 23, 0.4))); }
      o.push(...P("metal", tube(8.6, 7.2, 6, [0, -22.5, 0], [0, -1, 0])));
      // the stern: the ring's shroud, and three drives in it
      o.push(...P("paint", block(58, 15, 16, 0, 0, 84, 2)), ...P("plate", block(50, 2.6, 13, 0, 8.4, 84, 0.8), block(50, 2.6, 13, 0, -8.4, 84, 0.8)), ...[-18, 0, 18].flatMap((x) => engine(x, 0, 99, 6.6, 12, 10)), ...P("stripe", block(3, 15.6, 9, 27.6, 0, 86), block(3, 15.6, 9, -27.6, 0, 86)));
      return o;
    };
    // the ring: a girder with a coil at every step; it stands two metres out of the slot, so one sees it run
    const ring = () => {
      const o = [...P("metal", solid([round(90, -2.4), round(90, 2.4)]).cut(solid([round(82, -4), round(82, 4)])))];
      for (let k = 0; k < N; k++) o.push(...turned([...P(k % 2 ? "plate" : "paint", block(9, 7, 11, 0, 0, -84.6, 0.7)), ...P("glow", block(6.4, 2, 1, 0, 0, -90.4)), ...(k % 2 ? P("dark", block(11.4, 5, 3, 0, 0, -86)) : [])], -((k + 0.5) / N) * 360, O, Y));
      return o;
    };
    void moved; void chamfer; void my;
    return { notes: { guns: GUNS }, parts: [{ id: "hull", label: "Hull", make: hull }, { id: "ring", label: "Ring", make: ring }] };
  },
};
