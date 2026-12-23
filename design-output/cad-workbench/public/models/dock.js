// dock.js — what lies behind the gate at the end of the carrier's machinery corridor: a hall where the way out turns off to the
// side and the gate stands straight ahead; a short passage; and the hangar at the stern, the largest room in the ship, built
// round one vessel (saucer.js). From outside it is an armoured keel hung under the drives, with doors aft.
//
// Frame: the place where the way out turns off (the rail's BEND2; carrier.js, ROUTE.bend2) is the origin; −z is straight on
// (aft in the carrier), +x to the right, where the bend goes. Metres. Sim: engine/src/sim/mission/saucer.ts (DOCK) has the same numbers.
import { FLEET, kit } from "./fleetlib.js";

export const HALL = { w: 96, h: 60, c: 24, to: 322 };   // the straight hall before the gate: half width, half height, corner; how long
export const GATE = { at: 330, w: 92, h: 56 };          // the leaves meet at y = 0
export const DOCK = { from: 430, to: 1060, w: 200, lo: -125, hi: 185, c: 56, mod: 105, open: { w: 170, lo: -92, hi: 118 } };

export const model = {
  name: "Fleet: the dock at the stern", units: "m", game: { scale: 1, tolerance: 0.4, angular: 24, wear: { panel: 16, windows: 0, edge: 0.4, grime: 0.6, relief: 0.6 } },
  params: [{ id: "lamps", label: "Lamps on the gate", group: "Gate", min: 5, max: 5, step: 1, def: 5 }],
  palette: () => FLEET,
  build(R) {
    const K = kit(R), { P, block, solid, along, chamfer, mx, my, turned, moved, cyl, tube, ngon, sidePlate, greeble } = K, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
    const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)), span = (x0, x1, y0, y1, z0, z1, c = 0) => block(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c);
    const oct = (w, h, c) => [[w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c], [-w + c, -h], [w - c, -h]];
    const at = (pts, z) => pts.map(([x, y]) => [x, y, z]);
    /** A tube of the section between two outlines, from z0 back to z1 (z1 < z0). */
    const pipe = (out, inn, z0, z1) => along(out, z1, z0).cut(along(inn, z1 - 1, z0 + 1));
    const disc = (r, y0, y1) => solid([y0, y1].map((h) => ngon(16, r).map(([a, b]) => [a, h, b])));
    const H = HALL, D = DOCK, G = GATE;

    // ── the hall: straight on to the gate, and in its right wall the mouth of the bend, a quarter turn of corridor (R 300) ──
    const n = 6, step = Math.PI / 2 / n, B = (pts, a, f = 0) => pts.map(([u, y]) => [300 - (300 - u) * Math.cos(a) + f * Math.sin(a), y, -(300 - u) * Math.sin(a) - f * Math.cos(a)]);
    const run = (pts, a0 = 0, a1 = n) => solid(seq(a1 - a0 + 1, (i) => B(pts, (a0 + i) * step)));
    const wide = (pts) => pts.map(([u, y]) => [u < 0 ? u - 3 : u, y]), rect = (u, y, w, h) => [[u - w / 2, y - h / 2], [u + w / 2, y - h / 2], [u + w / 2, y + h / 2], [u - w / 2, y + h / 2]];
    const junction = () => {
      const o = [], tubeIn = () => run(wide(oct(65, 41, 18))), hallIn = () => along(oct(H.w, H.h, H.c), -H.to - 2, -0.5);
      // both shells, each with the other's room cut out of it: they meet where the walls do
      o.push(...P("paint", pipe(oct(H.w + 8, H.h + 8, H.c + 4), oct(H.w, H.h, H.c), -1, -H.to).cut(run(wide(oct(65, 41, 18)), 0, n))), ...P("paint", run(wide(oct(72, 47, 20))).cut(tubeIn()).cut(along(oct(H.w + 7.9, H.h + 7.9, H.c + 4), -H.to, 0))));
      // the wall round the way in from the corridor
      o.push(...P("paint", along(oct(H.w + 8, H.h + 8, H.c + 4), -8, -1).cut(along(oct(65, 41, 18), -20, 10))), ...P("plate", along(oct(72, 48, 20), -10, -7).cut(along(oct(64, 40, 17.5), -20, 10))));
      // frames of the hall; to the right only where there is wall
      for (const z of [-64, -128, -192, -256, -312]) { const f = along(oct(H.w, H.h, H.c), z - 4, z + 4).cut(along(oct(H.w - 7, H.h - 6, H.c - 3), z - 9, z + 9)); o.push(...P("plate", z > -300 ? f.cut(run(wide(oct(69, 45, 19)))) : f)); }
      // lamps along the hall's left wall and roof, and down its floor two lines that lead to the gate
      for (let i = 0; i < 4; i++) { const z = -32 - i * 64; o.push(...P("glow", block(1.4, 3, 44, -H.w + 1.2, 10, z), block(1.4, 1.6, 44, -H.w + 1.2, -14, z)), ...P("metal", block(5, 14, 52, -H.w + 2, -34, z), cyl(2.6, 60, [-H.w + 6, 34, z - 30], Z)), ...P("dark", block(3, 12, 48, -H.w + 1.6, -2, z))); }
      o.push(...P("glow", ...[-1, 1].map((s) => block(1.8, 0.8, 250, s * 30, -H.h + 0.8, -190))), ...P("metal", block(26, 3, 300, 0, H.h - 2, -160), ...seq(9, (i) => block(40, 5, 5, 0, H.h - 4, -22 - i * 34))), ...P("plate", ...seq(5, (i) => block(44, 1.6, 56, 0, -H.h + 0.8, -34 - i * 62))));
      // the bend itself, past the hall: frames, a light band on each wall
      for (let i = 4; i <= n; i++) { const a = i * step, f0 = i === n ? -6.4 : -3.2, ring = (w, h, k, e = 0) => solid([B(oct(w, h, k), a, f0 - e), B(oct(w, h, k), a, (i === n ? 0 : 3.2) + e)]); o.push(...P(i === n ? "plate" : "paint", ring(70, 44, 19).cut(ring(61.4, 37.4, 17, 2)).cut(along(oct(H.w, H.h, H.c), -H.to, 0)))); }
      const inside = along(oct(H.w - 0.2, H.h - 0.2, H.c), -H.to - 1, 0);
      for (const y of [-7, 7]) { o.push(...P("glow", run(rect(64.4, y, 1, 1.4))), ...P("glow", run(rect(-67.4, y, 1, 1.4)).cut(inside))); }
      for (let i = 3; i < n; i++) { const a0 = (i + 0.16) * step, a1 = (i + 0.84) * step, s = (u0, u1, y0, y1) => solid([B(rect((u0 + u1) / 2, (y0 + y1) / 2, u1 - u0, y1 - y0), a0), B(rect((u0 + u1) / 2, (y0 + y1) / 2, u1 - u0, y1 - y0), a1)]); o.push(...P("plate", s(-34, 34, -42, -39.6)), ...P("metal", s(-40, 40, 39.6, 42))); }
      // which way: arrows on the last frame before the bend's mouth
      for (let i = 0; i < 3; i++) o.push(...P("stripe", solid([[[H.w - 1.4, -8, -14 - i * 13], [H.w - 1.4, 0, -22 - i * 13], [H.w - 1.4, 8, -14 - i * 13], [H.w - 1.4, 0, -18 - i * 13]], [[H.w - 0.4, -8, -14 - i * 13], [H.w - 0.4, 0, -22 - i * 13], [H.w - 0.4, 8, -14 - i * 13], [H.w - 0.4, 0, -18 - i * 13]]])));
      return o; };

    // ── the gate: a frame, two leaves that meet in the middle, five bolts across the seam. Each bolt is held by one relay ──
    const frame = () => {
      const o = [...P("plate", pipe(oct(H.w + 14, H.h + 14, 30), oct(G.w, G.h, 20), -G.at + 14, -G.at + 7)), ...P("paint", pipe(oct(H.w + 16, H.h + 78, 34), oct(G.w, G.h, 20), -G.at - 8, -G.at - 14))];
      o.push(...P("stripe", ...[-1, 1].flatMap((s) => seq(4, (i) => block(2, 11, 7.6, s * (G.w - 1), -33 + i * 22, -G.at + 10.4)))), ...P("metal", ...[-1, 1].flatMap((s) => [block(9, 122, 10, s * (H.w + 1), 0, -G.at), block(6, 40, 16, s * (H.w - 2), 38, -G.at + 16), block(6, 40, 16, s * (H.w - 2), -38, -G.at + 16)])));
      // the passage behind it: thick frames, pipes that go through to the hangar, and lamps
      o.push(...P("paint", pipe(oct(H.w + 8, H.h + 8, 28), oct(H.w, H.h, H.c), -G.at - 14, -D.from + 0.5)));
      for (const z of [-362, -388, -414]) o.push(...P("plate", pipe(oct(H.w, H.h, H.c), oct(H.w - 9, H.h - 8, H.c - 3), z + 4, z - 4)));
      for (const s of [-1, 1]) o.push(...P("glow", ...seq(3, (i) => block(1.4, 3, 15, s * (H.w - 1), 12, -375 - i * 26))), ...P("metal", cyl(3.4, 84, [s * (H.w - 7), -28, -428], Z), cyl(2.2, 84, [s * (H.w - 6), -20, -428], Z), cyl(2.2, 84, [s * 40, H.h - 5, -428], Z)));
      return o; };
    /** The upper leaf (the lower one is the same, turned over): 184 × 58 m, thick as a house. */
    const leaf = () => {
      const w = G.w + 3, z = -G.at, o = [...P("paint", solid([at([[-w, 0], [w, 0], [w, 40], [w - 20, 62], [-w + 20, 62], [-w, 40]], z + 6), at([[-w, 0], [w, 0], [w, 40], [w - 20, 62], [-w + 20, 62], [-w, 40]], z - 7)]))];
      // armour on both faces: a heavy sill along the seam, five fields over it, ribs between the fields
      for (const f of [1, -1]) { const y = (a, b, c, d, t, fin, ch = 0.8) => o.push(...P(fin, block(b - a, d - c, t, (a + b) / 2, (c + d) / 2, z - 0.5 + f * (6.5 + t / 2 - 0.4), ch)));
        y(-w + 2, w - 2, 1.2, 11, 3.2, "plate"); y(-w + 3, w - 3, 12.6, 14.4, 2.2, "stripe", 0);
        for (let i = 0; i < 5; i++) { const x = (i - 2) * 34; y(x - 14, x + 14, 17, 34, 2.2, "plate"); y(x - 14, x + 14, 37, i === 0 || i === 4 ? 45 : 55, 1.6, i % 2 ? "paint" : "metal"); }
        for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 34; y(x - 2, x + 2, 11, i === 0 || i === 5 ? 44 : 60, 3.4, "metal", 0.4); } }
      return o; };
    /** One bolt, drawn at the seam: the bar, its guide on the upper leaf, and the housing the lamp sits in. */
    const bolt = () => { const z = -G.at + 11; return [...P("metal", block(9, 42, 6, 0, 2, z, 1)), ...P("paint", block(11, 5, 7.4, 0, -14, z, 0.6), block(11, 5, 7.4, 0, 20, z, 0.6)), ...P("stripe", block(9.4, 3, 6.4, 0, -8, z)), ...P("plate", along(ngon(12, 16.6, 0, 6), z + 2, z + 7).cut(along(ngon(12, 13.2, 0, 6), z + 4.4, z + 9))), ...P("dark", along(ngon(12, 13.6, 0, 6), z + 3, z + 4.6)), ...P("metal", ...seq(4, (i) => turned([{ shape: block(1.6, 4, 2.4, 0, 6 + 15, z + 7.2), finish: "metal" }], 45 + i * 90, [0, 6, 0], Z)[0].shape))]; };
    const guide = () => { const z = -G.at + 9; return [...P("dark", block(12.6, 30, 3, 0, 26, z)), ...P("plate", ...[-1, 1].map((s) => block(3, 32, 7, s * 7.6, 26, z + 1, 0.6)))]; };

    // ── the hangar: six bays alike ──
    const room = [[D.w, D.lo], [D.w, D.hi - D.c], [D.w - D.c, D.hi], [-D.w + D.c, D.hi], [-D.w, D.hi - D.c], [-D.w, D.lo]], grown = (k) => [[D.w + k, D.lo - k], [D.w + k, D.hi - D.c + k * 0.5], [D.w - D.c + k * 0.5, D.hi + k], [-D.w + D.c - k * 0.5, D.hi + k], [-D.w - k, D.hi - D.c + k * 0.5], [-D.w - k, D.lo - k]];
    const bay = () => { const L = D.mod / 2, o = [...P("paint", pipe(grown(10), room, L, -L))], s = [];
      // the great frame at the middle of the bay: a portal of box girders, its feet spread
      o.push(...P("plate", pipe(room, grown(-15), 7, -7)), ...P("metal", pipe(room, grown(-9), 13, 9), pipe(room, grown(-9), -9, -13)));
      s.push(...P("plate", solid([[[D.w, D.lo, 11], [D.w, D.lo, -11], [D.w - 34, D.lo, -11], [D.w - 34, D.lo, 11]], [[D.w, D.lo + 46, 8], [D.w, D.lo + 46, -8], [D.w - 15, D.lo + 46, -8], [D.w - 15, D.lo + 46, 8]]])), ...P("stripe", block(1, 26, 12, D.w - 15.4, D.lo + 62, 0)));
      // two galleries along the wall, with their lamps under them and doors behind
      for (const y of [-52, 22]) { s.push(...P("metal", block(26, 3, D.mod, D.w - 13, y, 0), block(1, 5, D.mod, D.w - 25.6, y + 4, 0)), ...P("glow", ...[-1, 1].map((q) => block(15, 0.8, 33, D.w - 13, y - 1.8, q * 30))), ...P("dark", ...[-1, 1].map((q) => block(1.6, 17, 15, D.w - 0.6, y + 11, q * 30))), ...P("plate", ...[-1, 1].flatMap((q) => [block(3, 24, 3, D.w - 1, y + 12, q * 30 - 10), block(3, 24, 3, D.w - 1, y + 12, q * 30 + 10), block(3, 3, 23, D.w - 1, y + 21, q * 30)])), ...P("metal", ...seq(4, (i) => solid([[[D.w, y - 2, -45 + i * 30], [D.w - 24, y - 2, -45 + i * 30], [D.w, y - 20, -45 + i * 30]], [[D.w, y - 2, -43 + i * 30], [D.w - 24, y - 2, -43 + i * 30], [D.w, y - 20, -43 + i * 30]]])))); }
      // tanks of what the ship drinks, standing in pairs; pipes along the wall and up it
      for (const q of [-1, 1]) s.push(...P("plate", ...[solid([[7, 0], [12, 5], [12, 34], [7, 39]].map(([r, h]) => ngon(10, r).map(([a, b]) => [D.w - 48 + a, D.lo + 4 + h, q * 30 + b])))]), ...P("stripe", solid([24, 27].map((h) => ngon(10, 12.5).map(([a, b]) => [D.w - 48 + a, D.lo + 4 + h, q * 30 + b])))), ...P("metal", cyl(2.4, 34, [D.w - 38, D.lo + 14, q * 30], X), cyl(13.4, 4, [D.w - 48, D.lo, q * 30], Y)));
      s.push(...P("metal", cyl(3.2, D.mod, [D.w - 5, 58, -L], Z), cyl(3.2, D.mod, [D.w - 5, 67, -L], Z), cyl(2, D.mod, [D.w - 4, -20, -L], Z)));
      // the crane rails under the roof, and rows of lamps in the slope
      s.push(...P("metal", block(9, 9, D.mod, 118, D.hi - 9, 0), block(5, 3, D.mod, 118, D.hi - 15, 0)), ...seq(2, (i) => turned([...P("paint", block(5, 14, 36, 0, 0, i ? 30 : -30)), ...P("glow", block(1, 9, 32, -3, 0, i ? 30 : -30))], 45, [0, 0, 0], Z)).flatMap((q) => moved(q, D.w - D.c / 2 - 3, D.hi - D.c / 2 - 3, 0)));
      // the deck: a track down the middle, tie-downs, two lines of light
      o.push(...P("dark", block(64, 2, D.mod, 0, D.lo + 1, 0)), ...P("metal", ...[-1, 1].map((q) => block(5, 5, D.mod, q * 34, D.lo + 2.5, 0)), ...seq(4, (i) => block(60, 3, 6, 0, D.lo + 2, -40 + i * 27))), ...P("glow", ...[-1, 1].map((q) => block(2, 1, 88, q * 42, D.lo + 0.8, 0))));
      s.push(...greeble(11, 60, 92, { at: [100, D.lo, 0], u: X, v: Z, n: Y, size: 15, height: 7, density: 0.55, lights: 0.1 }));
      return [...o, ...s, ...mx(s)]; };
    // the wall you come through: high over the passage's mouth the dock's control room looks down on the ship
    const front = () => { const z = -D.from, o = [...P("paint", along(grown(10), z, z + 10).cut(along(oct(H.w, H.h, H.c), z - 20, z + 20))), ...P("plate", along(oct(H.w + 14, H.h + 14, 32), z - 4, z).cut(along(oct(H.w, H.h, H.c), z - 20, z + 20)))];
      o.push(...P("paint", block(120, 26, 22, 0, 112, z - 10, 3)), ...P("glow", block(108, 9, 1.4, 0, 114, z - 21.4)), ...P("metal", ...seq(10, (i) => block(1.8, 12, 3, -54 + i * 12, 114, z - 21.6)), block(130, 4, 28, 0, 97, z - 12)), ...P("plate", ...[-1, 1].flatMap((s) => [block(66, 60, 3, s * 152, 60, z - 1.6, 1), block(66, 60, 3, s * 152, -10, z - 1.6, 1), block(66, 46, 3, s * 152, -82, z - 1.6, 1)])), ...P("stripe", ...[-1, 1].flatMap((s) => seq(3, (i) => block(9, 9, 1.4, s * (H.w + 7), -20 + i * 20, z - 4.6)))));
      return o; };
    // the stern: the wall round the doors, the slot they run in
    const stern = () => { const z = -D.to, q = D.open, hole = (k = 0) => span(-q.w - k, q.w + k, q.lo - k, q.hi + k, z - 60, z + 30), o = [...P("paint", along(grown(10), z - 12, z).cut(hole())), ...P("plate", span(-q.w - 12, q.w + 12, q.lo - 12, q.hi + 12, z - 1, z + 5).cut(hole()))];
      o.push(...P("stripe", ...[-1, 1].flatMap((s) => seq(8, (i) => block(6, 12, 1.4, s * (q.w + 6), q.lo + 14 + i * 26, z + 5.4)))), ...P("glow", block(2 * q.w - 20, 2, 2, 0, q.hi + 1.4, z + 5.6), block(2 * q.w - 20, 2, 2, 0, q.lo - 1.4, z + 5.6)));
      return o; };
    /** The right door, shut, its edge at x = 0. It runs outside the wall, to the right. */
    const door = () => { const z = -D.to - 12, q = D.open, y0 = q.lo - 6, y1 = q.hi + 6, o = [...P("paint", span(0, q.w + 8, y0, y1, z - 14, z - 1))];
      for (let i = 0; i < 4; i++) for (const f of [z - 15.4, z - 0.2]) { const x = 22 + i * 44; o.push(...P(i % 2 ? "plate" : "paint", block(37, 62, 3, x, y0 + 38, f, 1), block(37, 62, 3, x, y0 + 108, f, 1), block(37, 62, 3, x, y0 + 178, f, 1))); }
      for (let i = 0; i < 2; i++) o.push(...P("metal", block(q.w + 4, 6, 4, q.w / 2 + 4, y0 + 73 + i * 70, z - 16))); o.push(...P("stripe", ...seq(9, (i) => block(9, 12, 1, 5, y0 + 12 + i * 24, z + 1.6)), ...seq(9, (i) => block(9, 12, 1, 5, y0 + 12 + i * 24, z - 17))));
      return o; };
    // what the ship lay on: a ring with eight arms that let go of it (origin: under the ship's middle, on the deck)
    const cradle = () => { const o = [...P("metal", disc(58, 0, 8).cut(disc(46, -1, 9)))];
      for (let i = 0; i < 8; i++) { const lean = turned([...P("paint", block(9, 46, 9, 0, 24, 0, 1)), ...P("metal", block(5, 18, 5, 0, 54, 0)), ...P("plate", block(18, 5, 15, 0, 64, 0, 1.4), block(12, 26, 3, 0, 22, 5.4)), ...P("stripe", block(9.6, 4, 9.6, 0, 42, 0))], 26, [0, 0, 0], X); o.push(...turned(moved([...lean, ...P("metal", block(14, 10, 14, 0, 5, 0, 1))], 0, 0, 52), i * 45 + 22.5, [0, 0, 0], Y)); }
      o.push(...P("dark", disc(30, 0, 3)), ...P("hot", disc(22, 2, 3.6)));
      return o; };
    /** A crane's bridge, 330 m, a truss: middle at the origin, across. */
    const gantry = () => { const L = 165, o = [...P("metal", ...[-1, 1].flatMap((s) => [block(2 * L, 3, 3, 0, 8, s * 8), block(2 * L, 3, 3, 0, -8, s * 8)]))];
      for (let i = 0; i < 16; i++) { const x = -L + 5 + i * 21.3; for (const s of [-1, 1]) o.push(...P(i % 4 === 1 ? "stripe" : "paint", solid([[[x, -8, s * 8 - 1], [x + 3, -8, s * 8 - 1], [x + 3, -8, s * 8 + 1], [x, -8, s * 8 + 1]], [[x + 17, 8, s * 8 - 1], [x + 20, 8, s * 8 - 1], [x + 20, 8, s * 8 + 1], [x + 17, 8, s * 8 + 1]]]))); o.push(...P("metal", block(2, 2, 16, x, 8, 0), block(2, 2, 16, x, -8, 0))); }
      o.push(...P("plate", block(26, 22, 22, 40, -4, 0, 2), block(12, 22, 20, -L + 4, 0, 0, 1), block(12, 22, 20, L - 4, 0, 0, 1)), ...P("glow", block(20, 3, 1, 40, -4, 11.4)), ...P("dark", cyl(2, 26, [40, -40, 0], Y)), ...P("stripe", block(14, 8, 14, 40, -42, 0, 1.4)));
      return o; };
    /** A fuel arm from the wall: joint at the origin, 96 m towards −x, a claw that has let go. */
    const arm = () => [...P("metal", cyl(9, 24, [0, -12, 0], Y), tube(3, 2.2, 90, [-4, 5, 0], [-1, 0, 0]), tube(3, 2.2, 90, [-4, -5, 0], [-1, 0, 0])), ...P("paint", block(86, 5, 9, -48, 0, 0, 1)), ...P("plate", ...seq(4, (i) => block(9, 19, 13, -18 - i * 20, 0, 0, 1))), ...P("stripe", block(7, 17, 11, -92, 0, 0, 0.6)), ...P("dark", cyl(6, 7, [-94, 0, 0], [-1, 0, 0])), ...P("hot", cyl(2, 1, [-101, 5, 0], [-1, 0, 0]))];

    // ── from outside: the armoured keel under the carrier's drives. The hangar hangs in it; a neck joins it to the ship above ──
    const pod = () => { const q = DOCK.open, S = ([z, w, lo, hi, c]) => [[w, lo + c], [w, hi - c], [w - c, hi], [-w + c, hi], [-w, hi - c], [-w, lo + c], [-w + c * 1.5, lo], [w - c * 1.5, lo]].map(([x, y]) => [x, y, z]), o = [], s = [];
      const body = solid([[-250, 70, -40, 170, 20], [-410, 226, -150, 214, 60], [-1040, 226, -160, 214, 60], [-1084, 216, -146, 204, 56]].map(S)); o.push(...P("paint", body.cut(along(grown(11), -1100, -424))));
      o.push(...P("paint", solid([[-420, 96], [-880, 96]].map(([z, w]) => [[w, 210, z], [w * 0.7, 330, z - 20], [-w * 0.7, 330, z - 20], [-w, 210, z]]))));
      // belts of armour along its flanks, bilge keels, lamps by the doors
      for (let i = 0; i < 5; i++) { const z = -480 - i * 124; s.push(...P(i % 2 ? "plate" : "paint", block(7, 92, 112, 227, 80, z, 2)), ...P("plate", block(7, 96, 112, 227, -30, z, 2)), ...P("dark", block(8, 8, 104, 227, 26, z)), ...P("glow", block(8.6, 2.4, 84, 227, 26, z))); }
      s.push(...P("metal", block(22, 14, 560, 168, -158, -740, 2)), ...P("stripe", block(7.6, 100, 20, 227.4, 80, -1052), block(7.6, 96, 20, 227.4, -30, -1052)), ...P("plate", block(60, 12, 520, 110, 212, -700, 3)), ...P("hot", block(2, 40, 3, 219, 40, -1086)));
      void q; return [...o, ...s, ...mx(s)]; };

    void my; void chamfer; void sidePlate;
    return { notes: { hall: HALL, gate: GATE, dock: DOCK }, parts: [["junction", "The hall where the way parts", junction], ["frame", "The gate's frame and the passage", frame], ["leaf", "Gate: a leaf", leaf], ["bolt", "Gate: a bolt with its lamp's housing", bolt], ["guide", "Gate: the bolt's guide", guide], ["bay", "Hangar: a bay", bay], ["front", "Hangar: the wall you come through", front], ["stern", "Hangar: the wall round the doors", stern], ["door", "Hangar: a door", door], ["cradle", "Cradle", cradle], ["gantry", "Crane bridge", gantry], ["arm", "Fuel arm", arm], ["pod", "Outside", pod]].map(([id, label, make]) => ({ id, label, make })) };
  },
};
