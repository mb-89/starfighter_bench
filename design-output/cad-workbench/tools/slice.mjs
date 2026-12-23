import { ShapeUtils, Vector2 } from "three";
// slice.mjs — a triangle mesh and a plane: the outline where it is cut. Points are [x, y, z]; loops close on themselves.
const key = (p) => p.map((v) => Math.round(v * 2000)).join();
/** n·p = d. Returns closed loops of points, in the plane, in order. */
export function outline(P, I, n, d) {
  const s = new Float64Array(P.length / 3); for (let i = 0; i < s.length; i++) { s[i] = P[i * 3] * n[0] + P[i * 3 + 1] * n[1] + P[i * 3 + 2] * n[2] - d; if (Math.abs(s[i]) < 1e-7) s[i] = 1e-7; }
  const next = new Map(), at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]], c = [];
    for (let e = 0; e < 3; e++) { const a = v[e], b = v[(e + 1) % 3]; if (s[a] > 0 === s[b] > 0) continue; const k = s[a] / (s[a] - s[b]), p = at(a), q = at(b); c.push({ up: s[b] > 0, p: p.map((x, j) => x + (q[j] - x) * k) }); }
    if (c.length !== 2) continue;
    const [a, b] = c[0].up ? c : [c[1], c[0]]; next.set(key(a.p), b.p);
  }
  const loops = [];
  while (next.size) {
    const first = next.keys().next().value, loop = []; let k = first;
    while (next.has(k)) { const p = next.get(k); next.delete(k); loop.push(p); k = key(p); }
    if (k === first && loop.length > 2) loops.push(loop);
  }
  return loops;
}

const fine = (p) => p.join();
/** One order for an edge's two ends, so that both faces beside it cut it in exactly the same point. */
const before = (a, b) => (a[0] !== b[0] ? a[0] < b[0] : a[1] !== b[1] ? a[1] < b[1] : a[2] < b[2]);
/** The part of a closed mesh (triangles, 9 numbers each) where n·p < d, closed again. */
export function clip(tri, n, d) {
  const out = [], next = new Map(), side = (p) => { const s = p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d; return Math.abs(s) < 1e-7 ? 1e-7 : s; };
  for (let t = 0; t < tri.length; t += 9) {
    const P = [0, 3, 6].map((k) => [tri[t + k], tri[t + k + 1], tri[t + k + 2]]), s = P.map(side), poly = []; let a = null, b = null;
    for (let e = 0; e < 3; e++) { const f = (e + 1) % 3; if (s[e] < 0) poly.push(P[e]); if (s[e] < 0 !== s[f] < 0) { const [A, B, u, v] = before(P[f], P[e]) ? [P[f], P[e], s[f], s[e]] : [P[e], P[f], s[e], s[f]], k = u / (u - v), p = A.map((x, j) => x + (B[j] - x) * k); poly.push(p); if (s[e] < 0) a = p; else b = p; } }
    for (let i = 2; i < poly.length; i++) out.push(...poly[0], ...poly[i - 1], ...poly[i]);
    if (a && b) next.set(fine(b), a);
  }
  const u = Math.abs(n[0]) > 0.7 ? [n[1], -n[0], 0] : [0, n[2], -n[1]], l = Math.hypot(...u), U = u.map((x) => x / l), W = [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]], loops = [];
  const start = new Map([...next.keys()].map((k) => [k, k.split(",").map(Number)]));
  /** Where the outline goes on: at this very point, or, where one long edge meets two short ones, at the nearest beginning. */
  const on = (p, first) => { const k = fine(p); if (next.has(k) || k === first) return k; let best = k, bd = 4e-3; for (const q of [...next.keys(), first]) { const s = start.get(q) ?? q.split(",").map(Number), D = Math.hypot(s[0] - p[0], s[1] - p[1], s[2] - p[2]); if (D < bd) { bd = D; best = q; } } return best; };
  while (next.size) { const first = next.keys().next().value, loop = []; let k = first; while (next.has(k)) { const p = next.get(k); next.delete(k); loop.push(p); k = on(p, first); } if (loop.length > 2) { const flat = loop.map((p) => new Vector2(p[0] * U[0] + p[1] * U[1] + p[2] * U[2], p[0] * W[0] + p[1] * W[1] + p[2] * W[2])); loops.push({ loop, flat, area: ShapeUtils.area(flat) }); } }
  // outlines that run round, and the holes in them
  for (const o of loops.filter((q) => q.area > 0)) {
    const inside = (p) => { let k = false; const f = o.flat; for (let i = 0, j = f.length - 1; i < f.length; j = i++) if (f[i].y > p.y !== f[j].y > p.y && p.x < ((f[j].x - f[i].x) * (p.y - f[i].y)) / (f[j].y - f[i].y) + f[i].x) k = !k; return k; }, holes = loops.filter((q) => q.area < 0 && inside(q.flat[0])), all = [o, ...holes].flatMap((q) => q.loop), two = [o, ...holes].flatMap((q) => q.flat);
    for (const f of ShapeUtils.triangulateShape(o.flat, holes.map((h) => h.flat))) { const up = ShapeUtils.area(f.map((i) => two[i])) > 0; out.push(...(up ? f : [f[0], f[2], f[1]]).flatMap((i) => all[i])); }
  }
  return out;
}
