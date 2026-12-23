// parked.ts — what stands in the hangar: more of the big hunters asleep in their clamps on both sides (one of the bays is
// that of the one that will come after you: hunter.ts), fighters in rows on the deck, a gunship on the lift. Some bays
// and some places are empty: those ships are outside. The fighters and the gunship can be shot (sim/mission/standing.ts);
// the hunters cannot: their armour is a boss's.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Fleet } from "../fleet/models.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { inWorld } from "../../render/bend.ts";
import { PARKED, PARKED_GUNSHIP } from "../../sim/mission/fleet.ts";
import { Nr } from "../../sim/mission/standing.ts";
import { markAll } from "./mark.ts";

/** side, z, in its bay. (Left at −336 is the one that wakes up.) */
const BAYS: [number, number, boolean][] = [[-1, -122, true], [-1, -230, false], [-1, -442, true], [-1, -556, true], [1, -122, false], [1, -230, true], [1, -336, true], [1, -442, false], [1, -556, true]];

export function createParked(f: Fleet, root: THREE.Object3D) {
  const g = new THREE.Group(); root.add(g);
  const H = f.hunter, N = H.notes as { arms: { hinge: number[]; folded: number }[]; dock: { yaw: number } }, arm = H.parts.filter((p) => /^(arm[LR]|pod)/.test(p.id)), pods = (H.notes as { pods: { side: number }[] }).pods;
  const T = new THREE.Matrix4(), fold = N.arms.map((a) => new THREE.Matrix4().makeTranslation(a.hinge[0], a.hinge[1], a.hinge[2]).multiply(T.makeRotationY(a.folded)));
  // asleep, its arms folded, in one piece
  const whole = mergeGeometries(H.parts.filter((p) => p.id !== "cradle").map((p) => { const q = p.geo.clone(); if (arm.includes(p)) q.applyMatrix4(fold[p.id === "armR" || (p.id.startsWith("pod") && pods[+p.id.slice(3)].side > 0) ? 1 : 0]); return q; }))!;
  const mats: ReturnType<typeof hullMaterial>[] = [], mat = (w: Fleet[string]["wear"]) => { const m = hullMaterial(w); m.u.uGlow.value = 0.08; mats.push(m); return m; };
  const put = (geo: THREE.BufferGeometry, m: THREE.Material, at: THREE.Matrix4[]) => { const q = new THREE.InstancedMesh(geo, m, at.length); at.forEach((M, i) => q.setMatrixAt(i, M)); q.frustumCulled = false; q.castShadow = q.receiveShadow = true; g.add(q); };
  const at = (x: number, y: number, z: number, yaw: number, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(s, s, s));
  // (mirrored by its yaw: on the right they look the other way, into the hall as well)
  const bay = ([s, z]: [number, number, boolean]) => at(s * 106, 13, z, s < 0 ? N.dock.yaw : Math.PI * 2 - N.dock.yaw), hm = mat(H.wear);
  put(whole, hm, BAYS.filter((b) => b[2]).map(bay)); put(H.parts.find((p) => p.id === "cradle")!.geo, hm, BAYS.map(bay));
  const live = (geo: THREE.BufferGeometry, m: THREE.Material, all: THREE.Matrix4[]) => { put(geo, m, all); const q = g.children[g.children.length - 1] as THREE.InstancedMesh, rim = markAll(q, g); rim.follow(); return { q, all }; };
  const I = f.interceptor, im = mat(I.wear), fighters = I.parts.map((p) => live(p.geo, im, PARKED.map(([x, y, z, yaw]) => at(x, y, z, yaw, I.scale * 1.55))));
  const [X, Y, Z, W] = PARKED_GUNSHIP, gm = mat(f.gunship.wear), lift = f.gunship.parts.map((p) => live(p.geo, gm, [at(X, Y, Z, W, 0.8)])), none = new THREE.Matrix4().makeScale(0, 0, 0); let was = 0;
  /** What has been shot is not there any more (its pieces are: systems/wreck). */
  const clear = (gone: Set<number>) => { if (gone.size === was) return; was = gone.size; for (const { q, all } of fighters) { all.forEach((M, i) => q.setMatrixAt(i, gone.has(Nr.parked(i)) ? none : M)); q.instanceMatrix.needsUpdate = true; } for (const { q, all } of lift) { q.setMatrixAt(0, gone.has(Nr.gunship) ? none : all[0]); q.instanceMatrix.needsUpdate = true; } };
  return { g, update(on: boolean, gone: Set<number>) { g.visible = on; if (on) { inWorld(g); clear(gone); } } };
}
