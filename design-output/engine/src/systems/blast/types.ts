// types.ts — what an explosion is: a few numbers. Everything that is drawn follows from them and from its age, so a paused,
// replayed or slowed frame shows the same. No three.js here; the simulation may use it too (throwing pieces).
import { rng, clamp } from "../../core/math.ts";
import { BOX, BEND, NT, PHASE, OPEN, GROUND, PIPE } from "./fluid.ts";

export type V3 = [number, number, number];
export interface Surround {
  /** how much air there is: 0 space, 1 on the ground */ air: number;
  /** the ground or a wall: the way it faces, and how far the explosion is from it. None: null */ wall?: { n: V3; h: number } | null;
  /** inside a tunnel: which way it runs, how wide it is (radius) */ pipe?: { dir: V3; r: number } | null;
  /** what falls, falls this way, and how strongly (m/s²); 0 in space */ g: number;
  /** damp air: the shock leaves a veil of mist behind it for a moment */ damp?: number;
  /** what the ground is made of: its dust, 0…1 */ dust?: V3;
}
/** One explosion. Lengths in metres, times in seconds. */
export interface Blast {
  id: number; // its dice: the same number, the same explosion
  x: number; y: number; z: number; vx: number; vy: number; vz: number; // where, and how it moved
  R: number; // how far its fire reaches: the size of it all
  fire: number; // 0: all blast (high explosive, flak) … 1: burning fuel
  soot: number; // how much smoke it leaves, 0…1
  heat: number; // how hot, K
  shock: number; // how strong the shock is, 1: as the size says
  bits: number; // glowing splinters, 1: as many as usual
  trails: number; // burning pieces that draw smoke
  tint?: V3; // smoke or gas of another colour
  last?: number; // the smoke is gone after this many seconds (0: as nature has it)
  /** 0: as it is … 1: hardly there. For what goes off between the player and something they have to see */ clear?: number;
  /** how the world lies in the picture (radians round the upright axis): the explosion turns with it */ turn?: number;
  /** in space: how fast its gas flies, 1 = as usual. Flak hangs in its place, so that a field of it can be read */ slow?: number;
  in: Surround;
}
export const G = 9.81;
/** What blew up → how it goes. s: the game's own size (1 = a fighter). */
export const KINDS = {
  drone: { name: "Drone", R: 3.6, fire: 0.45, soot: 0.5, heat: 2500, shock: 0.8, bits: 0.6, trails: 2 },
  fighter: { name: "Fighter", R: 6, fire: 0.65, soot: 0.8, heat: 2500, shock: 1, bits: 1, trails: 7 },
  missile: { name: "Missile", R: 4.6, fire: 0.15, soot: 0.45, heat: 2900, shock: 1.3, bits: 1, trails: 0 },
  flak: { name: "Flak burst", R: 3.2, fire: 0.08, soot: 0.7, heat: 2800, shock: 1, bits: 0.7, trails: 0 },
  rock: { name: "Asteroid", R: 7, fire: 0, soot: 0.9, heat: 1200, shock: 0.4, bits: 0.25, trails: 5 },
  gunship: { name: "Gunship", R: 20, fire: 0.7, soot: 0.9, heat: 2500, shock: 1, bits: 1.6, trails: 9 },
  frigate: { name: "Frigate", R: 42, fire: 0.75, soot: 1, heat: 2500, shock: 1, bits: 2.4, trails: 14 },
  reactor: { name: "Reactor", R: 80, fire: 0.5, soot: 0.5, heat: 5200, shock: 1.6, bits: 3, trails: 10 },
  carrier: { name: "Carrier", R: 700, fire: 0.8, soot: 1, heat: 2700, shock: 1.2, bits: 4, trails: 22 },
} as const;
export type Kind = keyof typeof KINDS;
export function make(kind: Kind, id: number, at: V3, inside: Surround, scale = 1, v: V3 = [0, 0, 0]): Blast {
  const k = KINDS[kind], r = rng(id * 7919 + 13); return { id, x: at[0], y: at[1], z: at[2], vx: v[0], vy: v[1], vz: v[2], R: k.R * scale * (0.94 + 0.12 * r()), fire: k.fire, soot: k.soot, heat: k.heat, shock: k.shock, bits: k.bits, trails: k.trails, tint: kind === "rock" ? [0.42, 0.38, 0.34] : undefined, in: inside };
}

