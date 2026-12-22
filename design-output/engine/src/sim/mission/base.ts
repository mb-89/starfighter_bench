// base.ts — what one can fly into at the base in the desert: boxes close around its buildings, and hollow where one can fly
// through: the hall (36 × 18 free along x = 0), under the crane, under the freighter, under the rocket through its trench,
// between the rocket and its tower. Metres; x east, y up, z south; the middle of the base is the origin. The picture is
// systems/desert/base.ts.

/** Its middle, its size and how it is turned about y, as three turns: local z shows to (sin yaw, cos yaw). */
export interface Box { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number }

const on = (x: number, z: number, w: number, h: number, d: number, yaw = 0, y0 = 0): Box => ({ x, y: y0 + h / 2, z, w, h, d, yaw });
const both = (f: (k: number) => Box[]): Box[] => [...f(-1), ...f(1)], each = <T>(l: T[], f: (v: T) => Box[]): Box[] => l.flatMap(f), Q = Math.PI / 2;

export const BASE_BOXES: Box[] = [
  // the hall: walls, the bays along them, the roof's shoulders and its middle, cranes under it, workshops, open doors
  ...both((k) => [on(k * 27.8, 0, 3.4, 16, 100), on(k * 24.4, 0, 7, 3.4, 92), on(k * 25.6, 0, 2.8, 1.2, 92, 0, 9.3), on(k * 25.4, 0, 4.2, 5, 100, 0, 14.4), on(k * 21, 0, 5, 5, 100, 0, 18.4), on(k * 33.6, 0, 10.4, 8.8, 72), on(k * 36.6, 47.4, 18.6, 22.4, 4.6), on(k * 36.6, -47.4, 18.6, 22.4, 4.6)]),
  on(0, 0, 38, 4, 100, 0, 21.6), on(0, -22, 40, 2.6, 3.6, 0, 18.8), on(0, 24, 40, 2.6, 3.6, 0, 18.8),
  // shelters, tower, bunker, the radars
  ...each([92, 130, 168], (z) => [on(-43, z, 28, 9.8, 34, Q), on(-43, z, 35, 3.4, 30, Q)]),
  on(-62, 5, 13, 12, 13), on(-62, 5, 9.4, 24, 9.4, 0, 12), on(-62, 5, 15.2, 8.4, 15.2, 0, 35.4), on(-62, 5, 6, 2.6, 6, 0, 43.8), on(-62, -26, 24, 5, 26), on(-60, -84, 23, 7, 23), on(-60, -84, 17.6, 11.6, 17.6, 0, 7), on(-94, -104, 13, 7.4, 13), on(-94, -104, 14, 7.6, 14, 0, 10.6),
  // where they live; water
  ...each([-66, -46, -26], (z) => [on(-104, z, 37, 8.8, 11.4)]), on(-133, -40, 15, 6.8, 34), on(-139, -4.5, 11.4, 2.9, 26.5), on(-128, -4, 8.6, 4.8, 8.6), on(-113, 40, 6.6, 3.8, 5.4, 0.2),
  // power: two cooling towers, the house between them, the yard
  ...each([-55, -115], (x) => [on(x, -150, 32, 14, 32), on(x, -150, 25, 14, 25, Math.PI / 4), on(x, -150, 23, 28.6, 23, 0, 14)]), on(-85, -128, 24, 9.4, 15), on(-89, -129, 9.6, 7, 9.6, 0, 9.4), on(-85, -113.6, 39, 5.4, 5), on(-32, -127, 22, 5.6, 6), on(-32, -120, 21, 9.6, 0.8), on(-32, -114, 21, 9.6, 0.8),
  // pads: what turns the blast; two craft
  ...each([75, 130], (x) => [on(x, 89, 19, 4.4, 5), on(x, 186, 19, 4.4, 5)]), on(130, 110, 9, 3, 10), on(75, 165, 9, 3, 10),
  // the crane: legs, beam, cab; its containers
  ...both((k) => [on(70 + k * 19.4, 40, 2.4, 21, 14)]), on(72, 40, 54, 3, 8.4, 0, 20.3), on(93.4, 40, 5, 7, 7, 0, 17.8), on(70, 10.4, 21, 5.4, 9.6), on(70, 21.7, 21, 5.4, 6), on(70, 65.4, 21, 5.4, 9.6),
  // the freighter: its hull, the bridge, six legs, the ramp in two steps
  on(150, 13, 43.4, 20, 60, 0, 18.4), on(150, -28, 38, 18, 24, 0, 20.4), on(150, 53, 30, 13, 20, 0, 19.4), on(150, 67.5, 14, 5.6, 9, 0, 23.6), on(150, -26, 19, 9.4, 15, 0, 37), on(150, 9, 11, 2.8, 46, 0, 37), ...both((k) => [on(150 + k * 21, -26, 5.6, 20, 7), on(150 + k * 21, 18, 5.6, 20, 7), on(150 + k * 19.6, 50, 5.6, 20, 7)]),
  on(125, 1.1, 9, 6, 7.8, 0, 14.4), on(116, 1.1, 9, 6, 7.8, 0, 9.2), on(107, 1.1, 9, 6, 7.8, 0, 3.8), on(98, 1.1, 10, 4.6, 7.8), on(186, 8.8, 9.6, 5.4, 21), on(114, 45.6, 21, 5.4, 6),
  // the rocket on its slab over the trench, its engines, its boosters, the tower, two arms, the water tower
  on(290, -40, 26, 3.4, 44, 0, -2.4), on(290, -40, 16, 4, 16, Math.PI / 4), on(290, -40, 12.8, 34.6, 12.8, Math.PI / 4, 1), on(290, -40, 8.6, 38, 8.6, 0, 37), on(290, -82, 11.6, 88, 11.6), on(289, -74, 1.8, 2, 28, 0, 91.6), on(290, -61.4, 3.6, 3.8, 31.4, 0, 46.8), on(290, -61.4, 3.6, 3.8, 31.4, 0, 61.8), on(338, -84, 11, 26, 11), on(338, -84, 13.4, 14.4, 13.4, 0, 24.4), on(232, 20, 20, 5, 22),
  // propellant, its pipes, munition
  ...each([270, 297, 324], (x) => [on(x, 92, 15, 18.8, 15)]), ...each([266, 283, 300, 317], (x) => [on(x, 120, 12, 15, 12)]), on(332, 120, 8.6, 5, 12.6), on(290, 31, 4.2, 6.6, 94), on(213, 106, 83, 2.2, 3), on(167, 106, 8.6, 5, 9.6), ...each([196, 224, 252], (x) => [on(x, 176, 20, 5, 18)]),
  // missiles: the open one, the guard
  on(262, -150, 13, 8, 9), on(222, -124, 14.6, 5, 7.6), on(203, -128, 4.6, 9.6, 4.6),
  // the four silos
  ...each([[24, -133], [70, -157], [116, -133], [162, -157]], ([x, z]) => [on(x, z, 15.2, 38.6, 15.2, Math.PI / 8), on(x, z, 15.2, 38.6, 15.2, -Math.PI / 8)]),
  // guns, masts, the posts at the gate
  ...each([[-37, 197], [374, 180], [374, -176], [-132, -186]], ([x, z]) => [on(x, z, 11.6, 3, 11.6), on(x, z, 6, 4.2, 6, 0, 3)]), on(-78, -186, 3.4, 46, 3.4), on(-130, -84, 2.8, 26, 2.8), on(192, -80, 3.4, 42, 3.4), ...both((k) => [on(k * 27, 205, 6.6, 5.6, 7)]),
  ...each([[200, 200], [391, 199], [393, 10], [391, -198], [196, -200], [20, -200], [-144, -198], [-145, -62], [-55, 60], [306, 200]], ([x, z]) => [on(x, z, 5, 8.6, 5)]),
  // the rock, its two shoulders
  on(-142, 71, 19, 18, 19), on(-143, 86, 14, 12, 14), on(-146, 58, 13, 9, 13),
];
