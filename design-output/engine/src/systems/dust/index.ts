// dust — specks of real space streaming past the ship. At cruise they are short
// dashes that sell speed; at warp speed the same specks are long lines. They must not
// flicker: a dash is longer than its way in one frame, so it slides instead of jumping,
// and never thinner than a pixel, it dims instead (fx/batch.ts).

import type * as THREE from "three";
import type { View } from "../../render/view.ts";
import { rng } from "../../core/math.ts";
import { Lines } from "../fx/batch.ts";
import { bent, mapped } from "../../render/bend.ts";

const N = 520;
const DEPTH = 1400; // the specks cycle through this depth
const NEAR = 30; // and pass this far behind the ship before wrapping

export interface Dust { object: THREE.Object3D; update(v: View, pix: number): void }

export function createDust(): Dust {
  const r = rng(7), at: number[][] = [];
  for (let i = 0; i < N; i++) {
    // a tube round the flight path, kept clear of the ship's lane
    const a = r() * Math.PI * 2, rad = 9 + Math.pow(r(), 0.7) * 180;
    at.push([Math.cos(a) * rad, Math.sin(a) * rad * 0.8, r() * DEPTH]);
  }
  const lines = new Lines(N);
  return {
    object: lines.mesh,
    update(v, pix) {
      lines.begin(pix); lines.bend = bent.on ? mapped : null;
      if (v.speed > 1) {
        const warp = v.speed > 2000, len = Math.min(420, Math.max(v.speed * 0.014, Math.min(6, v.speed * 0.045))), bright = warp ? 1.5 : 0.5, w = warp ? 0.09 : 0.035;
        for (const [x, y, z0] of at) {
          const z = ((z0 + v.travel) % DEPTH) - DEPTH + NEAR;
          // fade in far away, fade out as they pass the camera
          const f = Math.min(1, (z + DEPTH - NEAR) / 300) * Math.min(1, (NEAR - z) / 12) * bright;
          lines.add(x, y, z, x, y, z - len, w, w, [0.75, 0.87, 1], f, f * 0.08);
        }
      }
      lines.end();
    },
  };
}
