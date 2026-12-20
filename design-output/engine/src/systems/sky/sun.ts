// sun — the star the light comes from, drawn the same over every sky variant.
// We never fly to it, so it is only a direction: a disc with a glow round it,
// far behind everything (the planet pass covers it when the planet is in the way).

import * as THREE from "three";
import { SUN_DIR } from "./index.ts";

const VERT = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSun;
void main(){
  float s = dot(normalize(vDir), uSun);
  if (s < .97) discard;                              // only the patch of sky round it costs anything
  float g = smoothstep(.97, 1., s);
  vec3 col = vec3(1., .93, .82)*(smoothstep(.99985, .99994, s)*8. + pow(s, 600.)*.8 + g*g*g*.08);
  gl_FragColor = vec4(col, 1.);
}`;

export function createSun() {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(3900, 32, 16),
    new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: { uSun: { value: new THREE.Vector3(...SUN_DIR) } },
      side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 10;
  return m;
}
