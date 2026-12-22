// water.ts — rain on the worn ground: where it runs together, which hollows it fills and how far, and where a lake runs over.
import { alpine, beside, CELL, FAR, FLOOR, HALF, lane, MOUNT, N, smooth, WATER } from "../../src/sim/mission/shape.ts";
import { APPROACH, GATE_B, HOOK, STEP, TRACK } from "../../src/sim/mission/track.ts";
import { DX, DZ, flow, gather, type Flow } from "./flow.ts";

export const RAIN = {
  /** what falls on the high mountains (mm an hour: a cloudburst that never ends), and which part of it on the desert */ high: 90, desert: 0.012,
  /** what sun and sand take from a lake (m of water a day): the more, the lower the lakes that have no way out */ loss: 80,
  /** hollows less deep than this are silted up (m) */ silt: 3, /** what a river loses to the desert's sand (m³/s, every 4 m) */ sand: 0.012,
};
const S = N + 1, n = S * S, at = (k: number) => [(k % S) * CELL - HALF, ((k / S) | 0) * CELL - HALF] as const;
export interface Lake { level: number; cells: number[]; /** what comes in, and what runs over (m³/s) */ into: number; over: number; /** where it runs over (−1: it does not) */ spill: number; seeds: number[] }
export interface Wet { f: Flow; /** m³/s at every place */ q: Float32Array; lakes: Lake[]; /** which lake a place lies in, + 1 */ id: Uint16Array; /** the ground, silted up */ h: Float32Array }

/** A heap of places, lowest first (even ones by number, so that the order is always the same). */
class Low { k: number[] = []; constructor(private y: Float32Array) {} less(a: number, b: number) { const d = this.y[a] - this.y[b]; return d < 0 || (d === 0 && a < b); }
  push(v: number) { const k = this.k; let i = k.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (!this.less(k[i], k[p])) break; [k[i], k[p]] = [k[p], k[i]]; i = p; } }
  pop(): number { const k = this.k, o = k[0], l = k.pop()!; if (k.length) { k[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= k.length) break; if (c + 1 < k.length && this.less(k[c + 1], k[c])) c++; if (!this.less(k[c], k[i])) break; [k[i], k[c]] = [k[c], k[i]]; i = c; } } return o; } }

/** What no river may run over counts as higher than it is: the base, the way to the gate, the open racing track. */
export function dyke(C: number): Float32Array {
  const M = Math.round((N * CELL) / C) + 1, up = new Float32Array(M * M);
  for (let k = 0; k < up.length; k++) { const x = (k % M) * C - HALF, z = ((k / M) | 0) * C - HALF; up[k] = 6 * (1 - smooth(20, 60, beside(x, z))) + (z > MOUNT.lip - 30 && z < 0 ? 6 * (1 - smooth(10, 40, lane(x, z))) : 0); }
  [...APPROACH.bits, ...HOOK.bits, ...TRACK.slice(GATE_B / STEP)].forEach((b) => { const r = b.w + 14; for (let j = Math.ceil((b.z - r + HALF) / C); j <= (b.z + r + HALF) / C; j++) for (let q = Math.ceil((b.x - r + HALF) / C); q <= (b.x + r + HALF) / C; q++) if (Math.hypot(q * C - HALF - b.x, j * C - HALF - b.z) < r) up[j * M + q] = 40; });
  return up;
}
/** Springs: x, z, m³/s. The mountains go on beyond the edge of this world, and the snow on them melts: here their water comes up. */
export const SPRINGS: [number, number, number][] = [
  // over the great gorge
  [-60, 2040, 30], [212, 1048, 13], [740, 1840, 15], [956, 1444, 8], [456, 1464, 8], [392, 1300, 5], [100, 1988, 5], [208, 1532, 4],
  // over the red canyon
  [-1336, 364, 14], [-792, -624, 10], [-688, 400, 8], [-536, -1228, 6], [-1084, -176, 5], [-1388, -124, 4], [-108, -912, 4], [-636, -324, 3],
  // into the round hole, beside the racing track
  [944, -692, 8], [1168, -832, 6], [1024, -1084, 3],
  // far out
  [-1644, 1272, 8], [-1488, 1260, 5], [2056, -220, 6]];
