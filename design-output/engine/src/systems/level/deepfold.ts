// deepfold.ts — tears in the deep shaft of the mine: holes in the air that look into the warp (render/warpwindow.ts). A tear has a shape that
// never rests, three soft arms, and one sharp thin edge. The three holes that end the way, the two before the queen, the one she hangs in,
// the small ones her limbs come through, and the folds of the room that run at you: all of them are this one shape with other numbers.
import * as THREE from "three";
import { WARP, type Warp } from "../../render/warpwindow.ts";

export interface Tear extends THREE.Mesh { u: { uR: { value: number }; uOpen: { value: number }; uIn: { value: number }; uPoint: { value: number }; uEdge: { value: number }; uT: { value: number }; uSize: { value: number }; uSeed: { value: number }; uRest: { value: number }; /** how far out of focus the picture in it is (steps of its size) */ uSoft: { value: number }; uHole: { value: THREE.Vector4 } } }
const COMMON = /* glsl */ `varying vec2 vP; varying vec3 vV, vM; uniform float uR, uOpen, uIn, uPoint, uEdge, uT, uSize, uSeed, uRest, uSoft; uniform vec4 uHole; ${WARP}
  float tn(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3.-2.*f); vec4 h = fract(sin(vec4(dot(i,vec2(127.1,311.7)), dot(i+vec2(1,0),vec2(127.1,311.7)), dot(i+vec2(0,1),vec2(127.1,311.7)), dot(i+vec2(1,1),vec2(127.1,311.7))))*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
  float rough(vec2 p, float a){ float r = length(p); return .07*sin(a*3. + uT*.31 + uSeed - r*4.) + .05*sin(a*2. - uT*.23 + uSeed*3.) + .07*(tn(vec2(cos(a), sin(a))*2.3 + uSeed*7. + uT*.13) - .5) + .035*(tn(vec2(cos(a), sin(a))*7. + uT*.4) - .5); }`;
/** uR: how large (m), uOpen: how far open, uIn: how bright what is in it is, uPoint: a light in it, far off (0 … 1), uEdge: its edge; uRest: how much its outline wanders */
export function tear(w: Warp, size: number, seed = 0, depthWrite = true): Tear {
  const u = { uR: { value: 10 }, uOpen: { value: 1 }, uIn: { value: 0.6 }, uPoint: { value: 0 }, uEdge: { value: 1 }, uT: { value: 0 }, uSize: { value: size }, uSeed: { value: seed }, uRest: { value: 1 }, uSoft: { value: 0 }, uHole: { value: new THREE.Vector4() } };
  const m = new THREE.ShaderMaterial({ uniforms: { ...u, ...w.u }, transparent: true, depthWrite, side: THREE.DoubleSide, vertexShader: "varying vec2 vP; varying vec3 vV, vM; uniform float uR; void main(){ vP = position.xy*1.5; vec4 q = modelViewMatrix*vec4(position.xy*1.5*uR, 0., 1.); vV = q.xyz; vM = (modelViewMatrix*vec4(0.,0.,0.,1.)).xyz; gl_Position = projectionMatrix*q; }",
    fragmentShader: COMMON + /* glsl */ `
      void main(){ float r = length(vP), a = atan(vP.y, vP.x), e = max(.0, uOpen)*(1. + rough(vP, a)*uRest) - r, w = fwidth(r)*1.1 + .002; if (e < -.28 || uOpen < .004) discard;
        float in0 = smoothstep(-w, w, e), line = exp(-pow(e/(w*1.5 + .006), 2.)), glow = exp(-abs(e)*13.); vec3 c = uSoft > 0. ? warpSoft(vP*uR/uSize, uSoft)*mix(vec3(1.), vec3(.75,.45,.95), .5) : warpSee(vV, vM, uSize)*mix(vec3(1.), vec3(.52,.40,.78), .35); c *= (.35 + .65*smoothstep(0., .32, e))*uIn;
        // the light in it: a point, and what it does to the clouds before it
        float q = length(vP*vec2(1.,1.12)); c += (vec3(1.,.90,.97)*exp(-q*q*70.)*2.4 + vec3(1.,.42,.74)*exp(-q*5.2)*.95 + c*2.2*exp(-q*2.6))*uPoint;
        vec3 o = c*in0 + (vec3(1.,.62,.90)*line*1.5 + vec3(.72,.16,.70)*glow*.40)*uEdge; gl_FragColor = vec4(o, max(in0, clamp(line*uEdge + glow*.35*uEdge, 0., 1.))); if (gl_FragColor.a < .01) discard; }` });
  return Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), { u }) as unknown as Tear;
}
/** A fold of the room that runs at you: it fills the whole shaft; uHole: the way through it (x, y, how wide). Its picture is thin, so one sees the walls behind; its edge is not. */
export function wave(w: Warp, seed = 0): Tear {
  const u = { uR: { value: 1 }, uOpen: { value: 1 }, uIn: { value: 0.6 }, uPoint: { value: 0 }, uEdge: { value: 1 }, uT: { value: 0 }, uSize: { value: 26 }, uSeed: { value: seed }, uRest: { value: 1 }, uSoft: { value: 0 }, uHole: { value: new THREE.Vector4(0, 0, 10, 0) } };
  const m = new THREE.ShaderMaterial({ uniforms: { ...u, ...w.u }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: "varying vec2 vP; varying vec3 vV, vM; uniform vec4 uHole; void main(){ vP = position.xy*95.; float l = length(vP - uHole.xy) - uHole.z; vec4 q = modelViewMatrix*vec4(vP, -14.*(1. - exp(-max(0., l)/26.)), 1.); vV = q.xyz; vM = (modelViewMatrix*vec4(0.,0.,0.,1.)).xyz; gl_Position = projectionMatrix*q; }",
    fragmentShader: COMMON + /* glsl */ `
      void main(){ vec2 p = vP - uHole.xy; float r = length(p), a = atan(p.y, p.x), e = r - uHole.z*(1. + rough(p/uHole.z, a)*.35), w = fwidth(r)*1.1 + .03; if (e < -3.) discard;
        float in0 = smoothstep(-w, w, e), line = exp(-pow(e/(w*1.4 + .30), 2.)), rip = .5 + .5*sin(r*.42 - uT*3. + tn(p*.07)*6.); vec3 c = warpSee(vV, vM, uSize)*uIn*(.45 + .55*rip); float k = in0*(.30 + .42*exp(-e*.045) + .16*rip);
        vec3 o = c*k + vec3(1.,.66,.92)*line*1.6 + vec3(.85,.20,.75)*exp(-abs(e)*.42)*.55*in0; gl_FragColor = vec4(o*uOpen, clamp(k + line, 0., 1.)*uOpen); }` });
  return Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 30, 30), m), { u }) as unknown as Tear;
}
