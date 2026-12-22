// level1.ts — the first level as data: a run at a dreadnought you see from the first second.
// Distances are along the rail (60 per second at cruise). The mission system reads this file;
// nothing here is code that runs per tick.
//
//   0     the drop: a dogfight, the dreadnought far ahead
//   2000  first line: gun platforms, swarmers
//   4100  calm: a broken frigate among rocks; you fly through it
//   5800  second line: two frigates in their own flak, then a field too dense for anything but shields
//   8700  the prongs: into the canyon, down to the throat; break it open (shields' tip)
//   10140 the tunnel   11440 the reactor (weapons' tip at the end)   11840 out, fast (drives' tip)

export const DREAD = 8700; // where the prongs' tips are
export const THROAT = DREAD + 1440;
export const TUNNEL_END = 11340;
export const ARENA = 11440; // where you stop and circle
export const CORE = ARENA + 150; // the core's centre: chamber radius 250 round it
/** The flak: where it is, how wide, from where on you hear it, and how early you are warned (8 s). */
export const FLAK = { at: 7500, to: 8080, x: 170, y: 100, seen: 6500, warn: 480 };
export const OUT = CORE + 250; // the far gate
export const EXIT = 15000; // the stern

/** Paths in your frame: [seconds, x, y, ahead]. Flyers chase the point along them. */
export const PATHS: number[][][] = [
  /* 0 cross from the left */ [[0, -190, 40, 330], [1.6, -70, 24, 210], [3.0, 20, 4, 130], [4.2, 70, -10, 95], [5.4, 60, 22, 120], [7, -20, 30, 150], [8.6, -90, 40, 110], [10.4, -150, 80, -30]],
  /* 1 cross from the right */ [[0, 190, 30, 330], [1.6, 70, 20, 210], [3.0, -20, 0, 130], [4.2, -70, 12, 95], [5.4, -60, -14, 120], [7, 20, -20, 150], [8.6, 90, 10, 110], [10.4, 150, 60, -30]],
  /* 2 head on, breaks upward */ [[0, 0, 10, 620], [2.2, 14, 4, 330], [3.8, -12, -4, 170], [5, 4, 6, 80], [5.9, 26, 46, 24], [6.8, 60, 120, -40]],
  /* 3 overtakes from behind, hangs ahead of you, leaves */ [[0, 34, 34, -30], [1.1, 22, 20, 60], [2.4, -14, 6, 125], [4.2, -40, -10, 140], [6, 8, 18, 120], [7.8, 44, 2, 150], [9.4, 0, -8, 190], [11.6, -60, 60, 460]],
  /* 4 the other shoulder */ [[0, -34, 30, -30], [1.1, -22, 16, 60], [2.4, 14, -2, 125], [4.2, 40, 14, 140], [6, -8, -10, 120], [7.8, -44, 16, 150], [9.4, 0, 20, 190], [11.6, 60, 70, 460]],
  /* 5 corkscrew toward you */ [[0, 0, 60, 560], [1, 40, 20, 430], [2, 0, -24, 330], [3, -40, 14, 250], [4, 0, 44, 180], [5, 38, 10, 125], [6, 0, -20, 80], [7, -46, 20, 20], [7.8, -90, 60, -40]],
  /* 6 low pass along the floor */ [[0, -60, -24, 460], [2, -30, -22, 260], [3.6, 10, -18, 150], [5, 40, -6, 110], [6.4, 10, 24, 120], [8, -30, 30, 90], [9.2, -60, 60, -30]],
  /* 7 swarm: comes at you */ [[0, 0, 0, 520], [2.4, 0, 0, 230], [4.4, 0, 0, 90], [5.6, 0, 0, 0], [6.2, 0, 0, -40]],
  /* 8 hangs in the arena */ [[0, -120, 60, 120], [1.6, -50, 24, 90], [3.4, 0, -20, 80], [5.4, 52, 10, 95], [7.4, 0, 34, 85], [9.4, -50, -8, 95], [11.4, 40, -10, 60], [12.6, 90, 40, -30]],
];

export type Ev =
  | { at: number; wave: "interceptor" | "swarmer"; n: number; path: number; gap?: number; x?: number; y?: number; dx?: number; dy?: number; pol?: number }
  | { at: number; platform: true; x: number; y: number; d: number; yaw?: number }
  | { at: number; frigate: true; x: number; y: number; d: number; vd: number; yaw?: number }
  | { at: number; turret: true; x: number; y: number; d: number; up: number; pol?: number }
  | { at: number; flakAt: number; to: number; k: number }
  | { at: number; cp: number };

const canyonTurrets: Ev[] = [
  [90, 34, 0], [150, -36, 0], [330, 30, 0, 0], [390, -30, 0, 1], [560, 40, 0], [600, 0, 0], [760, -38, 0, 0], [800, 38, 0, 1], [980, 20, 0], [1010, -24, 0], [1180, 34, 0, 1], [1200, -34, 0, 0],
].map(([d, x, , pol]) => ({ at: DREAD + d - 420, turret: true, x, y: -38, d: DREAD + d, up: 1, pol }));

