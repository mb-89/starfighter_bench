// dread.js — the dreadnought: the fleet's tuning fork, kilometres of it. You fly between its
// prongs, so the model is an outer hull (seen from afar and past the canyon's edge) and a kit
// of modules the level lays along the way: canyon walls and floor, girders, the throat, the
// tunnel's ribs and doors. One unit here is one unit in the game. Forward (your way) is −z.
import { FLEET, kit } from "./fleetlib.js";
export const CANYON = { half: 66, floor: -40, rim: 74, mod: 120 }; // half width, floor, top of the walls, module length
export const TUNNEL = { w: 58, h: 38, mod: 60 };
export const model = {
  name: "Fleet: dreadnought (hull and kit)", units: "m", game: { scale: 1, tolerance: 0.15, wear: { panel: 9, windows: 1.5, edge: 0.28, grime: 0.55, relief: 0.6 } },
  params: [
    { id: "prong", label: "Prong length (the canyon)", group: "Hull", min: 600, max: 3000, step: 20, def: 1440 },
    { id: "body", label: "Body length behind the throat", group: "Hull", min: 800, max: 4000, step: 20, def: 2300 },
  ],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, cyl, tube, loft, section, sidePlate, topPlate, chamfer, engine, mx, my, greeble, ngon, along, poly, rng, turned } = K;
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nX = [-1, 0, 0], nY = [0, -1, 0];
    const C = CANYON, L = C.mod, T = TUNNEL;
    // ── the outer hull. z = 0 at the prong tips, the way in runs to −z ──
    const hull = () => {
      const o = [], pl = p.prong, xi = C.half + 4;
      const side = [];
      // a prong: tall blade, its inner face straight (the canyon's side), its outer face armoured and stepped
      const sec = (xo, yt, yb, c) => [[xi, yb], [xo - c, yb], [xo, yb + c * 1.6], [xo, yt - c * 1.6], [xo - c * 1.4, yt], [xi, yt]];
      side.push(...P("paint", loft([{ z: -pl - 60, pts: sec(330, 110, -150, 46) }, { z: -pl * 0.55, pts: sec(270, 96, -120, 40) }, { z: -pl * 0.16, pts: sec(170, 78, -76, 26) }, { z: 60, pts: sec(xi + 14, 40, -30, 4) }])));
      side.push(...P("plate",
        chamfer(topPlate([[xi + 8, -40], [150, -pl * 0.18], [232, -pl * 0.55], [272, -pl], [150, -pl], [xi + 8, -pl * 0.4]], 9, 96), 2),
        ...[0, 1, 2, 3, 4, 5].map((i) => { const z = -pl * (0.22 + i * 0.135), x = 184 + i * 26; return chamfer(block(16, 84 + i * 13, pl * 0.118, x, -10 - i * 4, z), 3); })));
      side.push(...P("stripe", ...[0, 1].map((i) => block(18, 70 + i * 40, 26, 200 + i * 78, -12, -pl * (0.31 + i * 0.4)))));
      side.push(...greeble(61, pl * 0.8, 46, { at: [234, -84, -pl * 0.55], u: Z, v: Y, n: X, size: 26, height: 30, density: 0.8, lights: 0.5 }));
      side.push(...greeble(62, 60, pl * 0.7, { at: [xi + 60, 101, -pl * 0.62], u: X, v: Z, n: Y, size: 20, height: 13, density: 0.8, lights: 0.35 }));
      side.push(...P("metal", cyl(5, pl * 0.75, [214, 52, -pl * 0.95], Z), cyl(3.4, pl * 0.6, [205, 66, -pl * 0.95], Z)));
      // towers on the prongs' roots
      for (let i = 0; i < 3; i++) { const z = -pl * (0.62 + i * 0.13), h = 60 + i * 44; side.push(...P("paint", chamfer(block(34, h, 46, 190, 96 + h / 2, z), 4), chamfer(block(24, h * 0.4, 32, 190, 96 + h * 1.18, z), 3)), ...P("plate", block(37, h * 0.3, 40, 190, 96 + h * 0.66, z)), ...P("glow", block(25, 2.4, 33, 190, 96 + h * 1.12, z)), ...P("metal", cyl(1.6, h * 0.9, [182, 96 + h * 1.3, z], Y), cyl(1, h * 0.6, [198, 96 + h * 1.3, z + 8], Y))); }
      o.push(...side, ...mx(side));
      // the body behind the throat: shoulders, spine, a dorsal ridge of towers, the stern
      const z0 = -pl - 40, zb = z0 - p.body, bs = (w, t, b, c) => [[w, b + c], [w, t - c], [w - c * 1.5, t], [-w + c * 1.5, t], [-w, t - c], [-w, b + c], [-w + c * 1.5, b], [w - c * 1.5, b]];
      o.push(...P("paint", loft([{ z: zb, pts: bs(230, 120, -140, 40) }, { z: zb + p.body * 0.3, pts: bs(330, 165, -190, 60) }, { z: z0 - 300, pts: bs(372, 160, -190, 60) }, { z: z0 + 30, pts: bs(330, 112, -152, 46) }]).cut(block(2 * T.w + 24, 2 * T.h + 30, p.body * 2 + 400, 0, 0, z0 - p.body / 2))));
      o.push(...P("plate", chamfer(topPlate([[-120, z0 - 30], [120, z0 - 30], [190, z0 - 500], [150, zb + 200], [-150, zb + 200], [-190, z0 - 500]], 14, 168), 4)));
      o.push(...greeble(71, 200, p.body * 0.7, { at: [0, 176, z0 - p.body * 0.48], u: X, v: Z, n: Y, size: 46, height: 40, density: 0.78, lights: 0.5 }));
      const sb = [...greeble(72, p.body * 0.7, 110, { at: [348, -20, z0 - p.body * 0.45], u: Z, v: Y, n: X, size: 40, height: 26, density: 0.8, lights: 0.5 }), ...P("plate", chamfer(topPlate([[320, z0 - 160], [520, z0 - 620], [560, z0 - 1100], [330, z0 - 900]], 22, -20), 5)), ...P("stripe", topPlate([[430, z0 - 440], [470, z0 - 530], [500, z0 - 1000], [455, z0 - 970]], 25, -20)), ...P("glow", block(4, 3, 420, 546, -20, z0 - 860))];
      o.push(...sb, ...mx(sb));
      // the citadel over the throat
      o.push(...P("paint", chamfer(block(150, 120, 120, 0, 190, z0 - 90), 12), chamfer(block(96, 90, 80, 0, 290, z0 - 100), 10)), ...P("plate", chamfer(block(170, 26, 134, 0, 236, z0 - 90), 6), chamfer(block(120, 18, 90, 0, 340, z0 - 100), 5)), ...P("glow", block(130, 4, 122, 0, 216, z0 - 90), block(98, 3, 82, 0, 322, z0 - 100)), ...P("metal", cyl(3, 170, [30, 340, z0 - 100], Y), cyl(2, 110, [-30, 340, z0 - 90], Y), cyl(1.6, 80, [0, 340, z0 - 110], Y)));
      return o;
    };
    // ── canyon wall modules (right side; x grows into the wall; the level mirrors them) ──
    const wall = (seed, kind) => {
      const o = [], x = C.half, h = C.rim - C.floor, ym = (C.rim + C.floor) / 2, r = rng(seed);
      o.push(...P("paint", block(8, h, L, x + 7, ym, 0)));
      // buttresses frame the module; armour above, machinery below
      for (const z of [-L / 2, L / 2]) o.push(...P("paint", sidePlateX([[C.floor, x - 7], [C.floor + 26, x - 4], [C.rim - 24, x + 1], [C.rim + 5, x - 5], [C.rim + 5, x + 10], [C.floor, x + 10]], 9, z)));
      o.push(...P("plate", chamfer(block(5, 34, L * 0.42, x + 1.6, C.rim - 22, -L * 0.23), 1.2), chamfer(block(5, 26, L * 0.36, x + 1.6, C.rim - 26, L * 0.24), 1.2)));
      o.push(...P("metal", cyl(1.7, L, [x - 0.4, C.floor + 34, -L / 2], Z), cyl(1.1, L, [x + 0.2, C.floor + 38, -L / 2], Z), cyl(0.8, L, [x + 0.4, C.floor + 31, -L / 2], Z)));
      o.push(...P("glow", block(1, 0.9, L * 0.8, x + 2.2, C.floor + 42, 0)));
      o.push(...greeble(seed, L * 0.86, 27, { at: [x + 3, C.floor + 16, 0], u: Z, v: Y, n: nX, size: 7.5, height: 6, density: 0.88, lights: 0.3 }));
      if (kind === 0) { // a hangar mouth, lit from inside
        o.push(...P("dark", block(3, 22, 44, x + 2.6, 20, 6)), ...P("plate", chamfer(block(6, 4, 52, x + 1, 33.5, 6), 0.8), chamfer(block(6, 4, 52, x + 1, 7, 6), 0.8), block(5, 23, 4, x + 1, 20, -18), block(5, 23, 4, x + 1, 20, 30)), ...P("glow", ...[0, 1, 2, 3].map((i) => block(1.2, 14, 1, x + 1, 20, -10 + i * 11))), ...P("stripe", ...[0, 1, 2, 3, 4].map((i) => block(1, 1.6, 5, x - 2.3, 33.5, -14 + i * 10))));
      } else if (kind === 1) { // tanks under straps
        for (let i = 0; i < 4; i++) { const z = -34 + i * 23; o.push(...P(i === 2 ? "stripe" : "plate", chamfer(cyl(8.4, 26, [x + 3, 6, z], Y), 2)), ...P("metal", cyl(8.9, 1.6, [x + 3, 11, z], Y), cyl(8.9, 1.6, [x + 3, 25, z], Y), cyl(1, 14, [x - 1, 30, z], Y))); }
      } else { // a deep machinery bay behind ribs
        o.push(...greeble(seed + 5, L * 0.8, 30, { at: [x + 2.5, 20, 0], u: Z, v: Y, n: nX, size: 9, height: 7, density: 0.9, lights: 0.4 }));
        for (let i = 0; i < 6; i++) o.push(...P("paint", block(9, 33, 3, x - 0.5, 20, -44 + i * 17.6)));
      }
      for (let i = 0; i < 3; i++) o.push(...P("metal", cyl(0.35, 8 + r() * 16, [x + 4, C.rim, -40 + r() * 80], Y)));
      return o;
    };
    // plate with an outline in (y, x) and thickness along z
    function sidePlateX(pts, t, z) { return poly(pts.map(([y, x]) => [x, y])).sketchOnPlane("XY", z - t / 2).extrude(t); }
    const floor = (seed, kind) => {
      const o = [], w = C.half * 2, y = C.floor;
      o.push(...P("paint", block(w + 10, 8, L, 0, y - 5, 0)));
      o.push(...P("dark", block(18, 1, L, 0, y - 0.6, 0)), ...P("glow", block(0.9, 0.5, L * 0.9, 7.2, y - 0.1, 0), block(0.9, 0.5, L * 0.9, -7.2, y - 0.1, 0)));
      const s = [...greeble(seed, 40, L * 0.92, { at: [33, y - 1, 0], u: X, v: Z, n: Y, size: 8, height: kind ? 6 : 4, density: 0.8, lights: 0.22 }), ...P("metal", cyl(1.2, L, [12, y + 0.4, -L / 2], Z), cyl(0.7, L, [14.6, y + 0.2, -L / 2], Z))];
      o.push(...s, ...mx(greeble(seed + 1, 40, L * 0.92, { at: [33, y - 1, 0], u: X, v: Z, n: Y, size: 8, height: kind ? 5 : 6, density: 0.8, lights: 0.22 })), ...P("metal", cyl(1.2, L, [-12, y + 0.4, -L / 2], Z)));
      o.push(...P("plate", chamfer(block(22, 3, 5, 0, y + 0.4, -L / 2 + 6), 0.6), chamfer(block(22, 3, 5, 0, y + 0.4, L / 2 - 20), 0.6)));
      if (kind) o.push(...P("stripe", topPlate([[-6, 20], [0, 10], [6, 20], [6, 25], [0, 15], [-6, 25]], 0.6, y + 0.2), topPlate([[-6, 32], [0, 22], [6, 32], [6, 37], [0, 27], [-6, 37]], 0.6, y + 0.2)));
      return o;
    };
    // a girder across the canyon: a box truss with armour in the middle (origin on its axis)
    const girder = () => {
      const w = C.half * 2 + 6, o = [], r = 4.6;
      for (const [y, z] of [[r, r], [r, -r], [-r, r], [-r, -r]]) o.push(...P("paint", block(w, 1.7, 1.7, 0, y, z)));
      for (let i = 0; i < 12; i++) { const x = -w / 2 + (i + 0.5) * (w / 12), a = i % 2 ? 1 : -1; for (const z of [r, -r]) o.push(...P("metal", cyl(0.55, 13.6, [x - 4.9 * a, -r, z], [9.6 * a, 9.2, 0]))); for (const y of [r, -r]) o.push(...P("metal", cyl(0.5, 13.6, [x - 4.9 * a, y, -r], [9.6 * a, 0, 9.2]))); }
      for (const x of [-34, 0, 34]) o.push(...P("plate", chamfer(block(15, 12.5, 12.5, x, 0, 0), 1.6)), ...P("glow", block(9, 0.8, 13, x, 0, 0)), ...P("stripe", block(1.6, 12.9, 12.9, x + 5.5, 0, 0)));
      for (const x of [-w / 2 + 3, w / 2 - 3]) o.push(...P("paint", chamfer(block(9, 18, 18, x, 0, 0), 2)));
      o.push(...P("metal", cyl(1, w, [-w / 2, 0, 0], X)));
      return o;
    };
    // the throat: the wall at the canyon's end, armour closing on a round blast plate
    const throat = () => {
      const o = [], w = C.half + 8, h0 = C.floor - 4, h1 = C.rim + 40, hole = cyl(33, 60, [0, 0, -30], Z);
      o.push(...P("paint", block(2 * w, h1 - h0, 16, 0, (h0 + h1) / 2, -8).cut(hole)));
      for (let i = 0; i < 10; i++) { const a = i * 36; o.push(...turned([...P(i % 5 === 0 ? "stripe" : "plate", chamfer(block(17, 13, 6, 0, 42.5, 2), 1.6)), ...P("metal", block(3, 9, 9, 9.6, 39, 3))], a, [0, 0, 0], Z)); }
      o.push(...P("metal", cyl(36.5, 5, [0, 0, 0], Z).cut(cyl(33, 20, [0, 0, -8], Z))));
      const g = (at, W, D, s) => greeble(s, W, D, { at, u: X, v: Y, n: Z, size: 9, height: 7, density: 0.86, lights: 0.4 });
      o.push(...g([0, 86, 0], 130, 44, 81), ...g([58, 0, 0], 18, 70, 82), ...g([-58, 0, 0], 18, 70, 83));
      o.push(...P("glow", block(100, 1.4, 2, 0, 60.5, 1), block(1.4, 60, 2, 50, 8, 1), block(1.4, 60, 2, -50, 8, 1)));
      return o;
    };
    // the plate you break through with every bit of power in the shields
    const plug = () => { const o = [...P("paint", cyl(33.4, 5, [0, 0, -7], Z))];
      for (let i = 0; i < 6; i++) o.push(...turned([...P("plate", chamfer(poly([[2.5, 5], [-2.5, 5], [-13, 29], [13, 29]]).sketchOnPlane("XY", -2).extrude(3.4), 0.8)), ...P("glow", block(0.8, 24, 1, 15.4, 18, -1.4).rotate(-30, [15.4, 18, 0], Z))], i * 60, [0, 0, 0], Z));
      o.push(...P("metal", chamfer(cyl(6, 5, [0, 0, -2], Z), 1)), ...P("hot", cyl(2.6, 0.6, [0, 0, 3], Z))); return o; };
    // ── the tunnel: eight-sided, a rib every module ──
    const oct = (w, h, c) => [[w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c], [-w + c, -h], [w - c, -h]];
    const rib = (seed, kind) => {
      const o = [], M = T.mod, w = T.w, h = T.h, c = 17;
      o.push(...P("paint", along(oct(w + 7, h + 7, c + 3), -M / 2, M / 2).cut(along(oct(w + 1.5, h + 1.5, c), -M, M))));
      o.push(...P("paint", along(oct(w + 5, h + 5, c + 2), -3.4, 3.4).cut(along(oct(w - 5, h - 5, c - 1), -9, 9))), ...P("plate", along(oct(w + 4, h + 4, c + 1), -1.4, 1.4).cut(along(oct(w - 6.6, h - 6.6, c - 1.6), -9, 9))));
      const s = [
        ...P("glow", block(0.8, 1.2, M * 0.78, w - 0.2, 7, 0), block(0.8, 1.2, M * 0.78, w - 0.2, -7, 0)),
        ...P("metal", cyl(1.6, M, [w - 2.4, 13, -M / 2], Z), cyl(1.0, M, [w - 1.6, -12.6, -M / 2], Z), cyl(0.7, M, [w - 1.4, 16.6, -M / 2], Z)),
        ...greeble(seed, M * 0.8, 11, { at: [w + 1.5, 0, 0], u: Z, v: Y, n: nX, size: 5, height: 3.6, density: 0.85, lights: 0.2 }),
        ...greeble(seed + 3, 30, M * 0.8, { at: [20, -h - 1, 0], u: X, v: Z, n: Y, size: 6, height: kind ? 5 : 3.4, density: 0.8, lights: 0.25 }),
        ...greeble(seed + 4, 30, M * 0.8, { at: [20, h + 1, 0], u: X, v: Z, n: nY, size: 6, height: kind ? 6 : 4, density: 0.8, lights: 0.12 }),
      ];
      o.push(...s, ...mx(s));
      if (kind) { const f = [...P("plate", ...[-18, 0, 18].map((z) => chamfer(block(5, 15, 13, w + 1, 0, z), 1)))]; o.push(...f, ...mx(f)); }
      return o;
    };
    // half a blast door: covers from its edge (y = 0) down; the level turns and places it
    const door = () => {
      const o = [], W = T.w * 2 + 6, h = 74;
      o.push(...P("paint", chamfer(block(W, h, 7, 0, -h / 2, 0), 1.4)), ...P("plate", ...[-42, -14, 14, 42].map((x) => chamfer(block(24, 22, 9.5, x, -15.5, 0), 1.6)), ...[-42, -14, 14, 42].map((x) => chamfer(block(24, 26, 9.5, x, -43, 0), 1.6))));
      o.push(...P("stripe", ...Array.from({ length: 11 }, (_, i) => block(5.2, 2.2, 10, -52 + i * 10.4, -1.3, 0))), ...P("metal", block(W, 1, 11, 0, -2.9, 0), ...[-28, 0, 28].map((x) => block(3, 60, 10.4, x, -32, 0))), ...P("glow", block(W * 0.9, 0.7, 10.6, 0, -28.8, 0)));
      return o;
    };
    // one heavy beam across the tunnel (origin at its middle, along x)
    const beam = () => [...P("paint", chamfer(block(T.w * 2 + 8, 9, 9, 0, 0, 0), 1.6)), ...P("plate", ...[-36, -12, 12, 36].map((x) => chamfer(block(18, 10.6, 10.6, x, 0, 0), 1.2))), ...P("stripe", ...[-24, 0, 24].map((x) => block(3, 9.6, 9.6, x, 0, 0))), ...P("metal", cyl(1.1, T.w * 2, [-T.w, 6, 0], X), cyl(1.1, T.w * 2, [-T.w, -6, 2], X)), ...P("glow", block(T.w * 1.8, 0.7, 9.4, 0, 0, 0))];
    // the stern: engine bells round the way out
    const stern = () => { const o = [...P("paint", block(470, 250, 60, 0, -10, 0).cut(block(2 * T.w + 6, 2 * T.h + 6, 200, 0, 0, 0))), ...P("plate", block(490, 24, 74, 0, 112, 0), block(490, 24, 74, 0, -132, 0))];
      const e = (x, y, r) => turned(engine(0, 0, 0, r, r * 1.6, 12), 180, [0, 0, 0], Y).map((q) => ({ ...q, shape: q.shape.translate(x, y, -30 - r * 0.6) }));
      for (const [x, y, r] of [[140, 30, 52], [-140, 30, 52], [150, -80, 34], [-150, -80, 34], [0, -92, 30], [0, 82, 24]]) o.push(...e(x, y, r)); return o; };
    return {
      notes: { canyon: C, tunnel: T, prong: p.prong, body: p.body },
      parts: [
        { id: "hull", label: "Outer hull", make: hull },
        { id: "wallA", label: "Wall: hangar", make: () => wall(101, 0) }, { id: "wallB", label: "Wall: tanks", make: () => wall(102, 1) }, { id: "wallC", label: "Wall: machinery", make: () => wall(103, 2) },
        { id: "floorA", label: "Floor A", make: () => floor(111, 0) }, { id: "floorB", label: "Floor B", make: () => floor(113, 1) },
        { id: "girder", label: "Girder", make: girder }, { id: "throat", label: "Throat", make: throat }, { id: "plug", label: "Throat plate", make: plug },
        { id: "ribA", label: "Tunnel A", make: () => rib(121, 0) }, { id: "ribB", label: "Tunnel B", make: () => rib(131, 1) },
        { id: "door", label: "Blast door half", make: door }, { id: "beam", label: "Beam", make: beam }, { id: "stern", label: "Stern", make: stern },
      ] };
  },
};
