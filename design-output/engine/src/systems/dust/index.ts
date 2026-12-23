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
      const m = v.level?.m;
      if (m?.arena) {
        // flying freely: the specks stand in the world, in a block that goes with you, and you fly past them any way you like
        const L = v.level!, c = Math.cos(L.look), s = Math.sin(L.look), B = m.mode === 6 ? 340 : 240, wrap = (q: number) => q - B * Math.round(q / B), gx = m.gv[0], gz = m.gv[1], V = Math.hypot(gx, gz) || 1, k = Math.min(9, V * 0.03 * Math.max(1, V / 110)) / V;
        for (let i = 0; i < N; i++) {
          const q = at[i], x = wrap(q[0] * 1.9 - L.x), y = wrap(q[1] * 2.3 - v.ship.pos[1]), z = wrap(q[2] - L.d), D = Math.hypot(x, y, z), f = Math.min(1, Math.max(0, (B * 0.5 - D) / 40)) * Math.min(1, Math.max(0, (D - 6) / 8)) * 0.55; if (f <= 0) continue;
          // the world's x and d → the picture's: right of you, and ahead (−z)
          const px = x * c + z * s, pz = x * s - z * c, vx = (gx * c + gz * s) * k, vz = (gx * s - gz * c) * k, Y = v.ship.pos[1] + y; lines.bend = null;
          lines.add(px, Y, pz, px + vx, Y, pz + vz, 0.04, 0.04, [0.75, 0.87, 1], f, f * 0.1);
        }
      } else if (v.speed > 1) {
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
