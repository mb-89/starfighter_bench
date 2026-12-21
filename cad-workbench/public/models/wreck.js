// wreck.js — the frigate, broken: the same hull cut by a jagged surface into a bow and a
// stern, its burnt inside showing decks and ribs. The level flies between the halves.
import { FLEET, kit } from "./fleetlib.js";
import { frigate, FRIGATE_PARAMS } from "./frigate.js";
export const model = {
  name: "Fleet: wreck of a frigate", units: "m", game: { scale: 0.5, tolerance: 0.12, wear: { panel: 6.5, windows: 0, edge: 0.6, grime: 1 } },
  params: FRIGATE_PARAMS, palette: () => ({ ...FLEET, glow: { h: 0.02, s: 0.2, l: 0.03 }, hot: { h: 0.02, s: 0.1, l: 0.02 }, heat: { h: 0.02, s: 0.1, l: 0.03 }, plate: { h: 0.1, s: 0.12, l: 0.4 } }),
  build(R, p) {
    const K = kit(R), { P, block, cyl, sidePlate, rng } = K;
    const cut = (sgn) => { // everything on one side of a jagged line (z, y)
      const r = rng(7), edge = [];
      for (let y = -110; y <= 110; y += 9) edge.push([44 + (r() - 0.5) * 34 + y * 0.35, y + (r() - 0.5) * 5]);
      return () => sidePlate([...edge, [sgn * 700, 110], [sgn * 700, -110]], 400);
    };
    const half = (sgn) => {
      const tool = cut(sgn), out = [];
      for (const q of frigate(R, p)) { try { const s = q.shape.intersect(tool()); if (s) out.push({ shape: s, finish: q.finish }); } catch { /* nothing left on this side */ } }
      const r = rng(sgn + 9), w = p.beam / 2;
      for (let i = 0; i < 7; i++) out.push(...P("metal", block(w * 1.5, 1, 26 + r() * 26, 0, -24 + i * 8, 44 - sgn * -(6 + r() * 10)))); // torn decks
      for (let i = 0; i < 22; i++) out.push(...P(r() < 0.5 ? "metal" : "dark", cyl(0.5 + r() * 0.7, 14 + r() * 30, [(r() - 0.5) * w * 1.7, (r() - 0.5) * 50, 44 + sgn * 10], [(r() - 0.5) * 0.9, (r() - 0.5) * 0.9, -sgn])));
      return out;
    };
    return { parts: [{ id: "bow", label: "Bow", make: () => half(-1) }, { id: "stern", label: "Stern", make: () => half(1) }] };
  },
};