/** A large thing does not go all at once: smaller explosions run along its hull, then it goes. Seconds until each. len: how long the hull is, along `dir`. */
export function chain(kind: Kind, id: number, at: V3, inside: Surround, scale = 1, dir: V3 = [0, 0, 1], v: V3 = [0, 0, 0]): { b: Blast; wait: number }[] {
  const main = make(kind, id, at, inside, scale, v), n = main.R < 14 || inside.pipe ? 0 : main.R < 30 ? 2 : main.R < 70 ? 5 : 9, r = rng(id * 131 + 3), out: { b: Blast; wait: number }[] = [], T = 0.22 * Math.sqrt(main.R);
  for (let i = 0; i < n; i++) { const u = (r() * 2 - 1) * 1.1 * main.R, w = () => (r() - 0.5) * main.R * 0.35, b = make(kind, id * 17 + i + 1, [at[0] + dir[0] * u + w(), at[1] + dir[1] * u + w(), at[2] + dir[2] * u + w()], inside, scale * (0.22 + 0.2 * r()), v); b.trails = 2; b.bits *= 0.5; if (inside.wall) { const h = inside.wall.h + (b.x - at[0]) * inside.wall.n[0] + (b.y - at[1]) * inside.wall.n[1] + (b.z - at[2]) * inside.wall.n[2]; b.in = { ...inside, wall: { n: inside.wall.n, h: Math.max(0.1 * b.R, h) } }; } const wait = T * (i / n) * (0.8 + 0.3 * r()); b.soot *= 0.6; b.last = T - wait + 0.12 * Math.sqrt(main.R); out.push({ b, wait }); } // what they leave is blown away by the last one
  out.push({ b: main, wait: n ? T : 0 }); return out;
}

/** There is air enough for smoke to roll and a shock to run. */
export const airy = (b: Blast) => b.in.air > 0.12;
/** How fast things go by for a fire of this size: √(R/g). Large ones are slow, which is how the eye tells their size. */
export const pace = (b: Blast) => Math.sqrt(b.R / G) * 0.8;
/** Which of the fluid's cases it is. */
export const caseOf = (b: Blast) => (b.in.pipe && b.R > b.in.pipe.r * 0.55 ? PIPE : b.in.wall && b.in.wall.n[1] > 0.7 && b.in.wall.h < b.R * 0.9 ? GROUND : OPEN);
/** How long there is anything to see (s). */
export function lasts(b: Blast): number {
  if (!airy(b)) return Math.min(9, 1.1 + Math.sqrt(b.R) * 0.55);
  const n = BOX[caseOf(b)].t * pace(b) * (0.45 + 0.5 * b.soot); return b.last ? Math.min(b.last, n) : n;
}
/** Which of the fluid's moments belongs to this age (0 … NT − 1, between two of them). */
export const momentAt = (b: Blast, t: number) => { const c = caseOf(b), q = clamp(t / pace(b) / BOX[c].t); return Math.pow(q, 1 / BEND) * (NT - 1); };

/** The shock: how far out it is, and how strong it still is (1 at the fire's edge). In air it starts faster than sound and
 *  settles down to it. In space there is none: what runs ahead there is the gas itself. SOUND is slower than the real 340 m/s,
 *  or it would be gone after four pictures. */
export const SOUND = 230;
export function shockAt(b: Blast, t: number): { r: number; k: number } {
  if (!airy(b)) return { r: 0, k: 0 };
  const T = 0.012 * Math.cbrt(b.R) * 1.6, r = b.R * (0.45 + 1.25 * (1 - Math.exp(-t / T))) + SOUND * t, q = b.R * 1.4 / r;
  return { r, k: b.shock * Math.min(1.3, Math.pow(q, 1.15)) * clamp((b.R * (caseOf(b) === PIPE ? 26 : 15) - r) / (b.R * 6)) };
}
/** In space: the edge of the gas. It never slows down, there is nothing in its way. */
export const gasSpeed = (b: Blast) => (34 + 11 * Math.sqrt(b.R) * (0.7 + 0.3 * b.shock)) * (b.slow ?? 1);
export const gasAt = (b: Blast, t: number) => b.R * 0.3 + gasSpeed(b) * t;

/** Where the middle of the fire is. In air what it flew with is soon lost to the air; in space it is kept for ever. */
export function middle(b: Blast, t: number, o: V3 = [0, 0, 0]): V3 { const k = b.in.air * 2.2, d = k > 0.05 ? (1 - Math.exp(-k * t)) / k : t; o[0] = b.x + b.vx * d; o[1] = b.y + b.vy * d; o[2] = b.z + b.vz * d; return o; }

