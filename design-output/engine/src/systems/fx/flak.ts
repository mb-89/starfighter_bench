// flak.ts — flak: a place in space that burns, whether you are near or not. Whoever lays it puts a stream of tracers
// into it, and every tracer ends in a burst, so you see what fires, where to, and what waits there. The carrier
// lays the large field in front of its flank as soon as it has seen you; every frigate lays one round its own hull and takes it along.
// A pure function of the time and of where you are: nothing here is kept, so a paused frame stands still.
import type { Lines, Sprites, RGB } from "./batch.ts";
import { SP } from "./batch.ts";
import type { Flash } from "./index.ts";
import { rail, mapped } from "../../render/bend.ts";
import { FLAK } from "../../sim/mission/level1.ts";
import { FRIGATE } from "../../sim/mission/player.ts";
import { clamp, lerp, rng } from "../../core/math.ts";

const GOLD: RGB = [1, 0.7, 0.28], HOT: RGB = [2.2, 1.7, 1.05], WARM: RGB = [1, 0.94, 0.8];
/** The guns that lay the large field: along the carrier's near flank, in its own frame. */
const GUNS = Array.from({ length: 14 }, (_, i) => [1050 - i * 300 + (i % 3) * 60, i % 2 ? 150 : -120, 6]);
const W = [0, 0, 0];
const SHOTS = 400, SPEED = 1500, PERIOD = 3.3, LIFE = 1.15;

interface Out { sx: number; sy: number; lines: Lines; sprites: Sprites; flashes: Flash[] }

/** One burst, q seconds old. r: its own dice. */
function burst(o: Out, x: number, y: number, z: number, s: number, q: number, life: number, r: () => number) {
  // it must not blind you: what goes off right in front of you is thin
  const near = Math.hypot(x - o.sx, y - o.sy) < 15 ? clamp((-z - 14) / 60) : 1; if (near <= 0) return;
  if (q < 0.13) { o.sprites.add(SP.flash, x, y, z, 13 * s, q / 0.13, r(), 0, HOT, near); o.sprites.add(SP.glow, x, y, z, 9 * s, 0, 0, 0, HOT, (1 - q / 0.13) * near); if (z > -160) o.flashes.push({ x, y, z, g: 0.7 * (1 - q / 0.13), c: WARM }); }
  const far = z < -420, puffs = far ? 2 : 4;
  for (let k = 0; k < puffs; k++) { const u = q / (life * (0.6 + r() * 0.4)), an = r() * 6.283, d = (0.5 + 1.6 * Math.sqrt(q)) * s, S = (1.7 + r() * 1.3 + q * 1.7) * s, sd = r(); if (u < 1) o.sprites.add(SP.fire, x + Math.cos(an) * d, y + Math.sin(an) * d, z + sd * 2, S, 0.06 + u * 0.9, sd, an + q, WARM, 1.25, near); }
  if (!far && q < 0.5) for (let k = 0; k < 7; k++) { const an = r() * 6.283, el = r() * 2 - 1, v = (16 + r() * 34) * s, q0 = Math.max(0, q - 0.05), c = Math.sqrt(1 - el * el); o.lines.add(x + Math.cos(an) * c * v * q0, y + Math.sin(an) * c * v * q0, z + el * v * q0, x + Math.cos(an) * c * v * q, y + Math.sin(an) * c * v * q, z + el * v * q, 0.02, 0.09, GOLD, 0.2, 2.6 * (1 - q / 0.5) * near, 0.5); }
}

