// imported.ts — a ship made in the CAD workbench (../cad-workbench), loaded from
// the mesh file it exports (format "cad-workbench/mesh", v1). public/ships/index.json
// lists the designs; it is checked every few seconds, so a new export of the one you
// fly swaps it in while you fly.
//
// The file carries, per part: triangles (base64), which finish each triangle
// has, its parent, and its motions (turn / slide / stretch, each driven by a
// pose 0…1, optionally over a `range` of it). The model's modes (battle, warp,
// …) are pose targets played in steps. Here the game picks where along
// battle → warp the ship is (the switchover round a warp), and the
// steps run in their order: the guns go in before the wings fold, and come out
// after the wings are out. Boosting changes nothing but the afterburners.

import { sample, skin } from "../../render/skin.ts";
import * as THREE from "three";
import { wearU } from "../../forge/material.ts";
import { hullMaterial, type HullU } from "../fleet/hull.ts";
import { createFlames, type Exhaust } from "./flames.ts";
import { createThrusters, type Push } from "./thrusters.ts";

export type Pose = Record<string, number>;

interface Motion {
  pose: string;
  range?: [number, number];
  rotate?: { axis: number[]; pivot?: number[]; from?: number; to?: number };
  move?: number[];
  scale?: { pivot?: number[]; from?: number[]; to?: number[] };
}
interface PartFile {
  id: string;
  label: string;
  parent: string | null;
  motions: Motion[];
  glow: { pose: string; finish: string; range?: [number, number] } | null;
  position: string;
  normal: string;
  index: string;
  groups: { start: number; count: number; finish: string }[];
}
interface Mode { id: string; label: string; pose?: Pose; steps?: Pose[] }
export interface MeshFile {
  format: string;
  v: number;
  model: string;
  name: string;
  at: number;
  poses: { id: string; def: number }[];
  modes: Mode[];
  palette: Record<string, { h: number; s: number; l: number }> | null;
  exhausts?: Exhaust[];
  parts: PartFile[];
}

export interface Placing {
  /** 0 = battle … 1 = warp. The warp mode's steps play in order (backward on the way out). */
  warp: number;
  /** The iris in battle (the game opens it with the drives' energy); the warp opens it fully. */
  iris: number;
  /** The drives: time (s), throttle, afterburner, energy (0…1; below 1/3 small thrusters go out). */
  t: number; throttle: number; burn: number; energy: number;
  /** Where the exhaust trail goes, in the world (straight back = (0, 0, 1)). */
  wake?: [number, number, number];
  /** Single poses on top (aim, heat, …). */
  extra?: Pose;
  /** The acceleration the thrusters give it (none: they are off). */
  push?: Push;
  /** A hit (flash 0…1), and how worn down the hull is (soot and embers, 0…1). */
  flash?: number; hurt?: number;
}

export interface ShipModel {
  aimMax: number; // how far its guns turn (radians)
  swings: boolean; // its guns can swing round to shoot over its tail (poses back, backX, backY)
  root: THREE.Group;
  name: string;
  at: number;
  length: number; // metres, nose to tail
  triangles: number;
  /** Pose the ship and light its drives. */
  place(s: Placing): void;
  /** The skin round it (render/skin.ts), wide enough for all of these poses. */
  skin(poses: Pose[]): THREE.BufferGeometry;
  /** Every triangle, three corners each, in this pose (metres; no flames): for its silhouette. */
  flat(q: Pose): Float32Array;
  dispose(): void;
}

// finish → metalness, roughness, glow (0 none; over 1.2: it glows in its own colour)
const FINISH: Record<string, [number, number, number]> = {
  paint: [0.12, 0.56, 0], plate: [0.12, 0.52, 0], stripe: [0.1, 0.5, 0], metal: [0.82, 0.4, 0], dark: [0.6, 0.85, 0],
  glass: [0.9, 0.06, 0], glow: [0, 1, 1.3], hot: [0, 1, 1.3], heat: [0.75, 0.45, 1.4], barrel: [0.82, 0.4, 1.5], ready: [0, 1, 1.3], port: [0, 1, 1.3], charge: [0, 1, 1.3], shield: [0, 1, 1.3],
};
const FAR = 1e4;

