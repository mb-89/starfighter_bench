// batch.ts — two instanced renderers that everything bright is made of, refilled every frame:
//   Lines   a quad from a to b that always faces you: bolts, sparks, trails, beams
//   Sprites a quad facing you with a shape computed in the shader: fire, rings, flashes, orbs
// Shapes are computed per pixel, so they are sharp at any size.
import * as THREE from "three";

export type RGB = [number, number, number];

export class Lines {
  mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private a: Float32Array; private b: Float32Array; private ca: Float32Array; private cb: Float32Array;
  private attrs: THREE.InstancedBufferAttribute[];
  n = 0;
  constructor(private max = 1500) {
    this.geo.setAttribute("position", new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 4); this.ca = new Float32Array(max * 4); this.cb = new Float32Array(max * 4);
    this.attrs = [this.a, this.b, this.ca, this.cb].map((x) => { const q = new THREE.InstancedBufferAttribute(x, 4); q.setUsage(THREE.DynamicDrawUsage); return q; });
    ["iA", "iB", "iCa", "iCb"].forEach((k, i) => this.geo.setAttribute(k, this.attrs[i]));
    const mat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute vec4 iA, iB, iCa, iCb; varying vec4 vC; varying vec2 vUv; varying float vCore, vLen, vW;
        void main(){
          vec4 a = modelViewMatrix * vec4(iA.xyz, 1.), b = modelViewMatrix * vec4(iB.xyz, 1.);
          float near = -.7; if (a.z > near && b.z > near) { gl_Position = vec4(2.,2.,2.,1.); return; }
          if (a.z > near) a.xyz = mix(b.xyz, a.xyz, (near - b.z)/(a.z - b.z)); if (b.z > near) b.xyz = mix(a.xyz, b.xyz, (near - a.z)/(b.z - a.z));
          vec3 c = mix(a.xyz, b.xyz, position.x), dir = b.xyz - a.xyz; float L = length(dir); dir /= max(L, 1e-5);
          vec3 side = normalize(cross(dir, normalize(-c)) + 1e-6); float w = mix(iA.w, iB.w, position.x);
          float px = -c.z * projectionMatrix[2][0] * 0. + (-c.z) * ${"PIX"}; float fat = max(w, px*1.1);   // never thinner than a pixel: it dims instead
          c += side * position.y * fat + dir * (position.x*2. - 1.) * fat;
          vC = mix(iCa, iCb, position.x); vC.rgb *= w / fat; vCore = vC.a; vUv = vec2((position.x*2. - 1.) * (L*.5 + fat), position.y * fat); vLen = L*.5; vW = fat;
          gl_Position = projectionMatrix * vec4(c, 1.);
        }`.replace("PIX", "uPix"),
      fragmentShader: /* glsl */ `
        varying vec4 vC; varying vec2 vUv; varying float vCore, vLen, vW;
        void main(){
          float d = length(vec2(max(abs(vUv.x) - vLen, 0.), vUv.y)) / vW;
          float w = fwidth(d), body = 1. - smoothstep(.42 - w, .42 + w, d), halo = pow(max(1. - d, 0.), 2.2);
          vec3 c = vC.rgb * (body + halo*.45) + vec3(1.) * max(vC.r, max(vC.g, vC.b)) * vCore * (1. - smoothstep(.16, .30 + w, d));
          gl_FragColor = vec4(c, 0.);
        }`,
      uniforms: { uPix: { value: 0.001 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
    });
    mat.vertexShader = "uniform float uPix;\n" + mat.vertexShader;
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
  }
  begin(pix: number) { this.n = 0; ((this.mesh.material as THREE.ShaderMaterial).uniforms.uPix as { value: number }).value = pix; }
  /** Set: points are given beside the rail, and go where it really runs (render/bend.ts). */
  bend: ((x: number, y: number, z: number) => number[]) | null = null;
  /** from a to b; w: half width at each end; k: how white the core is (0…1) */
  /** How much of it the air lets through (the wreck, far off in the haze). */
  clear = 1;
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, wa: number, wb: number, c: RGB, ga: number, gb: number, k = 0) {
    if (this.n >= this.max) return; ga *= this.clear; gb *= this.clear;
    if (this.bend) { let q = this.bend(ax, ay, az); ax = q[0]; ay = q[1]; az = q[2]; q = this.bend(bx, by, bz); bx = q[0]; by = q[1]; bz = q[2]; }
    const i = this.n++ * 4;
    this.a[i] = ax; this.a[i + 1] = ay; this.a[i + 2] = az; this.a[i + 3] = wa;
    this.b[i] = bx; this.b[i + 1] = by; this.b[i + 2] = bz; this.b[i + 3] = wb;
    this.ca[i] = c[0] * ga; this.ca[i + 1] = c[1] * ga; this.ca[i + 2] = c[2] * ga; this.ca[i + 3] = k;
    this.cb[i] = c[0] * gb; this.cb[i + 1] = c[1] * gb; this.cb[i + 2] = c[2] * gb; this.cb[i + 3] = k;
  }
  end() { this.geo.instanceCount = this.n; for (const q of this.attrs) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * 4); q.needsUpdate = true; } this.mesh.visible = this.n > 0; }
}

/** Sprite shapes. */
export const SP = { fire: 0, flash: 1, ring: 2, glow: 3, smoke: 4, orb: 5, hex: 6, diamond: 7, star: 8, mist: 9 } as const;

export class Sprites {
  mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private p: Float32Array; private q: Float32Array; private c: Float32Array;
  private attrs: THREE.InstancedBufferAttribute[];
  private order: { z: number; d: number[] }[] = [];
  constructor(private max = 1400) {
    this.geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.p = new Float32Array(max * 4); this.q = new Float32Array(max * 4); this.c = new Float32Array(max * 4);
    this.attrs = [this.p, this.q, this.c].map((x) => { const q = new THREE.InstancedBufferAttribute(x, 4); q.setUsage(THREE.DynamicDrawUsage); return q; });
    ["iP", "iQ", "iC"].forEach((k, i) => this.geo.setAttribute(k, this.attrs[i]));
    const mat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute vec4 iP, iQ, iC; varying vec2 vUv; varying vec4 vC; varying vec4 vQ;
        void main(){
          vec4 c = modelViewMatrix * vec4(iP.xyz, 1.); float s = sin(iQ.w), k = cos(iQ.w);
          vUv = position.xy; vC = iC; vQ = iQ;
          c.xy += mat2(k, s, -s, k) * position.xy * iP.w; c.z += min(iP.w * .5, 6.);
          if (c.z > -.7) { gl_Position = vec4(2.,2.,2.,1.); return; }
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec4 vC; varying vec4 vQ; // vQ: kind, age 0…1, seed, turn
        float h(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.x+p.y)*p.z); }
        float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float fb(vec3 p){ return vn(p)*.5 + vn(p*2.1+3.)*.27 + vn(p*4.3+7.)*.15 + vn(p*8.9+1.)*.08; }
        float ed(float x, float at){ float w = fwidth(x) + 1e-4; return smoothstep(at - w, at + w, x); }
        void main(){
          float r = length(vUv), a = vQ.y; int k = int(vQ.x + .5);
          if (r > 1. && k != 1) discard;
          if (k == 0 || k == 4) {
            // a ball of fire or smoke: lumps on a sphere, eaten away from the inside out as it cools
            float z = sqrt(max(0., 1. - r*r)); vec3 n = vec3(vUv, z), q = n*(1.5 + .5*a) + vQ.z*17.;
            float f = fb(q*1.7 + vec3(0., 0., a*1.6)), lump = f + (z - .5)*.42;
            float hole = mix(.34, .98, a*a*.9 + a*.1), body = ed(lump, hole);
            if (body < .01) discard;
            float heat = clamp((lump - hole)*2.6 + (1. - a*1.75)*.95, 0., 1.4);
            float up = .55 + .45*clamp(dot(n, normalize(vec3(.5,.6,.5))), -1., 1.);
            vec3 soot = mix(vec3(.018,.016,.016), vec3(.17,.155,.15), f*f*2.2) * up;
            vec3 fire = mix(vec3(.55,.05,.01), vec3(1.55,.46,.06), smoothstep(.12,.55,heat)); fire = mix(fire, vec3(2.3,1.5,.55), smoothstep(.72,1.3,heat));
            vec3 c = k == 4 ? soot*1.4 : mix(soot, fire*vC.rgb, smoothstep(.02,.22,heat));
            float al = body * vC.a; gl_FragColor = vec4(c*al, al);
          } else if (k == 1) { // a flash: a hard star and its core
            float th = atan(vUv.y, vUv.x), s = pow(abs(cos(th*2. + vQ.z*6.)), 26.) * .8 + pow(abs(cos(th*3. + vQ.z*11.)), 40.) * .5;
            float g = pow(max(0., 1. - r), 3.)*1.6 + s * pow(max(0., 1. - r), 1.6); gl_FragColor = vec4(vC.rgb * g * (1. - a) * (1. - a) * 2., 0.);
          } else if (k == 2) { // a ring: one thin line, and a faint skin inside
            float w = fwidth(r)*1.2, t = mix(.05, .012, a), d = abs(r - .95 + t); float l = 1. - smoothstep(t*.5, t*.5 + w, d);
            float brk = .55 + .45*ed(vn(vec3(normalize(vUv)*4., vQ.z*9.)), .35 + .4*a);
            gl_FragColor = vec4(vC.rgb * (l*brk + pow(r, 8.)*.18*step(r, .95)) * (1. - a) * vC.a, 0.);
          } else if (k == 3) { float g = pow(max(0., 1. - r), 2.6); gl_FragColor = vec4(vC.rgb * g * vC.a, 0.);
          } else if (k == 5) { // an orb: white heart, hard rim, pulsing
            float w = fwidth(r), core = 1. - smoothstep(.26 - w, .26 + w, r), rim = 1. - smoothstep(.05, .05 + w, abs(r - .5)), g = pow(max(0., 1. - r), 2.4);
            gl_FragColor = vec4(vC.rgb*(rim*1.3 + g*.9) + vec3(1.6)*core, 0.);
          } else if (k == 7) { // the same with corners
            float m = abs(vUv.x) + abs(vUv.y), w = fwidth(m), core = 1. - smoothstep(.3 - w, .3 + w, m), rim = 1. - smoothstep(.06, .06 + w, abs(m - .6)), g = pow(max(0., 1. - r), 2.4);
            gl_FragColor = vec4(vC.rgb*(rim*1.4 + g*.9) + vec3(1.6)*core, 0.);
          } else if (k == 9) { // a wisp of cloud: soft, torn at its edge
            float g = smoothstep(1., .15, r) * smoothstep(.28, .72, fb(vec3(vUv*1.5, vQ.z*13. + a*1.4)) + .22*(1. - r)), al = g * vC.a; gl_FragColor = vec4(vC.rgb*al, al);
          } else { float g = pow(max(0., 1. - r), 1.5); gl_FragColor = vec4(vC.rgb*g*vC.a, 0.); }
        }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 19;
  }
  /** The camera looks back (after the win): what is behind the ship shows, far is the other way. */
  back = false;
  bend: ((x: number, y: number, z: number) => number[]) | null = null;
  begin(back = false) { this.order.length = 0; this.back = back; }
  clear = 1;
  add(kind: number, x: number, y: number, z: number, size: number, age: number, seed: number, turn: number, c: RGB, g = 1, al = 1) {
    if (this.bend) { const q = this.bend(x, y, z); x = q[0]; y = q[1]; z = q[2]; }
    al *= this.clear; if (al < 0.02) return;
    if (this.order.length >= this.max || (z > 14 && !this.back) || size <= 0) return;
    this.order.push({ z, d: [x, y, z, size, kind, age, seed, turn, c[0] * g, c[1] * g, c[2] * g, al] });
  }
  end() {
    this.order.sort((a, b) => (this.back ? b.z - a.z : a.z - b.z)); // far first
    this.order.forEach(({ d }, i) => { const j = i * 4; for (let k = 0; k < 4; k++) { this.p[j + k] = d[k]; this.q[j + k] = d[4 + k]; this.c[j + k] = d[8 + k]; } });
    const n = this.order.length;
    this.geo.instanceCount = n; for (const q of this.attrs) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; } this.mesh.visible = n > 0;
  }
}
