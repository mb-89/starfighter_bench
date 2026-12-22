// flak.ts — a field of flak: a place in space that burns, long before you get there. The dreadnought's guns put a
// stream of tracers into it, and every tracer ends in a burst, so you see what fires, where to, and what waits there.
// A pure function of the time and of where you are: nothing here is kept, so a paused frame stands still.
import type { Lines, Sprites, RGB } from "./batch.ts";
import { SP } from "./batch.ts";
import type { Flash } from "./index.ts";
import { DREAD, FLAK } from "../../sim/mission/level1.ts";
import { clamp, rng } from "../../core/math.ts";

const GOLD: RGB = [1, 0.7, 0.28], HOT: RGB = [2.2, 1.7, 1.05], WARM: RGB = [1, 0.94, 0.8];
/** The guns that lay it: on both prongs, in their own places [x, y, behind the tips]. */
const GUNS = [[-74, 34, 90], [74, 30, 60], [-96, 8, 160], [96, 12, 200], [-70, -26, 40], [72, -30, 120], [-110, 40, 330], [108, 44, 300]];
const SHOTS = 400, SPEED = 720, PERIOD = 3.3, LIFE = 1.15;

export function flak(d: number, sx: number, sy: number, sec: number, lines: Lines, sprites: Sprites, flashes: Flash[]) {
  const on = clamp((d - FLAK.seen) / 60) * clamp((FLAK.to + 30 - d) / 60);
  if (on <= 0) return;
  const away = DREAD - d, lift = away > 1500 ? (away - 1500) * 0.86 : 0; // the hull is drawn nearer than it is while it is far (systems/level)
  for (let i = 0; i < SHOTS; i++) {
    const at = sec / PERIOD + i / SHOTS + (i * 0.618) % 1, n = Math.floor(at), r = rng(i * 977 + n * 7919), t = (at - n) * PERIOD;
    if (r() > on) continue;
    // where it goes off: more at the front edge, which is a wall
    const D = FLAK.at + (FLAK.to - FLAK.at) * r() ** 1.25, x = (r() * 2 - 1) * FLAK.x, y = (r() * 2 - 1) * FLAK.y, z = d - D;
    if (z > 6) continue;
    const s = (0.75 + r() * r() * 1.5) * (1 + clamp(-z / 1500) * 0.9), g0 = GUNS[i % GUNS.length], gx = g0[0], gy = g0[1], gz = d - DREAD - g0[2] + lift;
    const len = Math.hypot(x - gx, y - gy, z - gz), fly = Math.min(PERIOD - LIFE, len / SPEED);
    if (t < fly) {
      // the tracer: a short bright streak on its way from the gun
      const k = t / fly, k0 = Math.max(0, k - 46 / len), p = (q: number) => [gx + (x - gx) * q, gy + (y - gy) * q, gz + (z - gz) * q], a = p(k0), b = p(k);
      if (b[2] < 0) lines.add(a[0], a[1], a[2], b[0], b[1], b[2], 0.1, 0.42, GOLD, 0.15, 2.4, 0.5);
      if (t < 0.09) sprites.add(SP.flash, gx, gy, gz, 26, t / 0.09, r(), 0, HOT);
      continue;
    }
    const q = t - fly; if (q > LIFE) continue;
    // it must not blind you: what goes off right in front of you is thin
    const near = Math.hypot(x - sx, y - sy) < 15 ? clamp((-z - 14) / 60) : 1, r1 = rng(i * 131 + n * 17); if (near <= 0) continue;
    if (q < 0.13) { sprites.add(SP.flash, x, y, z, 13 * s, q / 0.13, r1(), 0, HOT, near); sprites.add(SP.glow, x, y, z, 9 * s, 0, 0, 0, HOT, (1 - q / 0.13) * near); if (z > -160) flashes.push({ x, y, z, g: 0.7 * (1 - q / 0.13), c: WARM }); }
    const far = z < -420, puffs = far ? 2 : 4;
    for (let k = 0; k < puffs; k++) { const u = q / (LIFE * (0.6 + r1() * 0.4)), an = r1() * 6.283, o = (0.5 + 1.6 * Math.sqrt(q)) * s, S = (1.7 + r1() * 1.3 + q * 1.7) * s, sd = r1(); if (u < 1) sprites.add(SP.fire, x + Math.cos(an) * o, y + Math.sin(an) * o, z + sd * 2, S, 0.06 + u * 0.9, sd, an + q, WARM, 1.25, near); }
    if (!far && q < 0.5) for (let k = 0; k < 7; k++) { const an = r1() * 6.283, el = r1() * 2 - 1, v = (16 + r1() * 34) * s, q0 = Math.max(0, q - 0.05), c = Math.sqrt(1 - el * el); lines.add(x + Math.cos(an) * c * v * q0, y + Math.sin(an) * c * v * q0, z + el * v * q0, x + Math.cos(an) * c * v * q, y + Math.sin(an) * c * v * q, z + el * v * q, 0.02, 0.09, GOLD, 0.2, 2.6 * (1 - q / 0.5) * near, 0.5); }
  }
  // splinters still glowing, all through it: they stand in space and you fly through them
  const box = 130;
  for (let i = 0; i < 460; i++) {
    const r = rng(i * 53 + 3), D = d + ((((r() * box - d) % box) + box) % box); if (D < FLAK.at || D > FLAK.to) continue;
    const x = (r() * 2 - 1) * 62 + Math.sin(sec * 0.6 + i) * 1.5, y = (r() * 2 - 1) * 40, z = d - D, an = r() * 6.283, l = 0.25 + r() * 0.8, g = (0.5 + r() * 1.5) * (0.7 + 0.3 * Math.sin(sec * (6 + r() * 9) + i)) * clamp((box - (D - d)) / 40);
    lines.add(x, y, z, x + Math.cos(an) * l, y + Math.sin(an) * l, z + l * 0.6, 0.05, 0.1, GOLD, g * 0.7, g * 1.5, 0.6);
  }
  // the haze over all of it, lit from inside: what makes it one place from far away
  for (let i = 0; i < 26; i++) {
    const r = rng(i * 37 + 11), z = d - (FLAK.at + r() * (FLAK.to - FLAK.at)); if (z > -50) continue;
    sprites.add(SP.glow, (r() * 2 - 1) * FLAK.x * 0.9, (r() * 2 - 1) * FLAK.y * 0.8, z, 80 + r() * 90, 0, 0, 0, [0.5, 0.27, 0.12], (0.16 + 0.05 * Math.sin(sec * (3 + r() * 5) + i)) * on * clamp((-z - 50) / 80));
  }
}
