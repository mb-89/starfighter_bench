// planet — the body you nearly hit when you drop out of warp, then fly above. Variants
// plug in here; flip them from the panel to compare.
import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { register, active } from "../../core/variants.ts";
import { createFirst } from "./first.ts";
import { createCrisp } from "./crisp.ts";
import { createMadePlanet } from "./made.ts";

export interface PlanetImpl { scene: THREE.Scene; update(v: View, pix: number): void; dispose?(): void }
export type Planet = PlanetImpl;

register("planet", "Planet", [
  { id: "crisp", label: "Crisp", note: "large forms computed once into a map of smooth fields; coasts, relief and clouds decided per pixel, down to the pixel" },
  { id: "made", label: "Made once", note: "surface and clouds generated from the spec once (CPU, background), drawn from textures plus fine noise near you" },
  { id: "first", label: "First", note: "the first planet, for comparison" },
]);

/** The planet of the active variant, made when it is first wanted. */
export function createPlanet(gl: THREE.WebGLRenderer): PlanetImpl {
  const make: Record<string, () => PlanetImpl> = { crisp: () => createCrisp(gl), made: createMadePlanet, first: createFirst };
  let id = "", now: PlanetImpl | null = null;
  const get = () => { const want = active("planet"); if (!now || want !== id) { now?.dispose?.(); id = want; now = (make[id] ?? make.crisp)(); } return now; };
  return { get scene() { return get().scene; }, update(v, pix) { get().update(v, pix); } };
}
