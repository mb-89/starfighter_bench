// ─────────────────────────────────────────────────────────────────────────────
// sculpt.ts — the modelling kit. Every ship in the game is built here, in code.
//
// A Sculpt collects closed, faceted solids — lofted sections, bevelled plates,
// lathed barrels, boxes — and hands back ONE BufferGeometry, so a whole model is
// one lit mesh plus one glow mesh however many pieces it took to describe.
//
// AUTHORING SPACE is the sim's: x = right, y = up, z = toward the nose (the same
// frame hardpoints.ts and frigate-layout.ts are written in), so a model is built
// around the very numbers the sim shoots from. The kit flips z on the way out
// (a rail point (x, y, z) is drawn at (x, y, −z)) and winds every solid outward
// by its signed volume, so mirrors and that flip never turn a piece inside out.
//
// Every face carries three things besides its position:
//   colour    sRGB hex → linear vertex colour, with an optional per-face shade
//             jitter (the panel-to-panel variation that makes plating read)
//   part      which rigid bone moves it (rig.ts) — barrels, flaps, shutters
//   channel   which light channel drives it (live.ts) — engines, heat, lamps
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];

/**
 * A choice made per face by where the face sits in its solid: `ring` counts along
 * the loft (−1 = the start cap, the last ring's index = the end cap), `seg` around
 * it. Used for colours (sRGB hex) and for light channels; undefined = the current one.
 */
export type Tint = (ring: number, seg: number) => number | undefined;

export interface LoftOptions {
  /** Which ends to close (default "both"). An open end is still counted when the solid is wound. */
  caps?: "both" | "start" | "end" | "none";
  tint?: Tint;
  /** Light channel per face (a nozzle whose inside glows while its outside does not). */
  light?: Tint;
  /** Brightness per ring, blended smoothly along the loft (a flame fading out toward its tip). */
  fade?: readonly number[];
}

export interface PlateOptions {
  /** Width of the chamfer around the top face (default 0 = square edges). */
  bevel?: number;
  /**
   * "chamfer" (default): flat underside at 0, bevelled top at `thickness` — armour laid on a surface.
   * "block": both faces bevelled, 0 … `thickness` — a free-standing chamfered slab.
   * "knife": centred on 0, both faces bevelled all the way to a sharp edge — wings and fins.
   */
  edge?: "chamfer" | "block" | "knife";
  /** The thickness axis. "y": outline is (x, z). "x": outline is (z, y). "z": outline is (x, y). Default "y". */
  axis?: "x" | "y" | "z";
  tint?: Tint;
}

export interface Frame {
  at?: P3;
  /** Euler angles (x, y, z) in radians, applied in XYZ order, in authoring space. */
  rot?: P3;
  scale?: P3 | number;
}

const color = new THREE.Color();
const point = new THREE.Vector3();
const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const vecA = new THREE.Vector3();
const vecB = new THREE.Vector3();

/** Deterministic 0..1 from an integer (the per-face shade jitter must not change between builds). */
function hash(n: number): number {
  let t = (n + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ── section helpers (pure) ──────────────────────────────────────────────────

/** A regular n-gon in the (x, y) plane; `phase` 0.5 puts a flat on top instead of a corner. */
export function ngon(sides: number, rx: number, ry = rx, phase = 0): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((i + phase) / sides) * Math.PI * 2;
    out.push([Math.sin(a) * rx, Math.cos(a) * ry]);
  }
  return out;
}

/** A rectangle with its corners cut by `cut`: the eight-sided section most hulls are lofted from. */
export function slab(halfW: number, halfH: number, cut: number): P2[] {
  const c = Math.min(cut, halfW * 0.98, halfH * 0.98);
  return [
    [-halfW + c, halfH], [halfW - c, halfH], [halfW, halfH - c], [halfW, -halfH + c],
    [halfW - c, -halfH], [-halfW + c, -halfH], [-halfW, -halfH + c], [-halfW, halfH - c],
  ];
}

/** Stand a 2D section up at station `z`: scaled, then offset. */
export function ring(z: number, section: readonly P2[], sx = 1, sy = sx, ox = 0, oy = 0): P3[] {
  return section.map(([x, y]) => [x * sx + ox, y * sy + oy, z] as P3);
}

/** Twice the area of a closed outline: positive when it runs counter-clockwise. */
function signedArea(outline: readonly P2[]): number {
  let area = 0;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area;
}

