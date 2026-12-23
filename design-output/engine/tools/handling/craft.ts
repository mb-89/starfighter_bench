// craft.ts — the ship in the places where its handling is measured (docs/HANDLING.md), flown by the game's own simulation. A craft is
// a machine with a stick (x right, y up), buttons, and what one can see of it: where its nose points, where it goes, where you look.
import { step } from "../../src/sim/step.ts";
import type { World } from "../../src/sim/world.ts";
import { BTN, surfaceHands } from "../../src/core/input.ts";
import { put } from "../../src/sim/mission/driver.ts";
import { lay } from "../../src/sim/mission/draft.ts";
import { nearest, spot, type Line } from "../../src/sim/mission/line.ts";
import { RUN } from "../../src/sim/mission/canyon.ts";
import { DUCTS } from "../../src/sim/mission/ducts.ts";
import { along, bit, RIBBON } from "../../src/sim/mission/track.ts";
import { TRAIN } from "../../src/sim/mission/ground.ts";
import * as P from "../../src/core/params.ts";
import { ship } from "../hands.ts";

export const DT = 1 / 120;
export interface Hand { x: number; y: number; lean?: boolean; brake?: boolean; boost?: boolean }
/** What one sees of it. Angles in rad, to the right and up; from where it began. */
export interface See { nose: number; path: number; view: number; noseY: number; pathY: number; viewY: number; roll: number; v: number; /** the gun's aim in the picture, right and up (rad) */ ax: number; ay: number; x: number; y: number; z: number }
export interface Craft { w: World; /** the direction it began in: path is counted from there */ dir: number; act(h: Hand): void; see(): See }

const wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q));
export function craft(w: World, ground: boolean): Craft {
  const m = w.m!, s = w.ship, was = { n: 0, p: 0, v: 0 }, sum = { n: 0, p: 0, v: 0 };
  const now = () => ({ n: -(ground ? m.head : m.look + m.nose.yaw), p: Math.atan2(m.gv[0], m.gv[1]), v: -m.look }); Object.assign(was, now());
  return {
    w, dir: was.p,
    act(h) {
      m.boost = 1; m.dry = 0; m.shield = 1; m.inv = 0; m.mt = 2; m.e = []; /* nobody there to aim at: the nose goes only where the stick says */ const X = Math.max(-1, Math.min(1, h.x)), Y = Math.max(-1, Math.min(1, h.y));
      step(w, ground ? surfaceHands(X, { drift: h.lean, boost: h.boost, brake: +!!h.brake }) : [Math.round(X * 127), Math.round(-Y * 127), h.boost ? 255 : 0, h.brake ? 255 : 0, h.lean ? BTN.bank : 0]);
      const q = now(); for (const k of ["n", "p", "v"] as const) { sum[k] += wrap(q[k] - was[k]); was[k] = q[k]; }
    },
    see() {
      const v = Math.hypot(m.gv[0], s.vy, m.gv[1]) || 1;
      return { nose: sum.n, path: sum.p, view: sum.v, noseY: ground ? 0 : m.nose.pitch, pathY: Math.asin(Math.max(-1, Math.min(1, s.vy / v))), viewY: m.tilt, roll: -s.roll, v: w.speed, ax: Math.atan(m.aim.x), ay: Math.atan(m.aim.y), x: s.x, y: s.y, z: m.d - TRAIN.d };
    },
  };
}
const PLAIN = 1, ROAD = 2; let open = false;
/** On the ground with nothing in the way: a straight 6 km wide (wide enough that nobody who follows something meets its rail). */
export function plain(v = P.get("glide.full")): Craft {
  if (!open) { lay({ name: "plain", way: [{ len: 9000, w: 3000 }] }, PLAIN); open = true; }
  const w = put(PLAIN * RIBBON + 60, v); if (v < P.get("glide.full") - 10) w.m!.pw = [0.34, 0.33, 0.33]; const c = craft(w, true); for (let i = 0; i < 60; i++) c.act({ x: 0, y: 0 }); return craft(w, true);
}
/** Where one should fly: the middle of a road or a corridor, by the way along it (m). */
export interface Course { at(s: number): { x: number; y: number; z: number; to: number; rise: number }; near(x: number, z: number, s: number): number }
/** A road with bends of all kinds, 120 m wide, so that nothing but its middle counts: where it turns so hard that it takes A. */
let laid: ReturnType<typeof lay> | null = null;
export function road(): { make(): Craft; course: Course; lean(s: number): boolean; long: number } {
  const R = [230, 230, 105, 105, 260, 90], D = [65, -80, 80, -95, 40, -70], L = [230, 90, 120, 130, 110, 100]; laid ??= lay({ name: "road", way: [...R.flatMap((r, i) => [{ len: L[i], w: 60 }, { R: r, deg: D[i], w: 60 }]), { len: 200, w: 60 }] }, ROAD); const o = ROAD * RIBBON, B = laid.bends;
  return { long: B[B.length - 1].tail - o, make: () => { const c = craft(put(o + 40, P.get("glide.full")), true); return c; }, lean: (s) => B.some((b) => b.R < 150 && s > b.from - o - 45 && s < b.to - o - 10),
    course: { at: (s) => { const b = bit(o + s); return { x: b.x, y: b.y + 3, z: b.z, to: Math.atan2(b.fx, b.fz), rise: 0 }; }, near: (x, z, s) => along(x, z, o + s).s - o } };
}
const lined = (l: Line): Course => ({ at: (s) => { const q = spot(l, s); return { x: q.x, y: q.y, z: q.z, to: -q.to, rise: q.rise }; }, near: (x, z) => nearest(l, x, z).s });
/** In the canyon, from a place on (m). */
export const canyon = (from: number, v = P.get("fly.cruise")) => ({ course: lined(RUN), make: () => { const q = spot(RUN, from), w = ship(q.x, q.y, q.z, q.to, v); w.ship.vy = Math.tan(q.rise) * v; w.m!.look = w.m!.plook = q.to; return craft(w, false); } });
/** In a duct of the test stand, its gates taken out. */
export const duct = (i: number) => ({ course: lined(DUCTS[i].line), long: DUCTS[i].line.long, make: () => { const q = spot(DUCTS[i].line, 0), w = ship(q.x, q.y, q.z - 70, 0, 60); return craft(w, false); }, bare<T>(f: () => T): T { const g = DUCTS[i].gates.splice(0); try { return f(); } finally { DUCTS[i].gates.push(...g); } } });
/** On the way into them from the open plain, not quite straight: the canyon, or a duct (0 … 3). */
export const intoCanyon = () => ({ course: lined(RUN), from: -200, c: craft(ship(0, 6, 330, 0.05, 78), false) });
/** (from above: a ridge lies before the fourth one, and these hands do not look) */
export const intoDuct = (i: number) => { const p = DUCTS[i].line.at[0]; return { course: lined(DUCTS[i].line), from: -330, c: craft(ship(p.x + 14, p.y + 22, p.z - 330, 0, 78), false), bare: duct(i).bare }; };
/** High over the desert, nothing near. */
export function sky(v = P.get("fly.cruise")): Craft { const w = ship(-300, 420, -900, 0, v), c = craft(w, false); for (let i = 0; i < 90; i++) c.act({ x: 0, y: 0 }); return craft(w, false); }
