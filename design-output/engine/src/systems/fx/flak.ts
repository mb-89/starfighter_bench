// flak.ts — flak: a place in space that burns, whether you are near or not. Whoever lays it puts a stream of tracers
// into it, and every tracer starts at the muzzle of a gun that is there and points that way, and ends in a burst: you see
// what fires, where to, and what waits there. The cruisers and the carrier's batteries lay the large field as soon as they
// have seen you, and keep firing round your way afterwards; a frigate's turrets lay one round its own hull and take it along.
// A pure function of the time and of where you are: nothing here is kept, so a paused frame stands still.
import { game } from "../blast/game.ts";
import type { Lines, Sprites, RGB } from "./batch.ts";
import { SP } from "./batch.ts";
import type { Flash } from "./index.ts";
import { rail, mapped } from "../../render/bend.ts";
import { FLAK, MOUTH } from "../../sim/mission/level1.ts";
import { FRIGATE } from "../../sim/mission/player.ts";
import { clamp, lerp, rng } from "../../core/math.ts";
import { gunFor } from "../../sim/mission/fleet.ts";
import { batteryMuzzle, sweep } from "../../render/guns.ts";
import { frameAt } from "../../sim/mission/rail.ts";
import type { Enemy } from "../../sim/mission/types.ts";
import { mountAt } from "../../sim/mission/foes.ts";

const GOLD: RGB = [1, 0.7, 0.28], HOT: RGB = [2.2, 1.7, 1.05], WARM: RGB = [1, 0.94, 0.8];
const W = [0, 0, 0], Fr = { x: 0, z: 0, h: 0 }, G = { p: [0, 0, 0] as [number, number, number], b: -1, n: 0 };
/** A place beside your way, in the carrier's frame. */
const onWay = (x: number, y: number, D: number): [number, number, number] => { frameAt(D, Fr); return [Fr.x + x * Math.cos(Fr.h), y, Fr.z - x * Math.sin(Fr.h)]; };
const SHOTS = 400, SPEED = 1500, PERIOD = 3.3, LIFE = 1.15;

interface Out { sx: number; sy: number; lines: Lines; sprites: Sprites; flashes: Flash[] }

/** One burst, q seconds old. r: its own dice. */
function burst(o: Out, x: number, y: number, z: number, s: number, q: number, life: number, r: () => number, id: number) {
  // it must not blind you: what goes off right in front of you is thin
  const near = Math.hypot(x - o.sx, y - o.sy) < 15 ? clamp((-z - 14) / 60) : 1; if (near <= 0) return;
  if (game.on) { game.flak(id, s, x, y, z, 0, q, near, !o.lines.bend); return; }
  if (q < 0.13) { o.sprites.add(SP.flash, x, y, z, 13 * s, q / 0.13, r(), 0, HOT, near); o.sprites.add(SP.glow, x, y, z, 9 * s, 0, 0, 0, HOT, (1 - q / 0.13) * near); if (z > -160) o.flashes.push({ x, y, z, g: 0.7 * (1 - q / 0.13), c: WARM }); }
  const far = z < -420, puffs = far ? 2 : 4;
  for (let k = 0; k < puffs; k++) { const u = q / (life * (0.6 + r() * 0.4)), an = r() * 6.283, d = (0.5 + 1.6 * Math.sqrt(q)) * s, S = (1.7 + r() * 1.3 + q * 1.7) * s, sd = r(); if (u < 1) o.sprites.add(SP.fire, x + Math.cos(an) * d, y + Math.sin(an) * d, z + sd * 2, S, 0.06 + u * 0.9, sd, an + q, WARM, 1.25, near); }
  if (!far && q < 0.5) for (let k = 0; k < 7; k++) { const an = r() * 6.283, el = r() * 2 - 1, v = (16 + r() * 34) * s, q0 = Math.max(0, q - 0.05), c = Math.sqrt(1 - el * el); o.lines.add(x + Math.cos(an) * c * v * q0, y + Math.sin(an) * c * v * q0, z + el * v * q0, x + Math.cos(an) * c * v * q, y + Math.sin(an) * c * v * q, z + el * v * q, 0.02, 0.09, GOLD, 0.2, 2.6 * (1 - q / 0.5) * near, 0.5); }
}

