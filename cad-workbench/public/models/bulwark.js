// bulwark.js — our third design: THE GUNSHIP. Low, broad and heavy: a hull like an anvil,
// two shoulder blocks with twin cannon, and slabs of armour on rails. All power to the
// shields and the slabs slide forward and close in front; to the weapons and the shoulders open.
import { shipkit, POSES, MODES, palette, hsl } from "./shipkit.js";
import { turn, slide } from "./lib.js";

export const model = {
  name: "Starfighter: Bulwark (gunship)", units: "m",
  note: "Twin cannon in the shoulders, armour slabs that close in front of the ship.",
  params: [
    { id: "nose", label: "Bow: reach ahead", group: "Body", min: 9, max: 17, step: 0.1, def: 12.5, unit: "m" },
    { id: "hw", label: "Hull half width", group: "Body", min: 3, max: 5.5, step: 0.05, def: 4.0, unit: "m" },
    { id: "shX", label: "Shoulders out from the centre", group: "Shoulders", min: 5, max: 8.5, step: 0.05, def: 6.1, unit: "m" },
    { id: "driveR", label: "Main drive (iris) size", group: "Drives", min: 1, max: 2.1, step: 0.05, def: 1.6, unit: "m" },
    { id: "hue", label: "Stripe colour (hue)", group: "Paint", min: 0, max: 360, step: 1, def: 40, unit: "°" },
  ],
  poses: POSES, modes: MODES,
  palette: (p) => palette({ paint: hsl(80, 0.1, 0.27), plate: hsl(60, 0.08, 0.5), stripe: hsl(p.hue, 0.9, 0.42) }),
  build(R, p) {
    const S = shipkit(R), { P, both, part, block, cyl, loft, along, ngon, section, chamfer, topPlate, sidePlate, greeble, mouth } = S;
    const w = p.hw, zN = -p.nose, X = p.shX, D = p.driveR;
    part("hull", "Hull", () => {
      const body = loft([[zN, 1.5, 0.45, -0.55], [zN + 3.2, 2.5, 0.95, -0.35], [-4, w, 1.55, -0.05], [3, w, 1.9, 0.1], [9.4, w * 0.86, 1.85, 0.1], [11, w * 0.8, 1.7, 0.1]].map(([z, a, h, y]) => ({ z, pts: section(a * 0.7, a, h, h * 0.45, y) })));
      const deck = loft([[-4.4, 1.6, 0.25, 1.5], [-3, 2.0, 0.5, 1.75], [6.5, 1.8, 0.5, 2.0], [10.6, 1.3, 0.35, 1.8]].map(([z, a, h, y]) => ({ z, pts: section(a * 0.78, a, h, 0.2, y) })));
      const side = [
        // bow cheeks and tow hooks
        ...P("plate", loft([{ z: zN + 0.4, pts: section(0.42, 0.5, 0.5, 0.12, -0.5, 1.25) }, { z: zN + 3.6, pts: section(0.6, 0.75, 0.95, 0.16, -0.35, 2.1) }, { z: -4.2, pts: section(0.55, 0.7, 1.15, 0.16, -0.1, 3.35) }])),
        ...P("stripe", loft([{ z: zN + 1.5, pts: section(0.5, 0.58, 0.66, 0.14, -0.46, 1.54) }, { z: zN + 2.1, pts: section(0.53, 0.62, 0.76, 0.15, -0.43, 1.7) }])),
        ...mouth(w * 0.55, 1.25, -3.9, 1.0, 0.6, 1.4, 4),
        // the arm to the shoulder, a box beam with struts
        ...P("paint", chamfer(block(X - 1.6, 1.5, 6.2, X / 2 + 0.8, 0.05, 2.6), 0.2)), ...P("metal", block(X - 1.6, 1.9, 0.5, X / 2 + 0.8, 0.05, 0.6, 0.08), block(X - 1.6, 1.9, 0.5, X / 2 + 0.8, 0.05, 4.4, 0.08), cyl(0.2, X - 2, [2.2, 0.75, 6.4], [1, -0.1, -0.1]), cyl(0.2, X - 2, [2.2, -0.75, 6.4], [1, 0.1, -0.1])),
        ...greeble(31, 3.2, 6.6, { at: [w * 0.62, 1.52, 4.4], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0], size: 0.7, height: 0.34, density: 0.8, lights: 0 }),
        ...greeble(37, 2.0, 7.5, { at: [w * 0.93, 0.1, 6.6], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0], size: 0.7, height: 0.3, density: 0.8, lights: 0 }),
        ...P("plate", chamfer(block(1.5, 0.3, 4.6, w * 0.55, -1.75, 1.5), 0.07), chamfer(block(1.5, 0.3, 3.2, w * 0.5, -1.72, 6.2), 0.07)),
        ...P("metal", cyl(0.16, 8, [w * 0.9, 0.95, 9.5], [0, 0, -1]), cyl(0.1, 7, [w * 0.86, 1.25, 9.2], [0, 0, -1])),
        ...P("metal", cyl(0.06, 3.2, [1.1, 2.3, 8.6], [0.1, 1, 0.25])),
      ];
      return [
        ...P("paint", body, deck), ...P("plate", block(2.2, 0.3, 3.6, 0, 0.42, zN + 5.0, 0.08), block(2.3, 0.2, 4.0, 0, 2.5, 3.2, 0.06), block(1.5, 0.2, 2.2, 0, 2.38, 7.6, 0.06)),
        ...P("stripe", block(2.34, 0.22, 0.4, 0, 2.5, 1.9), block(2.34, 0.22, 0.4, 0, 2.5, 4.5)),
        ...mouth(0, -0.62, zN - 0.5, 1.9, 0.42, 1.2, 6), ...both(side),
        ...P("dark", along(section(w * 0.5, w * 0.72, 1.35, 0.5, 0.1), 10.7, 11.06)), ...P("metal", ...[-1, 1].map((s) => block(0.25, 2.4, 1.0, s * w * 0.76, 0.1, 10.9, 0.05))),
        ...greeble(41, 3.6, 5, { at: [0, -1.78, 7.5], u: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0], size: 0.7, height: 0.3, density: 0.8, lights: 0 }),
      ];
    });
    part("canopy", "Cockpit", () => [ // a cab with flat panes, like a crane's
      ...P("paint", loft([[-6.6, 0.95, 0.3, 1.0], [-5.6, 1.15, 0.62, 1.4], [-3.4, 1.25, 0.85, 1.75], [-2.4, 1.1, 0.7, 1.8]].map(([z, a, h, y]) => ({ z, pts: section(a * 0.72, a, h, 0.16, y) })))),
      ...P("glass", loft([[-6.68, 0.8, 0.2, 1.06], [-5.62, 1.0, 0.5, 1.5], [-4.7, 1.04, 0.6, 1.68]].map(([z, a, h, y]) => ({ z, pts: section(a * 0.72, a, h, 0.1, y + 0.05) })))),
      ...P("glass", block(2.5, 0.42, 1.0, 0, 1.95, -3.7)), ...P("metal", ...[-0.3, 0.3].map((x) => sidePlate([[-6.74, 1.2], [-5.6, 2.08], [-4.6, 2.38], [-4.6, 2.2], [-5.6, 1.9], [-6.6, 1.05]], 0.09, x))),
    ]);
    for (const sg of [1, -1]) {
      const id = sg > 0 ? "R" : "L", flip = (ps) => (sg > 0 ? ps : S.mx(ps));
      const sh = `shoulder.${id}`;
      part(sh, "Shoulder", () => flip([
        ...P("paint", loft([[-3.6, 0.85, 1.2], [-2.2, 1.25, 1.65], [6, 1.3, 1.7], [9, 1.0, 1.35]].map(([z, a, h]) => ({ z, pts: section(a, a, h, 0.42, 0, X) })))),
        ...P("dark", block(1.5, 0.95, 4.2, X, 1.25, -2.4), block(1.5, 0.95, 4.2, X, -1.25, -2.4)),
        ...P("plate", block(1.9, 0.24, 4.6, X, 1.74, 2.6, 0.07), block(1.9, 0.24, 4.6, X, -1.74, 2.6, 0.07)), ...P("stripe", block(1.94, 0.26, 0.34, X, 1.74, 0.75), block(1.94, 0.26, 0.34, X, 1.74, 5.6)),
        ...greeble(51, 2.0, 3.4, { at: [X + 1.28, 0, 6.6], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0], size: 0.6, height: 0.26, density: 0.85, lights: 0 }),
        ...P("metal", ...[1.0, 3.6].map((z) => block(0.3, 0.5, 0.4, X + 1.35, 0, z)), block(0.16, 0.24, 9, X + 1.42, 0.62, 0.8), block(0.16, 0.24, 9, X + 1.42, -0.62, 0.8)),
      ]), { motions: [slide("over", [sg * 0.8, 0, 0])] });
      // the slab: rides on the rails, closes in front
      part(`slab.${id}`, "Armour slab", () => flip([
        ...P("plate", loft([[-4.2, 0.18, 1.5], [-2.8, 0.24, 2.0], [3.4, 0.24, 2.0], [4.6, 0.18, 1.5]].map(([z, a, h]) => ({ z, pts: section(a, a, h, 0.12, 0, X + 1.78) })))),
        ...P("paint", block(0.6, 1.5, 4.4, X + 1.78, 0, 0.2, 0.06)), ...P("stripe", ...[-2.2, -1.5].map((z) => sidePlate([[z, -1.9], [z + 0.34, -1.9], [z + 1.0, 1.9], [z + 0.66, 1.9]], 0.52, X + 1.78))),
        ...P("metal", ...[[-3, 1.2], [-3, -1.2], [3.2, 1.2], [3.2, -1.2]].map(([z, y]) => cyl(0.13, 0.66, [X + 1.45, y, z], [1, 0, 0]))),
      ]), { parent: sh, motions: [{ ...slide("armour", [0, 0, -6.2]), range: [0, 0.65] }, { pose: "armour", range: [0.45, 1], rotate: { axis: [0, 1, 0], pivot: [sg * (X + 1.6), 0, -4.6], from: 0, to: sg * 0.62 } }] });
      part(`wing.${id}`, "Stub wing", () => flip([
        ...P("paint", chamfer(topPlate([[X + 1.2, 2.6], [X + 4.6, 5.4], [X + 4.6, 7.4], [X + 1.2, 7.6]], 0.3, 0), 0.08)), ...P("plate", topPlate([[X + 1.9, 3.7], [X + 3.7, 5.2], [X + 3.7, 6.2], [X + 1.9, 6.2]], 0.42, 0)),
        ...P("stripe", topPlate([[X + 4.0, 4.9], [X + 4.62, 5.4], [X + 4.62, 7.42], [X + 4.0, 7.45]], 0.35, 0)), ...P("plate", sidePlate([[4.6, 0.2], [5.4, -1.5], [7.6, -1.5], [8.4, 1.3], [7.2, 1.3]], 0.18, X + 4.65)),
      ]), { parent: sh, motions: [turn("wings", [0, 0, 1], [sg * (X + 1.2), 0, 0], 0, -sg * 1.25)] });
      S.trail(id, [sg * (X + 4.65), 0, 8], `wing.${id}`);
      S.gun(`T${id}`, [sg * X, 1.2, -1.6], [0, 0.15, -1.2], { len: 4.2, w: 0.7, h: 0.8, barrel: 5.4, r: 0.17, twin: 0.3, over: [sg * 0.8, 0.45, 0] });
      S.gun(`B${id}`, [sg * X, -1.2, -1.6], [0, -0.15, -1.2], { len: 4.2, w: 0.7, h: 0.8, barrel: 5.4, r: 0.17, twin: 0.3, over: [sg * 0.8, -0.45, 0] });
      S.radiator(id, sg * w * 0.42, 1.95, 8.1, 1.5, 3.4, 6, 1.1);
    }
    S.rockets([[-1.35, -1.6], [1.35, -1.6], [-1.35, 0], [1.35, 0], [-1.35, 1.6], [1.35, 1.6]].map(([x, z]) => [x * 1.0, z + 0.2]), 2.34, 0.42);
    S.drive("main", 0, 0.1, 11.9, D, 14);
    S.thrusters([1, -1].flatMap((s) => [[s * X, 0.72, 0], [s * X, -0.72, 1], [s * X, 0, 2]]), 9.7, 0.42);
    S.lance(-2.25, -6, 3, { drop: 0.7, run: 4.5, ext: 9, w: 1.2, r: 0.48 });
    S.drones([[-w * 0.55, -1.8], [w * 0.55, -1.8], [-w * 0.55, 4.2], [w * 0.55, 4.2]], -2.0, 0.85);
    return { parts: S.parts, sketches: [], exhausts: S.exhausts };
  },
};
