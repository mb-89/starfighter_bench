// void.ts — the inside of the warp, and how one side swallows the other.
//
// What it has to show, at a glance: one space EATS the other. Going in, the void eats real
// space; coming out, real space eats the void. One process, the sides swapped.
//
// The border is a thing in the world, not a mask on the screen. The eater comes at you from
// straight ahead as a gullet: a wide tube round your course, whose end moves toward you, over
// you and away behind. Far off its end is a small round hole; the closer it gets the more you
// see that the end is not straight: a few big fingers run ahead of the rest, reach past you on
// all sides, swell, and the gaps between them close. All of the drama (a circle when shut, a
// ragged hand when near, a circle again behind you) is perspective, so it has depth and
// parallax for free. Every pixel is one ray against that tube and a distance to a few fingers.
//
// The edge is one solid line, as thick as it is in the world: thin far away, broad next to you,
// broadest where the edge moves fastest. Real space hangs on it like a cloth: near the edge it is
// drawn out toward it, so stars turn into streaks and a planet bends over the lip. For this the
// renderer hands over a picture of real space (`needsReal`).
//
// Everything is a pure function of the opening's angle (sim/warp.ts) and the warp's seed.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { NOISE } from "../sky/band.ts";
import * as P from "../../core/params.ts";
import { jitter } from "../../sim/warp.ts";
import { clamp, lerp, smooth } from "../../core/math.ts";

P.group("maw", "Warp border", [
  { id: "maw.size", label: "How wide it passes round you", min: 10, max: 60, step: 1, def: 24, unit: "m" },
  { id: "maw.fingers", label: "Fingers", min: 3, max: 8, step: 1, def: 5 },
  { id: "maw.reach", label: "Fingers: how far they run ahead", min: 0, max: 4, step: 0.05, def: 1.6 },
  { id: "maw.lag", label: "Gaps: how long they stay open", min: 0, max: 4, step: 0.05, def: 2 },
  { id: "maw.lean", label: "One side comes first", min: 0, max: 1.5, step: 0.05, def: 0.7 },
  { id: "maw.rag", label: "Ragged", min: 0, max: 0.3, step: 0.01, def: 0.14 },
  { id: "maw.curl", label: "Fingers: how much they curl", min: 0, max: 1, step: 0.02, def: 0.6 },
  { id: "maw.line", label: "Border: thickness", min: 0, max: 4, step: 0.05, def: 1.6, unit: "m" },
  { id: "maw.pull", label: "Real space: how far it is dragged", min: 0, max: 1.5, step: 0.02, def: 0.7 },
], { under: "warp" });

const MAX = 8; // fingers

const VERT = /* glsl */ `
varying vec2 vNdc;
void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`;

/** What both shaders share: the view ray and the void. The void has no colour, greys only
 *  (owner: no green tint). Its light on the ship is in ship/index.ts. */
const COMMON = /* glsl */ `
varying vec2 vNdc;
uniform mat4 uProjInv, uCamWorld;
uniform float uFront, uBehind, uT, uPix, uTick;
${NOISE}
vec3 viewRay() { vec4 v = uProjInv * vec4(vNdc, 1., 1.); return normalize(mat3(uCamWorld) * (v.xyz / v.w)); }
float pointGlow(vec3 ray, float z, float b) {
  float a = acos(clamp(ray.z * z, -1., 1.)) / uPix; // angle in pixels
  return b * (exp(-a*a/2.2) * 1.4 + exp(-a/7.) * .16);
}
/** Almost black, with something vast and slow in it; one point ahead, one behind. */
vec3 voidCol(vec3 ray) {
  vec3 p = ray*1.3 + vec3(0., 0., uT*.02), q = ray*.7 - 3.; // large shapes only: a few octaves will do
  float g = .0115 + .007 * smoothstep(.35, .7, .5*vnoise(p) + .25*vnoise(p*2.03 + 1.7) + .125*vnoise(p*4.1 + 9.2) + .06)
                  - .006 * smoothstep(.55, .8, .5*vnoise(q) + .25*vnoise(q*2.03 + 3.1) + .12);
  // grain, seeded by the frame so a paused frame stays still
  g += (h13(vec3(gl_FragCoord.xy, uTick)) - .5) * .012;
  g *= 1. - .35*dot(vNdc, vNdc); // vignette
  return vec3(g + .92 * (pointGlow(ray, -1., uFront) + pointGlow(ray, 1., uBehind)));
}`;

