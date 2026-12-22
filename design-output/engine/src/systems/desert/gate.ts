// gate.ts — the warp gate at the base: a ring on two feet, with coils round it, lights that run about it, and in it, when it
// is open, the black of the warp, winding. Its middle is the origin; the ground is 34 m below (sim/mission/terrain.ts, GATE).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FLOOR, GATE } from "../../sim/mission/terrain.ts";

export function createGate(): { group: THREE.Group; update(sec: number, open: number): void } {
  const group = new THREE.Group(), R = GATE.R + GATE.r, r = GATE.r, parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, hex: number, m?: THREE.Matrix4) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute("uv"); if (m) q.applyMatrix4(m); const c = new THREE.Color(hex), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); q.setAttribute("color", new THREE.BufferAttribute(a, 3)); parts.push(q); };
  const turn = (a: number, k: number, x = 0, z = 0) => new THREE.Matrix4().makeRotationZ(a).multiply(new THREE.Matrix4().makeTranslation(x, k, z));
  const WALL = 0xe9ddc8, STEEL = 0x585c63, ORANGE = 0xe07a2c, RED = 0xc23a2a;
  // the ring: a channel, open to the inside, and twelve coils round it
  const shape = [[-r * 0.55, -r * 0.95], [r * 0.55, -r * 0.95], [r, -r * 0.4], [r, r * 0.55], [r * 0.5, r], [-r * 0.5, r], [-r, r * 0.55], [-r, -r * 0.4], [-r * 0.55, -r * 0.95]].map(([z, k]) => new THREE.Vector2(R + k, z));
  { const g = new THREE.LatheGeometry(shape, 96); g.rotateX(Math.PI / 2); add(g, WALL); } // (turned: its axis is z)
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * Math.PI * 2; add(new THREE.BoxGeometry(5.2, r * 2.5, r * 2.5), i % 3 ? STEEL : ORANGE, turn(a, R)); add(new THREE.BoxGeometry(2.4, r * 2.9, r * 2.9), i % 3 ? WALL : RED, turn(a, R)); }
  // the feet, and steps down to the sand
  for (const s of [-1, 1]) {
    const foot = new THREE.CylinderGeometry(4.6, 7.2, 24, 4, 1); foot.rotateY(Math.PI / 4); add(foot, WALL, new THREE.Matrix4().makeTranslation(s * 24, FLOOR + 12, 0));
    add(new THREE.BoxGeometry(11.5, 1.6, 13.5), ORANGE, new THREE.Matrix4().makeTranslation(s * 24, FLOOR + 9, 0)); add(new THREE.BoxGeometry(15, 2.4, 17), STEEL, new THREE.Matrix4().makeTranslation(s * 24, FLOOR + 1.2, 0));
    add(new THREE.BoxGeometry(3, 15, 7), STEEL, new THREE.Matrix4().makeTranslation(s * 25.4, FLOOR + 24, 0));
  }
  const all = mergeGeometries(parts)!, body = new THREE.Mesh(all, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide })); body.castShadow = body.receiveShadow = true; body.frustumCulled = true; group.add(body);
  // lamps along the inner edge, that run round
  const u = { uT: { value: 0 }, uOpen: { value: 0 } }, lamps = new THREE.TorusGeometry(GATE.R + 0.35, 0.42, 8, 120);
  group.add(new THREE.Mesh(lamps, new THREE.ShaderMaterial({ uniforms: u, vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }", fragmentShader: `uniform float uT, uOpen; varying vec2 vP; void main(){ float a = atan(vP.y, vP.x)/6.2831853, k = pow(.5 + .5*cos((a*3. - uT*.35)*6.2831853), 6.); gl_FragColor = vec4(mix(vec3(.35,.75,1.), vec3(1.6,1.9,2.2), max(k, uOpen*.6)), 1.); }` })));
  // the opening
  const disc = new THREE.Mesh(new THREE.CircleGeometry(GATE.R + 0.6, 72), new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }", fragmentShader: /* glsl */ `
    uniform float uT, uOpen; varying vec2 vP;
    void main(){
      float R = length(vP)/${GATE.R.toFixed(1)}, a = atan(vP.y, vP.x), l = log(R + .05), w = a*3. + l*6. + uT*2.2 + .5*sin(a*2. - uT*.9) + .25*sin(a*5. + l*9.), k = .5 + .5*sin(w);
      // black, as the warp is, with bright edges that wind in
      float edge = pow(k, 26.)*1.5 + pow(k, 5.)*.16, rim = smoothstep(.78, 1., R); vec3 c = vec3(.004) + mix(vec3(1.,.92,.80), vec3(.45,.75,1.), smoothstep(.2, .9, R))*edge*smoothstep(.02, .3, R) + vec3(.35,.7,1.1)*rim*rim*.9;
      gl_FragColor = vec4(c, 1. - smoothstep(uOpen*1.05 - .06, uOpen*1.05, R));
    }` })); group.add(disc);
  return { group, update(sec, open) { u.uT.value = sec; const k = open * open * (3 - 2 * open); u.uOpen.value = k; disc.visible = k > 0.001; } };
}
