// shape.ts — the training ground as it was drawn, before rain, frost and rivers went over it: where the gorges, the ranges, the
// needles and the plain lie. tools/terrain/ wears it down once and for all (data.ts); terrain.ts is what comes of it. Past the
// fine ground, out to the horizon, this shape is still what you see. x to the right (east), z ahead at the start (north).
export const FLOOR = -34;
/** The lowest lakes lie about here. */
export const WATER = FLOOR - 58;
/** The grid: N × N squares of CELL metres. */
export const N = 1200, CELL = 4, HALF = (N * CELL) / 2;
/** Up to where you fly; and up to where the fine ground goes (beyond it, only looked at: systems/desert). */
export const EDGE = 2150, FAR = 2340;
/** The warp gate south of the base, in a bay of its own mountain: a ring that stands upright, its middle at y = 0. You come out of it going north. */
export const GATE = { z: -820, R: 60, r: 6 };

export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (x: number, z: number) => { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
/** Smooth noise, −1 … 1, about one hump per unit. */
export function noise(x: number, z: number): number {
  const i = Math.floor(x), k = Math.floor(z), u = x - i, v = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return mix(mix(hash(i, k), hash(i + 1, k), a), mix(hash(i, k + 1), hash(i + 1, k + 1), a), b) * 2 - 1;
}
export const fbm = (x: number, z: number, n: number) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += noise(x, z) * a; x = x * 2.03 + 17.3; z = z * 2.03 - 9.1; a *= 0.5; } return s; };

/** The big gorges: smooth lines through these places (x, z), and how wide the bottom is there (half). They start level with
 *  the plain and go down below the water in between. */
type Bend = [number, number, number];
const BENDS: Bend[][] = [
  // the red canyon, west of the base: out, round, and back from the south
  [[-330, 130, 64], [-560, 190, 52], [-850, 300, 46], [-1130, 260, 44], [-1270, 10, 42], [-1180, -270, 38], [-930, -360, 36], [-700, -430, 34], [-660, -650, 32], [-740, -880, 32], [-620, -1070, 30], [-420, -1090, 32], [-270, -920, 36], [-225, -700, 42], [-170, -470, 60]],
  // the great gorge, through the mountains in the north, with a lake in a cauldron
  [[-60, 640, 110], [-90, 900, 74], [60, 1130, 60], [150, 1330, 54], [40, 1530, 72], [120, 1740, 160], [420, 1790, 84], [700, 1660, 58], [980, 1640, 56], [1180, 1430, 62], [1100, 1190, 74], [960, 980, 100]],
  // the slit in the south-east, with a round hole in it
  [[520, -470, 70], [700, -600, 40], [860, -760, 34], [1010, -900, 118], [1190, -1010, 34], [1330, -900, 30], [1400, -680, 36], [1290, -450, 48], [1120, -260, 80]],
];
const smoothed = (B: Bend[]): Bend[] => {
  const o: Bend[] = [];
  for (let i = 0; i + 1 < B.length; i++) {
    const a = B[Math.max(0, i - 1)], b = B[i], c = B[i + 1], d = B[Math.min(B.length - 1, i + 2)];
    for (let j = 0; j < 14; j++) { const u = j / 14; o.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u ** 3)) as Bend); }
  }
  o.push(B[B.length - 1]); return o;
};
export const GORGES = BENDS.map(smoothed), CANYON = GORGES[0];
const REACH = 420, AREA = GORGES.map((g) => [Math.min(...g.map((q) => q[0])) - REACH, Math.max(...g.map((q) => q[0])) + REACH, Math.min(...g.map((q) => q[1])) - REACH, Math.max(...g.map((q) => q[1])) + REACH]);
/** How far outside a gorge's bottom (below 0: over it; up to about REACH), how far along it (0 … 1), and how far from its middle. */
function gorge(k: number, x: number, z: number): [number, number, number] {
  const A = AREA[k]; if (x < A[0] || x > A[1] || z < A[2] || z > A[3]) return [REACH, 0, REACH + 60];
  const L = GORGES[k]; let D = 1e9, w = 40, at = 0;
  for (let i = 0; i + 1 < L.length; i++) {
    const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), q = (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2;
    if (q < D) { D = q; w = a[2] + (b[2] - a[2]) * t; at = (i + t) / (L.length - 1); }
  }
  D = Math.sqrt(D); return [D - w, at, D];
}

