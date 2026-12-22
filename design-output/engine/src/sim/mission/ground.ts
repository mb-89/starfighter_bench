// ground.ts — the training ground as numbers (training.ts plays it): x to the right, z ahead (= d − TRAIN.d), heights over
// the plain (terrain.ts). It lies far off from the level's rail, where that runs straight.
export const TRAIN = { d: -20000, top: 420, ring: 26 };
/** The course round the base: x, z of each ring, and how high over the ground. */
export const RINGS: [number, number, number][] = [[210, -330, 50], [430, -140, 78], [470, 120, 60], [330, 330, 34], [120, 480, 74], [-130, 500, 40], [-330, 380, 90], [-470, 180, 150], [-430, -60, 165], [-250, -210, 110]];
/** Golden balloons, all over the place, some hard to get at: x, z, how high over the ground. */
export const BALLOONS: [number, number, number][] = [[0, 520, 15], [-640, 640, 13], [420, 330, 13], [640, -520, 14], [-790, 900, 12], [-1180, 130, 30], [-700, -430, 26], [-420, -1090, 24], [-655, 830, 60], [900, 20, 26], [930, 610, 24], [780, -900, 40], [-900, 0, 20], [330, 1230, 30], [1180, 640, 60], [120, -1150, 14]];
