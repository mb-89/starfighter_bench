// draftc2.js — Draft C, refined: the owner's sketch with the same shape and proportions, its corners
// softened, the wings given a real section, and fittings (canopy frame, hatches, vents, lights).
// Everything is in draftc.js behind two sliders (Refinements: softened lines, fittings); this
// file only turns them on, so there is one design to maintain.
import { model as c } from "./draftc.js";

const on = { smooth: 0.55, detail: 1, frontSlope: 2.6, flare: 0.1 };
export const model = {
  ...c,
  name: "Starfighter: Draft C, refined",
  note: "The same ship as Draft C: softened corners, a curved front on the side blocks, wing sections, fittings. Refinements → Softened lines / Fittings.",
  params: c.params.map((p) => (p.id in on ? { ...p, def: on[p.id] } : p)),
};
