// vital.js — the fleet's weak point: a drum let into the hull, clasped by two prongs (the fork again), with an armoured
// panel over it. Under the panel, in a cage, the bright heart of the ship. Three parts: collar (stays), panel (is shot off),
// heart (what you shoot then). Ten units across its radius; it looks along +y, its prongs stand fore and aft (z).
import { FLEET, kit } from "./fleetlib.js";
export const model = {
  name: "Fleet: weak point", units: "m", game: { scale: 0.1, tolerance: 0.08, wear: { panel: 4.5, edge: 0.3, grime: 0.6 } },
  params: [{ id: "deep", label: "Drum depth", group: "Drum", min: 6, max: 20, step: 0.5, def: 13, unit: "m" }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, along, ngon, loft, chamfer, turned, sidePlate, cyl } = K, Z = [0, 0, 1], O = [0, 0, 0];
    // built looking along +z, then laid over to +y
    const lay = (ps) => turned(ps, -90, O, [1, 0, 0]);
    const prong = (s) => [
      ...P("paint", chamfer(sidePlate([[-p.deep * 0.8, 7.2 * s], [-3, 11.4 * s], [2.6, 12.4 * s], [4.6, 10.6 * s], [3.2, 7.8 * s], [-2, 7.4 * s]], 7.5), 0.5)),
      ...P("plate", sidePlate([[-p.deep * 0.55, 9.4 * s], [-2.6, 11.9 * s], [2.2, 12.9 * s], [3.4, 11.4 * s], [-2, 9.6 * s]], 5.4)),
      ...P("glow", block(0.5, 0.5, 4.2, 2.9, 12.0 * s, 1.6), block(0.5, 0.5, 4.2, -2.9, 12.0 * s, 1.6)),
    ];
    const drum = loft([{ z: -p.deep, pts: ngon(8, 5.4) }, { z: -4, pts: ngon(8, 10) }, { z: 0.6, pts: ngon(8, 10) }]).cut(along(ngon(8, 7.7), -5, 1));
    const bolts = [0, 45, 90, 135, 180, 225, 270, 315].flatMap((a) => turned(P("metal", block(1.5, 1.1, 1.1, 0, 8.7, 1.4, 0.15)), a, O, Z));
    const collar = [...P("paint", drum), ...bolts, ...prong(1), ...prong(-1), ...P("stripe", block(1.1, 5, 0.5, 9.55, 0, -0.2), block(1.1, 5, 0.5, -9.55, 0, -0.2)), ...P("dark", along(ngon(8, 7.8), -5.4, -4.7)),
      ...P("metal", cyl(0.7, 9, [6.6, 4.2, -9.5], Z), cyl(0.7, 9, [6.6, -4.2, -9.5], Z), cyl(0.7, 9, [-6.6, 4.2, -9.5], Z), cyl(0.7, 9, [-6.6, -4.2, -9.5], Z))];
    const heart = [
      ...P("hot", loft([{ z: -4.7, pts: ngon(8, 2.6) }, { z: -2.6, pts: ngon(8, 4.6) }, { z: -1, pts: ngon(8, 4.4) }, { z: 0.6, pts: ngon(8, 2.2) }])),
      ...P("glow", along(ngon(8, 7.4), -4.7, -4.3).cut(along(ngon(8, 6.2), -5, -4))),
      ...[0, 120, 240].flatMap((a) => turned(P("metal", block(0.8, 7.2, 0.9, 0, 4.0, 0.9, 0.1), block(1.1, 1.3, 5.2, 0, 6.7, 0.6)), a, O, Z)),
    ];
    const half = (s) => P("plate", chamfer(along([[0.5, -6.9], [3.1, -7.3], [7.3, -3.1], [7.3, 3.1], [3.1, 7.3], [0.5, 6.9]].map(([x, y]) => [x * s, y]), 0.7, 3.1), 0.35));
    const panel = [
      ...P("paint", along(ngon(8, 7.6), 0.0, 1.5)), ...half(1), ...half(-1), ...P("glow", block(0.42, 10.6, 0.5, 0, 0, 2.2)),
      ...P("stripe", block(3.4, 1.0, 0.5, 4.0, 3.4, 3.35), block(3.4, 1.0, 0.5, -4.0, 3.4, 3.35)),
      ...P("metal", block(1.0, 5.2, 1.0, 5.4, -1.6, 3.9, 0.2), block(1.0, 5.2, 1.0, -5.4, -1.6, 3.9, 0.2)), ...P("dark", block(3.0, 0.5, 0.4, 3.3, -4.9, 3.25), block(3.0, 0.5, 0.4, -3.3, -4.9, 3.25)),
    ];
    return { parts: [
      { id: "collar", label: "Collar (stays)", make: () => lay(collar) },
      { id: "heart", label: "Heart (the weak point)", make: () => lay(heart) },
      { id: "panel", label: "Panel (is shot off)", make: () => lay(panel) },
    ] };
  },
};
