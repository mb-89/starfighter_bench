// bulwark2.js — the gunship in one piece. The owner's notes on the first Bulwark: no blocks set apart
// from the core, no armour slabs, no boxes that say nothing; utilitarian. So: one hull like an
// armoured truck. The guns sit INSIDE its cheeks behind sliding shutters, the radiators are let
// into the deck (bare fins, they only glow when the guns are hot), the thrusters share the drive's
// set-in back. Every shape on it does something.
import { shipkit, POSES, MODES, palette, hsl } from "./shipkit.js";
import { turn, slide } from "./lib.js";

export const model = {
  name: "Starfighter: Bulwark II (one hull)", units: "m",
  note: "One hull: guns behind shutters in the cheeks, radiators let into the deck, one set-in back.",
  params: [
    { id: "nose", label: "Bow: reach ahead", group: "Body", min: 9, max: 16, step: 0.1, def: 12.6, unit: "m" },
    { id: "hw", label: "Hull half width", group: "Body", min: 4, max: 6.5, step: 0.05, def: 5.0, unit: "m" },
    { id: "driveR", label: "Main drive (iris) size", group: "Drives", min: 1, max: 1.8, step: 0.05, def: 1.45, unit: "m" },
    { id: "span", label: "Stub wings: length", group: "Wings", min: 1.5, max: 6, step: 0.1, def: 3.6, unit: "m" },
    { id: "hue", label: "Marking colour (hue)", group: "Paint", min: 0, max: 360, step: 1, def: 12, unit: "°" },
  ],
  poses: POSES, modes: MODES,
  palette: (p) => palette({ paint: hsl(78, 0.1, 0.33), plate: hsl(70, 0.07, 0.44), stripe: hsl(p.hue, 0.6, 0.36) }),
  build(R, p) {
    const S = shipkit(R), { P, both, part, block, cyl, loft, along, ngon, section, chamfer, topPlate, sidePlate, cutAll } = S;
    const w = p.hw, zN = -p.nose, zT = 11, zf = zT - 0.75, D = p.driveR, yc = 0.12, H = 2.0;
    const sec = (z, wt, wb, h, c, y) => ({ z, pts: section(wt, wb, h, c, y) });
    const hullSecs = [sec(zN, 1.5, 1.75, 0.6, 0.22, -0.6), sec(zN + 1.0, 1.85, 2.2, 0.95, 0.35, -0.48), sec(-7.0, 2.35, 2.95, 1.5, 0.5, -0.12), sec(-3.4, w * 0.84, w, H, 0.75, yc), sec(7.4, w * 0.84, w, H, 0.75, yc), sec(zT, w * 0.76, w * 0.9, H * 0.9, 0.65, yc)];
    const deck = yc + H; // its top
    // the cheeks: the slanted faces between bow and hull; the guns look out of them
    const gx = w * 0.71, slope = Math.atan2(w * 0.92 - 2.65, 3.6), gz = -3.4 - (w * 0.92 - gx) / Math.tan(slope);
    const ports = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sg, up]) => [sg * gx, yc + up * 0.78]);
    const rx = w * 0.56, rz = 6.3, rw = 1.9, rd = 3.4;
    part("hull", "Hull", () => {
      let hull = loft(hullSecs);
      hull = hull.cut(along(section(w * 0.76 - 0.42, w * 0.9 - 0.46, H * 0.9 - 0.4, 0.5, yc), zf, zT + 1)); // the set-in back
      hull = cutAll(hull, [
        ...ports.map(([x, y]) => block(1.15, 1.0, 7.4, x, y, gz + 1.4)), // gun rooms
        ...[-1, 1].map((s) => block(rw, 1.1, rd, s * rx, deck - 0.05, rz)), // radiator wells
        ...[-1, 1].map((s) => block(0.5, 1.5, 5.2, s * (w * 0.95), yc - 0.05, 2.2)), // a long tray in each side
        along(section(1.15, 1.35, 0.26, 0.08, -0.62), zN - 1, zN + 0.7), // the bow, set in
      ]);
      // plate joints: few, long, where a yard would join them
      const j = 0.09, joints = [-3.3, 1.0, 4.35, 8.4].map((z) => block(3 * w, 6, j, 0, 0, z)).map((b) => b.cut(loft(hullSecs.map((q, i) => sec(q.z - (i ? 0 : 0.5), ...[[1.42, 1.67, 0.52], [1.77, 2.12, 0.87], [2.27, 2.87, 1.42], [w * 0.84 - 0.08, w - 0.08, H - 0.08], [w * 0.84 - 0.08, w - 0.08, H - 0.08], [w * 0.76 - 0.08, w * 0.9 - 0.08, H * 0.9 - 0.08]][i], [0.22, 0.35, 0.5, 0.75, 0.75, 0.65][i], [-0.6, -0.48, -0.12, yc, yc, yc][i])))));
      hull = cutAll(hull, joints);
      const side = [
        // the side tray: two pressure bottles and their pipes, held by straps
        ...P("dark", block(0.06, 1.44, 5.1, w * 0.95 - 0.2, yc - 0.05, 2.2)),
        ...P("metal", ...[0.32, -0.42].map((y) => cyl(0.27, 4.3, [w * 0.95 + 0.02, yc + y, 0.05], [0, 0, 1]))),
        ...P("plate", ...[0.7, 2.2, 3.7].map((z) => block(0.16, 1.5, 0.22, w * 0.95 + 0.26, yc - 0.05, z, 0.03))),
        // deck: walkway strips with rails, a round hatch, tie-downs
        ...P("dark", block(0.7, 0.05, 6.4, w * 0.34 + 0.25, deck + 0.015, 0.6)),
        ...P("metal", cyl(0.04, 6.0, [w * 0.34 + 0.72, deck + 0.42, -2.2], [0, 0, 1]), ...[-2.1, -0.1, 1.9, 3.7].map((z) => cyl(0.04, 0.45, [w * 0.34 + 0.72, deck, z], [0, 1, 0]))),
        // skids under the hull
        ...P("metal", chamfer(block(0.55, 0.34, 7.6, w * 0.62, yc - H - 0.12, 2.6), 0.08)), ...P("dark", block(0.36, 0.1, 7.0, w * 0.62, yc - H - 0.3, 2.6)),
        // bow: a headlamp, a tow shackle
        ...P("metal", cyl(0.24, 0.3, [0.86, -0.56, zN + 0.62], [0, 0, -1])), ...P("glow", cyl(0.17, 0.06, [0.86, -0.56, zN + 0.34], [0, 0, -1])), ...P("metal", block(0.16, 0.5, 0.5, 1.0, -1.25, zN + 0.5, 0.04)),
        // turning thrusters
        ...[[-8.3, 2.42, -0.35], [9.2, w * 0.905, yc + 0.35]].flatMap(([z, x, y]) => [...P("metal", block(0.2, 0.56, 0.8, x, y, z, 0.04)), ...P("dark", ...[-0.19, 0.19].map((q) => cyl(0.11, 0.1, [x + 0.05, y, z + q], [1, 0, 0])))]),
        // steps up to the cab
        ...P("metal", ...[0, 1, 2].map((k) => block(0.3, 0.06, 0.55, 2.62 - k * 0.16, -0.75 + k * 0.52, -7.3))),
        // markings: one band across the shoulder, that is all
        ...P("stripe", loft([sec(-2.9, w * 0.84 + 0.02, w + 0.02, H + 0.02, 0.75, yc), sec(-2.45, w * 0.84 + 0.02, w + 0.02, H + 0.02, 0.75, yc)]).cut(block(2 * w * 0.62, 9, 3, 0, 0, -2.6)).cut(block(40, 40, 3, -20, 0, -2.6))),
      ];
      return [
        ...P("paint", hull), ...P("dark", along(section(1.13, 1.33, 0.25, 0.08, -0.62), zN + 0.6, zN + 0.66)), ...P("metal", block(2.3, 0.07, 0.4, 0, -0.62, zN + 0.42), chamfer(block(3.3, 0.2, 0.34, 0, -1.28, zN + 0.05), 0.05)),
        ...both(side),
        // the gun rooms' back walls and frames round the ports
        ...ports.flatMap(([x, y]) => P("dark", block(1.12, 0.97, 0.1, x, y, gz + 4.9))),
        // the back: a rim, stiffeners, bottles between drive and thrusters
        ...P("metal", ...[-1, 1].flatMap((s) => [block(0.18, 2.7, 0.4, s * (D * 1.42 + 0.22), yc, zf + 0.12), cyl(0.05, 2.4, [s * (D * 1.42 + 0.45), yc - 1.2, zf + 0.12], [0, 1, 0])])),
      ];
    });
    part("house", "Deck house", () => [ // the raised spine: life support, hatch, slats, the aerials
      ...P("paint", loft([sec(-3.7, 1.25, 1.5, 0.45, 0.2, deck + 0.1), sec(-2.7, 1.3, 1.6, 0.62, 0.22, deck + 0.18), sec(7.6, 1.2, 1.5, 0.58, 0.22, deck + 0.14), sec(9.4, 0.9, 1.3, 0.3, 0.14, deck - 0.1)])),
      ...P("dark", block(1.7, 0.06, 2.6, 0, deck + 0.725, 5.4)), ...P("metal", ...Array.from({ length: 8 }, (_, k) => block(1.6, 0.05, 0.22, 0, 0, 0).rotate(24, [0, 0, 0], [1, 0, 0]).translate(0, deck + 0.78, 4.3 + k * 0.31))),
      ...P("plate", cyl(0.62, 0.1, [0, deck + 0.78, 1.9], [0, 1, 0])), ...P("metal", cyl(0.68, 0.05, [0, deck + 0.78, 1.9], [0, 1, 0]), block(0.7, 0.07, 0.09, 0, deck + 0.92, 1.9)),
      ...P("plate", block(1.7, 0.05, 1.5, 0, deck + 0.8, -0.6)), ...P("metal", cyl(0.045, 2.6, [0.8, deck + 0.7, 7.0], [0.04, 1, 0.2]), cyl(0.12, 0.4, [0.8, deck + 0.55, 7.0], [0, 1, 0]), block(0.9, 0.5, 0.12, -0.5, deck + 1.05, 7.2, 0.03), cyl(0.05, 0.5, [-0.5, deck + 0.6, 7.25], [0, 1, 0])),
    ]);
    part("canopy", "Cab", () => { // a truck's cab: flat panes in a strong frame
      const cab = [sec(-8.3, 1.2, 1.45, 0.3, 0.12, 1.05), sec(-7.2, 1.35, 1.65, 0.72, 0.18, 1.45), sec(-4.6, 1.45, 1.7, 0.92, 0.2, 1.65), sec(-3.5, 1.3, 1.6, 0.8, 0.2, 1.6)], big = (g) => loft(cab.map((q, i) => sec(q.z, [1.2, 1.35, 1.45, 1.3][i] + g, [1.45, 1.65, 1.7, 1.6][i] + g, [0.3, 0.72, 0.92, 0.8][i] + g, [0.12, 0.18, 0.2, 0.2][i], [1.05, 1.45, 1.65, 1.6][i])));
      const pane = big(0.03);
      return [
        ...P("paint", big(0)),
        ...P("glass", pane.clone().intersect(R.makeCompound([-1, 1].map((s) => block(1.02, 3, 1.02, s * 0.6, 2.2, -7.82)))), // windscreen, two panes
          pane.clone().intersect(R.makeCompound([-1, 1].flatMap((s) => [block(0.6, 0.62, 1.05, s * 1.62, 1.75, -6.35), block(0.6, 0.62, 0.9, s * 1.62, 1.75, -5.1)]))), // side windows
          pane.clone().intersect(R.makeCompound([-1, 1].map((s) => block(0.9, 1, 1.3, s * 0.58, 2.6, -5.9))))), // roof panes
        ...P("metal", ...[-1, 1].map((s) => cyl(0.045, 2.2, [s * 1.2, 2.72, -6.9], [0, -0.02, 1]))),
      ];
    });
    ports.forEach(([x, y], i) => {
      const sg = Math.sign(x), up = i < 2 ? 1 : -1, id = `${up > 0 ? "T" : "B"}${sg > 0 ? "R" : "L"}`;
      S.gun(id, [x, y, gz + 2.3], [0, 0, -1.5], { len: 3.4, w: 0.74, h: 0.66, barrel: 6.2, r: 0.17, over: [0, 0, -0.8] });
      // the shutter: runs back along the cheek on its rail
      const dir = [sg * Math.sin(slope), 0, Math.cos(slope)];
      part(`shutter.${id}`, "Gun shutter", () => P("plate", chamfer(block(0.13, 1.16, 2.0, 0, 0, 0), 0.03)).concat(P("metal", block(0.17, 0.1, 1.7, 0, 0.3, 0), block(0.17, 0.1, 1.7, 0, -0.3, 0))).map((q) => ({ ...q, shape: q.shape.rotate((sg * slope * 180) / Math.PI, [0, 0, 0], [0, 1, 0]).translate(x + sg * 0.1, y, gz - 0.12) })),
        { motions: [{ ...slide("guns", dir.map((v) => v * 1.95)), range: [0, 0.4] }] });
    });
    for (const sg of [1, -1]) {
      const id = sg > 0 ? "R" : "L", flip = (ps) => (sg > 0 ? ps : S.mx(ps)), x0 = w * 0.93, x1 = w + p.span;
      part(`wing.${id}`, "Stub wing", () => flip([
        ...P("paint", chamfer(topPlate([[x0, 2.6], [x1, 6.0], [x1, 8.2], [x0, 8.6]], 0.36, 0.0), 0.1)), ...P("metal", cyl(0.26, 5.4, [w + 0.02, 0, 2.9], [0, 0, 1])),
        ...P("dark", topPlate([[w + 0.7, 7.55], [x1 - 0.5, 7.4], [x1 - 0.5, 7.47], [w + 0.7, 7.62]], 0.38, 0)),
        ...P("paint", chamfer(sidePlate([[5.2, 0.25], [6.0, -1.3], [8.3, -1.3], [9.1, 1.15], [8.0, 1.15]], 0.2, x1), 0.05)), ...P("stripe", sidePlate([[8.72, 0.5], [8.88, 0.5], [9.1, 1.16], [8.0, 1.16], [7.62, 0.8], [8.8, 0.8]].slice(2).concat([]), 0.23, x1)),
        ...P(sg > 0 ? "ready" : "port", block(0.12, 0.12, 0.4, x1 + 0.1, 0.05, 5.9)),
      ]), { motions: [turn("wings", [0, 0, 1], [sg * (w + 0.02), 0, 0], 0, sg * 1.2)] });
      S.trail(id, [sg * x1, 1.1, 9.1], `wing.${id}`);
      S.radiator(id, sg * rx, deck - 0.52, rz, rw - 0.12, rd - 0.3, 9, 0.46);
    }
    const cz = [-1.35, 0.15, 1.65];
    S.rockets(cz.flatMap((z) => [[-w * 0.68, z], [w * 0.68, z]]), deck + 0.02, 0.42);
    S.drive("main", 0, yc, zT + 0.1, D, 14);
    S.thrusters([1, -1].flatMap((s) => [[s * w * 0.66, yc + 0.98, 1], [s * w * 0.66, yc - 0.98, 0], [s * w * 0.66, yc, 2]]), zT - 0.05, 0.4);
    S.lance(yc - H - 0.32, -6, 3, { drop: 0.8, run: 5.5, ext: 9, w: 1.1, r: 0.44 });
    S.drones([[-w * 0.3 - 0.4, 5.2], [w * 0.3 + 0.4, 5.2], [-w * 0.3 - 0.4, 7.4], [w * 0.3 + 0.4, 7.4]], yc - H - 0.06, 0.85);
    return { parts: S.parts, sketches: [], exhausts: S.exhausts };
  },
};
