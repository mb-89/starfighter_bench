// sky — the far background, drawn around a camera at the origin (so it never
// gets closer). Variants plug in here; flip them from the dev panel.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { register } from "../../core/variants.ts";
import { vnorm, type V3 } from "../../core/math.ts";
import { createBandSky } from "./band.ts";
import { createSeedSky } from "./seed.ts";

/** Where the light comes from: up and to the right, a little behind you. */
export const SUN_DIR: V3 = vnorm([0.6, 0.55, 0.35]);

export interface SkyImpl {
  object: THREE.Object3D;
  update(v: View): void;
  dispose(): void;
}

const MAKERS: Record<string, () => SkyImpl> = {
  band: createBandSky,
  seed: createSeedSky,
};

register("sky", "Sky", [
  { id: "band", label: "Galaxy band", note: "galaxy band, three distinct nebulae, two star layers with slight parallax" },
  { id: "seed", label: "Seed stars", note: "the seed's scrolling white starfield on black" },
]);

export const createSky = (id: string): SkyImpl => (MAKERS[id] ?? createBandSky)();
