// ─────────────────────────────────────────────────────────────────────────────
// drones.ts — the four hostile drones, as geometry.
//
// They come at you nose-on and are usually far away, so each one is designed
// from its FRONT silhouette first, then given one light signature of its own:
//
//   dart      ^   a thin drooped arrowhead, a single eye
//   striker   X   four swept fins behind two long cannon prongs, two muzzle lights
//   mine      ✸   a spiked urchin, a heart glowing through its cracked shell
//   gunship   ▬   a broad armoured slab, a row of cannon ports across its face
//
// Graphite hulls, magenta and violet light — never the player's cyan or orange.
// Every model is built to a collision radius of 1 (enemies.ts scales it by
// e.radius) with its nose toward +z, and uses three light channels whose meaning
// is listed per kind below (enemies.ts drives them per instance).
// ─────────────────────────────────────────────────────────────────────────────

import type * as THREE from "three";
import type { EnemyKind } from "../../world.ts";
import { PAL } from "../../palette.ts";
import { Sculpt, slab, ring, type P2, type P3 } from "./sculpt.ts";

export type DroneKind = Extract<EnemyKind, "dart" | "striker" | "mine" | "gunship">;
export const DRONE_KINDS: readonly DroneKind[] = ["dart", "striker", "mine", "gunship"];

export interface DroneModel {
  hull: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
}

const HULL = PAL.enemyHull;
const PLATE = PAL.enemyPlate;
const EDGE = 0x5a6072; // the lightest plating: catches the rim light and draws the outline
const MAGENTA = PAL.enemyGlow;
const VIOLET = PAL.enemyGlow2;

export function buildDrone(kind: DroneKind): DroneModel {
  const hull = new Sculpt();
  const glow = new Sculpt();
  BUILD[kind](hull, glow);
  return { hull: hull.build(), glow: glow.build() };
}

