// kernel.ts — the forge's geometry kit: hard-surface parts from numbers.
//
// Everything is built from RINGS of points: a loft joins ring to ring with flat
// quads. A chamfered rectangle ring has 8 points, so a loft of them has four
// main faces and four chamfer strips; the chamfer strips are marked as EDGE,
// and the material shows them as worn bare metal. So edge wear is exact and
// crisp by construction: no curvature bake, no blur.
//
// Units are metres. Axes: x right, y up, -z forward (the nose points to -z).
// All faces are flat (faceted normals): hard surface, not smoothed.

import * as THREE from "three";

export type V3 = [number, number, number];
export type Ring = V3[];

/** How a face looks: base colour, metal, roughness, glow, and whether it is a worn edge. */
export interface Style { color: V3; metal: number; rough: number; glow?: number; edge?: number; kind?: number }

export const KIND = { paint: 0, metal: 1, glass: 2, glow: 3, dark: 4 } as const;

export class Builder {
  pos: number[] = [];
  nrm: number[] = [];
  col: number[] = [];
  surf: number[] = []; // edge, metal, rough, glow
  kind: number[] = [];
  m = new THREE.Matrix4();
  private nm = new THREE.Matrix3();
  private v = new THREE.Vector3();

  /** Points go through this transform (set with at(), reset with identity()). */
  at(m: THREE.Matrix4) { this.m.copy(m); this.nm.getNormalMatrix(m); return this; }
  identity() { return this.at(new THREE.Matrix4()); }

  private tf(p: V3): V3 {
    this.v.set(p[0], p[1], p[2]).applyMatrix4(this.m);
    return [this.v.x, this.v.y, this.v.z];
  }

  /** One flat triangle, already in builder space. */
  private tri(a: V3, b: V3, c: V3, s: Style, n: V3) {
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nrm.push(n[0], n[1], n[2]);
      this.col.push(s.color[0], s.color[1], s.color[2]);
      this.surf.push(s.edge ?? 0, s.metal, s.rough, s.glow ?? 0);
      this.kind.push(s.kind ?? 0);
    }
  }

  /**
   * A flat polygon (convex, or star-shaped round its centroid). `out` is a point
   * the face looks AWAY from (inside the solid); the winding is fixed to match.
   */
  poly(pts: V3[], s: Style, inside?: V3) {
    const P = pts.map((p) => this.tf(p));
    const c = centroid(P);
    let n = normal(P);
    if (inside) {
      const I = this.tf(inside);
      if (dot(n, sub(c, I)) < 0) { P.reverse(); n = [-n[0], -n[1], -n[2]]; }
    }
    if (P.length === 3) { this.tri(P[0], P[1], P[2], s, n); return; }
    if (P.length === 4) { this.tri(P[0], P[1], P[2], s, n); this.tri(P[0], P[2], P[3], s, n); return; }
    for (let i = 0; i < P.length; i++) this.tri(c, P[i], P[(i + 1) % P.length], s, n);
  }

  /**
   * Join rings into a solid. `styleOf(seg, side)` picks each face's style, so
   * a chamfered ring can mark its chamfer strips as edges. Caps close the ends.
   */
  loft(rings: Ring[], styleOf: (seg: number, side: number) => Style, caps: { start?: Style | null; end?: Style | null } = {}) {
    const axis = rings.map(centroid);
    for (let r = 0; r < rings.length - 1; r++) {
      const A = rings[r], B = rings[r + 1], n = A.length;
      const mid = lerp3(axis[r], axis[r + 1], 0.5);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const quad = [A[i], A[j], B[j], B[i]];
        // collapsed quads (a ring that shrinks to a point) become triangles
        const q = dedupe(quad);
        if (q.length >= 3) this.poly(q, styleOf(r, i), mid);
      }
    }
    if (caps.start) this.poly(rings[0], caps.start, axis[1]);
    if (caps.end) this.poly(rings[rings.length - 1], caps.end, axis[axis.length - 2]);
  }

  /**
   * A plate: a convex outline in its own x/z plane, `t` thick, bevelled by `b`.
   * The bevel faces are edges. Use at() to place and turn it (fins, wings, doors).
   */
  slab(outline: [number, number][], t: number, b: number, s: Style, e: Style) {
    const h = t / 2, bb = Math.min(b, h * 0.9);
    const inner = inset(outline, bb);
    const top = inner.map(([x, z]) => [x, h, z] as V3);
    const up = outline.map(([x, z]) => [x, h - bb, z] as V3);
    const dn = outline.map(([x, z]) => [x, -h + bb, z] as V3);
    const bot = inner.map(([x, z]) => [x, -h, z] as V3);
    const C: V3 = [centroid2(outline)[0], 0, centroid2(outline)[1]];
    const rings = [top, up, dn, bot];
    for (let r = 0; r < 3; r++) {
      for (let i = 0; i < outline.length; i++) {
        const j = (i + 1) % outline.length;
        this.poly([rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]], r === 1 ? s : e, C);
      }
    }
    this.poly(top, s, C);
    this.poly(bot, s, C);
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("surf", new THREE.Float32BufferAttribute(this.surf, 4));
    g.computeBoundingSphere();
    return g;
  }
}

