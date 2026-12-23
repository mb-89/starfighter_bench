// models.ts — control models for the ship on a track: what the same buttons do. The actions a person has decide how hard a bend is, so a track is
// built for one of them (docs/TRACKS.md, "Control models"); on another its colours are others.
import * as params from "../../core/params.ts"; import { forget } from "./maker.ts"; import "./glide.ts";
export interface Model { id: string; name: string; say: string; set: Record<string, number> }
/** The first is what the game has and what new tracks get; "lean" is what the game had before, and what a track without a name for it was built for. */
export const MODELS: Model[] = [
  { id: "air", name: "A turns harder and slows", say: "Press A before a bend: the ship slows a little, and with the stick over it turns twice as hard.", set: { "glide.air": 0.3 } },
  { id: "lean", name: "A only turns harder", say: "As in the game before: A turns twice as hard, but does not slow the ship.", set: { "glide.air": 0 } },
];
export const modelOf = (id?: string): Model => MODELS.find((m) => m.id === id) ?? MODELS.find((m) => m.id === "lean")!;
let now = "";
/** From now on the ship handles like that. */
export function use(id?: string) { const m = modelOf(id); if (m.id === now) return; now = m.id; for (const [k, v] of Object.entries(m.set)) params.set(k, v, true); forget(); }
