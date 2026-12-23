// canyon.ts — the canyon run: the great gorge in the north, from the plain through the mountains and out again further east. The
// line the corridor field draws you to (flight.ts, course.ts), the two gates of the clock, and the doorways of light between them.
import { curve, spot, STEP, type Line } from "./line.ts";

/** x, z, y and how far to each side there is room: looked for by tools/terrain/line.ts, in the worn ground as it is (by hand: the end raised, it comes out over the test stand; the start moved to the middle of the rock gate at z 520, which it had brushed). */
const PLAN = [[-4, 520, -6, 34], [-18, 549, -7, 34], [-39, 598, -8, 60], [-57, 662, -11, 83], [-72, 731, -20, 83], [-83, 802, -32, 37], [-89, 870, -44, 19], [-72, 932, -54, 19], [-38, 990, -62, 19], [1, 1048, -57, 22], [39, 1107, -47, 43], [72, 1168, -36, 43], [113, 1219, -30, 43], [144, 1267, -37, 43], [155, 1314, -47, 43], [138, 1362, -57, 43],
  [104, 1412, -64, 43], [70, 1467, -69, 46], [46, 1524, -73, 49], [42, 1582, -74, 49], [61, 1639, -74, 58], [86, 1693, -74, 83], [126, 1736, -73, 83], [177, 1766, -68, 83], [235, 1784, -62, 83], [297, 1792, -54, 83], [359, 1791, -43, 70], [418, 1780, -30, 70], [474, 1752, -17, 70], [533, 1728, -13, 61], [594, 1706, -21, 52], [653, 1683, -32, 41],
  [714, 1667, -44, 52], [776, 1661, -53, 46], [840, 1660, -62, 43], [903, 1657, -69, 34], [964, 1642, -73, 31], [1021, 1615, -73, 31], [1072, 1576, -72, 31], [1119, 1532, -68, 40], [1159, 1485, -57, 43], [1186, 1435, -44, 43], [1187, 1379, -32, 61], [1165, 1317, -20, 43], [1133, 1251, -4, 34], [1094, 1186, 14, 34], [1059, 1126, 30, 34], [1031, 1078, 42, 40], [1012, 1052, 48, 73]];
export const RUN: Line = curve(PLAN);
// (the field ends a little before the walls, and narrows in good time before they do)
{ const a = RUN.at, by = STEP * 0.3; for (const q of a) q.lim = Math.max(13, q.lim * 0.95 - 5); for (let i = 1; i < a.length; i++) a[i].lim = Math.min(a[i].lim, a[i - 1].lim + by); for (let i = a.length - 2; i >= 0; i--) a[i].lim = Math.min(a[i].lim, a[i + 1].lim + by); }
/** Where the clock starts and stops (m along it): in the valley's mouth, and where the walls fall back again. */
export const GO = 190, STOP = 2820;
/** The gates: half as wide as this, and so high from the middle up; the doorways between them, and every how many metres one hangs. */
export const FRAME = { w: 32, h: 24 }, DOOR = { w: 17, h: 12 };
/** Where the doorways hang: closer together where it turns or climbs. */
export const DOORS: number[] = (() => { const o: number[] = []; let left = 90; for (let s = GO; s < STOP - 60; s += STEP) { const q = spot(RUN, s); left -= STEP * (1 + Math.min(1.1, Math.abs(q.bend) * 90 + Math.abs(q.rise) * 2)); if (left <= 0) { o.push(s); left = 150; } } return o; })();
