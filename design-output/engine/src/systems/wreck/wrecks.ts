// wrecks.ts — draws any number of wrecks of one model: one instanced mesh per piece, so twenty wrecks cost as many draw
// calls as one. The hull's own material (systems/fleet/hull.ts) with three things on top: what lies inside, the heat at
// an open cut, and the plating that burns off plate by plate at the end. Computed from place and age, no pictures.
import * as THREE from "three";
import { hullMaterial } from "../fleet/hull.ts";
import type { FleetModel } from "../fleet/models.ts";
import { SP, type Lines, type Sprites } from "../fx/batch.ts";
import { rng, clamp } from "../../core/math.ts";
import { BURN, heatAt, pose, slows, way, type Notes, type Plan, type Q4, type V3 } from "./motion.ts";

const CUTS = 5;
function wreckMaterial(wear: FleetModel["wear"], cuts: Notes["pieces"][0]["cuts"], time: { value: number }, unit: number) {
  const m = hullMaterial({ ...wear, open: true }), hull = m.onBeforeCompile, key = m.customProgramCacheKey();
  const uCuts = { value: Array.from({ length: CUTS }, (_, i) => { const c = cuts[i]; return c ? new THREE.Vector4(...c.n, c.at) : new THREE.Vector4(0, 0, 0, 1e4); }) };
  m.u.uTime = time;
  m.onBeforeCompile = (sh, gl) => {
    hull.call(m, sh, gl); sh.uniforms.uCuts = uCuts; sh.uniforms.uUnit = { value: unit };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 iHeat; attribute vec4 iState; varying vec4 vHeat; varying vec4 vState;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHeat = iHeat; vState = iState;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      uniform vec4 uCuts[${CUTS}]; uniform float uUnit; varying vec4 vHeat; varying vec4 vState;
      // the colour of hot metal: white, yellow, orange, dull red, nothing
      vec3 hot(float h) { return vec3(1.55, .17, .015) * smoothstep(.04, .5, h) * h + vec3(1.6, 1.5, .28) * smoothstep(.45, 1., h) + vec3(.6, 1., 1.6) * smoothstep(.9, 1.5, h); }`)
      .replace("#include <roughnessmap_fragment>", `
      vec3 wO = vObj / uUnit; float inner = 1. - step(.01, abs(vSurf.y - .2)), heat = 0., near = 1e4; // (.2: a finish the hull does not know, so it is one of the inside's)
      for (int i = 0; i < ${CUTS}; i++) { float h = i < 4 ? vHeat[i] : vState.x; if (h <= 0.) continue; float d = abs(dot(vObj, uCuts[i].xyz) - uCuts[i].w) / uUnit; near = min(near, d); heat = max(heat, h * exp(-max(d - .3, 0.) / .42)); }
      diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * (.75 + .5 * vnoise(wO * 3.1)), inner);
      gChip *= 1. - inner; gTilt *= 1. - inner;
      // soot round the wound, in flakes with hard edges
      float soot = (1. - crisp(near * .75 + vnoise(wO * 2.3) * 1.1 + vnoise(wO * 7.) * .5, 1.35)) * (1. - inner);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.014), soot * .85);
      gHullEmit += hot(heat * mix(.8, 1.15, vnoise(wO * 2.1 + 5.))) * mix(.55, 1., inner);
      if (!gl_FrontFacing) { diffuseColor.rgb = vec3(.02); gHullEmit = hot(max(vState.y * 1.4, heat * .6)) * .5; }
      // the end: plate after plate glows and is gone, from the wounds outwards
      if (vState.y > 0.) { float last = clamp(B.z * .55 + C.z * .25 + min(near, 6.) * .035, 0., 1.), e = last - vState.y * 1.15 + .12; if (e < 0.) discard; gHullEmit += hot(1.15 * (1. - smoothstep(0., .3, e))); diffuseColor.rgb *= smoothstep(0., .5, e); }
      gHullEmit *= vState.w;
      #include <roughnessmap_fragment>`);
  };
  m.customProgramCacheKey = () => key + "-wreck2";
  return m;
}

