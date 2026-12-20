// band — a galaxy band across the sky, three nebulae you can tell apart (they
// are landmarks: the rose up ahead, the veil to the left, the ember up left),
// a dense far star layer in the shader and two point layers that drift with
// slight parallax as you fly.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import type { SkyImpl } from "./index.ts";
import { SUN_DIR } from "./index.ts";
import { rng } from "../../core/math.ts";

export const NOISE = /* glsl */ `
float h13(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 h33(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h13(i), h13(i+vec3(1,0,0)), f.x), mix(h13(i+vec3(0,1,0)), h13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i+vec3(0,0,1)), h13(i+vec3(1,0,1)), f.x), mix(h13(i+vec3(0,1,1)), h13(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a*vnoise(p); p = p*2.03 + vec3(1.7,9.2,3.1); a *= .5; } return s; }
// fbm that keeps adding octaves down to the pixel: fw = size of one pixel in p's units.
// Crisp at any distance, no shimmer: octaves finer than a pixel fade to their mean.
float fbmL(vec3 p, float fw){
  float a = .5, s = 0., f = 1.;
  for (int i = 0; i < 18; i++){
    float fade = clamp(1.6 - f*fw*2.5, 0., 1.);
    if (fade <= 0.) { s += a; break; } // the rest of the series averages to about a
    s += a*mix(.5, vnoise(p), fade);
    p = p*2.03 + vec3(1.7,9.2,3.1); a *= .5; f *= 2.03;
  }
  return s;
}
`;

const DOME_FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSun;
${NOISE}
vec3 stars(vec3 d, float K, float keep, float sharp){
  vec3 p = d*K, c = floor(p), r = h33(c);
  if (r.x > keep) return vec3(0.);
  vec3 sp = c + 0.2 + 0.6*h33(c + 7.);
  float dist = length(p - sp);
  float b = exp(-dist*dist*sharp) * (0.25 + 0.75*r.y*r.y);
  return mix(vec3(1.,.82,.62), vec3(.72,.82,1.), r.z) * b;
}
vec3 nebula(vec3 d, vec3 c, float size, vec3 c1, vec3 c2, float seed, float gain){
  float a = acos(clamp(dot(d, c), -1., 1.));
  if (a > size*1.6) return vec3(0.);
  float edge = a + (fbm(d*6. + seed) - .5)*size*1.1;
  float m = 1. - smoothstep(0., size, edge);
  float f = fbm(d*11. + seed*3.);
  float g = fbm(d*23. - seed);
  return mix(c1, c2, smoothstep(.35, .75, g)) * m*m * (.25 + 1.4*f*f) * gain;
}
void main(){
  vec3 d = normalize(vDir);
  vec3 col = vec3(.005, .006, .014);
  // galaxy band along a tilted great circle, warm towards its core
  vec3 n = normalize(vec3(.3, .85, .42));
  float h = dot(d, n);
  float band = exp(-h*h/.02), wide = exp(-h*h/.1);
  float core = pow(max(dot(d, normalize(vec3(-.55, .25, -.8))), 0.), 4.);
  float cl = fbm(d*4.);
  float lanes = smoothstep(.55, .78, fbm(d*7. + 3.1)) * exp(-h*h/.004);
  vec3 bc = mix(vec3(.4, .48, .72), vec3(1., .76, .5), core);
  col += bc * (band*(.1 + .28*cl) + wide*.035) * (.5 + 1.6*core) * (1. - .45*lanes);
  // three nebulae, each its own colour and shape
  col += nebula(d, normalize(vec3(.45, .35, -.82)), .3, vec3(.62,.08,.3), vec3(1.,.42,.5), 1.3, .55);   // rose
  col += nebula(d, normalize(vec3(-.75, .05, -.66)), .42, vec3(.03,.24,.32), vec3(.3,.72,.78), 7.7, .45); // veil
  col += nebula(d, normalize(vec3(-.32, .44, -.84)), .15, vec3(.8,.36,.06), vec3(1.,.78,.36), 4.1, .7);   // ember
  // far stars: sparse bright, dense faint, denser inside the band
  col += stars(d, 170., .16 + band*.2, 14.) * 1.3;
  col += stars(d, 420., .3 + band*.4, 18.) * .55;
  // the sun
  float s = max(dot(d, uSun), 0.);
  col += vec3(1., .93, .82) * (smoothstep(.99985, .99994, s)*8. + pow(s, 600.)*.8 + pow(s, 40.)*.05);
  gl_FragColor = vec4(col, 1.);
}`;

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

const PTS_VERT = /* glsl */ `
uniform vec3 uOff; uniform float uS; uniform float uPx;
attribute float aB;
varying float vB;
void main(){
  vec3 p = mod(position + uOff + uS*.5, uS) - uS*.5;
  float d = length(p);
  vB = aB * smoothstep(uS*.5, uS*.32, d) * smoothstep(30., 120., d);
  gl_PointSize = uPx * (1. + aB*1.6);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const PTS_FRAG = /* glsl */ `
varying float vB;
void main(){
  float r = length(gl_PointCoord - .5);
  gl_FragColor = vec4(vec3(.86, .9, 1.) * vB * smoothstep(.5, 0., r), 1.);
}`;

export function makeLayer(n: number, size: number, seed: number, px: number) {
  const r = rng(seed);
  const pos = new Float32Array(n * 3), b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (r() - 0.5) * size;
    pos[i * 3 + 1] = (r() - 0.5) * size;
    pos[i * 3 + 2] = (r() - 0.5) * size;
    b[i] = Math.pow(r(), 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aB", new THREE.BufferAttribute(b, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: PTS_VERT, fragmentShader: PTS_FRAG,
    uniforms: { uOff: { value: new THREE.Vector3() }, uS: { value: size }, uPx: { value: px } },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 1;
  return pts;
}

export function createBandSky(): SkyImpl {
  const g = new THREE.Group();
  const domeMat = new THREE.ShaderMaterial({
    vertexShader: DOME_VERT, fragmentShader: DOME_FRAG,
    uniforms: { uSun: { value: new THREE.Vector3(...SUN_DIR) } },
    side: THREE.BackSide, depthWrite: false, depthTest: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 64, 32), domeMat);
  dome.renderOrder = 0;
  dome.frustumCulled = false;
  // two drifting layers: far (slow) and near (a little faster)
  const far = makeLayer(1400, 3000, 11, 1.3);
  const near = makeLayer(700, 1600, 12, 1.7);
  g.add(dome, far, near);
  const layers: [THREE.Points, number][] = [[far, 0.05], [near, 0.18]];
  return {
    object: g,
    update(v) {
      for (const [p, f] of layers) {
        (p.material as THREE.ShaderMaterial).uniforms.uOff.value.set(-v.sky.x * 6 * f, -v.sky.y * 6 * f, v.sky.travel * f);
        p.visible = true;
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
