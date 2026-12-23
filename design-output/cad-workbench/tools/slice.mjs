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
