// frigate.js — a ship of the line: the tuning fork at 480 m. Two prongs, the upper longer,
// hold a spinal emitter; behind them an armoured hull with a machinery trench down each
// flank, a bridge tower aft, a keel, five engines, and stations for eight turrets.
import { FLEET, kit } from "./fleetlib.js";

/** The hull as pieces, so wreck.js can break the same ship. */
export function frigate(R, p) {
  const K = kit(R), { P, block, cyl, tube, loft, section, sidePlate, topPlate, chamfer, engine, mx, greeble, ngon, along } = K;
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nX = [-1, 0, 0], nY = [0, -1, 0];
  const w = p.beam / 2, out = [];
  // the body: two armour decks with a recessed trench between them all along the flank
  const top = loft([{ z: -78, pts: section(w * 0.5, w * 0.62, 10, 3, 17) }, { z: -20, pts: section(w * 0.74, w * 1.0, 12, 4, 18) }, { z: 130, pts: section(w * 0.78, w * 1.06, 13, 4, 18.5) }, { z: 212, pts: section(w * 0.62, w * 0.84, 11, 3, 17) }]);
  out.push(...P("paint", top, top.clone().mirror("XZ")));
  out.push(...P("dark", loft([{ z: -70, pts: section(w * 0.5, w * 0.5, 9, 1) }, { z: 0, pts: section(w * 0.8, w * 0.8, 10, 1) }, { z: 205, pts: section(w * 0.72, w * 0.72, 10, 1) }])));
  const flank = [
    ...greeble(31, 200, 15, { at: [w * 0.77, 0, 95], u: Z, v: Y, n: X, size: 7, height: 5, density: 0.86, lights: 0.35 }),
    ...P("metal", cyl(1.4, 190, [w * 0.95, 5.4, 0], Z), cyl(1.0, 160, [w * 0.98, -5.2, 20], Z), cyl(0.8, 120, [w * 1.0, -3, 40], Z)),
    // armour plates laid along the shoulder, overlapping like scales
    ...Array.from({ length: 7 }, (_, i) => P(i === 4 ? "stripe" : "plate", chamfer(block(3.2, 15, 25, w * 0.985, 19, -4 + i * 27, 0), 0.7), chamfer(block(3.2, 13, 25, w * 0.985, -19, -4 + i * 27, 0), 0.7))).flat(),
    ...P("glow", ...[0, 1, 2].map((i) => block(1.2, 1, 17, w * 1.03, 11.3, 28 + i * 54))),
    // radiator fins aft
    ...P("metal", ...Array.from({ length: 9 }, (_, i) => block(11, 20, 1.1, w * 0.86, 0, 168 + i * 4.2))), ...P("heat", block(9, 13, 33, w * 0.78, 0, 185)),
  ];
  out.push(...flank, ...mx(flank));
  // prongs
  const prong = (s, len, rise) => [
    ...P("paint", loft([{ z: -60, pts: section(w * 0.5, w * 0.66, 9, 2.5, 16 * s) }, { z: -60 - len * 0.5, pts: section(w * 0.34, w * 0.48, 7, 2, (16 + rise * 0.5) * s) }, { z: -60 - len, pts: section(1.6, 2.4, 2.2, 0.6, (16 + rise) * s) }])),
    ...P("plate", sidePlate([[-64, 22 * s], [-60 - len * 0.5, (22 + rise * 0.55) * s], [-60 - len * 0.93, (19 + rise * 1.0) * s], [-60 - len * 0.5, (13.6 + rise * 0.5) * s], [-70, 13 * s]], w * 1.12)),
    ...P("stripe", sidePlate([[-88, 23.4 * s], [-100, 24 * s], [-94, 12.8 * s], [-82, 12.4 * s]], w * 1.2)),
    ...P("glow", block(w * 0.4, 0.8, len * 0.62, 0, (8.6 + rise * 0.28) * s, -60 - len * 0.36)),
    ...greeble(s > 0 ? 41 : 42, w * 0.5, len * 0.42, { at: [0, 25.5 * s + rise * 0.2 * s, -60 - len * 0.22], u: X, v: Z, n: s > 0 ? Y : nY, size: 5, height: 3.4, density: 0.8, lights: 0.2 }),
  ];
  out.push(...prong(1, p.fork, 9), ...prong(-1, p.fork * 0.72, 6));
  // the spinal emitter in the gap
  out.push(...P("metal", tube(3.2, 1.9, 74, [0, 0, -66], [0, 0, -1])), ...P("dark", ...[0, 1, 2, 3, 4].map((i) => along(ngon(8, 5.2), -80 - i * 12, -76 - i * 12))), ...P("hot", cyl(1.8, 1, [0, 0, -138], [0, 0, -1]), cyl(3.35, 1.2, [0, 0, -128], [0, 0, -1])));
  // bridge tower, set back, stepping up
  out.push(
    ...P("paint", loft([{ z: 96, pts: section(8, 12, 9, 2, 38) }, { z: 116, pts: section(8, 12, 12, 3, 41) }, { z: 164, pts: section(8, 12, 12, 3, 41) }, { z: 184, pts: section(6, 9, 7, 2, 36) }]), chamfer(block(27, 8, 20, 0, 56, 134), 1.6)),
    ...P("plate", chamfer(block(30, 3.4, 23, 0, 60.4, 134), 1), block(20, 12, 28, 0, 44, 140), chamfer(sidePlate([[122, 62], [150, 62], [160, 82], [150, 82]], 1.6), 0.3)),
    ...P("dark", block(27.6, 2.6, 0.8, 0, 56.6, 123.6)), ...P("glow", ...Array.from({ length: 9 }, (_, i) => block(2.1, 1.3, 0.8, -11.2 + i * 2.8, 56.7, 123.2)), block(28.2, 0.8, 9, 0, 53.4, 134)),
    ...P("metal", cyl(0.5, 30, [8, 60, 140], Y), cyl(0.35, 21, [-9, 60, 130], Y), cyl(0.3, 16, [-6, 60, 142], Y), block(9, 0.8, 0.8, 8, 80, 140)),
    ...greeble(51, 19, 70, { at: [0, 31.4, 60], u: X, v: Z, n: Y, size: 6, height: 4, density: 0.82, lights: 0.25 }), ...greeble(52, 22, 200, { at: [0, -30.6, 80], u: X, v: Z, n: nY, size: 8, height: 4.4, density: 0.7, lights: 0.2 }),
  );
  // keel
  out.push(...P("paint", chamfer(sidePlate([[60, -28], [170, -28], [150, -56], [112, -60], [96, -44]], 5), 1)), ...P("plate", sidePlate([[92, -32], [158, -32], [146, -51], [116, -55], [102, -43]], 6.4)), ...P("glow", sidePlate([[112, -56.5], [148, -52.5], [148, -53.7], [112, -57.7]], 6.6)));
  // engines
  out.push(...P("dark", block(w * 1.5, 40, 4, 0, 0, 212)), ...engine(0, 0, 232, 11, 24, 12));
  for (const [x, y] of [[0.52, 14], [0.52, -14], [-0.52, 14], [-0.52, -14]]) out.push(...engine(x * w * 1.15, y, 227, 7.5, 18, 10));
  return out;
}
export const FRIGATE_PARAMS = [
  { id: "beam", label: "Beam (width)", group: "Hull", min: 28, max: 90, step: 1, def: 50, unit: "m" },
  { id: "fork", label: "Upper prong length", group: "Hull", min: 80, max: 260, step: 2, def: 176, unit: "m" },
];
export const model = {
  name: "Fleet: frigate", units: "m", game: { scale: 0.36, tolerance: 0.1, wear: { panel: 6.5, windows: 2.3, edge: 0.34, grime: 0.6 } },
  params: FRIGATE_PARAMS, palette: () => FLEET,
  build(R, p) {
    const w = p.beam / 2;
    return {
      mounts: [[0, 30.5, -10, 1], [0, 31, 82, 1], [w * 0.5, 31, 40, 1], [-w * 0.5, 31, 40, 1], [w * 0.6, -31, 10, -1], [-w * 0.6, -31, 10, -1], [0, -31, 40, -1], [0, 29, 196, 1]].map(([x, y, z, s]) => ({ at: [x, y, z], up: [0, s, 0] })),
      parts: [{ id: "body", label: "Hull", make: () => frigate(R, p) }],
    };
  },
};
