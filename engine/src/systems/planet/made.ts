// made — the planet made once from its spec: gen.ts builds the surface (colour,
// normals, height) and the clouds on the CPU in a background worker, at load;
// each frame the shader only lights the textures and carries the clouds on the
// winds. Close up, where a texel is bigger than a pixel, a few octaves of noise
// add what the texture cannot hold (fractal coasts, small relief, ground grain),
// so it stays crisp in low orbit without the cost of generating it all per pixel.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { SUN_DIR } from "../sky/index.ts";
import { NOISE } from "../sky/band.ts";
import { createAir } from "./air.ts";
import { ORBIT_SIDE } from "../../sim/warp.ts";
import { generator } from "./gen.ts";
import type { Planet } from "./index.ts";

/** The planet, as data: same spec, same planet. */
export const SPEC = { seed: 11, sea: 0.62, mountains: 0.9, clouds: 0.45 };

const DIST = 1000;
// Which face of it you see, and where the orbit runs: the orbit's ground track is
// tilted TRACK_INC to the equator (so you fly over the warm and temperate belts,
// not the ice caps), and you arrive at TRACK_START along it (chosen for seed 11:
// a southern coast with land ahead).
const TRACK_INC = 25, TRACK_START = 310;
const BASE = (() => {
  const d = Math.PI / 180, i = TRACK_INC * d, f = TRACK_START * d, S = ORBIT_SIDE;
  const ao = new THREE.Vector3(Math.sin(i), Math.cos(i), 0);                     // the orbit's axis, planet frame
  const no = new THREE.Vector3(Math.cos(i), -Math.sin(i), 0).multiplyScalar(Math.cos(f)).add(new THREE.Vector3(0, 0, Math.sin(f)));
  const aw = new THREE.Vector3(Math.cos(S), Math.sin(S), 0), nw = new THREE.Vector3(-Math.sin(S), Math.cos(S), 0);   // the same, world (in orbit)
  const Mo = new THREE.Matrix4().makeBasis(ao, no, ao.clone().cross(no));
  const Mw = new THREE.Matrix4().makeBasis(aw, nw, aw.clone().cross(nw));
  return new THREE.Quaternion().setFromRotationMatrix(Mw.multiply(Mo.transpose()));
})();
const SURF_W = 2048, CLOUD_W = 1024;

