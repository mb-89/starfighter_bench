// fluid.ts — the fluid simulation behind every explosion in air. It runs once, when the game loads, and writes down how
// a ball of hot gas behaves: it blows up, slows, is lifted by its own heat, rolls into a ring, cools and thins out.
// Three cases: free in the air, on the ground (it drives dust before it), in a pipe (it runs along it).
//
// The gas is round about one axis, so two dimensions are enough: r away from the axis, z along it (a MAC grid, incompressible
// but for the source, semi-Lagrangian with a correction step, vortex confinement). Lengths are in fireball radii R and times
// in √(R/g), which is how fires of every size behave alike (Froude): one table serves a drone and a carrier, and the
// large one is slow by itself. No three.js, no DOM: it runs in a worker or in node, and gives the same table every time.
import { rng } from "../../core/math.ts";

/** The table: NR × NZ points, NT moments, three cases one after the other. */
export const NR = 48, NZ = 96, NT = 40, CASES = 3;
export const OPEN = 0, GROUND = 1, PIPE = 2;
/** What part of space each case covers, in R: out to r, from z0 to z1; and for how long, in √(R/g). */
export const BOX = [{ r: 2.5, z0: -1.5, z1: 5.1, t: 5 }, { r: 3.9, z0: 0, z1: 5.2, t: 5 }, { r: 1, z0: 0, z1: 8, t: 5 }] as const;
/** The moments lie closer together at the start, where more happens. */
export const BEND = 1.9;
export const PHASE = 1.1; // how long the gas may stretch a pattern before it is laid down anew

export interface Table {
  /** soot, heat, dust, how much of the sky it sees */ a: Uint8Array;
  /** where this gas was when the pattern was last laid down (dr, dz), for two patterns that take turns */ b: Float32Array;
  /** for every case and moment: how far it reaches (r, z from, z to), the fire's light and the height of its middle */ reach: Float32Array;
  ms: number[];
}

interface Case { nr: number; nz: number; steps: number }
const GRID: Case[] = [{ nr: 48, nz: 126, steps: 130 }, { nr: 72, nz: 96, steps: 130 }, { nr: 16, nz: 128, steps: 120 }];

