// The fleet under the game's own light, for judging a model by eye (dev only, not in the build).
import * as THREE from "three";
import { loadFleet } from "../../src/systems/fleet/models.ts";
import { hullMaterial } from "../../src/systems/fleet/hull.ts";
import { studioEnv } from "../../src/forge/material.ts";
import { SUN_DIR } from "../../src/systems/sky/index.ts";
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
gl.setSize(innerWidth, innerHeight); document.body.appendChild(gl.domElement);
gl.shadowMap.enabled = true;
const scene = new THREE.Scene(); scene.environment = studioEnv(gl, 0.6); scene.environmentIntensity = 0.45;
const sun = new THREE.DirectionalLight(0xfff1dc, 2.8); scene.add(sun, sun.target);
const b = new THREE.DirectionalLight(0x4c7cff, 0.5); b.position.set(0.4, -1, -0.3); scene.add(b, new THREE.AmbientLight(0x8090b0, 0.35));
const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 100000);
const fleet = await loadFleet("/public/fleet/fleet.json").catch(() => loadFleet("/fleet/fleet.json"));
let root = new THREE.Group(); scene.add(root);
(window as any).show = (name: string, view: number[], burn = 0, hide: string[] = [], only: string[] = []) => {
  scene.remove(root); root = new THREE.Group(); scene.add(root);
  const m = fleet[name], mat = hullMaterial(only[0] === "hull" ? { ...m.wear, panel: 38, windows: 5, edge: 1.2 } : m.wear); mat.u.uBurn.value = burn;
  for (const p of m.parts) if (!hide.includes(p.id) && (!only.length || only.includes(p.id))) { const q = new THREE.Mesh(p.geo, mat); q.castShadow = q.receiveShadow = true; root.add(q); }
  // "+guns" among the hidden parts puts the turrets on the model's mounts, aimed ahead
  if (hide.includes("+guns")) for (const g of m.mounts) for (const p of fleet.turret.parts) { const q = new THREE.Mesh(p.geo, mat); q.position.set(...(g.at as [number, number, number])); q.scale.setScalar(fleet.turret.scale / m.scale); if (g.up[1] < 0) q.rotation.z = Math.PI; q.castShadow = q.receiveShadow = true; root.add(q); }
  const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
  const d = new THREE.Vector3(view[0], view[1], view[2]).normalize(), k = view[3] ?? 1;
  if (view.length > 4) c.set(view[4], view[5], view[6]);
  cam.near = r * 0.002; cam.far = r * 20;
  cam.position.copy(c).addScaledVector(d, r * 2.3 * k); cam.lookAt(c); cam.updateProjectionMatrix();
  // the sun as the player's view has it: enemies face the player, so light comes from their front quarter
  sun.position.set(-SUN_DIR[0], SUN_DIR[1], -SUN_DIR[2]).multiplyScalar(r * 2).add(c); sun.target.position.copy(c);
  sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: r * 0.1, far: r * 5 }); sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = r * 0.002; sun.shadow.map?.dispose(); sun.shadow.map = null as any;
  gl.render(scene, cam);
};
(window as any).ready = true;
// our ships, posed: showShip("heron", view, { mode poses })
import { loadShip, buildShip } from "../../src/systems/ship/imported.ts";
(window as any).showShip = async (id: string, view: number[], pose: Record<string, number>, warp = 0) => {
  const s = buildShip(await loadShip(`/ships/${id}.mesh.json`));
  scene.remove(root); root = s.root as any; scene.add(root);
  s.place({ warp, iris: pose.iris ?? 0.4, t: 1, throttle: 0.3, burn: 0, energy: 0.5, extra: pose });
  const c = new THREE.Vector3(0, 0, 0), r = 17, d = new THREE.Vector3(view[0], view[1], view[2]).normalize();
  cam.near = 0.5; cam.far = 400; cam.position.copy(c).addScaledVector(d, r * 2.5 * (view[3] ?? 1)); cam.lookAt(c); cam.updateProjectionMatrix();
  sun.position.set(...SUN_DIR).multiplyScalar(r * 2); sun.target.position.copy(c); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 90 }); sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.03; sun.shadow.map?.dispose(); sun.shadow.map = null as any;
  gl.render(scene, cam);
};

