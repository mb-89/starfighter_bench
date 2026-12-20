// void.ts — the inside of the warp, drawn as a full-screen layer over real
// space. Real space shows through one round window (the cap: every view ray
// within theta of a direction). When theta passes 90° the window's edge sweeps
// over the camera: "a border flicks over you". Two faint points hang in the
// void, one ahead and one behind. The rest is a dark that is not quite black.
//
// Leaving and entering the warp are the same shape: whichever side is opening
// (real space leaving it, the void entering it) grows from a point, with short
// fingers reaching out round you. uSign says which side owns the fingers, and
// each warp's seed moves the noise so no two openings are quite alike.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { NOISE } from "../sky/band.ts";
import { register, active } from "../../core/variants.ts";

register("border", "Warp border", [
  { id: "ragged", label: "Ragged", note: "a round hole with short fingers that wrap round you, ragged lips; a circle only when closed or fully open" },
  { id: "circle", label: "Circle", note: "a clean circle all the way" },
], "warp");

const VERT = /* glsl */ `
varying vec2 vNdc;
void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAG = /* glsl */ `
varying vec2 vNdc;
uniform mat4 uProjInv; uniform mat4 uCamWorld;
uniform vec3 uCapDir; uniform float uTheta; uniform float uRim;
uniform float uFront; uniform float uBehind;
uniform float uT; uniform float uPix; uniform float uTick;
uniform float uRagged; // 0 = perfect circle, 1 = ragged, flimsy edge with short fingers
uniform float uSign;   // +1: the window (real space) is opening; −1: the void is opening round it
uniform vec3 uSeed;    // this warp's offset into the noise
${NOISE}
float pointGlow(vec3 ray, vec3 dir, float b){
  float a = acos(clamp(dot(ray, dir), -1., 1.)) / uPix; // angle in pixels
  return b * (exp(-a*a/2.2) * 1.4 + exp(-a/7.) * .16);
}
void main(){
  vec4 v = uProjInv * vec4(vNdc, 1., 1.);
  vec3 ray = normalize(mat3(uCamWorld) * (v.xyz / v.w));
  float a = acos(clamp(dot(ray, uCapDir), -1., 1.));
  // the edge's angle all round the window: wobbly, with short fingers that writhe.
  // Scaled by sin(theta): a closed point and a fully open window are perfect circles.
  vec3 ax = normalize(cross(uCapDir, vec3(0., 1., 0.)));
  vec3 ay = cross(ax, uCapDir);
  float phi = atan(dot(ray, ay), dot(ray, ax));
  vec2 c = vec2(cos(phi), sin(phi));
  float wob = fbm(vec3(c * 1.7, uT * .9) + uSeed) - .5;
  // short fingers reaching out from the hole, the way it wraps round you; ragged lips.
  // They writhe slower than the edge wobbles (owner: too fast against the rest).
  float fing = pow(smoothstep(.5, .95, vnoise(vec3(c * 6., uT * .55 + 4.) + uSeed * 1.3)), 1.6);
  float lip = (vnoise(vec3(c * 22., uT * .7) + uSeed * 2.1) - .5) * .12;
  float shape = uSign * (wob * .45 + fing * .6 + lip - .05);
  float th = uTheta + uRagged * sin(clamp(uTheta, 0., 3.14159)) * shape;
  // inside the window: real space shows through
  float edge = uPix * 1.5;
  float inside = 1. - smoothstep(th - edge, th + edge, a);
  if (uTheta <= 0.) inside = 0.;

  // the void: almost black, faintly olive, with something vast and slow in it
  vec3 col = vec3(.011, .013, .01);
  float vast = fbm(ray*1.3 + vec3(0., 0., uT*.02));
  col += vec3(.006, .008, .007) * smoothstep(.35, .7, vast);
  col -= vec3(.006) * smoothstep(.55, .8, fbm(ray*.7 - 3.));
  // grain, seeded by the frame so a paused frame stays still
  col += (h13(vec3(gl_FragCoord.xy, uTick)) - .5) * .012;
  col *= 1. - .35*dot(vNdc, vNdc); // vignette

  // the rim of the window
  float d = abs(a - th) / max(uPix, 1e-5);
  float rim = uRim * (exp(-d/1.8) * 1.1 + exp(-d/18.) * .25);
  vec3 rimCol = vec3(.78, .92, 1.) * rim;

  vec3 glow = vec3(.9, .95, .85) * (pointGlow(ray, vec3(0., 0., -1.), uFront) + pointGlow(ray, vec3(0., 0., 1.), uBehind));
  gl_FragColor = vec4(col * (1. - inside) + rimCol + glow * (1. - inside), 1. - inside);
}`;

export interface Void { scene: THREE.Scene; update(v: View, cam: THREE.PerspectiveCamera, heightPx: number, tick: number): void }

export function createVoid(): Void {
  const scene = new THREE.Scene();
  const u = {
    uProjInv: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
    uCapDir: { value: new THREE.Vector3(0, 0, -1) },
    uTheta: { value: 0 },
    uRim: { value: 0 },
    uFront: { value: 0 },
    uBehind: { value: 0 },
    uT: { value: 0 },
    uPix: { value: 0.001 },
    uTick: { value: 0 },
    uRagged: { value: 1 },
    uSign: { value: 1 },
    uSeed: { value: new THREE.Vector3() },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms: u,
    transparent: true, depthTest: false, depthWrite: false,
    // premultiplied-ish: colour adds, alpha covers what is behind
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  return {
    scene,
    update(v, cam, heightPx, tick) {
      u.uProjInv.value.copy(cam.projectionMatrixInverse);
      u.uCamWorld.value.copy(cam.matrixWorld);
      u.uCapDir.value.set(...v.cap.dir);
      u.uTheta.value = v.cap.theta;
      u.uRim.value = v.cap.rim;
      u.uFront.value = v.points.front;
      u.uBehind.value = v.points.behind;
      u.uT.value = v.t;
      u.uPix.value = (cam.fov * Math.PI) / 180 / Math.max(1, heightPx);
      u.uTick.value = tick % 997;
      u.uRagged.value = active("border") === "circle" ? 0 : 1;
      u.uSign.value = v.cap.dir[2] < 0 ? 1 : -1; // window ahead: real space opens; behind: the void does
      const sd = v.cap.seed % 1000;
      u.uSeed.value.set((sd * 0.618) % 17, (sd * 0.414) % 13, (sd * 0.732) % 11);
      // nothing to draw when all of space is real
      quad.visible = !(v.cap.theta >= Math.PI && v.cap.rim <= 0);
    },
  };
}
