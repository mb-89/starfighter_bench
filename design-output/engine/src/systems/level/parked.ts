// parked.ts — what stands in the hangar: more of the big hunters asleep in their clamps on both sides (one of the bays is
// that of the one that will come after you: hunter.ts), fighters in rows on the deck, a gunship on the lift. Some bays
// and some places are empty: those ships are outside.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Fleet } from "../fleet/models.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { inWorld } from "../../render/bend.ts";
import { rng } from "../../core/math.ts";

/** side, z, in its bay. (Left at −336 is the one that wakes up.) */
const BAYS: [number, number, boolean][] = [[-1, -122, true], [-1, -230, false], [-1, -442, true], [-1, -556, true], [1, -122, false], [1, -230, true], [1, -336, true], [1, -442, false], [1, -556, true]];
const DECK = -58;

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
  const r = rng(77), I = f.interceptor, row: THREE.Matrix4[] = [];
  for (const s of [-1, 1]) for (const x of [82, 99]) for (let i = 0; i < 15; i++) { const z = -96 - i * 37 - (x > 90 ? 12 : 0); if (r() < 0.24) continue; row.push(at(s * x, DECK + 3.4, z, s * (0.55 + (r() - 0.5) * 0.08), I.scale * 1.55)); }
  const im = mat(I.wear); for (const p of I.parts) put(p.geo, im, row);
  const gm = mat(f.gunship.wear); for (const p of f.gunship.parts) put(p.geo, gm, [at(0, DECK + 9.5, -500, 0.5, 0.8)]);
  return { g, update(on: boolean) { g.visible = on; if (on) inWorld(g); } };
}
