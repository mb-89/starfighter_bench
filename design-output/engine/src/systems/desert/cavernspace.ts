// cavernspace.ts — the great cave as numbers: where there is air and where there is rock. Halls and passages are drawn on the plan
// (lines with a width, a floor and a vault), united softly; from that come pillars, natural arches and walls, then noise makes
// rock of it, and last of all the room the roads need is cut free, whatever stood there. The result is a grid of numbers (above 0:
// air, about metres to the nearest rock) and the surface through it. No three.js here.
// Plan and heights as in sim/mission/track.ts: x east, z north, y up; what leaves this file as a mesh has z turned round (three's).
import { bit, CAVES, MAIN, RIBBON, SPLITS, type Bit } from "../../sim/mission/track.ts";

export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The highest it may ever be: over it lies the desert. */
export const LID = -119;
export const BOX = { x0: -90, x1: 2210, z0: -2130, z1: -345, y0: -408, y1: -108 };

// ── noise from a table: it is asked for a million times ──
const NT = 64, table = (() => { const t = new Float32Array(NT ** 3); let a = 1234567; for (let i = 0; i < t.length; i++) { a = (Math.imul(a, 1664525) + 1013904223) | 0; t[i] = ((a >>> 8) & 0xffff) / 32767.5 - 1; } return t; })();
/** −1 … 1, smooth, repeats every 64. */
export function n3(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const i0 = i & 63, i1 = (i + 1) & 63, j0 = (j & 63) << 6, j1 = ((j + 1) & 63) << 6, k0 = (k & 63) << 12, k1 = ((k + 1) & 63) << 12, T = table;
  const a = T[k0 + j0 + i0] * (1 - u) + T[k0 + j0 + i1] * u, b = T[k0 + j1 + i0] * (1 - u) + T[k0 + j1 + i1] * u, c = T[k1 + j0 + i0] * (1 - u) + T[k1 + j0 + i1] * u, d = T[k1 + j1 + i0] * (1 - u) + T[k1 + j1 + i1] * u;
  return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w;
}
export const n2 = (x: number, z: number) => n3(x, 7.5, z);