/** Rock needles: x, z, how thick, how high. */
export const NEEDLES: [number, number, number, number][] = [[-470, 640, 30, 250], [-600, 760, 25, 190], [-720, 690, 36, 310], [-560, 900, 22, 160], [-840, 820, 28, 240], [-700, 960, 34, 340], [-420, 860, 24, 210], [-880, 1010, 24, 180], [-560, 1080, 30, 280], [-960, 700, 26, 200], [-350, 730, 17, 120], [-760, 830, 18, 150],
  // and buttes, broad ones, on the plain
  [360, 640, 52, 110], [640, 470, 38, 170], [960, 610, 62, 150], [720, 90, 58, 96], [1010, 20, 78, 190], [330, 930, 44, 130], [250, -640, 46, 120], [700, -960, 54, 170], [1230, 430, 46, 140], [-230, 1000, 40, 160], [120, -1350, 60, 180], [520, -1420, 40, 240]];
/** Places that stay open: x, z, how far. */
const OPEN: [number, number, number][] = [[-650, 850, 420], [760, 800, 440], [1080, 330, 420], [420, -1100, 420]];
/** Stone arches: x, z, how it is turned (0: you fly through going north), the opening's half width, how thick; and how high its middle stands. */
export const ARCHES: { x: number; z: number; yaw: number; R: number; r: number; up: number }[] = [
  { x: 0, z: 520, yaw: 0.1, R: 46, r: 13, up: 2 }, { x: -640, z: 640, yaw: -0.7, R: 34, r: 10, up: 6 }, { x: 420, z: 330, yaw: 1.0, R: 38, r: 11, up: 0 }, { x: 640, z: -520, yaw: 2.2, R: 40, r: 12, up: 3 }, { x: -790, z: 900, yaw: 0.5, R: 30, r: 9, up: 8 },
];

/** An arch is thicker at its feet: by how much, at this height (the sine of the angle). */
export const foot = (s: number) => 1 + 0.35 * Math.max(0, 0.6 - s);

/** How high the rock stands, so far inside its edge (m): a wall, a ledge, a wall, a ledge, a last wall. */
const wall = (d: number, H: number) => 0.44 * H * smooth(-3, 34, d) + 12 * smooth(30, 96, d) + 0.34 * H * smooth(90, 122, d) + 10 * smooth(120, 180, d) + 0.22 * H * smooth(170, 196, d);
/** Rubble at the foot of a wall. */
const rubble = (d: number, wide: number, high: number) => high * smooth(-wide, 6, d) ** 1.6;
/** Towers: one in each square, some high, some not. */
function towers(x: number, z: number, size: number, rough: number): number {
  const i = Math.floor(x / size), k = Math.floor(z / size); let m = 0;
  for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const p = i + a, q = k + b, h = hash(p + 311, q - 97), X = (p + 0.2 + 0.6 * hash(p, q + 7)) * size, Z = (q + 0.2 + 0.6 * hash(p - 5, q)) * size, r = size * (0.22 + 0.26 * hash(p + 9, q + 3)); m = Math.max(m, h * h * (1 - smooth(r * 0.45, r * 1.15, Math.hypot(x - X, z - Z) + rough * 0.7))); }
  return m;
}
/** How much of the high mountains there is in this direction: 1 in the north, 0 in the south. */
export const alpine = (x: number, z: number) => { const r = Math.hypot(x, z) || 1; return ((1 + (z * 0.985 - x * 0.17) / r) / 2) ** 2 * smooth(300, 900, r); };

