// photo — the sky as a long-exposure photograph sees it: the galaxy as one big
// band across the sky (one great circle: straight, not arched; the arch in
// photos is the panorama lens), a warm bright core rising from the
// horizon, dark rifts along it, red emission nebulae as distinct features
// (rings, arcs, knots). The band is not a glow laid over the sky: it is stars,
// far more of them where the galaxy is, layer on layer down to the pixel. Where
// there are no stars the sky is black, so the stars pop. Every star is a point
// one or two pixels wide, whatever the resolution: crisp, never a smear.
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
  { id: "sky.seed", label: "Seed", min: 1, max: 99, step: 1, def: 35 },
  { id: "sky.exposure", label: "Exposure", min: 0.2, max: 3, step: 0.05, def: 0.5 },
  { id: "sky.width", label: "Galaxy band width", min: 0.03, max: 0.4, step: 0.01, def: 0.03, unit: "rad" },
  { id: "sky.rift", label: "Dark rifts", min: 0, max: 1, step: 0.05, def: 0.7 },
  { id: "sky.nebulae", label: "Nebulae", min: 0, max: 8, step: 1, def: 4 },
  { id: "sky.core", label: "Core above the horizon", min: -0.3, max: 0.8, step: 0.01, def: 0.25, unit: "rad" },
  { id: "sky.tilt", label: "Band angle", min: -1.4, max: 1.4, step: 0.02, def: -0.04, unit: "rad" },
  { id: "sky.stars", label: "Stars (how many, everywhere)", min: 0, max: 4, step: 0.1, def: 1.3 },
  { id: "sky.dense", label: "Milky Way: how dense its stars", min: 0, max: 3, step: 0.1, def: 1.5 },
  { id: "sky.glow", label: "Milky Way: glow between its stars", min: 0, max: 2, step: 0.05, def: 0.35 },
  { id: "sky.twinkle", label: "Twinkle: how many stars", min: 0, max: 1, step: 0.05, def: 0.4 },
  { id: "sky.twAmp", label: "Twinkle: how strong", min: 0, max: 1, step: 0.05, def: 0.4 },
  { id: "sky.twOften", label: "Twinkle: how often (each star)", min: 0, max: 1, step: 0.05, def: 0.3 },
  { id: "sky.parallax", label: "Parallax of the near stars", min: 0, max: 5, step: 0.1, def: 0.9 },
]);

const MAXN = 8;

