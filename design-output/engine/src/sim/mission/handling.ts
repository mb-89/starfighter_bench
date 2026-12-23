// handling.ts — the ways the ship can handle, to choose from in the pause menu (docs/HANDLING.md). What the numbers in the code say is the first;
// the others are only what is different in them. The choice is in the numbers (params.ts), and those are in a replay: it stays exact.
import * as params from "../../core/params.ts"; import * as variants from "../../core/variants.ts"; import "./glide.ts"; import "./flight.ts";

export interface Handling { id: string; name: string; say: string; set: Record<string, number> }
export const HANDLINGS: Handling[] = [
  { id: "sharp", name: "Crosshair", say: "The stick moves the crosshair, the ship turns after it. Tuned by the marks of npm run handling: it stops turning when you let go, and flies where the nose points.", set: {} },
  { id: "jet", name: "Jet", say: "The stick turns the ship, as far as it is over; it flies where its nose points, leans into turns, and the horizon with it. You aim by turning.", set: {
    "fly.reach": 0.4, "fly.own": 0.6, "fly.follow": 3, "fly.fine": 2.4, "fly.edge": 1.6, "fly.in": 0.03, "fly.out": 0.2, "fly.cost": 0.03, "fly.hard": 1, "fly.steep": 60, "fly.tilt": 54, "fly.view": 4,
    "fly.torque": 45, "fly.spin": 5.3, "fly.jets": 80, "fly.wing": 45, "fly.most": 140, "fly.lean": 58, "fly.rolls": 7, "fly.horizon": 0.4, "way.follow": 8 } },
  { id: "before", name: "As before", say: "As it was before the test stand.", set: {
    "fly.own": 0,
    "glide.soft": 0,
    "way.near": 1,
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