// ── the plan ──
/** A piece of the space: along a line, R wide to each side; it stands on lo, its walls rise to `spring`, its vault to `apex`. */
interface Room { a: [number, number]; b: [number, number]; R: number; lo: number; spring: number; apex: number }
const room = (x0: number, z0: number, x1: number, z1: number, R: number, lo: number, spring: number, apex: number): Room => ({ a: [x0, z0], b: [x1, z1], R, lo, spring, apex });
export const ROOMS: Room[] = [
  // the main hall, and its two aisles that open it to both sides
  room(430, -1015, 1720, -1015, 250, -420, -205, -119), room(560, -1130, 760, -1150, 120, -420, -250, -165), room(1080, -900, 1500, -930, 120, -420, -240, -140),
  // the nave: what you see first, from high up in its northern wall, 1500 m long
  room(1930, -655, 1925, -960, 236, -420, -195, -119), room(1940, -900, 1960, -1860, 182, -420, -205, -119),
  // the round hall about the great pillar (air brake) and the way back out of it; the cave of the fungi; the gallery below the nave's cliff
  room(770, -650, 880, -620, 245, -420, -245, -178), room(1040, -480, 1052, -770, 104, -420, -258, -186), room(1630, -780, 1722, -490, 112, -420, -262, -188), room(1750, -478, 2060, -505, 104, -420, -262, -214),
  // the west: the way up and out, and the way down to the canyon
  room(150, -590, 112, -880, 150, -420, -220, -134), room(112, -880, 330, -1000, 154, -420, -225, -134), room(244, -1100, 246, -1450, 122, -420, -255, -184), room(238, -522, 150, -590, 100, -420, -190, -132),
  // over the canyon: a gallery on a shelf (stick); its beginning is a bridge, and where the canyon goes through below it another
  room(840, -1160, 826, -1290, 104, -420, -245, -178), room(822, -1330, 826, -1420, 100, -322, -245, -178), room(832, -1460, 890, -1590, 104, -420, -245, -174), room(900, -1610, 1000, -1660, 102, -322, -245, -170), room(1000, -1665, 1240, -1680, 106, -330, -245, -165),
  // the canyon itself, narrow and high; then up to a pot that is open to the main hall, where it turns back on itself, and down to the south hall
  room(275, -1532, 770, -1578, 62, -420, -190, -140), room(860, -1514, 1120, -1300, 66, -420, -205, -146), room(1160, -1305, 1180, -1330, 106, -420, -215, -146), room(1190, -1360, 1146, -1530, 64, -420, -205, -146),
  // across below the main hall into the nave, and back out of it
  room(1430, -1405, 1870, -1376, 84, -420, -225, -150), room(1850, -1405, 1660, -1590, 84, -420, -220, -146), room(1700, -1655, 1960, -1595, 92, -420, -225, -146),
  // the south: a wide hall with a lake
  room(1250, -1600, 1640, -1760, 236, -420, -225, -128), room(1700, -1900, 1840, -1885, 180, -420, -230, -138),
  // gaps in the walls, to see through from one into the other
  room(1470, -1190, 1450, -1480, 66, -340, -262, -205), room(500, -800, 380, -700, 48, -330, -270, -225), room(600, -1240, 620, -1540, 50, -330, -272, -222), room(1300, -760, 1500, -740, 60, -330, -268, -220),
];
/** Water: along a line, R wide, how high it stands. */
export const LAKES = [
  { a: [1120, -1000], b: [1560, -1030], R: 120, y: -366 }, { a: [360, -1010], b: [520, -1030], R: 88, y: -366 }, { a: [760, -665], b: [830, -645], R: 180, y: -347 },
  { a: [275, -1532], b: [770, -1578], R: 62, y: -349 }, { a: [860, -1514], b: [1120, -1300], R: 62, y: -349 }, { a: [1190, -1360], b: [1150, -1510], R: 58, y: -349 }, { a: [1250, -1480], b: [1300, -1640], R: 125, y: -346 }, { a: [1330, -1620], b: [1660, -1850], R: 120, y: -346 },
  { a: [1960, -1640], b: [1880, -1930], R: 130, y: -350 }, { a: [1935, -640], b: [1930, -900], R: 92, y: -356 }, { a: [1570, -740], b: [1740, -690], R: 42, y: -340 },
] as { a: [number, number]; b: [number, number]; R: number; y: number }[];
const line = (x: number, z: number, a: [number, number], b: [number, number]) => { const X = b[0] - a[0], Z = b[1] - a[1], t = clamp(((x - a[0]) * X + (z - a[1]) * Z) / (X * X + Z * Z)); return Math.hypot(x - a[0] - X * t, z - a[1] - Z * t); };
/** The lake a place belongs to: how far inside its shore (below 0: outside), and its level. */
export function lakeBy(x: number, z: number): [number, number] { let d = -1e9, y = 0; const q = 16 * n2(x / 60, z / 60 + 5); for (const l of LAKES) { const e = l.R - line(x, z, l.a, l.b) + q; if (e > d) { d = e; y = l.y; } } return [d, y]; }
/** Pillars from the floor into the vault: x, z, how thick at the waist. They move aside if a road is too near. */
const POSTS: [number, number, number][] = [
  [795, -655, 62], // the great one: a road goes round it
  [1610, -905, 20], [1545, -1130, 26], [1330, -1100, 21], [1215, -900, 28], [1000, -935, 19], [905, -900, 22], [770, -1090, 20], [560, -1110, 26], [385, -905, 26], [640, -1085, 19], [1745, -1120, 28],
  [2060, -960, 22], [1845, -1250, 30], [1890, -1460, 24], [2060, -1560, 22], [1850, -1905, 26],
  [1330, -1530, 26], [1480, -1650, 24], [1330, -1790, 20], [1700, -1660, 30], [1680, -1890, 32], [1420, -1480, 20], [1150, -1590, 26], [1590, -1830, 20],
  [115, -700, 28], [175, -860, 24], [290, -1210, 22], [255, -1400, 26], [130, -1320, 18], [1010, -760, 20], [900, -1290, 19], [910, -1500, 18], [1180, -850, 19],
];
/** Natural arches over a road: where (s), half as wide, as high as that, how thick, how strong its legs. */
const ARCHES: [number, number, number, number, number][] = [
  [1470, 92, 112, 20, 44], [1905, 84, 92, 22, 48], [2440, 72, 72, 18, 40], [2850, 54, 54, 14, 34], [3180, 54, 54, 15, 36], [3400, 52, 50, 14, 36],
  [10370, 54, 54, 14, 32], [10590, 52, 50, 14, 42], [10940, 52, 52, 14, 42], [11250, 56, 56, 14, 38], [11650, 54, 54, 14, 32], [12410, 60, 70, 18, 36], [12660, 58, 60, 15, 34], [12960, 56, 60, 15, 34],
  [20340, 54, 54, 14, 32], [20870, 58, 62, 15, 36], [21340, 54, 56, 14, 34], [21730, 56, 60, 15, 36], [22330, 54, 54, 14, 34], [22700, 56, 54, 14, 34], [23020, 56, 62, 15, 34],
  [30300, 54, 54, 14, 32], [30600, 54, 54, 14, 34], [31470, 54, 58, 14, 34], [31660, 54, 56, 14, 34], [31980, 52, 58, 14, 34], [32270, 58, 62, 15, 34], [32640, 54, 56, 14, 32], [33060, 54, 58, 14, 32], [33390, 56, 58, 15, 34],
];
/** The slit over the canyon, through which day falls: from where to where along the third road. */
export const SLIT = { from: 30820, to: 31280, half: 10 };
export const slitHalf = (s: number) => SLIT.half * smooth(SLIT.from - 5, SLIT.from + 60, s) * smooth(SLIT.to + 5, SLIT.to - 60, s) * (1 + 0.5 * n2(s / 38, 3));
/** Where the tunnels open: s, and which way (along s) the cave lies. */
export const MOUTHS: { s: number; way: number; b: Bit }[] = [{ s: CAVES[0].to, way: 1, b: bit(CAVES[0].to) }, { s: CAVES[1].from, way: -1, b: bit(CAVES[1].from) }];

