// compact.mjs — one mesh in the small form the game loads (see export-fleet.mjs). Shared by the fleet's and the wrecks' exporters.
import { b64 } from "../src/pipeline.js";

/** `plain(t, e)`: this side of the triangle is no edge of the solid, whatever the angle (a cut that must not show before it opens). */
export function compact(mesh, plain) {
  const { position: P, index: I, groups } = mesh, n = I.length / 3;
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i + k]); mx[k] = Math.max(mx[k], P[i + k]); }
  // weld by position to find each edge's two triangles, then compare their normals
  const key = (i) => `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`;
  const ids = new Map(), w = new Uint32Array(P.length / 3);
  for (let i = 0; i < w.length; i++) { const k = key(i); if (!ids.has(k)) ids.set(k, ids.size); w[i] = ids.get(k); }
  const N = new Float32Array(n * 3), edges = new Map();
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]].map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
    const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]);
    const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x) || 1;
    N.set(x.map((q) => q / l), t * 3);
    for (let e = 0; e < 3; e++) { const p = w[I[t * 3 + e]], q = w[I[t * 3 + ((e + 1) % 3)]], k = p < q ? `${p}_${q}` : `${q}_${p}`; if (!edges.has(k)) edges.set(k, []); edges.get(k).push(t); }
  }
  const flags = new Uint8Array(n);
  for (let t = 0; t < n; t++) for (let e = 0; e < 3; e++) {
    const p = w[I[t * 3 + e]], q = w[I[t * 3 + ((e + 1) % 3)]], k = p < q ? `${p}_${q}` : `${q}_${p}`;
    const others = edges.get(k).filter((x) => x !== t);
    const crease = !others.length || others.every((o) => N[o * 3] * N[t * 3] + N[o * 3 + 1] * N[t * 3 + 1] + N[o * 3 + 2] * N[t * 3 + 2] < 0.94);
    if (crease && !plain?.(t, e)) flags[t] |= 1 << e;
  }
  const q = new Int16Array(P.length);
  for (let i = 0; i < P.length; i++) { const k = i % 3; q[i] = Math.round(((P[i] - mn[k]) / (mx[k] - mn[k] || 1)) * 65534 - 32767); }
  // one copy of each place: the game makes its own corners and normals from the triangles, so a box needs 8 points, not 24
  const seen = new Map(), J = new Uint32Array(I.length), Q = [];
  for (let i = 0; i < I.length; i++) { const a = I[i] * 3, k = `${q[a]},${q[a + 1]},${q[a + 2]}`; let j = seen.get(k); if (j === undefined) { j = Q.length / 3; seen.set(k, j); Q.push(q[a], q[a + 1], q[a + 2]); } J[i] = j; }
  const small = Q.length / 3 < 65536;
  return { min: mn.map((v) => +v.toFixed(4)), max: mx.map((v) => +v.toFixed(4)), pos: b64(new Int16Array(Q)), idx: b64(small ? new Uint16Array(J) : J), wide: !small, flags: b64(flags), groups };
}