/** The height over the plain, worked out in full. */
export function rise(x: number, z: number): number {
  const r = Math.hypot(x, z), A = alpine(x, z), off = beside(x, z), calm = smooth(20, 300, off) * smooth(0, 160, lane(x, z));
  // flutes and buttresses: they shift where a wall stands, the same at every height
  const n1 = noise(x / 74, z / 74), n2 = noise(x / 31 + 5, z / 31), n3 = noise(x / 12.5, z / 12.5 + 9), rough = 15 * (1 - 2 * Math.abs(n1)) + 7 * (1 - 2 * Math.abs(n2)) + 2.6 * n3;
  let h = calm * (9 + 11 * fbm(x / 310, z / 310, 4) + 3.5 * (1 - Math.abs(noise(x / 95 + z / 260, z / 120))));
  // the mountains' edge round the plain, near in the north and far in the south; and the gorges that wander through them
  let edge = r - (1880 - 860 * A) + 130 * noise(x / 340, z / 340 + 5) + 55 * noise(x / 130 + 9, z / 130);
  for (const o of OPEN) edge = Math.min(edge, Math.hypot(x - o[0], z - o[1]) - o[2] + 50 * noise(x / 110, z / 110));
  const vx = x + 150 * noise(x / 260, z / 260 + 4), vz = z + 150 * noise(x / 260 - 7, z / 260), a = 0.6, ux = vx * a - vz * 0.8, uz = vx * 0.8 + vz * a, vein = Math.abs(noise(ux / 520 + 2.4, uz / 520 - 6.1) + 0.3 * noise(ux / 210, uz / 210 + 3)) * 400 - 50;
  // the high plain the red canyon lies in
  const g0 = gorge(0, x, z), g1 = gorge(1, x, z), g2 = gorge(2, x, z), slim = smooth(-330, -215, x);
  const red = Math.min(215 - 130 * slim - g0[2] + 40 * noise(x / 120 + 3, z / 120), (r - 330) * 1.2, x < 0 ? 1e3 : -1e3), se = Math.min(190 - g2[2] + 40 * noise(x / 120, z / 120 + 8), (Math.hypot(x - 230, z) - 480) * 1.0, x > 0 ? 1e3 : -1e3);
  const path = Math.min(g0[0], g1[0], g2[0]), own = mount(x, z) + 6 * noise(x / 60, z / 60), rest = Math.max(Math.min(edge, vein), red, se), land = Math.max(rest, own), d = Math.min(land, path) + rough;
  const H = own > rest ? MOUNT.high * (0.94 + 0.12 * noise(x / 130 + 4, z / 130)) : land === red && red > edge ? 215 + 30 * noise(x / 260, z / 260) : land === se && se > edge ? 190 + 50 * noise(x / 260, z / 260) : (150 + 600 * A) * (0.86 + 0.42 * noise(x / 390 + 7, z / 390));
  if (d > -130) {
    h += Math.min(rubble(Math.max(edge, red, se, own) + rough, 60 + 60 * A, 24 + 46 * A), rubble(path + rough, 30, 26), rubble(Math.max(vein, -edge, red, se, own) + rough, 34, 30));
    if (d > -4) { h += wall(d, H); const up = smooth(110, 230, d); if (up > 0) h += up * (A * (300 * towers(x, z, 150, rough) + 120 * towers(x + 70, z - 40, 62, rough)) + (1 - A) * (own > rest ? 110 * towers(x, z, 130, rough) : 46 * towers(x, z, 210, rough)) + 14 * n1); }
  }
  // the bottoms go down below the water
  const deep = (g: [number, number, number]) => smooth(0, 0.17, g[1]) * smooth(1, 0.83, g[1]) * (1 - smooth(-4, 50, g[0]));
  const D0 = deep(g0), D1 = deep(g1), D2 = deep(g2), D3 = smooth(-0.15, 0.25, noise(x / 800 + 3, z / 800)) * (1 - smooth(0, 60, vein)) * smooth(40, 260, edge), down = Math.max(D0, D1, D2, D3), g = D0 === down ? g0 : D1 === down ? g1 : g2;
  if (down > 0) h = h * (1 - 0.9 * down * (1 - smooth(-6, 14, d))) - (74 + 5 * n1 - 30 * (D3 === down ? 0.2 : Math.min(1, g[2] / Math.max(20, g[2] - g[0])) ** 2)) * down;
  for (const n of NEEDLES) { const D = Math.hypot(x - n[0], z - n[1]); if (D < n[2] * 2.8) { const a = D + rough * 0.42, up = n[3] * (0.62 * (1 - smooth(n[2] * 0.72, n[2] * 1.02, a)) + 0.28 * (1 - smooth(n[2] * 0.42, n[2] * 0.62, a)) + 0.1 * (1 - smooth(n[2] * 0.9, n[2] * 2.6, a))); h += up * (1 + 0.012 * rough); } }
  // flat where the base stands, and on the way there from the gate
  return h * smooth(0, 110, off) * (own > -40 && z < MOUNT.lip + 40 ? 1 : smooth(0, 70, lane(x, z)));
}

/** The base's plain: flat, at FLOOR. How far outside it a place is. */
const PLAIN = { x0: -210, x1: 400, z: 215 };
export const beside = (x: number, z: number) => Math.hypot(x - clamp(x, PLAIN.x0, PLAIN.x1), z - clamp(z, -PLAIN.z, PLAIN.z));
/** The flame trench under the launch pad: how deep it is cut there. The bottom is level (28 m wide), its sides stand steep, both ends slope up. */
export const TRENCH = { x0: 215, x1: 375, z: 40, half: 14, deep: 12, ramp: 24 };
export const trench = (x: number, z: number) => TRENCH.deep * (1 - clamp((Math.abs(z - TRENCH.z) - TRENCH.half - 2) / 4)) * clamp(Math.min(x - TRENCH.x0, TRENCH.x1 - x) / TRENCH.ramp);

/** The rock lies in layers that swell a little, hard ones and soft ones: in the high mountains thick hard banks with thin soft
 *  bands between, in the red desert thinner and more even. How hard (0 … 1), by the height in the pile; every half metre. */
