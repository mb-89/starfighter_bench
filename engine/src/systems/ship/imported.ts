// imported.ts — a ship made in the CAD workbench (../cad-workbench), loaded from
// the mesh file it exports (format "cad-workbench/mesh", v1). The game always
// flies the latest one: public/ships/index.json names it, and is checked every
// few seconds, so a new export swaps the ship in while you fly.
//
// The file carries, per part: triangles (base64), which finish each triangle
// has, its parent, and its motions (turn / slide / stretch, each driven by a
// pose 0…1, optionally over a `range` of it). The model's modes (battle, warp,
// …) are pose targets played in steps. Here the game picks where along
// battle → warp the ship is (the switchover round a warp), and the
// steps run in their order: the guns go in before the wings fold, and come out
// after the wings are out. Boosting changes nothing but the afterburners.

import * as THREE from "three";
import { forgeMaterial } from "../../forge/material.ts";
import { createFlames, type Exhaust } from "./flames.ts";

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
}

export interface ShipModel {
  root: THREE.Group;
  name: string;
  at: number;
  length: number; // metres, nose to tail
  triangles: number;
  /** Pose the ship and light its drives. */
  place(s: Placing): void;
  dispose(): void;
}

// finish → metalness, roughness, glow (the forge shader reads these per vertex; metal ≤ 0.45 counts as paint)
const FINISH: Record<string, [number, number, number]> = {
  paint: [0.1, 0.62, 0], stripe: [0.1, 0.55, 0], metal: [0.8, 0.42, 0], dark: [0.6, 0.85, 0],
  glass: [0.7, 0.12, 0], glow: [0, 1, 1], hot: [0.5, 0.7, 0.6], heat: [0.6, 0.5, 1], ready: [0.6, 0.5, 1], charge: [0.5, 0.4, 1], shield: [0.5, 0.4, 1],
};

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

export function buildShip(file: MeshFile): ShipModel {
  const root = new THREE.Group();
  const shared = forgeMaterial();
  const own: THREE.Material[] = [];
  const glows: { part: PartFile; u: { value: number } }[] = [];
  const groups = new Map<string, THREE.Group>();
  const geos: THREE.BufferGeometry[] = [];
  const col = new THREE.Color();
  let triangles = 0, zMin = Infinity, zMax = -Infinity;

  for (const p of file.parts) {
    const pos = new Float32Array(bytes(p.position)), nor = new Float32Array(bytes(p.normal)), idx = new Uint32Array(bytes(p.index));
    const n = pos.length / 3, color = new Float32Array(n * 3), surf = new Float32Array(n * 4);
    for (const gr of p.groups) {
      const c = file.palette?.[gr.finish] ?? { h: 0, s: 0, l: 0.6 };
      col.setHSL(c.h, c.s, gr.finish === "heat" || gr.finish === "ready" ? c.l : c.l); // sRGB → linear by three
      const [metal, rough, glow] = FINISH[gr.finish] ?? [0.2, 0.6, 0];
      for (let i = gr.start; i < gr.start + gr.count; i++) {
        const v = idx[i];
        color.set([col.r, col.g, col.b], v * 3);
        surf.set([0, metal, rough, glow], v * 4);
      }
    }
    for (let i = 2; i < pos.length; i += 3) { zMin = Math.min(zMin, pos[i]); zMax = Math.max(zMax, pos[i]); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
    geo.setAttribute("surf", new THREE.BufferAttribute(surf, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geos.push(geo);
    triangles += idx.length / 3;
    // a part that glows with a pose (radiators, ready lights) gets its own glow level
    let mat: THREE.Material = shared;
    if (p.glow) {
      const u = { value: 0 };
      mat = forgeMaterial({ uGlow: u });
      own.push(mat);
      glows.push({ part: p, u });
    }
    const g = new THREE.Group();
    g.name = p.id;
    g.matrixAutoUpdate = false;
    g.add(new THREE.Mesh(geo, mat));
    groups.set(p.id, g);
  }
  for (const p of file.parts) (groups.get(p.parent ?? "") ?? root).add(groups.get(p.id)!);
  const flames = createFlames(file.exhausts ?? []);
  root.add(flames.root);
  flames.follow((id) => groups.get(id)); // wing-tip trails ride on their flaps

  const defs: Pose = Object.fromEntries(file.poses.map((p) => [p.id, p.def]));
  const mode = (id: string) => file.modes.find((m) => m.id === id);
  const M = new THREE.Matrix4();
  return {
    root, name: file.name, at: file.at, triangles, length: zMax - zMin,
    place(s) {
      const q: Pose = { ...defs };
      playSteps(q, mode("battle"), 1);
      q.iris = s.iris;
      playSteps(q, mode("warp"), s.warp, 0.3);
      Object.assign(q, s.extra ?? {});
      flames.update({ t: s.t, throttle: s.throttle, burn: s.burn, energy: s.energy, wake: s.wake, open: (id) => q[id] ?? 0 });
      for (const p of file.parts) groups.get(p.id)!.matrix.copy(motionMatrix(p.motions, q, M));
      for (const g of glows) g.u.value = 0.05 + 0.95 * along(g.part.glow!, q) ** 1.5;
      root.updateMatrixWorld(true);
    },
    dispose() {
      for (const g of geos) g.dispose();
      shared.dispose();
      for (const m of own) m.dispose();
      flames.dispose();
    },
  };
}
