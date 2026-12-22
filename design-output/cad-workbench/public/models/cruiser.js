// cruiser.js — the fleet's heavy escort, 470 m, seen from the side most of the time. The tuning
// fork at its plainest: two spars run from the bow block to the drive block, the space sees
// through between them, and in that window hangs the lit reactor. Around it, bow to stern:
//   bow       a tall split prow, the upper jaw longer; the bridge stands on it, swept back
//   window    upper and lower spar, the reactor on four pylons
//   stern     radiators in the flanks, a keel swept back below, three drives one over the other
// The frigate is long and flat with its bridge aft; this one is tall, bridge ahead, keel aft.
// One unit is one metre in the game (scale 1); origin in the middle of the hull, nose to −z.
// Whatever lies on a face stands at least 0.6 m proud of it: it is seen from up to 1500 m.
import { FLEET, kit } from "./fleetlib.js";

export const model = {
  name: "Fleet: cruiser", units: "m", game: { scale: 1, tolerance: 0.25, angular: 26, wear: { panel: 11, windows: 3.2, edge: 0.6, grime: 0.6 } },
  params: [
    { id: "tower", label: "Bridge: height over the deck", group: "Hull", min: 24, max: 60, step: 1, def: 42, unit: "m" },
    { id: "keel", label: "Keel depth", group: "Hull", min: 20, max: 60, step: 1, def: 44, unit: "m" },
  ],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, cyl, tube, along, ngon, chamfer, engine, mx, greeble, sidePlate, solid, hull, faceOf, slab } = K;
    const X = [1, 0, 0], Y = [0, 1, 0], nY = [0, -1, 0], Z = [0, 0, 1];
    const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    // One section for every piece of hull: deck, shoulder, belt, lower slope, bottom.
    // Points from the deck's right edge down the right side and round; faces: 0 shoulder, 1 belt, 2 lower slope, 3 bottom, 4 5 6 the left side, 7 deck.
    const S = ([z, wt, w, wb, yt, y1, y2, yb]) => ({ z, pts: [[wt, yt], [w, y1], [w, y2], [wb, yb], [-wb, yb], [-w, y2], [-w, y1], [-wt, yt]] });
    const UPJAW = [[-236, 1.2, 2.6, 2.2, 13, 11, 8.6, 7.6], [-176, 8, 15.5, 13, 31, 20, 8, 5], [-112, 13, 25, 22, 45, 26, 8, 5], [-52, 14, 26.6, 23.4, 48, 28, 8, 5]].map(S);
    const LOWJAW = [[-202, 2.2, 2.8, 1.2, -9.4, -10.4, -12, -14], [-150, 13, 17, 9, -5, -8, -17, -28], [-112, 20, 24, 13, -5, -8, -22, -37], [-52, 23, 27, 14, -5, -8, -25, -42]].map(S);
    const SPAR = [[-53, 13, 22, 17, 47, 39, 33.5, 27], [78, 13, 22, 17, 47, 39, 33.5, 27]].map(S), LOWSPAR = [[-53, 15, 20, 12, -25, -29, -33.5, -40], [78, 15, 20, 12, -25, -29, -33.5, -40]].map(S);
    const STERN = [[76, 13, 25, 19, 48, 33, -25, -42], [98, 17, 33, 23, 56, 34, -26, -49], [182, 17, 33, 23, 56, 34, -26, -49], [208, 13, 26, 18, 48, 30, -22, -42]].map(S);
    const mid = (Q, k) => [0, Q[k].pts.reduce((a, v) => a + v[1], 0) / 8, (Q[k].z + Q[k + 1].z) / 2];
    /** A plate on both sides of a piece of hull; only the right one is made here, mx() makes the other. */
    const on = (Q, k, i, uv, h = 1.4, bev = 0.5) => slab(faceOf(Q, k, i), uv, h, { from: mid(Q, k), bev, sink: 0.8 });

    /** A flak battery: barbette, low house, two pairs of barrels raised outwards. up 1 / −1. */
    const battery = (x, y, z, up) => {
      const o = [...P("metal", solid([[y - 9 * up, 5.4], [y - 3 * up, 6.4], [y + 1.4 * up, 6.0]].map(([h, r]) => ngon(8, r).map(([a, b]) => [x + a, h, z + b]))))];
      o.push(...P("paint", solid([[y + 1.4 * up, 4.8, 5.6], [y + 4.4 * up, 4.4, 5.0], [y + 6.2 * up, 2.6, 3.4]].map(([h, a, b]) => [[x + a, h, z - b], [x + a, h, z + b], [x - a, h, z + b], [x - a, h, z - b]]))), ...P("plate", block(5.4, 1.6, 8.4, x - 1.4, y + 6.4 * up, z, 0.4)));
      for (const q of [-2.6, 2.6]) o.push(...P("metal", ...[-0.8, 0.8].map((d) => cyl(0.5, 14, [x + 2, y + 3.8 * up, z + q + d], [0.86, 0.5 * up, 0]))), ...P("dark", cyl(1.7, 3.4, [x + 2.6, y + 4.1 * up, z + q], [0.86, 0.5 * up, 0])));
      return o;
    };
    // where they stand: on the shoulders of bow, spars and stern (right side; the left mirrors it)
    const GUNS = [[15.5, 35, -132, 1], [16.5, 43.9, 22, 1], [25, 45.3, 122, 1], [15, -37.4, 22, -1]];

    const body = () => {
      const o = [], s = []; // s: the right side, mirrored at the end
      // ── the bow: two jaws, closed behind, the spine of the ship between them ──
      o.push(...P("paint", hull(UPJAW), hull(LOWJAW)), ...P("paint", block(40, 12, 66, 0, 0, -85)));
      o.push(...P("dark", block(18, 11.4, 66, 0, 0, -148)), ...P("metal", tube(3.0, 1.8, 74, [0, 0, -118], [0, 0, -1]), ...seq(4, (i) => along(ngon(8, 4.4), -188 + i * 14, -184 + i * 14))), ...P("hot", cyl(1.75, 0.6, [0, 0, -189.6], [0, 0, -1])));
      s.push(...P("glow", block(1.2, 2.4, 56, 9.2, 0, -146), block(1.4, 2.6, 46, 20.2, 0, -84)));
      s.push(...P("metal", ...seq(6, (i) => block(2.2, 9.4, 2.2, 9.2, 0, -174 + i * 11))));
      // armour: long plates down the slopes, the squadron's stripe behind the prow
      s.push(...P("plate", on(UPJAW, 0, 0, [0.08, 0.92, 0.1, 0.97]), on(UPJAW, 1, 0, [0.07, 0.93, 0.02, 0.33]), on(UPJAW, 1, 0, [0.07, 0.93, 0.52, 0.97]), on(UPJAW, 2, 0, [0.07, 0.93, 0.03, 0.5]), on(UPJAW, 2, 0, [0.07, 0.93, 0.54, 0.97])));
      s.push(...P("stripe", on(UPJAW, 1, 0, [0.05, 0.95, 0.36, 0.49], 1.9), on(LOWJAW, 1, 2, [0.05, 0.95, 0.36, 0.56], 1.9)));
      s.push(...P("plate", on(LOWJAW, 0, 2, [0.08, 0.92, 0.12, 0.96]), on(LOWJAW, 1, 2, [0.07, 0.93, 0.02, 0.32]), on(LOWJAW, 1, 2, [0.07, 0.93, 0.6, 0.97]), on(LOWJAW, 2, 2, [0.07, 0.93, 0.03, 0.48]), on(LOWJAW, 2, 2, [0.07, 0.93, 0.52, 0.97])));
      // belt: launch ports in a row
      s.push(...P("plate", on(UPJAW, 2, 1, [0.12, 0.88, 0.04, 0.96], 1.2)), ...P("dark", ...seq(5, (i) => block(1.2, 6, 5.4, 29.0, 18, -103 + i * 10.4))), ...P("metal", ...seq(5, (i) => block(1.2, 1, 6.6, 29.4, 22, -103 + i * 10.4))));
      // ── the spars: the upper carries the deck machinery, the lower the conduits ──
      o.push(...P("paint", hull(SPAR), hull(LOWSPAR)));
      s.push(...P("plate", ...seq(4, (i) => on(SPAR, 0, 0, [0.1, 0.9, 0.03 + i * 0.236, 0.245 + i * 0.236])), ...seq(4, (i) => on(LOWSPAR, 0, 2, [0.1, 0.9, 0.03 + i * 0.236, 0.245 + i * 0.236]))));
      s.push(...P("glow", block(1.0, 1.6, 96, 22.2, 36.2, 12), block(1.0, 1.4, 96, 20.2, -31.2, 12)), ...P("metal", ...seq(8, (i) => block(2.4, 5.4, 2.6, 22.4, 36.2, -37 + i * 14)), cyl(1.5, 134, [11, 26.4, -56], Z), cyl(1.1, 134, [7, 26.6, -56], Z), cyl(1.5, 134, [9, -24.6, -56], Z)));
      o.push(...greeble(92, 20, 90, { at: [0, 47, 26], u: X, v: Z, n: Y, size: 7, height: 4, density: 0.72, lights: 0.25 }), ...greeble(93, 18, 100, { at: [0, -40, 20], u: X, v: Z, n: nY, size: 8, height: 4, density: 0.7, lights: 0.25 }));
      // ── the reactor in the window: a lantern in a cage ──
      const turn = (ps, n = 12) => solid(ps.map(([z, r]) => ngon(n, r).map(([a, b]) => [a, b, z])));
      o.push(...P("metal", turn([[-60, 5], [-44, 5], [-36, 9.6], [-23, 12.4]]), turn([[37, 12.4], [50, 9.6], [58, 5], [82, 5]])), ...P("glow", turn([[-24, 10], [38, 10]])));
      for (const z of [-23, -8, 7, 22, 37]) o.push(...P(z === 7 ? "stripe" : "paint", turn([[z - 2.2, 13.4], [z + 2.2, 13.4]])));
      o.push(...P("metal", ...seq(8, (i) => { const a = ((i + 0.5) / 8) * 2 * Math.PI; return cyl(0.9, 62, [Math.cos(a) * 11.8, Math.sin(a) * 11.8, -24], Z); })));
      // its pylons
      const pylon = (z, up) => P("paint", solid([[10 * up, 3.4, 2.6], [29 * up, 7.5, 5]].map(([y, d, w]) => [[w, y, z - d], [w, y, z + d], [-w, y, z + d], [-w, y, z - d]])));
      for (const z of [-23, 37]) o.push(...pylon(z, 1), ...pylon(z, -1));
      // ── the drive block ──
      o.push(...P("paint", hull(STERN)));
      s.push(...P("plate", on(STERN, 1, 0, [0.08, 0.92, 0.02, 0.3]), on(STERN, 1, 0, [0.08, 0.92, 0.45, 0.68]), on(STERN, 1, 0, [0.08, 0.92, 0.71, 0.98]), on(STERN, 1, 2, [0.08, 0.92, 0.02, 0.3]), on(STERN, 1, 2, [0.08, 0.92, 0.45, 0.68]), on(STERN, 1, 2, [0.08, 0.92, 0.71, 0.98]), on(STERN, 0, 1, [0.06, 0.94, 0.12, 0.92]), on(STERN, 2, 0, [0.1, 0.9, 0.08, 0.92]), on(STERN, 2, 2, [0.1, 0.9, 0.08, 0.92])));
      s.push(...P("stripe", on(STERN, 1, 0, [0.06, 0.94, 0.33, 0.42], 1.9), on(STERN, 1, 2, [0.06, 0.94, 0.33, 0.42], 1.9)));
      // radiators in the flank: a frame, the fins, the heat behind them
      s.push(...P("dark", block(1.6, 46, 66, 33, 4, 139)), ...P("hot", block(1.6, 40, 60, 33.8, 4, 139)), ...P("metal", ...seq(12, (i) => block(4.6, 44, 1.7, 33.9, 4, 109.4 + i * 5.4))), ...P("plate", block(5.4, 3, 70, 34, 28, 139, 0.6), block(5.4, 3, 70, 34, -20, 139, 0.6), block(5.8, 3.4, 71, 34, 4, 139, 0.6), block(5.4, 51, 3, 34, 4, 105.4, 0.6), block(5.4, 51, 3, 34, 4, 172.6, 0.6)));
      o.push(...greeble(94, 24, 62, { at: [0, 56, 146], u: X, v: Z, n: Y, size: 8, height: 4.4, density: 0.7, lights: 0.25 }));
      // the keel, swept back
      const D = p.keel, blade = (z0, z1, t0, t1, y0, y1, q0, q1) => solid([[y0, z0, z1, t0], [y1, q0, q1, t1]].map(([y, a, b, t]) => [[0, y, a], [t, y, a + 10], [t, y, b - 5], [0, y, b], [-t, y, b - 5], [-t, y, a + 10]]));
      o.push(...P("paint", blade(104, 198, 7, 3.4, -46, -48 - D, 158, 214)));
      const kq = [[7, -46, 114], [7, -46, 193], [3.4, -48 - D, 209], [3.4, -48 - D, 168]];
      s.push(...P("plate", slab(kq, [0.1, 0.93, 0.16, 0.86], 1, { from: [0, -60, 160], bev: 0.4 })));
      o.push(...P("glow", block(8.4, 2.4, 36, 0, -47.5 - D, 188)), ...P("plate", block(6.0, 2.4, 42, 0, -49 - D, 188, 0.6)));
      // ── the bridge on the bow ──
      const y0 = 45, H = p.tower, top = y0 + H;
      const lay = (Q) => solid(Q.map(([y, z0, z1, w, c = 4]) => [[w - c, y, z0], [w, y, z0 + c * 1.6], [w, y, z1 - c], [w - c, y, z1], [-w + c, y, z1], [-w, y, z1 - c], [-w, y, z0 + c * 1.6], [-w + c, y, z0]]));
      o.push(...P("paint", lay([[y0, -122, -44, 13], [y0 + 11, -108, -46, 10.5]]), lay([[y0 + 10, -98, -52, 7.5, 3], [top - 14, -84, -48, 5.6, 2.5]]), lay([[top - 15, -92, -42, 14], [top - 10, -99, -40, 17], [top - 3, -97, -40, 16]])));
      o.push(...P("dark", lay([[top - 9, -98.6, -46, 17.4], [top - 4.6, -98.0, -46, 17]])), ...P("glow", ...seq(7, (i) => block(2.4, 2, 1.4, -9.6 + i * 3.2, top - 6.8, -98.6)), ...seq(6, (i) => block(1.4, 2, 3.4, 17.1, top - 6.8, -86 + i * 6.4)), ...seq(6, (i) => block(1.4, 2, 3.4, -17.1, top - 6.8, -86 + i * 6.4))));
      o.push(...P("plate", lay([[top - 3.2, -99, -39, 17], [top + 0.4, -95, -41, 15]]), lay([[y0 + 24, -93, -48.5, 8.2, 3], [y0 + 32 > top - 15 ? top - 15.2 : y0 + 32, -89.5, -47, 7.2, 3]])));
      // its mast: a fork again, raked, the beacon between its points; search arrays, whips
      for (const x of [-4.6, 4.6]) o.push(...P("paint", solid([[top, -72, -54, 1.2], [top + 24, -56, -48, 0.7]].map(([y, a, b, t]) => [[x + t, y, a], [x + t, y, b], [x - t, y, b], [x - t, y, a]]))));
      o.push(...P("hot", cyl(1.5, 9.2, [-4.6, top + 14, -57], X)), ...P("metal", cyl(0.5, 20, [10, top, -50], Y), cyl(0.4, 15, [-11, top, -46], Y), cyl(0.4, 12, [9, top, -84], Y)), ...P("plate", block(20, 5, 1.6, 0, top + 4.6, -80, 0.4)), ...P("metal", block(2, 4, 2, 0, top + 1.6, -79.4)));
      // ── guns ──
      for (const g of GUNS) s.push(...battery(...g));
      o.push(...s, ...mx(s));
      return o;
    };
    const DR = [[0, 33, 13], [0, 2, 15], [0, -29, 13]], SM = [[19.5, 17.5, 5.6], [19.5, -13.5, 5.6]];
    const drives = () => {
      const o = [...P("dark", along([[12, 44], [23, 28], [23, -20], [16, -38], [-16, -38], [-23, -20], [-23, 28], [-12, 44]], 206.4, 210.5))];
      for (const [x, y, r] of DR) o.push(...engine(x, y, r > 14 ? 238 : 234, r, 27, 14));
      for (const [x, y, r] of SM) for (const m of [1, -1]) o.push(...engine(x * m, y, 222, r, 13, 10));
      return o;
    };
    return {
      notes: {
        half: [33, 52, 222],
        solids: [ // the boxes a ship can fly around: [x0, x1, y0, y1, z0, z1]; the window (z −52…76, y −25…27) is open beside the reactor
          [-27, 27, -42, 48, -140, -52], [-16, 16, -28, 31, -220, -140], [-23, 23, 27, 48, -52, 76], [-21, 21, -41, -25, -52, 76], [-13.5, 13.5, -13.5, 13.5, -52, 76], [-34, 34, -49, 56, 76, 210], [-17, 17, 48, 45 + p.tower, -122, -42], [-7, 7, -48 - p.keel, -46, 110, 214],
        ],
        flak: GUNS.flatMap(([x, y, z, u]) => [1, -1].map((m) => [m * (x + 14), +(y + 10.8 * u).toFixed(1), z])),
        drives: [...DR.map(([x, y, r]) => ({ at: [x, y, r > 14 ? 238 : 234], r: +(r * 0.9).toFixed(2) })), ...SM.flatMap(([x, y, r]) => [1, -1].map((m) => ({ at: [x * m, y, 222], r: +(r * 0.9).toFixed(2) })))],
      },
      parts: [{ id: "body", label: "Hull", make: body }, { id: "drives", label: "Drives", make: drives }],
    };
  },
};
