// cruisers.ts — the big ships that fly with the carrier: one mesh drawn many times. Their flak guns can be shot off one by
// one: every corner knows which of the eight guns it belongs to (or none), every copy which of its guns are gone, and those
// are left out; a burnt stump stands in their place. The guns you can hit have the red rim of an enemy.
import * as THREE from "three";
import type { FleetModel } from "../fleet/models.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { rail } from "../../render/bend.ts";
import { CLAMPS, CRUISERS, CRUISER_FLAK, onCruiser } from "../../sim/mission/fleet.ts";
import { bare, hitAt, Nr } from "../../sim/mission/standing.ts";
import type { Mission } from "../../sim/mission/types.ts";
import { rng } from "../../core/math.ts";
import { markAll } from "./mark.ts";

/** The clamps are as large as this against vital.js: 15 m across the radius, to be seen from 600 m. */
const BIG = 1.5;
const GUNS = CRUISER_FLAK.map(([x, y, z]) => { const u = y > 0 ? 1 : -1, s = Math.sign(x); return { x: x - s * 14, y: y - 10.8 * u, z, u, s }; }); // their feet
/** Which gun a triangle belongs to: 1…8, or 0. */
function gunOf(p: THREE.BufferAttribute, t: number) {
  for (let g = 0; g < GUNS.length; g++) { const q = GUNS[g]; let all = true; for (let k = 0; k < 3 && all; k++) { const x = (p.getX(t + k) - q.x) * q.s, y = (p.getY(t + k) - q.y) * q.u, z = Math.abs(p.getZ(t + k) - q.z); all = x > -7 && x < 17 && y > 0.6 && y < 15 && z < 6.6; } if (all) return g + 1; }
  return 0;
}

