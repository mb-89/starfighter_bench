// model.ts — a design is a tree of parts. Each part has:
//   - geometry built from the design's numbers (rebuilt when a shape number changes),
//   - a place(pose) transform relative to its parent (moving parts: guns fold,
//     petals open, pods pull in), cheap to change every frame,
//   - the slider ids that shape it, and drag handles: dragging the part in a
//     blueprint view moves those sliders, so a hand edit is always a number.

import * as THREE from "three";
import { Builder } from "./kernel.ts";
import { forgeMaterial } from "./material.ts";

export type Pose = Record<string, number>;

/** Dragging along a model axis changes a slider: value += k × metres (× the sign of the grab point's coordinate on `side`). */
export interface Handle { id: string; k: number; side?: "x" | "y" | "z" }

export interface PartDef {
  id: string;
  label: string;
  params?: string[];
  drag?: { x?: Handle; y?: Handle; z?: Handle };
  build?: (b: Builder) => void;
  place?: (pose: Pose) => THREE.Matrix4;
  children?: PartDef[];
}

export interface Model {
  root: THREE.Group;
  meshes: THREE.Mesh[];
  pose(p: Pose): void;
  dispose(): void;
  triangles: number;
}

let shared: THREE.MeshStandardMaterial | null = null;
export const material = () => (shared ??= forgeMaterial());

export function buildModel(parts: PartDef[]): Model {
  const root = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const posed: [THREE.Group, PartDef][] = [];
  let triangles = 0;
  const add = (def: PartDef, parent: THREE.Object3D) => {
    const g = new THREE.Group();
    g.name = def.id;
    g.matrixAutoUpdate = false;
    if (def.place) posed.push([g, def]);
    if (def.build) {
      const b = new Builder();
      def.build(b);
      const geo = b.geometry();
      triangles += b.pos.length / 9;
      const m = new THREE.Mesh(geo, material());
      m.userData.part = def;
      g.add(m);
      meshes.push(m);
    }
    parent.add(g);
    for (const c of def.children ?? []) add(c, g);
  };
  for (const p of parts) add(p, root);
  return {
    root, meshes, triangles,
    pose(p) {
      for (const [g, def] of posed) g.matrix.copy(def.place!(p));
      root.updateMatrixWorld(true);
    },
    dispose() {
      for (const m of meshes) m.geometry.dispose();
    },
  };
}
