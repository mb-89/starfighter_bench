// flow.ts — where water goes on a grid of heights: every hollow filled to where it spills, and from every place the way down.
export const DX = [1, 1, 0, -1, -1, -1, 0, 1], DZ = [0, 1, 1, 1, 0, -1, -1, -1], FAR8 = DX.map((x, i) => Math.hypot(x, DZ[i]));
export const chance = (a: number, b: number, c: number) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 1911520717); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export interface Flow { /** the next place downhill (itself: an outlet) */ to: Int32Array; /** all places, each after the one it flows into */ order: Int32Array; /** the height with every hollow filled */ full: Float32Array }
/** Floods the ground from its outlets upwards, lowest first (Barnes); then sends each place to its steepest lower neighbour,
 *  a little by chance, so that slopes do not drain in eight directions only (rho 8). */
export function flow(h: Float32Array, S: number, outlet: (k: number) => boolean, seed = 0): Flow {
  const n = S * S, to = new Int32Array(n).fill(-1), order = new Int32Array(n), full = new Float32Array(n), Q = 24, LOW = 400, B = 48000, head = new Int32Array(B).fill(-1), tail = new Int32Array(B), next = new Int32Array(n), b = (y: number) => { const k = Math.floor((y + LOW) * Q); return k < 0 ? 0 : k >= B ? B - 1 : k; };
  let now = 0; const push = (k: number, y: number) => { const q = Math.max(now, b(y)); next[k] = -1; if (head[q] < 0) head[q] = k; else next[tail[q]] = k; tail[q] = k; };
  for (let k = 0; k < n; k++) if (outlet(k)) { to[k] = k; full[k] = h[k]; push(k, h[k]); }
  let at = 0; const rank = new Int32Array(n);
  for (let q = 0; q < B; q++) for (let k = (now = q, head[q]); k >= 0; k = head[q]) {
    head[q] = next[k]; rank[k] = at; order[at++] = k; const i = k % S, j = (k / S) | 0, y = full[k];
    for (let d = 0; d < 8; d++) { const a = i + DX[d], c = j + DZ[d]; if (a < 0 || c < 0 || a >= S || c >= S) continue; const m = c * S + a; if (to[m] >= 0) continue; to[m] = k; full[m] = h[m] > y ? h[m] : y; push(m, full[m] + 0.4 * chance(m, 9, seed)); }
  }
  for (let k = 0; k < n; k++) {
    if (to[k] === k || full[k] > h[k] + 1e-4) continue; const i = k % S, j = (k / S) | 0; let best = 0, go = -1;
    for (let d = 0; d < 8; d++) { const a = i + DX[d], c = j + DZ[d]; if (a < 0 || c < 0 || a >= S || c >= S) continue; const m = c * S + a, s = rank[m] < rank[k] && full[m] < full[k] ? ((full[k] - full[m]) / FAR8[d]) * (0.75 + 0.5 * chance(k, d, seed)) : 0; if (s > best) { best = s; go = m; } }
    if (go >= 0) to[k] = go;
  }
  return { to, order: order.subarray(0, at), full };
}
/** What comes together at each place of what falls on all above it (less what seeps away). */
export function gather(f: Flow, rain: Float32Array, lost?: Float32Array): Float32Array { const q = Float32Array.from(rain); for (let i = f.order.length - 1; i >= 0; i--) { const k = f.order[i], t = f.to[k]; if (lost) q[k] = Math.max(0, q[k] - lost[k]); if (t !== k) q[t] += q[k]; } return q; }
