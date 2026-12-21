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
