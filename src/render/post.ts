// post.ts — render → bloom → tone map → a final "lens" pass:
// chromatic aberration (kicks on hits/boost), vignette, red damage pulse,
// low-shield desaturation, white flash, and a touch of film grain.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

const LensShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uAberration: { value: 0 },
    uDamage: { value: 0 },
    uFlash: { value: 0 },
    uLow: { value: 0 },
    uDir: { value: new THREE.Vector2(0, 0) },
    uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uAberration, uDamage, uFlash, uLow;
    uniform vec2 uDir, uRes;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float r = length(c);
      vec2 off = c * (0.0025 + uAberration * 0.018) * (0.4 + r * 1.6) + uDir * uAberration * 0.004;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      // low shield: drain the colour a bit, pulse
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(lum) * vec3(1.1, 0.9, 0.9), uLow * 0.35);
      // vignette (+ red rim when hurt)
      float vig = smoothstep(0.85, 0.25, r);
      col *= mix(0.55, 1.0, vig);
      col = mix(col, vec3(1.0, 0.05, 0.12), (1.0 - vig) * (uDamage * 0.85 + uLow * 0.25 * (0.6 + 0.4 * sin(uTime * 7.0))));
      col += vec3(1.0, 0.95, 0.9) * uFlash;
      col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.035;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const size = renderer.getSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.75, 0.5, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const lens = new ShaderPass(LensShader);
  composer.addPass(lens);
  return {
    composer,
    bloom,
    lens: lens.uniforms as typeof LensShader.uniforms,
    setSize(w: number, h: number) {
      composer.setSize(w, h);
      lens.uniforms.uRes.value.set(w, h);
    },
  };
}
export type Post = ReturnType<typeof createPost>;
