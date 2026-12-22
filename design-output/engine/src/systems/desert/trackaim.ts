// trackaim.ts — the bend you are driving, drawn on the road ahead: only on the practice roads. It is worked out with the glider's
// own numbers (foresee, sim/mission/glide.ts) from what the hands do now; so you see that the stick alone does not get round a red
// bend, and how much tighter it gets with the air brake. Green; where it runs into the rail it turns amber, with a cross at the end.
import * as THREE from "three";
import { foresee } from "../../sim/mission/glide.ts";
import { bit, outside, ribbonOf, surface } from "../../sim/mission/track.ts";
import type { Mission } from "../../sim/mission/types.ts";

const N = 72, HALF = 1.5;
/** Whether it is shown: on the road, on one of the three to practise on. */
export const aiming = (m: Mission): boolean => m.gl === 2 && m.mode === 6 && !m.air && !outside(m.hs) && ribbonOf(m.hs).id > 0;
export interface Aim { mesh: THREE.Mesh; update(m: Mission, x: number, z: number, sec: number): void }
export function createAim(): Aim {
  const g = new THREE.BufferGeometry(), pos = new Float32Array((N + 1) * 6), uv = new Float32Array((N + 1) * 4), P = new THREE.BufferAttribute(pos, 3), Q = new THREE.BufferAttribute(uv, 2), idx: number[] = []; P.setUsage(THREE.DynamicDrawUsage); Q.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < N; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2); g.setAttribute("position", P); g.setAttribute("uv", Q); g.setIndex(idx);
  const u = { uT: { value: 0 }, uL: { value: 1 }, uHit: { value: 0 }, uA: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); gl_Position.z -= .0006*gl_Position.w; }", fragmentShader: /* glsl */ `varying vec2 vU; uniform float uT, uL, uHit, uA;
    void main(){ float x = abs(vU.x), y = vU.y, f = fwidth(vU.x) + .02, d = uL - y, fy = fwidth(y) + .05;
      float side = smoothstep(.13 + f, .13, abs(x - .85)), q = mod(y + x*2.2 - uT*46., 14.), arrow = smoothstep(0., fy, q)*smoothstep(4.2 + fy, 4.2, q)*step(x, .72)*clamp(2. - fy*.35, .35, 1.);
      float cross1 = uHit*step(d, 5.)*smoothstep(.22 + f, .22, abs(x - abs(1. - d*.4))), stop = (1. - uHit)*step(d, 1.2);
      vec3 c = mix(vec3(.10, 1., .42), vec3(1., .46, .05), uHit*smoothstep(90., 20., d)); float a = max(side*.85, arrow*.5)*step(uHit*5.4, d) + cross1*1.6 + stop;
      gl_FragColor = vec4(c*a*1.5*uA*smoothstep(7., 26., y)*mix(smoothstep(0., 70., d), 1., uHit), 1.); }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; let then = 0;
  return { mesh, update(m, x0, z0, sec) {
    const show = aiming(m), dt = Math.min(0.1, Math.max(0, sec - then)); then = sec; u.uA.value += ((show ? 1 : 0) - u.uA.value) * (1 - Math.exp(-dt * 9)); mesh.visible = u.uA.value > 0.02; if (!show || !mesh.visible) { if (!show && u.uA.value < 0.02) u.uA.value = 0; return; }
    const { way, hit } = foresee(m, x0, 1.7, z0); if (way.length < 6) { mesh.visible = false; return; } const n = way.length - 1; let L = 0, X = way[0][0], Z = way[0][1];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * n, a = Math.min(n - 1, Math.floor(t)), k = t - a, A = way[a], B = way[a + 1], x = A[0] + (B[0] - A[0]) * k, z = A[1] + (B[1] - A[1]) * k, s = A[2] + (B[2] - A[2]) * k, dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz) || 1, b = bit(s); L += Math.hypot(x - X, z - Z); X = x; Z = z;
      for (const e of [0, 1]) { const o = (e ? 1 : -1) * HALF, px = x + (dz / l) * o, pz = z - (dx / l) * o, v = (px - b.x) * b.fz - (pz - b.z) * b.fx, j = (2 * i + e) * 3; pos[j] = px; pos[j + 1] = surface(b, v) + 0.22; pos[j + 2] = -pz; uv[(2 * i + e) * 2] = e ? 1 : -1; uv[(2 * i + e) * 2 + 1] = L; }
    }
    u.uL.value = L; u.uHit.value = hit ? 1 : 0; u.uT.value = sec % 600; P.needsUpdate = Q.needsUpdate = true;
  } };
}
