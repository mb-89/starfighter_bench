// void.ts — the inside of the warp, drawn as a full-screen layer over real
// space, and how one side takes over from the other.
//
// "Eaten" (default): whichever side is opening EATS the other. Its mouth opens ahead; further
// out it bites round holes that grow and run together; what is left between them hangs there
// as scraps and shrinks away. What is about to be eaten cracks and is dragged toward the
// nearest mouth; just inside, its colours still trail in as streaks. Both ways are one
// process: the void eats real space going in, real space eats the void coming out. For this
// the renderer hands over a picture of real space (`needsReal`), so it can be bent.
//
// "Ragged" and "Circle" are the older borders: Real space shows through one round window (the cap: every view ray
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
  { id: "eaten", label: "Eaten", note: "the side that opens eats the other in bites; scraps are left hanging and shrink away, colours are dragged in" },
  { id: "ragged", label: "Ragged", note: "a round hole with short fingers that wrap round you, ragged lips; a circle only when closed or fully open" },
  { id: "circle", label: "Circle", note: "a clean circle all the way" },
], "warp");

const VERT = /* glsl */ `
varying vec2 vNdc;
void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`;

/** The void: almost black, faintly olive, with something vast and slow in it. */
// The void has no colour: greys only (owner: no green tint). Its light on the ship is in ship/index.ts.
const VOID = /* glsl */ `
vec3 voidCol(vec3 ray) {
  vec3 col = vec3(.0115);
  float vast = fbm(ray*1.3 + vec3(0., 0., uT*.02));
  col += vec3(.007) * smoothstep(.35, .7, vast);
  col -= vec3(.006) * smoothstep(.55, .8, fbm(ray*.7 - 3.));
  // grain, seeded by the frame so a paused frame stays still
  col += (h13(vec3(gl_FragCoord.xy, uTick)) - .5) * .012;
  return col * (1. - .35*dot(vNdc, vNdc)); // vignette
}`;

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
${VOID}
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

  vec3 col = voidCol(ray);

  // the rim of the window
  float d = abs(a - th) / max(uPix, 1e-5);
  float rim = uRim * (exp(-d/1.8) * 1.1 + exp(-d/18.) * .25);
  vec3 rimCol = vec3(.78, .92, 1.) * rim;

  vec3 glow = vec3(.92) * (pointGlow(ray, vec3(0., 0., -1.), uFront) + pointGlow(ray, vec3(0., 0., 1.), uBehind));
  gl_FragColor = vec4(col * (1. - inside) + rimCol + glow * (1. - inside), 1. - inside);
}`;

const EAT = /* glsl */ `
varying vec2 vNdc;
uniform mat4 uProjInv, uCamWorld, uViewProj;
uniform sampler2D tReal;
uniform float uR;      // how far the mouth has opened, 0 … pi
uniform float uEater;  // +1: the void eats real space; -1: real space eats the void
uniform float uRim, uFront, uBehind, uT, uPix, uTick;
uniform vec3 uSeed;
${NOISE}
${VOID}
const vec3 AHEAD = vec3(0., 0., -1.);
const float S = 6.2;   // bites per radian
/** Real space in a direction (from the picture the renderer took). */
vec3 real(vec3 ray) {
  vec4 c = uViewProj * vec4(ray, 0.);
  return texture2D(tReal, clamp(c.xy / max(c.w, .05) * .5 + .5, .001, .999)).rgb;
}
float pointGlow(vec3 ray, vec3 dir, float b) {
  float a = acos(clamp(dot(ray, dir), -1., 1.)) / uPix;
  return b * (exp(-a*a/2.2) * 1.4 + exp(-a/7.) * .16);
}
vec3 toward(vec3 ray, vec3 q) { vec3 d = q - ray * dot(ray, q); return d / max(length(d), 1e-4); }