export const SCRIPT: Ev[] = [
  { at: 0, cp: 0 },
  // the drop: already a fight
  { at: 0, wave: "interceptor", n: 3, path: 0, gap: 0.5, dy: 7 },
  { at: 130, wave: "interceptor", n: 3, path: 3, gap: 0.6, dx: 12 },
  { at: 520, wave: "interceptor", n: 4, path: 2, gap: 0.35, dx: 14, x: -20 },
  { at: 860, wave: "swarmer", n: 8, path: 7, gap: 0.22, dx: 9, x: -30, y: 6 },
  { at: 1080, wave: "interceptor", n: 3, path: 1, gap: 0.5, dy: -7, pol: 0 },
  { at: 1330, wave: "interceptor", n: 4, path: 5, gap: 0.45 },
  { at: 1600, wave: "interceptor", n: 3, path: 4, gap: 0.6, dx: -12 },
  { at: 1700, wave: "swarmer", n: 8, path: 7, gap: 0.2, dx: -9, x: 34, y: -4 },
  // first line
  { at: 2000, cp: 1 },
  { at: 2000, platform: true, x: -46, y: -6, d: 2760 },
  { at: 2150, wave: "interceptor", n: 3, path: 5, gap: 0.5, x: 20 },
  { at: 2450, platform: true, x: 52, y: 10, d: 3180 },
  { at: 2560, wave: "swarmer", n: 10, path: 7, gap: 0.18, dx: 7, x: -32, y: 12 },
  { at: 2800, wave: "interceptor", n: 4, path: 3, gap: 0.5, dx: 10, pol: 1 },
  { at: 3000, platform: true, x: 0, y: -26, d: 3700 },
  { at: 3150, wave: "interceptor", n: 4, path: 0, gap: 0.45, dy: 8 },
  { at: 3420, wave: "swarmer", n: 10, path: 7, gap: 0.18, dx: -7, x: 32, y: -8 },
  // calm: the wreck
  { at: 4100, cp: 2 },
  { at: 4900, wave: "swarmer", n: 6, path: 7, gap: 0.3, dx: 10, x: -25, y: 4 },
  { at: 5350, wave: "interceptor", n: 3, path: 4, gap: 0.7, dx: -10 },
  // second line
  { at: 5800, cp: 3 },
  { at: 5700, frigate: true, x: -56, y: 14, d: 6300, vd: 8, yaw: 0 },
  { at: 6050, wave: "interceptor", n: 4, path: 1, gap: 0.45, dy: 8, pol: 0 },
  { at: 6080, frigate: true, x: 54, y: -12, d: 6740, vd: 10, yaw: 0 },
  { at: 6300, wave: "interceptor", n: 4, path: 3, gap: 0.5, dx: 9, pol: 1 },
  { at: 6640, wave: "swarmer", n: 12, path: 7, gap: 0.15, dx: 6, x: -34, y: 0 },
  { at: 7250, flakAt: FLAK.at, to: FLAK.to, k: 1 },
  { at: 8060, wave: "interceptor", n: 3, path: 2, gap: 0.4, dx: 16, x: -16 },
  // the canyon
  { at: 8280, cp: 4 },
  { at: 8300, wave: "interceptor", n: 3, path: 3, gap: 0.6, dx: 10 },
  ...canyonTurrets,
  { at: 8960, wave: "interceptor", n: 3, path: 6, gap: 0.5, dx: 8 },
  { at: 9260, wave: "swarmer", n: 8, path: 7, gap: 0.2, dx: 8, x: -28, y: 0 },
  { at: 9560, cp: 5 },
  // the tunnel
  { at: 10180, cp: 6 },
  { at: 10250, wave: "swarmer", n: 8, path: 7, gap: 0.25, dx: 7, x: -24, y: 0 },
  ...[[10560, -22, 1], [10600, 22, 1], [10840, 0, -1], [10880, 24, 1], [11060, -24, -1], [11090, 24, -1]].map(([d, x, up]): Ev => ({ at: d - 420, turret: true, x, y: up > 0 ? -36 : 36, d, up })),
  { at: 10700, wave: "interceptor", n: 3, path: 2, gap: 0.5, dx: 14, x: -14 },
].sort((a, b) => a.at - b.at) as Ev[];

/** Where you start again. The boss (7) and the way out (8) are reached by state, not by the script. */
export const CHECKPOINTS = [0, 2000, 4100, 5650, 8280, 9560, 10180, ARENA, CORE - 60];

/** Things you can hit. `mv`: slides along x or y by amp·sin(w·t + ph), t in seconds of the mission. */
export interface Solid { t: "girder" | "beam" | "door" | "wall" | "rock" | "bow" | "stern"; d: number; hd: number; x: number; y: number; hw: number; hh: number; r?: number; rot?: number; mv?: { ax: "x" | "y"; amp: number; w: number; ph: number }; seed?: number }

