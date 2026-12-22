// erode.ts — wears the drawn shape (src/sim/mission/shape.ts) down: rivers cut in (stream power), walls break and pile up as
// scree (angle of repose), running water carries the loose stuff off and drops it where it slows down. The rock lies in
// layers, hard and soft, so that cliffs stay and ledges form.
//   out: .cache/water/worn.bin — height (N+1)², then how much of it lies loose (N+1)²
import { mkdirSync, writeFileSync } from "node:fs";
import { CELL, crack, FAR, FLOOR, HALF, N, ARCHES, alpine, beside, clamp, lane, layers, LAYER0, LAYERS, pile, rise, smooth, swell, mix, mount, MOUNT, WATER } from "../../src/sim/mission/shape.ts";
import { dyke, RAIN, springs } from "./water.ts";
import { DX, DZ, FAR8, chance, flow, gather } from "./flow.ts";

export const TUNE = {
  /** passes at 8 m, then at 4 m */ coarse: 80, fine: 40,
  /** how fast rivers cut: soft rock, hard rock, loose stuff (m of way upstream per pass and √(m²) of catchment) */ cut: [0.030, 0.0035, 0.05], power: 0.45, /** m² of rain that make a gully */ gully: 1500,
  /** how steep rock can stand (m per m): soft, hard; and how much of what is too steep breaks off in one pass */ stand: [1.3, 12], breaks: 0.10, /** how much of it stays as scree (the rest goes to dust and away) */ scree: 0.3, /** how fast frost opens the cracks (m per pass, where it is steep) */ frost: 1.6,
  /** the angle at which loose stones come to rest (tan) */ repose: 0.68, /** how fast loose ground smooths out */ creep: 0.35,
  /** drops: how many (per place of the grid), and how much they carry */ drops: 0.35, carry: 1.1,
  /** the springs came late: which part of their water worked on the ground (little: their valleys end high up in the gorges' walls) */ late: 0.06,
};
const log = (s: string) => console.log(((performance.now() / 1000) | 0) + " s", s);

