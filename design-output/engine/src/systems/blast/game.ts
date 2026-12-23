// game.ts — from what happens in the mission to explosions: which one, how large, what is round it. The effects (systems/fx) and
// the wrecks (systems/wreck) call in here while they go through their lists; the renderer draws what has been gathered. Nothing is kept.
import type { View } from "../../render/view.ts";
import type { Mission, Fx } from "../../sim/mission/types.ts";
import { K } from "../../sim/mission/types.ts";
import { TRAIN } from "../../sim/mission/ground.ts";
import { groundAt } from "../../sim/mission/terrain.ts";
import { insideAt } from "../../sim/mission/level1.ts";
import { bent, mapped, rail } from "../../render/bend.ts";
import { register, active } from "../../core/variants.ts";
import { clamp } from "../../core/math.ts";
import { KINDS, lasts, make, type Blast, type Kind, type Piece, type Surround, type V3 } from "./types.ts";
import type { Going, Loose, Sky } from "./index.ts";

register("blast", "Explosions", [
  { id: "new", label: "Simulated", note: "fire, smoke, gas and shock from a fluid simulation (docs/EXPLOSIONS.md)" },
  { id: "old", label: "Drawn", note: "as they were: balls of drawn fire and a glowing ring" },
]);

const UP: V3 = [0, 1, 0], SAND: V3 = [0.42, 0.31, 0.21], M3 = [0, 0, 0];
export const game = {
  /** the tables are there (the renderer says so); until then the old ones are drawn */ ready: false,
  get on() { return this.ready && active("blast") === "new"; },
  going: [] as Going[], loose: [] as Loose[],
  air: 0, train: false, sx: 0, sy: 0, d: 0, turn: 0, m: null as Mission | null,
  begin(v: View) {
    this.going.length = this.loose.length = 0; const L = v.level; if (!L) return;
    this.m = L.m; this.air = v.air ? v.air.k : 0; this.train = !!L.m.train; this.sx = L.x; this.sy = L.y; this.d = L.d; this.turn = bent.on ? -rail.f.h : 0;
  },
  /** What is round a place: x, y beside the way, D along it. */
  round(x: number, y: number, D: number, k0?: number): Surround {
    const k = k0 ?? this.air;
    if (this.train) { const h = y - groundAt(x, D - TRAIN.d); return { air: 1, g: 9.81, damp: 0.1, dust: SAND, wall: h > -4 && h < 260 ? { n: UP, h: Math.max(0.1, h) } : null }; }
    if (k > 0.02) return { air: clamp(k * 1.8), g: 9.81 * clamp(k * 1.8), damp: 0.6 * clamp(k * 1.5) };
    return insideAt(D) > 0.5 ? { air: 1, g: 0 } : { air: 0, g: 0 }; // (the carrier's halls are full of air, and nothing falls there: they have no floor for what flies)
  },
  put(b: Blast, t: number, more?: Partial<Going>) { if (t >= 0 && t < lasts(b)) this.going.push({ b, t, ...more }); },
  /** One explosion. x, y beside the way, z as if it ran straight; vz: how fast it comes towards you in the picture. `flat`: the place is one in the picture already. */
  at(kind: Kind, id: number, R: number, x: number, y: number, z: number, v: V3, t: number, o: Partial<Blast> = {}, flat = false, D0?: number) {
    const D = D0 ?? this.d - z;
    const s = flat ? { ...this.round(0, 0, D), wall: null } : this.round(x, y, D); let p: V3 = [x, y, z], w = v;
    if (!flat) { const q = mapped(x, y, z), a: V3 = [q[0], q[1], q[2]]; if (v[0] || v[1] || v[2]) { const e = mapped(x + v[0] * 0.02, y + v[1] * 0.02, z + v[2] * 0.02); w = [(e[0] - a[0]) * 50, (e[1] - a[1]) * 50, (e[2] - a[2]) * 50]; } p = a; }
    const b = make(kind, id, p, s, R / KINDS[kind].R, w); b.turn = this.turn; Object.assign(b, o);
    // it must not blind you: what goes off right before you is thin, and smoke does not stay in your way
    const near = !flat && Math.hypot(x - this.sx, y - this.sy) < 13 + R ? 1 - clamp((-z - 10 - R) / (45 + R * 2)) : 0; b.clear = clamp(Math.max(b.clear ?? 0, near * 0.75));
    if (s.air > 0.1) { const most = 1.1 + 0.42 * Math.sqrt(R); b.last = Math.min(b.last ?? 99, most, lasts(b)); }
    this.put(b, t);
  },
  /** The mission's effects "boom" and "bigBoom". */
  boom(f: Fx, t: number, z0: number, big: number, clear = 1, flat = false) {
    const mine = f.a === 99, R = big ? 16 * f.s : 6 * f.s, kind: Kind = f.a === K.rock && !big ? "rock" : big ? (R > 60 ? "carrier" : "gunship") : f.s < 0.5 ? "missile" : "fighter";
    this.at(kind, f.id, mine ? 7 : R, f.x, f.y, z0, [f.vx * 0.7, f.vy * 0.7, -f.vd], t, { clear: mine ? 0.45 : 1 - clear, ...(R > 60 ? { trails: 3, bits: 1 } : {}) }, flat, f.d || this.d - z0);
  },
  /** One round of flak. It hangs where it went off: the field has to be read from far away. */
  flak(id: number, s: number, x: number, y: number, z: number, vz: number, t: number, near: number, flat: boolean) {
    this.at("flak", id, 3.4 * s, x, y, z, [0, 0, vz], t, { slow: 0.2, fire: 1, heat: 2700, soot: 0.8, bits: z > -420 ? 0.35 : 0, shock: 0.5, last: 1.15, clear: 1 - near }, flat);
  },
  /** A ship comes apart (systems/wreck): each break is an explosion of its own; its pieces are the ship's, not ours. */
  torn(id: number, size: number, push: number, x: number, y: number, z: number, v: V3, D: number, t: number, first: boolean, parts: Piece[], k: number) {
    const R = 1.4 * Math.pow(size, 0.87) * (0.6 + 0.4 * Math.min(1.4, push / (5 + size * 0.2))) * (first ? 1 : 0.8), s: Surround = { ...this.round(0, 0, D, k), wall: null }, b = make(size > 15 ? "gunship" : "fighter", id, [x, y, z], s, R / KINDS[size > 15 ? "gunship" : "fighter"].R, v);
    b.turn = this.turn; b.fire *= 0.9; b.soot *= 0.7; b.last = s.air > 0.1 ? 0.9 + 0.36 * Math.sqrt(R) : undefined; if (Math.hypot(x - this.sx, y - this.sy) < 13 + R) b.clear = 0.75 * (1 - clamp((-z - 10 - R) / (45 + R * 2)));
    if (this.train) { const h = y - groundAt(this.sx, D - TRAIN.d); if (h > 0 && h < 120) b.in = { ...s, dust: SAND, wall: { n: UP, h } }; }
    this.put(b, t, { parts });
  },
  /** Something that burns as it flies: a trail of real smoke. x … vz in the picture; sec: how long it has burnt. */
  burning(seed: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, sec: number, size: number, D0?: number) {
    const D = D0 ?? this.d - z;
    const L = Math.min(sec, 0.75); if (L < 0.03) return; const V = Math.hypot(vx, vy, vz);
    this.loose.push({ t: L, in: { ...this.round(0, 0, D), wall: null, g: 0 }, p: { o: [x - vx * L, y - vy * L, z - vz * L], v: [vx, vy, vz], drag: 0, size, heat: 1500, burn: L, spin: M3 as V3, seed, run: V * (sec - L) } });
  },
  /** The light the smoke stands in. */
  sky(v: View, sun: V3): Sky {
    const k = clamp(this.air * 1.6), ins = v.inside * (1 - k), mix = (a: V3, b: V3, q: number) => a.map((c, i) => c + (b[i] - c) * q) as V3;
    if (this.train) return { sun, sunC: [1.05, 0.95, 0.8], sky: [0.36, 0.42, 0.52], ground: [0.26, 0.2, 0.14] };
    return { sun, sunC: mix(mix([1, 0.95, 0.86], [1.05, 0.98, 0.86], k), [0.16, 0.15, 0.14], ins), sky: mix(mix([0.02, 0.025, 0.035], [0.34, 0.44, 0.58], k), [0.13, 0.13, 0.14], ins), ground: mix([0, 0, 0], [0.14, 0.2, 0.26], k) };
  },
};
