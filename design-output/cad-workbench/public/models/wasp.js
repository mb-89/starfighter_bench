// wasp.js — the quick one of the quiet field, and those of the mine: a jointed tail with a sting under a narrow waist, two pairs of
// blades that never stand still, and an eye all round its head. Its shell is thick and round: rounds glance off.
import { FLEET, kit } from "./fleetlib.js";
export const model = {
  name: "Fleet: wasp", units: "m", game: { scale: 0.62 },
  params: [{ id: "tail", label: "Tail length", group: "Body", min: 5, max: 14, step: 0.25, def: 9.5, unit: "m" }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, loft, ngon, sidePlate, engine, chamfer, cyl } = K, T = p.tail;
    const at = (pts, y, k = 1) => pts.map(([a, b]) => [a * k, b + y]);
    // its tail: five plates, each over the next, hanging down and forward to the sting
    const seg = [0, 1, 2, 3, 4].flatMap((i) => {
      const z = 2.4 + (i * T) / 5, r = [1.5, 2.05, 1.9, 1.45, 0.9][i], y = -0.12 * i * i;
      return [...P(i % 2 ? "plate" : "paint", loft([{ z: z, pts: at(ngon(8, r * 0.86), y) }, { z: z + T / 16, pts: at(ngon(8, r), y - 0.05) }, { z: z + T / 5.4, pts: at(ngon(8, r * 0.8), y - 0.2) }])), ...P("glow", loft([{ z: z + T / 5.5, pts: at(ngon(8, r * 0.7), y - 0.2) }, { z: z + T / 4.7, pts: at(ngon(8, r * 0.7), y - 0.24) }]))];
    });
    const body = [
      ...seg, ...P("metal", cyl(0.26, 3.6, [0, -2.2, 2 + T], [0, -0.35, 1])),
      ...P("paint", loft([{ z: -4.4, pts: at(ngon(8, 1.1), 0.1) }, { z: -3, pts: at(ngon(8, 2.0), 0.3) }, { z: -0.4, pts: at(ngon(8, 2.3), 0.5) }, { z: 2.2, pts: at(ngon(8, 0.95), 0.1) }])),
      ...P("dark", loft([{ z: -5.2, pts: ngon(8, 0.7) }, { z: -4.2, pts: ngon(8, 1.25) }])),
      ...P("glow", loft([{ z: -5.5, pts: at(ngon(10, 1.25), 0.35, 1.25) }, { z: -4.7, pts: at(ngon(10, 1.55), 0.35, 1.25) }])), ...P("glow", loft([{ z: -6.1, pts: at(ngon(10, 0.5), 0.3, 1.25) }, { z: -5.5, pts: at(ngon(10, 1.25), 0.35, 1.25) }])),
      ...P("plate", chamfer(sidePlate([[-3.2, 2.0], [-1.2, 3.6], [1.4, 2.6], [2.4, 1.0], [-0.4, 2.2]], 0.5), 0.12)),
      ...[-1, 1].flatMap((s) => [...P("metal", cyl(0.2, 5.4, [s * 1.0, -1.1, -3.2], [s * 0.18, -0.2, -1])), ...engine(s * 1.15, -0.2, 2.2, 0.55, 1.6, 6)]),
    ];
    const flat = (l, w, z, y) => [-1, 1].flatMap((s) => P("plate", loft([{ z: z - w * 0.5, pts: [[s * 1.2, y], [s * l, y + 1.5], [s * l, y + 1.62], [s * 1.2, y + 0.3]] }, { z: z + w * 0.5, pts: [[s * 1.2, y], [s * l * 0.82, y + 1.2], [s * l * 0.82, y + 1.3], [s * 1.2, y + 0.3]] }])));
    return { parts: [{ id: "body", label: "Body", make: () => body }, { id: "wingA", label: "Upper blades", parent: "body", make: () => flat(9.6, 2.6, -1.2, 1.5) }, { id: "wingB", label: "Lower blades", parent: "body", make: () => flat(6.8, 2.0, 1.2, -0.6) }] };
  },
};
