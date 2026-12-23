// mark.ts — the red border round everything that is an enemy: part of the head-up display, but drawn in the world, so
// that it fits the ship exactly and your own ship covers it. The same meshes once more, a few pixels larger, in plain
// red and pushed behind the ship: all you see of them is the rim.
import * as THREE from "three";

export const markU = { uView: { value: new THREE.Vector2(1, 1) }, uWide: { value: 2 }, uRed: { value: new THREE.Color(0.5, 0.062, 0.04) } };
const mat = new THREE.ShaderMaterial({
  uniforms: markU, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec3 aOut; uniform vec2 uView; uniform float uWide;
    void main(){
      #ifdef USE_INSTANCING
      vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vec3 n = normalMatrix * mat3(instanceMatrix) * aOut;
      #else
      vec4 p = modelViewMatrix * vec4(position, 1.); vec3 n = normalMatrix * aOut;
      #endif
      gl_Position = projectionMatrix * p;
      vec2 q = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * n.xy * uView; float L = length(q);
      gl_Position.xy += (L > 1e-5 ? q / L : vec2(0.)) * uWide * 2. / uView * gl_Position.w;
      // as deep as something well behind it: no line inside the ship, only round it
      vec4 far = projectionMatrix * vec4(p.xy, min(p.z * 1.03 - 30., -1.), 1.); // (a long hull beside you reaches behind the camera: there it must not turn over)
      gl_Position.z = far.z / far.w * gl_Position.w;
    }`,
  fragmentShader: `uniform vec3 uRed; void main(){ gl_FragColor = vec4(uRed, 1.); }`,
});

/** Which way is out at each corner: one direction for all faces that meet there, so that the rim has no gaps. */
function outward(geo: THREE.BufferGeometry) {
  if (geo.getAttribute("aOut")) return;
  const p = geo.getAttribute("position"), n = geo.getAttribute("normal"), out = new Float32Array(p.count * 3), first = new Map<string, number>(), of = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) * 200)},${Math.round(p.getY(i) * 200)},${Math.round(p.getZ(i) * 200)}`; let k = first.get(key); if (k === undefined) first.set(key, (k = i)); of[i] = k;
    out[k * 3] += n.getX(i); out[k * 3 + 1] += n.getY(i); out[k * 3 + 2] += n.getZ(i);
  }
  for (let i = 0; i < p.count; i++) { const k = of[i]; if (k !== i) for (let c = 0; c < 3; c++) out[i * 3 + c] = out[k * 3 + c]; }
  geo.setAttribute("aOut", new THREE.BufferAttribute(out, 3));
}

/** The same for many copies of one shape: it uses their places, and shows as many as `of` does (`follow`). */
export function markAll(of: THREE.InstancedMesh, parent: THREE.Object3D) {
  outward(of.geometry); const q = new THREE.InstancedMesh(of.geometry, mat, 1); q.instanceMatrix = of.instanceMatrix; q.renderOrder = 1; q.frustumCulled = false; parent.add(q);
  return { mesh: q, follow(on = true) { q.count = of.count; q.visible = on && of.visible && of.count > 0; } };
}
export function mark(of: THREE.Mesh) { outward(of.geometry); const q = new THREE.Mesh(of.geometry, mat); q.renderOrder = 1; of.add(q); }
