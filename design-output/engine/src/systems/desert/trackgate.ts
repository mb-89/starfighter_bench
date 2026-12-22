// trackgate.ts — the two gates of the racing track (A in the mountain's foot, B free-standing on the plain), the plain portals at
// the other mouths, the concrete shell where a tunnel lies outside the rock, and its lining with ribs, lamps, pipes.
import { cave, GATE_B, LAP } from "../../sim/mission/track.ts";
import { AMBER, CHECK, clamp, CONCRETE, CYAN, DARK, GRAPHITE, HAZARD, inside, K, Kit, Lamps, lamp, land, LIGHT, look, type Look, off, on, type P3, PALE, place, type St, STEEL, sunAt, turned, WARM, WORN, YELLOW } from "./trackkit.ts";
import { figures } from "./trackroad.ts";

const neg = (v: P3): P3 => [-v[0], -v[1], -v[2]], UP: P3 = [0, 1, 0], RUN = look(0xffffff, K.run, 2.6);
/** Both gates' way through: half width, height. */
export const OPENING = { w: 34, h: 30 };
/** The tunnel at s: as sim/mission/track.ts says; the bunker of gate B like a gate. */
export const tube = (s: number) => cave(s) ?? OPENING;
/** The vault: from the foot on the left over the top to the foot on the right (a curve between an ellipse and a box), `out` metres outside its line. */
export function vault(w: number, h: number, left: number, right: number, M = 16, out = 0): [number, number][] {
  const o: [number, number][] = [[-w - out, left]]; for (let i = 0; i <= M; i++) { const a = Math.PI * (1 - i / M), c = Math.cos(a), s = Math.sin(a), k = 1 / (Math.abs(c) ** 3 + s ** 3) ** (1 / 3); o.push([c * k * (w + out), s * k * (h + out)]); } o.push([w + out, right]); return o;
}
/** How high the vault stands so far from its middle. */
export const under = (w: number, h: number, u: number) => h * Math.max(0, 1 - Math.abs(u / w) ** 3) ** (1 / 3);
/** The foot of the walls: under the road's lower edge. */
const foot = (p: St, e: number, w: number) => -Math.sin(p.b.bank) * e * w - 2.4;
const line = (p: St, w: number, h: number, out = 0, M = 16): P3[] => vault(w, h, foot(p, -1, w), foot(p, 1, w), M, out).map(([u, y]) => off(p, u, y));