/** The carrier's field. gone: the guns that have been shot; they lay none. */
export function flak(d: number, sx: number, sy: number, sec: number, lines: Lines, sprites: Sprites, flashes: Flash[], gone: Set<number>) {
  if (d > FLAK.to + 30 || d < FLAK.seen) return;
  // the first salvos, then more and more of it
  const o = { sx, sy, lines, sprites, flashes }, end = clamp((FLAK.to + 30 - d) / 60), on = (0.12 + 0.88 * clamp((d - FLAK.seen) / 500)) * lerp(0.55, 1, clamp(1 - (FLAK.at - d - 600) / 1400)) * end;
  const bend = lines.bend; lines.bend = sprites.bend = null; // a gun stands in the world, its burst beside your way: both are put in place here
  for (let i = 0; i < SHOTS; i++) {
    const at = sec / PERIOD + i / SHOTS + (i * 0.618) % 1, n = Math.floor(at), r = rng(i * 977 + n * 7919), t = (at - n) * PERIOD;
    if (r() > on) continue;
    // where it goes off: more at the front edge, which is a wall
    const D = FLAK.at + (FLAK.to - FLAK.at) * r() ** 1.25, bx = (r() * 2 - 1) * FLAK.x, by = (r() * 2 - 1) * FLAK.y, B = mapped(bx, by, d - D), x = B[0], y = B[1], z = B[2];
    if (z > 6) continue;
    const s = (0.75 + r() * r() * 1.5) * (1 + clamp(-z / 3000) * 2.6), o3 = onWay(bx, by, D); gunFor(o3[0], o3[1], o3[2], (i * 0.618) % 1, G); if (gone.has(G.n)) continue; if (G.b >= 0) G.p = batteryMuzzle(G.b, d, sx, sy); const g0 = rail.world(G.p[0], G.p[1], G.p[2], W), gx = g0[0], gy = g0[1], gz = g0[2];
    const len = Math.hypot(x - gx, y - gy, z - gz), fly = Math.min(PERIOD - LIFE, len / SPEED), wide = 1 + clamp(-gz / 4000) * 3;
    if (t < fly) {
      // the tracer: a short bright streak on its way from the gun
      const k = t / fly, k0 = Math.max(0, k - 90 / len), p = (q: number) => [gx + (x - gx) * q, gy + (y - gy) * q, gz + (z - gz) * q], a = p(k0), b = p(k);
      if (b[2] < 0) lines.add(a[0], a[1], a[2], b[0], b[1], b[2], 0.1 * wide, 0.42 * wide, GOLD, 0.15, 2.4, 0.5);
      if (t < 0.09) sprites.add(SP.flash, gx, gy, gz, 26 * wide, t / 0.09, r(), 0, HOT);
    } else if (t - fly < LIFE) burst(o, x, y, z, s, t - fly, LIFE, rng(i * 131 + n * 17), i * 131 + n * 17);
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

/** What they fire at you while you pass, all the way in: bursts beside and above your way, never on it. A burst belongs to
 *  its place; how far you have come says how old it is. */
export function barrage(d: number, sx: number, sy: number, V: number, lines: Lines, sprites: Sprites, flashes: Flash[], gone: Set<number>) {
  if (d < FLAK.seen || d > MOUTH - 260) return;
  const o = { sx, sy, lines, sprites, flashes }, bend = lines.bend, step = 11; lines.bend = sprites.bend = null;
  for (let k = Math.floor((d - 60) / step); k * step < d + 620; k++) {
    const D = k * step; if (D < FLAK.seen + 200 || D > MOUTH - 120 || (D > FLAK.at - 60 && D < FLAK.to + 20)) continue;
    const r = rng(k * 613 + 5), t = (d - (D - 240 - r() * 340)) / Math.max(60, V); if (t < 0 || t > 4) continue;
    const top = r() < 0.4, bx = top ? (r() * 2 - 1) * 150 : (r() < 0.5 ? -1 : 1) * (92 + r() * 90), by = top ? (r() < 0.6 ? 1 : -1) * (74 + r() * 60) : (r() * 2 - 1) * 90, o3 = onWay(bx, by, D);
    gunFor(o3[0], o3[1], o3[2], r(), G); if (gone.has(G.n)) continue; if (G.b >= 0) G.p = batteryMuzzle(G.b, d, sx, sy);
    const g = rail.world(G.p[0], G.p[1], G.p[2], W), gx = g[0], gy = g[1], gz = g[2], B = rail.world(o3[0], o3[1], o3[2], W), x = B[0], y = B[1], z = B[2]; if (gz > 40 && z > -60) continue;
    const len = Math.hypot(x - gx, y - gy, z - gz), fly = len / 900, s = 1.1 + r() * 1.3, wide = 1 + clamp(-gz / 4000) * 3;
    // three rounds to a burst of fire, one behind the other
    for (let n = 0; n < 3; n++) {
      const u = t - n * 0.09; if (u < 0) continue; const jx = (r() - 0.5) * 16, jy = (r() - 0.5) * 16;
      if (u < fly) { const q = u / fly, q0 = Math.max(0, q - 60 / len), a = [gx + (x + jx - gx) * q0, gy + (y + jy - gy) * q0, gz + (z - gz) * q0], b = [gx + (x + jx - gx) * q, gy + (y + jy - gy) * q, gz + (z - gz) * q]; if (b[2] < 2) lines.add(a[0], a[1], a[2], b[0], b[1], b[2], 0.1 * wide, 0.36 * wide, GOLD, 0.2, 2.6, 0.5); if (u < 0.09) sprites.add(SP.flash, gx, gy, gz, G.b >= 0 ? 34 * wide : 13 * wide, u / 0.09, r(), 0, HOT); }
      else if (u - fly < LIFE) burst(o, x + jx, y + jy, z, s * 0.8, u - fly, LIFE, rng(k * 131 + n * 17), k * 131 + n * 17 + 7e5);
    }
  }
  lines.bend = sprites.bend = bend;
}

/** A frigate's own: every turret it still has sweeps the sky on its side; its rounds go off where the ship's field ends. */
export function screen(e: Enemy, guns: Enemy[], z: number, sx: number, sy: number, sec: number, lines: Lines, sprites: Sprites, flashes: Flash[]) {
  if (z > FRIGATE.flak.z + 10) return;
  const o = { sx, sy, lines, sprites, flashes }, N = 11, P = 1.75, fly = 0.34, life = 1.1, f = FRIGATE.flak;
  for (const g of guns) {
    const m = mountAt(e, g.mi), px = m.x, py = m.y + m.up * 2.7, pz = z - (m.d - e.d);
    for (let i = 0; i < N; i++) {
      const at = sec / P + i / N + g.mi * 0.013, n = Math.floor(at), r = rng(e.id * 3571 + g.mi * 311 + i * 977 + n * 7919), t = (at - n) * P, v = sweep(e.id, g.mi, m.up, sec - t);
      const ax = (px - e.x) / f.x, ay = (py - e.y) / f.y, az = (pz - z) / f.z, vx = v[0] / f.x, vy = v[1] / f.y, vz = v[2] / f.z, A = vx * vx + vy * vy + vz * vz, B = ax * vx + ay * vy + az * vz, C = ax * ax + ay * ay + az * az - 1;
      const L = ((-B + Math.sqrt(Math.max(0, B * B - A * C))) / A) * (0.55 + r() * 0.45), j = L * 0.09, bx = px + v[0] * L + (r() - 0.5) * j, by = py + v[1] * L + (r() - 0.5) * j, bz = pz + v[2] * L + (r() - 0.5) * j;
      if (t < fly) {
        const gx = px + v[0] * 5, gy = py + v[1] * 5, gz = pz + v[2] * 5, k = t / fly, k0 = Math.max(0, k - 0.35), p = (q: number) => [gx + (bx - gx) * q, gy + (by - gy) * q, gz + (bz - gz) * q], a = p(k0), b = p(k);
        if (b[2] < 2) lines.add(a[0], a[1], a[2], b[0], b[1], b[2], 0.05, 0.2, GOLD, 0.15, 2.2, 0.5);
        if (t < 0.08) sprites.add(SP.flash, gx, gy, gz, 5, t / 0.08, r(), 0, HOT);
      } else if (t - fly < life) burst(o, bx, by, bz + e.vd * (t - fly), 0.6 + r() * 0.7, t - fly, life, rng(e.id + g.mi * 97 + i * 131 + n * 17), e.id * 53 + g.mi * 97 + i * 131 + n * 17 + 9e5); // the smoke stays behind
    }
  }
}
