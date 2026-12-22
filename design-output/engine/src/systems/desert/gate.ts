// gate.ts — the warp gate of the base: a ring big enough for a cruiser, armoured in segments, held by clamps between two
// concrete abutments over a launch trench, under the overhang of a mountain. When it is open you look through it into the
// warp itself. Its middle is the origin; the floor of the bay is 34 m below, the trench's 72 (sim/mission/terrain.ts, GATE).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { VOID_THROUGH } from "../warp/void.ts";
import { FLOOR, GATE } from "../../sim/mission/terrain.ts";

const PIT = -72;
export function createGate(): { group: THREE.Group; update(sec: number, open: number): void } {
  const group = new THREE.Group(), r = GATE.r, R = GATE.R + r, parts: THREE.BufferGeometry[] = [], PI = Math.PI;
  const add = (g: THREE.BufferGeometry, hex: number, m?: THREE.Matrix4) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute("uv"); if (m) q.applyMatrix4(m); q.computeVertexNormals(); const c = new THREE.Color(hex), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); q.setAttribute("color", new THREE.BufferAttribute(a, 3)); parts.push(q); };
  const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z), out = (a: number, k: number, x = 0, z = 0) => new THREE.Matrix4().makeRotationZ(a).multiply(at(x, k, z)); // k metres out from the middle, at the angle a
  const box = (w: number, h: number, d: number, hex: number, m: THREE.Matrix4) => add(new THREE.BoxGeometry(w, h, d), hex, m);
  const DARK = 0x34383e, STEEL = 0x5b6169, LIGHT = 0x8b9095, CONCRETE = 0x8d897f, WORN = 0x716d65, YELLOW = 0xc79a2a, BLACK = 0x1b1c1e;
  const lathe = (p: number[][], hex: number, from = 0, far = PI * 2, n = 144) => { const g = new THREE.LatheGeometry(p.map(([z, k]) => new THREE.Vector2(k, z)), Math.max(2, Math.round((n * far) / (PI * 2))), from, far); g.rotateX(PI / 2); add(g, hex); };
  // the channel, all the way round, and over it the armour, in 24 pieces with gaps; every third one carries an emitter
  lathe([[-r * 0.9, R - r], [r * 0.9, R - r], [r * 0.9, R + r * 0.5], [-r * 0.9, R + r * 0.5], [-r * 0.9, R - r]], DARK);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * PI * 2, L = (PI * 2 / 24) * 0.88, big = i % 3 === 0, h = big ? r * 1.35 : r, k = big ? 1.5 : 1.2, m = (a + L / 2);
    for (const s of [-1, 1]) lathe([[s * r * 0.92, R - r * 0.75], [s * r * k, R - r * 0.45], [s * r * k, R + h * 0.55], [s * r * 0.75, R + h], [0, R + h], [0, R + r * 0.4]], big ? STEEL : LIGHT, a, L);
    const q = -m - PI; // (the lathe counts the other way round)
    if (big) { box(9, 5, r * 2.2, DARK, out(q, R + h + 2)); box(5.4, 7, r * 1.5, STEEL, out(q, R + h + 5)); for (const s of [-1, 1]) { box(3.2, r * 1.1, 1.2, BLACK, out(q, R, 0, s * r * 1.52)); box(1.1, r * 1.5, 0.8, LIGHT, out(q, R, 3.4, s * r * 1.54)); box(1.1, r * 1.5, 0.8, LIGHT, out(q, R, -3.4, s * r * 1.54)); } }
    else for (const s of [-1, 1]) box(6, 0.7, 0.7, DARK, out(q, R + 0.4, 0, s * r * 1.24));
  }
  // cooling pipes round the back
  for (const [k, w] of [[r * 1.1, 0.55], [r * 1.35, 0.35]]) { const g = new THREE.TorusGeometry(R + k, w, 6, 120); add(g, WORN, at(0, 0, -r * 0.9)); }
  // on each side: the abutment, in steps, from the trench up; clamps that hold the ring; catwalks, a stair tower, cables
  for (const s of [-1, 1]) {
    const x = (q: number) => s * q;
    box(24, FLOOR - PIT + 16, 40, CONCRETE, at(x(88), (FLOOR + 16 + PIT) / 2, -2)); box(17, 26, 30, WORN, at(x(92), FLOOR + 27, -3)); box(11, 14, 22, CONCRETE, at(x(95), FLOOR + 46, -3));
    for (let i = 0; i < 6; i++) box(1.6, FLOOR - PIT + 14, 2.4, WORN, at(x(75.4), (FLOOR + 14 + PIT) / 2, -18 + i * 6.6)); // ribs
    box(25, 1.3, 41, DARK, at(x(88), FLOOR + 16.4, -2)); box(17.6, 0.9, 30.6, DARK, at(x(92), FLOOR + 40.3, -3));
    // the clamps: a block on the ring, two rams back to the concrete
    for (const [deg, tx, ty] of [[10, 88, 14], [-14, 82, -16], [-34, 80, -40]] as const) {
      const a = (deg * PI) / 180, px = Math.cos(a) * (R + r), py = Math.sin(a) * (R + r); const spin = new THREE.Matrix4().makeRotationZ(s > 0 ? a : PI - a).setPosition(x(px), py, 0); box(9, 13, r * 3.4, YELLOW, spin); box(10, 9, r * 3.7, DARK, spin);
      for (const z of [-5, 5]) { const A = new THREE.Vector3(x(px + 2), py, z), B = new THREE.Vector3(x(tx), ty, z), D = B.clone().sub(A), g = new THREE.CylinderGeometry(1.7, 1.7, D.length(), 10); add(g, STEEL, new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()), new THREE.Vector3(1, 1, 1))); }
    }
    // the edge of the trench: hazard blocks; a rail behind them
    for (let i = 0; i < 26; i++) box(1.8, 1.1, 3, i % 2 ? YELLOW : BLACK, at(x(77.5), FLOOR + 0.5, 22 + i * 3)); box(0.18, 0.18, 78, LIGHT, at(x(80), FLOOR + 2.4, 60)); box(0.18, 0.18, 78, LIGHT, at(x(80), FLOOR + 1.5, 60)); for (let i = 0; i < 27; i++) box(0.22, 2.4, 0.22, LIGHT, at(x(80), FLOOR + 1.2, 21 + i * 3));
    // the catwalk on the abutment, with its rail, and the stairs
    box(3, 0.4, 40, STEEL, at(x(74.6), FLOOR + 16.6, -2)); box(0.16, 0.16, 40, LIGHT, at(x(73.3), FLOOR + 19, -2)); for (let i = 0; i < 14; i++) box(0.2, 2.4, 0.2, LIGHT, at(x(73.3), FLOOR + 17.8, -21 + i * 3));
    for (let i = 0; i < 4; i++) { const g = new THREE.Matrix4().makeRotationX(i % 2 ? 0.72 : -0.72).setPosition(x(101), FLOOR + 2.2 + i * 4, 22); box(1.6, 0.3, 6, LIGHT, g); box(2, 0.3, 2, STEEL, at(x(101), FLOOR + 4.2 + i * 4, 22 + (i % 2 ? 1 : -1) * 3.2)); }
    for (let i = 0; i < 4; i++) box(0.3, 18, 0.3, STEEL, at(x(i & 1 ? 99.8 : 102.2), FLOOR + 9, i & 2 ? 18 : 26));
    for (let i = 0; i < 3; i++) { const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(x(66 - i * 6), 34 + i * 8, -6), new THREE.Vector3(x(84), 8 + i * 6, -14), new THREE.Vector3(x(92 + i * 2), FLOOR + 52, -8 + i * 3)), 14, 0.7, 6); add(g, BLACK); }
    for (let i = 0; i < 3; i++) { box(5, 6, 7, i % 2 ? LIGHT : STEEL, at(x(90), FLOOR + 19.5, -14 + i * 9)); add(new THREE.CylinderGeometry(3, 3, 9, 14), LIGHT, at(x(98), FLOOR + 4.5, 26 + i * 8)); add(new THREE.CylinderGeometry(3.2, 3.2, 1, 14), DARK, at(x(98), FLOOR + 9.3, 26 + i * 8)); } // capacitors
  }
  // the control room looks down on it from the right
  box(15, 7, 16, LIGHT, at(92, FLOOR + 57, -2)); box(16.4, 1, 17.4, DARK, at(92, FLOOR + 61, -2)); box(0.5, 12, 0.5, STEEL, at(97, FLOOR + 67, -6)); box(0.4, 16, 0.4, STEEL, at(95, FLOOR + 69, -6));
  const all = mergeGeometries(parts)!, body = new THREE.Mesh(all, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25, side: THREE.DoubleSide })); body.scale.z = -1; body.castShadow = body.receiveShadow = true; group.add(body); // (what faces the bay is told as +z above; north is −z here)

  // ── lights: warm windows and floods; and lamps that run out of the gate along the trench, the way you leave ──
  const u = { uT: { value: 0 }, uOpen: { value: 0 } }, lit: THREE.BufferGeometry[] = [];
  const lamp = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number, run = -1) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.deleteAttribute("uv"); g.deleteAttribute("normal"); g.translate(x, y, z); const c = new THREE.Color(hex).convertLinearToSRGB(), n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, run], i * 4); g.setAttribute("aC", new THREE.BufferAttribute(a, 4)); lit.push(g); };
  for (let i = 0; i < 6; i++) lamp(0.2, 2, 2, 84.3, FLOOR + 57.4, -8.5 + i * 2.6, 0xffd9a0); for (let i = 0; i < 5; i++) lamp(2.2, 2, 0.2, 86.6 + i * 2.7, FLOOR + 57.4, 6.1, 0xffd9a0);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) lamp(0.5, 1.2, 2.6, s * 75.7, FLOOR + 13, -17 + i * 7.5, 0xfff2d8); for (const z of [14, -20]) lamp(2.4, 1.4, 0.3, s * 92, FLOOR + 36, z, 0xfff2d8);
    for (let i = 0; i < 22; i++) lamp(0.9, 0.9, 1.8, s * 79, FLOOR + 1, -24 - i * 10 + 40, 0x8fd0ff, i); lamp(0.8, 0.8, 0.8, s * 95, FLOOR + 54, -2, 0xff4030);
  }
  group.add(new THREE.Mesh(mergeGeometries(lit)!, new THREE.ShaderMaterial({ uniforms: u, vertexShader: "attribute vec4 aC; varying vec3 vC; uniform float uT; void main(){ float k = aC.w < 0. ? 1. : .25 + 1.5*pow(max(0., 1. - fract(uT*1.4 - aC.w/22.)*3.), 2.); vC = aC.rgb*k; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }", fragmentShader: "varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); }" })));
  const lamps = new THREE.TorusGeometry(GATE.R + 0.3, 0.7, 8, 192);
  group.add(new THREE.Mesh(lamps, new THREE.ShaderMaterial({ uniforms: u, vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }", fragmentShader: `uniform float uT, uOpen; varying vec2 vP; void main(){ float a = atan(vP.y, vP.x)/6.2831853, q = fract(a*24.), d = step(.12, q)*step(q, .88), run = pow(max(0., 1. - fract(a*2. - uT*.35)*2.2), 2.); gl_FragColor = vec4(mix(vec3(.10,.16,.22), vec3(.62,.86,1.), d*(.25 + .5*uOpen + run)), 1.); }` })));
  // the opening: no picture on a disc but a hole. Through it is the warp, the very same as when you are in it: endless, with no
  // point ahead in it (that comes when you choose where to go). Its edge, while it opens, is one line that wobbles.
  const h = { uT: u.uT, uOpen: u.uOpen, uSize: { value: new THREE.Vector2(1, 1) }, uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uFront: { value: 0 }, uBehind: { value: 0 }, uPix: { value: 0.001 }, uTick: { value: 0 } };
  const hole = new THREE.Mesh(new THREE.CircleGeometry(GATE.R + 0.6, 96), new THREE.ShaderMaterial({ uniforms: h, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    // what is just behind its plane is in the warp already and stays in sight: the nose, going through. So it covers only what
    // lies DEEP metres and more behind it (k is the same for all of it, so it stays a plane)
    vertexShader: `varying vec2 vP; const float DEEP = 26.; void main(){ vP = position.xy; vec4 p = modelViewMatrix*vec4(position, 1.); gl_Position = projectionMatrix*p;
      float d = max(abs(dot((modelViewMatrix*vec4(0., 0., 0., 1.)).xyz, normalize((modelViewMatrix*vec4(0., 0., 1., 0.)).xyz))), .01); gl_Position.z = projectionMatrix[2][2]*p.z + projectionMatrix[3][2]/(1. + DEEP/d); }`,
    fragmentShader: VOID_THROUGH.replace("uniform float uFront, uBehind, uT, uPix, uTick;", "uniform float uFront, uBehind, uPix, uTick; const float uT = 0.;") + `
    uniform float uOpen; varying vec2 vP;
    void main(){
      float R = length(vP)/${GATE.R.toFixed(1)}, a = atan(vP.y, vP.x), w = uTick*.05, e = uOpen*1.08 + (1. - uOpen)*uOpen*.16*(.6*sin(a*3. + w) + .3*sin(a*5. - w*1.7) + .15*sin(a*11. + w*2.3)), px = max(fwidth(R), 1e-4), in_ = e - R;
      if (in_ < -px) discard;
      gl_FragColor = vec4(voidCol(viewRay()) + vec3(.86,.90,.96)*1.6*exp(-in_*in_/(9e-5 + px*px)), smoothstep(-px, px, in_)); // (the line lies on the ring once it is open)
    }` }));
  hole.onBeforeRender = (gl, _s, cam) => { const t = gl.getRenderTarget(); if (t) h.uSize.value.set(t.width, t.height); else gl.getDrawingBufferSize(h.uSize.value); h.uProjInv.value.copy(cam.projectionMatrixInverse); h.uCamWorld.value.copy(cam.matrixWorld); };
  group.add(hole);
  return { group, update(sec, open) { u.uT.value = sec; h.uTick.value = Math.floor(sec * 120) % 997; const k = open * open * (3 - 2 * open); u.uOpen.value = k; hole.visible = k > 0.001; } };
}
