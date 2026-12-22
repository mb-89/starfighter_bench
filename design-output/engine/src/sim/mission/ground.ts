// ground.ts — the training ground as numbers (training.ts plays it): x to the right, z ahead (= d − TRAIN.d), heights over
// the plain (terrain.ts). It lies far off from the level's rail, where that runs straight.
export const TRAIN = { d: -20000, top: 1050, ring: 26 };
/** The course: out from the base, through the great gorge in the north, over the red canyon and home: x, z of each ring, and how high over the ground. */
export const RINGS: [number, number, number][] = [[230, -320, 55], [470, -190, 80], [560, 90, 70], [560, 340, 60], [380, 520, 90], [130, 640, 70], [-80, 760, 70], [-60, 960, 150], [70, 1140, 150], [130, 1340, 150], [60, 1540, 130], [170, 1740, 90], [420, 1790, 110], [690, 1670, 150], [960, 1630, 150], [1150, 1440, 170], [1100, 1200, 150], [960, 980, 120], [820, 760, 60], [560, 640, 90], [300, 400, 120], [-60, 300, 110], [-330, 130, 120], [-560, 190, 170], [-330, 40, 260], [-60, -260, 130]];
/** Golden balloons, all over the place, some hard to get at: x, z, how high over the ground. */
export const BALLOONS: [number, number, number][] = [[0, 520, 15], [-640, 640, 13], [420, 330, 13], [640, -520, 14], [-790, 900, 12], [-1270, 10, 26], [-700, -430, 26], [-420, -1090, 24], [-655, 830, 60], [900, 20, 26], [120, 1740, 24], [780, -900, 40], [-900, 0, 20], [330, 1230, 30], [1180, 640, 60], [1010, -900, 22]];