// ── the roads in it ──
/** Every stretch of road in the cave: from, to. */
export const ROADS: [number, number][] = [[MOUTHS[0].s, MOUTHS[1].s], ...SPLITS.map((q) => [q.ribbon.id * RIBBON, q.ribbon.id * RIBBON + q.ribbon.length] as [number, number])];
/** What a road needs free: to each side of its edge, over it and under it. */
export const NEED = { side: 7, up: 24, down: 9 };
/** How much higher it must be there: where you come down in the air from a road's end. */
const landing = (s: number) => { for (const q of SPLITS) { const e = q.ribbon.id * RIBBON + q.ribbon.length; if (s < q.ribbon.id * RIBBON + 1e4 && s > e - 60 && s <= e + 200) return 6; if (s > q.land - 40 && s < q.land + 260) return 16; } return 0; };

/** The floor on the plan: hills and hollows, basins for the lakes. (Shelves come from the rooms.) */
export function bed(x: number, z: number): number {
  let y = -358 + 15 * n2(x / 150, z / 150 + 3) + 7 * n2(x / 48 + 9, z / 48) + 46 * smooth(0.18, 0.75, n2(x / 88 + 21, z / 88 + 4)); const [d, l] = lakeBy(x, z);
  if (d > -70) y = mix(y, l + clamp(-d * 0.34, -13, 14), smooth(-70, -22, d)); return y;
}
/** Where the ground is, from the plan alone (the noise moves it by a few metres). */
export function ground(x: number, z: number): number { let lo = 0; for (const r of ROOMS) if (line(x, z, r.a, r.b) < r.R * 0.92) lo = Math.min(lo, r.lo); return Math.max(lo || -300, bed(x, z)); }

