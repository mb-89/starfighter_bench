// thrusters.ts — the eight small rockets that push and turn the ship: one on each of its four diagonal surfaces at the
// rear, and one on each more or less in the middle. Nothing here is acted: the simulation says what acceleration the ship
// really has, and each nozzle fires as hard as its own place on the hull is being pushed the way it can push
//     fire = push · (a + c v + α × r)          a, α: its acceleration, moving and turning; c v: the drag it moves against
// so up lights the lower four, stopping lights the upper four, turning the nose lights them crosswise front and rear, a
// roll lights them crosswise left and right, and any mixture of these comes out by itself.
// The nozzles are not in the ship file: they are set where the diagonal surfaces are found, so any ship gets them.

import * as THREE from "three";

type V = [number, number, number];
/** The acceleration of the ship in its own frame (x right, y up, z back): of its middle in m/s², and turning in rad/s². */
export interface Push { move: V; turn: V }
export interface Thrusters { root: THREE.Group; update(p: Push | undefined, t: number): void; dispose(): void }

interface Site { at: THREE.Vector3; dir: THREE.Vector3 } // where, and which way it blows

/** From this acceleration on a nozzle is fully open (m/s² at its place). */
const FULL = 1000;

const VERT = /* glsl */ `
attribute vec3 aAt, aDir;
attribute vec2 aFire; // how hard, and a number of its own
uniform float uT, uLen;
varying vec2 vUv; varying float vP;
void main() {
  vUv = vec2(position.x * 2.0, position.y); vP = aFire.x;
  float flick = 0.88 + 0.12 * sin(uT * 61.0 + aFire.y * 9.0) * sin(uT * 37.0 + aFire.y * 5.0);
  float len = uLen * (0.35 + 0.65 * aFire.x) * flick, u = position.y;
  vec4 p = modelViewMatrix * vec4(aAt + aDir * (u * len), 1.0);
  vec3 along = normalize((modelViewMatrix * vec4(aDir, 0.0)).xyz), side = cross(along, normalize(p.xyz));
  float k = length(side); side = k > 1e-3 ? side / k : vec3(1.0, 0.0, 0.0);
  p.xyz += side * position.x * uLen * (0.13 + 0.3 * u) * length(modelViewMatrix[0].xyz);
  gl_Position = aFire.x > 0.01 ? projectionMatrix * p : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec2 vUv; varying float vP;
void main() {
  // (at the very edge the smoothing of the edges asks for places a hair outside: beyond the end 1 - u is below 0, a power of
  // that is no number at all, and it glowed as a row of dots hanging in the air)
  float x = abs(vUv.x), u = clamp(vUv.y, 0.0, 1.0), across = pow(max(0.0, 1.0 - x * x), 1.6), core = pow(max(0.0, 1.0 - x), 3.0) * pow(1.0 - u, 2.0);
  vec3 c = mix(vec3(0.32, 0.55, 1.0), vec3(1.0, 0.97, 0.9), clamp(core * 1.6, 0.0, 1.0));
  gl_FragColor = vec4(c * across * pow(1.0 - u, 1.7) * smoothstep(0.0, 0.03, u) * vP * 1.9 + c * core * vP, 1.0);
}`;

