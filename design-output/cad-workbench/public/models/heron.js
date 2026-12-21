// heron.js — our second design: THE RACER. A long thin beak, the cockpit far back, and all
// the mass in two great engine nacelles held out on a bridge wing. The outer wings are swept
// forward; for speed they swing back along the nacelles and the ship becomes a dart.
import { shipkit, POSES, MODES, palette, hsl } from "./shipkit.js";
import { turn, slide } from "./lib.js";

export const model = {
  name: "Starfighter: Heron (racer)", units: "m",
  note: "Two round drives in nacelles, wings swept forward that swing back for speed.",
  params: [
    { id: "beak", label: "Beak: reach ahead", group: "Body", min: 12, max: 24, step: 0.1, def: 18, unit: "m" },
    { id: "nacX", label: "Nacelles out from the centre", group: "Nacelles", min: 3.8, max: 7, step: 0.05, def: 4.9, unit: "m" },
    { id: "nacR", label: "Nacelle size", group: "Nacelles", min: 1.3, max: 2.4, step: 0.05, def: 1.75, unit: "m" },
    { id: "span", label: "Outer wing length", group: "Wings", min: 3, max: 9, step: 0.1, def: 6.2, unit: "m" },
    { id: "fore", label: "Outer wing: swept forward by", group: "Wings", min: 0, max: 8, step: 0.1, def: 5, unit: "m" },
    { id: "hue", label: "Stripe colour (hue)", group: "Paint", min: 0, max: 360, step: 1, def: 186, unit: "°" },
  ],
  poses: POSES, modes: MODES,
  palette: (p) => palette({ paint: hsl(205, 0.1, 0.3), plate: hsl(42, 0.12, 0.68), stripe: hsl(p.hue, 0.72, 0.32) }),
  build(R, p) {
    const S = shipkit(R), { P, both, part, block, cyl, tube, loft, along, ngon, section, chamfer, topPlate, sidePlate, greeble, mouth } = S;
    const X = p.nacX, r = p.nacR, zN = -p.beak, ny = -0.25;
    part("hull", "Hull", () => {
      const fus = loft([[zN, 0.28, 0.16, -0.35], [zN + 4, 0.75, 0.42, -0.25], [-7.5, 1.35, 0.85, 0], [-2, 1.85, 1.25, 0.1], [6, 1.8, 1.3, 0.1], [12.4, 1.1, 0.85, 0.15]].map(([z, w, h, y]) => ({ z, pts: section(w * 0.62, w, h, h * 0.42, y) })));
      const top = loft([[zN + 3, 0.34, 0.1, 0.12], [-7.5, 0.75, 0.2, 0.82], [-6.9, 0.8, 0.24, 0.9]].map(([z, w, h, y]) => ({ z, pts: section(w * 0.8, w, h, 0.05, y) })));
      const spine = loft([[-2.6, 0.7, 0.35, 1.35], [0, 0.85, 0.5, 1.5], [7, 0.7, 0.5, 1.5], [12.8, 0.35, 0.3, 1.2]].map(([z, w, h, y]) => ({ z, pts: section(w * 0.7, w, h, 0.14, y) })));
      const chin = loft([[zN + 1.6, 0.3, 0.1, -0.62], [zN + 6, 0.8, 0.16, -0.72], [-3, 1.5, 0.2, -1.1]].map(([z, w, h, y]) => ({ z, pts: section(w, w * 0.8, h, 0.06, y) })));
      const side = [
        ...P("plate", loft([{ z: zN + 5, pts: section(0.08, 0.1, 0.22, 0.03, -0.25, 1.02) }, { z: -3, pts: section(0.12, 0.16, 0.5, 0.04, -0.1, 1.82) }, { z: 5, pts: section(0.12, 0.16, 0.55, 0.04, -0.1, 1.95) }])),
        ...mouth(1.55, 0.95, -2.2, 0.75, 0.62, 1.5, 3), ...P("paint", loft([{ z: -0.8, pts: section(0.5, 0.62, 0.45, 0.12, 0.92, 1.55) }, { z: 5.5, pts: section(0.3, 0.5, 0.3, 0.1, 0.9, 1.35) }])),
        // canards
        ...P("plate", chamfer(topPlate([[0.6, zN + 4.6], [3.1, zN + 7.2], [3.1, zN + 7.9], [0.8, zN + 7.4]], 0.12, -0.28), 0.03)), ...P("stripe", topPlate([[2.5, zN + 6.55], [3.12, zN + 7.2], [3.12, zN + 7.92], [2.5, zN + 7.78]], 0.15, -0.28)),
        // the bridge wing: thick, open truss at its trailing edge
        ...P("paint", chamfer(topPlate([[1.2, -1.2], [X, 0.6], [X, 6.4], [1.2, 7.8]], 0.7, ny + 0.1), 0.16)), ...P("plate", chamfer(topPlate([[1.7, -0.3], [X - 1.2, 0.9], [X - 1.2, 3.1], [1.7, 3.1]], 0.92, ny + 0.1), 0.05)),
        ...P("stripe", topPlate([[1.75, 3.5], [X - 1.2, 3.5], [X - 1.2, 4.0], [1.75, 4.0]], 0.75, ny + 0.1)),
        ...greeble(11, X - r - 1.5, 2.3, { at: [(X - r + 1.6) / 2 + 0.2, ny + 0.45, 5.3], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0], size: 0.55, height: 0.24, density: 0.9, lights: 0 }),
        ...P("metal", cyl(0.14, X - 1.5, [1.5, ny + 0.2, 8.2], [1, 0, 0]), cyl(0.1, X - 1.5, [1.5, ny - 0.2, 8.5], [1, 0, 0]), cyl(0.1, 4, [2.0, ny, 7.5], [0.8, 0, 0.6])),
        // pipes along the body
        ...P("metal", cyl(0.09, 11, [1.62, 0.55, 8.5], [0.03, 0, -1]), cyl(0.06, 9, [1.75, 0.35, 8], [0.03, 0, -1])),
      ];
      return [
        ...P("paint", fus, spine), ...P("plate", top, chin), ...P("stripe", loft([[zN - 0.02, 0.3, 0.18, -0.35], [zN + 1.5, 0.48, 0.28, -0.31]].map(([z, w, h, y]) => ({ z, pts: section(w * 0.62, w, h, h * 0.42, y) })))),
        ...P("metal", cyl(0.05, 2.6, [0.0, -0.5, zN + 0.3], [0, 0, -1])), ...both(side),
        ...P("plate", block(1.0, 0.1, 5.2, 0, 2.02, 3.4, 0.03)), ...P("dark", block(0.55, 0.12, 0.9, 0, 2.05, 1.6), block(0.55, 0.12, 0.9, 0, 2.05, 5.0)),
        ...greeble(5, 2.4, 6.5, { at: [0, -1.15, 5.5], u: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0], size: 0.6, height: 0.24, density: 0.85, lights: 0 }),
        ...P("dark", loft([{ z: 12.2, pts: section(0.6, 0.95, 0.7, 0.3, 0.15) }, { z: 12.55, pts: section(0.6, 0.95, 0.7, 0.3, 0.15) }])),
        ...P("plate", sidePlate([[8, 1.8], [12.6, 4.1], [13.8, 4.1], [12.9, 1.3]], 0.16)), ...P("stripe", sidePlate([[11.6, 3.6], [12.6, 4.12], [13.82, 4.12], [13.6, 3.6]], 0.19)),
      ];
    });
    part("canopy", "Cockpit window", () => [
      ...P("glass", loft([[-8.4, 0.5, 0.05, 0.95], [-6.4, 0.82, 0.42, 1.12], [-4.2, 0.86, 0.6, 1.2], [-2.2, 0.72, 0.42, 1.36]].map(([z, w, h, y]) => ({ z, pts: section(w * 0.55, w, h, h * 0.35, y) })))),
      ...P("metal", ...[-6.5, -4.4].map((z) => loft([{ z: z - 0.05, pts: section(0.5, 0.88, z < -5 ? 0.44 : 0.62, 0.2, z < -5 ? 1.12 : 1.19) }, { z: z + 0.07, pts: section(0.5, 0.88, z < -5 ? 0.45 : 0.63, 0.2, z < -5 ? 1.12 : 1.19) }]))),
    ]);
    for (const sg of [1, -1]) {
      const id = sg > 0 ? "R" : "L", flip = (ps) => (sg > 0 ? ps : S.mx(ps));
      part(`nac.${id}`, "Nacelle", () => flip([
        ...P("paint", loft([[-4.2, 0.72], [-2.6, 0.96], [2, 1.04], [9, 1.0], [12.6, 0.86]].map(([z, k]) => ({ z, pts: ngon(8, r * k, X, ny) }))).cut(loft([{ z: -4.3, pts: ngon(8, r * 0.62, X, ny) }, { z: -1.8, pts: ngon(8, r * 0.5, X, ny) }]))),
        ...P("dark", along(ngon(8, r * 0.55, X, ny), -2.4, -1.9)), ...P("metal", loft([{ z: -3.6, pts: ngon(12, 0.05, X, ny) }, { z: -2.0, pts: ngon(12, r * 0.24, X, ny) }])),
        ...Array.from({ length: 10 }, (_, k) => P("metal", block(0.05, r * 0.5, 0.35, 0, r * 0.32, -2.5).rotate(k * 36, [0, 0, 0], [0, 0, 1]).translate(X, ny, 0))).flat(),
        ...P("stripe", loft([{ z: -4.25, pts: ngon(8, r * 0.735, X, ny) }, { z: -3.7, pts: ngon(8, r * 0.82, X, ny) }]).cut(along(ngon(8, r * 0.62, X, ny), -5, -3))),
        // armour laid on the top, the outside and the belly
        ...P("plate", block(r * 0.86, 0.16, 6.4, X, ny + r * 0.97, 0.9, 0.05), block(r * 0.86, 0.16, 4.2, X, ny - r * 0.97, 1.5, 0.05), block(0.16, r * 0.8, 3.0, X + r * 0.97, ny, -0.3, 0.05), block(r * 0.86, 0.14, 2.2, X, ny + r * 0.93, 9.6, 0.05)),
        ...P("metal", ...[5.2, 7.9].map((z) => along(ngon(8, r * 1.07, X, ny), z, z + 0.22))),
        ...greeble(21, r * 0.8, 6, { at: [X + r * 0.93, ny, 8.2], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0], size: 0.5, height: 0.22, density: 0.85, lights: 0 }),
        ...greeble(23, r * 0.75, 5, { at: [X - r * 0.92, ny, 9.3], u: [0, 1, 0], v: [0, 0, 1], n: [-1, 0, 0], size: 0.5, height: 0.22, density: 0.85, lights: 0 }),
        // a fin that leans out
        ...P("plate", sidePlate([[6.2, 0], [10.4, 2.9], [12.4, 2.9], [11.8, 0]], 0.2).rotate(-24, [0, 0, 0], [0, 0, 1]).translate(X + 0.5, ny + r * 0.86, 0)),
        ...P("stripe", sidePlate([[9.55, 2.3], [10.42, 2.92], [12.42, 2.92], [12.3, 2.3]], 0.24).rotate(-24, [0, 0, 0], [0, 0, 1]).translate(X + 0.5, ny + r * 0.86, 0)),
      ]));
      S.drive(`main.${id}`, sg * X, ny, 13.2, r * 0.66, 12);
      const hx = X + r * 0.8, hz = 4.6, tip = hx + p.span, f = p.fore;
      part(`wing.${id}`, "Outer wing", () => flip([
        ...P("paint", chamfer(topPlate([[hx - 0.5, hz - 2.4], [tip, hz - 2 - f], [tip + 0.3, hz - 0.4 - f], [hx + 0.2, hz + 1.6], [hx - 0.5, hz + 1.2]], 0.26, ny), 0.07)),
        ...P("plate", topPlate([[hx + 0.7, hz - 2.2], [tip - 1.1, hz - 1.65 - f * 0.86], [tip - 1.0, hz - 0.9 - f * 0.86], [hx + 0.8, hz - 0.5]], 0.36, ny)),
        ...P("stripe", topPlate([[tip - 0.8, hz - 2.03 - f * 0.87], [tip + 0.02, hz - 2.02 - f], [tip + 0.32, hz - 0.4 - f], [tip - 0.6, hz - 0.35 - f * 0.86]], 0.31, ny)),
        ...P("metal", cyl(0.42, 0.7, [hx, ny - 0.35, hz], [0, 1, 0]), cyl(0.07, 3.4, [tip + 0.1, ny, hz + 0.2 - f], [0, 0, -1])),
        ...P("plate", sidePlate([[hz - 3 - f, -0.5], [hz - 0.2 - f, -1.1], [hz + 0.5 - f, -1.1], [hz - 0.1 - f, 0.7], [hz - 1 - f, 0.7]], 0.14, tip + 0.15).translate(0, ny, 0)),
      ]), { motions: [turn("wings", [0, 1, 0], [sg * hx, ny, hz], 0, -sg * 1.92), turn("armour", [0, 0, 1], [sg * hx, ny, 0], 0, sg * 1.2)] });
      S.trail(`${id}`, [sg * (tip + 0.15), ny, hz - f], `wing.${id}`);
      S.gun(`T${id}`, [sg * 2.75, ny + 0.62, 1.4], [0, 0.42, 0], { len: 3.4, barrel: 6.6 });
      S.gun(`B${id}`, [sg * 2.75, ny - 0.55, 1.2], [0, -0.5, 0], { len: 3.0, barrel: 5.4 });
      S.radiator(id, sg * X, ny + r * 0.95, 6.5, r * 0.85, 3.6, 7, 0.42);
    }
    S.rockets([[-X, -1.2], [X, -1.2], [-X, 0.4], [X, 0.4], [-X, 2.0], [X, 2.0]], ny + r * 0.97 + 0.12, 0.38);
    S.thrusters([[0, 0.15, 0], [-0.62, -0.1, 1], [0.62, -0.1, 1], [-0.62, 0.42, 2], [0.62, 0.42, 2]], 13.0, 0.3);
    S.lance(-1.55, -6.5, 2.5, { drop: 0.6, run: 5, ext: 10, w: 0.95 });
    S.drones([[-3.0, 4.2], [3.0, 4.2]], ny - 0.4, 0.8);
    return { parts: S.parts, sketches: [], exhausts: S.exhausts };
  },
};
void slide;
