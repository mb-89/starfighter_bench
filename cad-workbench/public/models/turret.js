// turret.js — the fleet's gun: a drum on a stepped base, an armoured cheek each side, two
// long barrels in the fork between them. Three parts: base, head (turns), guns (lift).
import { FLEET, kit } from "./fleetlib.js";
export const model = {
  name: "Fleet: turret", units: "m", game: { scale: 0.32 },
  params: [{ id: "barrel", label: "Barrel length", group: "Guns", min: 6, max: 26, step: 0.5, def: 17, unit: "m" }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, cyl, tube, sidePlate, chamfer, rng, mx } = K, Y = [0, 1, 0], F = [0, 0, -1];
    const base = () => { const r = rng(4), out = [...P("paint", chamfer(cyl(9.5, 2, [0, 0, 0], Y), 0.5)), ...P("metal", cyl(8, 1.2, [0, 2, 0], Y)), ...P("dark", cyl(6.8, 0.8, [0, 3, 0], Y))];
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 360; out.push(...K.turned([...P(i % 3 ? "plate" : "stripe", block(2.6, 0.7, 1.9, 0, 2.1, 9.1, 0.12)), ...(r() < 0.5 ? P("metal", block(0.9, 1.5, 0.8, 0.4, 2.6, 7.7)) : [])], a, [0, 0, 0], Y)); }
      return out; };
    const cheek = [
      ...P("paint", chamfer(sidePlate([[7, 3.6], [6, 9], [1, 11.4], [-5.4, 9.2], [-7.5, 5.6], [-6, 3.6]], 2.3, 4.6), 0.35)),
      ...P("plate", sidePlate([[5.6, 5], [5, 8.5], [1, 10.2], [-4.6, 8.4], [-6.2, 5.8], [-5.2, 5]], 3.0, 4.75)),
      ...P("dark", block(0.4, 1.6, 5, 6.3, 7, 2.6)), ...P("glow", block(0.3, 0.34, 3.6, 6.45, 7, 1.9)),
      ...P("stripe", block(0.3, 3.0, 0.8, 6.32, 7, -3)),
      ...P("metal", block(1.4, 2.4, 3, 4.6, 10.4, 5, 0.2)),
    ];
    const gun = (x) => [
      ...P("metal", tube(0.62, 0.36, p.barrel, [x, 7.4, -4], F), cyl(0.95, p.barrel * 0.34, [x, 7.4, -4], F), cyl(0.9, 1.7, [x, 7.4, -p.barrel - 1.4], F).cut(cyl(0.4, 3, [x, 7.4, -p.barrel - 0.8], F))),
      ...P("dark", ...[0, 1, 2].map((i) => cyl(1.04, 0.4, [x, 7.4, -5.4 - i * 1.5], F))),
      ...P("hot", cyl(0.35, 0.2, [x, 7.4, -p.barrel - 1.6], F)),
      ...P("paint", block(1.7, 2.2, 6.5, x, 7.4, 1.2, 0.3)),
    ];
    return { parts: [
      { id: "base", label: "Base", make: base },
      { id: "head", label: "Head", make: () => [...P("paint", cyl(6.3, 1.6, [0, 3.6, 0], Y)), ...cheek, ...mx(cheek), ...P("plate", block(6, 3, 3.6, 0, 6.6, 6.2, 0.5)), ...P("metal", cyl(0.16, 6, [2, 10, 5], Y))] },
      { id: "guns", label: "Guns", parent: "head", make: () => [...gun(-1.45), ...gun(1.45)] },
    ] };
  },
};