const VOID = COMMON + /* glsl */ `
void main() { gl_FragColor = vec4(voidCol(viewRay()), 1.); }`;

const EAT = COMMON + /* glsl */ `
uniform mat4 uViewProj;
uniform sampler2D tReal;
uniform float uEater;         // +1: the void eats real space; -1: real space eats the void
uniform vec2 uOff;            // the camera, off the tube's axis
uniform float uR, uWeb;       // the tube's radius; how far its end has come (z from the camera, + is behind you)
uniform vec4 uFing[${MAX}];   // each finger: angle, z of the root, z of the tip, half width at the root
uniform float uTip[${MAX}];   // and its half width at the tip
uniform vec2 uCurl;           // how far they curl round (rad), over what length
uniform vec4 uLean;           // the end leans and waves round the tube: amplitude and phase, twice
uniform int uN;
uniform float uLine, uPull, uBlend, uRag;
uniform vec3 uRim, uSeed;

/** The tube is not quite round. */
float wide(float phi) { return 1. + .13*sin(2.*phi + uSeed.x) + .07*sin(3.*phi + uSeed.y); }

void main() {
  vec3 ray = viewRay();
  // where this ray meets the tube
  float A = max(dot(ray.xy, ray.xy), 1e-10), B = dot(uOff, ray.xy), C = dot(uOff, uOff) - uR*uR;
  float t = (sqrt(B*B - A*C) - B) / A;
  vec2 q = uOff + ray.xy * t;
  float phi = atan(q.y, q.x), z = ray.z * t * wide(phi);

  // sd: distance to the edge along the tube (negative: already inside the eater); g: away from it
  vec2 c1 = vec2(cos(phi - uLean.y), sin(phi - uLean.y)), c2 = vec2(cos(2.*phi - uLean.w), sin(2.*phi - uLean.w));
  vec2 g = vec2((uLean.x*c1.y + 2.*uLean.z*c2.y) / uR, 1.);
  float n = 1. / length(g), sd = (z - uWeb - uLean.x*c1.x - uLean.z*c2.x) * n; g *= n;
  // the fingers curl round, all alike, so the gaps between them only ever narrow toward their root: no holes
  float c = (z - uWeb) / uCurl.y; c = max(c, 0.); c = phi - uCurl.x * c*c/(1. + c*c) - .1*sin(2.2*c)/(1. + .3*c*c);
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uN) break;
    vec4 f = uFing[i]; float tip = uTip[i];
    float h = clamp((z - f.y) / (f.z - f.y), 0., 1.);
    vec2 v = vec2(uR * (mod(c - f.x + 3.14159265, 6.2831853) - 3.14159265), z - mix(f.y, f.z, h));
    // full at the root, drawn out to a round tip
    float l = max(length(v), 1e-4), d = l - mix(f.w, tip, h*h*(3. - 2.*h));
    v = normalize(v/l + vec2(0., 6.*h*(1. - h)*(f.w - tip)/(f.z - f.y)));
    float k = clamp(.5 + .5*(sd - d)/uBlend, 0., 1.);
    sd = mix(sd, d, k) - uBlend*k*(1. - k);
    g = mix(g, v, k);
  }
  float len = clamp(length(g), .3, 1.); // small where two edges meet
  // torn, not cut: the edge wavers, by metres, so it shows only when it is near
  sd += uRag * len * (vnoise(vec3(q/uR*3.2, z/uR*1.7) + uSeed) - .5);
  float px = max(length(vec2(dFdx(sd), dFdy(sd))), 1e-6);

  // the side real space is on, and how deep in it
  float eaten = 1. - smoothstep(-.7*px, .7*px, sd), deep = sd * uEater;
  vec3 real = vec3(0.), gone = vec3(0.);
  if (deep > -px) {
    // the cloth: what you see here comes from further away from the edge, the more the nearer it is
    float s = max(1. - max(deep, 0.)/uPull, 0.), off = uPull * .27 * s*s*s * uEater;
    float p2 = phi + g.x*off/uR;
    vec4 c = uViewProj * vec4(uR*cos(p2) - uOff.x, uR*sin(p2) - uOff.y, (z + g.y*off) / wide(p2), 0.);
    vec2 uv = c.xy / max(c.w, .02) * .5 + .5;
    real = texture2D(tReal, uv).rgb;
  }
  if (deep < px) gone = voidCol(ray);
  vec3 col = uEater > 0. ? mix(real, gone, eaten) : mix(gone, real, eaten);
  // the border: one solid line, as thick as the edge moves: broad where it comes at you, thin along a finger's side
  float ahead = max(g.y/len, 0.), w = max(uLine * len * (.28 + .72*ahead*ahead), px * max(1.6, .0024/uPix));
  float line = eaten * smoothstep(-w - .7*px, -w + .7*px, sd);
  gl_FragColor = vec4(mix(col, uRim * (1. - .3*clamp(-sd/w, 0., 1.)), line), 1.);
}`;

