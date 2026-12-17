// lights.ts — a handful of point lights that pulse and die.
//
// An explosion that does not light the hull next to it is a sticker. These are
// real lights, so every lit model in the scene answers a blast or a muzzle flash
// for free. They are created up front and parked at zero intensity — the number
// of lights is baked into every lit shader, so it must never change at runtime.
//
// BRIGHTNESS. `intensity` is in units a caller can picture: how much brightness
// the light adds to a white surface facing it at a QUARTER of its range (1 ≈ as
// bright again as the sun makes it; 3 and it blooms). Falloff is physical
// (inverse-square) and is windowed to zero at `range`.
import * as THREE from "three";
import type { RenderCtx } from "../layer.ts";
import { WORLD, SHIP } from "./sprites.ts";

export interface Lights {
  /** Rail space. `shipX/Y` is where the ship is right now (a SHIP-anchored light keeps its offset from it). */
  add(x: number, y: number, z: number, color: number, intensity: number, range: number, life: number, anchor: number, shipX: number, shipY: number): void;
  frame(dt: number, speed: number, shipX: number, shipY: number): void;
  flush(): void;
}

interface Lamp {
  light: THREE.PointLight;
  x: number; y: number; z: number; // rail space (SHIP: x/y are offsets from the ship)
  anchor: number;
  peak: number; // candela at birth
  age: number;
  life: number; // 0 = parked
}

/** Two pulses this close together, in the same frame of reference, are the same light (a gatling's muzzle). */
const SAME_SPOT = 2;

export function createLights(ctx: RenderCtx, count: number): Lights {
  const lamps: Lamp[] = [];
  for (let i = 0; i < count; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 10, 2);
    ctx.scene.add(light);
    lamps.push({ light, x: 0, y: 0, z: 0, anchor: WORLD, peak: 0, age: 0, life: 0 });
  }

  const now = (l: Lamp): number => {
    if (l.life <= 0) return 0;
    const k = 1 - l.age / l.life;
    return l.peak * k * k;
  };

  return {
    add(x, y, z, color, intensity, range, life, anchor, shipX, shipY) {
      const quarter = range * 0.25;
      const peak = intensity * Math.PI * quarter * quarter;
      const lx = anchor === SHIP ? x - shipX : x, ly = anchor === SHIP ? y - shipY : y;
      // a stream of flashes at one muzzle refreshes one lamp instead of taking them all
      let pick: Lamp | null = null;
      for (const l of lamps) {
        if (l.life > 0 && l.anchor === anchor && Math.hypot(l.x - lx, l.y - ly, l.z - z) < SAME_SPOT) { pick = l; break; }
      }
      if (!pick) {
        // otherwise the weakest lamp makes way (a parked one counts as zero)
        let weakest = Infinity;
        for (const l of lamps) {
          const power = now(l);
          if (power < weakest) { weakest = power; pick = l; }
        }
      }
      if (!pick || now(pick) > peak) return; // what is already burning there outshines this
      pick.x = lx; pick.y = ly; pick.z = z;
      pick.anchor = anchor;
      pick.peak = peak;
      pick.age = 0;
      pick.life = life;
      pick.light.color.setHex(color);
      pick.light.distance = range;
      pick.light.intensity = peak;
      pick.light.position.set(x, y, -z);
    },

    frame(dt, speed, shipX, shipY) {
      for (const l of lamps) {
        if (l.life <= 0) continue;
        l.age += dt;
        if (l.age >= l.life) {
          l.life = 0;
          l.light.intensity = 0;
          continue;
        }
        if (l.anchor === WORLD) l.z -= speed * dt;
        const riding = l.anchor === SHIP;
        l.light.position.set(riding ? shipX + l.x : l.x, riding ? shipY + l.y : l.y, -l.z);
        l.light.intensity = now(l);
      }
    },

    flush() {
      for (const l of lamps) {
        l.life = 0;
        l.light.intensity = 0;
      }
    },
  };
}
