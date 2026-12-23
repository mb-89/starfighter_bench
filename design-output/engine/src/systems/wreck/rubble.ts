// rubble.ts — a shot rock falls into the pieces it is made of. Rock has no seams: each of the five shapes is cut once, when the
// level loads, into cells round scattered points (what is nearer to one point than to any other), every cut closed.
// Where the pieces fly is a function of the rock's seed and its age.
import * as THREE from "three";
import { ShapeUtils, Vector2 } from "three";
import { rng, clamp } from "../../core/math.ts";
import type { Dead } from "../../sim/mission/types.ts";

type V = [number, number, number];
/** The part of a closed mesh (triangles, 9 numbers each) where n·p < d, closed again. */
export function clip(tri: number[], n: V, d: number): number[] {
  const out: number[] = [], next = new Map<string, V>(), key = (p: V) => p.map((k) => Math.round(k * 20000)).join(), side = (p: V) => { const s = p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d; return Math.abs(s) < 1e-7 ? 1e-7 : s; };
  for (let t = 0; t < tri.length; t += 9) {
    const P = [0, 3, 6].map((k) => [tri[t + k], tri[t + k + 1], tri[t + k + 2]] as V), s = P.map(side), poly: V[] = []; let a: V | null = null, b: V | null = null;
    for (let e = 0; e < 3; e++) { const f = (e + 1) % 3; if (s[e] < 0) poly.push(P[e]); if (s[e] < 0 !== s[f] < 0) { const k = s[e] / (s[e] - s[f]), p = P[e].map((x, j) => x + (P[f][j] - x) * k) as V; poly.push(p); if (s[e] < 0) a = p; else b = p; } }
    for (let i = 2; i < poly.length; i++) out.push(...poly[0], ...poly[i - 1], ...poly[i]);
    if (a && b) next.set(key(b), a); // the cap runs the other way round
  }
  const u: V = Math.abs(n[0]) > 0.7 ? [n[1], -n[0], 0] : [0, n[2], -n[1]], l = Math.hypot(...u), U = u.map((x) => x / l) as V, W: V = [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]];
  while (next.size) {
    const first = next.keys().next().value!, loop: V[] = []; let k = first; while (next.has(k)) { const p = next.get(k)!; next.delete(k); loop.push(p); k = key(p); } if (k !== first || loop.length < 3) continue;
    const flat = loop.map((p) => new Vector2(p[0] * U[0] + p[1] * U[1] + p[2] * U[2], p[0] * W[0] + p[1] * W[1] + p[2] * W[2])), ccw = ShapeUtils.area(flat) > 0;
    for (const f of ShapeUtils.triangulateShape(flat, [])) { const q = f.map((i) => loop[i]), A = q.map((_, i) => flat[f[i]]), up = ShapeUtils.area(A) > 0; void ccw; out.push(...(up ? [q[0], q[1], q[2]] : [q[0], q[2], q[1]]).flat()); }
  }
  return out;
}
const CELLS = 7, MAX = 6, LIFE = 5;
export function createRubble(shapes: THREE.BufferGeometry[], mat: THREE.Material, root: THREE.Object3D) {
  const sets = shapes.map((g, s) => {
    const r = rng(s * 991 + 13), tri = Array.from((g.index ? g.toNonIndexed() : g).getAttribute("position").array), pts: V[] = [];
    for (let i = 0; i < 400 && pts.length < CELLS; i++) { const p: V = [r() * 1.5 - 0.75, r() * 1.5 - 0.75, r() * 1.5 - 0.75]; if (Math.hypot(...p) < 0.8 && pts.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.5)) pts.push(p); }
    return pts.map((p, i) => {
      let t = tri; pts.forEach((q, j) => { if (i === j || !t.length) return; const v = q.map((x, k) => x - p[k]) as V, l = Math.hypot(...v), n = v.map((x) => x / l) as V; t = clip(t, n, n.reduce((a, x, k) => a + (x * (p[k] + q[k])) / 2, 0)); });
      const mid: V = [0, 0, 0]; for (let k = 0; k < t.length; k++) mid[k % 3] += t[k] / (t.length / 3); const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(t.map((x, k) => x - mid[k % 3]), 3)); geo.computeVertexNormals();
      const mesh = new THREE.InstancedMesh(geo, mat, MAX); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.count = 0; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(mesh); return { mesh, mid, n: 0 };
    });
  });
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), S = new THREE.Vector3(), A = new THREE.Vector3(), c = new THREE.Vector3();
  return {
    pieces: sets,
    /** at: where the rock was in the picture; turn, size: as it was drawn when it broke. */
    add(w: Dead, age: number, at: number[], turn: THREE.Quaternion, size: THREE.Vector3) {
      if (age > LIFE) return; const r = rng(w.ox * 7 + 3), push = 3.5 + Math.sqrt(size.x) * 2.2;
      for (const p of sets[w.ox % sets.length]) {
        const v = push * (0.6 + r() * 0.9), wv = (r() - 0.5) * 5; A.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); c.set(...p.mid).multiply(size).applyQuaternion(turn); if (p.n >= MAX) continue;
        P.copy(c).normalize().multiplyScalar(v * age).add(c); P.x += at[0]; P.y += at[1]; P.z += at[2]; Q.setFromAxisAngle(A, wv * age); M.compose(P, R.multiplyQuaternions(Q, turn), S.copy(size).multiplyScalar(clamp((LIFE - age) / 0.7))); p.mesh.setMatrixAt(p.n++, M);
      }
    },
    done() { for (const s of sets) for (const p of s) { p.mesh.count = p.n; p.mesh.visible = p.n > 0; if (p.n) p.mesh.instanceMatrix.needsUpdate = true; p.n = 0; } },
  };
}
