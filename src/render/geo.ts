// geo.ts — small kit for building faceted models by hand: paint a piece, move
// it, merge the lot into one draw call. All output is non-indexed (flat shaded)
// with an `aCol` vertex colour the hull shader reads.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry } from "./shared.ts";

export type RGB = [number, number, number];
type V3 = [number, number, number];

/** Flatten, colour, and optionally transform a geometry so it can be merged. */
export function part(geo: THREE.BufferGeometry, col: RGB, o: { p?: V3; r?: V3; s?: V3 | number } = {}): THREE.BufferGeometry {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute("uv");
  if (o.s !== undefined) { const s = typeof o.s === "number" ? [o.s, o.s, o.s] : o.s; g.scale(s[0], s[1], s[2]); }
  if (o.r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.r[0], o.r[1], o.r[2])));
  if (o.p) g.translate(o.p[0], o.p[1], o.p[2]);
  g.computeVertexNormals();
  const n = g.getAttribute("position").count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2]; }
  g.setAttribute("aCol", new THREE.BufferAttribute(c, 3));
  return g;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false)!;
  g.computeBoundingSphere();
  return g;
}

/** Mirror a part across x (for the other wing). */
export function mirrorX(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const m = g.clone();
  m.scale(-1, 1, 1);
  m.computeVertexNormals();
  return m;
}

function fromTris(v: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  return g;
}

/** Six-sided solid from 8 corners: 0-3 one face (in order around), 4-7 the opposite face. */
export function hexa(c: V3[]): THREE.BufferGeometry {
  const v: number[] = [];
  const quad = (a: number, b: number, d: number, e: number) => {
    v.push(...c[a], ...c[b], ...c[d], ...c[a], ...c[d], ...c[e]);
  };
  quad(0, 1, 2, 3); quad(7, 6, 5, 4);
  quad(0, 4, 5, 1); quad(1, 5, 6, 2); quad(2, 6, 7, 3); quad(3, 7, 4, 0);
  return fromTris(v);
}

export interface Edge { x: number; y: number; z0: number; z1: number; t: number; }

/** A tapered slab (wings, fins, plates): a root edge and a tip edge, each with
 *  its own chord (z range) and thickness. `axis` is the thickness direction:
 *  "y" for wings, "x" for upright fins. */
export function slab(a: Edge, b: Edge, axis: "x" | "y" = "y"): THREE.BufferGeometry {
  const o = (e: Edge, s: number, z: number): V3 =>
    axis === "y" ? [e.x, e.y + (s * e.t) / 2, z] : [e.x + (s * e.t) / 2, e.y, z];
  return hexa([
    o(a, -1, a.z0), o(a, -1, a.z1), o(b, -1, b.z1), o(b, -1, b.z0),
    o(a, 1, a.z0), o(a, 1, a.z1), o(b, 1, b.z1), o(b, 1, b.z0),
  ]);
}

/** Point along a wing between its root and tip edges. */
export function edgeAt(a: Edge, b: Edge, u: number): Edge {
  const l = (p: number, q: number) => p + (q - p) * u;
  return { x: l(a.x, b.x), y: l(a.y, b.y), z0: l(a.z0, b.z0), z1: l(a.z1, b.z1), t: l(a.t, b.t) };
}

/** Skin a body through cross-sections along z. Each section is a closed loop
 *  of [x, y] points (same count in every section). */
export function loft(sections: { z: number; pts: [number, number][] }[]): THREE.BufferGeometry {
  const v: number[] = [];
  const n = sections[0].pts.length;
  for (let s = 0; s < sections.length - 1; s++) {
    const A = sections[s], B = sections[s + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a0: V3 = [A.pts[i][0], A.pts[i][1], A.z], a1: V3 = [A.pts[j][0], A.pts[j][1], A.z];
      const b0: V3 = [B.pts[i][0], B.pts[i][1], B.z], b1: V3 = [B.pts[j][0], B.pts[j][1], B.z];
      v.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
    }
  }
  // caps (fans)
  for (const [S, flip] of [[sections[0], false], [sections[sections.length - 1], true]] as const) {
    let cx = 0, cy = 0;
    for (const p of S.pts) { cx += p[0] / n; cy += p[1] / n; }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a: V3 = [S.pts[i][0], S.pts[i][1], S.z], b: V3 = [S.pts[j][0], S.pts[j][1], S.z];
      if (flip) v.push(cx, cy, S.z, ...a, ...b); else v.push(cx, cy, S.z, ...b, ...a);
    }
  }
  return fromTris(v);
}

/** Hex-ish fuselage cross-section: half-width w, height up h, depth down b. */
export function hexSection(w: number, h: number, b: number, cy = 0): [number, number][] {
  return [[0, cy + h], [w, cy + h * 0.38], [w, cy - b * 0.42], [0, cy - b], [-w, cy - b * 0.42], [-w, cy + h * 0.38]];
}

/** A cylinder lying along z (three's stand upright). */
export function tubeZ(r0: number, r1: number, len: number, seg = 8): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r0, r1, len, seg, 1, false);
  g.rotateX(Math.PI / 2);
  return g;
}

/** A lumpy rock: an icosphere pushed around by layered sine noise. */
export function rock(seed: number, detail = 1): THREE.BufferGeometry {
  const r = mulberry(seed);
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.getAttribute("position");
  const ph = [r() * 9, r() * 9, r() * 9, r() * 9, r() * 9, r() * 9];
  const sq: V3 = [0.75 + r() * 0.5, 0.7 + r() * 0.45, 0.75 + r() * 0.5];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const n =
      Math.sin(v.x * 2.3 + ph[0]) * Math.cos(v.y * 2.9 + ph[1]) * 0.22 +
      Math.sin(v.y * 4.7 + ph[2]) * Math.sin(v.z * 4.1 + ph[3]) * 0.13 +
      Math.sin(v.z * 8.3 + ph[4]) * Math.sin(v.x * 7.7 + ph[5]) * 0.06;
    v.multiplyScalar(1 + n);
    pos.setXYZ(i, v.x * sq[0], v.y * sq[1], v.z * sq[2]);
  }
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute("uv");
  flat.computeVertexNormals();
  // per-face tone: some faces dustier than others
  const cnt = flat.getAttribute("position").count;
  const c = new Float32Array(cnt * 3);
  for (let f = 0; f < cnt / 3; f++) {
    const t = 0.72 + r() * 0.5;
    const warm = r() * 0.08;
    for (let k = 0; k < 3; k++) {
      c[(f * 3 + k) * 3] = (0.2 + warm) * t; c[(f * 3 + k) * 3 + 1] = 0.185 * t; c[(f * 3 + k) * 3 + 2] = (0.18 - warm * 0.5) * t;
    }
  }
  flat.setAttribute("aCol", new THREE.BufferAttribute(c, 3));
  flat.computeBoundingSphere();
  return flat;
}