/** Springs in the open walls, where water that has seeped through the rock meets a tight layer: x, z, m³/s, which way it runs out. Too young to have worn a valley: they drop off the wall where everyone can see them. */
export const WALL: [number, number, number, number, number][] = [
  [164, 1576, 16, -0.7, 0.7], [148, 1940, 22, 0.2, -1], [496, 1628, 12, -0.4, 0.9], [240, 1236, 9, -0.9, 0.3], [-164, 1000, 10, 0.4, -0.9], [764, 1744, 12, 0, -1], [1080, 1368, 9, 1, -0.2],
  [-980, 388, 9, 0, -1], [-1148, -372, 8, 0.6, 0.8], [1176, -908, 10, -0.9, -0.3], [924, -1004, 9, 0.6, 0.8]];
/** Adds them to what falls as rain; `unit`: m³/s per 1 of it. */
export function springs(r: Float32Array, C: number, unit: number) { const M = Math.round((N * CELL) / C) + 1; for (const [x, z, q] of SPRINGS) r[Math.round((z + HALF) / C) * M + Math.round((x + HALF) / C)] += q / unit; }

export function rain(h: Float32Array): Float32Array {
  const r = new Float32Array(n), a = (RAIN.high / 1000 / 3600) * CELL * CELL;
  for (let k = 0; k < n; k++) { const [x, z] = at(k), up = 0.65 * smooth(0.12, 0.45, alpine(x, z)) + 0.35 * smooth(60, 300, h[k] - FLOOR); r[k] = a * (RAIN.desert + (1 - RAIN.desert) * up); } springs(r, CELL, 1); return r;
}