/** The place for a nozzle on the right side near z: the middle of the most diagonal surface that is free there. up: +1 above, −1 below. */
function place(parts: [boolean, THREE.BufferGeometry][], z: number, len: number, up: number, tight = 1): Site | null {
  const reach = len * 0.12, tri: { hull: boolean; p: Float32Array; o: number; n: V }[] = [];
  for (const [hull, g] of parts) {
    const p = g.getAttribute("position").array as Float32Array;
    for (let o = 0; o < p.length; o += 9) {
      if (Math.max(p[o], p[o + 3], p[o + 6]) < 0 || Math.max(p[o + 2], p[o + 5], p[o + 8]) < z - reach - 1 || Math.min(p[o + 2], p[o + 5], p[o + 8]) > z + reach + 1) continue;
      const a = p[o + 3] - p[o], b = p[o + 4] - p[o + 1], c = p[o + 5] - p[o + 2], d = p[o + 6] - p[o], e = p[o + 7] - p[o + 1], f = p[o + 8] - p[o + 2], n: V = [b * f - c * e, c * d - a * f, a * e - b * d], L = Math.hypot(...n);
      if (L > 1e-9 && Math.abs(n[1]) / L > 0.02) tri.push({ hull, p, o, n: [n[0] / L, n[1] / L, n[2] / L] });
    }
  }
  // straight down (or up) on to it at x, z: what is met first
  const hit = (x: number, z: number) => {
    let best: { y: number; hull: boolean; n: V } | null = null;
    for (const { hull, p, o, n } of tri) {
      const ax = p[o], az = p[o + 2], bx = p[o + 3], bz = p[o + 5], cx = p[o + 6], cz = p[o + 8], q = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(q) < 1e-9) continue;
      const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / q, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / q;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const y = p[o + 1] + u * (p[o + 4] - p[o + 1]) + v * (p[o + 7] - p[o + 1]);
      if (!best || (y - best.y) * up > 1e-4) best = { y, hull, n };
    }
    return best;
  };
  const found: { x: number; y: number; z: number; n: V; q: number }[] = [], step = len / 100, room = len * 0.016 * tight;
  for (let dz = -reach; dz <= reach; dz += step) for (let x = len * 0.03 * tight; x < len * 0.2; x += (step / 2) * tight) {
    const h = hit(x, z + dz); if (!h || !h.hull) continue;
    const n = h.n[1] * up < 0 ? (h.n.map((v) => -v) as V) : h.n; // the faces do not all wind the same way
    if (n[0] < 0.25 * tight || Math.abs(n[2]) > 0.3) continue;
    const free = [[room, 0], [-room, 0], [0, room], [0, -room]].every(([a, b]) => { const k = hit(x + a, z + dz + b); return k && k.hull && Math.abs(k.y - h.y + (a * n[0] + b * n[2]) / n[1]) < len * 0.003; });
    if (free) found.push({ x, y: h.y, z: z + dz, n, q: Math.min(n[0], Math.abs(n[1])) - Math.abs(dz) / len });
  }
  if (!found.length) return tight > 0.3 ? place(parts, z, len, up, tight * 0.5) : null; // a slim ship: a narrower surface will do
  const top = found.reduce((a, b) => (b.q > a.q + 1e-6 ? b : a)), row = found.filter((f) => Math.abs(f.z - top.z) < 1e-6 && f.n[0] * top.n[0] + f.n[1] * top.n[1] + f.n[2] * top.n[2] > 0.97), m = row[row.length >> 1];
  return { at: new THREE.Vector3(m.x, m.y, m.z), dir: new THREE.Vector3(...m.n) };
}

/** parts: [is it the hull, its shape]; the ship lies from z0 (nose) to z1 (tail). */
export function createThrusters(parts: [boolean, THREE.BufferGeometry][], z0: number, z1: number): Thrusters {
  const root = new THREE.Group(), len = z1 - z0, sites: Site[] = [];
  root.name = "thrusters";
  for (const z of [z0 + len * 0.47, z0 + len * 0.87]) for (const up of [1, -1]) {
    const s = place(parts, z, len, up); if (!s) continue;
    sites.push(s, { at: s.at.clone().setX(-s.at.x), dir: s.dir.clone().setX(-s.dir.x) });
  }
  const n = sites.length, geo = new THREE.InstancedBufferGeometry(), S = 8, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= S; i++) { pos.push(-0.5, i / S, 0, 0.5, i / S, 0); if (i < S) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(sites.flatMap((s) => s.at.toArray())), 3));
  geo.setAttribute("aDir", new THREE.InstancedBufferAttribute(new Float32Array(sites.flatMap((s) => s.dir.toArray())), 3));
  const fire = new THREE.InstancedBufferAttribute(new Float32Array(sites.flatMap((_, i) => [0, i])), 2); fire.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aFire", fire); geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uT: { value: 0 }, uLen: { value: len * 0.27 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const jets = new THREE.Mesh(geo, mat); jets.frustumCulled = false; jets.renderOrder = 11; root.add(jets);
  // the nozzles themselves: short dark tubes
  const tube = new THREE.CylinderGeometry(len * 0.011, len * 0.008, len * 0.016, 12, 1, true), dark = new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.7, roughness: 0.5, side: THREE.DoubleSide });
  const tubes = new THREE.InstancedMesh(tube, dark, Math.max(1, n)), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), M = new THREE.Matrix4();
  sites.forEach((s, i) => tubes.setMatrixAt(i, M.compose(s.at, q.setFromUnitVectors(up, s.dir), one))); tubes.count = n; root.add(tubes);
  const acc = new THREE.Vector3();
  return {
    root,
    update(p, t) {
      mat.uniforms.uT.value = t;
      sites.forEach((s, i) => {
        let f = 0;
        if (p) { // how much its place on the hull is pushed the way it can push: against the way it blows
          acc.set(...p.turn).cross(s.at); acc.x += p.move[0]; acc.y += p.move[1]; acc.z += p.move[2];
          f = -acc.dot(s.dir) / FULL;
        }
        fire.setX(i, f < 0.04 ? 0 : Math.min(1, f));
      });
      fire.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); tube.dispose(); dark.dispose(); tubes.dispose(); },
  };
}
