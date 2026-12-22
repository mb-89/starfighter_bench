// rivers.ts — from the water that runs together (water.ts): rivers with their beds, and waterfalls where they go over an edge.
// Falling water wears away the rock it strikes, so a fall eats its way back until it drops free, or until a hard layer holds.
//   in: .cache/water/worn.bin   out: .cache/water/wet.bin (ground, loose), .cache/water/wet.json (rivers, falls, lakes)
import { readFileSync, writeFileSync } from "node:fs";
import { bay, CELL, clamp, FLOOR, HALF, hardAt, lane, N, noise, smooth } from "../../src/sim/mission/shape.ts";
import { drop, FALL, type Fall } from "../../src/sim/mission/falling.ts";
import { SPRINGS, WALL, type Wet, wet } from "./water.ts";

export const RIVER = {
  /** from how much water on it is a river (m³/s) */ least: 1.2, /** m wide for 1 m³/s (it goes with the root) */ wide: 3.6, /** how rough the bed is (Manning) */ rough: 0.05,
  /** an edge: steeper than this (m per m), and at least so high (m) */ edge: 1.1, high: 10, /** a ledge shorter than this (× 4 m) does not end a fall: the water strikes it and goes on */ rest: 7,
  /** how much rock one blow of falling water breaks off (m), and how often it strikes */ wear: 3.2, blows: 140,
};
const S = N + 1, b = readFileSync(".cache/water/worn.bin"), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), h = f.subarray(0, S * S), loose = f.subarray(S * S, 2 * S * S);
const land = (x: number, z: number) => { const u = clamp((x + HALF) / CELL, 0, N - 0.001), v = clamp((z + HALF) / CELL, 0, N - 0.001), i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j, k = j * S + i; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - c) + (h[k + S] * (1 - a) + h[k + S + 1] * a) * c; };
/** All places within r of (x, z): their number and how far. */
const round = (x: number, z: number, r: number, go: (k: number, d: number) => void) => { const i0 = Math.max(1, Math.ceil((x - r + HALF) / CELL)), i1 = Math.min(N - 1, Math.floor((x + r + HALF) / CELL)), j0 = Math.max(1, Math.ceil((z - r + HALF) / CELL)), j1 = Math.min(N - 1, Math.floor((z + r + HALF) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i * CELL - HALF - x, j * CELL - HALF - z); if (d <= r) go(j * S + i, d); } };

interface P { x: number; z: number; q: number; /** the water's surface */ y: number; w: number; d: number; v: number }
/** The rivers as lines from their springs down: smooth, a point every 4 m. */
function lines(W: Wet): P[][] {
  const { q, id, f } = W, n = S * S, river = (k: number) => q[k] >= RIVER.least && !id[k], main = new Int32Array(n).fill(-1), up: number[][] = [];
  for (let k = 0; k < n; k++) if (river(k)) { const t = f.to[k]; if (t === k) continue; (up[t] ??= []).push(k); if (main[t] < 0 || q[k] > q[main[t]]) main[t] = k; }
  const spot = new Map<number, [number, number]>(), out: P[][] = [], todo: number[] = []; for (let k = 0; k < n; k++) if (river(k) && !river(f.to[k]) && f.to[k] !== k) todo.push(k);
  while (todo.length) {
    const mouth = todo.shift()!, line = [mouth]; for (let k = main[mouth] ?? -1; k >= 0; k = main[k]) line.push(k); line.reverse(); for (const k of line) for (const o of up[k] ?? []) if (o !== main[k]) todo.push(o);
    const to = f.to[mouth], ks = [...line, to]; if (id[to]) for (let i = 0, k = to; i < 4 && f.to[k] !== k; i++) ks.push((k = f.to[k])); // a little way into the lake
    let p = ks.map((k) => [(k % S) * CELL - HALF, ((k / S) | 0) * CELL - HALF]); const last = spot.get(to); if (last) p[p.length - 1] = last;
    for (let r = 0; r < 14; r++) p = p.map((c, i) => (i && i < p.length - 1 ? [(p[i - 1][0] + 2 * c[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * c[1] + p[i + 1][1]) / 4] : c)); line.forEach((k, i) => spot.set(k, p[i] as [number, number]));
    const o: P[] = []; let left = 0; for (let i = 0; i + 1 < p.length; i++) { const L = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); while (left < L) { const t = left / L; o.push({ x: p[i][0] + (p[i + 1][0] - p[i][0]) * t, z: p[i][1] + (p[i + 1][1] - p[i][1]) * t, q: id[ks[i]] ? (o[o.length - 1]?.q ?? 1) : q[ks[i]], y: 0, w: 0, d: 0, v: 0 }); left += CELL; } left -= L; }
    if (o.length < 5) continue; o.push({ ...o[o.length - 1], x: p[p.length - 1][0], z: p[p.length - 1][1] }); out.push(o);
  }
  for (const o of out) {
    let y = 1e9; for (const p of o) { const l = W.id[Math.round((p.z + HALF) / CELL) * S + Math.round((p.x + HALF) / CELL)], g = land(p.x, p.z); y = Math.min(y, l ? Math.max(g, W.lakes[l - 1].level) : g); p.y = y; }
    o.forEach((p, i) => { const a = o[Math.max(0, i - 2)], c = o[Math.min(o.length - 1, i + 2)], s = clamp((a.y - c.y) / (Math.hypot(c.x - a.x, c.z - a.z) || 1), 0.003, 0.7); p.w = RIVER.wide * Math.sqrt(p.q); p.d = clamp((p.q * RIVER.rough / (p.w * Math.sqrt(s))) ** 0.6, 0.12, 4); p.v = p.q / (p.w * p.d); });
  }
  return out;
}
/** Where a river goes over an edge, and where it lies still again: [from, to] along it. */
function edges(o: P[]): [number, number][] {
  const e: [number, number][] = []; for (let i = 1; i + 2 < o.length; i++) { if ((o[i].y - o[i + 1].y) / CELL < RIVER.edge) continue; let j = i + 1, calm = 0; while (j + 1 < o.length && calm < RIVER.rest) { calm = (o[j].y - o[j + 1].y) / CELL < 0.6 ? calm + 1 : 0; j++; } j -= calm; if (o[i].y - o[j].y >= RIVER.high) e.push([i, j]); i = Math.max(i, j); } return e;
}
const toFall = (o: P[], [i, j]: [number, number]): Fall => { const p = o[i], a = o[Math.max(0, i - 3)], c = o[Math.min(o.length - 1, i + 2)], e = o[j], L = Math.hypot(c.x - a.x, c.z - a.z) || 1, w = p.w * 0.85; return { x: p.x, y: p.y, z: p.z, dx: (c.x - a.x) / L, dz: (c.z - a.z) / L, v: Math.max(p.v, (FALL.g * p.q / w) ** (1 / 3)) * 1.25, wide: w, q: p.q, ex: e.x, ey: e.y, ez: e.z }; };

