// rail.ts — the way through the level as a curve in the world. The simulation flies in the rail's own coordinates (d along
// it, x to the right, y up) and never knows that it turns; whatever is drawn is put where the curve really is.
//
// World: the middle of the carrier's entry bay is the origin, −z goes into the carrier, +x is its bow and the planet.
// A heading turns to the left: 0 looks along −z, +90° along −x (the carrier's stern), −90° along +x (the planet).
import { DUCT } from "./duct.ts";
import { MINE, RANGE, SAUCER, routeOf, type Spur } from "./spurs.ts";
const Q = Math.PI / 2;

// Places along the way. The rooms inside are as long as the carrier's parts are (cad-workbench/public/models/carrier.js).
export const CLEAR = 3000; // the asteroid field ends; the carrier sees you
export const MOUTH = 9700; // the bay's mouth in the carrier's near flank
export const THROAT = MOUTH + 660; // the armoured gate at the hangar's inner end
export const R = 300; // the corners inside
export const BEND1 = THROAT + 40, HALL0 = BEND1 + R * Q; // into the ship, then aft along its keel
export const WIDE = 660; // the reactor's great chamber: its radius (room.ts)
export const TUNNEL_END = HALL0 + 960;
export const CORE = TUNNEL_END + WIDE; // the core's centre
export const OUT = CORE + WIDE; // the far gate
export const BEND2 = OUT + 1120, BAY2 = BEND2 + R * Q; // past the engines, then out to the other side
export const EXIT = BAY2 + 700; // the far flank
export const HOME = EXIT + 1500; // you fly toward the planet again

/** [from, to, heading there, how]: between them it stays as it is. arc: an even turn; else it swings in and out softly. */
// (out of the field towards the carrier's side; along its flank; into the bay; in the ship; and on to the planet)
const TURNS: [number, number, number, boolean][] = [
  [1900, CLEAR + 50, -0.56, false], [6950, 7850, -Q, false], [8700, 9450, 0, false], [BEND1, HALL0, Q, true], [BEND2, BAY2, 0, true], [EXIT + 200, HOME, -1.45, false],
];
const FROM = TURNS.length, LAST = -1.45;
// (never more than 0.32 off its heading: beyond that the clouds would have to be lit anew, systems/air)
// on the way down the course swings from side to side: seen from the back of the ship, its own trail bends away
for (let i = 0; i < 16; i++) { const a = HOME + 2300 + i * 2300; TURNS.push([a, a + 950, LAST + [0.3, -0.27, 0.12, -0.3, 0.28, -0.1][i % 6], false]); }
export const START = -Q;

const side: (Side | null)[] = [null, null, null, null, null];
export function headingAt(d: number): number {
  const spur = side[routeOf(d)]; if (spur) return spur.heading(d);
  const far = d > HOME; let h = far ? LAST : START;
  for (let i = far ? FROM : 0; i < TURNS.length; i++) { const [a, b, to, arc] = TURNS[i]; if (d >= b) h = to; else { if (d > a) { const t = (d - a) / (b - a); h += (to - h) * (arc ? t : t * t * (3 - 2 * t)); } break; } }
  return h;
}