function wear(C: number, passes: number, h0: Float32Array, loose0: Float32Array, seed: number) {
  const S = Math.round((N * CELL) / C) + 1, n = S * S, X = (k: number) => (k % S) * C - HALF, Z = (k: number) => ((k / S) | 0) * C - HALF, rock = new Float32Array(n), loose = Float32Array.from(loose0), h = new Float32Array(n), free = new Float32Array(n), rain = new Float32Array(n), base = new Uint8Array(n);
  const swell1 = new Float32Array(n), al = new Float32Array(n), split = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const x = X(k), z = Z(k), r = Math.hypot(x, z); rock[k] = h0[k] - loose[k];
    let f = smooth(30, 160, beside(x, z)) * (mount(x, z) > 0 ? mix(1, 0.45, smooth(-860, -780, z)) : z > MOUNT.lip ? smooth(0, 90, lane(x, z)) : 1) * (1 - smooth(FAR - 160, FAR - 20, r)); for (const a of ARCHES) f *= smooth(a.R + 14, a.R + 60, Math.hypot(x - a.x, z - a.z)); free[k] = f;
    rain[k] = C * C * mix(0.06, 1, smooth(0.15, 0.5, alpine(x, z)) * 0.6 + 0.4 * smooth(60, 300, h0[k] - FLOOR)); base[k] = r > FAR - 20 || h0[k] < WATER + 1 ? 1 : 0;
    al[k] = pile(x, z); split[k] = crack(x, z); swell1[k] = swell(x, z) - FLOOR;
  }
  const firm = (k: number, y: number) => { const q = clamp(((y + swell1[k] - LAYER0) * 2) | 0, 0, LAYERS - 1); return mix(layers[0][q], layers[1][q], al[k]) * (1 - 0.45 * split[k]); };
  const T = TUNE, keep = dyke(C), way = new Float32Array(n); springs(rain, C, RAIN.high / 1000 / 3600 / T.late);
  for (let p = 0; p < passes; p++) {
    for (let k = 0; k < n; k++) h[k] = rock[k] + loose[k];
    for (let k = 0; k < n; k++) way[k] = h[k] + keep[k];
    const f = flow(way, S, (k) => base[k] === 1, seed + p), q = gather(f, rain), load = new Float32Array(n);
    // rivers cut in: from the outlets up, each place against the one it flows into, as it is by now
    for (let o = 0; o < f.order.length; o++) {
      const k = f.order[o], t = f.to[k]; if (t === k || f.full[k] > way[k] + 0.01) continue; const drop = h[k] - h[t]; if (drop <= 0) continue;
      const a = Math.max(0, q[k] - T.gully) ** T.power, dd = f.to[k] - k, diag = Math.abs(dd) === 1 || Math.abs(dd) === S ? 1 : 1.414; let gone = 0;
      if (loose[k] > 0) { const F = (T.cut[2] * a * free[k]) / (C * diag); gone = Math.min(loose[k], (drop * F) / (1 + F)); loose[k] -= gone; }
      if (loose[k] < 0.05) { const H = firm(k, rock[k]), K = T.cut[0] * (T.cut[1] / T.cut[0]) ** H, F = (K * a * free[k]) / (C * diag), e = Math.min(((drop - gone) * F) / (1 + F), drop - gone); if (e > 0) { rock[k] -= e; gone += e; } }
      h[k] -= gone; load[k] += gone;
    }
    // what they carry: dropped where the slope lets go of it, most of it at the foot of the steep; into a lake, and it is gone
    for (let o = f.order.length - 1; o >= 0; o--) {
      const k = f.order[o], t = f.to[k]; if (t === k) continue; const s = Math.max(0, h[k] - h[t]) / C, can = 0.02 * q[k] ** 0.5 * s * C, L = load[k]; let put = 0;
      if (L > can && free[k] > 0.05) { put = Math.min((L - can) * 0.12, 0.5 * (C / 4), f.full[k] > way[k] + 0.01 ? 0.6 : 0.6); loose[k] += put; h[k] += put; }
      load[t] += L - put;
    }
    // frost: rock that stands too steep breaks, and lies at the foot; loose stones roll until they rest
    for (let round = 0; round < 3; round++) {
      const dR = new Float32Array(n), dL = new Float32Array(n);
      for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) {
        const k = j * S + i, fr = free[k]; if (fr <= 0) continue; let sum = 0, most = 0; const y = h[k];
        for (let d = 0; d < 8; d++) { const m = k + DZ[d] * S + DX[d], s = (y - h[m]) / (C * FAR8[d]); if (s > T.repose) { sum += s - T.repose; if (s > most) most = s; } }
        if (sum <= 0) continue;
        if (loose[k] > 0.01) { const move = Math.min(loose[k], (most - T.repose) * C * 0.3) * fr; dL[k] -= move; for (let d = 0; d < 8; d++) { const m = k + DZ[d] * S + DX[d], s = (y - h[m]) / (C * FAR8[d]); if (s > T.repose) dL[m] += (move * (s - T.repose)) / sum; } }
        if (round === 0 && loose[k] < 0.5) {
          const H = firm(k, y - 0.5 * most * C), lim = T.stand[0] * (T.stand[1] / T.stand[0]) ** H; const ice = most > 1.2 ? split[k] * T.frost * (C / 8) * smooth(1.2, 3, most) : 0; if (most > lim || ice > 0) { const e = (Math.min(Math.max(0, most - lim) * C * T.breaks, 7) + ice) * fr; dR[k] -= e; for (let d = 0; d < 8; d++) { const m = k + DZ[d] * S + DX[d], s = (y - h[m]) / (C * FAR8[d]); if (s > T.repose) dL[m] += (e * T.scree * (s - T.repose)) / sum; } }
        }
      }
      // loose ground also creeps: frost and rain smooth it a little
      if (round === 2) for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) { const k = j * S + i; if (loose[k] < 0.4 || free[k] < 0.02) continue; let m = 0; for (let d = 0; d < 8; d++) m += h[k + DZ[d] * S + DX[d]]; dL[k] += clamp((m / 8 - h[k]) * T.creep * free[k], -loose[k] * 0.5, 2); }
      for (let k = 0; k < n; k++) { rock[k] += dR[k]; loose[k] = base[k] ? loose0[k] : Math.max(0, loose[k] + dL[k]); h[k] = rock[k] + loose[k]; }
    }
    if (p % 10 === 9) log(`pass ${p + 1} at ${C} m`);
  }
  for (let k = 0; k < n; k++) h[k] = rock[k] + loose[k];
  return { h, loose, S, free };
}

