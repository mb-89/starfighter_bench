// planet — the body you nearly hit when you drop out of warp, then fly above. Variants
// plug in here; flip them from the panel to compare.
import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { register, active, onChange } from "../../core/variants.ts";
import { createFirst } from "./first.ts";
import { createCrisp } from "./crisp.ts";

export interface PlanetImpl { scene: THREE.Scene; update(v: View, pix: number): void }
export type Planet = PlanetImpl;

register("planet", "Planet", [
  { id: "crisp", label: "Crisp", note: "large forms computed once into a map of smooth fields; coasts, relief and clouds decided per pixel, down to the pixel" },
  { id: "first", label: "First", note: "the first planet, for comparison" },
]);

export function createPlanet(gl: THREE.WebGLRenderer): PlanetImpl {
  const made: Record<string, PlanetImpl> = {};
  const get = () => { const id = active("planet"); return (made[id] ??= id === "first" ? createFirst() : createCrisp(gl)); };
  onChange(() => { /* picked up on the next frame */ });
  return { get scene() { return get().scene; }, update(v, pix) { get().update(v, pix); } };
}