// A place put together from parts, seen from any point of it (tools/carrier.mjs):
//   place([{ m: model, p: part, at: [x,y,z], yaw, mirror, mat }], { eye, to, fov, sun, lamps: [[x,y,z,power,hex]] , head })
const mats = new Map<string, THREE.Material>(), lampPool: THREE.PointLight[] = [], headlight = new THREE.SpotLight(0xdfeaff, 0, 340, 0.5, 0.7, 1.4); scene.add(headlight, headlight.target);
for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffffff, 0, 900, 1.6); lampPool.push(l); scene.add(l); }
(window as any).place = (items: { m: string; p: string; at?: number[]; yaw?: number; mirror?: boolean; mat?: object }[], v: { eye: number[]; to: number[]; fov?: number; sun?: number[] | null; r?: number; lamps?: number[][]; head?: number; far?: number }) => {
  scene.remove(root); root = new THREE.Group(); scene.add(root);
  for (const it of items) {
    const m = fleet[it.m], part = m?.parts.find((q) => q.id === it.p); if (!part) { console.error("no part", it.m, it.p); continue; }
    const key = it.m + JSON.stringify(it.mat ?? 0); if (!mats.has(key)) { mats.set(key, hullMaterial({ ...m.wear, ...(it.mat ?? {}) })); }
    const q = new THREE.Mesh(part.geo, mats.get(key)!); q.position.set(...((it.at ?? [0, 0, 0]) as [number, number, number])); q.rotation.y = it.yaw ?? 0; q.castShadow = q.receiveShadow = !!v.sun; root.add(q);
    if (it.mirror) { q.scale.x = -1; }
    q.scale.multiplyScalar(m.scale);
  }
  const eye = new THREE.Vector3(...(v.eye as [number, number, number])), to = new THREE.Vector3(...(v.to as [number, number, number]));
  cam.fov = v.fov ?? 60; cam.near = 1; cam.far = v.far ?? 30000; cam.position.copy(eye); cam.lookAt(to); cam.updateProjectionMatrix();
  sun.visible = !!v.sun; b.visible = !!v.sun;
  if (v.sun) {
    const r = v.r ?? 3600, c = to.clone(); sun.position.set(...(v.sun as [number, number, number])).normalize().multiplyScalar(r * 2).add(c); sun.target.position.copy(c); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: r * 0.1, far: r * 5 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = r * 0.001; sun.shadow.map?.dispose(); sun.shadow.map = null as any;
  }
  lampPool.forEach((l, i) => { const q = v.lamps?.[i]; l.intensity = q?.[3] ?? 0; if (q) { l.position.set(q[0], q[1], q[2]); l.color.setHex(q[4] ?? 0xffd9ae); } });
  headlight.intensity = v.head ?? 0; headlight.position.copy(eye); headlight.target.position.copy(to);
  scene.fog = v.sun ? null : new THREE.Fog(0x05070c, 260, 1500);
  gl.render(scene, cam);
};

// a ship with its weak points on (tools/gallery.mjs weak/frigate:view:open)
import { WEAK } from "../../src/sim/mission/weak.ts";
(window as any).showWeak = (name: string, view: number[], open: boolean) => {
  scene.remove(root); root = new THREE.Group(); scene.add(root); const m = fleet[name], v = fleet.vital, mat = hullMaterial(m.wear), vm = hullMaterial(v.wear), k = ({ platform: 3, frigate: 4, gunship: 8 } as Record<string, number>)[name]; vm.u.uGlow.value = open ? 2.6 : 1;
  for (const p of m.parts) { const q = new THREE.Mesh(p.geo, mat); q.scale.setScalar(m.scale); root.add(q); }
  for (const W of WEAK[k]) { const Y = new THREE.Vector3(...W.n), Z = new THREE.Vector3(0, Math.abs(W.n[2]) > 0.7 ? 1 : 0, Math.abs(W.n[2]) > 0.7 ? 0 : 1), X = new THREE.Vector3().crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); const g = new THREE.Group(); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); g.position.set(...W.at); g.scale.setScalar(W.r * 0.1); for (const p of v.parts) if (!open || p.id !== "panel") g.add(new THREE.Mesh(p.geo, vm)); root.add(g); }
  const c = new THREE.Vector3(view[4] ?? 0, view[5] ?? 0, view[6] ?? 0), r = view[3]; cam.near = 0.5; cam.far = 4000; cam.position.copy(c).addScaledVector(new THREE.Vector3(view[0], view[1], view[2]).normalize(), r); cam.lookAt(c); cam.updateProjectionMatrix();
  sun.castShadow = false; sun.position.set(0.6, 0.7, 0.6).multiplyScalar(300).add(c); sun.target.position.copy(c); gl.render(scene, cam);
};