export const LAYERS = 2400, LAYER0 = -200;
export const layers = [0, 1].map((high) => {
  const t = new Float32Array(LAYERS); let y = 0, n = 0;
  while (y < LAYERS) { const a = hash(n, 31 + high), b = hash(n, 57 + high), firm = n % 2, thick = Math.round(2 * (high ? (firm ? 34 + 80 * a * a : 9 + 13 * a) : firm ? 13 + 26 * a : 8 + 15 * a)), H = firm ? 0.82 + 0.18 * b : 0.25 * b; for (let i = 0; i < thick && y < LAYERS; i++, y++) t[y] = H; n++; }
  return t;
});
/** How far the layers are lifted at a place: the height in the pile is y over the plain plus this (−33 … 33). */
export const swell = (x: number, z: number) => 26 * noise(x / 900 + 3, z / 900) + 7 * noise(x / 210, z / 210 + 8);
/** Cracks: two sets of upright joints run through the rock, bent a little; frost opens them, and what stands between is left as
 *  towers and buttresses. 1 in a crack, 0 away from it. */
export function crack(x: number, z: number): number {
  const wx = x + 34 * noise(x / 160, z / 160 + 1) + 9 * noise(x / 40, z / 40), wz = z + 34 * noise(x / 160 + 6, z / 160) + 9 * noise(x / 40, z / 40 + 5); let c = 0;
  for (const [a, b, gap, n] of [[0.94, 0.34, 84, 1], [-0.42, 0.91, 118, 2], [0.6, -0.8, 260, 3]]) { const u = (wx * a + wz * b) / gap, i = Math.round(u), w = 2.5 + 5 * hash(i, 90 + n), off = (u - i - 0.5 * (hash(i, 70 + n) - 0.5)) * gap; c = Math.max(c, (0.35 + 0.65 * hash(i, 40 + n)) * (1 - smooth(w * 0.4, w * 1.6, Math.abs(off)))); }
  return c;
}
/** The gate's mountain: its middle, its half axes, how high it stands over the plain. Its north side is steep and hangs over
 *  (terrain.ts, roof): so far north goes the lip, so far the foot of the cliff, so far the back of the bay; and how wide the bay is (half). */
export const MOUNT = { z: -1010, a: 330, b: 225, high: 330, lip: -720, foot: -785, back: -905, wide: 105 };
/** The grid of the overhang (terrain.ts, roof): from here, so many places. */
export const ROOF = { x: -208, z: -920, nx: 105, nz: 66 };
/** How far inside the mountain's edge a place is (m, about). */
export function mount(x: number, z: number): number {
  const u = x / MOUNT.a, v = (z - MOUNT.z) / MOUNT.b, e = Math.hypot(u, v), d = (1 - e) * (v > 0 ? mix(260, 420, v * v) : 235);
  return Math.max(d, Math.min(150 - Math.abs(x) + 14 * noise(z / 40, 3.3), MOUNT.lip + 30 - z + 13 * noise(x / 46, 8.1) - (x / 60) ** 2 * 3.4, z - MOUNT.z)); // (and its nose, over the gate)
}
/** How far beside the way from the gate to the base a place is: nothing stands in it. */
export const lane = (x: number, z: number) => (z < MOUNT.z ? 1e3 : Math.hypot(Math.max(0, Math.abs(x) - 110), Math.max(0, z)));
/** The bay under the mountain, and the flat ground before it: how much of the ground is cut away there (0 … 1). */
export function bay(x: number, z: number): number {
  const a = Math.abs(x), n = 5 * noise(x / 23, z / 23 + 4), wide = z < MOUNT.foot + 8 * noise(x / 30, 1.7) ? MOUNT.wide + 4 + Math.max(0, n) : 178 + 2 * n - 0.6 * Math.max(0, z - MOUNT.lip); if (z < MOUNT.back + Math.min(0, n) || z > -560) return 0;
  return a < wide ? 1 : 0;
}
/** The launch trench under the ring: how deep. */
export const launch = (x: number, z: number) => 41 * (1 - clamp((Math.abs(x) - 76) / 7)) * clamp((z + 896) / 9) * clamp((-620 - z) / 165);
/** The underside of the mountain's overhang, over the bay (y as in the level): a rough vault. */
export const vault = (x: number, z: number) => { const u = Math.abs(x) / MOUNT.wide; return 85 - 45 * Math.min(u * u, 1.35) - 22 * smooth(-868, -912, z) + 10 * smooth(-770, -725, z) + 5 * noise(x / 26, z / 26) + 3 * Math.abs(noise(x / 9, z / 13)) + 1.6 * noise(x / 5.5, z / 5.5); };
/** Which pile: 0 the red one, 1 the mountains'. */
export const pile = (x: number, z: number) => smooth(0.3, 0.42, alpine(x, z) + 0.12 * noise(x / 300, z / 300 + 2));
/** How hard the rock is at a place (y as in the level), 0 … 1. */
export const hardAt = (x: number, z: number, y: number) => { const q = clamp(((y - FLOOR + swell(x, z) - LAYER0) * 2) | 0, 0, LAYERS - 1); return mix(layers[0][q], layers[1][q], pile(x, z)); };