/** Triangles on their own, each corner with its distance to the triangle's real edges (a crease of
 *  the solid, not a seam the mesher left): the hull shader wears the paint off exactly there. */
function geometry(p: PartFile, palette: MeshFile["palette"]): THREE.BufferGeometry {
  const P = new Float32Array(bytes(p.position)), I = new Uint32Array(bytes(p.index)), n = I.length, T = n / 3;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), surf = new Float32Array(n * 4), edge = new Float32Array(n * 3).fill(FAR);
  const ids = new Map<string, number>(), w = new Uint32Array(P.length / 3);
  for (let i = 0; i < w.length; i++) { const k = `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`; let v = ids.get(k); if (v === undefined) ids.set(k, (v = ids.size)); w[i] = v; }
  const c = new THREE.Color();
  for (const g of p.groups) {
    const h = palette?.[g.finish] ?? { h: 0, s: 0, l: 0.6 }, f = FINISH[g.finish] ?? [0.2, 0.6, 0];
    c.setHSL(h.h, h.s, h.l); // sRGB → linear by three
    // a barrel's colour is not its paint but how hot it gets: most at its root, less towards the muzzle
    const hot = g.finish === "barrel"; let z0 = Infinity, z1 = -Infinity;
    if (hot) for (let i = g.start; i < g.start + g.count; i++) { const z = P[I[i] * 3 + 2]; z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let i = g.start; i < g.start + g.count; i++) { if (hot) c.setScalar(0.4 + (0.6 * (P[I[i] * 3 + 2] - z0)) / (z1 - z0 || 1)); col.set([c.r, c.g, c.b], i * 3); surf.set([0, ...f], i * 4); }
  }
  const N = ids.size, sides = new Map<number, number[]>(), area = new Float32Array(T), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  const len = new Float32Array(n), key = (t: number, e: number) => { const x = w[I[t * 3 + e]], y = w[I[t * 3 + ((e + 1) % 3)]]; return x < y ? x * N + y : y * N + x; };
  for (let t = 0; t < T; t++) {
    [A, B, C].forEach((q, k) => { q.fromArray(P, I[t * 3 + k] * 3); q.toArray(pos, (t * 3 + k) * 3); });
    u.subVectors(B, A); v.subVectors(C, A); u.cross(v); area[t] = u.length() || 1e-9; u.divideScalar(area[t]);
    for (let k = 0; k < 3; k++) u.toArray(nor, (t * 3 + k) * 3);
    len[t * 3] = A.distanceTo(B); len[t * 3 + 1] = B.distanceTo(C); len[t * 3 + 2] = C.distanceTo(A);
    for (let e = 0; e < 3; e++) { const k = key(t, e), l = sides.get(k); if (l) l.push(t); else sides.set(k, [t]); }
  }
  const dot = (a: number, b: number) => nor[a * 9] * nor[b * 9] + nor[a * 9 + 1] * nor[b * 9 + 1] + nor[a * 9 + 2] * nor[b * 9 + 2];
  for (let t = 0; t < T; t++) for (let e = 0; e < 3; e++) {
    const o = sides.get(key(t, e))!;
    if (o.length > 1 && !o.every((x) => x === t || dot(x, t) < 0.88)) continue; // flat on into the next one
    for (let k = 0; k < 3; k++) edge[(t * 3 + k) * 3 + e] = k === (e + 2) % 3 ? area[t] / (len[t * 3 + e] || 1e-9) : 0;
  }
  // curved plates: a corner's normal is the mean of the faces round it that bend less than 32°
  // away (weighted by area, so big flat plates stay flat); sharper creases stay sharp
  const at: number[][] = Array.from({ length: N }, () => []);
  for (let i = 0; i < n; i++) at[w[I[i]]].push((i / 3) | 0);
  const soft = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = (i / 3) | 0; u.set(0, 0, 0);
    for (const x of at[w[I[i]]]) if (x === t || dot(x, t) > 0.848) u.addScaledVector(v.fromArray(nor, x * 9), area[x]);
    u.normalize().toArray(soft, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(soft, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("surf", new THREE.BufferAttribute(surf, 4)); g.setAttribute("edge3", new THREE.BufferAttribute(edge, 3));
  g.computeBoundingSphere();
  return g;
}

const bytes = (b64: string) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const along = (m: { pose: string; range?: [number, number] }, q: Pose) => { const [a, b] = m.range ?? [0, 1]; return clamp01(((q[m.pose] ?? 0) - a) / (b - a || 1)); };

/** A part's own transform for these pose values (its parent's comes on top). Same maths as the workbench. */
function motionMatrix(motions: Motion[], q: Pose, out: THREE.Matrix4) {
  out.identity();
  const X = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4();
  for (const m of motions) {
    const t = along(m, q);
    if (m.rotate) {
      const p = m.rotate.pivot ?? [0, 0, 0], ang = (m.rotate.from ?? 0) + ((m.rotate.to ?? 0) - (m.rotate.from ?? 0)) * t;
      X.makeTranslation(p[0], p[1], p[2]).multiply(A.makeRotationAxis(new THREE.Vector3(...m.rotate.axis).normalize(), ang)).multiply(B.makeTranslation(-p[0], -p[1], -p[2]));
    } else if (m.move) X.makeTranslation(m.move[0] * t, m.move[1] * t, m.move[2] * t);
    else if (m.scale) {
      const p = m.scale.pivot ?? [0, 0, 0], f = m.scale.from ?? [1, 1, 1], to = m.scale.to ?? [1, 1, 1];
      X.makeTranslation(p[0], p[1], p[2]).multiply(A.makeScale(f[0] + (to[0] - f[0]) * t, f[1] + (to[1] - f[1]) * t, f[2] + (to[2] - f[2]) * t)).multiply(B.makeTranslation(-p[0], -p[1], -p[2]));
    } else continue;
    out.premultiply(X);
  }
  return out;
}

/** Play a mode's steps from `pose` (in place), `k` of the way (0…1). Each step starts when the one
 *  before is `1 − overlap` done, so a long sequence still flows (overlap 0: strictly one after another). */
function playSteps(pose: Pose, mode: Mode | undefined, k: number, overlap = 0) {
  if (!mode) return;
  const steps = mode.steps ?? (mode.pose ? [mode.pose] : []);
  const d = 1 / (1 + (steps.length - 1) * (1 - overlap)); // one step's share of k
  steps.forEach((st, j) => {
    const t = clamp01((k - j * d * (1 - overlap)) / d), e = t * t * (3 - 2 * t);
    for (const [id, to] of Object.entries(st)) pose[id] = (pose[id] ?? 0) + (to - (pose[id] ?? 0)) * e;
  });
}

export async function loadShip(url: string): Promise<MeshFile> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const j = (await r.json()) as MeshFile;
  if (j.format !== "cad-workbench/mesh") throw new Error(`${url}: not a workbench mesh file`);
  return j;
}

