// line.ts — looks for the middle of the great gorge, for the canyon run (src/sim/mission/canyon.ts, PLAN): between its walls at the
// height you fly at, but as smooth as it goes, so that every bend can be flown. Prints the plan; the heights are drawn by hand (UP).
//   npx esbuild tools/terrain/line.ts --bundle --platform=node --format=esm --outfile=.cache/line.mjs && node .cache/line.mjs
import { GORGES, groundAt, FLOOR } from "../../src/sim/mission/terrain.ts";
import { curve } from "../../src/sim/mission/line.ts";
/** Height over the ground or the water, along the way (share of it: m). */
const UP = [[0, 17], [0.08, 15], [0.17, 17], [0.25, 62], [0.32, 24], [0.38, 12], [0.46, 12], [0.53, 34], [0.6, 82], [0.67, 40], [0.74, 12], [0.81, 14], [0.88, 58], [0.94, 26], [1, 24]];
const table = (T: number[][], t: number) => { for (let i = 1; i < T.length; i++) if (t <= T[i][0]) { const a = T[i - 1], b = T[i], q = (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * q; } return T[T.length - 1][1]; };
const G = GORGES[1], src: number[][] = [[-20, 520], ...G.slice(6, -4).map((g) => [g[0], g[1]])], GAP = 62;
let P: number[][] = [[...src[0]]]; { let left = GAP; for (let i = 0; i + 1 < src.length; i++) { const d = Math.hypot(src[i + 1][0] - src[i][0], src[i + 1][1] - src[i][1]); let t = left; while (t <= d) { P.push([0, 1].map((k) => src[i][k] + ((src[i + 1][k] - src[i][k]) * t) / d)); t += GAP; } left = t - d; } }
const n = P.length, wide = P.map(() => [0, 0]), y = P.map(() => 0);
const side = (p: number[], c: number, s: number, h: number, far: number) => { for (let d = 0; d < far; d += 3) if (groundAt(p[0] + c * d, p[1] + s * d) > h - 6) return d; return far; };
for (let round = 0; round < 260; round++) {
  const N = P.map((p) => [...p]);
  for (let i = 1; i < n - 1; i++) {
    const a = P[i - 1], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), c = (b[1] - a[1]) / L, s = -(b[0] - a[0]) / L, g = Math.max(...[-10, 0, 10].map((u) => groundAt(P[i][0] + c * u, P[i][1] + s * u))); y[i] = g + table(UP, i / (n - 1));
    const r = side(P[i], c, s, y[i], 110), l = side(P[i], -c, -s, y[i], 110); wide[i] = [l, r]; const mid = Math.max(-6, Math.min(6, (r - l) / 2)) * 0.25; // towards the middle, and as straight as its neighbours let it
    const A = P[Math.max(0, i - 2)], B = P[Math.min(n - 1, i + 2)], sx = (4 * (a[0] + b[0]) - A[0] - B[0]) / 6, sz = (4 * (a[1] + b[1]) - A[1] - B[1]) / 6; N[i] = [P[i][0] + c * mid + (sx - P[i][0]) * 0.35, P[i][1] + s * mid + (sz - P[i][1]) * 0.35];
  }
  P = N;
}
y[0] = groundAt(P[0][0], P[0][1]) + UP[0][1]; y[n - 1] = groundAt(P[n - 1][0], P[n - 1][1]) + UP[UP.length - 1][1]; wide[0] = wide[1]; wide[n - 1] = wide[n - 2];
for (let k = 0; k < 1; k++) for (let i = 1; i < n - 1; i++) y[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4;
const lim = wide.map(([l, r], i) => Math.min(88, ...[-1, 0, 1].map((k) => { const w = wide[Math.max(0, Math.min(n - 1, i + k))]; return Math.min(w[0], w[1]); })) - 5);
const plan = P.map((p, i) => [Math.round(p[0]), Math.round(p[1]), Math.round(y[i]), Math.round(lim[i])]); console.log(JSON.stringify(plan));
const C = curve(plan); let least = 1e9; for (const q of C.at) least = Math.min(least, q.y - groundAt(q.x, q.z)); console.error(`${C.long} m, ${n} places; tightest bend ${(1 / Math.max(...C.at.map((q) => Math.abs(q.bend)))).toFixed(0)} m; steepest ${(Math.max(...C.at.map((q) => Math.abs(q.rise))) * 57.3).toFixed(0)}°; lowest ${least.toFixed(0)} m; narrowest ±${Math.min(...lim)}`);
C.at.forEach((q, i) => { if (i % 40 === 0) { const c = Math.cos(q.to), s = Math.sin(q.to); console.error(String(i * 2).padStart(5), q.x.toFixed(0), q.z.toFixed(0), `y ${(q.y - FLOOR).toFixed(0)} over ${(q.y - groundAt(q.x, q.z)).toFixed(0)}`, `R ${(1 / (q.bend || 1e-9)).toFixed(0)}`, `lim ${q.lim.toFixed(0)}`, `walls ${side([q.x, q.z], -c, -s, q.y, 200)} ${side([q.x, q.z], c, s, q.y, 200)}`, `at +60: ${side([q.x, q.z], -c, -s, q.y + 60, 300)} ${side([q.x, q.z], c, s, q.y + 60, 300)}`); } });
