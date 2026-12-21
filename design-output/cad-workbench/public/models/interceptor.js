// interceptor.js — the fleet's fighter: a tuning fork stood on edge. Two tall blades,
// a slit eye held between them, engines out on short side arms. Thin from the side,
// tall from the front: it reads at a glance against the player's flat, wide ship.
import { FLEET, kit } from "./fleetlib.js";
export const model = {
  name: "Fleet: interceptor", units: "m", game: { scale: 0.27 },
  params: [
    { id: "reach", label: "Upper blade: reach ahead", group: "Blades", min: 8, max: 34, step: 0.5, def: 23, unit: "m" },
    { id: "tall", label: "Upper blade: height", group: "Blades", min: 5, max: 18, step: 0.25, def: 11, unit: "m" },
    { id: "arm", label: "Engine arms: length", group: "Engines", min: 3, max: 12, step: 0.25, def: 7, unit: "m" },
    { id: "bell", label: "Engine size", group: "Engines", min: 0.8, max: 3, step: 0.05, def: 1.75, unit: "m" },
  ],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, sidePlate, loft, section, block, tube, engine, mx, chamfer, topPlate, cyl } = K;
    const t = p.tall, f = -p.reach;
    const blade = (s, k) => { // s: up / down; k: size
      const o = [[13, 2 * s], [16, (t + 1.5) * k * s], [9, t * k * s], [-4, (t - 0.8) * k * s], [f * k, (t * 0.55) * k * s], [f * k * 0.62, (t * 0.32) * k * s], [-7, 2.6 * s], [-3, 1.2 * s]];
      const plate = [[11.5, 3.6 * s], [13.4, (t - 0.2) * k * s], [8, (t - 1.2) * k * s], [-4, (t - 2.2) * k * s], [f * k * 0.7, (t * 0.5) * k * s], [-6, 3.6 * s]];
      const edge = [[f * k * 0.96, t * 0.53 * k * s], [f * k * 0.62, t * 0.34 * k * s], [-7, 2.8 * s], [-7, 3.25 * s], [f * k * 0.62, t * 0.4 * k * s]];
      const slot = [[2, t * 0.5 * k * s], [9, t * 0.56 * k * s], [9, t * 0.68 * k * s], [1, t * 0.62 * k * s]];
      return [
        ...P("paint", chamfer(sidePlate(o, 1.5), 0.32)),
        ...P("plate", sidePlate(plate, 2.0).cut(sidePlate(slot, 4))),
        ...P("dark", sidePlate(slot, 1.7)),
        ...P("glow", sidePlate([[2.6, t * 0.55 * k * s], [8, t * 0.6 * k * s], [8, t * 0.625 * k * s], [2.6, t * 0.575 * k * s]], 1.95), sidePlate(edge, 0.5)),
        ...P("stripe", sidePlate([[6, 3.7 * s], [8.5, 3.7 * s], [11, (t - 0.9) * k * s], [8.6, (t - 1.15) * k * s]], 2.12)),
      ];
    };
    const core = loft([{ z: -9, pts: section(1, 1, 1.1, 0.4) }, { z: -4, pts: section(2.1, 2.1, 2.3, 0.8) }, { z: 8, pts: section(2.5, 2.5, 2.7, 0.9) }, { z: 15, pts: section(1.7, 1.7, 1.9, 0.6) }]);
    const side = [
      ...P("paint", chamfer(topPlate([[1.5, -1.5], [p.arm, 3], [p.arm, 9], [1.5, 11]], 1.1), 0.25)),
      ...P("plate", topPlate([[2.6, 0.6], [p.arm - 0.4, 3.9], [p.arm - 0.4, 6.4], [2.6, 5.4]], 1.5)),
      ...P("metal", block(p.arm - 3, 0.5, 0.5, (p.arm + 2) / 2, 0.62, 8), block(p.arm - 3, 0.4, 0.4, (p.arm + 2) / 2, -0.62, 7)),
      ...engine(p.arm + 0.6, 0, 14, p.bell, 9),
      ...P("plate", loft([{ z: -2, pts: section(0.5, 0.5, 0.6, 0.2, 0, p.arm + 0.6) }, { z: 3, pts: section(1.6, 1.6, 1.7, 0.6, 0, p.arm + 0.6) }, { z: 8, pts: section(1.75, 1.75, 1.8, 0.6, 0, p.arm + 0.6) }])),
      ...P("dark", block(0.5, 2.2, 3, p.arm + 2.3, 0, 5.5)),
      ...P("metal", tube(0.42, 0.24, 9, [1.9, -0.2, -3], [0, 0, -1]), cyl(0.62, 2.4, [1.9, -0.2, -5.5], [0, 0, -1])),
      ...P("hot", cyl(0.23, 0.3, [1.9, -0.2, -10.5], [0, 0, -1])),
    ];
    return { parts: [{ id: "body", label: "Body", make: () => [
      ...P("paint", core), ...P("plate", block(3.4, 1.2, 7, 0, 2.3, 5, 0.3), block(3.4, 1.2, 7, 0, -2.3, 5, 0.3)),
      ...P("dark", block(3.0, 1.5, 1.4, 0, 0, -8.2)), ...P("glow", block(2.3, 0.42, 0.6, 0, 0.1, -9.0)),
      ...engine(0, 0, 18, 1.5, 5), ...blade(1, 1), ...blade(-1, 0.72), ...side, ...mx(side),
      ...P("metal", cyl(0.1, 7, [0, t + 1, 14], [0, 1, 0.4])),
    ] }] };
  },
};