const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uCore; uniform vec3 uN; uniform vec3 uU; // galaxy frame: core, plane normal, along the band
uniform float uWidth; uniform float uRift; uniform float uExp; uniform float uSeed;
uniform float uStars; uniform float uDense; uniform float uGlow; uniform float uT;
uniform float uTwN; uniform float uTwA; uniform float uTwO;
uniform vec4 uNeb[${MAXN}]; uniform vec4 uNebK[${MAXN}]; uniform int uNebN;
${NOISE}
// One layer of stars: one chance per cell of a K×K×K grid, shown where the ray
// crosses the cell. A star is a sharp point of about a pixel (pix = radians per
// pixel) with a little bloom round it, bright ones wider. When a layer's cells get
// smaller than a few pixels its stars can no longer be told apart: it fades out,
// and their light is added as what it is then, the light of many stars per pixel
// ("fill"). That is all the Milky Way's glow is: no overlay, just stars.
vec3 stars(vec3 d, float K, float keep, float keepBand, float seed, float pix, float warm, float amp, inout vec3 fill){
  float cellPx = 1. / (K * pix);
  float vis = smoothstep(1.8, 3.4, cellPx);
  vec3 mean = mix(vec3(.85,.82,.8), vec3(1.,.8,.6), warm);
  // only the galaxy's crowds add up to a glow; the few stars elsewhere leave black between them
  fill += mean * keepBand * amp * .3 * uGlow * min(1. / (cellPx * cellPx), 4.) * (1. - vis);
  if (vis <= 0.) return vec3(0.);
  vec3 p = d*K + seed, c = floor(p), r = h33(c);
  if (r.x > keep) return vec3(0.);
  vec3 sp = c + .3 + .4*h33(c + 7.);
  vec3 s = normalize(sp - seed);                            // the star's direction
  if (any(notEqual(floor(s*K + seed), c))) return vec3(0.); // it lives in another cell's patch
  float bright = pow(r.y, 4.);                               // many faint, few bright
  float a = length(d - s) / pix;                             // distance in pixels
  float core = exp(-a*a / (.5 + 1.2*bright));
  float br = min(.13 * cellPx, .9 + 3.5*bright);             // bloom radius, kept inside the cell
  float bloom = exp(-a*a / (br*br)) * (.25 + .5*bright);
  vec3 tint = mix(vec3(1.,.78,.55), vec3(.7,.82,1.), smoothstep(.15,.85,r.z));
  tint = mix(tint, vec3(1.,.8,.6), warm);
  // twinkle: some stars (uTwN) flare and dip now and then (uTwO), never all at once.
  // Driven by the scene's clock, so a paused frame stays still.
  vec3 q = h33(c + 19.);
  float tw = 1.;
  if (q.x < uTwN) {
    float ph = q.y * 6.2832, f = 1.3 + 4.*q.z;
    float when = smoothstep(1. - uTwO, 1., .5 + .5*sin(uT * (.13 + .2*q.z) + ph * 3.));  // its episodes
    float jit = sin(uT * f + ph) * sin(uT * f * 1.73 + ph * 2.) ;                         // the flicker itself
    tw = max(0., 1. + uTwA * when * (jit * 1.4 - .15));
  }
  return tint * (core + bloom) * (.15 + 3.*bright) * amp * vis * tw;
}
void main(){
  vec3 d = normalize(vDir);
  // galactic coordinates: latitude b across the band, longitude l from the core
  float b = asin(clamp(dot(d, uN), -1., 1.));
  vec3 inPlane = normalize(d - uN*dot(d, uN) + 1e-5);
  float l = atan(dot(inPlane, uU), dot(inPlane, uCore));
  float core = exp(-l*l/.35);
  float w = uWidth * (1. + 1.6*core);                 // the bulge
  float clouds = fbm(d * (.9 / uWidth) + uSeed);       // clumps, the same size every way (no streaks)
  float band = exp(-b*b/(w*w)) * (.35 + .65*smoothstep(.25,.75,clouds));
  float halo = exp(-b*b/(w*w*9.));
  // dark rifts: a wandering lane near the centre line plus torn filaments
  float lane = exp(-pow((b - w*.35*(fbm(vec3(l*1.5, 0., uSeed+3.)) - .5)*2.)/(w*.28), 2.));
  float fil = smoothstep(.5, .78, fbm(d * (3. / uWidth) + uSeed + 9.));
  float dark = clamp(uRift * (lane*.85*smoothstep(-.2,.6,clouds) + fil*.6*exp(-b*b/(w*w*1.5))), 0., .95);
  vec3 col = vec3(.0012,.0012,.002);
  // nebulae: distinct red features near the band
  for (int i = 0; i < ${MAXN}; i++){
    if (i >= uNebN) break;
    vec4 n = uNeb[i]; vec4 k = uNebK[i];
    float a = acos(clamp(dot(d, n.xyz), -1., 1.)) / n.w;    // distance in its own size
    if (a > 3.) continue;
    // gas has structure down to the pixel: torn filaments with sharp edges, not a blur
    float pixN = length(fwidth(d)) * .7071 + 1e-6;
    float raw = fbmL(d*36. + float(i)*7.3, pixN*36.);
    float e = smoothstep(.42, .62, raw) * .8 + smoothstep(.62, .66, raw) * .5;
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
  // stars: some everywhere ("Stars"), and far more where the galaxy is ("Milky Way"),
  // thinned by the rifts, densest round the core. Seven layers, coarse and bright to
  // fine and faint (there are always more faint stars than bright ones).
  float pix = length(fwidth(d)) * .7071 + 1e-6;
  float dens = clamp(band * (1. - dark) * (1. + 1.2*core) + halo*.12, 0., 1.5);
  float warm = core * .6 * min(dens, 1.);
  vec3 fill = vec3(0.);
  float K = 90., amp = 1.4;
  for (int i = 0; i < 7; i++){
    float fi = float(i);
    float keepBand = clamp(uDense * dens * (.08 + .13*fi), 0., .95);
    float keep = clamp(uStars * (.025 + .012*fi) + keepBand, 0., .95);
    col += stars(d, K, keep, keepBand, uSeed + fi*41., pix, warm, amp, fill);
    K *= 1.75; amp *= .72;
  }
  col += fill;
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
    uStars: { value: 1.5 }, uDense: { value: 1.5 }, uGlow: { value: 0.4 }, uT: { value: 0 },
    uTwN: { value: 0.25 }, uTwA: { value: 0.6 }, uTwO: { value: 0.35 },
    uWidth: { value: 0.14 }, uRift: { value: 0.7 }, uExp: { value: 1 }, uSeed: { value: 7 },
    uNeb: { value: nebs }, uNebK: { value: nebK }, uNebN: { value: 0 },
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
    u.uStars.value = P.get("sky.stars");
    u.uDense.value = P.get("sky.dense");
    u.uGlow.value = P.get("sky.glow");
    u.uTwN.value = P.get("sky.twinkle");
    u.uTwA.value = P.get("sky.twAmp");
    u.uTwO.value = P.get("sky.twOften");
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
      u.uT.value = v.t % 10000;
      const par = P.get("sky.parallax");
      for (const [p, f0] of [[far, 0.05], [near, 0.18]] as const) {
        const f = f0 * par;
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
