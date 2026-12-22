// void.ts — the inside of the warp, and how one side swallows the other.
//
// What it has to show, at a glance: one space EATS the other. Going in, the void eats real
// space; coming out, real space eats the void. One process, the sides swapped.
//
// The eater is a SPIRAL that winds round your course and turns while it devours you. It lies on a
// wide tube round the course, so it is a thing in the world, not a mask on the screen: far ahead a
// small whirl, then its arms run past you on all sides, grow huge and close behind you. Along the
// tube it is measured by s = asinh(z / R): there a spiral is a straight line and "nearer" is a
// shift, so the whole thing is one outline over an angle, slid along s and turned. An outline has
// no holes and no islands: nothing can come loose from the edge.
//
// The edge is one sharp line that wobbles (owner: well defined, but it wobbles; short arms): slow
// waves run along the arms and out over their tips, smaller where an arm or a gap is thin. "How
// frayed" stands wisps and threads on it, like fur; it is off. Real space is dragged toward the
// edge and a little round with the arms. For this the renderer hands over a picture of real space
// (`needsReal`).
//
// Everything is a pure function of the opening's angle (sim/warp.ts), the warp's seed and the scene's
// clock (so it already turns slowly while the first rip hangs there).

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { NOISE } from "../sky/band.ts";
import * as P from "../../core/params.ts";
import { jitter } from "../../sim/warp.ts";
import { clamp, lerp, smooth } from "../../core/math.ts";

P.group("maw", "Warp border", [
  { id: "maw.size", label: "How wide it passes round you", min: 10, max: 60, step: 1, def: 24, unit: "m" },
  { id: "maw.arms", label: "Spiral: arms", min: 1, max: 6, step: 1, def: 3 },
  { id: "maw.long", label: "Spiral: how far the arms reach past you", min: 0.5, max: 5, step: 0.05, def: 0.9 },
  { id: "maw.wind", label: "Spiral: how far round you an arm winds", min: 0, max: 1.5, step: 0.05, def: 0.25, unit: "turns" },
  { id: "maw.turn", label: "Spiral: how far it turns while it eats you", min: 0, max: 4, step: 0.05, def: 0.6, unit: "turns" },
  { id: "maw.wob", label: "Edge: how much it wobbles", min: 0, max: 1, step: 0.02, def: 0.5 },
  { id: "maw.pace", label: "Edge: how fast it wobbles", min: 0, max: 3, step: 0.05, def: 1 },
  { id: "maw.fray", label: "Edge: how frayed", min: 0, max: 1, step: 0.02, def: 0 },
  { id: "maw.edge", label: "Edge: light", min: 0, max: 3, step: 0.05, def: 1 },
  { id: "maw.drag", label: "What is eaten: how far it is dragged along", min: 0, max: 2, step: 0.05, def: 0.6 },
], { under: "warp" });

/** How full the arms are: 0 = straight-sided points, towards 1 = broad arms with narrow gaps. */
const FAT = "0.4";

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

/** The same black for something in the world that opens into it (the desert's gate): seen through it is the warp itself, by
 *  the way you look and not by where on it you look. uSize: the picture in pixels. */
export const VOID_THROUGH = COMMON.replace("varying vec2 vNdc;", "uniform vec2 uSize;\n#define vNdc (gl_FragCoord.xy/uSize*2. - 1.)");

const VOID = COMMON + /* glsl */ `
void main() { gl_FragColor = vec4(voidCol(viewRay()), 1.); }`;