export function wet(ground: Float32Array): Wet {
  const h = Float32Array.from(ground), out = new Uint8Array(n), keep = dyke(CELL); for (let k = 0; k < n; k++) { const [x, z] = at(k); if (Math.hypot(x, z) > FAR - 12) out[k] = 1; h[k] += keep[k]; }
  const all = flow(h, S, (k) => out[k] === 1), seen = new Uint8Array(n), pits: number[] = [];
  // the hollows: the shallow ones are silted up, the deepest place of the others gathers water
  for (let k0 = 0; k0 < n; k0++) {
    if (seen[k0] || all.full[k0] <= h[k0] + 0.01) continue; const cells = [k0]; seen[k0] = 1; let deep = 0;
    for (let i = 0; i < cells.length; i++) { const k = cells[i]; deep = Math.max(deep, all.full[k] - h[k]); for (let d = 0; d < 8; d++) { const m = k + DZ[d] * S + DX[d]; if (!seen[m] && all.full[m] > h[m] + 0.01) { seen[m] = 1; cells.push(m); } } }
    if (deep < RAIN.silt) for (const k of cells) h[k] = all.full[k];
    else { // every low point in it that is a hollow of its own by more than the silt
      const inside = new Set(cells), done = new Set<number>(); cells.sort((a, b) => h[a] - h[b] || a - b);
      for (const p of cells) { if (done.has(p)) continue; const hp = new Low(h), got = [p]; const mine = new Set([p]); hp.push(p); let lv = h[p], own = true; while (hp.k.length) { const k = hp.pop(); if (h[k] > lv) lv = h[k]; if (lv > h[p] + RAIN.silt) break; if (done.has(k) || !inside.has(k)) { own = false; break; } got.push(k); for (let d = 0; d < 8; d++) { const m = k + DZ[d] * S + DX[d]; if (!mine.has(m)) { mine.add(m); hp.push(m); } } } for (const k of got) done.add(k); if (own) pits.push(p); }
    }
  }
  const pit = new Uint8Array(n); for (const p of pits) pit[p] = 1;
  const f = flow(h, S, (k) => out[k] === 1 || pit[k] === 1), r = rain(ground), q = gather(f, r, Float32Array.from(r, (_, k) => { const [x, z] = at(k); return RAIN.sand * (1 - smooth(0.12, 0.35, alpine(x, z))); })), id = new Uint16Array(n), lakes: (Lake | null)[] = pits.map((p) => ({ level: h[p], cells: [], into: q[p], over: 0, spill: -1, seeds: [p] }));
  const loss = (RAIN.loss / 86400) * CELL * CELL, home = new Map(pits.map((p, i) => [p, i])), add = new Float32Array(n);
  /** Which lake a place drains into (−1: none, over the edge of the world). */
  const ends = (k: number) => { let g = 0; while (!out[k] && !pit[k] && g++ < 9000) k = f.to[k]; return pit[k] ? home.get(k)! : -1; };
  /** Fills a lake until as much is lost as comes in, or until it runs over. */
  const fill = (i: number) => { const L = lakes[i]!; for (const k of L.cells) if (id[k] === i + 1) id[k] = 0; L.cells = []; const hp = new Low(h), mine = new Set(L.seeds); for (const s of L.seeds) hp.push(s); let lv = -1e9; L.spill = -1; L.over = 0;
    while (hp.k.length) { const k = hp.pop(); if (out[k] || (h[k] < lv - 1e-6 && ends(k) !== i)) { L.spill = k; L.over = Math.max(0, L.into - loss * L.cells.length); break; } if (h[k] > lv) { if (loss * L.cells.length >= L.into && L.cells.length) break; lv = h[k]; } L.cells.push(k); for (let d = 0; d < 8; d++) { const m = k + DZ[d] * S + DX[d]; if (!mine.has(m)) { mine.add(m); hp.push(m); } } }
    // (below a spill the cells of the lower side do not belong to it)
    L.level = lv; for (const k of L.cells) id[k] = i + 1; };
  const todo = lakes.map((_, i) => i).filter((i) => lakes[i]!.into > 0.02); let turns = 0; const gone = new Map<number, [number, number]>(); // lake → the lake it runs into, how much
  while (todo.length && turns++ < 4000) {
    const i = todo.shift()!, L = lakes[i]; if (!L) continue; const was = gone.get(i); fill(i); let to = -1;
    if (L.spill >= 0) to = ends(L.spill);
    // it runs into one that runs back into it: they are one
    let j = to, loop = false; const chain: number[] = []; while (j >= 0 && chain.length < 99) { if (j === i) { loop = true; break; } chain.push(j); j = gone.get(j)?.[0] ?? -1; }
    if (was) { const T = lakes[was[0]]; if (T) { T.into -= was[1]; if (!todo.includes(was[0]) && was[0] !== to) todo.push(was[0]); } gone.delete(i); }
    if (loop && to !== i) { for (const c of chain) { const C = lakes[c]!, w = gone.get(c); if (w && w[0] !== i && !chain.includes(w[0])) { const T = lakes[w[0]]; if (T) T.into -= w[1]; } gone.delete(c); } let sum = L.into; for (const c of chain) { const C = lakes[c]!; sum += C.into; L.seeds.push(...C.seeds); for (const k of C.cells) if (id[k] === c + 1) id[k] = 0; for (const [p, h] of home) if (h === c) home.set(p, i); lakes[c] = null; }
      L.into = L.seeds.reduce((s, p) => s + q[p], 0); for (const [a, g] of gone) if (g[0] === i || chain.includes(g[0])) { g[0] = i; L.into += g[1]; } void sum; todo.push(i); continue; }
    if (to === i) { L.over = 0; continue; }
    if (to >= 0 && L.over > 0) { gone.set(i, [to, L.over]); lakes[to]!.into += L.over; if (!todo.includes(to)) todo.push(to); }
  }
  // what runs over goes down its own bed
  for (const L of lakes) if (L && L.spill >= 0 && L.over > 0) { let k = L.spill, g = 0; while (!pit[k] && !out[k] && g++ < 9000) { add[k] += L.over; k = f.to[k]; } }
  for (let k = 0; k < n; k++) q[k] += add[k];
  // and where the ground lies below the water in the rock (WATER) there is a lake anyhow
  lakes.forEach((L, i) => { if (L && L.level < WATER + 0.3) { for (const k of L.cells) if (id[k] === i + 1) id[k] = 0; lakes[i] = null; } });
  const low = new Uint8Array(n); for (let k0 = 0; k0 < n; k0++) { if (low[k0] || id[k0] || ground[k0] >= WATER) continue; const cells = [k0]; low[k0] = 1; for (let i = 0; i < cells.length; i++) for (let d = 0; d < 8; d++) { const m = cells[i] + DZ[d] * S + DX[d]; if (m >= 0 && m < n && !low[m] && !id[m] && ground[m] < WATER) { low[m] = 1; cells.push(m); } } lakes.push({ level: WATER, cells, into: 0, over: 0, spill: -1, seeds: [cells.reduce((a, b) => (ground[b] < ground[a] ? b : a))] }); }
  const list = lakes.filter((L): L is Lake => !!L && L.cells.length > 12 && L.level - ground[L.seeds[0]] > 0.5); id.fill(0); list.forEach((L, i) => { for (const k of L.cells) id[k] = i + 1; });
  return { f, q, lakes: list, id, h };
}
