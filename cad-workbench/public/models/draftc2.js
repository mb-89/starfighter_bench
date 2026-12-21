// Draft C, refined, with the "Chisel" front: a low wedge, a raked mouth with gill slats, a slit visor under a brow.
// The design is draftc.js (hull, wings, guns, fittings) and fronts.js (the noses); this only sets the sliders.
import { model as c } from "./draftc.js";

const on = { front: 1, smooth: 0.4, detail: 1, frontSlope: 2.6, flare: 0.1, gunW: 0.92, gunH: 0.8, gunLen: 3.6, barrelR: 0.215, barrelLen: 6.4 };
export const model = {
  ...c,
  name: "Starfighter: Draft C, refined (Chisel)",
  note: "Draft C with softened lines, heavy guns and a new front: a low wedge, a raked mouth with gill slats, a slit visor under a brow.",
  params: c.params.map((q) => (q.id in on ? { ...q, def: on[q.id] } : q)),
};