// ── rings ──

/**
 * A chamfered trapezoid round (0, y, z): half-width `wt` at the top, `wb` at
 * the bottom, half-height `h`, chamfer `c`. 8 points, counter-clockwise seen
 * from the front, starting at the top-right. Sides: 0 top-right chamfer…
 * even sides are chamfers, odd sides are the main faces (right, bottom, left, top).
 */
export function chamferRect(z: number, y: number, wt: number, wb: number, h: number, c: number, x = 0): Ring {
  const cc = Math.max(0.001, Math.min(c, h * 0.95, wt * 0.95, wb * 0.95));
  return [
    [x + wt - cc, y + h, z], [x + wt, y + h - cc, z],
    [x + wb, y - h + cc, z], [x + wb - cc, y - h, z],
    [x - wb + cc, y - h, z], [x - wb, y - h + cc, z],
    [x - wt, y + h - cc, z], [x - wt + cc, y + h, z],
  ];
}
export const isChamfer = (side: number) => side % 2 === 1 ? false : true;
// side i joins point i and i+1: 0 (top-right corner) is the chamfer between top and right… see chamferRect
// points 0→1 chamfer, 1→2 right, 2→3 chamfer, 3→4 bottom, 4→5 chamfer, 5→6 left, 6→7 chamfer, 7→0 top

/** A regular n-gon of radius r round (x, y) at depth z, first point at angle a0. */
export function ngon(n: number, r: number, z: number, x = 0, y = 0, a0 = Math.PI / n): Ring {
  const out: Ring = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2;
    out.push([x + Math.cos(a) * r, y + Math.sin(a) * r, z]);
  }
  return out;
}

/** The same ring, scaled round its centre in x/y and moved along z. */
export function shrink(r: Ring, k: number, dz = 0): Ring {
  const c = centroid(r);
  return r.map((p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, p[2] + dz]);
}

export const mirrorX = (r: Ring): Ring => r.map((p) => [-p[0], p[1], p[2]] as V3).reverse();

// ── transforms ──

const E = new THREE.Euler();
export function xf(pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(E.set(rot[0], rot[1], rot[2], "YXZ")), new THREE.Vector3(...scale));
}

// ── small vector helpers ──

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function centroid(P: V3[]): V3 {
  const c: V3 = [0, 0, 0];
  for (const p of P) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  return [c[0] / P.length, c[1] / P.length, c[2] / P.length];
}
function centroid2(P: [number, number][]): [number, number] {
  let x = 0, z = 0;
  for (const p of P) { x += p[0]; z += p[1]; }
  return [x / P.length, z / P.length];
}
/** Newell's normal: robust for any planar-ish polygon. */
function normal(P: V3[]): V3 {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}
function dedupe(P: V3[]): V3[] {
  const out: V3[] = [];
  for (const p of P) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-5) out.push(p);
  }
  if (out.length > 1) {
    const a = out[0], b = out[out.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= 1e-5) out.pop();
  }
  return out;
}
/** Move each vertex of a convex outline inward by d (along its corner bisector). */
function inset(P: [number, number][], d: number): [number, number][] {
  const n = P.length, c = centroid2(P);
  return P.map((p, i) => {
    const a = P[(i + n - 1) % n], b = P[(i + 1) % n];
    const e1 = nrm2([p[0] - a[0], p[1] - a[1]]), e2 = nrm2([b[0] - p[0], b[1] - p[1]]);
    // inward normals of the two edges (pointing toward the centroid)
    let n1: [number, number] = [-e1[1], e1[0]], n2: [number, number] = [-e2[1], e2[0]];
    if (n1[0] * (c[0] - p[0]) + n1[1] * (c[1] - p[1]) < 0) n1 = [-n1[0], -n1[1]];
    if (n2[0] * (c[0] - p[0]) + n2[1] * (c[1] - p[1]) < 0) n2 = [-n2[0], -n2[1]];
    const bis = nrm2([n1[0] + n2[0], n1[1] + n2[1]]);
    const cos = Math.max(0.3, bis[0] * n1[0] + bis[1] * n1[1]);
    return [p[0] + bis[0] * d / cos, p[1] + bis[1] * d / cos];
  });
}
function nrm2(v: [number, number]): [number, number] {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
}
