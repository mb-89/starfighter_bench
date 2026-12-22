// water.ts — the training ground's water as a picture: lakes and rivers in one mesh, and what falls (falls.ts). Where it runs,
// how wide, how fast and how high it stands comes from the simulation (sim/mission/water.ts). Patterns ride on the water: a
// river's are drawn over the time a drop has been under way, so they stretch where it runs faster and never slide over it.
import * as THREE from "three";
import { clamp } from "../../core/math.ts";
import { CELL, HALF, landAt, N } from "../../sim/mission/terrain.ts";
import { allWaters, lakeAt } from "../../sim/mission/water.ts";
import { SUN } from "./light.ts";
import { FALL_NOISE, createFalls, type Foot } from "./falls.ts";

export const WATER_LOOK = {
  /** how deep it must be to look dark (m) */ deep: 7, /** how fast it must run for its depth to turn white (Froude number) */ white: 1.0,
  /** ripples: how steep */ ripple: 0.05,
};
type Lamp = (i: number, j: number, o: number) => number;

function surface(lamp: Lamp, feet: Foot[]): THREE.BufferGeometry {
  const W = allWaters(), S = N + 1, p: number[] = [], k4: number[] = [], f4: number[] = [], lit: number[] = [], o: number[] = [], at = (x: number, z: number) => { const i = clamp(Math.round((x + HALF) / CELL), 0, N - 1), j = clamp(Math.round((z + HALF) / CELL), 0, N - 1); return [lamp(i, j, 0) / 255, lamp(i, j, 1) / 255]; };
  // lakes: squares of 8 m (small pools: 4 m), wherever one of their places is wet; the ground cuts the shore, and where it lies lower outside the last places mark the edge
  const size = new Uint32Array(W.level.length + 1); for (const v of W.id) size[v]++; const id = new Map<number, number>();
  for (const e of [2, 1]) for (let j = 0; j + e < S; j += e) for (let i = 0; i + e < S; i += e) {
    let v = 0; for (let b = 0; b <= e && !v; b++) for (let a = 0; a <= e && !v; a++) v = W.id[(j + b) * S + i + a]; if (!v || (size[v] < 260) !== (e === 1)) continue; const y = W.level[v - 1], c = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => {
      const k = (j + b * e) * S + i + a * e, key = k * 256 + v, had = id.get(key); if (had !== undefined) return had; const x = (i + a * e) * CELL - HALF, z = (j + b * e) * CELL - HALF, h = landAt(x, z); let near = 1e9, foot: Foot | null = null; for (const f of feet) { const d = Math.hypot(f.x - x, f.z - z) / f.r; if (Math.abs(f.y - y) < 3 && d < near) { near = d; foot = f; } }
      p.push(x, y, -z); k4.push(0, 0, 0, clamp((y - h) / WATER_LOOK.deep, -0.3, 1)); f4.push(foot ? (x - foot.x) / foot.r : 99, foot ? (z - foot.z) / foot.r : 99, foot ? foot.r : 1, W.id[k] === v || h > y - 0.2 ? 0 : -1); lit.push(...at(x, z)); id.set(key, p.length / 3 - 1); return p.length / 3 - 1; });
    o.push(c[0], c[1], c[2], c[1], c[3], c[2]);
  }
  // rivers: bands across the way
  for (const r of W.reaches) { let run = 0; const e = r[r.length - 1], mouth = lakeAt(e[0], e[1]) > -999; // (into a lake it fades)
   
    r.forEach((q, i) => { const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, w = Math.max(q[3] * 0.62, 2.4); if (i) run += Math.hypot(q[0] - r[i - 1][0], q[1] - r[i - 1][1]) / Math.max(0.5, (q[5] + r[i - 1][5]) / 2);
      const wild = clamp((q[5] / Math.sqrt(9.81 * q[4]) / WATER_LOOK.white - 0.55) * 0.8) * 0.9, l = at(q[0], q[1]);
      for (let k = -2; k <= 2; k++) { const u = (k / 2) * w; p.push(q[0] + nx * u, q[2] + 0.12 * (1 - (k / 2) ** 2), -(q[1] + nz * u)); k4.push(u, run, q[5], Math.min(1, (q[4] * 1.5) / WATER_LOOK.deep) * (Math.abs(k) === 2 ? 0 : 1)); f4.push(k / 2, (mouth ? clamp((r.length - 1 - i) / 4) : 1) * clamp((i + 0.3) / 3), 1, Math.max(0.02, wild)); lit.push(...l); }
      if (i) { const c = p.length / 3 - 10; for (let k = 0; k < 4; k++) o.push(c + k, c + k + 1, c + k + 5, c + k + 1, c + k + 6, c + k + 5); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("aK", new THREE.Float32BufferAttribute(k4, 4)); g.setAttribute("aF", new THREE.Float32BufferAttribute(f4, 4)); g.setAttribute("aS", new THREE.Float32BufferAttribute(lit, 2)); g.setIndex(o); return g;
}

/** What all the water knows: seconds, where the eye is (in the desert's own frame), the colour of the haze. */
export interface Shared { uT: { value: number }; uEye: { value: THREE.Vector3 }; uHaze: { value: THREE.Color } }
export const HAZE_GLSL = "float hazy(float d){ return clamp((d - 150.)/8350., 0., 1.); }";

const material = (u: Shared) => new THREE.ShaderMaterial({ uniforms: u as never, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  // (far off the ground is drawn coarser than the beds are wide: there the water is pulled a little towards the eye)
  vertexShader: /* glsl */ `attribute vec4 aK, aF; attribute vec2 aS; varying vec4 vK, vF; varying vec2 vS; varying vec3 vP;
    void main(){ vK = aK; vF = aF; vS = aS; vP = position; vec4 p = modelViewMatrix*vec4(position, 1.); gl_Position = projectionMatrix*p; float d = length(p.xyz), k = aF.w > 0. ? min(.045, max(0., d - 120.)*.00006) : min(.01, d*.00001); vec4 q = projectionMatrix*vec4(p.xyz*(1. - k), 1.); gl_Position.z = q.z/q.w*gl_Position.w; }`,
  fragmentShader: /* glsl */ `uniform float uT; uniform vec3 uEye, uHaze; varying vec4 vK, vF; varying vec2 vS; varying vec3 vP;${FALL_NOISE}${HAZE_GLSL}
    void main(){
      if (vF.w < -.45) discard;
      vec3 I = vP - uEye; float far = length(I); I /= far; float px = length(fwidth(vP.xz)); vec2 gr = vec2(0.); float foam = 0., river = step(.001, vF.w), depth = vK.w;
      vec3 S = vec3(${SUN.map((q) => q.toFixed(4)).join(",")});
      if (river > .5) {
        // the drop that is here now left the spring vK.y seconds ago: the pattern belongs to it
        float a = (vK.y - uT), u = vK.x, k1 = fn(vec2(u*.55, a*1.1)), k2 = fn(vec2(u*1.5 + k1*2., a*2.6 + 7.)), k3 = fn(vec2(u*3.4, a*5. + 3.)), near = clamp(1.4 - px*1.2, 0., 1.);
        float n = k1*.45 + k2*.35 + mix(.5, k3, near)*.20, w = vF.w;
        foam = smoothstep(.78 - .55*w, 1.02 - .45*w, n + .18*w); foam = max(foam, .5*smoothstep(.30, .0, abs(depth - .015)*20.)*smoothstep(.45, .7, k2));
        gr = vec2(k1 - .5, k2 - .5)*(.10 + .35*w);
      } else {
        for (int i = 0; i < 5; i++){ float k = float(i), A = k*2.4 + .7, f = .55*pow(1.7, k); vec2 d = vec2(cos(A), sin(A)); gr += d*cos(dot(vP.xz, d)*f + uT*sqrt(f*9.8)*.55 + 3.*fn(vP.xz*.07 + k*5.))*${WATER_LOOK.ripple.toFixed(3)}*clamp(1.5 - px*f*.6, 0., 1.)*.6; }
        // where water falls in: it boils, foam is carried outwards and dies, rings run off
        float r = length(vF.xy); if (r < 9.) {
          float m = r*vF.z, out_ = sqrt(max(r, .02))*2.2 - uT*.55, an = atan(vF.y, vF.x)*1.2, q = fn(vP.xz*.35 + normalize(vF.xy + 1e-4)*(-uT*1.6))*.6 + fn(vP.xz*.95 + normalize(vF.xy + 1e-4)*(-uT*1.1))*.4;
          foam = smoothstep(.15, .75, q + 1.25 - r*.62); foam = max(foam, smoothstep(.62, .80, q + .28 - r*.045)*smoothstep(8., 2., r)*.5);
          gr += normalize(vF.xy + 1e-4)*sin(m*1.1 - uT*4.2 + q*1.5)*.10*smoothstep(8., 1., r)*clamp(1.5 - px*.7, 0., 1.); }
        foam = max(foam, .5*smoothstep(.022, .0, abs(depth - .02 - .008*sin(uT*.7 + vP.x*.2)))*clamp(1.3 - px*.5, 0., 1.));
      }
      float sun = vS.x, sky = vS.y, d = clamp(depth, 0., 1.), light = .30 + .30*sky + .50*sun;
      vec3 N = normalize(vec3(-gr.x, 1., -gr.y)), R = reflect(I, N); float F = .03 + .97*pow(1. - clamp(dot(-I, N), 0., 1.), 5.), y = max(R.y, 0.);
      vec3 c = mix(vec3(.16,.62,.56), vec3(.010,.255,.315), smoothstep(0., .75, d))*light*1.25;
      vec3 up = mix(vec3(.80,.76,.70), vec3(.24,.46,.72), pow(smoothstep(0., .8, y), .6))*(.25 + .75*sky*sky); c = mix(c, up, F*.85);
      c += vec3(1.,.9,.7)*pow(max(dot(R, S), 0.), 240.)*2.2*sun;
      foam = clamp(foam, 0., 1.); c = mix(c, vec3(.97,.98,.97)*(.42 + .20*sky + .40*sun), foam);
      float a = max(smoothstep(-.004, .05, depth)*mix(.55, .95, smoothstep(.02, .4, d)), foam*smoothstep(-.01, .03, depth + (1. - river)*.0)*.95); a = max(a, F*smoothstep(0., .03, depth));
      if (river > .5) { float e = fn(vec2(vK.x*.5, (vK.y - uT)*1.3)); a *= (1. - smoothstep(.55 + .3*e, .75 + .25*e, abs(vF.x)))*smoothstep(.1, .8, vF.y + (e - .5)*.5); }
      gl_FragColor = vec4(mix(c, uHaze, hazy(far)), a);
    }` });

/** All of it. `lamp`: how much sun (0) and sky (1) reach a place of the grid. */
export function* createWater(lamp: Lamp, haze: [number, number, number]): Generator<void, { group: THREE.Group; feet: Foot[]; update(sec: number, eye: THREE.Vector3): void }> {
  const u: Shared = { uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Color(...haze) } }, group = new THREE.Group(), { meshes, feet } = yield* createFalls(u);
  const m = new THREE.Mesh(surface(lamp, feet), material(u)); m.renderOrder = -1; group.add(m, ...meshes); for (const q of group.children) q.frustumCulled = false; yield;
  return { group, feet, update(sec, eye) { u.uT.value = sec; u.uEye.value.copy(eye); } };
}