void main() {
  vec4 v = uProjInv * vec4(vNdc, 1., 1.);
  vec3 ray = normalize(mat3(uCamWorld) * (v.xyz / v.w));
  float calm = sin(clamp(uR, 0., 3.14159)), grown = smoothstep(.0, .16, uR);

  // the mouth ahead. e: how deep inside the eaten part (radians, negative: not eaten yet);
  // g: the way to the nearest mouth
  float a = acos(clamp(dot(ray, AHEAD), -1., 1.));
  float n1 = fbm(ray * 3.1 + uSeed + uT * .25) - .5, n2 = fbm(ray * 11. - uSeed + uT * .5) - .5;
  float e = uR - a + n1 * min(uR * 1.1, .5) * min(1., calm * 1.6);
  vec3 g = toward(ray, AHEAD);

  // the bites: round holes ahead of the mouth, each opens when the hunger gets there
  float lead = .95 * smoothstep(.07, .7, uR);
  if (lead > 0.) {
    vec3 ip = floor(ray * S);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 c = ip + vec3(float(x), float(y), float(z)), h = h33(c + floor(uSeed * 7.)), p = (c + h) / S;
      float lp = length(p); if (abs(lp - 1.) > .5 / S) continue;
      vec3 q = p / lp;
      float since = uR + lead - acos(clamp(dot(q, AHEAD), -1., 1.)) - h.x * .8;
      if (since <= 0.) continue;
      float size = (.42 + .62 * h.y) / S * smoothstep(0., .5, since) * (1. + .07 * sin(uT * 13. + h.z * 6.28)); // it chews
      float b = size - acos(clamp(dot(ray, q), -1., 1.));
      // run together softly
      float k = .028, t = clamp(.5 + .5 * (b - e) / k, 0., 1.);
      e = mix(e, b, t) + k * t * (1. - t);
      g = normalize(mix(g, toward(ray, q), t) + 1e-5);
    }
  }
  // ragged: torn, not cut
  e += (n2 * .085 + (vnoise(ray * 46. + uSeed) - .5) * .014) * grown * min(1., calm * 3.);
  if (uR <= 0.) e = -1.; else if (uR >= 3.1415) e = 1.;

  float eaten = smoothstep(-uPix, uPix, e), d = abs(e);
  vec3 lip = ray - g * e;                                    // the nearest point of the edge
  float strand = vnoise(lip * 62. + uSeed), strand2 = vnoise(lip * 150.); // the same all along a pull
  float fil = pow(clamp(strand * .75 + strand2 * .4, 0., 1.), 2.4);
  // cracks run ahead of the edge
  float cr = abs(fbm(ray * 8.5 + uSeed * 2.) - .5), cw = max(fwidth(cr), 1e-4);
  float crack = (1. - smoothstep(cw * .6, cw * 1.8 + .004, cr)) * exp(-d / .045);
  float pull = .15 * exp(-d / .06) + .05 * exp(-d / .22);

  vec3 col, rimC;
  if (uEater > 0.) {
    rimC = vec3(.32); // a tired light: it only shows what is left
    // real space, sagging toward the edge, its light going out
    vec3 old = real(normalize(ray - g * pull * (.75 + .5 * strand)));
    old = mix(old, vec3(dot(old, vec3(.3, .5, .2))) * vec3(.86), exp(-d / .07) * .7) * (1. - .55 * exp(-d / .03));
    old += rimC * crack * .4 * uRim;
    // the void, with what it swallowed still trailing in
    vec3 gone = real(normalize(ray - g * (e + .02 + .10 * strand)));
    vec3 now = voidCol(ray) + gone * fil * 2.2 * exp(-e / .15) + rimC * fil * .16 * exp(-e / .05) * uRim;
    now += vec3(.92) * (pointGlow(ray, AHEAD, uFront) + pointGlow(ray, -AHEAD, uBehind));
    col = mix(old, now, eaten);
  } else {
    rimC = vec3(.70, .88, 1.);
    // the void: it has a skin, and the skin lights up and tears before it goes
    vec3 old = voidCol(normalize(ray - g * pull));
    float skin = fbm(normalize(ray - g * pull * 2.) * vec3(17.)) ;
    old += vec3(.32) * smoothstep(.40, .78, skin) * (.35 + .65 * smoothstep(.3, .7, strand)) * exp(-d / .11) + rimC * crack * .45 * uRim;
    old += vec3(.92) * (pointGlow(ray, AHEAD, uFront) + pointGlow(ray, -AHEAD, uBehind));
    // real space pours in: bent at the edge, bright where it is new, threads of void still in it
    vec3 now = real(normalize(ray + g * .12 * exp(-e / .07) * (.6 + .8 * strand)));
    now = now * (1. + 1.2 * exp(-e / .08) * uRim) + rimC * .16 * exp(-e / .10) * uRim;
    now *= 1. - .93 * fil * exp(-e / .10);
    col = mix(old, now, eaten);
  }
  // the edge burns, more in some places than in others
  float hot = .12 + 1.5 * smoothstep(.42, .8, vnoise(lip * 7. + vec3(0., 0., uT * 1.7) + uSeed));
  float px = d / max(uPix, 1e-5);
  col += rimC * uRim * hot * (exp(-px / 1.6) * 1.5 + exp(-d / .011) * .42 + exp(-d / .05) * .07) * step(.0005, uR);
  gl_FragColor = vec4(col, 1.);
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
  const ue = { ...u, tReal: { value: null as THREE.Texture | null }, uViewProj: { value: new THREE.Matrix4() }, uR: { value: 0 }, uEater: { value: 1 } };
  const eat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: EAT, uniforms: ue, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const needsReal = (v: View) => active("border") === "eaten" && v.cap.theta > 0 && v.cap.theta < Math.PI;
  return {
    scene, needsReal,
    update(v, cam, heightPx, tick, real) {
      quad.material = real ? eat : mat;
      if (real) {
        const entering = v.cap.dir[2] > 0; // what is left of real space is behind you: the void eats
        ue.tReal.value = real; ue.uEater.value = entering ? 1 : -1; ue.uR.value = entering ? Math.PI - v.cap.theta : v.cap.theta;
        ue.uViewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      }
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