/** Single drops: they run down, take loose stuff and soft rock along, and lay it down when they slow: gullies and fans. */
function drops(h: Float32Array, loose: Float32Array, free: Float32Array, S: number, C: number) {
  const n = S * S, many = Math.round(n * TUNE.drops), I = (v: number) => Math.min(S - 2, Math.max(1, v | 0)); let done = 0;
  for (let a = 0; a < many; a++) {
    let x = 2 + chance(a, 1, 5) * (S - 5), z = 2 + chance(a, 2, 6) * (S - 5); { const wx = x * C - HALF, wz = z * C - HALF; if (chance(a, 3, 7) > 0.25 + 0.75 * smooth(0.1, 0.45, alpine(wx, wz)) || free[I(z) * S + I(x)] < 0.2) continue; } done++;
    let vx = 0, vz = 0, v = 1, water = 1, load = 0;
    for (let s = 0; s < 70; s++) {
      const i = I(x), j = I(z), u = x - i, w = z - j, k = j * S + i, A = h[k], B = h[k + 1], c = h[k + S], D = h[k + S + 1], gx = ((B - A) * (1 - w) + (D - c) * w) / C, gz = ((c - A) * (1 - u) + (D - B) * u) / C, y = (A * (1 - u) + B * u) * (1 - w) + (c * (1 - u) + D * u) * w;
      vx = vx * 0.35 - gx * 0.65; vz = vz * 0.35 - gz * 0.65; const L = Math.hypot(vx, vz); if (L < 1e-4) break; vx /= L; vz /= L; const X = x + vx, Z = z + vz; if (X < 2 || Z < 2 || X > S - 3 || Z > S - 3) break;
      const i2 = I(X), j2 = I(Z), u2 = X - i2, w2 = Z - j2, k2 = j2 * S + i2, y2 = (h[k2] * (1 - u2) + h[k2 + 1] * u2) * (1 - w2) + (h[k2 + S] * (1 - u2) + h[k2 + S + 1] * u2) * w2, dy = y2 - y, can = Math.max(-dy / C, 0.02) * v * water * TUNE.carry;
      const W = [(1 - u) * (1 - w), u * (1 - w), (1 - u) * w, u * w], K = [k, k + 1, k + S, k + S + 1];
      if (load > can || dy > 0) { const put = dy > 0 ? Math.min(dy, load) : (load - can) * 0.25; load -= put; for (let q = 0; q < 4; q++) { h[K[q]] += put * W[q]; loose[K[q]] += put * W[q]; } }
      else { const take = Math.min((can - load) * 0.35, -dy * 0.6); for (let q = 0; q < 4; q++) { const m = K[q], soft = loose[m] > 0.2 ? 1 : 0.35, e = take * W[q] * soft * free[m]; h[m] -= e; loose[m] = Math.max(0, loose[m] - e); load += e; } }
      v = Math.min(6, Math.sqrt(Math.max(0.05, v * v - dy * 0.4)) * 0.96); water *= 0.985; x = X; z = Z;
    }
  }
  log(`${done} drops`);
}

const up = (g: Float32Array, a: number, b: number) => { const o = new Float32Array(b * b); for (let j = 0; j < b; j++) for (let i = 0; i < b; i++) { const p = (i & 1) + 0, q = (j & 1) + 0, k = (j >> 1) * a + (i >> 1); o[j * b + i] = (g[k] + g[k + p] + g[k + q * a] + g[k + p + q * a]) / 4; } return o; };
const S = N + 1, s = N / 2 + 1, start = new Float32Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) start[j * S + i] = FLOOR + rise(i * CELL - HALF, j * CELL - HALF);
log("drawn"); const c0 = new Float32Array(s * s); for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) c0[j * s + i] = start[j * 2 * S + i * 2];
const A = wear(CELL * 2, TUNE.coarse, c0, new Float32Array(s * s), 0);
// back to 4 m: what the drawn shape had finer than 8 m comes back where nothing has changed much
const was = up(c0, s, S), now = up(A.h, s, S), lo = up(A.loose, s, S), h1 = new Float32Array(S * S); for (let k = 0; k < S * S; k++) h1[k] = now[k] + (start[k] - was[k]) * clamp(1 - Math.abs(now[k] - was[k]) / 12);
const B = wear(CELL, TUNE.fine, h1, lo, 1000); drops(B.h, B.loose, B.free, S, CELL);
const end = wear(CELL, 3, B.h, B.loose, 2000);
mkdirSync(".cache/water", { recursive: true });
writeFileSync(".cache/water/worn.bin", Buffer.concat([Buffer.from(end.h.buffer), Buffer.from(end.loose.buffer)])); writeFileSync(".cache/water/start.bin", Buffer.from(start.buffer)); log("done");