export interface Space {
  C: number; nx: number; ny: number; nz: number; v: Float32Array;
  /** Metres free there (below 0: in the rock). */ at(x: number, y: number, z: number): number;
  /** Below 0: outside what the roads need, about so many metres away (down to −40). */ road(x: number, y: number, z: number): number;
  /** Down (dy −1) or up from a place to the rock, or null. */ cast(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number): number | null;
}
/** Works it out on a grid of C metres. */
export function* carve(C: number): Generator<void, Space> {
  const nx = Math.ceil((BOX.x1 - BOX.x0) / C) + 1, ny = Math.ceil((BOX.y1 - BOX.y0) / C) + 1, nz = Math.ceil((BOX.z1 - BOX.z0) / C) + 1, v = new Float32Array(nx * ny * nz).fill(-30), free = new Float32Array(nx * ny * nz).fill(-60), P = nx * ny, near = new Float32Array(nx * nz).fill(1e9);
  // what the roads need: a rounded box that goes along them (its corners stay inside)
  const all: { x: number; z: number }[][] = [];
  { let c = 0; for (const [a, b] of ROADS) { const m = a < RIBBON, list: { x: number; z: number }[] = []; all.push(list); for (let s = a - (m ? 48 : 40); s <= b + (m ? 48 : 130); s += 8) {
    const q = bit(s), deep = m && (s < a || s > b), over = !m && s > b; if (over) q.y -= ((s - b) / 130) * 9; if (!deep) list.push({ x: q.x, z: q.z }); const W = (deep ? 45 : q.w + NEED.side + 5) * 1.12, T = (deep ? 40 : NEED.up + 6 + landing(s)) * 1.0, B = NEED.down + 5, H = ((T + B) / 2) * 1.12, mid = (T - B) / 2, k = Math.sin(q.bank), far = Math.max(W, H) + 36, rough = 5 * n2(s / 23, a) + 2;
    const i0 = Math.max(1, Math.ceil((q.x - far - BOX.x0) / C)), i1 = Math.min(nx - 2, Math.floor((q.x + far - BOX.x0) / C)), k0 = Math.max(1, Math.ceil((q.z - far - BOX.z0) / C)), k1 = Math.min(nz - 2, Math.floor((q.z + far - BOX.z0) / C)), j0 = Math.max(1, Math.ceil((q.y - 60 - BOX.y0) / C)), j1 = Math.min(ny - 2, Math.floor((q.y + 90 - BOX.y0) / C));
    for (let K = k0; K <= k1; K++) for (let I = i0; I <= i1; I++) { const X = BOX.x0 + I * C - q.x, Z = BOX.z0 + K * C - q.z, f = X * q.fx + Z * q.fz, n = K * nx + I, D = Math.hypot(X, Z) - q.w; if (D < near[n]) near[n] = D; if (f > 9 || f < -9) continue; const u = X * q.fz - Z * q.fx; if (u > far || u < -far) continue; const e = (u / (W + (u > 0 ? rough : -rough) * 0.5 + 1)) ** 4;
      for (let J = j0; J <= j1; J++) { const h = (BOX.y0 + J * C - (q.y - k * clamp(u, -q.w - 9, q.w + 9)) - mid) / H, g = (1 - Math.sqrt(Math.sqrt(e + h * h * h * h))) * (Math.abs(u) / W > Math.abs(h) ? W : H), o = K * P + J * nx + I; if (g > free[o]) free[o] = g; } }
    if (++c % 40 === 0) yield; } } }
  yield;
  // pillars step aside for the roads
  const posts = POSTS.map(([x, z, r]) => { let ok = false; for (let t = 0; t < 12; t++) { let D = 1e9, X = 0, Z = 0; for (const l of all) for (const q of l) { const d = Math.hypot(q.x - x, q.z - z); if (d < D) { D = d; X = q.x; Z = q.z; } } const want = (Math.abs(Z + 1004) < 30 ? 42 : 32) + r * 1.25; if (D >= want - 3) { ok = true; break; } x += ((x - X) / (D || 1)) * (want - D + 2); z += ((z - Z) / (D || 1)) * (want - D + 2); } return ok ? [x, z, r] : null; }).filter((q) => !!q); yield; // (or go, where there is no room between two)
  const arches = ARCHES.map(([s, w, h, t, leg]) => ({ q: bit(s), w, h, t: t * 1.35 + 2, leg: leg * 1.25 })).filter((a) => { // (none that another road would cut in two)
    for (let i = -8; i <= 22; i++) { const A = clamp(i / 14) * Math.PI, u = Math.cos(A) * (a.w + a.leg * 0.45), y = a.q.y + Math.sin(A) * (a.h + a.leg * 0.4) - (i < 0 ? -i : Math.max(0, i - 14)) * 8, I = Math.round((a.q.x + a.q.fz * u - BOX.x0) / C), K = Math.round((a.q.z - a.q.fx * u - BOX.z0) / C), J = Math.round((y - BOX.y0) / C); if (J > ny - 2 || J < 0 || I < 0 || K < 0 || I >= nx || K >= nz) continue; if (free[K * P + J * nx + I] > -4) return false; } return true; });
  const slits: Bit[] = [], sw: number[] = []; for (let s = SLIT.from; s <= SLIT.to; s += 5) { slits.push(bit(s)); sw.push(slitHalf(s)); }
  const lids = new Float32Array(ny).map((_, j) => LID - (BOX.y0 + j * C));
  for (let K = 1; K < nz - 1; K++) {
    const z = BOX.z0 + K * C;
    for (let I = 1; I < nx - 1; I++) {
      const x = BOX.x0 + I * C, o0 = K * P + I, wob = 17 * n2(x / 92, z / 92 + 11) + 6 * n2(x / 31, z / 31), R: number[] = [];
      for (const r of ROOMS) { const d = line(x, z, r.a, r.b), e = d + wob * Math.min(1, r.R / 130), t = Math.max(0, e / r.R); if (t < 1.2) R.push((1 - t) * r.R, r.lo, r.spring + (r.apex - r.spring) * Math.sqrt(Math.max(0, 1 - t * t)) - (t > 1 ? (t - 1) * r.R : 0)); }
      const roads = near[K * nx + I] < 75; if (!R.length && !roads) continue;
      let wall = 99, sill = 0; for (const { way, b } of MOUTHS) { const X = x - b.x, Z = z - b.z, f = (X * b.fx + Z * b.fz) * way; if (f < 60 && f > -200 && Math.abs(X * b.fz - Z * b.fx) < 230) { wall = Math.min(wall, f - 2); sill = b.y - 48; } } // (behind a mouth it is solid, down to 48 m below it)
      const g = bed(x, z), po: number[] = []; for (const [X, Z, r] of posts) { const d = Math.hypot(x - X, z - Z); if (d < r * 3 + 40) po.push(d, r, X); }
      const ar: number[] = []; for (const a of arches) { const X = x - a.q.x, Z = z - a.q.z, f = Math.abs(X * a.q.fx + Z * a.q.fz + 7 * n2(X / 40, Z / 40)), u = X * a.q.fz - Z * a.q.fx; if (f < a.t + 24 && Math.abs(u) < a.w + a.leg + 24) ar.push(f, Math.abs(u), a.q.y, a.w, a.h, a.t, a.leg); }
      let sl = -99; if (near[K * nx + I] < 30 && z < -1270) for (let i = 0; i < slits.length; i++) { const q = slits[i], X = x - q.x, Z = z - q.z; if (Math.abs(X * q.fx + Z * q.fz) < 4) sl = Math.max(sl, sw[i] - Math.abs(X * q.fz - Z * q.fx - 6 * n2(i / 9, 8))); }
      for (let J = 1; J < ny - 1; J++) {
        const y = BOX.y0 + J * C; let a = -40;
        for (let i = 0; i < R.length; i += 3) { const q = Math.min(R[i], y - R[i + 1], R[i + 2] - y), h = 26 - Math.abs(a - q); a = Math.max(a, q) + (h > 0 ? (h * h) / 104 : 0); }
        for (let i = 0; i < po.length; i += 3) { const t = clamp((y + 350) / 215), r = po[i + 1], q = po[i] - r * (0.86 + 0.75 * (1 - smooth(0, 0.42, t)) ** 2 + 1.5 * smooth(0.5, 1.05, t) ** 2 + 0.16 * n3(y / 17, po[i + 2], 3)), h = 16 - Math.abs(a - q); a = Math.min(a, q) - (h > 0 ? (h * h) / 64 : 0); }
        for (let i = 0; i < ar.length; i += 7) { const h = (y - ar[i + 2]) / ar[i + 4], u = ar[i + 1], w = ar[i + 3], leg = ar[i + 6], up = Math.max(0, h + 0.10 * n3(u / 26, 3, ar[i + 2] + i)), low = 1 + 0.12 * Math.max(0, -h), inn = (Math.hypot(u / (w * low), up) - 1) * w, out = (1 - Math.hypot(u / (w * low + leg * (1 + 0.5 * Math.max(0, -h))), up / (1 + (leg * 0.72) / ar[i + 4]))) * (w + leg), q = -Math.min(inn, out, ar[i + 5] * (1 + 0.55 * Math.max(0, (u - w) / leg)) - ar[i]), e = 12 - Math.abs(a - q); a = Math.min(a, q) - (e > 0 ? (e * e) / 48 : 0); }
        { const q = Math.max(wall, sill - y); if (wall < 99 && q < a) a = q; } const f = y - g; { const h = 18 - Math.abs(a - f); a = Math.min(a, f) - (h > 0 ? (h * h) / 72 : 0); }
        if (sl > -20 && y > -230) a = Math.max(a, sl);
        // the rock's shape: great bulges, beds of stone lying nearly level, ribs that run down
        if (a > -26 && a < 26) { const k = mix(0.3, 1, smooth(4, 40, f)), L = y / 19 + 1.4 * n2(x / 130, z / 130), s = L - Math.floor(L); a += k * (11 * n3(x / 66, y / 52, z / 66) + 5.5 * n3(x / 25 + 9, y / 15, z / 25) + 4.5 * n3(x / 17, y / 95 + 5, z / 17) + 4 * (smooth(0, 0.75, s) - smooth(0.8, 1, s) - 0.45)); }
        if (roads) { const r = free[o0 + J * nx]; if (r > a) a = r; }
        v[o0 + J * nx] = Math.min(a, lids[J]);
      }
    }
    if (K % 2 === 0) yield;
  }
  // whatever hangs in the air, held by nothing, goes: only rock that is one with the rock outside stays
  { const seen = new Uint8Array(v.length), todo = new Int32Array(v.length); let n = 0, h = 0; const go = (o: number) => { if (!seen[o] && v[o] <= 0) { seen[o] = 1; todo[n++] = o; } }; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (!k || !j || !i || k === nz - 1 || j === ny - 1 || i === nx - 1) go(k * P + j * nx + i); yield; // (from the edges inwards)
    while (h < n) { const o = todo[h++], i = o % nx, j = ((o / nx) | 0) % ny, k = (o / P) | 0; if (i) go(o - 1); if (i < nx - 1) go(o + 1); if (j) go(o - nx); if (j < ny - 1) go(o + nx); if (k) go(o - P); if (k < nz - 1) go(o + P); if (h % 40000 === 0) yield; } yield; for (let o = 0; o < v.length; o++) if (v[o] <= 0 && !seen[o]) v[o] = 3; }
  yield;
  const tri = (V: Float32Array, x: number, y: number, z: number) => { const a = clamp((x - BOX.x0) / C, 0, nx - 1.001), b = clamp((y - BOX.y0) / C, 0, ny - 1.001), c = clamp((z - BOX.z0) / C, 0, nz - 1.001), i = a | 0, j = b | 0, k = c | 0, u = a - i, w = b - j, t = c - k, o = k * P + j * nx + i; return (((V[o] * (1 - u) + V[o + 1] * u) * (1 - w) + (V[o + nx] * (1 - u) + V[o + nx + 1] * u) * w) * (1 - t) + ((V[o + P] * (1 - u) + V[o + P + 1] * u) * (1 - w) + (V[o + P + nx] * (1 - u) + V[o + P + nx + 1] * u) * w) * t); };
  const at = (x: number, y: number, z: number) => tri(v, x, y, z);
  return { C, nx, ny, nz, v, at, road: (x, y, z) => tri(free, x, y, z), cast(x, y, z, dx, dy, dz, far) { if (at(x, y, z) <= 0) return null; let t = 0; for (;;) { const q = t + 4; if (q > far) return null; if (at(x + dx * q, y + dy * q, z + dz * q) <= 0) { let a = t, b = q; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (at(x + dx * m, y + dy * m, z + dz * m) > 0) a = m; else b = m; } return a; } t = q; } } };
}

