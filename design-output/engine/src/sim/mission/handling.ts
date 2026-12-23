// handling.ts — the ways the ship can handle, to choose from in the pause menu (docs/HANDLING.md). What the numbers in the code say is the first;
// the others are only what is different in them. The choice is in the numbers (params.ts), and those are in a replay: it stays exact.
import * as params from "../../core/params.ts"; import * as variants from "../../core/variants.ts"; import "./glide.ts"; import "./flight.ts";

export interface Handling { id: string; name: string; say: string; set: Record<string, number> }
export const HANDLINGS: Handling[] = [
  { id: "jet", name: "Jet", say: "The stick turns the ship. You aim by turning.", set: {} },
  { id: "sharp", name: "Crosshair", say: "The stick moves the crosshair, the ship turns after it.", set: {
    "fly.reach": 1, "fly.own": 0, "fly.follow": 6, "fly.fine": 3.9, "fly.edge": 1.4, "fly.in": 0.02, "fly.out": 0.16, "fly.hard": 0.8, "fly.steep": 51, "fly.tilt": 47, "fly.view": 5.7, "fly.torque": 23, "fly.spin": 3.5, "fly.jets": 70, "fly.wing": 55, "fly.most": 190, "fly.lean": 42, "fly.rolls": 8.5, "fly.horizon": 0.16, "way.follow": 7.5, "fly.off": 30, "way.view": 3.5, "way.free": 0.1, "way.rub": 0.8 } },
  { id: "before", name: "As before", say: "The handling until December 23.", set: {
    "fly.reach": 1, "fly.own": 0, "fly.horizon": 0.16, "fly.steady": 0, "fly.tight": 1, "fly.bite": 42, "fly.brake": 32, "way.canyon": 1, "way.catch": 190,
    "fly.cruise": 80, "fly.boost": 160, "fly.drift": 0, "glide.cruise": 125, "glide.boost": 1.3, "glide.kick": 0.9, "glide.drift": 0, "glide.keep": 0,
    "glide.soft": 0,
    "fly.rolls": 9,
    "fly.edge": 1,
    "way.hold": 16,
    "way.firm": 0,
    "way.follow": 0,
    "glide.turn": 1.15,
    "fly.off": 90,
    "fly.cost": 0.08,
    "fly.hard": 0,
    "way.rub": 0.6,
    "fly.soft": 0,
    "fly.let": 0,
    "way.free": 0.35,
    "way.view": 5,
    "way.carry": 0.25,
    "way.pull": 1.3,
    "fly.lean": 52,
    "fly.most": 150,
    "fly.wing": 85,
    "fly.jets": 45,
    "fly.spin": 3,
    "fly.torque": 16,
    "fly.view": 3.2,
    "fly.wait": 0,
    "fly.level": 1.1,
    "fly.tilt": 32,
    "fly.steep": 77,
    "fly.follow": 0,
    "fly.fine": 4,
    "fly.out": 0.24,
    "fly.in": 0.1,
    "glide.nose": 0.25,
    "glide.view": 7,
    "glide.still": 13,
    "glide.quick": 13,
    "glide.out": 0.24,
    "glide.in": 0.1,
  } },
];
const first = new Map<string, number>(); for (const h of HANDLINGS) for (const k of Object.keys(h.set)) first.set(k, params.def(k)!.def);
/** own: numbers somebody has moved by hand stay (on the workbench); else they are what the choice says, whatever an older version of the game left in this browser. */
export function handle(id: string, own = false) { const h = HANDLINGS.find((q) => q.id === id) ?? HANDLINGS[0]; for (const [k, v] of first) { params.rebase(k, h.set[k] ?? v); if (!own) params.set(k, h.set[k] ?? v, true); } }
/** For the game: the choices in the menu. */
export function choose(own: boolean, picked?: string, climb?: string) {
  variants.register("handling", "Handling", HANDLINGS.map((h) => ({ id: h.id, label: h.name, note: h.say }))); if (picked) variants.set("handling", picked); handle(variants.active("handling"), own);
  variants.register("climb", "To climb in open air", [{ id: "up", label: "Stick up", note: "The crosshair goes where the stick goes." }, { id: "back", label: "Stick back", note: "As in an aeroplane." }]); if (climb) variants.set("climb", climb);
  const flip = (id: string) => params.set("fly.flip", id === "back" ? 1 : 0, true); if (!own) flip(variants.active("climb"));
  variants.onChange((s, id) => { if (s === "handling") handle(id); if (s === "climb") flip(id); });
}