/** Something thrown out. Its way is a formula: slowed by the air, falling, lying still once it is down. */
export interface Piece { o: V3; v: V3; /** how the air slows it (1/s) */ drag: number; size: number; /** K when it left */ heat: number; /** seconds it burns and smokes */ burn: number; spin: V3; seed: number; /** the height at which it lies down */ floor?: number; /** seconds after the explosion at which its way begins */ from?: number; /** metres of trail made before this stretch: its pattern goes on */ run?: number }
/** What the blast does to a thing at p that weighs m kilograms and shows it `area` square metres: the speed it gets, m/s. This is
 *  for the pieces of a model that breaks up: call it once per piece at the moment of the explosion, add it to what the piece had. */
export function kick(b: Blast, p: V3, m = 200, area = 1, o: V3 = [0, 0, 0]): V3 {
  const dx = p[0] - b.x, dy = p[1] - b.y, dz = p[2] - b.z, d = Math.hypot(dx, dy, dz) || 1e-3, q = b.R / (d + b.R * 0.25), hold = airy(b) ? 1 : 0.8;
  const v = Math.min(9 * Math.sqrt(b.R) + 20, (b.shock * 0.5 + 0.5) * 60 * Math.sqrt(b.R) * (area / m) * 10 * q * q * hold); o[0] = (dx / d) * v; o[1] = (dy / d) * v; o[2] = (dz / d) * v; return o;
}
/** Pieces for a thing that has no model to break up: the explosion throws its own. */
export function pieces(b: Blast, n: number): Piece[] {
  const r = rng(b.id * 31 + 7), out: Piece[] = [], up = b.in.wall?.n;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.2832, c = r() * 2 - 1, s = Math.sqrt(1 - c * c); let d: V3 = [Math.cos(a) * s, c, Math.sin(a) * s];
    if (up && b.in.wall!.h < b.R) { const q = d[0] * up[0] + d[1] * up[1] + d[2] * up[2]; if (q < 0.1) d = [d[0] - 2 * q * up[0] + up[0] * 0.2, d[1] - 2 * q * up[1] + up[1] * 0.2, d[2] - 2 * q * up[2] + up[2] * 0.2]; }
    if (b.in.pipe) { const p = b.in.pipe.dir, q = d[0] * p[0] + d[1] * p[1] + d[2] * p[2], e = Math.sign(q) || 1; d = [d[0] * 0.25 + p[0] * e, d[1] * 0.25 + p[1] * e, d[2] * 0.25 + p[2] * e]; }
    const sp = (0.25 + 0.75 * r() ** 1.5) * 13 * Math.sqrt(b.R), l = 0.25 * b.R, big = 0.02 + 0.1 * r() ** 3;
    out.push({ o: [b.x + d[0] * l, b.y + d[1] * l, b.z + d[2] * l], v: [b.vx + d[0] * sp, b.vy + d[1] * sp, b.vz + d[2] * sp], drag: b.in.air * (0.35 + 0.5 * r()), size: b.R * big, heat: 1100 + r() * 700, burn: Math.sqrt(b.R) * (0.35 + r() * 0.6), spin: [r() * 9 - 4.5, r() * 9 - 4.5, r() * 9 - 4.5], seed: Math.floor(r() * 1e6), floor: up && up[1] > 0.7 ? b.y - b.in.wall!.h : undefined });
  }
  return out;
}
/** Where a piece is after t seconds. */
export function pieceAt(p: Piece, s: Surround, t: number, o: V3 = [0, 0, 0]): V3 {
  const k = p.drag, w = s.wall, f = (x: number) => (k > 1e-3 ? (1 - Math.exp(-k * x)) / k : x), at = (x: number) => { const d = f(x), y = k > 1e-3 ? (s.g / k) * (x - d) : 0.5 * s.g * x * x; o[0] = p.o[0] + p.v[0] * d; o[1] = p.o[1] + p.v[1] * d - y; o[2] = p.o[2] + p.v[2] * d; return o; };
  at(t); if (w && w.n[1] > 0.7) { const y = p.floor ?? -1e9; if (o[1] < y) { let lo = 0, hi = t; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (at(m)[1] < y) hi = m; else lo = m; } at(lo); o[1] = y; } } return o;
}
export { PHASE };