/** The carrier's field. */
export function flak(d: number, sx: number, sy: number, sec: number, lines: Lines, sprites: Sprites, flashes: Flash[]) {
  if (d > FLAK.to + 30 || d < FLAK.seen) return;
  // the first salvos, then more and more of it
  const o = { sx, sy, lines, sprites, flashes }, end = clamp((FLAK.to + 30 - d) / 60), on = (0.12 + 0.88 * clamp((d - FLAK.seen) / 500)) * lerp(0.55, 1, clamp(1 - (FLAK.at - d - 600) / 1400)) * end;
  const bend = lines.bend; lines.bend = sprites.bend = null; // a gun stands in the world, its burst beside your way: both are put in place here
  for (let i = 0; i < SHOTS; i++) {
    const at = sec / PERIOD + i / SHOTS + (i * 0.618) % 1, n = Math.floor(at), r = rng(i * 977 + n * 7919), t = (at - n) * PERIOD;
    if (r() > on) continue;
    // where it goes off: more at the front edge, which is a wall
    const D = FLAK.at + (FLAK.to - FLAK.at) * r() ** 1.25, B = mapped((r() * 2 - 1) * FLAK.x, (r() * 2 - 1) * FLAK.y, d - D), x = B[0], y = B[1], z = B[2];
    if (z > 6) continue;
    const s = (0.75 + r() * r() * 1.5) * (1 + clamp(-z / 3000) * 2.6), G0 = GUNS[i % GUNS.length], g0 = rail.world(G0[0], G0[1], G0[2], W), gx = g0[0], gy = g0[1], gz = g0[2];
    const len = Math.hypot(x - gx, y - gy, z - gz), fly = Math.min(PERIOD - LIFE, len / SPEED), wide = 1 + clamp(-gz / 4000) * 3;
    if (t < fly) {
      // the tracer: a short bright streak on its way from the gun
      const k = t / fly, k0 = Math.max(0, k - 90 / len), p = (q: number) => [gx + (x - gx) * q, gy + (y - gy) * q, gz + (z - gz) * q], a = p(k0), b = p(k);
      if (b[2] < 0) lines.add(a[0], a[1], a[2], b[0], b[1], b[2], 0.1 * wide, 0.42 * wide, GOLD, 0.15, 2.4, 0.5);
      if (t < 0.09) sprites.add(SP.flash, gx, gy, gz, 26 * wide, t / 0.09, r(), 0, HOT);
    } else if (t - fly < LIFE) burst(o, x, y, z, s, t - fly, LIFE, rng(i * 131 + n * 17));
  }
  lines.bend = sprites.bend = bend;
  // splinters still glowing, all through it: they stand in space, shine evenly, and you fly through them
  const box = 130;
  for (let i = 0; i < 380; i++) {
    const r = rng(i * 53 + 3), D = d + ((((r() * box - d) % box) + box) % box); if (D < FLAK.at || D > FLAK.to) continue;
    const x = (r() * 2 - 1) * 62, y = (r() * 2 - 1) * 40, z = d - D, an = r() * 6.283, l = 0.25 + r() * 0.8, g = (0.5 + r() * 1.3) * clamp((box - (D - d)) / 50) * clamp((D - d) / 6);
    lines.add(x, y, z, x + Math.cos(an) * l, y + Math.sin(an) * l, z + l * 0.6, 0.05, 0.1, GOLD, g * 0.7, g * 1.4, 0.6);
  }
  // the haze over all of it: what makes it one place from far away
  for (let i = 0; i < 26; i++) {
    const r = rng(i * 37 + 11), z = d - FLAK.at - r() * (FLAK.to - FLAK.at); if (z > -50) continue;
    sprites.add(SP.glow, (r() * 2 - 1) * FLAK.x * 0.9, (r() * 2 - 1) * FLAK.y * 0.8, z, 80 + r() * 90, 0, 0, 0, [0.5, 0.27, 0.12], 0.17 * on * clamp((-z - 50) / 80));
  }
}

/** A frigate's own: short tracers out of its hull, bursts all round it. (x, y, z): where it is drawn; vd: its speed. */
export function screen(id: number, x: number, y: number, z: number, vd: number, sx: number, sy: number, sec: number, lines: Lines, sprites: Sprites, flashes: Flash[]) {
  if (z > FRIGATE.flak.z + 10) return;
  const o = { sx, sy, lines, sprites, flashes }, N = 84, P = 1.75, fly = 0.42, life = 1.1, f = FRIGATE.flak;
  for (let i = 0; i < N; i++) {
    const at = sec / P + i / N + (i * 0.618) % 1, n = Math.floor(at), r = rng(id * 3571 + i * 977 + n * 7919), t = (at - n) * P;
    const an = r() * 6.283, el = r() * 2 - 1, c = Math.sqrt(1 - el * el), R = 0.62 + r() * 0.38;
    const bx = x + Math.cos(an) * c * f.x * R, by = y + Math.sin(an) * c * f.y * R, bz = z + el * f.z * R;
    if (t < fly) {
      const gx = x + (Math.cos(an) > 0 ? 4 : -4), gy = y + (Math.sin(an) > 0 ? 11 : -11), gz = z + el * 62, k = t / fly, k0 = Math.max(0, k - 0.35), p = (q: number) => [gx + (bx - gx) * q, gy + (by - gy) * q, gz + (bz - gz) * q], a = p(k0), b = p(k);
      if (b[2] < 2) lines.add(a[0], a[1], a[2], b[0], b[1], b[2], 0.05, 0.2, GOLD, 0.15, 2.2, 0.5);
      if (t < 0.08) sprites.add(SP.flash, gx, gy, gz, 5, t / 0.08, r(), 0, HOT);
    } else if (t - fly < life) burst(o, bx, by, bz + vd * (t - fly), 0.6 + r() * 0.7, t - fly, life, rng(id + i * 131 + n * 17)); // the smoke stays behind
  }
}