export function createCruisers(model: FleetModel, base: THREE.BufferGeometry, weak: FleetModel, parent: THREE.Object3D) {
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
  // the clamps that hold the reactor: a drum in the flank that stays, a panel that is shot off; and the reactor once it is bare
  const mk = (geo: THREE.BufferGeometry, wear: FleetModel["wear"], n: number) => { const mat = hullMaterial(wear), q = new THREE.InstancedMesh(geo, mat, n); q.frustumCulled = false; q.receiveShadow = true; q.count = 0; q.visible = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(q); return { q, mat }; };
  const of = (id: string) => weak.parts.find((p) => p.id === id)!.geo, collar = mk(of("collar"), weak.wear, 16), panel = mk(of("panel"), weak.wear, 16), panelRim = markAll(panel.q, parent), flying = mk(of("panel"), weak.wear, 8); flying.mat.u.uBurn.value = 0.8;
  const cage = (() => {
    const g = model.parts[0].geo, p = g.getAttribute("position"), keep: number[] = []; for (let t = 0; t < p.count; t += 3) if ([0, 1, 2].every((k) => Math.abs(p.getX(t + k)) < 14.6 && Math.abs(p.getY(t + k)) < 14.6 && p.getZ(t + k) > -26 && p.getZ(t + k) < 41)) keep.push(t, t + 1, t + 2);
    const o = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) { const w = a.itemSize, out = new Float32Array(keep.length * w); keep.forEach((v, i) => { for (let k = 0; k < w; k++) out[i * w + k] = (a.array as Float32Array)[v * w + k]; }); o.setAttribute(n, new THREE.BufferAttribute(out, w)); } return o;
  })(), heart = mk(cage, model.wear, 4), heartRim = markAll(heart.q, parent);
  const sit = [1, -1].map((s) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, s, 0), new THREE.Vector3(0, 0, s), new THREE.Vector3(1, 0, 0)))), W = new THREE.Quaternion(), ax = new THREE.Vector3();
  const burnt = hullMaterial(model.wear); burnt.u.uBurn.value = 1; burnt.u.uGlow.value = 0.15;
  const stumps = new THREE.InstancedMesh(base, burnt, 24); stumps.frustumCulled = false; stumps.receiveShadow = true; stumps.count = 0; parent.add(stumps);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  return {
    hulls,
    update(m: Mission, clock: number, dead: Set<number>) {
      const sec = clock / 120;
      const near: number[] = [], seen: number[] = []; let close = false;
      CRUISERS.forEach((c, i) => { if (dead.has(Nr.reactor(i))) return; const p = rail.world(c[0], c[1], c[2], O), D = Math.hypot(p[0], p[1], p[2]); if (p[2] > 280 || Math.abs(p[0]) > 260 - p[2] * 1.6 + (p[2] > -260 ? 520 : 0)) return; close ||= D < 330; seen.push(i); if (D < 760) near.push(i); }); // only those before you
      for (const { q, gone, mat } of hulls) {
        mat.u.uTime.value = sec; mat.u.uGlow.value = 1.3; seen.forEach((i, n) => { q.setMatrixAt(n, place[i]); let bits = 0; for (let g = 0; g < 8; g++) if (dead.has(Nr.gun(i, g))) bits |= 1 << g; gone.setX(n, bits); });
        q.count = seen.length; q.visible = seen.length > 0; q.castShadow = close; q.instanceMatrix.needsUpdate = gone.needsUpdate = true;
      }
      rims.forEach(({ q, rim }, g) => { let n = 0; for (const i of near) if (n < 4 && !dead.has(Nr.gun(i, g))) q.setMatrixAt(n++, place[i]); q.count = n; q.instanceMatrix.needsUpdate = true; rim.follow(); });
      const put = (o: ReturnType<typeof mk>, k: number) => { o.q.count = k; o.q.visible = k > 0; o.q.instanceMatrix.needsUpdate = true; o.mat.u.uTime.value = sec; };
      let nc = 0, np = 0, nf = 0, nh = 0, hitP = 0, hitH = 0;
      for (const i of near) {
        for (let s = 0; s < 2; s++) for (let k = 0; k < 2; k++) {
          const id = Nr.clamp(i, s, k), q = CLAMPS[k], side = s ? -1 : 1, at = onCruiser(i, [q[0] * side, q[1], q[2]]), t = (clock - hitAt(m, id)) / 120; if (nc < 16) collar.q.setMatrixAt(nc++, M.compose(P.set(...at), sit[s], S.setScalar(BIG)));
          if (!dead.has(id)) { if (np < 16) panel.q.setMatrixAt(np++, M.compose(P.set(...at), sit[s], S.setScalar(BIG))); hitP = Math.max(hitP, 1 - t * 13); }
          else if (t >= 0 && t < 4 && nf < 8) { const r = rng(id * 13 + 7); ax.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); P.set(at[0] + (r() - 0.5) * 8 * t, at[1] + (6 + r() * 6) * t, at[2] + side * 24 * t); flying.q.setMatrixAt(nf++, M.compose(P, W.setFromAxisAngle(ax, t * (2 + r() * 3)).multiply(sit[s]), S.setScalar(BIG * Math.min(1, (4 - t) * 2)))); }
        }
        if (bare(m, i) && nh < 4) { heart.q.setMatrixAt(nh++, M.copy(place[i]).scale(S.set(1.03, 1.03, 1.0))); hitH = Math.max(hitH, 1 - ((clock - hitAt(m, Nr.reactor(i))) / 120) * 13); }
      }
      put(collar, nc); put(panel, np); put(flying, nf); put(heart, nh); panelRim.follow(); heartRim.follow();
      panel.mat.u.uFlash.value = Math.max(0, hitP) * 0.8; panel.mat.u.uGlow.value = 1.2 + 0.5 * Math.sin(sec * 4); heart.mat.u.uFlash.value = Math.max(0, hitH) * 0.9; heart.mat.u.uGlow.value = 2.6 + 1.5 * Math.sin(sec * 9);
      let n = 0; burnt.u.uTime.value = sec;
      if (dead.size) for (const i of seen) for (let g = 0; g < 8 && n < 24; g++) if (dead.has(Nr.gun(i, g))) { const w = GUNS[g]; M.compose(P.set(...onCruiser(i, [w.x, w.y, w.z])), w.u > 0 ? Q.identity() : Q.copy(flip), S.setScalar(1.15)); stumps.setMatrixAt(n++, M); }
      stumps.count = n; stumps.visible = n > 0; stumps.instanceMatrix.needsUpdate = true;
    },
  };
}