function rngOf(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A pair of blast door halves leaving a gap (centre g, half height h), across x or y. */
function doors(d: number, g: number, h: number, across: "x" | "y", mv?: Solid["mv"]): Solid[] {
  const half = 37, far = g + h + half, low = g - h - half;
  return across === "y"
    ? [{ t: "door", d, hd: 5, x: 0, y: far, hw: 61, hh: half, rot: 2, mv }, { t: "door", d, hd: 5, x: 0, y: low, hw: 61, hh: half, rot: 0, mv }]
    : [{ t: "door", d, hd: 5, x: far, y: 0, hw: half, hh: 61, rot: 1, mv }, { t: "door", d, hd: 5, x: low, y: 0, hw: half, hh: 61, rot: 3, mv }];
}

function build(): Solid[] {
  const o: Solid[] = [], r = rngOf(11);
  // rocks: a loose belt round the wreck; none on the line you arrive on
  for (let i = 0; i < 74; i++) {
    const d = 4150 + r() * 1650, big = r() < 0.16, R = big ? 16 + r() * 20 : 3.5 + r() * 8, a = r() * Math.PI * 2;
    const rad = big ? 85 + r() * 110 : 14 + r() * 110;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad * 0.7;
    if (Math.abs(d - 5050) < 190 && Math.abs(x) < 70 && Math.abs(y) < 60) continue;
    o.push({ t: "rock", d, hd: R, x, y, hw: R, hh: R, r: R, seed: Math.floor(r() * 1e6) });
  }
  // a thin scatter of far, huge ones for depth, out of reach
  for (let i = 0; i < 26; i++) { const d = 3600 + r() * 2900, R = 26 + r() * 60, a = r() * Math.PI * 2, rad = 230 + r() * 480; o.push({ t: "rock", d, hd: R, x: Math.cos(a) * rad, y: Math.sin(a) * rad * 0.6, hw: R, hh: R, r: R, seed: Math.floor(r() * 1e6) }); }
  // the wreck: bow to the left, stern to the right and further on, the way between them
  o.push({ t: "bow", d: 4960, hd: 95, x: -50, y: 2, hw: 22, hh: 24 }, { t: "stern", d: 5130, hd: 90, x: 52, y: -6, hw: 22, hh: 28 });
  // girders over the canyon
  for (const [d, y] of [[250, 6], [480, -20], [690, 20], [880, -16], [900, 30], [1080, 4], [1290, -14]]) o.push({ t: "girder", d: DREAD + d, hd: 5, x: 0, y, hw: 70, hh: 7.5 });
  // the tunnel in: slow doors, some moving
  o.push(...doors(10480, -6, 17, "y"), ...doors(10740, 12, 16, "x"), ...doors(10960, 0, 16, "y", { ax: "y", amp: 12, w: 0.9, ph: 0 }), ...doors(11180, 0, 17, "x", { ax: "x", amp: 20, w: 0.8, ph: 1 }));
  // the way out, fast: beams come down, doors stand half shut
  const way: [number, string, number][] = [
    [12180, "b", -12], [12440, "y", 9], [12700, "b", 12], [12720, "b", -24], [12980, "x", -18], [13230, "b", 0], [13460, "y", -11], [13700, "x", 20], [13920, "b", 14], [13940, "b", -8], [14160, "y", 10], [14390, "x", -8], [14610, "b", -14], [14630, "b", 18],
  ];
  for (const [d, k, g] of way) if (k === "b") o.push({ t: "beam", d, hd: 5, x: 0, y: g, hw: 62, hh: 5 }); else o.push(...doors(d, g, k === "x" ? 19 : 15, k as "x" | "y"));
  return o.sort((a, b) => a.d - b.d);
}
export const SOLIDS: Solid[] = build();

/** How far you may fly, along the way: [d, half width, lowest, highest]. */
export const ROOM: [number, number, number, number][] = [
  [0, 66, -34, 44], [DREAD - 160, 66, -34, 44], [DREAD + 60, 50, -31, 46], [THROAT - 420, 50, -31, 46], [THROAT - 170, 9, -9, 9], [THROAT + 30, 9, -9, 9], [THROAT + 170, 43, -27, 27], [TUNNEL_END - 40, 43, -27, 27], [ARENA, 58, -38, 42],
  [OUT - 120, 58, -38, 42], [OUT + 20, 43, -27, 27], [EXIT, 43, -27, 27], [EXIT + 200, 66, -34, 44],
];
/** Rail speed at cruise. */
export const SPEEDS: [number, number][] = [[0, 60], [THROAT - 700, 62], [THROAT - 200, 74], [THROAT + 300, 60], [TUNNEL_END, 60]];
/** Where a tip of the triangle opens (axis 0 drives, 1 shields, 2 weapons); the boss and the escape open theirs by state. */
export const BREACH_ZONE: [number, number] = [THROAT - 470, THROAT + 60];

/** 0 in the open, 1 with a roof overhead. */
export function insideAt(d: number): number {
  const s = (a: number, b: number) => { const t = Math.min(1, Math.max(0, (d - a) / (b - a))); return t * t * (3 - 2 * t); };
  return s(THROAT - 60, THROAT + 30) * (1 - s(EXIT - 10, EXIT + 40));
}