/** The blows of the falling water: what it strikes on its way down breaks off, soft rock sooner. */
function eat(F: Fall): number {
  let gone = 0; const deep = F.y - F.ey;
  for (let n = 0; n < RIVER.blows; n++) { let any = false;
    for (let u = -1; u <= 1; u += 0.5) { const x = F.x - F.dz * u * F.wide * 0.6, z = F.z + F.dx * u * F.wide * 0.6;
      drop([x, F.y + 0.3, z], [F.dx * F.v, 0, F.dz * F.v], FALL.limit[0], 0.04, 40, land, F.ey - 30, () => {}, (hx, hy, hz, speed) => {
        if (hy < F.ey + Math.min(14, deep * 0.12)) return false; const H = hardAt(hx, hz, hy), e = RIVER.wear * smooth(2, 26, speed + 6) * (1.12 - 0.9 * H); if (H > 0.93 && speed < 16 && n > 60) return true; any = true;
        const R = F.wide * 0.35 + 5 + 4 * noise(hx / 11 + n * 0.02, hy / 17); round(hx, hz, R, (k, d) => { const c = e * (1 - (d / (R + 2)) ** 2); if (h[k] > F.ey - 2 && h[k] > hy - 3) { h[k] -= c; loose[k] = 0; gone += c * CELL * CELL; } }); return false; }); }
    if (!any) break; }
  return gone;
}
/** The pool at the foot: as deep as falling water digs (after Mason & Arumugam), its rim where the river leaves. */
function pool(F: Fall) {
  const p = { x: F.ex, z: F.ez }; drop([F.x, F.y + 0.3, F.z], [F.dx * F.v, 0, F.dz * F.v], FALL.limit[0], 0.04, 40, land, F.ey, (_, x, __, z) => { p.x = x; p.z = z; }); const H = F.y - F.ey, D = 1.9 * (F.q / F.wide) ** 0.6 * H ** 0.15, r = F.wide * 0.62 + D * 1.6 + 2;
  round(p.x, p.z, r + 8, (k, d) => { const y = F.ey - 0.4 - D * (1 - smooth(r * 0.35, r, d)) + Math.max(0, d - r) * 1.1; if (h[k] > y) { h[k] = y; loose[k] = d > r * 0.8 ? 2 : 0; } }); // it fills as far as its rim allows
  const start = Math.round((p.z + HALF) / CELL) * S + Math.round((p.x + HALF) / CELL), seen = new Set([start]), edge = [start], cells: number[] = []; let y = h[start];
  while (edge.length) { let b = 0; for (let i = 1; i < edge.length; i++) if (h[edge[i]] < h[edge[b]]) b = i; const k = edge.splice(b, 1)[0]; if (h[k] < y - 0.05) break; if (h[k] > F.ey - 0.05) { y = F.ey; break; } y = Math.max(y, h[k]); cells.push(k); if (cells.length > 900) break; for (const m of [k - 1, k + 1, k - S, k + S]) if (!seen.has(m)) { seen.add(m); edge.push(m); } }
  return { y, cells: cells.filter((k) => h[k] < y), deep: y - h[start] };
}
/** The bed: cut in, with banks that hold the water. */
function bed(o: P[], fall: [number, number][]) {
  o.forEach((p, i) => { if (fall.some(([a, b]) => i > a && i < b)) return; const hw = Math.max(p.w / 2, 3.4), d = Math.max(0.9, p.d);
    round(p.x, p.z, hw + 9, (k, r) => { if (r < hw) h[k] = Math.min(h[k], p.y - d * (1 - 0.8 * (r / hw) ** 2)); else h[k] = Math.min(h[k], p.y + 0.35 + (r - hw) * 1.1); if (r < hw + 1) loose[k] = 1; }); });
}
const said = (t: string) => console.log(((performance.now() / 1000) | 0) + " s", t);
// the springs in the walls come out of a hollow
for (const [x, z, q, ax, az] of WALL) { const l = Math.hypot(ax, az), dx = ax / l, dz = az / l, y = land(x, z), wide = 0.5 * RIVER.wide * Math.sqrt(q) + 5, back = 34; round(x - dx * back / 2, z - dz * back / 2, back, (k) => { const px = (k % S) * CELL - HALF - x, pz = ((k / S) | 0) * CELL - HALF - z, a = -(px * dx + pz * dz), c = Math.abs(px * dz - pz * dx); if (a > -3 && a < back && c < wide + 4) { const to = y + a * 0.05 + 1.2 * (c / wide) ** 2; if (h[k] > to) { h[k] = to; loose[k] = 0; } } }); SPRINGS.push([x - dx * (back - 6), z - dz * (back - 6), q]); }
let W = wet(h), L = lines(W);
for (let r = 0; r < 3; r++) { let gone = 0, n = 0; for (const o of L) for (const e of edges(o)) { gone += eat(toFall(o, e)); n++; } W = wet(h); L = lines(W); said(`${n} falls, ${Math.round(gone)} m³ of rock gone`); }
// silted hollows are flat ground now
for (let k = 0; k < S * S; k++) { const x = (k % S) * CELL - HALF, z = ((k / S) | 0) * CELL - HALF; if (W.h[k] > h[k] + 0.02 && W.h[k] < h[k] + 3.2 && lane(x, z) > 60 && !bay(x, z)) { loose[k] = Math.min(9, loose[k] + W.h[k] - h[k]); h[k] = W.h[k]; } }
const falls: Fall[] = [], reaches: number[][][] = [], E = L.map(edges); L.forEach((o, r) => bed(o, E[r]));
L.forEach((o, r) => { let from = 0; const cut = (a: number, b: number) => { if (b - a > 1) reaches.push(o.slice(a, b + 1).map((p) => [p.x, p.z, p.y, p.w, p.d, p.v])); }; for (const e of E[r]) { falls.push(toFall(o, e)); cut(from, e[0]); from = e[1]; } cut(from, o.length - 1); });
const lakes = W.lakes.map((l) => ({ level: l.level, cells: l.cells })), pools = falls.map(pool);
for (const p of pools) if (p.deep > 0.5) { const cells = p.cells.filter((k) => !W.id[k]); if (cells.length) lakes.push({ level: p.y, cells }); }
writeFileSync(".cache/water/wet.bin", Buffer.from(f.buffer)); writeFileSync(".cache/water/wet.json", JSON.stringify({ reaches, falls, lakes }));
{ const lv = new Float32Array(S * S); for (const l of lakes) for (const k of l.cells) lv[k] = 1; for (const F of falls) round(F.x, F.z, 12, (k) => (lv[k] = 2)); writeFileSync(".cache/water/q.bin", Buffer.concat([Buffer.from(W.q.buffer), Buffer.from(lv.buffer)])); }
said(`${L.length} rivers, ${reaches.length} reaches, ${reaches.reduce((s, r) => s + r.length, 0)} points, ${falls.length} falls, ${lakes.length} lakes`);
for (const l of [...W.lakes].sort((a, b) => b.cells.length - a.cells.length).slice(0, 12)) { const k = l.seeds[0]; console.log("lake", (k % S) * CELL - HALF, ((k / S) | 0) * CELL - HALF, "level", l.level.toFixed(1), "ha", (l.cells.length * 16 / 1e4).toFixed(1), "in", l.into.toFixed(1), "over", l.over.toFixed(1)); }
for (const F of [...falls].sort((a, b) => b.q * (b.y - b.ey) - a.q * (a.y - a.ey)).slice(0, 40)) console.log(`fall at ${F.x.toFixed(0)},${F.z.toFixed(0)}  ${(F.y - F.ey).toFixed(0)} m high, ${F.q.toFixed(1)} m³/s, ${F.wide.toFixed(0)} m wide, ${F.v.toFixed(1)} m/s, foot ${F.ex.toFixed(0)},${F.ez.toFixed(0)} at ${(F.ey - FLOOR).toFixed(0)}`);
