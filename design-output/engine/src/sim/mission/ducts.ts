// ducts.ts — the old test stand north-east of the base: four ducts on legs, as wide and as high as the ones in a cruiser's reactor
// (room.ts, ARMS), in which the pilots of the base learned to fly through those. Each goes out from the front wall, round, and comes back
// out of it beside its way in. One for lying on your side, one for up and down, one for the brake, one for all of it. Numbers only;
// course.ts flies you through, systems/desert/ducts.ts draws them.
import { clamp } from "./util.ts"; import { laid, nearest, spot, type Line } from "./line.ts";

/** Half its width and height. */
export const DUCT = { w: 8, h: 7 };
/** The front wall: its face (z), how thick; from where to where, how high (y); and the bell before each way in: how long, how much wider and higher at its mouth. */
export const FRONT = { z: 806, thick: 14, x0: 464, x1: 1068, y0: -30, y1: 46 }, Y0 = 6, BELL = { long: 30, w: 12, h: 11 };
const WALL = 1.6;
/** kind: gates like the reactor's, but with a size of their own (hole). s: how far in. */
export interface Stop { s: number; kind: "slot" | "ledge" | "shutter"; at: number }
/** Half the thickness of a gate. */
export const THICK = 3;
/** The hole in a gate now: its middle across and up, half its width and height. A ship is 2 to each side and 0.45 up and down. */
export function hole(g: Stop, t: number): { u: number; y: number; w: number; h: number } {
  if (g.kind === "slot") return { u: g.at, y: 0, w: 1.25, h: DUCT.h };
  if (g.kind === "ledge") return { u: 0, y: g.at, w: DUCT.w, h: 1.7 };
  const q = Math.sin((t / 120) * 1.5 + g.at); return { u: 0, y: 0, w: 6 * clamp(q * 1.6 + 0.55, 0, 1), h: DUCT.h }; // open for a good two seconds of every four
}
export interface Duct { line: Line; gates: Stop[] }
const G = (kind: Stop["kind"], l: [number, number][]): Stop[] => l.map(([s, at]) => ({ s, kind, at }));
const back = (x: number, pieces: [number, number?, number?][], gates: Stop[]): Duct => {
  // the last piece goes straight on until it is out of the front wall
  const l = laid(x, FRONT.z, Y0, 0, pieces, DUCT.w), e = l.at[l.at.length - 1], line = laid(x, FRONT.z, Y0, 0, [...pieces, [Math.max(20, e.z - FRONT.z + 4)]], DUCT.w); return { line, gates };
};
export const DUCTS: Duct[] = [
  // upright slits between blast walls: one in the middle, one to each side, round, and three more
  back(508, [[72], [60, 30], [60, -30], [6], [150, -180]], [...G("slot", [[54, 0], [200, 0], [380, -3.4], [436, 3.4], [492, -3.4]])]),
  // up a hill, along its back, down again and through a dip: flaps that leave a gap at the top or at the bottom
  back(594, [[94], [100, 0, 24], [50], [150, -180], [34], [102, 0, -28], [44], [46, 0, 4]], [...G("ledge", [[46, 4], [218, -4], [414, 4], [544, -4]])]),
  // shutters: straight, a corner, straight, a corner, straight
  back(716, [[140], [84, -90], [10], [84, -90]], [...G("shutter", [[62, 0], [120, 2.1], [342, 4.2], [400, 1]])]),
  // the reactor's own duct, built after it: all of it, and up a hill at the end
  back(870, [[150], [84, -90], [60], [84, -90], [70, 0, 24]], [...G("slot", [[52, 0], [472, 3.4]]), ...G("ledge", [[104, -4], [528, 4]]), ...G("shutter", [[264, 1]])].sort((a, b) => a.s - b.s)),
];
/** The high thing you see from afar: a great fan on a lattice mast over the middle of it, looking south; and the house at its foot. */
export const TOWER = { x: 772, z: 920, r: 9, hub: 162, fan: 38, thick: 6, house: 14, roof: 2 };
/** The housings beside each shutter, that its leaves slide into (half, across and along it). */
export const HOUSING = { w: 17, h: 8.8, long: 4.6 };
/** The pillars it all stands on: x, z, and how high they reach. */
export const LEGS: [number, number, number][] = DUCTS.flatMap(({ line: l }) => { const o: [number, number, number][] = []; for (let s = 30; s < l.long - 24; s += 44) { const q = spot(l, s); o.push([q.x, q.z, q.y - DUCT.h - 1.5]); } return o; });

