// first — the first planet, kept to compare (variant "planet"): the body you nearly hit when you drop out of warp, then fly above.
// Drawn in the sky pass around a camera at the origin: its size on screen is
// an angle (view.planet.theta), so the warp timeline can make it loom.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { SUN_DIR } from "../sky/index.ts";
import { NOISE } from "../sky/band.ts";
import type { PlanetImpl } from "./index.ts";

const DIST = 1000;
const BASE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0.8, 0.1)); // which face of it you see
const axis = new THREE.Vector3();
const drift = new THREE.Vector3(0.2, 1, 0.1).normalize(); // the clouds' own turn, in the planet's frame

const VERT = /* glsl */ `
varying vec3 vN; varying vec3 vObj; varying vec3 vView;
void main(){
  vObj = position;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.);
  vView = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
varying vec3 vN; varying vec3 vObj; varying vec3 vView;
uniform vec3 uSun;
${NOISE}
// a crisp edge: exactly one pixel wide, whatever the distance
float edge(float x, float at){ float w = fwidth(x) * .75 + 1e-5; return smoothstep(at - w, at + w, x); }
void main(){
  vec3 p = normalize(vObj);
  float fw = length(fwidth(p));                       // one pixel, on the unit sphere
  float land = fbmL(p*2.6 + 2., fw*2.6);
  float rough = fbmL(p*9. + 7., fw*9.);
  float lat = abs(p.y);
  float isLand = edge(land, .53);
  float shore = edge(land, .515) - isLand;            // a thin bright shelf along the coast
  vec3 ocean = mix(vec3(.01,.045,.12), vec3(.02,.1,.2), edge(land, .47));
  ocean += vec3(.03,.12,.16) * shore;
  vec3 ground = mix(vec3(.24,.17,.1), vec3(.47,.36,.22), rough);
  ground = mix(ground, vec3(.16,.2,.11), edge(rough, .58) * (1. - edge(lat, .5)));     // dark scrub
  ground = mix(ground, vec3(.86,.88,.9), edge(lat + (rough - .5)*.25, .74));            // ice
  vec3 col = mix(ocean, ground, isLand);
  vec3 n = normalize(vN);
  float ndl = dot(n, uSun);
  col *= .015 + .985*smoothstep(-.06, .18, ndl);
  // sun glint on open water
  vec3 h = normalize(uSun + vView);
  col += vec3(1.,.9,.75) * pow(max(dot(n, h), 0.), 180.) * (1. - isLand) * .9 * step(0., ndl);
  gl_FragColor = vec4(col, 1.);
}`;

// Clouds: their own shell a little above the ground, turning on their own, so
// they move against the land below. Warped so they swirl; hard-edged tops and gaps.
const CLOUD_FRAG = /* glsl */ `
varying vec3 vN; varying vec3 vObj; varying vec3 vView;
uniform vec3 uSun;
${NOISE}
float edge(float x, float at){ float w = fwidth(x) * .75 + 1e-5; return smoothstep(at - w, at + w, x); }
void main(){
  vec3 p = normalize(vObj);
  float fw = length(fwidth(p));
  vec3 q = p*4.5 + vec3(fbm(p*3.), fbm(p*3. + 5.), 0.) * .8;
  float cl = fbmL(q, fw*4.5);
  float cloud = edge(cl, .6) * .9 + edge(cl, .68) * .1;
  float ndl = dot(normalize(vN), uSun);
  vec3 col = vec3(.93,.95,1.) * (.015 + .985*smoothstep(-.06, .18, ndl));
  gl_FragColor = vec4(col * cloud, cloud);
}`;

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



export function createFirst(): PlanetImpl {
  const scene = new THREE.Scene();
  const sun = { value: new THREE.Vector3(...SUN_DIR) };
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uSun: sun } }),
  );
  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(1.0025, 96, 64),
    new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: CLOUD_FRAG, uniforms: { uSun: sun },
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  clouds.renderOrder = 1;
  const airU = { uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uSun: sun };
  const air = new THREE.Mesh(
    new THREE.SphereGeometry(5000, 48, 24),
    new THREE.ShaderMaterial({
      vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, uniforms: airU,
      side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    }),
  );
  air.frustumCulled = false;
  air.renderOrder = 2;
  scene.add(air);
  const g = new THREE.Group();
  g.add(body, clouds);
  g.rotation.order = "XYZ";
  scene.add(g);
  return {
    scene,
    update(v) {
      const th = Math.min(v.planet.theta, 1.45);
      const R = DIST * Math.sin(th);
      g.visible = air.visible = th > 0.0005;
      airU.uC.value.set(v.planet.dir[0] * DIST, v.planet.dir[1] * DIST, v.planet.dir[2] * DIST);
      airU.uR.value = R;
      g.position.set(v.planet.dir[0] * DIST, v.planet.dir[1] * DIST, v.planet.dir[2] * DIST);
      g.scale.setScalar(R);
      // turning under you as you fly round the orbit: about the axis across your path
      g.quaternion.setFromAxisAngle(axis.set(...v.planet.axis), v.planet.spin).multiply(BASE);
      // the clouds drift on their own, a little against the ground
      clouds.quaternion.setFromAxisAngle(drift, v.planet.spin * 0.12 + v.t * 0.0006);
    },
  };
}