export interface Void {
  scene: THREE.Scene;
  /** One side is eating the other: draw real space into a picture and pass it to `update`. */
  needsReal(v: View): boolean;
  update(v: View, cam: THREE.PerspectiveCamera, heightPx: number, tick: number, real?: THREE.Texture): void;
}

export function createVoid(): Void {
  const scene = new THREE.Scene();
  const u = {
    uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
    uFront: { value: 0 }, uBehind: { value: 0 }, uT: { value: 0 }, uPix: { value: 0.001 }, uTick: { value: 0 },
  };
  const ue = {
    ...u,
    uViewProj: { value: new THREE.Matrix4() }, tReal: { value: null as THREE.Texture | null }, uEater: { value: 1 },
    uOff: { value: new THREE.Vector2() }, uR: { value: 1 }, uWeb: { value: 0 },
    uFing: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uTip: { value: new Array(MAX).fill(0) as number[] }, uCurl: { value: new THREE.Vector2(0, 1) }, uLean: { value: new THREE.Vector4() }, uRag: { value: 0 }, uSeed: { value: new THREE.Vector3() }, uN: { value: 0 },
    uLine: { value: 0 }, uPull: { value: 1 }, uBlend: { value: 1 }, uRim: { value: new THREE.Vector3(0.86, 0.9, 0.96) },
  };
  const flat = { vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending };
  const all = new THREE.ShaderMaterial({ ...flat, fragmentShader: VOID, uniforms: u });
  const eat = new THREE.ShaderMaterial({ ...flat, fragmentShader: EAT, uniforms: ue });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), all);
  // a speck outside the screen: the shader is compiled with the title, not in the middle of the first warp
  const warm = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01).translate(3, 3, 0), eat);
  quad.frustumCulled = warm.frustumCulled = false;
  scene.add(quad, warm);

  /** The gullet for an opening of angle r (0 … π). */
  function shape(r: number, seed: number) {
    const R = P.get("maw.size"), n = Math.round(P.get("maw.fingers"));
    // the end of the tube is seen at the angle r: that is where it is
    const D = 1 / Math.tan(clamp(r, 0.002, Math.PI - 0.002)); // in radii ahead of you
    const grown = smooth(clamp((9 - D) / 8, 0, 1));
    ue.uR.value = R; ue.uN.value = n;
    const web = (ue.uWeb.value = -R * (D + P.get("maw.lag") * grown));
    // it does not come evenly: one side leads, like a wave. The angles vary with the seed, but round a pose that
    // reads well: leaving the warp we see the part below and to the right of our course, so two fingers go there
    // and the side they grow from is the one that comes last.
    const turn = -0.25 + 0.4 * jitter(seed, 20), lean = ue.uLean.value.set(R * grown * P.get("maw.lean"), 2.4 + 0.7 * jitter(seed, 24), R * grown * P.get("maw.lean") * 0.45, jitter(seed, 22) * Math.PI);
    const end = (a: number) => web + lean.x * Math.cos(a - lean.y) + lean.z * Math.cos(2 * a - lean.w);
    const gap = (2 * Math.PI * R) / n;
    ue.uCurl.value.set(P.get("maw.curl") * (jitter(seed, 21) > 0 ? 1 : -1), R * 1.8);
    for (let i = 0; i < n; i++) {
      const j = (k: number) => jitter(seed, 30 + i * 7 + k);
      const a = turn + ((i + 0.3 * j(3)) * 2 * Math.PI) / n;
      const go = smooth(clamp((6.5 + j(0) - D) / (5 + j(1)), 0, 1)); // each sets off in its own time
      const swell = smooth(clamp((1.5 - D) / 3.5, 0, 1)); // passing you they swell and the gaps close
      const wide = gap * (0.48 + 0.07 * j(2)) * (0.6 + 0.4 * go + 0.5 * swell);
      const long = R * go * (P.get("maw.lag") + P.get("maw.reach") * (1 + 0.5 * j(4)));
      const root = end(a) - wide * 1.02;
      ue.uFing.value[i].set(a, root, root + wide * 0.5 + long, wide);
      ue.uTip.value[i] = wide * lerp(0.95, 0.24 + 0.05 * j(5) + 0.35 * swell, go);
    }
    ue.uRag.value = P.get("maw.rag") * R * grown;
    ue.uSeed.value.set((seed * 0.618) % 17, (seed * 0.414) % 13, (seed * 0.732) % 11);
    ue.uBlend.value = gap * 0.3 * grown + 1e-3;
    ue.uLine.value = P.get("maw.line");
    ue.uPull.value = Math.max(0.01, P.get("maw.pull") * R * lerp(0.4, 1, grown));
  }

  return {
    scene,
    needsReal: (v) => v.cap.theta > 0 && v.cap.theta < Math.PI,
    update(v, cam, heightPx, tick, real) {
      quad.visible = v.cap.theta < Math.PI; // nothing to draw when all of space is real
      quad.material = real ? eat : all;
      warm.visible = !real;
      if (real) {
        const entering = v.cap.dir[2] > 0; // what is left of real space is behind you: the void eats
        ue.tReal.value = real; ue.uEater.value = entering ? 1 : -1;
        ue.uViewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        shape(entering ? Math.PI - v.cap.theta : v.cap.theta, v.cap.seed);
        // the tube runs along the ship's course, a little to one side; the camera stays well inside it
        const side = jitter(v.cap.seed, 23) * Math.PI, by = ue.uR.value * 0.25;
        const off = ue.uOff.value.set(v.cam.pos[0] - v.ship.pos[0] + by * Math.cos(side), v.cam.pos[1] - v.ship.pos[1] + by * Math.sin(side)), far = off.length(), most = ue.uR.value * 0.55;
        if (far > most) off.multiplyScalar(most / far);
      }
      u.uProjInv.value.copy(cam.projectionMatrixInverse);
      u.uCamWorld.value.copy(cam.matrixWorld);
      u.uFront.value = v.points.front;
      u.uBehind.value = v.points.behind;
      u.uT.value = v.t;
      u.uPix.value = (cam.fov * Math.PI) / 180 / Math.max(1, heightPx);
      u.uTick.value = tick % 997;
    },
  };
}
