// pod.js — an escape capsule, 5.6 m: a blunt ochre barrel with a lit band round it, held between
// two bone runners (the smallest tuning fork there is), one engine. Few faces: they leave in swarms.
// One unit is one metre in the game (scale 1); origin in the middle, nose to −z.
import { FLEET, kit } from "./fleetlib.js";

export const model = {
  name: "Fleet: escape pod", units: "m", game: { scale: 1, wear: { panel: 0.9, windows: 0, edge: 0.05, grime: 0.7 } },
  params: [{ id: "girth", label: "Radius", group: "Hull", min: 0.9, max: 1.8, step: 0.05, def: 1.3, unit: "m" }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, hull, ngon, mx, solid } = K, r = p.girth;
    const turn = (n, ...ps) => hull(ps.map(([z, q]) => ({ z, pts: ngon(n, q) })));
    const runner = [
      ...P("plate", solid([[r * 0.8, 0], [r * 1.32, 0.12]].map(([x, d]) => [[-2.8 + d, 0.2], [-1.7, 0.62], [1.5, 0.62], [2.2 - d, 0.3], [2.2 - d, -0.3], [1.5, -0.62], [-1.7, -0.62], [-2.8 + d, -0.2]].map(([z, y]) => [x, y, z])))),
      ...P("glow", block(0.08, 0.2, 2.0, r * 1.33, 0, -0.5)),
    ];
    return {
      notes: { half: [+(r * 1.32).toFixed(2), r, 2.8], drives: [{ at: [0, 0, 2.8], r: 0.72 }], beacons: [1, -1].map((s) => [0, +(s * (r * 0.95 + 0.42)).toFixed(2), 0.9]) },
      parts: [{ id: "body", label: "Pod", make: () => [
        ...P("dark", turn(8, [-2.2, r * 0.66], [-1.9, r * 0.98])), ...P("stripe", turn(8, [-1.91, r], [-0.95, r])), ...P("glow", turn(8, [-0.96, r * 0.93], [-0.5, r * 0.93])), ...P("stripe", turn(8, [-0.51, r], [1.2, r], [2.0, r * 0.72])),
        ...P("paint", turn(8, [0.1, r * 1.05], [0.42, r * 1.05])),
        ...P("metal", hull([[1.95, 0.52], [2.8, 0.82]].map(([z, q]) => ({ z, pts: ngon(8, q) }))).cut(hull([[2.2, 0.4], [2.81, 0.72]].map(([z, q]) => ({ z, pts: ngon(8, q) }))))), ...P("hot", turn(8, [2.15, 0.5], [2.24, 0.42])),
        // the distress lights, above and below, and one in the nose
        ...[1, -1].flatMap((s) => [...P("metal", block(0.66, 0.26, 0.9, 0, s * r * 0.95, 0.9)), ...P("hot", solid([[r * 0.95, 0.24, 0.34], [r * 0.95 + 0.42, 0.13, 0.2]].map(([y, a, b]) => [[a, y * s, 0.9 - b], [a, y * s, 0.9 + b], [-a, y * s, 0.9 + b], [-a, y * s, 0.9 - b]])))]),
        ...P("glow", block(0.9, 0.16, 0.2, 0, 0, -2.2)),
        ...runner, ...mx(runner),
      ] }],
    };
  },
};