/** The lining from s0 to s1: concrete panels, floor, ribs with hoops of light every `gap` metres, lamps, pipes and cables along the walls. */
export function* lining(k: Kit, L: Lamps, s0: number, s1: number, gap: number, hex: number, bright: number): Generator<void, void> {
  const n = Math.ceil((s1 - s0) / 7), P: St[] = []; for (let i = 0; i <= n; i++) { const p = place(s0 + ((s1 - s0) * i) / n), d = inside(p.s); p.sky = Math.exp(-Math.max(0, d) / 13); p.sun = 0; P.push(p); }
  const rows = P.map((p) => { const c = tube(p.s); return line(p, c.w, c.h); }), v = P.map((p) => p.s), set = (i: number) => k.by(P[i]), mid = P.map((p) => off(p, 0, 8)); yield;
  k.rings(rows, (j) => (j === 3 || j === 14 ? GRAPHITE : j > 6 && j < 11 ? STEEL : CONCRETE), { mid, in: true, set, v });
  const Q = [place(s0 - 7.4), ...P, place(s1 + 7.4)]; Q[0].sun = Q[n + 2].sun = 0; Q[0].sky = P[0].sky; Q[n + 2].sky = P[n].sky; // (the floor goes on under the portals)
  k.rings(Q.map((p, i) => { const c = tube(P[clamp(i - 1, 0, n)].s), w = p.b.w; return [off(p, -c.w, foot(p, -1, c.w)), on(p, -w, -2.4), on(p, w, -2.4), off(p, c.w, foot(p, 1, c.w))]; }), (j) => (j === 1 ? null : WORN), { mid: Q.map((p) => off(p, 0, 60)), in: true, set: (i) => k.by(Q[i]), v: Q.map((p) => p.s) }); yield;
  for (const e of [-1, 1]) for (const [h, r, l] of [[2.2, 0.42, LIGHT], [3.3, 0.3, YELLOW], [4.1, 0.2, DARK], [4.7, 0.2, DARK]] as [number, number, Look][]) for (let i = 0; i < n; i++) { k.by(P[i]); const q = (p: St) => { const c = tube(p.s); return off(p, e * (c.w - 0.75), foot(p, e, c.w) + h); }; k.beam(q(P[i]), q(P[i + 1]), r, l, r > 0.25 ? 4 : 3); } yield;
  // ribs
  const m = Math.max(1, Math.round((s1 - s0) / gap));
  for (let i = 0; i <= m; i++) {
    const s = s0 + 0.8 + ((s1 - s0 - 1.6) * i) / m, p = place(s), c = tube(s), A = line(p, c.w, c.h), B = line(p, c.w, c.h, -1.1), thick = i % 2 === 0 ? 0.9 : 0.55, z = (q: P3, d: number): P3 => [q[0] + p.f[0] * d, q[1], q[2] + p.f[2] * d]; p.sky = Math.exp(-Math.max(0, inside(s)) / 13); k.sun = 0; k.sky = p.sky;
    for (let j = 0; j + 1 < A.length; j++) { const u = off(p, 0, 8), w: P3 = [u[0] - B[j][0], u[1] - B[j][1], u[2] - B[j][2]]; k.quad(z(B[j], -thick), z(B[j + 1], -thick), z(B[j + 1], thick), z(B[j], thick), i % 2 ? GRAPHITE : DARK, w); k.quad(z(A[j], -thick), z(A[j + 1], -thick), z(B[j + 1], -thick), z(B[j], -thick), GRAPHITE, neg(p.f)); k.quad(z(A[j], thick), z(A[j + 1], thick), z(B[j + 1], thick), z(B[j], thick), GRAPHITE, p.f); if (j > 1 && j < A.length - 3 && i % 2 === 0) { k.ph = s; const C = (q: P3): P3 => [q[0] + (u[0] - q[0]) * 0.006, q[1] + (u[1] - q[1]) * 0.006, q[2] + (u[2] - q[2]) * 0.006]; k.quad(z(C(B[j]), -0.28), z(C(B[j + 1]), -0.28), z(C(B[j + 1]), 0.28), z(C(B[j]), 0.28), RUN, w); k.ph = 0; } }
    if (i < m) { const s2 = s + (s1 - s0) / m / 2, q = place(s2), c2 = tube(s2), y = under(c2.w, c2.h, c2.w * 0.62) - 1.1; for (const e of [-1, 1]) { k.box(q, e * c2.w * 0.62 - 0.8, e * c2.w * 0.62 + 0.8, y - 0.1, y + 0.5, -3.4, 3.4, DARK, DARK, true); const a = off(q, e * c2.w * 0.62, y - 0.16); k.quad(off(q, e * c2.w * 0.62 - 0.55, y - 0.16, -3.1), off(q, e * c2.w * 0.62 + 0.55, y - 0.16, -3.1), off(q, e * c2.w * 0.62 + 0.55, y - 0.16, 3.1), off(q, e * c2.w * 0.62 - 0.55, y - 0.16, 3.1), lamp(hex, 1.9), [0, -1, 0]); L.add([a[0], a[1] - 0.8, a[2]], hex, bright, 46); } }
    if (i % 4 === 3) yield;
  }
}

/** Where a tunnel is not deep in the rock, what is seen of it from outside: a shell of concrete with buttresses, from s0 inwards until the hill has closed over it. */
export function* shell(k: Kit, s0: number, s1: number, dir: number, start = 6): Generator<void, number> {
  const P: St[] = []; let buried = 0, end = s0;
  for (let s = s0 + dir * start; dir > 0 ? s <= s1 : s >= s1; s += dir * 8) { const p = place(s), c = tube(s); end = s; p.sun = sunAt(...off(p, 0, c.h + 8)); p.sky = 0.95; P.push(p); let cover = 1e9; for (let u = -c.w - 9; u <= c.w + 9; u += 6) cover = Math.min(cover, land(p, u) - p.o[1] - c.h - 5); if (cover > 0 && ++buried > 1) break; }
  if (P.length < 2) return end; yield; const o = (p: St, a: number): P3[] => { const c = tube(p.s), w = c.w + 7 + a, h = c.h + 5 + a, y = (e: number) => Math.min(-6, foot(p, e, w), land(p, e * w) - p.o[1]) - 3; return [off(p, -w - 3, y(-1)), off(p, -w, h * 0.62), off(p, -w * 0.72, h), off(p, w * 0.72, h), off(p, w, h * 0.62), off(p, w + 3, y(1))]; };
  k.rings(P.map((p) => o(p, 0)), (j) => (j === 2 ? WORN : CONCRETE), { mid: P.map((p) => off(p, 0, 8)), set: (i) => k.by(P[i]), v: P.map((p) => p.s) });
  for (let i = 1; i < P.length; i += 2) { const p = P[i], A = o(p, -0.5), B = o(p, 1.5), z = (q: P3, d: number): P3 => [q[0] + p.f[0] * d, q[1], q[2] + p.f[2] * d]; k.by(p); for (let j = 0; j < 5; j++) { const c = off(p, 0, 8), w: P3 = [B[j][0] - c[0], B[j][1] - c[1], B[j][2] - c[2]]; k.quad(z(B[j], -1.2), z(B[j + 1], -1.2), z(B[j + 1], 1.2), z(B[j], 1.2), PALE, w); for (const d of [-1.2, 1.2]) k.quad(z(A[j], d), z(A[j + 1], d), z(B[j + 1], d), z(B[j], d), PALE, d < 0 ? neg(p.f) : p.f); } const h = tube(p.s).h + 5; if (i % 4 === 1) { k.box(p, -7, 7, h, h + 2.4, 3, 9, STEEL, DARK, false); k.box(p, 11, 14, h, h + 4, 4, 7, LIGHT, DARK, false); } }
  yield; return end;
}

