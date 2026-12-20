// bracket.js — a small engineering sample: an angle bracket with a gusset,
// bolt holes and a slot. Shows the model format on something that is not a ship.
// Millimetres would be usual; this workbench works in metres, so 0.1 = 100 mm.

import { helpers, turn } from "./lib.js";

export const model = {
  name: "Sample: angle bracket",
  units: "m",
  note: "Sizes in metres (0.1 = 100 mm). The flap folds with the pose slider.",
  params: [
    { id: "w", label: "Width", group: "Bracket", min: 0.04, max: 0.3, step: 0.005, def: 0.12, unit: "m" },
    { id: "a", label: "Base length", group: "Bracket", min: 0.04, max: 0.3, step: 0.005, def: 0.14, unit: "m" },
    { id: "b", label: "Upright height", group: "Bracket", min: 0.04, max: 0.3, step: 0.005, def: 0.1, unit: "m" },
    { id: "t", label: "Thickness", group: "Bracket", min: 0.003, max: 0.03, step: 0.001, def: 0.008, unit: "m" },
    { id: "gusset", label: "Gusset size", group: "Bracket", min: 0, max: 0.2, step: 0.005, def: 0.06, unit: "m" },
    { id: "hole", label: "Bolt hole diameter", group: "Holes", min: 0.004, max: 0.03, step: 0.001, def: 0.011, unit: "m" },
    { id: "holes", label: "Holes across", group: "Holes", min: 1, max: 5, step: 1, def: 2 },
    { id: "slot", label: "Slot length", group: "Holes", min: 0, max: 0.1, step: 0.002, def: 0.03, unit: "m" },
    { id: "cham", label: "Edge chamfer", group: "Bracket", min: 0, max: 0.004, step: 0.0005, def: 0.001, unit: "m" },
  ],
  poses: [{ id: "fold", label: "Upright folded down", def: 0 }],
  palette: () => ({ paint: { h: 0.58, s: 0.12, l: 0.55 }, metal: { h: 0.6, s: 0.05, l: 0.35 } }),

  build(R, p) {
    const { box, cutAll, chamfer, sidePlate } = helpers(R);
    const cyl = (r, h, at, dir) => R.makeCylinder(r, h, at, dir);
    const xs = Array.from({ length: p.holes }, (_, i) => (p.holes === 1 ? 0 : -p.w / 2 + p.w * (0.2 + (0.6 * i) / (p.holes - 1))));
    const base = () => {
      let s = box(p.w, p.t, p.a, 0, p.t / 2, -p.a / 2);
      const holes = xs.map((x) => cyl(p.hole / 2, p.t * 3, [x, -p.t, -p.a * 0.65], [0, 1, 0]));
      if (p.slot > 0.001) holes.push(box(p.hole, p.t * 3, p.slot, 0, p.t / 2, -p.a * 0.3), ...[-1, 1].map((s) => cyl(p.hole / 2, p.t * 3, [0, -p.t, -p.a * 0.3 + (s * p.slot) / 2], [0, 1, 0])));
      return chamfer(cutAll(s, holes), p.cham);
    };
    const upright = () => {
      const s = box(p.w, p.b, p.t, 0, p.b / 2, -p.t / 2);
      return chamfer(cutAll(s, xs.map((x) => cyl(p.hole / 2, p.t * 3, [x, p.b * 0.62, p.t], [0, 0, -1]))), p.cham);
    };
    const parts = [
      { id: "base", label: "Base plate", finish: "paint", make: () => [base()], params: ["w", "a", "t", "hole", "holes", "slot", "cham"], drag: { z: { id: "a", k: -1 }, x: { id: "w", k: 2, side: true } } },
      { id: "upright", label: "Upright", finish: "paint", make: () => [upright()], params: ["w", "b", "t", "hole", "holes", "cham"], drag: { y: { id: "b", k: 1 } },
        motions: [turn("fold", [1, 0, 0], [0, p.t, 0], 0, -Math.PI / 2 + 0.02)] },
    ];
    if (p.gusset > 0.005) {
      const g = Math.min(p.gusset, p.a - p.t, p.b - p.t);
      parts.push({ id: "gusset", label: "Gusset", parent: "upright", finish: "metal", params: ["gusset"], drag: { y: { id: "gusset", k: 1 } },
        make: () => [sidePlate([[-p.t, p.t], [-p.t - g, p.t], [-p.t, p.t + g]], p.t, 0)] });
    }
    const sketches = [{ id: "profile", label: "Profile", view: "side", at: p.w / 2 + 0.02, closed: true,
      pts: [[0, 0], [-p.a, 0], [-p.a, p.t], [-p.t, p.t], [-p.t, p.b], [0, p.b]],
      handles: [{ i: 1, u: { id: "a", k: -1 } }, { i: 5, v: { id: "b", k: 1 } }, { i: 2, v: { id: "t", k: 1 } }] }];
    return { parts, sketches };
  },
};
