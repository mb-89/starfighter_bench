// see.ts — where things are as you see them: from the ship, straight ahead where you look. Everything that is aimed or
// flies straight is worked out in this picture; places are kept along the rail, which turns under all of it.
import type { World } from "../world.ts";
import { Bend, headingAt } from "./rail.ts";
import { DT } from "./util.ts";

const eye = new Bend(), o = [0, 0, 0];
/** Where the ship is in the picture, sideways: on the rail beside it; flying freely the picture goes with it. */
export const picX = (w: World, x = w.ship.x) => (w.m?.arena ? 0 : x);
export function open(w: World): Bend { const m = w.m!; return eye.set(m.d, m.look, w.ship.x, picX(w)); }
/** Something at (x, y, d): right of you, over you, and how far ahead, as you look. */
export function seen(w: World, x: number, y: number, d: number): [number, number, number] { const e = open(w), q = e.map(x, y, e.d - d, o); return [q[0] - e.pic, q[1] - w.ship.y, -q[2]]; }
/** How the ship itself moves, beside the rail and along it. */
export function drift(w: World): [number, number, number] { const m = w.m!, s = w.ship; return m.arena ? [m.gv[0], s.vy, m.gv[1]] : [s.vx, s.vy, w.speed]; }

/** One step straight on in the world, for something whose place and speed are kept along the rail: where the rail turns,
 *  its direction turns the other way. */
export function glide(b: { x: number; y: number; d: number; vx: number; vy: number; vd: number }, even: boolean) {
  b.y += b.vy * DT;
  if (even) { b.x += b.vx * DT; b.d += b.vd * DT; return; }
  const step = b.vd * DT, h = headingAt(b.d + step) - headingAt(b.d);
  if (!h) { b.x += b.vx * DT; b.d += step; return; }
  const wide = Math.max(0.2, 1 + (h / (step || 1e-9)) * b.x); // on the outside of the turn the way is longer
  b.d += step / wide; b.x += b.vx * DT;
  const q = h / wide, c = Math.cos(q), s = Math.sin(q), vd = b.vd; b.vd = vd * c - b.vx * s; b.vx = b.vx * c + vd * s;
}
/** Whether the way does not turn anywhere a shot could be. */
export const evenHere = (w: World) => { const e = open(w); return e.even(e.d - 90) && e.even(e.d + 900); };
