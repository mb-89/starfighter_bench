// photo — the sky as a long-exposure photograph sees it: the galaxy as one big
// band across the sky (one great circle: straight, not arched; the arch in
// photos is the panorama lens), a warm bright core rising from the
// horizon, dark rifts along it, red emission nebulae as distinct features
// (rings, arcs, knots), a violet sky packed with stars, a warm glow hugging the
// planet's limb. Overexposed on purpose.
//
// Generated, not painted: everything comes from this file, a seed and the
// sliders in "Sky". No textures.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import type { SkyImpl } from "./index.ts";
import { NOISE, makeLayer } from "./band.ts";
import { rng, vnorm, type V3 } from "../../core/math.ts";
import * as P from "../../core/params.ts";

P.group("sky", "Sky", [
  { id: "sky.seed", label: "Seed", min: 1, max: 99, step: 1, def: 7 },
  { id: "sky.exposure", label: "Exposure", min: 0.3, max: 3, step: 0.05, def: 0.85 },
  { id: "sky.width", label: "Galaxy band width", min: 0.03, max: 0.4, step: 0.01, def: 0.08, unit: "rad" },
  { id: "sky.rift", label: "Dark rifts", min: 0, max: 1, step: 0.05, def: 0.75 },
  { id: "sky.nebulae", label: "Nebulae", min: 0, max: 8, step: 1, def: 5 },
  { id: "sky.core", label: "Core above the horizon", min: -0.3, max: 0.8, step: 0.01, def: 0.12, unit: "rad" },
  { id: "sky.tilt", label: "Band angle", min: -1.4, max: 1.4, step: 0.02, def: 1.05, unit: "rad" },
]);

const MAXN = 8;

