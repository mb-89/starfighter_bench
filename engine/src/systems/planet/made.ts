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
import { createAir, AIR_TOP } from "./air.ts";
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
  float Tp = 120., fr = fract(uT/Tp);
  float wB = abs(2.*fr - 1.), wA = 1. - wB;
  float s = zonal(lat)*.0002;
  float a = textureGrad(uCld, uv + vec2(s*fr*Tp, 0.), dx, dy).r;
  float b = textureGrad(uCld, uv + vec2(s*fract(fr + .5)*Tp + .37, 0.), dx, dy).g;
  return ((a - .5)*wA + (b - .5)*wB)/sqrt(wA*wA + wB*wB) + .5;
}
// cumulus: dome-shaped cells (distance to the nearest of jittered points), 1 at a
// cell's middle, 0 at its rim. Faded to its mean once a cell is under ~3 pixels.
float cells(vec3 x, float fw){
  float fade = clamp(1.6 - fw*2.5, 0., 1.);
  if (fade <= 0.) return .45;
  vec3 i = floor(x), f = fract(x);
  float d = 8.;
  for (int k = 0; k < 27; k++){
    vec3 o = vec3(float(k - (k/3)*3) - 1., float((k/3) - (k/9)*3) - 1., float(k/9) - 1.);
    vec3 r = o + .1 + .8*h33(i + o) - f;
    d = min(d, dot(r, r));
  }
  return mix(.45, 1. - sqrt(d), fade);
}
// the ground close up: a mosaic of patches (fields, woods, outcrops). Each patch takes one
// flat colour, the map's at the patch's own middle, so the map's soft blend between two
// texels becomes patches with sharp borders. Returns the colour, the border antialiased.
vec3 patches(vec3 p, float S, float off, float fw, vec2 dx, vec2 dy, out float id){
  vec3 x = p*S + off, i = floor(x), f = fract(x);
  float d1 = 8., d2 = 8.; vec3 c1 = vec3(0.), c2 = vec3(0.);
  for (int k = 0; k < 27; k++){
    vec3 o = vec3(float(k - (k/3)*3) - 1., float((k/3) - (k/9)*3) - 1., float(k/9) - 1.);
    vec3 c = o + .1 + .8*h33(i + o), r = c - f;
    float d = dot(r, r);
    if (d < d1){ d2 = d1; c2 = c1; d1 = d; c1 = c; } else if (d < d2){ d2 = d; c2 = c; }
  }
  id = h13(i + c1);
  // distance to the border between the two nearest, in pixels
  float e = (d2 - d1)/(2.*length(c2 - c1))/(fw*S);
  vec3 a = textureGrad(uAlb, uvOf(normalize((i + c1 - off)/S)), dx, dy).rgb;
  vec3 b = textureGrad(uAlb, uvOf(normalize((i + c2 - off)/S)), dx, dy).rgb;
  return mix((a + b)*.5, a, smoothstep(0., 1., e));
}
// the clouds' detail: clusters and cells, drifting slowly east with the wind
const float C1 = 420., C2 = 1500.;
vec2 cloudCells(vec3 p, float fw){
  vec3 q = p + vec3(-p.z, 0., p.x)*uT*.0000025;
  float a = cells(q*C1 + 3.1, fw*C1), b = cells(q*C2 + 7.7, fw*C2);
  return vec2(a, b);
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
  // the mosaic: on while a patch spans more than ~4 pixels; each patch a shade of its own
  const float S1 = 350., S2 = 1300.;
  float m1 = smoothstep(.3, .15, fw*S1)*need, m2 = smoothstep(.3, .15, fw*S2)*need;
  vec3 ground = A.rgb;
  if (m1 > 0.){
    float id1, id2;
    vec3 pc = patches(p, S1, 5.3, fw, dx, dy, id1);
    pc *= .84 + .32*id1;
    if (m2 > 0.){ patches(p, S2, 9.1, fw, dx, dy, id2); pc *= mix(1., .92 + .16*id2, m2); }
    ground = mix(A.rgb, pc, m1);
  }
  float wet = clamp((ground.g - ground.r)*5. + .2, 0., 1.);   // green: vegetated
  // finer than the patches: woods and clearings (rock and scrub in dry country), down
  // to a few pixels; thresholded, so each speck has a hard edge, antialiased
  for (int l = 0; l < 2; l++){
    float S = l == 0 ? 4200. : 13000.;
    float m = smoothstep(.4, .2, fw*S)*need;
    if (m <= 0.) break;
    vec3 q = p*S + float(l)*17.;
    float v = vnoise(q)*.65 + vnoise(q*2.31 + 5.)*.35;
    float t = smoothstep(-1., 1., (v - .58 + .06*wet)/max(fwidth(v), 1e-4));
    ground *= mix(vec3(1.), mix(vec3(1.1, 1.06, 1.), vec3(.56, .67, .53), wet), t*m);
  }
  // the coast, where the height crosses sea level: one pixel wide at any distance
  float h = NH.a - .5 + d*.012;
  float land = smoothstep(-.5, .5, h/max(fwidth(h), 1e-5));
  // small lakes in low, wet country: crisp dark blobs
  float lake = 0.;
  float mL = smoothstep(.4, .2, fw*2500.)*need;
  if (mL > 0.){
    float v = vnoise(p*2500. + 11.)*.7 + vnoise(p*6100. + 4.)*.3;
    float thr = .79 - .1*wet + 1.5*max(h, 0.);
    lake = smoothstep(-1., 1., (v - thr)/max(fwidth(v), 1e-4))*mL*land*(1. - A.a);
    land *= 1. - lake;
  }
  // the sea: turquoise over the sandy shelf by the coast, with sediment in it; deep blue beyond
  float depth = max(-h, 0.)/1.5 + (vnoise(p*900. + 2.) - .5)*.002;
  vec3 seaC = mix(vec3(.17,.56,.55), vec3(.07,.30,.40), smoothstep(0., .0035, depth));
  seaC = mix(seaC, vec3(.02,.09,.21), smoothstep(.005, .14, depth));
  seaC = mix(seaC, vec3(.03,.10,.15), lake);
  float water = (1. - land)*(1. - A.a);
  vec3 alb = pow(mix(seaC, ground, max(land, A.a)), vec3(2.2));
  if (uReady < .5) alb = vec3(.004,.012,.03);
  // normals: the texture's (no bump from smooth noise close up: soft light-and-dark blotches
  // are what makes ground look mushy; the detail is in the crisp colours above)
  vec3 nO = normalize(mix(p, normalize(NH.xyz*2. - 1.), land*uReady));
  vec3 N = normalize(uRot*nO), G = normalize(uRot*p);
  vec3 sO = transpose(uRot)*uSun;                      // the sun in the planet's frame
  float mu0 = dot(G, uSun);
  vec3 sunC = mix(vec3(1., .55, .3), vec3(1.), smoothstep(-.05, .35, mu0));   // reddened at the terminator
  float dif = max(dot(N, uSun), 0.)*smoothstep(-.12, .05, mu0);
  float lat = asin(clamp(p.y, -1., 1.));
  float thr = mix(.78, .36, uCover);
  float cf = cloudField(uv, lat, dx, dy);
  // density: the weather (texture, the large shapes) broken up by cells; > 0 is cloud.
  // In thick weather the cells only shape the tops; at its edges they break it up.
  vec2 ce = cloudCells(p, fw);
  float D = (cf - thr)*4. + (ce.x - .5)*.9 + (ce.y - .5)*.55;
  float Dw = max(fwidth(D), 1e-4);
  float cl = smoothstep(-Dw, Dw, D)*mix(.75, 1., smoothstep(0., .3, D))*uClouds;
  // the tops have relief: each cell a dome; light on the sun side, shade on the far side
  float Hc = (ce.x*.35/C1 + ce.y*.5/C2);
  vec3 dpx = dFdx(p), dpy = dFdy(p);
  vec3 r1 = cross(dpy, p), r2 = cross(p, dpx);
  float det = dot(dpx, r1);
  vec3 cn = normalize(abs(det)*p - sign(det)*(dFdx(Hc)*r1 + dFdy(Hc)*r2));
  float cLit = max(dot(normalize(uRot*cn), uSun), 0.);
  float thick = smoothstep(-.1, 1.2, D);
  // cloud shadows: where the sun's ray from the ground meets the cloud layer (about 1/1000 of a radius up)
  float mu0o = dot(p, sO);
  vec3 ps = normalize(p + (sO - p*mu0o)/max(mu0o, .08)*.001);
  float cs = cloudField(uvOf(ps), asin(clamp(ps.y, -1., 1.)), dx, dy);
  vec2 css = cloudCells(ps, fw);
  float Ds = (cs - thr)*4. + (css.x - .5)*.9 + (css.y - .5)*.55;
  float shade = 1. - .65*smoothstep(-.05, .1, Ds)*uClouds;
  vec3 sky = vec3(.05,.09,.16)*smoothstep(-.2, .3, mu0);
  vec3 col = alb*(dif*shade*sunC*2.2 + sky);
  vec3 hv = normalize(uSun + vView);
  col += water*sunC*pow(max(dot(G, hv), 0.), 400.)*1.2*step(0., mu0);
  float day = smoothstep(-.1, .3, mu0);
  vec3 cc = vec3(.97)*day*(.18 + .82*cLit)*mix(.72, 1.05, thick)*sunC*2. + vec3(.05,.07,.1)*day;
  col = mix(col, cc, cl);
  // aerial perspective: light from the ground is dimmed by the path through the air
  // (thin overhead, long toward the horizon); air.ts adds the blue it scatters in
  float muV = max(dot(G, vView), .02);
  col *= exp(-15.*min(${AIR_TOP.toFixed(4)}/muV, .25));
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