/** The face round an opening: from the vault out to a frame W wide (half) and H high, foot at y0. */
function face(k: Kit, p: St, w: number, h: number, W: number, H: number, y0: number, z: number, l: Look, a0 = 0) {
  const V = vault(w, h, y0, y0, 16, a0), out = V.map(([u, y], j): [number, number] => { if (j === 0) return [-W, y0]; if (j === V.length - 1) return [W, y0]; const q = Math.min(W / Math.max(1e-6, Math.abs(u)), H / Math.max(1e-6, y)); return [u * q, y * q]; });
  for (let j = 0; j + 1 < V.length; j++) { const a = V[j], b = V[j + 1], c = out[j + 1], d = out[j], corner = Math.abs(Math.abs(c[0]) - Math.abs(d[0])) > 0.01 && Math.abs(c[1] - d[1]) > 0.01, uv = [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]], q = (v: [number, number]) => off(p, v[0], v[1], z); k.quad(q(a), q(b), q(c), q(d), l, neg(p.f), uv); if (corner) { const e: [number, number] = [Math.abs(c[0]) > Math.abs(d[0]) ? c[0] : d[0], H]; k.quad(q(d), q(c), q(e), q(e), l, neg(p.f), [d[0], d[1], c[0], c[1], e[0], e[1], e[0], e[1]]); } }
}
/** A band along the vault, from a to b metres outside its line; on the face at z, or (z1 given) a sleeve from z to z1 at a. */
function band(k: Kit, p: St, w: number, h: number, a: number, b: number, y0: number, z: number, l: Look, z1?: number) {
  const A = vault(w, h, y0, y0, 16, a), B = vault(w, h, y0, y0, 16, b); let t = 0;
  for (let j = 0; j + 1 < A.length; j++) { const L = Math.hypot(A[j + 1][0] - A[j][0], A[j + 1][1] - A[j][1]); if (z1 === undefined) k.quad(off(p, ...A[j], z), off(p, ...A[j + 1], z), off(p, ...B[j + 1], z), off(p, ...B[j], z), l, neg(p.f), [t, 0, t + L, 0, t + L, b - a, t, b - a]); else { const m = A[j], c = off(p, m[0], m[1]), o = off(p, 0, 8); k.quad(off(p, ...A[j], z), off(p, ...A[j + 1], z), off(p, ...A[j + 1], z1), off(p, ...A[j], z1), l, [o[0] - c[0], o[1] - c[1], o[2] - c[2]]); } t += L; }
}