/** Move a closed outline's edges inward by `d` (mitred corners). */
export function inset(outline: readonly P2[], d: number): P2[] {
  const n = outline.length;
  const sign = signedArea(outline) > 0 ? 1 : -1; // counter-clockwise outlines have their inside on the left
  const out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const p = outline[(i + n - 1) % n], c = outline[i], q = outline[(i + 1) % n];
    let ax = c[0] - p[0], ay = c[1] - p[1], bx = q[0] - c[0], by = q[1] - c[1];
    const al = Math.hypot(ax, ay) || 1, bl = Math.hypot(bx, by) || 1;
    ax /= al; ay /= al; bx /= bl; by /= bl;
    // inward normals of the two edges that meet here
    const n0x = -ay * sign, n0y = ax * sign, n1x = -by * sign, n1y = bx * sign;
    const k = Math.min(3, 1 / Math.max(0.05, 1 + n0x * n1x + n0y * n1y)) * d;
    out.push([c[0] + (n0x + n1x) * k, c[1] + (n0y + n1y) * k]);
  }
  return out;
}

// ── the sculpt ──────────────────────────────────────────────────────────────

export class Sculpt {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly parts: number[] = [];
  private readonly channels: number[] = [];
  private readonly stack: THREE.Matrix4[] = [new THREE.Matrix4().makeScale(1, 1, -1)];

  private hex = 0xffffff;
  private vary = 0;
  private gain = 1;
  private partIndex = 0;
  private channelIndex = 0;
  private faceKey = 1;

  // the solid being assembled: local triangles, a colour and a jitter key per triangle
  private tris: number[] = [];
  private triHex: number[] = [];
  private triKey: number[] = [];
  private triFade: number[] = []; // brightness per corner
  private triLight: number[] = [];
  private ghost: number[] = []; // triangles that close an open end: counted for winding, never drawn

  /** Colour for what follows: sRGB hex, ± shade jitter per face, and an HDR multiplier for glows. */
  paint(hex: number, vary = 0, gain = 1): this {
    this.hex = hex;
    this.vary = vary;
    this.gain = gain;
    return this;
  }

  /** Which rigid part (bone index) moves what follows. 0 = the body. */
  part(index: number): this {
    this.partIndex = index;
    return this;
  }

  /** Which light channel drives what follows. 0 = steady. */
  channel(index: number): this {
    this.channelIndex = index;
    return this;
  }

  /** Build inside a local frame. */
  frame(f: Frame, build: () => void): this {
    const m = new THREE.Matrix4();
    const s = f.scale ?? 1;
    euler.set(f.rot?.[0] ?? 0, f.rot?.[1] ?? 0, f.rot?.[2] ?? 0, "XYZ");
    m.compose(
      vecA.set(f.at?.[0] ?? 0, f.at?.[1] ?? 0, f.at?.[2] ?? 0),
      quat.setFromEuler(euler),
      typeof s === "number" ? vecB.set(s, s, s) : vecB.set(s[0], s[1], s[2]),
    );
    this.stack.push(new THREE.Matrix4().multiplyMatrices(this.top(), m));
    build();
    this.stack.pop();
    return this;
  }

  /** Build once as written (side +1) and once mirrored across x (side −1). */
  mirror(build: (side: 1 | -1) => void): this {
    build(1);
    this.stack.push(new THREE.Matrix4().multiplyMatrices(this.top(), new THREE.Matrix4().makeScale(-1, 1, 1)));
    build(-1);
    this.stack.pop();
    return this;
  }

