// Draft C, refined, with the "Fork" front: a split bow with the grille between its prongs, a narrow fighter canopy.
// The design is draftc.js (hull, wings, guns, fittings) and fronts.js (the noses); this only sets the sliders.
import { model as c } from "./draftc.js";

const on = { front: 3, smooth: 0.4, detail: 1, frontSlope: 2.6, flare: 0.1 };
export const model = {
  ...c,
  name: "Starfighter: Draft C, refined (Fork)",
  note: "Draft C with softened lines, heavy guns and a new front: a split bow with the grille between its prongs, a narrow fighter canopy.",
  params: c.params.map((q) => (q.id in on ? { ...q, def: on[q.id] } : q)),
};