/** A plain portal at a mouth; out: which way the open air lies (1 ahead, −1 back). */
export function portal(k: Kit, L: Lamps, s: number, out: number, hex: number): void {
  const p0 = place(s), p = out > 0 ? turned(p0) : p0, c = tube(s - out), w = c.w, h = c.h, W = w + 12, H = h + 9; p.sky = 0.9; p.sun = sunAt(...off(p, 0, h + 6, -4)); k.by(p); const y0 = Math.min(land(p, -w - 6, -6) - p.o[1], land(p, w + 6, -6) - p.o[1], land(p, 0, -6) - p.o[1], -Math.abs(Math.sin(p.b.bank)) * w - 2.4) - 3;
  face(k, p, w, h, W, H, y0, -7, CONCRETE); band(k, p, w, h, 0, 0, y0, -7, PALE, 1.4); band(k, p, w, h, 0.3, 1.1, y0, -7.12, look(0xffffff, K.run, 2.4)); band(k, p, w, h, 1.7, 3.5, y0, -7.08, HAZARD);
  for (const e of [-1, 1]) { k.box(p, e * W, e * (W - 0.1), y0, H, -7, 3, CONCRETE); for (const [x, t] of [[W - 2, 0.96], [W - 9, 0.9]]) { const q = (u: number, y: number, z: number) => off(p, e * u, y, z); k.wedge([q(x, y0, -17), q(x + 3.2, y0, -17), q(x + 3.2, y0, -6), q(x, y0, -6)], [q(x, H * t, -9), q(x + 3.2, H * t, -9), q(x + 3.2, H * t, -6), q(x, H * t, -6)], PALE); } // buttresses
    // wing walls hold the hill back
    let a = W, top = H - 5; for (let i = 0; i < 3; i++) { const g = Math.min(land(p, e * (a + 9), -3) - p.o[1], y0) - 2; k.box(p, e * a, e * (a + 10), g, top, -4 - i, 2, i % 2 ? CONCRETE : WORN, PALE, false); a += 10; top -= 10; } }
  k.box(p, -W, W, H, H + 1.4, -8.2, 3, PALE, WORN); k.box(p, -14, 14, H - 5.4, H - 1.2, -8, -7, DARK, STEEL); k.ph = 0; for (let i = 0; i < 5; i++) k.box(p, -11.6 + i * 5, -8.4 + i * 5, H - 4.3, H - 2.3, -8.3, -8, lamp(hex, 1.8)); for (const u of [-w * 0.8, w * 0.8]) { k.box(p, u - 2, u + 2, H - 1, H + 1.6, -11, -8, DARK); k.quad(off(p, u - 1.7, H - 1.05, -10.8), off(p, u + 1.7, H - 1.05, -10.8), off(p, u + 1.7, H - 1.05, -8.4), off(p, u - 1.7, H - 1.05, -8.4), lamp(WARM, 2), [0, -1, 0]); L.add(off(p, u, H - 3, -13), WARM, 1.6, 60); }
}

