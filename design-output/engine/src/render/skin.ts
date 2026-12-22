// skin.ts — a skin round a ship: one closed, smooth surface that lies a hand's width off its hull,
// whatever parts the hull is made of. The shield is drawn on it (systems/fx).
//
// How: mark every cell of a grid the hull passes through, measure how far each cell is from the
// nearest marked one, fill what is enclosed, smooth it, and lay a surface where the distance is
// `off` (surface nets: one point per cell the surface crosses). Made once, when the ship is loaded.

import * as THREE from "three";

const CELL = 0.6; // metres of the ship

/** The shield of the ship that flies: with its wings folded back and spread (null: no such ship). */
export const SKIN: { battle: THREE.BufferGeometry | null; fast: THREE.BufferGeometry | null; scale: number } = { battle: null, fast: null, scale: 1 };

/** Puts points on a mesh's triangles, no further apart than half a cell. `pos`: three corners per triangle. */
export function sample(pos: ArrayLike<number>, m: THREE.Matrix4, out: number[]): void {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), step = CELL * 0.5;
  for (let i = 0; i < pos.length; i += 9) {
    a.fromArray(pos, i).applyMatrix4(m); b.fromArray(pos, i + 3).applyMatrix4(m); c.fromArray(pos, i + 6).applyMatrix4(m);
    const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / step));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const p = u / n, q = v / n, r = 1 - p - q;
      out.push(a.x * r + b.x * p + c.x * q, a.y * r + b.y * p + c.y * q, a.z * r + b.z * p + c.z * q);
    }
  }
}

/** The surface `off` metres outside all the points. */
export function skin(points: number[], off = 1.1): THREE.BufferGeometry {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], pad = off + CELL * 4;
  for (let i = 0; i < points.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], points[i]); hi[k] = Math.max(hi[k], points[i]); }
  const N = lo.map((l, k) => Math.ceil((hi[k] - l + 2 * pad) / CELL) + 1), [X, Y, Z] = N, step = [1, X, X * Y], all = X * Y * Z;
  const far = 1e6, d = new Float32Array(all).fill(far);
  for (let i = 0; i < points.length; i += 3) {
    let at = 0;
    for (let k = 0; k < 3; k++) at += Math.round((points[i + k] - lo[k] + pad) / CELL) * step[k];
    d[at] = 0;
  }
  // the distance to the nearest marked cell, squared, one axis after the other (Felzenszwalb, Huttenlocher)
  const most = Math.max(X, Y, Z), f = new Float32Array(most), v = new Int32Array(most), z = new Float32Array(most + 1);
  const lines = (axis: number, each: (from: number) => void) => { const [p, q] = [0, 1, 2].filter((k) => k !== axis); for (let i = 0; i < N[p]; i++) for (let j = 0; j < N[q]; j++) each(i * step[p] + j * step[q]); };
  for (let axis = 0; axis < 3; axis++) lines(axis, (from) => {
    const n = N[axis], s = step[axis];
    for (let i = 0; i < n; i++) f[i] = d[from + i * s];
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let i = 1; i < n; i++) {
      let x = 0;
      for (;;) { const j = v[k]; x = (f[i] + i * i - f[j] - j * j) / (2 * (i - j)); if (x > z[k]) break; k--; }
      k++; v[k] = i; z[k] = x; z[k + 1] = Infinity;
    }
    k = 0;
    for (let i = 0; i < n; i++) { while (z[k + 1] < i) k++; d[from + i * s] = (i - v[k]) ** 2 + f[v[k]]; }
  });
  // what cannot be reached from outside is inside
  const r = off / CELL, seen = new Uint8Array(all), stack = [0]; seen[0] = 1;
  while (stack.length) {
    const i = stack.pop()!, x = i % X, y = ((i / X) | 0) % Y, w = (i / step[2]) | 0;
    const go = (ok: boolean, j: number) => { if (ok && !seen[j] && d[j] > r * r) { seen[j] = 1; stack.push(j); } };
    go(x > 0, i - 1); go(x < X - 1, i + 1); go(y > 0, i - X); go(y < Y - 1, i + X); go(w > 0, i - step[2]); go(w < Z - 1, i + step[2]);
  }
  for (let i = 0; i < all; i++) d[i] = Math.min(4, seen[i] ? Math.sqrt(d[i]) - r : -Math.abs(Math.sqrt(d[i]) - r));
  for (let pass = 0; pass < 2; pass++) for (let axis = 0; axis < 3; axis++) lines(axis, (from) => {
    const n = N[axis], s = step[axis]; let was = d[from];
    for (let i = 1; i < n - 1; i++) { const at = from + i * s, now = d[at]; d[at] = (was + 2 * now + d[at + s]) / 4; was = now; }
  });
  // one point in every cell the surface passes through, one face for every edge it cuts
  const at = new Int32Array(all).fill(-1), P: number[] = [], M: number[] = [], I: number[] = [];
  for (let w = 0; w < Z - 1; w++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
    const o = x + y * X + w * step[2]; let n = 0, px = 0, py = 0, pz = 0;
    for (let axis = 0; axis < 3; axis++) for (let e = 0; e < 4; e++) {
      const p = (axis + 1) % 3, q = (axis + 2) % 3, a = o + (e & 1) * step[p] + (e >> 1) * step[q], da = d[a], db = d[a + step[axis]];
      if (da < 0 === db < 0) continue;
      const c = [0, 0, 0]; c[axis] = da / (da - db); c[p] = e & 1; c[q] = e >> 1;
      px += c[0]; py += c[1]; pz += c[2]; n++;
    }
    if (!n) continue;
    at[o] = P.length / 3;
    P.push((x + px / n) * CELL + lo[0] - pad, (y + py / n) * CELL + lo[1] - pad, (w + pz / n) * CELL + lo[2] - pad);
    const g = (s: number) => { let q = 0; for (let e = 0; e < 8; e++) { const j = o + (e & 1) + ((e >> 1) & 1) * X + (e >> 2) * step[2]; q += ((s === 1 ? e & 1 : s === X ? (e >> 1) & 1 : e >> 2) ? 1 : -1) * d[j]; } return q; };
    const gx = g(1), gy = g(X), gz = g(step[2]), l = Math.hypot(gx, gy, gz) || 1;
    M.push(gx / l, gy / l, gz / l);
  }
  for (let w = 1; w < Z - 1; w++) for (let y = 1; y < Y - 1; y++) for (let x = 1; x < X - 1; x++) {
    const o = x + y * X + w * step[2];
    for (let axis = 0; axis < 3; axis++) {
      const inside = d[o] < 0; if (inside === d[o + step[axis]] < 0) continue;
      const p = step[(axis + 1) % 3], q = step[(axis + 2) % 3], a = at[o - p - q], b = at[o - q], c = at[o], e = at[o - p];
      if (inside) I.push(a, b, c, a, c, e); else I.push(a, c, b, a, e, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(M, 3)); geo.setIndex(I);
  return geo;
}
