// cruisers.ts — the big ships that fly with the carrier: one mesh drawn many times. Their flak guns can be shot off one by
// one: every corner knows which of the eight guns it belongs to (or none), every copy which of its guns are gone, and those
// are left out; a burnt stump stands in their place. The guns you can hit have the red rim of an enemy.
import * as THREE from "three";
import type { FleetModel } from "../fleet/models.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { rail } from "../../render/bend.ts";
import { CRUISERS, CRUISER_FLAK, onCruiser } from "../../sim/mission/fleet.ts";
import { Nr } from "../../sim/mission/standing.ts";
import { markAll } from "./mark.ts";

const GUNS = CRUISER_FLAK.map(([x, y, z]) => { const u = y > 0 ? 1 : -1, s = Math.sign(x); return { x: x - s * 14, y: y - 10.8 * u, z, u, s }; }); // their feet
/** Which gun a triangle belongs to: 1…8, or 0. */
function gunOf(p: THREE.BufferAttribute, t: number) {
  for (let g = 0; g < GUNS.length; g++) { const q = GUNS[g]; let all = true; for (let k = 0; k < 3 && all; k++) { const x = (p.getX(t + k) - q.x) * q.s, y = (p.getY(t + k) - q.y) * q.u, z = Math.abs(p.getZ(t + k) - q.z); all = x > -7 && x < 17 && y > 0.6 && y < 15 && z < 6.6; } if (all) return g + 1; }
  return 0;
}

export function createCruisers(model: FleetModel, base: THREE.BufferGeometry, parent: THREE.Object3D) {
  const N = CRUISERS.length, O = [0, 0, 0], R = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2), one = new THREE.Vector3(1, 1, 1);
  const place = CRUISERS.map((c) => new THREE.Matrix4().compose(new THREE.Vector3(...c), R, one)), only: number[][] = GUNS.map(() => []);
  const hulls = model.parts.map((part) => {
    const geo = part.geo.clone(), p = geo.getAttribute("position") as THREE.BufferAttribute, tag = new Float32Array(p.count), gone = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
    for (let t = 0; t < p.count; t += 3) { const g = gunOf(p, t); if (!g) continue; tag[t] = tag[t + 1] = tag[t + 2] = g; for (let k = 0; k < 3; k++) only[g - 1].push(p.getX(t + k), p.getY(t + k), p.getZ(t + k)); }
    geo.setAttribute("aGun", new THREE.BufferAttribute(tag, 1)); geo.setAttribute("iGone", gone);
    const mat = hullMaterial(model.wear), hull = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, gl) => { hull.call(mat, sh, gl); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aGun, iGone;").replace("#include <project_vertex>", "if (aGun > .5 && mod(floor(iGone / exp2(aGun - 1.) + .001), 2.) > .5) transformed = vec3(0.);\n#include <project_vertex>"); };
    mat.customProgramCacheKey = () => key + "-guns";
    const q = new THREE.InstancedMesh(geo, mat, N); q.frustumCulled = false; q.castShadow = false; q.receiveShadow = true; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(q); return { q, gone, mat };
  });
  // the rims, one mesh for each of the eight, drawn for the cruisers near you
  const rims = only.map((pos) => {
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
    const q = new THREE.InstancedMesh(geo, undefined, 4); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return { q, rim: markAll(q, parent), n: 0 };
  });
  const burnt = hullMaterial(model.wear); burnt.u.uBurn.value = 1; burnt.u.uGlow.value = 0.15;
  const stumps = new THREE.InstancedMesh(base, burnt, 24); stumps.frustumCulled = false; stumps.receiveShadow = true; stumps.count = 0; parent.add(stumps);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  return {
    hulls,
    update(sec: number, dead: Set<number>) {
      const near: number[] = [], seen: number[] = []; let close = false;
      CRUISERS.forEach((c, i) => { const p = rail.world(c[0], c[1], c[2], O), D = Math.hypot(p[0], p[1], p[2]); if (p[2] > 280 || Math.abs(p[0]) > 260 - p[2] * 1.6 + (p[2] > -260 ? 520 : 0)) return; close ||= D < 330; seen.push(i); if (D < 760) near.push(i); }); // only those before you
      for (const { q, gone, mat } of hulls) {
        mat.u.uTime.value = sec; mat.u.uGlow.value = 1.3; seen.forEach((i, n) => { q.setMatrixAt(n, place[i]); let bits = 0; for (let g = 0; g < 8; g++) if (dead.has(Nr.gun(i, g))) bits |= 1 << g; gone.setX(n, bits); });
        q.count = seen.length; q.visible = seen.length > 0; q.castShadow = close; q.instanceMatrix.needsUpdate = gone.needsUpdate = true;
      }
      rims.forEach(({ q, rim }, g) => { let n = 0; for (const i of near) if (n < 4 && !dead.has(Nr.gun(i, g))) q.setMatrixAt(n++, place[i]); q.count = n; q.instanceMatrix.needsUpdate = true; rim.follow(); });
      let n = 0; burnt.u.uTime.value = sec;
      if (dead.size) for (const i of seen) for (let g = 0; g < 8 && n < 24; g++) if (dead.has(Nr.gun(i, g))) { const w = GUNS[g]; M.compose(P.set(...onCruiser(i, [w.x, w.y, w.z])), w.u > 0 ? Q.identity() : Q.copy(flip), S.setScalar(1.15)); stumps.setMatrixAt(n++, M); }
      stumps.count = n; stumps.visible = n > 0; stumps.instanceMatrix.needsUpdate = true;
    },
  };
}
