// bits.ts — what flies out of an explosion: sparks (thousands, every one a formula in the vertex shader) and the smoke that
// burning pieces draw behind them (ribbons along the piece's own way, with the thickness and the billows of a round body).
import * as THREE from "three";
import type { Piece, Surround } from "./types.ts";
import { HOT0, HOT1 } from "./stuff.ts";

export const ROWS = 64, COLS = 7;
const BLEND: Partial<THREE.ShaderMaterialParameters> = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const HOT = `vec3 hot(float K){ return texture2D(tHot, vec2((K - ${HOT0}.)/${HOT1 - HOT0}., .5)).rgb * smoothstep(${HOT0}., ${HOT0 + 150}., K); }`;

/** Drawn twice: 0 what flies behind the fire, 1 what flies before it. */
function twice(geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial) { const m2 = mat.clone(); m2.uniforms = { ...mat.uniforms, uSide: { value: 1 } }; return [mat, m2].map((m) => { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; return q; }); }

/** Sparks. What they need of their explosion stands in a small table, a row for each (index.ts fills it). */
export function createSparks(shared: Record<string, THREE.IUniform>, max: number) {
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const ref = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); ref.setUsage(THREE.DynamicDrawUsage); geo.setAttribute("iRef", ref);
  const mat = new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...shared, uSide: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec2 iRef; uniform sampler2D tRow, tHot; uniform float uPix, uSide; uniform vec3 uFwd; varying vec4 vC; varying vec2 vUv; varying float vL;
      uint pcg(inout uint s){ s = s*747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s)*277803737u; return (w >> 22u) ^ w; }
      float rnd(inout uint s){ return float(pcg(s) >> 8u)/16777216.; }
      ${HOT}
      void main(){
        int y = int(iRef.x); vec4 A = texelFetch(tRow, ivec2(0, y), 0), B = texelFetch(tRow, ivec2(1, y), 0), C = texelFetch(tRow, ivec2(2, y), 0), D = texelFetch(tRow, ivec2(3, y), 0), W = texelFetch(tRow, ivec2(4, y), 0), P = texelFetch(tRow, ivec2(5, y), 0), Q = texelFetch(tRow, ivec2(6, y), 0);
        gl_Position = vec4(2., 2., 2., 1.); vC = vec4(0.); vUv = vec2(0.); vL = 0.;
        uint s = uint(iRef.y)*1973u + uint(D.x)*9277u + 26699u; pcg(s); float R = A.w, t = B.w, air = C.x, a = rnd(s)*6.2832, c = rnd(s)*2. - 1.; vec3 d = vec3(cos(a)*sqrt(1. - c*c), c, sin(a)*sqrt(1. - c*c));
        // they come in bunches: a hull tears along a few lines
        float bunch = floor(rnd(s)*7.); { uint q = uint(D.x)*31u + uint(bunch)*977u; pcg(q); float a2 = rnd(q)*6.2832, c2 = rnd(q)*2. - 1.; vec3 b = vec3(cos(a2)*sqrt(1. - c2*c2), c2, sin(a2)*sqrt(1. - c2*c2)); if (rnd(s) < .55) d = normalize(b + d*.38); }
        d.xz = vec2(d.x*Q.x + d.z*Q.y, -d.x*Q.y + d.z*Q.x);
        if (W.w > .5) { float q = dot(d, W.xyz); if (q < .05) d = normalize(d - 2.*q*W.xyz + W.xyz*.15); }
        if (P.w > .5) { float q = dot(d, P.xyz); d = normalize(d*.45 + P.xyz*(q < 0. ? -1. : 1.)); }
        float sp = C.w*(.18 + .82*pow(rnd(s), 1.7)), fine = rnd(s), size = .35 + .9*fine*fine, k = air*mix(3.2, .9, fine), life = C.y*(air > .1 ? mix(.25, 1., rnd(s)) : mix(.4, 1.6, rnd(s))*(.5 + fine)), wob = rnd(s);
        if (t > life || t <= 0.) return;
        float dt = 1./50., t0 = max(0., t - dt); vec3 v = d*sp; vec3 p[2];
        for (int i = 0; i < 2; i++) {
          float x = i == 0 ? t0 : t, G = D.y; 
          #define AT(X) (A.xyz + d*R*.2 + B.xyz*((1. - exp(-(k*.6 + 1e-3)*(X)))/(k*.6 + 1e-3)) + v*((1. - exp(-(k + 1e-3)*(X)))/(k + 1e-3)) - vec3(0., .5*G*(X)*(X)/(1. + k*(X)), 0.))
          vec3 q = AT(x); float h = dot(q - A.xyz, W.xyz) + D.z;
          if (W.w > .5 && h < 0.) { float lo = 0., hi = x; for (int j = 0; j < 7; j++) { float m = (lo + hi)*.5; if (dot(AT(m) - A.xyz, W.xyz) + D.z < 0.) hi = m; else lo = m; } vec3 l = AT(lo), l2 = AT(lo + .02); vec3 run = (l2 - l)/.02; float n = dot(run, W.xyz); vec3 al = run - n*W.xyz; float e = x - lo, hop = -n*.35, T = 2.*hop/max(G, 1.); q = l + al*.35*(1. - exp(-e*2.5))/2.5 + W.xyz*(e < T ? hop*e - .5*G*e*e : 0.); }
          p[i] = q; 
        }
        vec3 mid = p[1] - cameraPosition; if ((dot(mid, uFwd) < dot(A.xyz - cameraPosition, uFwd) ? 1. : 0.) != uSide) return;
        vec4 va = viewMatrix*vec4(p[0], 1.), vb = viewMatrix*vec4(p[1], 1.); if (va.z > -.7 || vb.z > -.7) return;
        vec3 q = mix(va.xyz, vb.xyz, position.x), dir = vb.xyz - va.xyz; float L = length(dir); dir = L > 1e-5 ? dir/L : vec3(1., 0., 0.); vec3 side = normalize(cross(dir, normalize(-q)) + 1e-6);
        float w = D.w*size, fat = max(w, -q.z*uPix*.75); q += side*position.y*fat + dir*(position.x*2. - 1.)*fat;
        // in space it cools by shining alone, small ones first; in air it burns, and goes out at the end with a last flare
        float u = t/life, K = air > .1 ? C.z*(1. - .30*u)*(1. + .25*smoothstep(.86, .93, u)) : C.z*pow(1. + 9.*u*(1.5 - fine), -1./3.);
        vec3 col = hot(K); float m = max(col.r, max(col.g, col.b)); col *= (air > .1 ? smoothstep(1., .9, u)*(.6 + .4*sin(t*50.*wob + wob*40.)) : smoothstep(1., .5, u))*2.6/(.6 + m*.6);
        vC = vec4(pow(col*w/fat, vec3(1./2.2)), 1.); vC.rgb *= min(1., w/fat*1.6); vUv = vec2((position.x*2. - 1.)*(L*.5 + fat)/fat, position.y); vL = L*.5/fat; gl_Position = projectionMatrix*vec4(q, 1.);
      }`,
    fragmentShader: /* glsl */ `varying vec4 vC; varying vec2 vUv; varying float vL; void main(){ float d = length(vec2(max(abs(vUv.x) - vL, 0.), vUv.y)); if (d > 1.) discard; float tail = clamp((vUv.x + vL + 1.)/(2.*vL + 2.), 0., 1.); gl_FragColor = vec4(vC.rgb*(1. - d*d)*(.25 + .75*tail), 0.); }`,
  });
  const meshes = twice(geo, mat); let n = 0; const a = ref.array as Float32Array;
  return { meshes, begin() { n = 0; }, add(row: number, count: number) { for (let i = 0; i < count && n < max; i++, n++) { a[n * 2] = row; a[n * 2 + 1] = i; } }, end() { geo.instanceCount = n; for (const m of meshes) m.visible = n > 0; ref.clearUpdateRanges(); ref.addUpdateRange(0, n * 2); ref.needsUpdate = true; return n; } };
}

const SEG = 18;
/** The smoke of burning pieces. */
export function createTrails(shared: Record<string, THREE.IUniform>, max: number) {
  const geo = new THREE.InstancedBufferGeometry(), v: number[] = [], ix: number[] = [];
  for (let i = 0; i <= SEG; i++) { v.push(i / SEG, -1, 0, i / SEG, 1, 0); if (i < SEG) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); geo.setIndex(ix);
  const V = 6, buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * V * 4), V * 4, 1); buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < V; i++) geo.setAttribute(`i${i}`, new THREE.InterleavedBufferAttribute(buf, 4, i * 4));
  const mat = new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...shared, uSide: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 i0, i1, i2, i3, i4, i5; uniform vec3 uFwd, uSun; uniform float uSide; varying vec2 vUv; varying float vAge, vW, vKeep; varying vec3 vLit, vCol; flat varying vec4 vI; flat varying float vAir;
      vec3 at(float x){ float k = max(i1.w, 1e-3), f = (1. - exp(-k*x))/k; vec3 p = i0.xyz + i1.xyz*f; p.y -= i3.y*(x - f)/k*step(.002, i1.w) + (i1.w < .002 ? .5*i3.y*x*x : 0.); return p; }
      void main(){
        // x: 0 at its end, 1 at the piece. The smoke of moment e stays where it was made, spreads and rises a little
        float t = i2.x, burn = i2.y, air = i3.x, len = air > .1 ? burn*1.6 : burn*.5, e1 = min(t, burn), e0 = max(0., t - len), e = mix(min(e0, e1), e1, position.x), age = t - e;
        vI = i2; vAir = air; vUv = vec2(e, position.y); vAge = age; vCol = i4.rgb; gl_Position = vec4(2., 2., 2., 1.); vW = 0.; vLit = vec3(0.); vKeep = 0.;
        if (e0 >= e1) return;
        float w = i0.w*(air > .1 ? .30 + 1.7*pow(age/burn, .55) : .16 + 1.1*age/burn); vec3 p = at(e), q = at(e + .01), d = q - p; float sp = length(d)/.01; d = d/max(length(d), 1e-6);
        p += vec3(0., 1., 0.)*air*i0.w*1.6*age/burn*min(1., age); if (i3.w > .5) p.y = max(p.y, i3.z + w*.4);
        vec3 to = p - cameraPosition; if ((dot(at(e1) - cameraPosition, uFwd) < i4.w ? 1. : 0.) != uSide) return;
        vec3 side = normalize(cross(d, normalize(to)) + 1e-6); w *= mix(1., .55, position.x*position.x); vW = w; vLit = vec3(dot(uSun, side), dot(uSun, -normalize(to)), dot(vec3(0.,1.,0.), side)); vKeep = 1. - smoothstep(.55, 1., age/len); vKeep *= smoothstep(0., .06, position.x)*smoothstep(.25, 1.1, length(q - i0.xyz)/i5.x);
        vUv.x = e*sp + i5.y; gl_Position = projectionMatrix*viewMatrix*vec4(p + side*position.y*w, 1.);
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler3D; uniform sampler3D tN; uniform sampler2D tHot; uniform vec3 uSunC, uSky; varying vec2 vUv; varying float vAge, vW, vKeep; varying vec3 vLit, vCol; flat varying vec4 vI; flat varying float vAir;
      ${HOT}
      void main(){
        if (vW <= 0.) discard; float x = vUv.y, c = sqrt(max(0., 1. - x*x)), f = .13/max(vI.w, .02); vec4 n = texture(tN, vec3(vUv.x*f, x*vW*f*1.3, c*vW*f) + fract(vI.z*.37)*vec3(1., 3., 7.)), m = texture(tN, vec3(vUv.x*f*2.7, x*vW*f*3., c*vW*f*2.) + fract(vI.z*.71));
        float lump = n.a*.65 + m.a*.35, u = vAge/vI.y; 
        if (vAir > .1) {
          float den = smoothstep(0., .30, c*1.05 - (1. - lump)*(1. + u*.9) )*vKeep, al = 1. - exp(-den*c*(2.8 - 2.2*min(u, 1.)));
          vec3 g = n.rgb + m.rgb*.5 - .75; float lit = clamp(.45 + .55*(x*vLit.x + c*vLit.y) - g.x*.6*vLit.x - g.y*vLit.x, 0., 1.4);
          vec3 fire = hot((2100. - 5200.*u)*(.5 + .7*lump))*exp(-u*9.); vec3 col = vCol*(uSunC*lit + uSky*(.6 + .4*x*vLit.z)) + fire;
          if (al < .004) discard; gl_FragColor = vec4(pow(col, vec3(1./2.2))*al, al);
        } else { // in space: a thread of gas, thin at once, hot only close to the piece
          float al = c*c*(.3 + .9*lump*lump)*.5*exp(-u*4.)*vKeep; vec3 col = hot(1900.*(1. - u*2.4))*.8 + vec3(.5,.53,.58)*uSunC*.5; if (al < .003) discard; gl_FragColor = vec4(pow(col, vec3(1./2.2))*al, al*.6); }
      }` });
  const meshes = twice(geo, mat); let n = 0; const a = buf.array as Float32Array;
  return { meshes, begin() { n = 0; },
    /** t: seconds since the piece left; near: how far ahead of the camera its explosion is (what flies nearer is drawn over the fire) */
    add(p: Piece, s: Surround, t: number, col: number[], near: number, floor: number, R: number) {
      if (n >= max || t <= 0 || t > p.burn * 2.6) return; const o = n++ * V * 4, w = !!(s.wall && s.wall.n[1] > 0.7);
      a.set([p.o[0], p.o[1], p.o[2], p.size * 2.2, p.v[0], p.v[1], p.v[2], p.drag, t, p.burn, p.seed % 97, p.size * 2.2, s.air, s.g, floor, w ? 1 : 0, col[0], col[1], col[2], near, R, (p.run ?? 0) % 4096, 0, 0], o);
    },
    end() { geo.instanceCount = n; for (const m of meshes) m.visible = n > 0; buf.clearUpdateRanges(); buf.addUpdateRange(0, n * V * 4); buf.needsUpdate = true; return n; } };
}