/** How far its guns turn to each side (radians): one joint about the upright axis, or two crossed ones that share it. */
function aimMax(file: MeshFile) {
  const gun = file.parts.filter((p) => /^gun\.TR/.test(p.id)).flatMap((p) => p.motions.filter((m) => m.pose === "aimX" && m.rotate)).map((m) => Math.abs((m.rotate!.to ?? 0) - (m.rotate!.from ?? 0)) / 2);
  return Math.hypot(...gun) || 0.17;
}

export function buildShip(file: MeshFile): ShipModel {
  const swings = file.poses.some((p) => p.id === "back");
  const root = new THREE.Group();
  const mats: { u: HullU; m: THREE.Material; glow: PartFile["glow"] }[] = [];
  const mat = (glow: PartFile["glow"]) => { const m = hullMaterial({ panel: 1.5, edge: 0.05, grime: 0.5, relief: 0.35, seed: 3, smooth: true }); m.side = THREE.DoubleSide; mats.push({ u: m.u, m, glow }); return m; };
  const shared = mat(null);
  const groups = new Map<string, THREE.Group>();
  const geos: THREE.BufferGeometry[] = [];
  let triangles = 0, zMin = Infinity, zMax = -Infinity;
  for (const p of file.parts) {
    const geo = geometry(p, file.palette);
    geo.computeBoundingBox();
    zMin = Math.min(zMin, geo.boundingBox!.min.z); zMax = Math.max(zMax, geo.boundingBox!.max.z);
    geos.push(geo);
    triangles += geo.getAttribute("position").count / 3;
    const g = new THREE.Group();
    g.name = p.id;
    g.matrixAutoUpdate = false;
    const mesh = new THREE.Mesh(geo, p.glow ? mat(p.glow) : shared); // what glows with a pose has its own glow level
    const size = geo.boundingSphere!.radius;
    mesh.castShadow = size > 1.6; mesh.receiveShadow = true; // small lids and blades throw no shadow anyone would see
    g.add(mesh);
    groups.set(p.id, g);
  }
  for (const p of file.parts) (groups.get(p.parent ?? "") ?? root).add(groups.get(p.id)!);
  const flames = createFlames(file.exhausts ?? []);
  root.add(flames.root);
  flames.follow((id) => groups.get(id)); // wing-tip trails ride on their flaps

  const thrusters = createThrusters(file.parts.map((p, i) => [p.id === "hull", geos[i]]), zMin, zMax);
  root.add(thrusters.root);

  const defs: Pose = Object.fromEntries(file.poses.map((p) => [p.id, p.def]));
  const mode = (id: string) => file.modes.find((m) => m.id === id);
  const M = new THREE.Matrix4();
  /** Where each part is in this pose. */
  const placed = (q: Pose, each: (m: THREE.Matrix4, i: number) => void) => {
    const mv = new THREE.Matrix4(), to = new Map<string, THREE.Matrix4>();
    for (const [i, p] of file.parts.entries()) { // (a parent comes before its parts)
      const m = motionMatrix(p.motions, { ...defs, ...q }, mv).clone(), up = to.get(p.parent ?? ""); if (up) m.premultiply(up);
      to.set(p.id, m); each(m, i);
    }
  };
  return {
    root, name: file.name, at: file.at, aimMax: aimMax(file), swings, triangles, length: zMax - zMin,
    place(s) {
      const q: Pose = { ...defs };
      playSteps(q, mode("battle"), 1);
      q.iris = s.iris;
      playSteps(q, mode("warp"), s.warp, 0.3);
      Object.assign(q, s.extra ?? {});
      flames.update({ t: s.t, throttle: s.throttle, burn: s.burn, energy: s.energy, wake: s.wake, open: (id) => q[id] ?? 0 });
      thrusters.update(s.push, s.t);
      for (const p of file.parts) groups.get(p.id)!.matrix.copy(motionMatrix(p.motions, q, M));
      const scale = wearU.uWear.value * 2;
      for (const { u, glow } of mats) {
        u.uGlow.value = !glow ? 1 : glow.finish === "barrel" ? 1.15 * along(glow, q) : (glow.finish === "heat" ? 0 : 0.03) + 1.1 * along(glow, q) ** 1.5;
        u.uEdge.value = 0.055 * scale + 0.001; u.uGrime.value = wearU.uDirt.value; u.uPanel.value = wearU.uPanel.value * 0.62; u.uSeed.value = wearU.uSeed.value;
        u.uFlash.value = s.flash ?? 0; u.uBurn.value = s.hurt ?? 0; u.uTime.value = s.t;
      }
      root.updateMatrixWorld(true);
    },
    skin(all) {
      const points: number[] = [];
      for (const q of all) placed(q, (m, i) => sample(geos[i].getAttribute("position").array, m, points));
      return skin(points);
    },
    flat(q) {
      const out = new Float32Array(triangles * 9); let at = 0;
      placed(q, (m, i) => { const p = geos[i].getAttribute("position").clone().applyMatrix4(m); out.set(p.array, at); at += p.array.length; });
      return out;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const q of mats) q.m.dispose();
      flames.dispose(); thrusters.dispose();
    },
  };
}
