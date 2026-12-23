// flesh.ts — what the creatures of the warp are made of: shapes that are grown and not built (Grown: soft tubes and sheets, no edge on
// them), and their skin (fleshMaterial): a dark shell that shines like oil, violet and rose; in it places where there is no skin but an
// opening into where they come from (render/warpwindow.ts), each with a wet lip round it. Used by the queen, her limbs, her young, her eggs,
// the skins across the shaft. To change how all of them look, change it here.
import * as THREE from "three";
import { WARP, type Warp } from "../../render/warpwindow.ts";
import { CUBE, newCube } from "./minelight.ts";
import { clamp } from "../../core/math.ts";

export type V = [number, number, number];
const TAU = Math.PI * 2;
/** Soft shapes. win: how much of an opening there is at a corner (over a half: open); thin: how thin the skin is there (light comes through). */
export class Grown {
  private p: number[] = []; private w: number[] = []; private i: number[] = [];
  private put(v: V, win: number, thin: number) { this.p.push(v[0], v[1], v[2]); this.w.push(win, thin); return this.p.length / 3 - 1; }
  /** A tube along these places [x, y, z, how thick], round it from its right side (a = 0) over T × right (going down: the front; going forward: the top); more: what else there is at (t along, a round it): how much thicker, opening, thin. ends closed. flat: how wide it is against how high */
  tube(path: [number, number, number, number][], round = 14, along = 24, more: (t: number, a: number) => [number, number, number] = () => [1, 0, 0], flat = 1) {
    const c = new THREE.CatmullRomCurve3(path.map((q) => new THREE.Vector3(q[0], q[1], q[2])), false, "centripetal"), n = along, P = new THREE.Vector3(), T = new THREE.Vector3(), N0: THREE.Vector3[] = [], B0: THREE.Vector3[] = [], thick = (t: number) => { const u = t * (path.length - 1), k = Math.min(path.length - 2, Math.floor(u)), f = u - k, s = f * f * (3 - 2 * f); return path[k][3] * (1 - s) + path[k + 1][3] * s; }; let was: number[] = [], N = new THREE.Vector3(1, 0, 0); c.getTangent(0, T); if (Math.abs(T.x) > 0.8) N.set(0, 1, 0);
    for (let j = 0; j <= n; j++) { const t = j / n; c.getPoint(t, P); c.getTangent(t, T); N = N.clone().addScaledVector(T, -N.dot(T)).normalize(); N0.push(N); B0.push(T.clone().cross(N)); const r = thick(t), row: number[] = []; for (let k = 0; k < round; k++) { const a = (k / round) * TAU, [m, win, thin] = more(t, a), R = r * m, x = Math.cos(a) * R * flat, y = Math.sin(a) * R; row.push(this.put([P.x + N0[j].x * x + B0[j].x * y, P.y + N0[j].y * x + B0[j].y * y, P.z + N0[j].z * x + B0[j].z * y], win, thin)); }
      if (j) for (let k = 0; k < round; k++) { const l = (k + 1) % round; this.i.push(was[k], was[l], row[l], was[k], row[l], row[k]); } else this.cap(row, [P.x, P.y, P.z], true); if (j === n) this.cap(row, [P.x, P.y, P.z], false); was = row; }
    return this;
  }
  private cap(row: number[], m: V, first: boolean) { const c = this.put(m, 0, 0); for (let k = 0; k < row.length; k++) { const l = (k + 1) % row.length; if (first) this.i.push(c, row[l], row[k]); else this.i.push(c, row[k], row[l]); } }
  /** A sheet: at(u, v) for u, v from 0 to 1: place, opening, thin. */
  sheet(nu: number, nv: number, at: (u: number, v: number) => [V, number, number] | null) { const id: number[] = []; for (let j = 0; j <= nv; j++) for (let k = 0; k <= nu; k++) { const q = at(k / nu, j / nv); id.push(q ? this.put(...q) : -1); } for (let j = 0; j < nv; j++) for (let k = 0; k < nu; k++) { const a = j * (nu + 1) + k, q = [id[a], id[a + 1], id[a + nu + 2], id[a + nu + 1]]; if (q.some((x) => x < 0)) continue; this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]); } return this; }
  /** Something round: middle, half sizes; more as in tube (t from its lower to its upper end). */
  ball(m: V, r: V, round = 16, high = 12, more: (t: number, a: number) => [number, number, number] = () => [1, 0, 0]) { let was: number[] = []; for (let j = 0; j <= high; j++) { const t = j / high, b = (t - 0.5) * Math.PI, row: number[] = []; for (let k = 0; k < round; k++) { const a = (k / round) * TAU, [q, win, thin] = more(t, a); row.push(this.put([m[0] + Math.cos(b) * Math.cos(a) * r[0] * q, m[1] + Math.sin(b) * r[1] * q, m[2] + Math.cos(b) * Math.sin(a) * r[2] * q], win, thin)); } if (j) for (let k = 0; k < round; k++) { const l = (k + 1) % round; this.i.push(was[k], row[l], was[l], was[k], row[k], row[l]); } was = row; } return this; }
  get tris() { return this.i.length / 3; }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("win", new THREE.Float32BufferAttribute(this.w, 2)); g.setIndex(this.i); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
}
/** An opening on a tube, or a ball: round (t0, a0), so large; 1 in its middle, a half at its edge. */
export const hole = (t: number, a: number, t0: number, a0: number, rt: number, ra: number) => { const da = Math.atan2(Math.sin(a - a0), Math.cos(a - a0)); return clamp(1 - 0.5 * Math.hypot((t - t0) / rt, da / ra)); };