const EAT = COMMON + /* glsl */ `
uniform mat4 uViewProj;
uniform sampler2D tReal;
uniform float uEater;         // +1: the void eats real space; -1: real space eats the void
uniform vec2 uOff;            // the camera, off the tube's axis
uniform float uR, uRoot, uLong, uArms, uWind, uTurn; // the tube's radius; the spiral: its root and length along s, its arms, how they wind, how far it has turned
uniform vec4 uUneven, uLean;  // no two arms alike: how they are spread round you, how far each one is
uniform float uFray, uWob, uBeat, uEdge, uPull, uSwirl;
uniform vec3 uRim, uSeed;

void main() {
  vec3 ray = viewRay();
  // where this ray meets the tube: the angle round it, and how far along as s = asinh(z/R). In (phi, s) a shape looks
  // the same at any distance, only bigger or smaller, and a straight line is a spiral
  float A = max(dot(ray.xy, ray.xy), 1e-10), B = dot(uOff, ray.xy), C = dot(uOff, uOff) - uR*uR;
  float t = (sqrt(B*B - A*C) - B) / A, z = ray.z * t / uR;
  vec2 q = (uOff + ray.xy * t) / uR;
  float phi = atan(q.y, q.x), s = sign(z) * log(abs(z) + sqrt(z*z + 1.));

  // the arms, unwound: a is the angle in the spiral's own frame, h runs from an arm's root (0) to its tip (1).
  // Eaten is everything below one outline over a, so nothing can ever come loose from it
  float a = phi - uTurn - uWind*(s - uRoot);
  vec2 c1 = vec2(cos(a), sin(a)), c2 = vec2(c1.x*c1.x - c1.y*c1.y, 2.*c1.x*c1.y); // two waves round the ring make the arms uneven
  float b = a + dot(c1, uUneven.xy) + dot(c2, uUneven.zw), db = 1. + dot(c1, vec2(uUneven.y, -uUneven.x)) + 2.*dot(c2, vec2(uUneven.w, -uUneven.z));
  float h = (s - uRoot)/uLong - dot(c1, uLean.xy) - dot(c2, uLean.zw), dh = -dot(c1, vec2(uLean.y, -uLean.x)) - 2.*dot(c2, vec2(uLean.w, -uLean.z));
  vec2 nb = vec2(cos(uArms*b), sin(uArms*b));
  float cs = .985*nb.x, arm = acos(cs)/uArms, da = .985*nb.y/sqrt(1. - cs*cs) * db; // off the arm's middle
  // w: an arm's half width there: all of it at the root (P), a point at the tip
  float P = 3.14159265/uArms, hc = clamp(h, 0., 1.), below = min(h, 0.);
  float w1 = P * (${FAT} - 1. - 2.*${FAT}*hc), w = P*(1. - hc)*(1. + ${FAT}*hc) + w1*(h - hc) + 4.*P*below*below; w1 += 8.*P*below;
  // sd: distance to the edge (negative: inside the eater); g: straight away from it
  vec2 g = vec2(da - w1*dh, 0.); g.y = -uWind*g.x - w1/uLong;
  float n = 1. / length(g), sd = (arm - w) * n; g *= n;

  // frayed: wisps and threads stand on the edge, lying back along the arm like fur in the wind. Each lies on a line
  // u = constant, which runs from an arm's middle out and toward its tip and crosses the edge exactly once, and how far it
  // reaches depends on u only: so all of them are attached. side: which edge of which arm, so no two are alike
  float side = mod(floor(uArms*b/6.2831853 + .5), uArms)*2. + step(0., nb.y), u = s - uRoot*.8 - 1.3*arm; // .8: they creep along the arm
  float px = max(length(vec2(dFdx(sd), dFdy(sd))), 1e-6), pu = length(vec2(dFdx(u), dFdy(u))); px = min(px, .03);
  float far = smoothstep(2.2*uFray + 1.1*uWob + .03, 2.7*uFray + 1.6*uWob + .06, abs(sd)), n2 = 1., n3 = 1.; // far from the edge there is nothing of it
  float n1 = .5 + .25*(sin(5.1*u + side*2.4 + uSeed.x) + sin(8.3*u - side*1.7 + uSeed.y));
  if (far < 1. && uFray > 0.) { vec3 e = vec3(u, side, uRoot*.3) + uSeed; n2 = vnoise(e*vec3(19., 1.37, 1.)); n3 = vnoise(e*vec3(61., 2.71, 3.)); }
  float r2 = (1. - abs(2.*n2 - 1.)) * (1. - smoothstep(.015, .045, pu)), r3 = (1. - abs(2.*n3 - 1.)) * (1. - smoothstep(.003, .009, pu)); // finer than a pixel: gone
  float torn = smoothstep(.25, .75, n1); // torn in some places, nearly whole in others
  float room = max(min(w, P - w), 0.), fray = min(2.*uFray, .45*room); // shorter where an arm or a gap is thin: it must not cut one, nor bridge the other
  // the wobble: three waves of different length that run along the edge at different speeds
  float wob = .58*sin(2.9*u - 2.3*uBeat + side*2.1 + uSeed.x) + .32*sin(5.3*u + 3.4*uBeat - side*1.3 + uSeed.y) + .1*sin(9.7*u - 5.2*uBeat + side*.7 + uSeed.z);
  float d = sd - n * min(uWob, .6*room) * wob - n * fray * (.9*(n1 - .5) + (.12 + .88*torn)*(.9*r2*r2*r2 + (.35 + .6*r2)*r3*r3*r3) - .25);
  px = clamp(.75*length(vec2(dFdx(d), dFdy(d))), px, 9.*px); // the wisps' sides are steep
  float eaten = mix(1. - smoothstep(-px, px, d), step(sd, 0.), far), in_ = max(-d, 0.);

  // what is eaten is dragged to the edge and round with the arms, and its last threads trail on inside
  // (the same distance once more, but smooth across the middle of an arm, or there would be a crease)
  vec2 to = vec2(nb.y*db - w1*dh, 0.); to.y = -uWind*to.x - w1/uLong; float l = sqrt(dot(to, to) + .4);
  float k = clamp(1. - abs(acos(.65*nb.x)/uArms - w)/(l*uPull), 0., 1.); k *= k*(3. - 2.*k);
  vec2 from = vec2(phi, s) - g*min(sd*uEater, 0.)*uEater + to/l*(uEater*uPull*.3*k);
  from.x += uSwirl * k;
  vec4 c = uViewProj * vec4(cos(from.x)*uR - uOff.x, sin(from.x)*uR - uOff.y, .5*(exp(from.y) - exp(-from.y))*uR, 0.);
  float thread = smoothstep(.3, .9, r2*.45 + r3*.6) * max(1.05*exp(-in_/(uFray*.8 + 1e-3)) - .05, 0.) * (1. - far) * min(abs(nb.y)*2.5, 1.);
  float space = uEater > 0. ? 1. - eaten*(1. - thread) : eaten*(1. - .8*thread); // how much of real space shows here
  vec3 col = vec3(0.);
  if (space > .002) {
    // the picture ends at the screen's edge: the closer to it, the less is dragged in from beyond
    vec2 by = c.xy / max(c.w, .02) - vNdc, left = 1. - sign(by)*vNdc; by *= left / (left + abs(by) + 1e-4);
    col = texture2D(tReal, (vNdc + by) * .5 + .5).rgb * space;
  }
  if (space < .998) col += voidCol(ray) * (1. - space);
  // the light of the edge: a thin line where it is whole, a haze of threads where it is torn
  float wl = max(uEdge*.008, px*.5);
  float line = eaten * (1. - far) * min(room*n*12., 1.) * (exp(-in_*in_/(wl*wl))*mix(.7, .3, torn) + .12*thread + .05*exp(-in_/(uFray*.35 + 1e-3)));
  gl_FragColor = vec4(col + uRim*min(uEdge, 1.)*line, 1.);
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
    uOff: { value: new THREE.Vector2() }, uR: { value: 1 }, uRoot: { value: 0 }, uLong: { value: 1 }, uArms: { value: 3 }, uWind: { value: 0 }, uTurn: { value: 0 },
    uUneven: { value: new THREE.Vector4() }, uLean: { value: new THREE.Vector4() }, uFray: { value: 0 }, uWob: { value: 0 }, uBeat: { value: 0 }, uEdge: { value: 0 }, uPull: { value: 1 }, uSwirl: { value: 0 },
    uSeed: { value: new THREE.Vector3() }, uRim: { value: new THREE.Vector3(0.86, 0.9, 0.96) },
  };
  const flat = { vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending };
  const all = new THREE.ShaderMaterial({ ...flat, fragmentShader: VOID, uniforms: u });
  const eat = new THREE.ShaderMaterial({ ...flat, fragmentShader: EAT, uniforms: ue });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), all);
  // a speck outside the screen: the shader is compiled with the title, not in the middle of the first warp
  const warm = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01).translate(3, 3, 0), eat);
  quad.frustumCulled = warm.frustumCulled = false;
  scene.add(quad, warm);

  /** The spiral for an opening of angle r (0 … π), t seconds into the scene. */
  function shape(r: number, seed: number, t: number, entering: boolean) {
    const at = Math.log(Math.tan(clamp(r, 0.002, Math.PI - 0.002) / 2)); // the opening's edge, in the shader's s
    const grown = smooth(clamp((at + 3.2) / 2.4, 0, 1)), way = jitter(seed, 21) > 0 ? 1 : -1;
    const long = lerp(0.5, P.get("maw.long"), grown);
    ue.uR.value = P.get("maw.size"); ue.uArms.value = Math.round(P.get("maw.arms"));
    ue.uLong.value = long; ue.uRoot.value = at - long * 0.5;
    // it turns from the start, faster and faster as it opens (not with the shudder of the first rip: it never turns
    // back), and the arms trail behind the turn, so they sweep outward over you
    ue.uTurn.value = way * 2 * Math.PI * P.get("maw.turn") * ((Math.max(r, 0.2) / Math.PI) ** 0.6 + 0.17 * t) + jitter(seed, 20) * Math.PI;
    ue.uWind.value = (-way * 2 * Math.PI * P.get("maw.wind")) / P.get("maw.long");
    const wave = (v: THREE.Vector4, one: number, two: number, salt: number) => {
      const x = jitter(seed, salt) * Math.PI, y = jitter(seed, salt + 1) * Math.PI;
      v.set(one * Math.sin(x), one * Math.cos(x), two * Math.sin(y), two * Math.cos(y));
    };
    wave(ue.uUneven.value, 0.3, 0.1, 22);
    wave(ue.uLean.value, 0.16, 0.065, 24);
    ue.uFray.value = P.get("maw.fray") * lerp(0.25, 0.4, grown);
    ue.uWob.value = P.get("maw.wob") * lerp(0.35, 0.6, grown);
    ue.uBeat.value = t * 2 * P.get("maw.pace");
    ue.uEdge.value = P.get("maw.edge");
    const drag = P.get("maw.drag") * lerp(0.4, 1, grown) * (entering ? 1 : 0.55); // coming out it is the eater that is bent: less, you want to see where you arrive
    ue.uPull.value = Math.max(0.01, 0.9 * drag);
    ue.uSwirl.value = -way * 0.26 * drag;
    ue.uSeed.value.set((seed * 0.618) % 17, (seed * 0.414) % 13, (seed * 0.732) % 11);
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
        shape(entering ? Math.PI - v.cap.theta : v.cap.theta, v.cap.seed, v.t, entering);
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