/** How far it is to a box round (0, 0), so wide and so high (half). */
const box = (u: number, v: number, w: number, h: number) => { const a = Math.abs(u) - w, b = Math.abs(v) - h; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b)); };
/** Where you are in a duct, or before it or behind it: how far in, to the right, up. */
export function inside(i: number, x: number, y: number, z: number): { s: number; u: number; v: number } { const l = DUCTS[i].line, q = nearest(l, x, z); return { s: q.s, u: q.off, v: y - spot(l, q.s).y }; }
/** The bell before the way in, so far before it (m): half its width and height there. */
export const bell = (before: number): [number, number] => { const t = Math.min(1, Math.max(0, before / BELL.long)), k = t * t * 0.45 + t * 0.55; return [DUCT.w + BELL.w * k, DUCT.h + BELL.h * k]; };
/** How far it is from here to the test stand's walls, from outside or within a duct (about; below 0: in a wall). */
export function stand(x: number, y: number, z: number): number {
  if (x < FRONT.x0 - 70 || x > FRONT.x1 + 70 || z < FRONT.z - 110 || z > 1130 || y > TOWER.hub + TOWER.fan + 60) return 1e9;
  let d = 1e9, hollow = 1e9; 
  { const X = x - TOWER.x, Z = z - TOWER.z; d = Math.max(Math.hypot(X, Z) - TOWER.r, y - TOWER.hub); d = Math.min(d, Math.max(Math.abs(Z) - TOWER.thick, Math.hypot(X, y - TOWER.hub) - TOWER.fan), Math.max(Math.abs(X) - TOWER.house, Math.abs(Z) - TOWER.house, y - TOWER.roof)); }
  if (y < 32) for (const q of LEGS) if (Math.abs(x - q[0]) < 30 && Math.abs(z - q[1]) < 30) d = Math.min(d, Math.max(Math.hypot(x - q[0], z - q[1]) - 1.8, y - q[2]));
  for (let i = 0; i < DUCTS.length; i++) {
    const { s, u, v } = inside(i, x, y, z), L = DUCTS[i].line.long; if (Math.abs(u) > 90) continue;
    for (const g of DUCTS[i].gates) if (g.kind === "shutter") d = Math.min(d, Math.max(Math.abs(u) - HOUSING.w, 9 - Math.abs(u), Math.abs(v) - HOUSING.h, Math.abs(s - g.s) - HOUSING.long));
    if (s >= 0 && s <= L) { const c = box(u, v, DUCT.w, DUCT.h), shut = Math.max(Math.abs(s - L + 7) - 1.5, c); d = Math.min(d, Math.max(box(u, v, DUCT.w + WALL, DUCT.h + WALL), -c), shut); hollow = Math.min(hollow, c); } // (its way out is shut from outside)
    else if (s < 0) { const [w, h] = bell(-s), c = box(u, v, w, h); if (s > -BELL.long) { d = Math.min(d, Math.max(box(u, v, w + WALL, h + WALL), -c)); hollow = Math.min(hollow, c); } else d = Math.min(d, Math.hypot(-BELL.long - s, Math.max(0, -c, box(u, v, w + WALL, h + WALL)))); }
    else { const c = Math.max(L - s, box(u, v, DUCT.w, DUCT.h)); hollow = Math.min(hollow, c); }
  }
  // the front wall, with the holes of the ducts in it
  { const X = Math.abs(x - (FRONT.x0 + FRONT.x1) / 2) - (FRONT.x1 - FRONT.x0) / 2, Z = Math.abs(z - FRONT.z - FRONT.thick / 2) - FRONT.thick / 2, Y = Math.abs(y - (FRONT.y0 + FRONT.y1) / 2) - (FRONT.y1 - FRONT.y0) / 2, w = Math.hypot(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(0, Math.max(X, Y, Z)); d = Math.min(d, Math.max(w, -hollow)); }
  return d;
}