export interface FleshU { [k: string]: THREE.IUniform; uCube: { value: THREE.Vector3[] }; uT: { value: number }; uOpen: { value: number }; uFlash: { value: number }; uSize: { value: number }; uMid: { value: THREE.Vector3 }; uBreath: { value: THREE.Vector3 }; uLight: { value: number }; uVein: { value: number }; uIn: { value: number }; uTorn: { value: THREE.Vector4 } }
export interface FleshOpts { /** metres that one of the creatures in its openings is large */ size?: number; /** one can see a little through it */ sheer?: boolean; /** many of one: each its own middle, and an attribute life (how far open, flash) */ many?: boolean; /** both sides are seen */ both?: boolean; /** metres of one bump of the skin */ grain?: number }
/** uCube: the light from six sides (minelight.ts); uOpen: how far its openings are open; uMid: its middle, in the picture (many: each one's own); uBreath: how much it swells (m), how
 *  fast, how long a wave (m); uLight: how bright what is in the openings is; uVein: the light in its veins; uIn: how much of it is here (0: only
 *  a shape full of what is behind it, 1: skin all over); uTorn: a skin that tears: where (its own frame), how far. */
export function fleshMaterial(w: Warp, o: FleshOpts = {}): THREE.MeshStandardMaterial & { u: FleshU } {
  const u: FleshU = { uCube: newCube(), uT: { value: 0 }, uOpen: { value: 1 }, uFlash: { value: 0 }, uSize: { value: o.size ?? 9 }, uMid: { value: new THREE.Vector3() }, uBreath: { value: new THREE.Vector3(0.12, 2, 9) }, uLight: { value: 0.8 }, uVein: { value: 0.5 }, uIn: { value: 1 }, uTorn: { value: new THREE.Vector4(0, 0, 0, 0) }, uGrain: { value: 1 / (o.grain ?? 1.6) } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0.05, side: o.both || o.sheer ? THREE.DoubleSide : THREE.FrontSide, transparent: !!o.sheer, depthWrite: !o.sheer });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, w.u);
    sh.vertexShader = `attribute vec2 win; ${o.many ? "attribute vec2 life; varying vec2 vLife;" : ""} varying vec2 vWin; varying vec3 vP, vV, vM; uniform vec3 uMid, uBreath; uniform float uT;\n` + sh.vertexShader.replace("#include <begin_vertex>", /* glsl */ `
      vec3 transformed = position + normal*uBreath.x*sin(uT*uBreath.y + dot(position, vec3(.6,1.,.8))/uBreath.z*6.2832); vWin = win; vP = position; ${o.many ? "vLife = life; vM = (modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;" : "vM = (viewMatrix*vec4(uMid, 1.)).xyz;"}`)
      .replace("#include <project_vertex>", "#include <project_vertex>\nvV = mvPosition.xyz;");
    sh.fragmentShader = `${o.many ? "varying vec2 vLife;" : ""} varying vec2 vWin; varying vec3 vP, vV, vM; uniform float uT, uOpen, uFlash, uSize, uLight, uVein, uIn, uGrain; uniform vec4 uTorn; ${CUBE}\n${WARP}\n` + sh.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
      vec3 fh(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
      float fnoise(vec3 p){ vec3 i = floor(p), f = p - i; f = f*f*(3.-2.*f); vec2 e = vec2(0.,1.); return mix(mix(mix(fh(i).x,fh(i+e.yxx).x,f.x),mix(fh(i+e.xyx).x,fh(i+e.yyx).x,f.x),f.y),mix(mix(fh(i+e.xxy).x,fh(i+e.yxy).x,f.x),mix(fh(i+e.xyy).x,fh(i+e.yyy).x,f.x),f.y),f.z); }
      vec2 fcell(vec3 p){ vec3 i = floor(p), f = p - i; float a = 9., b = 9.; for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){ vec3 g = vec3(x,y,z), o = g + fh(i + g) - f; float d = dot(o,o); if (d < a){ b = a; a = d; } else if (d < b) b = d; } return sqrt(vec2(a,b)); }
      float fHigh(vec3 p, float far){ vec2 c = fcell(p*.55); return (c.y - c.x)*1.1*far + fnoise(p*1.7)*${o.sheer ? ".12" : ".5"}*far + .18*sin(p.y*6. + fnoise(p)*5.)*far; }
      vec3 fIn; float fO, fLip, fH, fShade;`)
      .replace("#include <color_fragment>", /* glsl */ `
        vec3 gp = vP*uGrain; float fw = length(fwidth(gp)), far = 1. - smoothstep(.25, 1.1, fw), open = uOpen${o.many ? "*vLife.x" : ""};
        fH = fHigh(gp, far); float edge = vWin.x + (fnoise(gp*.8) - .5)*.22*smoothstep(.02, .3, vWin.x), at = mix(1.02, .5, open), wide = fwidth(edge)*.8 + .003; fO = smoothstep(at - wide, at + wide, edge); fLip = smoothstep(at - .20, at - .02, edge)*(1. - fO)*smoothstep(.0, .1, open);
        // (what is not here is a shadow, with the openings faint in it; it comes in patches)
        float skin = uIn < .999 ? smoothstep(uIn*1.3 - .3, uIn*1.3 - .1, fnoise(gp*.35 + 3.)*.7 + fnoise(gp*1.3)*.3) : 0.;
        vec3 pic = fO > .001 ? warpSee(vV, vM, uSize) : vec3(0.); float deep = smoothstep(at, at + .22, edge); fIn = pic*fO*(.22 + .78*deep)*uLight*(1. - .72*skin); fShade = 1. - .93*skin;
        vec2 vc = fcell(gp*.23 + 4.); float vw = fwidth(vc.y - vc.x), vein = (1. - smoothstep(.008, .03 + vw, vc.y - vc.x))*(1. - .8*smoothstep(.03, .16, vw))*(.4 + .6*sin(uT*1.1 - vP.y*.2 + vc.x*3.)); vein = max(vein, 0.)*(1. - fO);
        vec3 shell = mix(vec3(.012,.007,.018), vec3(.060,.030,.078), clamp(fH*.8, 0., 1.)), flesh = mix(vec3(.30,.07,.20), vec3(.62,.24,.36), clamp(fH, 0., 1.)); diffuseColor.rgb = mix(mix(shell, flesh*.8, vWin.y*.75), flesh, fLip); fIn += vec3(.72,.20,.62)*vein*uVein*.45*fShade + vec3(.50,.10,.34)*vWin.y*uVein*.16*fShade;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.), fO)*fShade; ${o.sheer ? "diffuseColor.a = clamp(.30 + .22*fH + .7*(1. - vWin.y) + fLip + fO, 0., 1.);" : ""}
        if (uTorn.w > 0.) { float td = length(vP - uTorn.xyz) + (fnoise(gp*.7) - .5)*9.; if (td < uTorn.w) discard; fIn += vec3(1.,.45,.8)*(1. - smoothstep(0., 2.4, td - uTorn.w)); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(mix(.36, .16, fLip), .9, fO);")
      .replace("#include <normal_fragment_maps>", `{ vec3 dx = dFdx(vV), dy = dFdy(vV); float hx = dFdx(fH - fLip*.5), hy = dFdy(fH - fLip*.5); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); vec3 g = sign(det)*(hx*r1 + hy*r2)/uGrain*.34; normal = normalize(abs(det)*normal - g*(1. - fO)); }`)
      .replace("#include <emissivemap_fragment>", /* glsl */ `
        vec3 wn = inverseTransformDirection(normal, viewMatrix), eye = normalize(-vV); float fr = pow(1. - clamp(dot(normal, eye), 0., 1.), 3.); vec3 L = fromAll(wn), all = (uCube[0]+uCube[1]+uCube[2]+uCube[3]+uCube[4]+uCube[5])/6.; vec3 oil = .5 + .5*cos(6.2832*(vec3(.0,.35,.12) + fr*.8 + fH*.25 + vP.y*.02));
        totalEmissiveRadiance += fShade*(diffuseColor.rgb*L + (oil*vec3(.75,.35,.85)*fr*.55 + pow(clamp(reflect(-eye, normal).y*.5 + .5, 0., 1.), 9.)*.10)*all)*(1. - fO) + fIn; totalEmissiveRadiance += vec3(1.,.5,.8)*(uFlash${o.many ? " + vLife.y" : ""})*(.25 + .5*fr);`);
  };
  m.customProgramCacheKey = () => `flesh${o.sheer ? 1 : 0}${o.many ? 1 : 0}`; return Object.assign(m, { u });
}
