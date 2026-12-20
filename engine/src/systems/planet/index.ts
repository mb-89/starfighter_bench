// planet — the body you nearly hit when you drop out of warp, then fly above.
// Drawn in the sky pass around a camera at the origin: its size on screen is
// an angle (view.planet.theta), so the warp timeline can make it loom.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { SUN_DIR } from "../sky/index.ts";
import { NOISE } from "../sky/band.ts";

const DIST = 1000;
const BASE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0.8, 0.1)); // which face of it you see
const axis = new THREE.Vector3();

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
void main(){
  vec3 p = normalize(vObj);
  float land = fbm(p*3.2 + 2.);
  float detail = fbm(p*18.);
  float lat = abs(p.y);
  vec3 ocean = mix(vec3(.02,.07,.16), vec3(.04,.16,.26), detail);
  vec3 ground = mix(vec3(.32,.2,.11), vec3(.55,.42,.26), detail);
  ground = mix(ground, vec3(.85,.88,.9), smoothstep(.72, .86, lat)); // ice caps
  float isLand = smoothstep(.52, .56, land);
  vec3 col = mix(ocean, ground, isLand);
  float cloud = smoothstep(.5, .75, fbm(p*6. + vec3(4.,1.,7.)) * .7 + fbm(p*24.) * .35);
  col = mix(col, vec3(.92,.94,1.), cloud*.85);
  float ndl = dot(normalize(vN), uSun);
  float day = smoothstep(-.08, .25, ndl);
  col *= .03 + .97*day;
  // atmosphere at the limb, lit side only
  float rim = pow(1. - max(dot(normalize(vN), vView), 0.), 3.);
  col += vec3(.3,.55,1.) * rim * (.15 + .85*smoothstep(-.2, .4, ndl));
  gl_FragColor = vec4(col, 1.);
}`;

const HALO_FRAG = /* glsl */ `
varying vec3 vN; varying vec3 vObj; varying vec3 vView;
uniform vec3 uSun;
void main(){
  // back faces of a slightly larger shell: 0 at its edge, ~.26 at the planet's limb
  float f = max(-dot(normalize(vN), vView), 0.);
  float glow = pow(smoothstep(0., .26, f), 2.);
  float lit = smoothstep(-.3, .5, dot(normalize(vN), uSun));
  gl_FragColor = vec4(vec3(.3,.55,1.) * glow * lit * .9, 1.);
}`;

export interface Planet { scene: THREE.Scene; update(v: View): void }

export function createPlanet(): Planet {
  const scene = new THREE.Scene();
  const sun = { value: new THREE.Vector3(...SUN_DIR) };
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uSun: sun } }),
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(1.035, 64, 32),
    new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: HALO_FRAG, uniforms: { uSun: sun },
      side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  const g = new THREE.Group();
  g.add(body, halo);
  g.rotation.order = "XYZ";
  scene.add(g);
  return {
    scene,
    update(v) {
      const th = Math.min(v.planet.theta, 1.45);
      const R = DIST * Math.sin(th);
      g.visible = th > 0.0005;
      g.position.set(v.planet.dir[0] * DIST, v.planet.dir[1] * DIST, v.planet.dir[2] * DIST);
      g.scale.setScalar(R);
      // turning under you as you fly round the orbit: about the axis across your path
      g.quaternion.setFromAxisAngle(axis.set(...v.planet.axis), v.planet.spin).multiply(BASE);
    },
  };
}