const VERT = /* glsl */ `
varying vec3 vObj; varying vec3 vView;
void main(){
  vObj = position;
  vec4 wp = modelMatrix * vec4(position, 1.);
  vView = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
varying vec3 vObj; varying vec3 vView;
uniform sampler2D uAlb, uNor, uCld;
uniform vec3 uSun; uniform mat3 uRot;       // object -> world
uniform float uT, uCover, uReady, uClouds;
${NOISE}
const float PI = 3.14159265;
vec2 uvOf(vec3 p){ return vec2(atan(p.z, p.x)/(2.*PI) + .5, asin(clamp(p.y, -1., 1.))/PI + .5); }
float zonal(float lat){ return -cos(4.*lat); }
// two cloud fields, each carried by the zonal winds on its own clock, crossfaded (the shear never winds up)
float cloudField(vec2 uv, float lat, vec2 dx, vec2 dy){
  float Tp = 40., fr = fract(uT/Tp);
  float wB = abs(2.*fr - 1.), wA = 1. - wB;
  float s = zonal(lat)*.0012;
  float a = textureGrad(uCld, uv + vec2(s*fr*Tp, 0.), dx, dy).r;
  float b = textureGrad(uCld, uv + vec2(s*fract(fr + .5)*Tp + .37, 0.), dx, dy).g;
  return ((a - .5)*wA + (b - .5)*wB)/sqrt(wA*wA + wB*wB) + .5;
}
void main(){
  vec3 p = normalize(vObj);
  vec2 uv = uvOf(p), uv2 = vec2(fract(uv.x + .5), uv.y);
  // derivatives without the seam: of u and of u shifted by half, the smaller
  vec2 dx = dFdx(uv), dy = dFdy(uv), dx2 = dFdx(uv2), dy2 = dFdy(uv2);
  if (abs(dx2.x) < abs(dx.x)) dx.x = dx2.x;
  if (abs(dy2.x) < abs(dy.x)) dy.x = dy2.x;
  vec4 A = textureGrad(uAlb, uv, dx, dy);
  vec4 NH = textureGrad(uNor, uv, dx, dy);
  float fw = length(fwidth(p)) + 1e-7;                 // one pixel, in radians
  // close up: detail the texture cannot hold, fading in as a texel grows past a pixel
  float need = smoothstep(1., 3., (PI/${(SURF_W / 2).toFixed(1)})/fw)*uReady;
  float d = 0.;
  if (need > 0.) d = (fbmL(p*700. + 3., fw*700.) - .5)*need;
  // the coast, where the height crosses sea level: one pixel wide at any distance
  float h = NH.a - .5 + d*.03;
  float land = smoothstep(-.5, .5, h/max(fwidth(h), 1e-5));
  float depth = max(-h, 0.)/1.5;
  vec3 seaC = mix(vec3(.07,.30,.40), vec3(.02,.09,.21), smoothstep(0., .14, depth));
  float water = (1. - land)*(1. - A.a);
  vec3 alb = pow(mix(seaC, A.rgb*(1. + d*.6*land), max(land, A.a)), vec3(2.2));
  if (uReady < .5) alb = vec3(.004,.012,.03);
  // normals: the texture's, tilted by the detail's own slope (bump from screen derivatives)
  vec3 nO = normalize(mix(p, normalize(NH.xyz*2. - 1.), land*uReady));
  if (need > 0.){
    float H = d*land*.0006;
    vec3 dpx = dFdx(p), dpy = dFdy(p);
    vec3 r1 = cross(dpy, nO), r2 = cross(nO, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det)*(dFdx(H)*r1 + dFdy(H)*r2);
    nO = normalize(abs(det)*nO - grad);
  }
  vec3 N = normalize(uRot*nO), G = normalize(uRot*p);
  vec3 sO = transpose(uRot)*uSun;                      // the sun in the planet's frame
  float mu0 = dot(G, uSun);
  vec3 sunC = mix(vec3(1., .55, .3), vec3(1.), smoothstep(-.05, .35, mu0));   // reddened at the terminator
  float dif = max(dot(N, uSun), 0.)*smoothstep(-.12, .05, mu0);
  float lat = asin(clamp(p.y, -1., 1.));
  float thr = mix(.78, .36, uCover);
  float cf = cloudField(uv, lat, dx, dy);
  float needC = smoothstep(1., 3., (PI/${(CLOUD_W / 2).toFixed(1)})/fw);
  if (needC > 0.) cf += (fbmL(p*350. + vec3(uT*.0004, 0., 7.), fw*350.) - .5)*.14*needC;
  float cw = max(fwidth(cf), .002);
  float cl = (smoothstep(thr - cw, thr + cw, cf)*.55 + smoothstep(thr + .05 - cw, thr + .05 + cw, cf)*.43)*uClouds;
  // cloud shadows: the same field a little toward the sun
  vec3 ps = normalize(p + sO*.012);
  float cs = cloudField(uvOf(ps), asin(clamp(ps.y, -1., 1.)), dx, dy);
  float shade = 1. - .6*smoothstep(thr - .02, thr + .04, cs)*uClouds;
  vec3 sky = vec3(.05,.09,.16)*smoothstep(-.2, .3, mu0);
  vec3 col = alb*(dif*shade*sunC*2.2 + sky);
  vec3 hv = normalize(uSun + vView);
  col += water*sunC*pow(max(dot(G, hv), 0.), 400.)*1.2*step(0., mu0);
  vec3 cc = vec3(.97)*smoothstep(-.1, .3, mu0)*(.35 + .65*max(mu0, 0.))*sunC*2.;
  col = mix(col, cc, cl);
  col = col/(1. + col*.6);
  gl_FragColor = vec4(pow(col, vec3(1./2.2)), 1.);
}`;