export function solve(which: number, a: Uint8Array, b: Float32Array, reach: Float32Array) {
  const { nr, nz, steps } = GRID[which], B = BOX[which], h = B.r / nr, hz = (B.z1 - B.z0) / nz, N = nr * nz, floor = which !== OPEN, pipe = which === PIPE;
  // u: outwards, on the cells' outer faces (i+1 faces); w: along the axis, on their upper faces
  let u = new Float32Array((nr + 1) * nz), w = new Float32Array(nr * (nz + 1)), u2 = new Float32Array(u.length), w2 = new Float32Array(w.length);
  let S = new Float32Array(N), T = new Float32Array(N), D = new Float32Array(N), Y = new Float32Array(N), Y2 = new Float32Array(N), Y3 = new Float32Array(N);
  // where the gas came from: two patterns, each r and z
  const C = Array.from({ length: 4 }, () => new Float32Array(N)), p = new Float32Array(N), div = new Float32Array(N), src = new Float32Array(N), om = new Float32Array(N), kick = new Float32Array(N);
  const U = (i: number, j: number) => u[j * (nr + 1) + i], W = (i: number, j: number) => w[j * nr + i];
  const cl = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
  // read a field between its points: gx, gy in points
  const read = (f: Float32Array, n: number, m: number, gx: number, gy: number) => {
    gx = cl(gx, 0, n - 1.001); gy = cl(gy, 0, m - 1.001); const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * n + i;
    return (f[k] * (1 - fx) + f[k + 1] * fx) * (1 - fy) + (f[k + n] * (1 - fx) + f[k + n + 1] * fx) * fy;
  };
  const vr = (x: number, y: number) => read(u, nr + 1, nz, x, y - 0.5), vz = (x: number, y: number) => read(w, nr, nz + 1, x - 0.5, y); // x, y in cells
  const start = pipe ? 0 : floor ? 0.42 : 0, r0 = pipe ? 0.62 : 0.4, die = rng(which * 71 + 5);
  // a ragged ball: its edge is thrown into waves, or it would come out as smooth as a drop
  const wave = Array.from({ length: 9 }, (_, i) => [2 + i * 1.7, die() * 6.283, (0.05 + die() * 0.07) / (1 + i * 0.12)]);
  const edge = (an: number) => 1 + Math.cos(an) * wave.reduce((q, [k, f, g]) => q + g * Math.sin(k * an + f), 0);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) {
    const r = (i + 0.5) * h, z = B.z0 + (j + 0.5) * hz - start, R = Math.hypot(r, z), q = R / (r0 * edge(Math.atan2(z, r))), k = cl((1.12 - q) * 5, 0, 1), c = j * nr + i;
    src[c] = k; S[c] = k; T[c] = k; Y[c] = 0;
  }
  // volume it still has to gain: from r0 to 1 (a pipe is filled for as many radii as the same gas needs)
  let vol = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) vol += src[j * nr + i] * (i + 0.5) * h * h * hz * 2 * Math.PI;
  const want = pipe ? 4.6 * Math.PI : floor ? 3.6 : 4.19, tb = pipe ? 0.42 : 0.06; // the push dies away like e^(−t/tb)
  const every = (k: number) => B.t * Math.pow(k / (NT - 1), BEND);
  let t = 0, frame = 0; const born = [0, 0], dts = B.t / steps;
  const reset = (k: number) => { for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const c = j * nr + i; C[k * 2][c] = (i + 0.5) * h; C[k * 2 + 1][c] = B.z0 + (j + 0.5) * hz; } born[k] = t; };
  reset(0); reset(1); born[1] = -PHASE / 2;
  const back = (f: Float32Array, to: Float32Array, dt: number, soft: boolean) => {
    // forward, back, and take half of the difference away: keeps edges that one step would smear
    const one = (g: Float32Array, o: Float32Array, s: number) => { for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const x = i + 0.5, y = j + 0.5, a1 = vr(x, y), a2 = vz(x, y), mx = x - s * 0.5 * a1 / h, my = y - s * 0.5 * a2 / hz; o[j * nr + i] = read(g, nr, nz, x - s * vr(mx, my) / h - 0.5, y - s * vz(mx, my) / hz - 0.5); } };
    one(f, to, dt); if (soft) return; one(to, Y3, -dt);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) {
      const c = j * nr + i, x = cl(i - dt * vr(i + 0.5, j + 0.5) / h, 0, nr - 1.001), y = cl(j - dt * vz(i + 0.5, j + 0.5) / hz, 0, nz - 1.001), k = (y | 0) * nr + (x | 0), q0 = f[k], q1 = f[k + 1], q2 = f[k + nr], q3 = f[k + nr + 1];
      to[c] = cl(to[c] + (f[c] - Y3[c]) * 0.5, Math.min(q0, q1, q2, q3), Math.max(q0, q1, q2, q3));
    }
  };
  const write = (k: number) => {
    const R = which * NT + k, at = R * NR * NZ; let light = 0, lz = 0, ext = 0, lo = 1e9, hi = -1e9;
    // how much sky each place sees: the way out to the side, and up
    const sky = Y, up = Y2; for (let i = 0; i < nr; i++) { let s = 0; for (let j = nz - 1; j >= 0; j--) { const c = j * nr + i; s += (S[c] + D[c]) * hz; up[c] = s; } }
    for (let j = 0; j < nz; j++) { let s = 0; for (let i = nr - 1; i >= 0; i--) { const c = j * nr + i; s += (S[c] + D[c]) * h; sky[c] = 0.5 * Math.exp(-s * 2.2) + 0.5 * Math.exp(-up[c] * 2.2); } }
    const ph = [0, 1].map((q) => (t - born[q]) / PHASE);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NR; i++) {
      const gx = ((i + 0.5) / NR) * nr - 0.5, gy = ((j + 0.5) / NZ) * nz - 0.5, c = at + j * NR + i, s = read(S, nr, nz, gx, gy), q = read(T, nr, nz, gx, gy), d = read(D, nr, nz, gx, gy), rr = ((i + 0.5) / NR) * B.r, zz = B.z0 + ((j + 0.5) / NZ) * (B.z1 - B.z0);
      a[c * 4] = cl(s, 0, 1) * 255; a[c * 4 + 1] = cl(q, 0, 1) * 255; a[c * 4 + 2] = cl(d, 0, 1) * 255; a[c * 4 + 3] = cl(read(sky, nr, nz, gx, gy), 0, 1) * 255;
      for (let e = 0; e < 2; e++) { b[c * 4 + e * 2] = read(C[e * 2], nr, nz, gx, gy) - rr; b[c * 4 + e * 2 + 1] = read(C[e * 2 + 1], nr, nz, gx, gy) - zz; }
      if (s + d > 0.02) { ext = Math.max(ext, rr); lo = Math.min(lo, zz); hi = Math.max(hi, zz); }
      const g = q ** 4 * s * rr; light += g; lz += g * zz;
    }
    const e = R * 8; reach[e] = Math.min(B.r, ext + B.r / NR * 1.5); reach[e + 1] = lo > hi ? 0 : lo - 0.1; reach[e + 2] = lo > hi ? 0 : hi + 0.1; reach[e + 3] = light / (NR * NZ) * B.r * (B.z1 - B.z0) * 6.283; reach[e + 4] = light > 1e-6 ? lz / light : start; reach[e + 5] = cl(ph[0], 0, 1); reach[e + 6] = cl(ph[1], 0, 1); reach[e + 7] = t;
  };
  while (frame < NT) {
    if (t >= every(frame) - 1e-6) { write(frame++); if (frame >= NT) break; }
    // steps short enough for the first push, and never past the next picture
    let m = 0.5; for (let q = 0; q < u.length; q++) m = Math.max(m, Math.abs(u[q])); for (let q = 0; q < w.length; q++) m = Math.max(m, Math.abs(w[q]));
    const dt = Math.max(1e-4, Math.min(dts, (2.2 * Math.min(h, hz)) / m, every(frame) - t, t < 0.02 ? 0.004 : 1));
    // heat lifts it, soot and dust weigh a little; and small whirls are fed, which the grid would eat
    if (!pipe) for (let j = 1; j < nz; j++) for (let i = 0; i < nr; i++) { const c = j * nr + i, q = (T[c] + T[c - nr]) * 0.5; w[c] += dt * (1.5 * q - 0.35 * (D[c] + D[c - nr]) * 0.5); }
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nr - 1; i++) om[j * nr + i] = (vr(i + 0.5, j + 1) - vr(i + 0.5, j)) / hz - (vz(i + 1, j + 0.5) - vz(i, j + 0.5)) / h;
    const eps = pipe ? 0.5 : 0.32;
    for (let j = 2; j < nz - 2; j++) for (let i = 2; i < nr - 2; i++) { const c = j * nr + i, gx = Math.abs(om[c + 1]) - Math.abs(om[c - 1]), gy = Math.abs(om[c + nr]) - Math.abs(om[c - nr]), l = Math.hypot(gx, gy) + 1e-4, q = eps * h * om[c] * dt; if (S[c] + D[c] < 0.02) continue; u[j * (nr + 1) + i] += (gy / l) * q; w[c] -= (gx / l) * q; }
    // it is turbulent, and the grid is too coarse to know: whirls a few cells wide are stirred in, strongest while it blows up
    { const g = 5, cx = Math.ceil(nr / g) + 2, cy = Math.ceil(nz / g) + 2, amp = (pipe ? 0.35 : 0.5) * (1 + 7 * Math.exp(-t / 0.12)) * Math.sqrt(dt) * 0.12, psi = Y; for (let k = 0; k < cx * cy; k++) kick[k] = die() - 0.5;
      const ox = die(), oy = die(); for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const c = j * nr + i; psi[c] = read(kick, cx, cy, i / g + ox, j / g + oy) * Math.min(1, (S[c] + D[c]) * 1.5) * amp; }
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nr - 1; i++) { const c = j * nr + i; u[j * (nr + 1) + i] += (psi[c + nr] - psi[c - nr]) / hz; w[c] -= (psi[c + 1] - psi[c - 1]) / h; } }
    // velocities carry themselves
    for (let j = 0; j < nz; j++) for (let i = 0; i <= nr; i++) { const x = i, y = j + 0.5, a1 = vr(x, y), a2 = vz(x, y), mx = x - dt * 0.5 * a1 / h, my = y - dt * 0.5 * a2 / hz; u2[j * (nr + 1) + i] = vr(x - dt * vr(mx, my) / h, y - dt * vz(mx, my) / hz); }
    for (let j = 0; j <= nz; j++) for (let i = 0; i < nr; i++) { const x = i + 0.5, y = j, a1 = vr(x, y), a2 = vz(x, y), mx = x - dt * 0.5 * a1 / h, my = y - dt * 0.5 * a2 / hz; w2[j * nr + i] = vz(x - dt * vr(mx, my) / h, y - dt * vz(mx, my) / hz); }
    [u, u2] = [u2, u]; [w, w2] = [w2, w];
    // walls: the axis, the ground, the pipe
    for (let j = 0; j < nz; j++) { u[j * (nr + 1)] = 0; if (pipe) u[j * (nr + 1) + nr] = 0; } if (floor) for (let i = 0; i < nr; i++) w[i] = 0;
    // in a pipe the gas can only go along: how much passes each place is known without asking the pressure
    if (pipe) { const q = ((want - vol) / vol) * Math.exp(-t / tb) / tb; let f = 0; for (let j = 0; j < nz; j++) { let m = 0, A = 0; for (let i = 0; i < nr; i++) { f += src[j * nr + i] * q * (i + 0.5) * hz; m += w[(j + 1) * nr + i] * (i + 0.5); A += i + 0.5; } for (let i = 0; i < nr; i++) w[(j + 1) * nr + i] += (f - m) / A; } }
    // pressure: takes out all that would pile up, but for what the blast itself brings
    const rate = ((want - vol) / vol) * Math.exp(-t / tb) / tb;
    const ar = 1 / (h * h), az = 1 / (hz * hz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const c = j * nr + i; div[c] = ((i + 1) * U(i + 1, j) - i * U(i, j)) / ((i + 0.5) * h) + (W(i, j + 1) - W(i, j)) / hz - src[c] * rate; }
    for (let it = 0; it < (t < 0.4 ? 46 : 26); it++) for (let c2 = 0; c2 < 2; c2++) for (let j = 0; j < nz; j++) for (let i = (j + c2) & 1; i < nr; i += 2) {
      const c = j * nr + i, re = (i + 1) / (i + 0.5) * ar, rw = i / (i + 0.5) * ar, side = i === nr - 1, top = j === nz - 1, bot = j === 0;
      const e = side ? (pipe ? 0 : re) : re, s = bot ? (floor ? 0 : az) : az, d = e + rw + az + s;
      const q = ((side ? 0 : p[c + 1]) * e + (i ? p[c - 1] : 0) * rw + (top ? 0 : p[c + nr]) * az + (bot ? 0 : p[c - nr]) * s - div[c]) / d; p[c] += 1.82 * (q - p[c]);
    }
    for (let j = 0; j < nz; j++) for (let i = 1; i <= nr; i++) if (i < nr || !pipe) u[j * (nr + 1) + i] -= ((i < nr ? p[j * nr + i] : 0) - p[j * nr + i - 1]) / h;
    for (let j = floor ? 1 : 0; j <= nz; j++) for (let i = 0; i < nr; i++) w[j * nr + i] -= ((j < nz ? p[j * nr + i] : 0) - (j ? p[(j - 1) * nr + i] : 0)) / hz;
    // the gas carries soot, heat, dust, and the memory of where it was
    back(S, Y2, dt, false); [S, Y2] = [Y2, S]; back(T, Y2, dt, false); [T, Y2] = [Y2, T];
    if (which === GROUND) { back(D, Y2, dt, false); [D, Y2] = [Y2, D]; }
    for (let k = 0; k < 4; k++) { back(C[k], Y2, dt, true); const q = C[k]; C[k] = Y2; Y2 = q; }
    { const q = src.slice(); back(q, Y2, dt, true); src.set(Y2); } vol = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) vol += src[j * nr + i] * (i + 0.5) * h * h * hz * 2 * Math.PI;
    // what whirls smaller than a cell do: they mix it with the air round it, and it grows
    for (const F of which === GROUND ? [S, T, D] : [S, T]) { const K = (pipe ? 0.006 : 0.011) * dt; for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const c = j * nr + i, q = F[c]; Y2[c] = q + K * (((i < nr - 1 ? F[c + 1] - q : 0) * (i + 1) - (i ? q - F[c - 1] : 0) * i) / ((i + 0.5) * h * h) + ((j < nz - 1 ? F[c + nr] - q : 0) - (j ? q - F[c - nr] : 0)) / (hz * hz)); } F.set(Y2); }
    for (let c = 0; c < N; c++) { const q = T[c]; T[c] = q - dt * (0.16 * q + 0.95 * q ** 4); S[c] *= 1 - dt * (pipe ? 0.05 : 0.09); D[c] *= 1 - dt * 0.12; }
    // on the ground: wind close over it takes dust along
    if (which === GROUND) for (let j = 0; j < 6; j++) for (let i = 0; i < nr; i++) { const v = (Math.abs(U(i, j)) + Math.abs(U(i + 1, j))) * 0.5; D[j * nr + i] = Math.min(1, D[j * nr + i] + dt * Math.max(0, v - 0.35) * 6 * (1 - j / 6)); }
    t += dt;
    for (let k = 0; k < 2; k++) if (t - born[k] >= PHASE) { const o = born[k] + PHASE; reset(k); born[k] = o; }
  }
}

/** All of it, one case at a time, so that a caller may show how far it is. */
export function* build(): Generator<number, Table> {
  const n = NR * NZ * NT * CASES, a = new Uint8Array(n * 4), b = new Float32Array(n * 4), reach = new Float32Array(NT * CASES * 8), ms: number[] = [];
  for (let c = 0; c < CASES; c++) { const t0 = performance.now(); solve(c, a, b, reach); ms.push(performance.now() - t0); yield (c + 1) / CASES; }
  return { a, b, reach, ms };
}
