// shipkit.js — the working parts every ship of ours has, so each design is about its shape:
// guns that come out and follow the aim, the round iris, small thrusters, rocket cells with
// ready lights, radiators, the shield lance, docked drones. All move on the poses of Draft C,
// so the game flies any design with the same numbers.
//
// Two poses more than Draft C has: `armour` (all power to the shields) and `over` (weapons).
import { turn, slide, stretch } from "./lib.js";
import { model as draftc } from "./draftc.js";
import { kit } from "./fleetlib.js";

export const POSES = [...draftc.poses, { id: "armour", label: "Shields on full: the ship closes up", def: 0 }, { id: "over", label: "Weapons on full: the ship opens up", def: 0 }];
export const MODES = [...draftc.modes, { id: "closed", label: "All shields", steps: [{ barrel: 0 }, { guns: 0, armour: 1 }] }, { id: "opened", label: "All weapons", steps: [{ guns: 1, over: 1 }, { barrel: 1 }, { heat: 1 }] }];
const DEG = Math.PI / 180;
export const hsl = (h, s, l) => ({ h: h / 360, s, l });
export const palette = (o) => ({
  paint: o.paint, plate: o.plate, stripe: o.stripe, metal: hsl(210, 0.06, 0.24), dark: hsl(210, 0.05, 0.035), glass: hsl(215, 0.35, 0.05),
  glow: hsl(200, 1, 0.75), hot: hsl(20, 0.8, 0.45), heat: hsl(14, 1, 0.45), ready: hsl(140, 0.95, 0.45), port: hsl(0, 1, 0.42), charge: hsl(205, 1, 0.62), shield: hsl(180, 0.9, 0.55),
});