type Msg = { type: string; id: number; W: number; H: number; alb?: Uint8Array<ArrayBuffer>; nor?: Uint8Array<ArrayBuffer>; data?: Uint8Array<ArrayBuffer>; f?: number; ms?: number };

// the generator in a worker built from its own source; if the browser refuses, on the page (it yields often)
function startWorker(onmsg: (m: Msg) => void) {
  try {
    const url = URL.createObjectURL(new Blob([`(${generator.toString()})(self);`], { type: "text/javascript" }));
    const w = new Worker(url);
    w.onmessage = (e) => onmsg(e.data);
    return { post: (m: object) => w.postMessage(m), stop: () => w.terminate() };
  } catch {
    const fake: { postMessage: (m: Msg) => void; onmessage?: (e: { data: object }) => void } = { postMessage: (m) => setTimeout(() => onmsg(m), 0) };
    generator(fake);
    return { post: (m: object) => setTimeout(() => fake.onmessage?.({ data: m }), 0), stop: () => {} };
  }
}

function dataTex(W: number, H: number, data: Uint8Array<ArrayBuffer>) {
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** How the made planet is getting on, for the dev panel and checks. */
export const made = { surfaceMs: 0, cloudsMs: 0, surfaceW: 0, ready: false };

export function createMadePlanet(): Planet {
  const scene = new THREE.Scene();
  const sun = { value: new THREE.Vector3(...SUN_DIR) };
  const blank = dataTex(1, 1, new Uint8Array([10, 30, 60, 0]));
  const u = {
    uAlb: { value: blank as THREE.Texture }, uNor: { value: blank as THREE.Texture }, uCld: { value: blank as THREE.Texture },
    uSun: sun, uRot: { value: new THREE.Matrix3() }, uT: { value: 0 },
    uCover: { value: SPEC.clouds }, uReady: { value: 0 }, uClouds: { value: 0 },
  };
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 256, 128), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u }));
  const { mesh: air, u: airU } = createAir(sun);
  scene.add(air, body);

  // coarse surface first (it is there in a moment), then the fine one, then the clouds
  const worker = startWorker((m) => {
    if (m.type === "surface") {
      u.uAlb.value.dispose(); u.uNor.value.dispose();
      u.uAlb.value = dataTex(m.W, m.H, m.alb!);
      u.uNor.value = dataTex(m.W, m.H, m.nor!);
      u.uReady.value = 1;
      made.surfaceMs = m.ms!; made.surfaceW = m.W;
      if (m.W < SURF_W) worker.post({ kind: "surface", spec: SPEC, W: SURF_W, H: SURF_W / 2, id: 1 });
      else worker.post({ kind: "clouds", spec: SPEC, W: CLOUD_W, H: CLOUD_W / 2, id: 1 });
    } else if (m.type === "clouds") {
      u.uCld.value = dataTex(m.W, m.H, m.data!);
      u.uClouds.value = 1;
      made.cloudsMs = m.ms!;
      made.ready = true;
    }
  });
  worker.post({ kind: "surface", spec: SPEC, W: 512, H: 256, id: 1 });

  const rot = new THREE.Matrix4();
  const axis = new THREE.Vector3();
  return {
    scene,
    update(v: View) {
      const th = Math.min(v.planet.theta, 1.45);
      const R = DIST * Math.sin(th);
      body.visible = air.visible = th > 0.0005;
      airU.uC.value.set(v.planet.dir[0] * DIST, v.planet.dir[1] * DIST, v.planet.dir[2] * DIST);
      airU.uR.value = R;
      body.position.copy(airU.uC.value);
      body.scale.setScalar(R);
      // turning under you as you fly round the orbit: about the axis across your path
      body.quaternion.setFromAxisAngle(axis.set(...v.planet.axis), v.planet.spin).multiply(BASE);
      u.uRot.value.setFromMatrix4(rot.makeRotationFromQuaternion(body.quaternion));
      u.uT.value = v.t;
    },
    dispose() {
      worker.stop();
      for (const t of [u.uAlb.value, u.uNor.value, u.uCld.value]) t.dispose();
      body.geometry.dispose();
      (body.material as THREE.Material).dispose();
    },
  };
}