export interface Wreck { plan: Plan; age: number; at: THREE.Matrix4; seed: number }
export function createWrecks(model: FleetModel, max: number, scene: THREE.Object3D, shadow = false) {
  const N = model.notes as unknown as Notes, time = { value: 0 }, S = model.scale, big = (N.unit * S) / 0.27;
  const set = model.parts.map((p, i) => {
    const geo = p.geo.clone(), heat = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), state = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    heat.setUsage(THREE.DynamicDrawUsage); state.setUsage(THREE.DynamicDrawUsage); geo.setAttribute("iHeat", heat); geo.setAttribute("iState", state);
    const mesh = new THREE.InstancedMesh(geo, wreckMaterial(model.wear, N.pieces[i].cuts, time, N.unit), max); mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.castShadow = shadow; mesh.receiveShadow = true; scene.add(mesh);
    return { mesh, heat, state, n: 0 };
  });
  // chips: small flat bits of the hull that fly off at every break
  const chipGeo = new THREE.BufferGeometry(); chipGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.9, 0.6, 0.1, -0.5, -0.7, 0, -0.4, 0.05, 0.22, -0.1], 3)); chipGeo.setIndex([0, 1, 3, 1, 2, 3, 2, 0, 3, 0, 2, 1]);
  const CH = 14, chips = new THREE.InstancedMesh(chipGeo, new THREE.MeshStandardMaterial({ color: 0x8d8879, metalness: 0.5, roughness: 0.5, flatShading: true }), max * CH * 5); chips.frustumCulled = false; chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(chips);
  const x: V3 = [0, 0, 0], q: Q4 = [0, 0, 0, 1], M = new THREE.Matrix4(), p = new THREE.Vector3(), Q = new THREE.Quaternion(), s = new THREE.Vector3(), ax = new THREE.Vector3();
  const sent = (a: THREE.InstancedBufferAttribute, n: number, w: number) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; };
  return {
    notes: N, big, meshes: [...set.map((q) => q.mesh), chips],
    /** Every wreck, new each picture. Returns how many pieces are drawn. */
    draw(list: Wreck[], sec: number) {
      time.value = sec; let drawn = 0, nc = 0; for (const b of set) b.n = 0;
      for (const w of list) {
        const A = w.age; if (A < 0) continue;
        for (let i = 0; i < set.length; i++) {
          const left = w.plan.ends[i] - A; if (left <= 0) continue;
          const b = set[i], k = b.n++; pose(w.plan, i, A, x, q); M.compose(p.set(x[0], x[1], x[2]), Q.set(q[0], q[1], q[2], q[3]), s.setScalar(S)).premultiply(w.at); b.mesh.setMatrixAt(k, M);
          const o = w.plan.open[i], H = (c: number) => heatAt(A - (o[c] ?? Infinity));
          b.heat.setXYZW(k, H(0), H(1), H(2), H(3)); b.state.setXYZW(k, H(4), clamp(1 - left / BURN), 0, 1); drawn++;
        }
        w.plan.breaks.forEach((e, j) => { const t = A - e.t; if (t < 0 || t > 2.6) return; const air = w.plan.air, ka = air ? slows(air.air, 0.3) : 0, f = way(ka, t), y = ka > 1e-4 ? (t - f) / ka : 0, G = air ? air.down : [0, 0, 0], r = rng(w.seed * 911 + j * 77 + 3); for (let i = 0; i < CH && nc < max * CH * 5; i++) { const z = r() * 2 - 1, a = r() * 6.283, h = Math.sqrt(1 - z * z), V = (0.6 + r() * 1.9) * e.push, size = (0.05 + r() * r() * 0.3) * Math.pow(big, 0.8) * clamp((2.6 - t) / 0.7), sp = r() * 14 - 7;
          ax.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); M.compose(p.set(e.at[0] + (e.v[0] + h * Math.cos(a) * V) * f + G[0] * y, e.at[1] + (e.v[1] + h * Math.sin(a) * V) * f + G[1] * y, e.at[2] + (e.v[2] + z * V) * f + G[2] * y), Q.setFromAxisAngle(ax, sp * t + a), s.setScalar(size)).premultiply(w.at); chips.setMatrixAt(nc++, M); } });
      }
      for (const b of set) { b.mesh.count = b.n; b.mesh.visible = b.n > 0; if (b.n) { sent(b.mesh.instanceMatrix, b.n, 16); sent(b.heat, b.n, 4); sent(b.state, b.n, 4); } }
      chips.count = nc; chips.visible = nc > 0; if (nc) sent(chips.instanceMatrix, nc, 16);
      return drawn;
    },
  };
}

/** The light of a break: one short flash and sparks. Kept plain; a simulated explosion can take its place (`Break`). */
export function sparks(list: Wreck[], unit: number, cam: THREE.Vector3, lines: Lines, sprites: Sprites, many: boolean, v = new THREE.Vector3()) {
  const s = Math.sqrt(unit);
  for (const w of list) w.plan.breaks.forEach((b, j) => {
    const t = w.age - b.t; if (t < 0 || t > 1.6) return; const r = rng(w.seed * 77 + j * 13 + 1), big = b.push / 9; v.set(b.at[0] + b.v[0] * t, b.at[1] + b.v[1] * t, b.at[2] + b.v[2] * t).applyMatrix4(w.at); const { x, y, z } = v;
    if (t < 0.14) { const size = (1.8 + 2.2 * big) * unit, D = Math.hypot(cam.x - x, cam.y - y, cam.z - z), k = Math.min(0.5, (4 * unit) / D); sprites.add(SP.glow, x + (cam.x - x) * k, y + (cam.y - y) * k, z + (cam.z - z) * k, size, 0, 0, 0, [3, 2.1, 1.3], (1 - t / 0.14) * 0.8); }
    for (let i = 0; i < (many ? 14 : 30); i++) { const c = r() * 2 - 1, a = r() * 6.283, h = Math.sqrt(1 - c * c), V = (14 + r() * 40) * (0.5 + big * 0.5) * s, life = 0.35 + r() * 1.1; if (t > life) continue; const D1 = ((1 - Math.exp(-t * 1.6)) / 1.6) * V, D0 = Math.max(0, D1 - V * 0.03), dx = h * Math.cos(a), dy = h * Math.sin(a), g = 2.4 * (1 - t / life); lines.add(x + dx * D0, y + dy * D0, z + c * D0, x + dx * D1, y + dy * D1, z + c * D1, 0.008 * unit, 0.03 * unit, [1, 0.62, 0.24], g * 0.15, g, 0.5); }
  });
}