const BUILD: Record<DroneKind, (hull: Sculpt, glow: Sculpt) => void> = {
  // ── dart ── channels: 0 eye · 1 engine · 2 wing-edge strips ────────────────
  dart(hull, glow) {
    hull.paint(PLATE, 0.1);
    hull.loft([
      ring(1.3, slab(0.02, 0.02, 0.01)), ring(0.55, slab(0.19, 0.1, 0.05), 1, 1, 0, 0.02),
      ring(-0.3, slab(0.34, 0.17, 0.08), 1, 1, 0, 0.03), ring(-0.9, slab(0.24, 0.12, 0.05), 1, 1, 0, 0.03),
    ], { tint: (i, seg) => (seg >= 3 && seg <= 5 ? HULL : i === 0 ? EDGE : undefined) });
    // drooped arrowhead wings
    hull.mirror(() => {
      hull.frame({ rot: [0, 0, -0.3] }, () => {
        hull.paint(HULL, 0.08);
        hull.plate([[0.2, 0.7], [1.12, -0.78], [1.12, -1.08], [0.62, -0.72], [0.2, -0.9]], 0.09, { edge: "knife", bevel: 0.1 });
        hull.paint(EDGE, 0.06);
        hull.frame({ at: [0, 0.045, 0] }, () => hull.plate([[0.3, 0.3], [0.9, -0.66], [0.6, -0.56], [0.3, -0.7]], 0.02, { bevel: 0.015 }));
      });
    });
    // dorsal blade
    hull.paint(PLATE, 0.08);
    hull.plate([[-0.1, 0.12], [-0.95, 0.12], [-1.12, 0.52], [-0.82, 0.52]], 0.06, { axis: "x", edge: "knife", bevel: 0.07 });

    glow.channel(0).paint(MAGENTA);
    glow.lathe([0, 0.07, 0.6], [0, 0.1, 0.94], [[0, 0.0], [0.35, 0.16], [1, 0.04]], 6, { squash: 0.7 });
    glow.channel(1).paint(VIOLET);
    glow.lathe([0, 0.03, -0.86], [0, 0.03, -0.95], [[0, 0.17], [1, 0.11]], 6, { squash: 0.6 });
    glow.channel(2).paint(MAGENTA);
    glow.mirror(() => {
      glow.frame({ rot: [0, 0, -0.3] }, () => glow.box([1.1, 0, -0.9], [0.06, 0.06, 0.4], 0.014));
    });
  },

  // ── striker ── channels: 0 cannons (charge) · 1 engine · 2 sensor slit ─────
  striker(hull, glow) {
    // the body, set back behind the prongs
    hull.paint(PLATE, 0.1);
    hull.loft([
      ring(0.38, slab(0.12, 0.1, 0.04)), ring(0.1, slab(0.25, 0.2, 0.08)),
      ring(-0.6, slab(0.27, 0.22, 0.09)), ring(-1.0, slab(0.16, 0.13, 0.05)),
    ], { tint: (i, seg) => (seg >= 3 && seg <= 5 ? HULL : i === 0 ? EDGE : undefined) });
    hull.mirror(() => {
      // cannon prong: a long barrel on an armoured shoulder
      hull.paint(HULL, 0.1);
      hull.loft([
        ring(-0.55, slab(0.1, 0.1, 0.04), 1, 1, 0.47, 0), ring(-0.3, slab(0.16, 0.15, 0.05), 1, 1, 0.47, 0),
        ring(0.45, slab(0.14, 0.13, 0.05), 1, 1, 0.47, 0), ring(0.55, slab(0.09, 0.09, 0.03), 1, 1, 0.47, 0),
      ]);
      hull.paint(EDGE, 0.08);
      hull.lathe([0.47, 0, 0.5], [0.47, 0, 1.3], [[0, 0.075], [0.8, 0.075], [0.82, 0.11], [1, 0.11], [1, 0.06], [0.93, 0.06]], 8, {
        tint: (i) => (i >= 5 ? 0x0a0a10 : i >= 2 ? PLATE : undefined),
      });
      // the yoke between body and prong
      hull.paint(PLATE, 0.08);
      hull.box([0.3, 0, -0.2], [0.3, 0.12, 0.5], 0.03);
      // four swept fins make the X
      for (const up of [1, -1]) {
        hull.frame({ at: [0.2, up * 0.1, 0], rot: [0, 0, up * 0.62] }, () => {
          hull.paint(HULL, 0.08);
          hull.plate([[0, -0.2], [0.95, -0.95], [0.95, -1.2], [0, -0.85]], 0.07, { edge: "knife", bevel: 0.08 });
        });
      }
    });

    glow.channel(0).paint(VIOLET);
    glow.mirror(() => {
      glow.lathe([0.47, 0, 1.24], [0.47, 0, 1.3], [[0, 0.085], [1, 0.085]], 8);
      // charge rails along the inside of each prong
      glow.box([0.335, 0, 0.1], [0.03, 0.07, 0.66], 0.01);
    });
    glow.channel(1).paint(MAGENTA);
    glow.lathe([0, 0, -0.97], [0, 0, -1.05], [[0, 0.13], [1, 0.09]], 6, { squash: 0.8 });
    glow.channel(2).paint(MAGENTA);
    glow.box([0, 0.02, 0.36], [0.16, 0.035, 0.06], 0.01);
  },

  // ── mine ── channels: 0 heart · 1 spike tips · 2 shell seams ───────────────
  mine(hull, glow) {
    const t = (1 + Math.sqrt(5)) / 2;
    const corners: P3[] = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t],
      [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ].map(([x, y, z]) => {
      const l = Math.hypot(x, y, z);
      return [x / l, y / l, z / l] as P3;
    });
    const faces = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
    ];
    // the shell: twenty armour plates with the heart showing through the gaps between them
    faces.forEach(([a, b, c], i) => {
      const A = corners[a], B = corners[b], C = corners[c];
      const mx = (A[0] + B[0] + C[0]) / 3, my = (A[1] + B[1] + C[1]) / 3, mz = (A[2] + B[2] + C[2]) / 3;
      const shell = (r: number, shrink: number): P3[] =>
        [A, B, C].map((p) => [(mx + (p[0] - mx) * shrink) * r, (my + (p[1] - my) * shrink) * r, (mz + (p[2] - mz) * shrink) * r] as P3);
      hull.paint(i % 3 === 0 ? PLATE : HULL, 0.12);
      hull.loft([shell(0.5, 0.86), shell(0.64, 0.86), shell(0.68, 0.7)]);
    });
    // twelve spikes
    for (const c of corners) {
      hull.paint(EDGE, 0.1);
      hull.lathe([c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], [c[0] * 1.22, c[1] * 1.22, c[2] * 1.22], [[0, 0.1], [0.3, 0.07], [0.93, 0.012]], 4, {
        tint: (i) => (i === 0 ? PLATE : undefined),
      });
      glow.channel(1).paint(MAGENTA);
      glow.lathe([c[0] * 1.14, c[1] * 1.14, c[2] * 1.14], [c[0] * 1.27, c[1] * 1.27, c[2] * 1.27], [[0, 0.03], [0.5, 0.045], [1, 0]], 4);
    }
    glow.channel(0).paint(0xff3d6e);
    glow.ball([0, 0, 0], 0.52, 1);
  },

  // ── gunship ── channels: 0 cannon ports (charge) · 1 engines + running lights · 2 wounds ──
  gunship(hull, glow) {
    // the slab: a wide armoured body, thickest amidships
    const girder = (z: number, w: number, h: number, cut: number): P3[] => ring(z, slab(w, h, cut));
    hull.paint(HULL, 0.08);
    hull.loft([girder(0.62, 0.92, 0.2, 0.08), girder(0.4, 1.08, 0.3, 0.12), girder(-0.35, 1.1, 0.33, 0.13), girder(-0.75, 0.82, 0.24, 0.1)], {
      tint: (i, seg) => (i === 0 && seg === 0 ? EDGE : undefined),
    });
    // layered armour, top and bottom, with gaps you can see into
    for (const face of [1, -1]) {
      hull.frame({ at: [0, face * 0.31, 0], scale: [1, face, 1] }, () => {
        hull.paint(PLATE, 0.1);
        hull.plate([[-0.98, 0.34], [-0.1, 0.5], [-0.1, -0.3], [-0.92, -0.42]], 0.08, { bevel: 0.05 });
        hull.plate([[0.98, 0.34], [0.1, 0.5], [0.1, -0.3], [0.92, -0.42]], 0.08, { bevel: 0.05 });
        hull.paint(EDGE, 0.08);
        hull.plate([[-0.34, 0.12], [0.34, 0.12], [0.26, -0.56], [-0.26, -0.56]], 0.17, { bevel: 0.07 });
      });
    }
    hull.mirror(() => {
      // sponsons: blunt armoured ends that make the outline read as heavy
      hull.paint(PLATE, 0.1);
      hull.loft([
        ring(0.5, slab(0.14, 0.24, 0.07), 1, 1, 1.16, 0), ring(0.1, slab(0.2, 0.36, 0.1), 1, 1, 1.2, 0),
        ring(-0.55, slab(0.18, 0.3, 0.09), 1, 1, 1.18, 0), ring(-0.8, slab(0.1, 0.16, 0.05), 1, 1, 1.12, 0),
      ]);
      // engine blocks
      hull.paint(HULL, 0.08);
      hull.lathe([0.52, 0, -0.6], [0.52, 0, -0.98], [[0, 0.2], [0.7, 0.24], [1, 0.19], [1, 0.14], [0.8, 0.12]], 8, { squash: 0.8 });
    });
    // the cannon gallery across the face: five stub barrels in a dark recess
    hull.paint(0x0b0b10);
    hull.box([0, 0, 0.6], [1.7, 0.2, 0.1], 0.02);
    for (let i = -2; i <= 2; i++) {
      hull.paint(EDGE, 0.08);
      hull.lathe([i * 0.36, 0, 0.56], [i * 0.36, 0, 0.86], [[0, 0.1], [0.75, 0.1], [0.78, 0.125], [1, 0.125], [1, 0.07], [0.9, 0.07]], 8, {
        tint: (r) => (r >= 4 ? 0x0a0a10 : undefined),
      });
      glow.channel(0).paint(VIOLET);
      glow.lathe([i * 0.36, 0, 0.82], [i * 0.36, 0, 0.845], [[0, 0.068], [1, 0.068]], 8);
    }

    glow.channel(1).paint(MAGENTA);
    glow.mirror(() => {
      glow.lathe([0.52, 0, -0.9], [0.52, 0, -0.95], [[0, 0.115], [1, 0.115]], 8, { squash: 0.8 });
      glow.box([1.36, 0, 0.12], [0.03, 0.26, 0.05], 0.01);
    });
    // wounds: seams that leak light as the hull fails
    glow.channel(2).paint(0xff5a8a);
    const crack = (pts: P2[], y: number) => glow.frame({ at: [0, y, 0] }, () => glow.plate(pts, 0.02));
    crack([[-0.6, 0.3], [-0.52, 0.34], [-0.2, -0.1], [-0.3, -0.12]], 0.385);
    crack([[0.42, 0.42], [0.5, 0.4], [0.72, -0.3], [0.64, -0.32]], 0.385);
    crack([[-0.1, 0.5], [0.1, 0.5], [0.06, 0.1], [-0.06, 0.1]], 0.385);
    crack([[0.3, 0.3], [0.38, 0.33], [0.1, -0.2], [0.04, -0.16]], -0.405);
    glow.lathe([-0.74, 0, 0.6], [-0.74, 0, 0.66], [[0, 0.07], [1, 0.05]], 5, { squash: 0.6 });
  },
};
