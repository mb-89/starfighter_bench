// base.ts — what one can fly into at the base in the desert: boxes close around its buildings, tower, tanks, masts and
// the rock with the waterfall. Metres; x east, y up, z south; the middle of the base is the origin. The picture is
// systems/desert/base.ts.

/** Centre, full sizes, turned about y (radians, as three.js does). */
export interface Box { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number }

/** Standing on the ground (or on y0). */
const on = (x: number, z: number, w: number, h: number, d: number, yaw = 0, y0 = 0): Box => ({ x, y: y0 + h / 2, z, w, h, d, yaw });
const Q = Math.PI / 4;

export const BASE_BOXES: Box[] = [
  on(2, 36, 56, 0.6, 56), // the landing pad
  // hangars: the walls, and a narrower box under the curve of the roof
  on(6, -54, 31, 9.5, 44), on(6, -54, 21, 5, 44, 0, 9.5), on(43, -54, 31, 9.5, 44), on(43, -54, 21, 5, 44, 0, 9.5), on(24.5, -52, 7, 8.9, 30),
  on(96, -16, 38, 11.5, 36, -Q), on(94.6, -17.4, 27, 5.2, 36, -Q, 11.5),
  // tower: house, shaft, cabin, antenna; the wing beside it
  on(-34, -24, 24.5, 7.6, 18.5), on(-34, -24, 9, 17.4, 9, 0, 7.6), on(-34, -24, 13.4, 10, 13.4, 0, 25), on(-34, -24, 0.8, 5.2, 0.8, 0, 35), on(-51, -21, 13.5, 5.8, 12.5),
  // quarters and domes
  on(-58, 28, 30.5, 9.8, 15.5, 0.14), on(-54, 28, 14, 3, 10, 0.14, 9.8), on(-66, 8, 20.5, 6.4, 13.5, 0.14), on(-72, -22, 17, 9.5, 17), on(-56, -48, 12.5, 7.8, 12.5),
  // the dish turns: its box holds it in every direction
  on(-84, -58, 19.5, 7.8, 16.5, -0.2), on(-84, -58, 13, 14, 13, 0, 7.8),
  // fuel
  on(70, 76, 13.4, 13.2, 13.4), on(88, 76, 13.4, 13.2, 13.4), on(98, 60, 9.6, 17, 9.6), on(69.8, 56, 12.6, 6.5, 15), on(85, 53, 9.5, 5.6, 8.5),
  // masts
  on(-26, -104, 2.2, 30.6, 2.2), on(118, -74, 2, 25.6, 2), on(-122, -14, 1.9, 21.6, 1.9), on(126, 76, 1.8, 19.6, 1.8),
  // the rock at the lagoon: its high part and two shoulders
  on(-142, 71, 19, 18, 19), on(-143, 86, 14, 12, 14), on(-146, 58, 13, 9, 13),
];
