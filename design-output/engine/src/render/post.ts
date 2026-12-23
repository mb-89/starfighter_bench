// post.ts — the picture is drawn into a target that can hold values brighter than white, with
// 4× edge smoothing; then only what is brighter than white glows, and highlights roll off
// instead of clipping. Everything at or below white stays exactly as it was drawn: crisp.
//
// Colours in the target are display values (sRGB), like on the canvas before: the sky and the
// warp write them directly; three's own materials are told to encode theirs (below).
import * as THREE from "three";
import * as P from "../core/params.ts";

// three only encodes when it draws to the canvas; here every pass must
THREE.ShaderChunk.colorspace_fragment = "gl_FragColor = sRGBTransferOETF( gl_FragColor );";

P.group("glow", "Glow", [
  { id: "glow.amount", label: "Glow of bright things", min: 0, max: 2, step: 0.05, def: 0.8 },
  { id: "glow.size", label: "How far it reaches", min: 0.2, max: 1, step: 0.02, def: 0.62 },
]);

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const quadMat = (frag: string, uniforms: Record<string, THREE.IUniform>, o: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...o });
const LEVELS = 6;

export interface Post { target: THREE.WebGLRenderTarget; resize(w: number, h: number): void; clampWhite(): void; finish(o: { fade: number; hurt: number; ab: number }): void }

export function createPost(gl: THREE.WebGLRenderer): Post {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); target.resolveDepthBuffer = false; // (only for the explosions, when there are any: renderer.ts)
  const mips = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }));
  const cam = new THREE.Camera(), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false; scene.add(quad);
  const px = { value: new THREE.Vector2() }, src = { value: null as THREE.Texture | null };
  // down: 13 taps in five boxes; the first pass keeps only what is over white (and nothing that is no number: one such
  // pixel would spread into a glowing patch)
  const downFrag = (first: boolean) => /* glsl */ `
    varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx;
    vec3 t(float x, float y){ vec3 c = texture2D(tSrc, vUv + vec2(x, y)*uPx).rgb; ${first ? "if (!(c.r + c.g + c.b < 1e5)) return vec3(0.); float m = max(c.r, max(c.g, c.b)); c = min(c * smoothstep(.98, 1.5, m), vec3(6.));" : ""} return c; }
    void main(){
      vec3 a = t(-2.,2.), b = t(0.,2.), c = t(2.,2.), d = t(-2.,0.), e = t(0.,0.), f = t(2.,0.), g = t(-2.,-2.), h = t(0.,-2.), i = t(2.,-2.);
      vec3 j = t(-1.,1.), k = t(1.,1.), l = t(-1.,-1.), m = t(1.,-1.);
      gl_FragColor = vec4(e*.125 + (a+c+g+i)*.03125 + (b+d+f+h)*.0625 + (j+k+l+m)*.125, 1.);
    }`;
  const uni = { tSrc: src, uPx: px };
  const first = quadMat(downFrag(true), uni), down = quadMat(downFrag(false), uni);
  const upU = { ...uni, uK: { value: 1 } };
  const up = quadMat(/* glsl */ `
    varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uK;
    void main(){ vec3 s = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); s += texture2D(tSrc, vUv + vec2(float(x), float(y))*uPx).rgb * w; } gl_FragColor = vec4(s/16.*uK, 1.); }`,
    upU, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const outU = { tSrc: { value: target.texture }, tGlow: { value: mips[0].texture }, uGlow: { value: 1 }, uFade: { value: 0 }, uHurt: { value: 0 }, uAb: { value: 0 } };
  const out = quadMat(/* glsl */ `
    varying vec2 vUv; uniform sampler2D tSrc, tGlow; uniform float uGlow, uFade, uHurt, uAb;
    vec3 roll(vec3 c){ // straight to .82, then a shoulder; very bright colours go toward white
      float m = max(c.r, max(c.g, c.b)); c += max(m - 1.4, 0.) * .22; 
      return mix(c, .82 + .18*(1. - exp(-(c - .82)/.18*.75)), step(.82, c)); }
    void main(){
      vec2 q = vUv - .5; vec3 c;
      if (uAb > .001) { vec2 o = q*uAb*.02; c = vec3(texture2D(tSrc, vUv + o).r, texture2D(tSrc, vUv).g, texture2D(tSrc, vUv - o).b); } else c = texture2D(tSrc, vUv).rgb;
      c += texture2D(tGlow, vUv).rgb * uGlow;
      c = mix(c, c*vec3(1., .22, .16) + vec3(.16,.0,.0), uHurt * smoothstep(.12, .62, dot(q, q)*1.7));
      gl_FragColor = vec4(roll(max(c, 0.)) * (1. - uFade), 1.);
    }`, outU);
  // the sky's stars add up past white in the galaxy's core: that is not a light source
  const white = quadMat("void main(){ gl_FragColor = vec4(1.); }", {}, { blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const pass = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => { quad.material = m; gl.setRenderTarget(to); gl.render(scene, cam); };
  return {
    target,
    resize(w, h) {
      target.setSize(w, h);
      mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    },
    clampWhite() { quad.material = white; gl.render(scene, cam); },
    finish(o) {
      let from = target;
      mips.forEach((m, i) => { src.value = from.texture; px.value.set(1 / from.width, 1 / from.height); pass(i ? down : first, m); from = m; });
      upU.uK.value = P.get("glow.size");
      for (let i = LEVELS - 1; i > 0; i--) { src.value = mips[i].texture; px.value.set(1 / mips[i].width, 1 / mips[i].height); pass(up, mips[i - 1]); }
      outU.uGlow.value = P.get("glow.amount") * 0.5; outU.uFade.value = o.fade; outU.uHurt.value = o.hurt; outU.uAb.value = o.ab;
      pass(out, null);
    },
  };
}