export function shipkit(R) {
  const K = kit(R), { P, block, cyl, tube, along, ngon, loft, chamfer, section, topPlate, sidePlate, poly } = K;
  const parts = [], exhausts = [];
  const part = (id, label, make, o = {}) => parts.push({ id, label, make, ...o });
  /** Both sides from the right one. */
  const both = (ps) => [...ps, ...K.mx(ps)];

  /** The round drive: a housing, blades that turn open with the iris, a chamber behind. Faces +z at z. */
  const drive = (id, x, y, z, r, n = 14) => {
    part(`${id}.rim`, "Drive housing", () => [
      ...P("metal", loft([{ z: z - 1.5, pts: ngon(24, r * 1.42, x, y) }, { z: z - 0.1, pts: ngon(24, r * 1.34, x, y) }, { z, pts: ngon(24, r * 1.26, x, y) }]).cut(along(ngon(24, r * 1.0, x, y), z - 1.2, z + 0.1))),
      ...P("dark", along(ngon(24, r * 1.02, x, y), z - 1.5, z - 1.18)),
      ...P("hot", along(ngon(24, r * 0.5, x, y), z - 1.18, z - 1.12)),
      ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => { const a = (k / 8) * 2 * Math.PI + 0.39; return P("paint", block(r * 0.3, r * 0.16, 0.9, 0, r * 1.4, z - 0.75, 0.03).rotate((a * 180) / Math.PI, [0, 0, 0], [0, 0, 1]).translate(x, y, 0)); }),
    ]);
    const st = (2 * Math.PI) / n;
    for (let k = 0; k < n; k++) {
      const a0 = k * st, a1 = a0 + 1.2 * st, rot = ([u, v]) => [x + r * (u * Math.cos(a0) - v * Math.sin(a0)), y + r * (u * Math.sin(a0) + v * Math.cos(a0))];
      const T = [-0.14, -0.03], P0 = [1.03, 0], C = [0.55 * Math.cos(0.4 * st), 0.55 * Math.sin(0.4 * st)], pts = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6, u = 1 - t; pts.push(rot([u * u * T[0] + 2 * u * t * C[0] + t * t * P0[0], u * u * T[1] + 2 * u * t * C[1] + t * t * P0[1]])); }
      for (let i = 1; i <= 4; i++) { const a = (1.2 * st * i) / 4; pts.push(rot([1.03 * Math.cos(a), 1.03 * Math.sin(a)])); }
      const zz = z - 0.42 + (k / n) * 0.16;
      part(`${id}.blade.${k}`, "Iris blade", () => P(k % 2 ? "metal" : "paint", along(pts, zz, zz + 0.03)), { motions: [turn("iris", [0, 0, 1], [x + r * Math.cos(a1), y + r * Math.sin(a1), 0], 0, 78 * DEG)] });
    }
    exhausts.push({ id, kind: "main", at: [x, y, z - 0.4], dir: [0, 0, 1], r: r * 0.96, open: "iris" });
  };
  /** Small round thrusters; rank 2 goes out first when the drives are short of energy. */
  const thrusters = (spots, z, r) => {
    part("nozzles", "Small thrusters", () => spots.flatMap(([x, y]) => [
      ...P("metal", loft([{ z: z - 1.1, pts: ngon(12, r * 0.8, x, y) }, { z, pts: ngon(12, r * 1.25, x, y) }]).cut(loft([{ z: z - 0.9, pts: ngon(12, r * 0.5, x, y) }, { z: z + 0.01, pts: ngon(12, r, x, y) }]))),
      ...P("dark", along(ngon(12, r * 0.55, x, y), z - 0.95, z - 0.85)), ...P("paint", along(ngon(12, r * 1.22, x, y), z - 0.75, z - 0.55)),
    ]));
    spots.forEach(([x, y, rank], i) => exhausts.push({ id: `small.${i}`, kind: "small", at: [x, y, z - 0.35], dir: [0, 0, 1], r, rank }));
  };
  const trail = (id, at, part) => exhausts.push({ id: `tip.${id}`, kind: "tip", at, dir: [0, 0, 1], r: 0.09, part });

  /** A gun: a box that slides out by `out`, turns after the aim, with a barrel that runs out of it. at = its middle, stowed. */
  const gun = (id, at, out, o = {}) => {
    const { len = 3.2, w = 0.62, h = 0.56, barrel = 6, r = 0.13, twin = 0, over = null } = o, [x, y, z] = at, A = 9 * DEG, piv = [x, y, z + len * 0.2];
    const xs = twin ? [x - twin, x + twin] : [x], f = z - len / 2;
    part(`gun.${id}`, "Gun mount", () => P("metal", cyl(0.2, Math.hypot(...out) + 0.7, [x - out[0], y - out[1], piv[2]], out.map((v) => v || 0.0001))), { motions: [slide("guns", out), ...(over ? [slide("over", over)] : [])] });
    part(`gun.${id}.body`, "Gun receiver", () => [
      ...P("paint", chamfer(block(w + twin * 2, h, len, x, y, z), 0.08)), ...P("metal", block(w * 0.6 + twin * 2, h + 0.14, len * 0.55, x, y, z + len * 0.12, 0.04)),
      ...P("dark", block(w + twin * 2 + 0.03, h * 0.22, len * 0.5, x, y, z - len * 0.1)), ...P("stripe", block(w + twin * 2 + 0.05, h + 0.05, 0.16, x, y, z - len * 0.4)),
      ...[0, 1, 2, 3, 4].flatMap((k) => P("metal", block(w * 0.8 + twin * 2, h + 0.3, 0.07, x, y, z + len * (0.02 + k * 0.07)))),
      ...xs.flatMap((q) => P("metal", cyl(r * 1.9, 0.6, [q, y, f + 0.05], [0, 0, -1]))),
    ], { parent: `gun.${id}`, motions: [turn("aimX", [0, 1, 0], piv, A, -A), turn("aimY", [1, 0, 0], piv, -A, A)] });
    part(`gun.${id}.barrel`, "Gun barrel", () => xs.flatMap((q) => [
      ...P("metal", tube(r, r * 0.6, barrel, [q, y, f], [0, 0, -1])),
      ...P("metal", ...[0.25, 0.45, 0.62].map((t) => cyl(r * 1.35, 0.16, [q, y, f - barrel * t], [0, 0, -1]))),
      ...P("dark", ...[0, 90].map((a) => block(r * 2.9, r * 0.5, barrel * 0.16, 0, 0, f - barrel * 0.86).rotate(a, [0, 0, 0], [0, 0, 1]).translate(q, y, 0))),
      ...P("metal", tube(r * 1.55, r * 0.75, barrel * 0.13, [q, y, f - barrel * 0.89], [0, 0, -1])),
    ]), { parent: `gun.${id}.body`, motions: [slide("barrel", [0, 0, 0]), stretch("barrel", [x, y, f + 0.2], [1, 1, 0.03], [1, 1, 1])] });
  };

  /** Rocket cells flush in a deck at y: a ring of light says ready, a lid, the rocket's nose under it. spots in firing order. */
  const rockets = (spots, y, r = 0.36) => spots.forEach(([x, z], i) => {
    part(`cell.${i}`, "Rocket cell", () => [
      ...P("metal", along(ngon(16, r * 1.42), -0.09, 0.03).cut(along(ngon(16, r * 1.12), -1, 1)).rotate(-90, [0, 0, 0], [1, 0, 0]).translate(x, y, z)),
      ...P("ready", along(ngon(16, r * 1.12), -0.09, 0.05).cut(along(ngon(16, r * 0.92), -1, 1)).rotate(-90, [0, 0, 0], [1, 0, 0]).translate(x, y, z)),
    ], { glow: { pose: "ready", finish: "ready", range: [i / 6, (i + 1) / 6] } });
    part(`lid.${i}`, "Rocket lid", () => [...P("paint", along(ngon(8, r * 0.9), 0, 0.06).rotate(-90, [0, 0, 0], [1, 0, 0]).translate(x, y, z)), ...P("stripe", block(r * 1.1, 0.05, r * 0.25, x, y + 0.07, z))], { motions: [{ ...slide("launch", [0, 0.12, 0]), range: [0, 0.15] }, { ...slide("launch", [Math.sign(x || 1) * r * 2.2, 0, 0]), range: [0.15, 0.4] }] });
  });
  /** Radiator fins that glow with the guns' heat. */
  const radiator = (id, x, y, z, w, d, n, h = 0.5) => part(`rad.${id}`, "Radiator", () => [
    ...P("dark", block(w, 0.1, d, x, y, z)), ...P("metal", block(w + 0.2, 0.2, 0.14, x, y, z - d / 2), block(w + 0.2, 0.2, 0.14, x, y, z + d / 2)),
    ...Array.from({ length: n }, (_, k) => P("heat", block((w / n) * 0.36, h, d * 0.92, x - w / 2 + ((k + 0.5) * w) / n, y + h / 2, z))).flat(),
  ], { glow: { pose: "heat", finish: "heat" } });
  /** The lance: a carriage drops, the mast runs forward in two stages, its tip carries the shield and the railgun. */
  const lance = (y, z0, z1, o = {}) => {
    const { drop = 0.9, run = 6, ext = 9, r = 0.42, w = 1.1 } = o, L = z1 - z0;
    part("lance.mount", "Lance carriage", () => [...P("metal", block(w * 0.8, drop + 0.7, 1.6, 0, y + drop / 2 + 0.2, z0 + 1.8, 0.05), block(w * 0.5, drop + 0.6, 0.8, 0, y + drop / 2 + 0.2, z0 + 3.8, 0.05)), ...P("stripe", block(w * 0.84, 0.16, 1.64, 0, y + 0.55, z0 + 1.8))], { motions: [{ ...slide("lance", [0, -drop, 0]), range: [0, 0.3] }] });
    part("lance.body", "Shield lance", () => [
      ...P("paint", loft([{ z: z0, pts: section(w * 0.3, w * 0.36, 0.3, 0.1, y) }, { z: z0 + 1, pts: section(w * 0.42, w * 0.5, 0.42, 0.14, y) }, { z: z1, pts: section(w * 0.42, w * 0.5, 0.42, 0.14, y) }])),
      ...P("dark", block(w * 1.02, 0.14, L * 0.6, 0, y, (z0 + z1) / 2)), ...P("metal", ...[0.25, 0.4, 0.55, 0.7, 0.85].map((t) => block(w * 1.08, 0.94, 0.2, 0, y, z0 + L * t, 0.05))),
    ], { parent: "lance.mount", motions: [{ ...slide("lance", [0, 0, -run]), range: [0.3, 0.75] }] });
    [[r * 0.72, "lance.mast", "lance.body", [0.5, 0.85]], [r * 0.5, "lance.mast2", "lance.mast", [0.7, 1]]].forEach(([q, id, parent, range]) => part(id, "Lance mast", () => [
      ...P("metal", cyl(q, ext / 2 + 0.6, [0, y, z0 + ext / 2 + 0.6], [0, 0, -1])), ...[0, 1, 2, 3].flatMap((k) => P("charge", cyl(q + 0.035, 0.16, [0, y, z0 + 0.7 + k * (ext / 8)], [0, 0, -1]))),
    ], { parent, glow: { pose: "rail", finish: "charge" }, motions: [{ ...slide("lance", [0, 0, -ext / 2]), range }] }));
    part("lance.tip", "Lance tip", () => [
      ...P("paint", loft([{ z: z0 - 1.7, pts: ngon(10, 0.03, 0, y) }, { z: z0, pts: ngon(10, r * 0.55, 0, y) }])), ...P("metal", cyl(r * 0.66, 0.3, [0, y, z0 + 0.1], [0, 0, -1])),
      ...P("shield", loft([{ z: z0 - 2.3, pts: ngon(8, 0.01, 0, y) }, { z: z0 - 1.55, pts: ngon(8, 0.07, 0, y) }]), cyl(r * 0.7, 0.07, [0, y, z0 - 0.05], [0, 0, -1])),
    ], { parent: "lance.mast2", glow: { pose: "shield", finish: "shield" } });
  };
  /** Little arrowheads that drop out to fetch salvage. */
  const drones = (spots, y, k = 0.75) => spots.forEach(([x, z], i) => part(`drone.${i}`, "Drone", () => [
    ...P("metal", topPlate([[0, -1], [0.62, 0.35], [0.35, 0.7], [-0.35, 0.7], [-0.62, 0.35]].map(([a, b]) => [x + a * k, z + b * k]), 0.24, y)), ...P("stripe", topPlate([[0, -0.7], [0.24, 0.1], [-0.24, 0.1]].map(([a, b]) => [x + a * k, z + b * k]), 0.3, y)), ...P("glow", block(0.3 * k, 0.1, 0.06, x, y, z + 0.72 * k)),
  ], { motions: [{ ...slide("drones", [0, -1.4, 0]), range: [0, 0.4] }, { ...slide("drones", [Math.sign(x || 1) * 2.4, -0.5, -4]), range: [0.4, 1] }] }));

  /** An air scoop / intake mouth: a frame, a dark throat and vanes. Faces −z. */
  const mouth = (x, y, z, w, h, d = 1.2, n = 4) => [
    ...P("metal", chamfer(block(w + 0.24, h + 0.24, d, x, y, z + d / 2), 0.07).cut(block(w, h, d, x, y, z + d / 2 - 0.25))), ...P("dark", block(w, h, 0.1, x, y, z + d - 0.3)),
    ...Array.from({ length: n }, (_, k) => P("metal", block(0.05, h, d * 0.5, x - w / 2 + ((k + 1) * w) / (n + 1), y, z + d * 0.4))).flat(),
  ];
  return { ...K, parts, exhausts, part, both, drive, thrusters, trail, gun, rockets, radiator, lance, drones, mouth, turn, slide, stretch, DEG };
}