const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uCore; uniform vec3 uN; uniform vec3 uU; // galaxy frame: core, plane normal, along the band
uniform float uWidth; uniform float uRift; uniform float uExp; uniform float uSeed;
uniform vec4 uNeb[${MAXN}]; uniform vec4 uNebK[${MAXN}]; uniform int uNebN;
uniform vec3 uPlanet; uniform float uPlanetTheta;
${NOISE}
vec3 stars(vec3 d, float K, float keep, float sharp, float seed){
  vec3 p = d*K + seed, c = floor(p), r = h33(c);
  if (r.x > keep) return vec3(0.);
  vec3 sp = c + .2 + .6*h33(c + 7.);
  float dist = length(p - sp);
  float b = exp(-dist*dist*sharp) * (.25 + .75*r.y*r.y);
  return mix(vec3(1.,.72,.45), vec3(.65,.78,1.), smoothstep(.2,.8,r.z)) * b;
}
void main(){
  vec3 d = normalize(vDir);
  // galactic coordinates: latitude b across the band, longitude l from the core
  float b = asin(clamp(dot(d, uN), -1., 1.));
  vec3 inPlane = normalize(d - uN*dot(d, uN) + 1e-5);
  float l = atan(dot(inPlane, uU), dot(inPlane, uCore));
  float core = exp(-l*l/.35);
  float w = uWidth * (1. + 1.6*core);                 // the bulge
  vec3 g = vec3(l*2.2, b/uWidth*1.1, uSeed);          // noise stretched along the band
  float clouds = fbm(g*1.8);
  float band = exp(-b*b/(w*w)) * (.35 + .65*smoothstep(.25,.75,clouds));
  float halo = exp(-b*b/(w*w*9.));
  // dark rifts: a wandering lane near the centre line plus torn filaments
  float lane = exp(-pow((b - w*.35*(fbm(vec3(l*1.5, 0., uSeed+3.)) - .5)*2.)/(w*.28), 2.));
  float fil = smoothstep(.5, .78, fbm(vec3(l*7., b/uWidth*4., uSeed+9.)));
  float dark = clamp(uRift * (lane*.85*smoothstep(-.2,.6,clouds) + fil*.6*exp(-b*b/(w*w*1.5))), 0., .95);
  vec3 cBody = mix(vec3(.62,.58,.7), vec3(1.,.72,.5), core);
  vec3 cPink = vec3(.9,.38,.62);
  vec3 col = vec3(.035,.028,.07) + vec3(.06,.04,.1)*halo*(1.+core);   // violet sky, brighter by the band
  col += (cBody*(.45 + .9*core) + cPink*.25*smoothstep(.55,.85,fbm(g*3.1))) * band * (1. - dark);
  col += vec3(1.,.8,.55) * exp(-l*l/.05) * exp(-b*b/(w*w*.5)) * .45 * (1. - dark*.7); // the glowing core
  // nebulae: distinct red features near the band
  for (int i = 0; i < ${MAXN}; i++){
    if (i >= uNebN) break;
    vec4 n = uNeb[i]; vec4 k = uNebK[i];
    float a = acos(clamp(dot(d, n.xyz), -1., 1.)) / n.w;    // distance in its own size
    if (a > 3.) continue;
    float e = fbm(d*28. + float(i)*7.3);
    vec3 red = mix(vec3(1.,.18,.3), vec3(1.,.45,.55), k.w);
    if (k.x < .5){        // round glow with a darker heart (rosette)
      float ring = exp(-pow((a - .62)/.32, 2.)) + .35*exp(-a*a*3.);
      col += red * ring * (.5 + .9*e) * k.z;
    } else if (k.x < 1.5){ // an arc, like a loop seen edge-on
      vec3 t1 = normalize(cross(n.xyz, uN)); vec3 t2 = cross(n.xyz, t1);
      float ang = atan(dot(d, t2), dot(d, t1)) - k.y;
      float arc = exp(-pow((a - 1.)/.09, 2.)) * smoothstep(1.6, .4, abs(ang));
      col += red * arc * (.4 + 1.2*e) * k.z;
    } else {              // a bright knot with a blue reflection companion
      col += red * exp(-a*a*2.5) * (.6 + .8*e) * k.z;
      col += vec3(.35,.55,1.) * exp(-pow(a - .9, 2.)*6.) * .35 * k.z * e;
    }
  }
  // stars: far more than the eye sees, densest along the band; a few bright coloured ones
  float dens = band + halo*.4;
  col += stars(d, 260., .2 + dens*.5, 22., uSeed) * .8;
  col += stars(d, 520., .35 + dens*.6, 20., uSeed + 50.) * .55;
  col += stars(d, 90., .05, 40., uSeed + 90.) * 1.6;
  // warm glow hugging the planet's limb
  float pa = acos(clamp(dot(d, uPlanet), -1., 1.)) - uPlanetTheta;
  if (uPlanetTheta > .001) col += vec3(1.,.55,.22) * exp(-max(pa, 0.)/.06) * .22 * smoothstep(.02, .3, uPlanetTheta);
  // overexposure: a soft shoulder instead of a hard clip
  col = 1. - exp(-col * uExp * 1.3);
  gl_FragColor = vec4(col, 1.);
}`;

const VERT = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

function rotate(v: V3, axis: V3, ang: number): V3 {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis), ang);
  const r = new THREE.Vector3(...v).applyQuaternion(q);
  return [r.x, r.y, r.z];
}

export function createPhotoSky(): SkyImpl {
  const nebs = Array.from({ length: MAXN }, () => new THREE.Vector4());
  const nebK = Array.from({ length: MAXN }, () => new THREE.Vector4());
  const u = {
    uCore: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() },
    uWidth: { value: 0.14 }, uRift: { value: 0.7 }, uExp: { value: 1 }, uSeed: { value: 7 },
    uNeb: { value: nebs }, uNebK: { value: nebK }, uNebN: { value: 0 },
    uPlanet: { value: new THREE.Vector3(0, -1, 0) }, uPlanetTheta: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 64, 32), mat);
  dome.frustumCulled = false;
  const far = makeLayer(1600, 3000, 21, 1.3);
  const near = makeLayer(700, 1600, 22, 1.7);
  const g = new THREE.Group();
  g.add(dome, far, near);

  let key = "";
  function frame() {
    // The galaxy is placed relative to the orbit: its core sits just above the
    // planet's horizon straight ahead, and the band rises from there.
    const coreUp = P.get("sky.core"), tilt = P.get("sky.tilt");
    const core = vnorm([0.18, Math.sin(coreUp) - 0.05, -Math.cos(coreUp)]);
    const n0 = vnorm([1, 0.25, 0.1]); // a band rising roughly vertical
    const n = rotate(n0, core, tilt);
    const along = vnorm([n[1] * core[2] - n[2] * core[1], n[2] * core[0] - n[0] * core[2], n[0] * core[1] - n[1] * core[0]]);
    const k = `${P.get("sky.seed")}|${P.get("sky.nebulae")}|${coreUp}|${tilt}|${P.get("sky.width")}`;
    u.uCore.value.set(...core);
    u.uN.value.set(...n);
    u.uU.value.set(...along);
    u.uWidth.value = P.get("sky.width");
    u.uRift.value = P.get("sky.rift");
    u.uExp.value = P.get("sky.exposure");
    u.uSeed.value = P.get("sky.seed") * 1.37;
    if (k === key) return;
    key = k;
    // nebulae: seeded, scattered along the band within a few widths of it
    const r = rng(P.get("sky.seed") * 7919);
    const N = Math.round(P.get("sky.nebulae"));
    for (let i = 0; i < MAXN; i++) {
      const l = (r() - 0.5) * 2.6; // longitude from the core
      const b = (r() - 0.5) * 2 * P.get("sky.width") * (1.5 + r() * 2);
      let dir = rotate(core, n, l); // along the band
      const side = vnorm([dir[1] * n[2] - dir[2] * n[1], dir[2] * n[0] - dir[0] * n[2], dir[0] * n[1] - dir[1] * n[0]]);
      dir = rotate(dir, side, b); // off it
      const type = Math.floor(r() * 3); // rosette, arc, knot
      const size = type === 1 ? 0.12 + r() * 0.18 : 0.025 + r() * 0.06;
      nebs[i].set(dir[0], dir[1], dir[2], size);
      nebK[i].set(type, r() * Math.PI * 2, 0.35 + r() * 0.5, r());
    }
    u.uNebN.value = N;
  }

  return {
    object: g,
    update(v: View) {
      frame();
      u.uPlanet.value.set(...v.planet.dir);
      u.uPlanetTheta.value = v.planet.theta;
      for (const [p, f] of [[far, 0.05], [near, 0.18]] as const) {
        (p.material as THREE.ShaderMaterial).uniforms.uOff.value.set(-v.sky.x * 6 * f, -v.sky.y * 6 * f, v.sky.travel * f);
      }
    },
    dispose() {
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
    },
  };
}
