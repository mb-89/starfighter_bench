// air — the thin layer of air round the planet, computed per view ray (not
// drawn as a shell). Shared by the planet variants.

import * as THREE from "three";

// The air: a thin layer with a hard top, below your orbit, so you are always above
// it: it never colours the sky over you. Computed per view ray, not drawn as a
// shell. A ray that grazes the planet passes through a long chord of air (the thin
// bright line on the limb); a ray down to the ground passes through a little
// (haze, more toward the horizon). h = how close the ray passes to the centre, in radii.
export const AIR_TOP = 0.006; // radii; the orbit's lowest altitude is above this
const AIR_VERT = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const AIR_FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uC; uniform float uR; uniform vec3 uSun;
const float TOP = ${AIR_TOP.toFixed(4)}, H = .0025;
void main(){
  vec3 ray = normalize(vDir);
  vec3 c = uC / uR;                                  // the centre, in radii from the camera
  float along = dot(c, ray);
  if (along <= 0.) discard;                          // looking away from the planet: no air
  float h = length(c - ray * along);
  float top = 1. + TOP;
  if (h >= top) discard;
  float chord, dens; vec3 at;
  if (h >= 1.) {                                     // grazing past the limb
    chord = 2. * sqrt(top*top - h*h);
    dens = exp(-(h - 1.) / H);
    at = ray * along - c;
  } else {                                           // down to the ground
    float tHit = along - sqrt(1. - h*h);
    at = ray * tHit - c;
    float cosi = max(dot(normalize(at), -ray), .02);
    chord = min(TOP / cosi, 2. * sqrt(top*top - 1.));
    dens = .08;
  }
  float lit = smoothstep(-.2, .3, dot(normalize(at), uSun));
  float air = 1. - exp(-chord * dens * 18.);
  gl_FragColor = vec4(vec3(.32,.58,1.) * air * lit * .8, 1.);
}`;

/** The air as a mesh round the sky camera; set u.uC (centre) and u.uR (radius) each frame. */
export function createAir(sun: { value: THREE.Vector3 }) {
  const u = { uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uSun: sun };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(5000, 48, 24),
    new THREE.ShaderMaterial({
      vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, uniforms: u,
      side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, u };
}
