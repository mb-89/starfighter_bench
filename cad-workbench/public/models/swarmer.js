// swarmer.js — the small unmanned one: three claws round an eye. It comes in tens.
import { FLEET, kit } from "./fleetlib.js";
export const model = {
  name: "Fleet: swarmer", units: "m", game: { scale: 0.42 },
  params: [{ id: "claw", label: "Claw reach", group: "Body", min: 4, max: 14, step: 0.25, def: 8, unit: "m" }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, loft, ngon, along, sidePlate, turned, engine, chamfer, cyl } = K;
    const c = p.claw;
    const claw = [
      ...P("paint", chamfer(sidePlate([[4, 1.6], [5, 4.6], [0, 5.6], [-c, 4.2], [-c * 1.25, 2.2], [-c * 0.8, 3.0], [-1, 3.6], [0, 1.4]], 1.3), 0.25)),
      ...P("plate", sidePlate([[3.4, 3], [4.1, 4.9], [0, 5.95], [-c * 0.72, 4.75], [-1, 4.3]], 1.75)),
      ...P("glow", sidePlate([[-1.2, 3.55], [-c * 0.8, 2.95], [-c * 0.8, 3.15], [-1.2, 3.8]], 0.7)),
      ...P("metal", cyl(0.32, 3.2, [0.85, 2.6, -1], [0, 0.2, 1]), cyl(0.32, 3.2, [-0.85, 2.6, -1], [0, 0.2, 1])),
    ];
    const all = [0, 120, 240].flatMap((a) => (a ? turned(claw, a, [0, 0, 0], [0, 0, 1]) : claw));
    return { parts: [{ id: "body", label: "Body", make: () => [
      ...P("paint", loft([{ z: -2.6, pts: ngon(6, 1.5) }, { z: -1, pts: ngon(6, 2.5) }, { z: 3, pts: ngon(6, 2.4) }, { z: 5, pts: ngon(6, 1.4) }])),
      ...P("dark", along(ngon(6, 1.35), -3, -2.5)), ...P("glow", loft([{ z: -3.5, pts: ngon(8, 0.35) }, { z: -2.9, pts: ngon(8, 0.95) }])),
      ...engine(0, 0, 7, 1.5, 3.5, 6), ...all,
    ] }] };
  },
};