// the curve, worked out once: x, z every STEP, with the mouth at the origin
const STEP = 10, LO = -6000, N = Math.ceil((HOME + 42000 - LO) / STEP) + 1, X = new Float64Array(N), Z = new Float64Array(N);
{
  // (Simpson over each step: the corners close to a millimetre)
  for (let i = 1; i < N; i++) {
    const a = headingAt(LO + (i - 1) * STEP), m = headingAt(LO + (i - 0.5) * STEP), b = headingAt(LO + i * STEP);
    X[i] = X[i - 1] - (STEP / 6) * (Math.sin(a) + 4 * Math.sin(m) + Math.sin(b)); Z[i] = Z[i - 1] - (STEP / 6) * (Math.cos(a) + 4 * Math.cos(m) + Math.cos(b));
  }
  const k = (MOUTH - LO) / STEP, x0 = X[k], z0 = Z[k]; for (let i = 0; i < N; i++) { X[i] -= x0; Z[i] -= z0; }
}
export interface Frame { x: number; z: number; h: number }
/** A way of its own (spurs.ts), laid from where it leaves the main one. */
class Side {
  private step: number; private X: Float64Array; private Z: Float64Array; private n: number; private h0: number;
  constructor(readonly s: Spur) {
    const f = frameAt(s.from); this.h0 = f.h; const STEP = (this.step = s.len < 3000 ? 2 : 10); this.n = Math.ceil(s.len / STEP) + 1; const X = this.X = new Float64Array(this.n), Z = this.Z = new Float64Array(this.n); X[0] = f.x + (s.x0 ?? 0) * Math.cos(f.h); Z[0] = f.z - (s.x0 ?? 0) * Math.sin(f.h);
    for (let i = 1; i < this.n; i++) { const [a, m, b] = [i - 1, i - 0.5, i].map((q) => this.heading(s.at + q * STEP)); X[i] = X[i - 1] - (STEP / 6) * (Math.sin(a) + 4 * Math.sin(m) + Math.sin(b)); Z[i] = Z[i - 1] - (STEP / 6) * (Math.cos(a) + 4 * Math.cos(m) + Math.cos(b)); }
  }
  heading(D: number): number { const d = D - this.s.at; let h = this.h0; for (const [a, b, to, arc] of this.s.turns) { if (d >= b) h = to; else { if (d > a) { const t = (d - a) / (b - a); h += (to - h) * (arc ? t : t * t * (3 - 2 * t)); } break; } } return h; }
  frame(D: number, o: Frame): Frame {
    const STEP = this.step, d = D - this.s.at, q = Math.min(this.n - 1.001, Math.max(0, d / STEP)), i = Math.floor(q), t = q - i; o.h = this.heading(D); o.x = this.X[i] + (this.X[i + 1] - this.X[i]) * t; o.z = this.Z[i] + (this.Z[i + 1] - this.Z[i]) * t;
    const past = d - q * STEP; if (Math.abs(past) > 0.5) { o.x -= Math.sin(o.h) * past; o.z -= Math.cos(o.h) * past; } return o;
  }
}
/** Where the rail is at d, and where it heads. */
export function frameAt(d: number, o: Frame = { x: 0, z: 0, h: 0 }): Frame {
  const spur = side[routeOf(d)]; if (spur) return spur.frame(d, o);
  const q = Math.min(N - 1.001, Math.max(0, (d - LO) / STEP)), i = Math.floor(q), t = q - i;
  o.h = headingAt(d); o.x = X[i] + (X[i + 1] - X[i]) * t; o.z = Z[i] + (Z[i + 1] - Z[i]) * t;
  const past = d - LO - q * STEP; if (Math.abs(past) > 0.5) { o.x -= Math.sin(o.h) * past; o.z -= Math.cos(o.h) * past; }
  return o;
}

side[1] = new Side(MINE); side[2] = new Side({ ...SAUCER, from: BEND2 }); side[3] = new Side(DUCT); side[4] = new Side(RANGE);

/** The planet the carrier flies to, in the world: its centre, and its radius. Straight ahead of you at the end. */
export const PLANET = { x: 47000, y: -4200, z: -9000, r: 20000 };

/** How far ahead you look: into a turn, towards where it ends. */
const SIGHT = 320, a0: Frame = { x: 0, z: 0, h: 0 }, b0: Frame = { x: 0, z: 0, h: 0 };
/** Where you look on the rail at d, against where the rail heads there (to the left): straight on, and in a turn towards
 *  its end. Shots fly straight, so what comes round the turn can be hit by cutting it. */
export function lookAt(d: number): number {
  frameAt(d, a0); frameAt(d + SIGHT, b0); const q = Math.atan2(a0.x - b0.x, a0.z - b0.z) - a0.h; return Math.atan2(Math.sin(q), Math.cos(q));
}

