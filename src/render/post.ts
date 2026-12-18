// post.ts — the lens. Scene → HDR bloom → one "feel" pass (speed blur,
// chromatic fringing, hit glitch, damage vignette, flashes, grain) → tone map.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

const FeelShader = {
  uniforms: {
    tDiffuse: { value: null },
    uBlur: { value: 0 }, // radial speed blur
    uCA: { value: 0.0015 }, // chromatic aberration
    uGlitch: { value: 0 },
    uHurt: { value: 0 }, // red edge when the hull takes it
    uShield: { value: 0 }, // cyan edge when the shield takes it
    uFlash: { value: 0 },
    uFlashCol: { value: new THREE.Color(1, 1, 1) },
    uDesat: { value: 0 },
    uVig: { value: 0.9 },
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uFade: { value: 1 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uBlur, uCA, uGlitch, uHurt, uShield, uFlash, uDesat, uVig, uTime, uFade;
    uniform vec3 uFlashCol; uniform vec2 uCenter;
    varying vec2 vUv;
    float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      if (uGlitch > 0.002) {
        float band = floor(uv.y * 28.0 + uTime * 43.0);
        float h = h21(vec2(band, floor(uTime * 37.0)));
        uv.x += (h - 0.5) * uGlitch * 0.09 * step(0.72, h);
      }
      vec2 dir = uv - uCenter;
      float r2 = dot(dir, dir);
      vec3 col;
      if (uBlur > 0.002) {
        col = vec3(0.0);
        float tot = 0.0;
        float amt = uBlur * (0.15 + r2 * 2.2);
        float jit = h21(uv * 913.0 + uTime) / 10.0;
        for (int i = 0; i < 10; i++) {
          float t = float(i) / 10.0 + jit;
          float w = 1.0 - t * 0.5;
          col += texture2D(tDiffuse, uv - dir * t * amt).rgb * w;
          tot += w;
        }
        col /= tot;
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }
      float ca = uCA * (0.3 + r2 * 5.0);
      if (ca > 0.0002) {
        col.r = mix(col.r, texture2D(tDiffuse, uv + dir * ca).r, 0.85);
        col.b = mix(col.b, texture2D(tDiffuse, uv - dir * ca).b, 0.85);
      }
      float edge = smoothstep(0.05, 0.55, r2);
      col *= 1.0 - r2 * uVig;
      col += vec3(0.9, 0.04, 0.02) * uHurt * edge * 1.6;
      col += vec3(0.1, 0.6, 1.0) * uShield * edge * 0.9;
      col += uFlashCol * uFlash;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(lum) * vec3(1.05, 0.95, 0.9), uDesat);
      col *= 1.0 + (h21(uv * 731.0 + fract(uTime) * 17.0) - 0.5) * 0.07;
      gl_FragColor = vec4(col * uFade, 1.0);
    }`,
};

export class Post {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  feel: ShaderPass;
  u: typeof FeelShader.uniforms;

  constructor(renderer: THREE.WebGLRenderer, skyScene: THREE.Scene, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(skyScene, camera));
    const main = new RenderPass(scene, camera);
    main.clear = false;
    main.clearDepth = true;
    this.composer.addPass(main);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.62, 0.55, 1.0);
    this.composer.addPass(this.bloom);
    this.feel = new ShaderPass(FeelShader);
    this.u = this.feel.uniforms as typeof FeelShader.uniforms;
    this.composer.addPass(this.feel);
    this.composer.addPass(new OutputPass());
  }

  setSize(w: number, h: number, pixelRatio: number) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
  }

  render(dt: number) { this.composer.render(dt); }
}