/** A part of the surface: places (three's z), normals (bytes), corners. */
export interface Skin { pos: number[]; nor: number[]; idx: number[] }
/** Whether a place lies in one of the tunnels, behind its mouth: there the cave has no skin. */
export const within = (x: number, y: number, z: number, deep = 9) => { for (const { way, b } of MOUTHS) { const X = x - b.x, Z = z - b.z, f = (X * b.fx + Z * b.fz) * way, u = X * b.fz - Z * b.fx; if (f < -deep && f > -90 && Math.abs(u) < 58 && y > b.y - 30 && y < b.y + 58) return true; } return false; };
/** The surface as nets: one corner in every cell it goes through, one face over every edge of the grid. In nX × nZ parts that share their corners' places and normals, so no seam shows. */
export function* skin(S: Space, nX: number, nZ: number): Generator<void, Skin[]> {
  const { C, nx, ny, nz, v } = S, P = nx * ny, cell = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], nor: number[] = [];
  for (let k = 0; k < nz - 1; k++) { for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = k * P + j * nx + i, a = v[o], b = v[o + 1], c = v[o + nx], d = v[o + nx + 1], e = v[o + P], f = v[o + P + 1], g = v[o + P + nx], h = v[o + P + nx + 1], s = +(a > 0) + +(b > 0) + +(c > 0) + +(d > 0) + +(e > 0) + +(f > 0) + +(g > 0) + +(h > 0); if (!s || s === 8) continue;
    let x = 0, y = 0, z = 0, n = 0; const E = (p: number, q: number, X: number, Y: number, Z: number, ax: number) => { if (p > 0 === q > 0) return; const t = p / (p - q); x += X + (ax === 0 ? t : 0); y += Y + (ax === 1 ? t : 0); z += Z + (ax === 2 ? t : 0); n++; };
    E(a, b, 0, 0, 0, 0); E(c, d, 0, 1, 0, 0); E(e, f, 0, 0, 1, 0); E(g, h, 0, 1, 1, 0); E(a, c, 0, 0, 0, 1); E(b, d, 1, 0, 0, 1); E(e, g, 0, 0, 1, 1); E(f, h, 1, 0, 1, 1); E(a, e, 0, 0, 0, 2); E(b, f, 1, 0, 0, 2); E(c, g, 0, 1, 0, 2); E(d, h, 1, 1, 0, 2);
    cell[o] = pos.length / 3; const X = BOX.x0 + (i + x / n) * C, Y = BOX.y0 + (j + y / n) * C, Z = BOX.z0 + (k + z / n) * C; pos.push(X, Y, Z);
    const q = C * 0.75, A = S.at(X + q, Y, Z) - S.at(X - q, Y, Z), B = S.at(X, Y + q, Z) - S.at(X, Y - q, Z), D = S.at(X, Y, Z + q) - S.at(X, Y, Z - q), L = Math.hypot(A, B, D) || 1; nor.push(A / L, B / L, D / L);
  } if (k % 5 === 4) yield; }
  const out: Skin[] = [], here = new Int32Array(pos.length / 3).fill(-1); let turn = 0; const mark = new Int32Array(pos.length / 3).fill(-1);
  for (let cz = 0; cz < nZ; cz++) for (let cx = 0; cx < nX; cx++) {
    const p: number[] = [], m: number[] = [], idx: number[] = [], id = turn++, at = (c: number) => { if (mark[c] !== id) { mark[c] = id; here[c] = p.length / 3; p.push(pos[c * 3], pos[c * 3 + 1], -pos[c * 3 + 2]); m.push(nor[c * 3], nor[c * 3 + 1], -nor[c * 3 + 2]); } return here[c]; };
    const face = (A: number, B: number, D: number, E: number, turned: boolean) => { if (A < 0 || B < 0 || D < 0 || E < 0) return; const x = (pos[A * 3] + pos[D * 3]) / 2, y = (pos[A * 3 + 1] + pos[D * 3 + 1]) / 2, z = (pos[A * 3 + 2] + pos[D * 3 + 2]) / 2; if (within(x, y, z)) return; if (!turned) { const t = B; B = E; E = t; } const a = at(A), b = at(B), d = at(D), e = at(E), q = (i: number, j: number) => (p[i * 3] - p[j * 3]) ** 2 + (p[i * 3 + 1] - p[j * 3 + 1]) ** 2 + (p[i * 3 + 2] - p[j * 3 + 2]) ** 2; if (q(a, d) < q(b, e)) idx.push(a, b, d, a, d, e); else idx.push(a, b, e, b, d, e); };
    for (let k = Math.max(1, Math.floor((cz * nz) / nZ)); k < Math.min(nz - 1, Math.floor(((cz + 1) * nz) / nZ)); k++) { if (k % 10 === 9) yield; for (let j = 1; j < ny - 1; j++) for (let i = Math.max(1, Math.floor((cx * nx) / nX)); i < Math.min(nx - 1, Math.floor(((cx + 1) * nx) / nX)); i++) {
      const o = k * P + j * nx + i, a = v[o] > 0; if (a !== v[o + 1] > 0) face(cell[o - nx - P], cell[o - P], cell[o], cell[o - nx], a); if (a !== v[o + nx] > 0) face(cell[o - 1 - P], cell[o - 1], cell[o], cell[o - P], a); if (a !== v[o + P] > 0) face(cell[o - 1 - nx], cell[o - nx], cell[o], cell[o - 1], a);
    } }
    out.push({ pos: p, nor: m, idx }); yield;
  }
  return out;
}