/** The same looking back: at the way you came, as far as those who follow you. */
export function lookBack(d: number): number {
  frameAt(d, a0); frameAt(d - 250, b0); const q = Math.atan2(a0.x - b0.x, a0.z - b0.z) - a0.h; return -Math.PI + Math.atan2(-Math.sin(q), -Math.cos(q));
}

/** The picture: seen from the ship, −z where you look, whatever way it flies. Puts the rail's coordinates, and the
 *  world's, into it. (On a straight stretch, looking straight on, both are the same.) */
export class Bend {
  d = 0; look = 0; x = 0; pic = 0; f: Frame = { x: 0, z: 0, h: START };
  private c = 1; private s = 0; private g: Frame = { x: 0, z: 0, h: 0 }; private g0 = 0; private g1 = 0; private plain = true; private done = false;
  /** d, x: where the ship is; look: how far you look to the left of where the rail heads; pic: where the ship is in the picture. */
  set(d: number, look = 0, x = 0, pic = x) {
    if (this.done && d === this.d && look === this.look && x === this.x && pic === this.pic) return this;
    this.done = true; this.d = d; this.look = look; this.x = x; this.pic = pic; frameAt(d, this.f);
    const h = this.f.h, H = h + look, sx = this.f.x + x * Math.cos(h), sz = this.f.z - x * Math.sin(h);
    this.c = Math.cos(H); this.s = Math.sin(H); this.f.h = H; this.f.x = sx - pic * this.c; this.f.z = sz + pic * this.s; this.plain = Math.abs(look) < 1e-9 && x === pic;
    let a = d, b = d; while (a > d - 1600 && headingAt(a - 100) === h) a -= 100; while (b < d + 4000 && headingAt(b + 100) === h) b += 100; this.g0 = a; this.g1 = b; return this;
  }
  /** Whether D lies straight ahead or behind in the picture: then nothing has to be bent. */
  straight(D: number) { return this.plain && D >= this.g0 && D <= this.g1; }
  /** Whether the rail does not turn between here and D. */
  even(D: number) { return D >= this.g0 && D <= this.g1; }
  /** A place in the world (carrier's frame) → the picture. */
  world(x: number, y: number, z: number, o: number[]) { const a = x - this.f.x, b = z - this.f.z; o[0] = a * this.c - b * this.s; o[1] = y; o[2] = a * this.s + b * this.c; return o; }
  /** x, y beside the rail, z = d − D as if it ran straight → the picture. */
  map(x: number, y: number, z: number, o: number[]) {
    const D = this.d - z; if (this.straight(D)) { o[0] = x; o[1] = y; o[2] = z; return o; }
    const g = frameAt(D, this.g); return this.world(g.x + x * Math.cos(g.h), y, g.z - x * Math.sin(g.h), o);
  }
  /** How far the rail has turned at D, seen from here (to the left). */
  turn(D: number) { return headingAt(D) - this.f.h; }
  /** A velocity beside the rail at D (right, up, along) → the picture, and back. */
  toPic(vx: number, vy: number, vd: number, D: number, o: number[]) { const t = this.turn(D), c = Math.cos(t), s = Math.sin(t); o[0] = vx * c - vd * s; o[1] = vy; o[2] = -vx * s - vd * c; return o; }
  toRail(x: number, y: number, z: number, D: number, o: number[]) { const t = this.turn(D), c = Math.cos(t), s = Math.sin(t); o[0] = x * c - z * s; o[1] = y; o[2] = -x * s - z * c; return o; }
}

/** From the carrier's frame to your way: how far to the side of it (x), and beside which d. near: where to begin looking. */
export function rail3(x: number, z: number, near: number): [number, number] {
  let d = near; for (let i = 0; i < 40; i++) { frameAt(d, a0); const l = -Math.sin(a0.h) * (x - a0.x) - Math.cos(a0.h) * (z - a0.z); d += Math.max(-300, Math.min(300, l)); if (Math.abs(l) < 0.01) break; }
  frameAt(d, a0); return [Math.cos(a0.h) * (x - a0.x) - Math.sin(a0.h) * (z - a0.z), d];
}