  /** Skin a row of rings (closed loops with the same point count) into a solid. */
  loft(rings: readonly (readonly P3[])[], o: LoftOptions = {}): this {
    const caps = o.caps ?? "both";
    const n = rings[0].length;
    const last = rings.length - 1;
    for (let i = 0; i < last; i++) {
      const a = rings[i], b = rings[i + 1];
      const fa = o.fade?.[i] ?? 1, fb = o.fade?.[i + 1] ?? 1;
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        this.quad(a[j], a[k], b[k], b[j], o.tint?.(i, j), fa, fb, o.light?.(i, j));
      }
    }
    this.fan(rings[0], true, caps === "both" || caps === "start", o.tint?.(-1, 0), o.fade?.[0] ?? 1, o.light?.(-1, 0));
    this.fan(rings[last], false, caps === "both" || caps === "end", o.tint?.(last, 0), o.fade?.[last] ?? 1, o.light?.(last, 0));
    return this.commit();
  }

  /** Extrude a 2D outline (any simple polygon) into a plate with bevelled edges. */
  plate(outline: readonly P2[], thickness: number, o: PlateOptions = {}): this {
    const bevel = o.bevel ?? 0;
    const axis = o.axis ?? "y";
    const lift = (pts: readonly P2[], w: number): P3[] =>
      pts.map(([u, v]) => (axis === "y" ? [u, w, v] : axis === "x" ? [w, v, u] : [u, v, w]) as P3);
    const small = bevel > 0 ? inset(outline, bevel) : outline;
    const rings: P3[][] =
      bevel <= 0
        ? [lift(outline, 0), lift(outline, thickness)]
        : o.edge === "knife"
          ? [lift(small, -thickness / 2), lift(outline, 0), lift(small, thickness / 2)]
          : o.edge === "block"
            ? [lift(small, 0), lift(outline, bevel), lift(outline, thickness - bevel), lift(small, thickness)]
            : [lift(outline, 0), lift(outline, thickness - bevel), lift(small, thickness)];
    const n = outline.length;
    for (let i = 0; i < rings.length - 1; i++) {
      const a = rings[i], b = rings[i + 1];
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        this.quad(a[j], a[k], b[k], b[j], o.tint?.(i, j));
      }
    }
    // the two faces: a real triangulation, so notched and swept outlines work
    const contour = outline.map(([u, v]) => new THREE.Vector2(u, v));
    const faces = THREE.ShapeUtils.triangulateShape(contour, []);
    const turn = Math.sign(signedArea(outline));
    const bottom = rings[0], top = rings[rings.length - 1];
    const keyBottom = this.faceKey++, keyTop = this.faceKey++;
    for (const [a, b0, c0] of faces) {
      // the triangulator picks its own winding: make each face turn the way the outline does
      const same = Math.sign(signedArea([outline[a], outline[b0], outline[c0]])) === turn;
      const b = same ? b0 : c0, c = same ? c0 : b0;
      this.tri(bottom[a], bottom[c], bottom[b], o.tint?.(-1, 0), keyBottom);
      this.tri(top[a], top[b], top[c], o.tint?.(rings.length - 1, 0), keyTop);
    }
    return this.commit();
  }

  /** A box centred on `c`; `bevel` chamfers the edges around its top and bottom faces. */
  box(c: P3, size: P3, bevel = 0, tint?: Tint): this {
    const hx = size[0] / 2, hz = size[2] / 2;
    const outline: P2[] = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
    return this.frame({ at: [c[0], c[1] - size[1] / 2, c[2]] }, () => {
      this.plate(outline, size[1], { bevel, edge: "block", tint });
    });
  }

  /**
   * Turn a profile around the axis a → b. `profile` is a list of [t, radius] with t
   * measured along the axis (0 = a, 1 = b; it may overshoot). Barrels, nozzles, spikes.
   */
  lathe(a: P3, b: P3, profile: readonly P2[], sides: number, o: LoftOptions & { squash?: number; phase?: number } = {}): this {
    const axis = vecA.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const length = axis.length() || 1;
    axis.divideScalar(length);
    // any stable pair of perpendiculars: "up" unless the axis is vertical
    const side = vecB.set(0, 1, 0);
    if (Math.abs(axis.y) > 0.95) side.set(1, 0, 0);
    const ux = new THREE.Vector3().crossVectors(side, axis).normalize();
    const uy = new THREE.Vector3().crossVectors(axis, ux).normalize();
    const squash = o.squash ?? 1;
    const section = ngon(sides, 1, 1, o.phase ?? 0.5);
    const rings = profile.map(([t, r]) =>
      section.map(([sx, sy]) => [
        a[0] + axis.x * t * length + (ux.x * sx + uy.x * sy * squash) * r,
        a[1] + axis.y * t * length + (ux.y * sx + uy.y * sy * squash) * r,
        a[2] + axis.z * t * length + (ux.z * sx + uy.z * sy * squash) * r,
      ] as P3),
    );
    return this.loft(rings, o);
  }

  /** A faceted ball (an icosahedron, subdivided `detail` times). */
  ball(c: P3, radius: number, detail = 0, squash: P3 = [1, 1, 1]): this {
    const geo = new THREE.IcosahedronGeometry(radius, detail);
    const p = geo.getAttribute("position");
    const v = (i: number): P3 => [c[0] + p.getX(i) * squash[0], c[1] + p.getY(i) * squash[1], c[2] + p.getZ(i) * squash[2]];
    for (let i = 0; i < p.count; i += 3) this.tri(v(i), v(i + 1), v(i + 2), undefined, this.faceKey++);
    geo.dispose();
    return this.commit();
  }

  /** How many triangles so far (model budgets). */
  get triangles(): number {
    return this.positions.length / 9;
  }

  /** The finished geometry. `skinned` adds the bone attributes rig.ts needs. */
  build(skinned = false): THREE.BufferGeometry {
    const count = this.positions.length / 3;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute("channel", new THREE.Uint8BufferAttribute(this.channels, 1));
    if (skinned) {
      const index = new Uint8Array(count * 4);
      const weight = new Uint8Array(count * 4);
      for (let i = 0; i < count; i++) {
        index[i * 4] = this.parts[i];
        weight[i * 4] = 255;
      }
      geo.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(index, 4));
      geo.setAttribute("skinWeight", new THREE.Uint8BufferAttribute(weight, 4, true));
    }
    geo.computeBoundingSphere();
    return geo;
  }

  // ── internals ─────────────────────────────────────────────────────────────

  private top(): THREE.Matrix4 {
    return this.stack[this.stack.length - 1];
  }

  private tri(
    a: P3, b: P3, c: P3, hex: number | undefined, key: number,
    drawn = true, fa = 1, fb = 1, fc = 1, light: number | undefined = undefined,
  ) {
    const into = drawn ? this.tris : this.ghost;
    into.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    if (drawn) {
      this.triHex.push(hex ?? this.hex);
      this.triKey.push(key);
      this.triFade.push(fa, fb, fc);
      this.triLight.push(light ?? this.channelIndex);
    }
  }

  /** a → b runs along one ring (brightness `fa`), d ← c along the next (`fb`). */
  private quad(a: P3, b: P3, c: P3, d: P3, hex: number | undefined, fa = 1, fb = 1, light: number | undefined = undefined) {
    const key = this.faceKey++;
    this.tri(a, b, c, hex, key, true, fa, fa, fb, light);
    this.tri(a, c, d, hex, key, true, fa, fb, fb, light);
  }

  /** Close a ring with a fan around its centre. `start` faces back along the loft. */
  private fan(loop: readonly P3[], start: boolean, drawn: boolean, hex: number | undefined, fade = 1, light: number | undefined = undefined) {
    const n = loop.length;
    let cx = 0, cy = 0, cz = 0;
    for (const p of loop) { cx += p[0]; cy += p[1]; cz += p[2]; }
    const c: P3 = [cx / n, cy / n, cz / n];
    const key = this.faceKey++;
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      if (start) this.tri(c, loop[k], loop[j], hex, key, drawn, fade, fade, fade, light);
      else this.tri(c, loop[j], loop[k], hex, key, drawn, fade, fade, fade, light);
    }
  }

  /** Transform the pending solid, wind it outward, and add it to the model. */
  private commit(): this {
    const m = this.top();
    const t = this.tris;
    const moved = (src: number[]) => {
      for (let i = 0; i < src.length; i += 3) {
        point.set(src[i], src[i + 1], src[i + 2]).applyMatrix4(m);
        src[i] = point.x; src[i + 1] = point.y; src[i + 2] = point.z;
      }
    };
    moved(t);
    moved(this.ghost);
    // signed volume of the closed solid (drawn faces + the ghosts that close open ends)
    let volume = 0;
    const add = (s: number[]) => {
      for (let i = 0; i < s.length; i += 9) {
        volume += s[i] * (s[i + 4] * s[i + 8] - s[i + 5] * s[i + 7])
          - s[i + 1] * (s[i + 3] * s[i + 8] - s[i + 5] * s[i + 6])
          + s[i + 2] * (s[i + 3] * s[i + 7] - s[i + 4] * s[i + 6]);
      }
    };
    add(t);
    add(this.ghost);
    const flip = volume < 0;
    for (let i = 0, f = 0; i < t.length; i += 9, f++) {
      // skip slivers (rings pinched to a point leave zero-area faces behind)
      const ux = t[i + 3] - t[i], uy = t[i + 4] - t[i + 1], uz = t[i + 5] - t[i + 2];
      const vx = t[i + 6] - t[i], vy = t[i + 7] - t[i + 1], vz = t[i + 8] - t[i + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * nx + ny * ny + nz * nz < 1e-14) continue;
      const shade = 1 + this.vary * (hash(this.triKey[f]) * 2 - 1);
      color.setHex(this.triHex[f]).multiplyScalar(shade * this.gain);
      for (let corner = 0; corner < 3; corner++) {
        const c = flip ? (3 - corner) % 3 : corner; // a flipped face is drawn a, c, b
        const o = c * 3;
        const fade = this.triFade[f * 3 + c];
        this.positions.push(t[i + o], t[i + o + 1], t[i + o + 2]);
        this.colors.push(color.r * fade, color.g * fade, color.b * fade);
        this.parts.push(this.partIndex);
        this.channels.push(this.triLight[f]);
      }
    }
    this.tris = [];
    this.triHex = [];
    this.triKey = [];
    this.triFade = [];
    this.triLight = [];
    this.ghost = [];
    return this;
  }
}

/** Join finished geometries that share a material into one draw call. */
export function fuse(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}
