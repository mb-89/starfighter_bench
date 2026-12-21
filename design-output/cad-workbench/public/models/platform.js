// platform.js — a gun platform of the defence line: a tall spindle (the fork again: two
// spikes, up and down) with a bright core in the gap, a ring that turns round it, and
// three arms that carry a turret each.
import { FLEET, kit } from "./fleetlib.js";
export const model = {
  name: "Fleet: gun platform", units: "m", game: { scale: 0.34 },
  params: [
    { id: "spike", label: "Spike height", group: "Spindle", min: 30, max: 100, step: 1, def: 62, unit: "m" },
    { id: "ring", label: "Ring radius", group: "Ring", min: 20, max: 60, step: 0.5, def: 34, unit: "m" },
  ],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, cyl, ngon, poly, my, turned, chamfer, greeble, sidePlate } = K, Y = [0, 1, 0];
    const up = (secs) => { const s = secs.map(([y, r, n = 8]) => poly(ngon(n, r)).sketchOnPlane("XZ", -y)); return s[0].loftWith(s.slice(1), { ruled: true }); };
    const half = () => { const fin = [...P("plate", chamfer(sidePlate([[9, 14], [17, 20], [15, 38], [6, p.spike * 0.82], [5, 20]], 1.2), 0.3)), ...P("glow", sidePlate([[11, 22], [12, 22], [10.6, 38], [9.8, 38]], 1.5)), ...P("stripe", sidePlate([[14.2, 20.4], [16, 21.4], [15.2, 28], [13.6, 28]], 1.45))];
      return [
        ...P("paint", up([[8, 7], [12, 11], [22, 11.5], [30, 7.5]]), up([[30, 6.4], [p.spike * 0.8, 4.4], [p.spike, 0.7]])),
        ...P("metal", cyl(8.4, 1.4, [0, 15, 0], Y).translate(0, 0, 0), cyl(12.2, 1.2, [0, 20, 0], Y), cyl(7.4, 1, [0, 31, 0], Y), cyl(6.7, 1, [0, 36, 0], Y), cyl(6.3, 1, [0, 41, 0], Y)),
        ...P("dark", cyl(6, 3, [0, 6, 0], Y)), ...P("glow", cyl(11.7, 0.5, [0, 17.4, 0], Y)),
        ...P("metal", cyl(0.3, 22, [0, p.spike - 4, 0], Y), cyl(0.2, 12, [2.4, p.spike * 0.8, 0], Y)),
        ...[45, 135, 225, 315].flatMap((a) => turned(fin, a, [0, 0, 0], Y)),
        ...[0, 90, 180, 270].flatMap((a) => turned(greeble(20 + a, 9, 7, { at: [0, 17, 10.6], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1], size: 2, height: 1.4, lights: 0.3 }), a, [0, 0, 0], Y)),
      ]; };
    const arm = [
      ...P("paint", chamfer(block(5.6, 4.4, 30, 0, 0, 24), 0.6)), ...P("plate", block(6.4, 1.3, 17, 0, 1.9, 22, 0.3), block(6.4, 1.3, 17, 0, -1.9, 22, 0.3)),
      ...P("metal", cyl(0.6, 26, [3.2, 0, 11], [0, 0, 1]), cyl(0.6, 26, [-3.2, 0, 11], [0, 0, 1])),
      ...P("paint", chamfer(cyl(8.6, 5, [0, -1.6, 44], Y), 0.8)), ...P("stripe", cyl(8.75, 0.8, [0, 0.6, 44], Y)), ...P("dark", cyl(6, 2, [0, -3.2, 44], Y)), ...P("glow", cyl(3.2, 0.6, [0, -3.5, 44], Y)),
    ];
    const ringSeg = [
      ...P("paint", chamfer(block(p.ring * 0.8, 5, 4, 0, 0, p.ring, 0), 0.7)), ...P("plate", block(p.ring * 0.62, 5.8, 1.6, 0, 0, p.ring + 1.7, 0.3)),
      ...P("glow", block(p.ring * 0.5, 0.5, 0.5, 0, 0, p.ring + 2.55), block(p.ring * 0.5, 0.4, 0.4, 0, 1.6, p.ring - 2.1)), ...P("metal", block(3.4, 7, 5.6, p.ring * 0.4, 0, p.ring - 0.3, 0.5)),
    ];
    return {
      mounts: [0, 120, 240].map((a) => { const t = (a * Math.PI) / 180; return { at: [Math.sin(t) * 44, 3.4, Math.cos(t) * 44], up: [0, 1, 0] }; }),
      parts: [
        { id: "body", label: "Spindle", make: () => { const h = half(); return [...h, ...my(h), ...[0, 120, 240].flatMap((a) => turned(arm, a, [0, 0, 0], Y)), ...P("metal", ...[0, 60, 120, 180, 240, 300].map((a) => cyl(0.9, 17, [Math.sin(a * Math.PI / 180) * 6.4, -8.5, Math.cos(a * Math.PI / 180) * 6.4], Y)))]; } },
        { id: "core", label: "Core (the weak point)", make: () => [...P("hot", up([[-5.4, 1.6], [-2.4, 4.4], [2.4, 4.4], [5.4, 1.6]]))] },
        { id: "ring", label: "Ring (turns)", make: () => [0, 45, 90, 135, 180, 225, 270, 315].flatMap((a) => turned(ringSeg, a, [0, 0, 0], Y)) },
      ] };
  },
};