/** A gate: seen from the open ground (p looks in). Its leaves go into `doors`. which: 0 A, 1 B. */
export function* gate(k: Kit, doors: Kit, L: Lamps, which: number): Generator<void, St> {
  const s = which ? GATE_B : 0, p0 = place(s), p = which ? turned(p0) : p0, { w, h } = OPENING, W = 69, H = 41, F = -8, X = (e: number, u: number, y: number, z: number) => off(p, e * u, y, z); p.sky = 0.92; p.sun = sunAt(...off(p, 0, H, -12)); k.by(p);
  const lean = Math.abs(Math.sin(p.b.bank)), low = (u: number) => -lean * u; // (gate B stands where the road still leans: all goes down to its lower edge)
  let g = low(w); for (let u = -W; u <= W; u += 12) for (const z of [-20, 0, 10]) g = Math.min(g, land(p, u, z) - p.o[1]); g -= 3;
  // the face, the sleeve, the blocks the leaves run into
  face(k, p, w, h, W, H, g, F, CONCRETE); band(k, p, w, h, 0, 0, g, F, DARK, -3); band(k, p, w, h, 0, 0, low(w) - 3, 2.4, DARK, 7); k.ph = which; band(k, p, w, h, 0.25, 1.5, g, F - 0.14, look(0xffffff, K.rim)); k.ph = 0; band(k, p, w, h, 2.1, 4.6, g, F - 0.08, HAZARD);
  for (const e of [-1, 1]) { k.box(p, e * W, e * (w + 5.6), g, H, F + 0.1, 7, CONCRETE, WORN, false); k.box(p, e * (W + 0.1), e * (W + 3), g, H * 0.72, F + 3, 5, WORN, PALE, false); } k.box(p, -w - 6, w + 6, h + 5, H, F + 0.1, 7, CONCRETE, WORN); if (lean < 0.1) k.box(p, -w - 8, w + 8, g, -1.3, -13, 6, WORN, PALE, false); yield;
  // fins between which the pockets lie; panels of steel there, with slots of lamps red to green
  for (const e of [-1, 1]) {
    for (const [x, t, z] of [[40.5, 5.4, -22], [52.4, 4.2, -18], [63.8, 5.2, -20]]) { k.wedge([X(e, x, g, z), X(e, x + t, g, z), X(e, x + t, g, F), X(e, x, g, F)], [X(e, x + 0.5, H - 2.5, -11.5), X(e, x + t - 0.5, H - 2.5, -11.5), X(e, x + t - 0.5, H - 2.5, F), X(e, x + 0.5, H - 2.5, F)], PALE); k.box(p, e * (x - 0.6), e * (x + t + 0.6), g, 1.5, z - 0.7, F, WORN, PALE, false); }
    for (const [a, b] of [[46.6, 51.8], [57.2, 63.2]]) { k.box(p, e * a, e * b, 3, H - 5, F - 0.7, F, GRAPHITE, STEEL); for (let i = 0; i < 6; i++) k.box(p, e * (a + 0.4), e * (b - 0.4), 5 + i * 5, 5.7 + i * 5, F - 1.3, F - 0.7, STEEL, STEEL); }
    for (let i = 0; i < 9; i++) { k.ph = which; const l = look(0xffffff, K.status, (i + 0.5) / 9), c = 0.5 + i * 3.2; k.box(p, e * 39.2, e * 40.2, 2 + c, 4.3 + c, F - 1.5 - 0.1 * (9 - i), F - 0.1, l, l); k.ph = 0; }
  }
  yield;
  // the hood over the way, its row of lamps, the number (A) or the finishing flag (B)
  { const a: P3[] = [off(p, -44, H - 7.4, -15), off(p, 44, H - 7.4, -15), off(p, 44, H - 5.6, F), off(p, -44, H - 5.6, F)], b: P3[] = [off(p, -44, H + 5, -13), off(p, 44, H + 5, -13), off(p, 44, H + 5, F), off(p, -44, H + 5, F)]; k.wedge(a, b, which ? DARK : GRAPHITE, STEEL); k.box(p, -45, 45, H + 5, H + 6.3, -13.8, 2, STEEL, WORN); }
  const nx = neg(p.f), y = H - 1.2; if (which) for (const e of [-1, 1]) k.quad(X(e, 11, y - 4.4, -14.95), X(e, 43, y - 4.4, -14.95), X(e, 43, y + 5, -13.42), X(e, 11, y + 5, -13.42), CHECK, nx, [0, 0, 32, 0, 32, 9.5, 0, 9.5]); else for (const e of [-1, 1]) k.quad(X(e, 24, y - 4.4, -14.95), X(e, 43, y - 4.4, -14.95), X(e, 43, y - 1.4, -14.45), X(e, 24, y - 1.4, -14.45), HAZARD, nx);
  figures(k, off(p, 0, y + 0.4, -14.6), p.r, UP, nx, which ? "02" : "01", 8.4, lamp(WARM, 1.45));
  for (let i = 0; i < 9; i++) { const u = -36 + i * 9; k.ph = which; const l = look(0xffffff, K.status, (Math.abs(i - 4) + 0.5) / 5.2); k.box(p, u - 3.1, u + 3.1, H - 9.3, H - 7.6, -14.7, -13.4, l, DARK, true); k.ph = 0; } yield;
  for (const u of [-30, -10, 10, 30]) { k.box(p, u - 2.6, u + 2.6, H - 9, H - 7.2, -12.4, -9.4, DARK); k.quad(off(p, u - 2.2, H - 9.05, -12), off(p, u + 2.2, H - 9.05, -12), off(p, u + 2.2, H - 9.05, -9.8), off(p, u - 2.2, H - 9.05, -9.8), lamp(WARM, 2.4), [0, -1, 0]); L.add(off(p, u, H - 11, -17), WARM, 1.5, 70); } for (const e of [-1, 1]) for (const u of [54, 78]) L.add(X(e, u, 6, -40), WARM, 1.3, 80);
  // on top: the control room looks over the ground, coolers, masts with red lamps
  { const R = [47, 67, H, H + 11]; k.box(p, R[0], R[1], R[2], R[2] + 4.6, -9.6, 6, LIGHT, STEEL); k.box(p, R[0] - 0.6, R[1] + 0.6, R[2] + 4.6, R[2] + 5.2, -10.8, 6.6, DARK); k.box(p, R[0] + 0.5, R[1] - 0.5, R[2] + 5.2, R[2] + 8.4, -10, 5.6, lamp(0xffc988, 1.05), DARK); for (let i = 0; i <= 7; i++) k.box(p, R[0] + i * 2.77, R[0] + 0.5 + i * 2.77, R[2] + 5.2, R[2] + 8.4, -10.3, -9.9, DARK); k.box(p, R[0] - 0.8, R[1] + 0.8, R[2] + 8.4, R[3], -11.4, 6.8, STEEL, WORN); for (const [a, b, c] of [[50, 26, 2], [53, 18, 3], [63.5, 21, 0]]) { k.beam(off(p, a, R[3], c), off(p, a, R[3] + b, c), 0.3, STEEL, 4, 0.12); k.ph = a; k.box(p, a - 0.5, a + 0.5, R[3] + b, R[3] + b + 0.9, c - 0.5, c + 0.5, look(0xff4030, K.pulse, 3)); k.ph = 0; } }
  for (const [a, b] of [[-64, -56], [-53, -45]]) { k.box(p, a, b, H, H + 4.2, -4, 5, STEEL, DARK); k.box(p, a + 1.4, b - 1.4, H + 4.2, H + 5.4, -2, 3, DARK); } k.beam(off(p, -60, H + 4, 0), off(p, -60, H + 27, 0), 0.4, STEEL, 4, 0.15); k.box(p, -60.5, -59.5, H + 27, H + 28, -0.5, 0.5, look(0xff4030, K.pulse, 3));
  // wings: walls that step down to both sides; blocks of hazard along the way in
  for (const e of [-1, 1]) { let a = W + 3, top = H * 0.6; for (let i = 0; i < 4; i++) { const q = Math.min(g, Math.min(land(p, e * (a + 12)), land(p, e * a)) - p.o[1] - 3); k.box(p, e * a, e * (a + 12), q, Math.max(top, q + 6), -4 + i * 1.5, 3 + i * 1.5, i % 2 ? CONCRETE : WORN, PALE, false); a += 12; top -= 7; } for (let i = 0; i < 6; i++) { const u = w + 9.5 + i * 1.6, z = -28 - i * 9, y1 = land(p, e * u, z) - p.o[1]; k.box(p, e * (u - 1), e * (u + 1), y1 - 1, y1 + 2.6, z - 3, z + 3, HAZARD, YELLOW, false); k.ph = which ? s + 30 + i * 9 : LAP - 30 - i * 9; k.box(p, e * (u - 0.5), e * (u + 0.5), y1 + 2.6, y1 + 3.2, z - 0.5, z + 0.5, RUN, RUN, false); k.ph = 0; } } yield;
  // the leaves: three to each side, one behind the other
  doors.by(p); for (const e of [-1, 1]) for (let j = 0; j < 3; j++) {
    const a = 11 * j, b = a + (j === 2 ? 13.6 : 11.7), z = -2.7 + j * 1.75, on1 = (x0: number, x1: number, y0: number, y1: number, d: number, l: Look, t = l) => doors.box(p, e * x0, e * x1, y0, y1, z - d, z, l, t, true); doors.ph = e * (1 + j + which * 10); doors.sky = p.sky * 0.85;
    doors.box(p, e * a, e * b, low(b) - 1.2, h + 1.5, z, z + 1.2, j % 2 ? DARK : GRAPHITE); for (const y of [0.4, 7.6, 14.8, 22, 28.4]) on1(a + 0.2, b - 0.2, y, y + 1.3, 0.45, STEEL); for (const x of [a + 0.15, a + 5.5, b - 1.1]) on1(x, x + 0.95, -1.2, h + 1.5, 0.35, GRAPHITE, STEEL);
    for (let i = 0; i < 4; i++) { const y = 1.7 + i * 7.2; doors.beam(off(p, e * (a + 1), y, z - 0.1), off(p, e * (a + 5.6), y + 5.9, z - 0.1), 0.3, STEEL, 3); doors.beam(off(p, e * (b - 1), y, z - 0.1), off(p, e * (a + 6.2), y + 5.9, z - 0.1), 0.3, STEEL, 3); }
    const g2 = lamp(j ? AMBER : CYAN, 1.2); on1(a + 6.6, a + 10, 11.2, 12, 0.5, g2); if (!j) { doors.quad(off(p, e * a, -1.2, z - 0.5), off(p, e * (a + 1.7), -1.2, z - 0.5), off(p, e * (a + 1.7), h + 1.5, z - 0.5), off(p, e * a, h + 1.5, z - 0.5), HAZARD, neg(p.f)); doors.box(p, e * a, e * (a + 1.7), -1.2, h + 1.5, z - 0.49, z + 1.35, HAZARD); }
  }
  return p;
}
