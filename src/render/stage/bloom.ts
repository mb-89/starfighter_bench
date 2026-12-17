// bloom.ts — the glow: whatever is brighter than the threshold bleeds light.
//
// Built for stability before anything else, because this picture is thin bright
// lines moving fast:
//   • the threshold is applied to every full-resolution pixel on its own, BEFORE
//     any averaging — a tracer one pixel wide glows the same wherever it lands on
//     the pixel grid (average first and its halo flickers as it moves);
//   • above the threshold the response eases in along a soft knee, so nothing
//     pops as it crosses the line, and it is capped high up so one white-hot
//     speck cannot flood the frame;
//   • from there on the chain is linear: a pyramid of half-size blurs (13 taps
//     on the way down, a tent on the way back up), one weight per octave.
// Cost: one pass at half resolution, then ten more that together cover a third of it.
import * as THREE from "three";
import { passMaterial, type Fullscreen } from "./fullscreen.ts";

/** Octaves in the pyramid: the last one is 1/64 of the picture, wide enough for a screen-filling blast. */
const LEVELS = 6;
/** The soft knee: glow eases in over this much brightness above the threshold. */
const KNEE = 0.5;

const HOT = /* glsl */ `
  uniform sampler2D tScene;
  uniform float uThreshold;
  const float KNEE = ${KNEE.toFixed(3)};
  const float CEILING = 24.0;

  vec3 hot(ivec2 p, ivec2 last) {
    vec3 c = texelFetch(tScene, min(p, last), 0).rgb;
    float peak = max(c.r, max(c.g, c.b));
    if (!(peak > 0.0 && peak < 1.0e4)) return vec3(0.0); // also swallows a NaN or Inf from a stray shader
    float over = peak - uThreshold;
    float soft = clamp(over, 0.0, 2.0 * KNEE);
    float glow = max(soft * soft / (4.0 * KNEE), over - KNEE);
    glow /= 1.0 + glow / CEILING;
    return c * (glow / peak); // scale, never clip: the hue of the light survives
  }

  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy) * 2;
    ivec2 last = textureSize(tScene, 0) - 1;
    vec3 sum = hot(p, last) + hot(p + ivec2(1, 0), last) + hot(p + ivec2(0, 1), last) + hot(p + ivec2(1, 1), last);
    gl_FragColor = vec4(sum * 0.25, 1.0);
  }
`;

// 13 bilinear taps: a wide, smooth footprint that does not shimmer when a small light drifts across it.
const DOWN = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uTexel;
  varying vec2 vUv;
  vec3 tap(float x, float y) { return texture(tSrc, vUv + uTexel * vec2(x, y)).rgb; }
  void main() {
    vec3 centre = tap(0.0, 0.0);
    vec3 inner = tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0);
    vec3 edges = tap(-2.0, 0.0) + tap(2.0, 0.0) + tap(0.0, -2.0) + tap(0.0, 2.0);
    vec3 corners = tap(-2.0, -2.0) + tap(2.0, -2.0) + tap(-2.0, 2.0) + tap(2.0, 2.0);
    gl_FragColor = vec4(centre * 0.125 + inner * 0.125 + edges * 0.0625 + corners * 0.03125, 1.0);
  }
`;

// 3×3 tent, added onto the level above it.
const UP = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uTexel;
  uniform float uWeight;
  varying vec2 vUv;
  vec3 tap(float x, float y) { return texture(tSrc, vUv + uTexel * vec2(x, y)).rgb; }
  void main() {
    vec3 sum = tap(0.0, 0.0) * 4.0
      + (tap(-1.0, 0.0) + tap(1.0, 0.0) + tap(0.0, -1.0) + tap(0.0, 1.0)) * 2.0
      + tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0);
    gl_FragColor = vec4(sum * (uWeight / 16.0), 1.0);
  }
`;

export interface Bloom {
  /** Follow the size of the scene target. */
  resize(width: number, height: number): void;
  /**
   * Run the chain over the resolved scene. Returns the glow at half resolution;
   * multiply it by `gain()` × strength when adding it to the picture.
   * `radius` 0 = a tight halo … 1 = a wide haze.
   */
  render(scene: THREE.Texture, threshold: number, radius: number): THREE.Texture;
  /** 1 / (sum of the octave weights used by the last render): keeps the glow's energy independent of the radius. */
  gain(): number;
}

export function createBloom(fullscreen: Fullscreen, own: <R extends { dispose(): void }>(resource: R) => R): Bloom {
  const levels: THREE.WebGLRenderTarget[] = [];
  for (let i = 0; i < LEVELS; i++) {
    levels.push(own(new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })));
  }
  const hot = own(passMaterial(HOT, { tScene: { value: null }, uThreshold: { value: 1 } }));
  const down = own(passMaterial(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }));
  const up = own(passMaterial(UP, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uWeight: { value: 1 } }, true));
  let gain = 1;

  return {
    resize(width, height) {
      let w = width, h = height;
      for (const level of levels) {
        w = Math.max(1, Math.ceil(w / 2));
        h = Math.max(1, Math.ceil(h / 2));
        level.setSize(w, h);
      }
    },

    render(scene, threshold, radius) {
      hot.uniforms.tScene.value = scene;
      hot.uniforms.uThreshold.value = threshold;
      fullscreen.draw(hot, levels[0]);

      for (let i = 1; i < LEVELS; i++) {
        const src = levels[i - 1];
        down.uniforms.tSrc.value = src.texture;
        down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        fullscreen.draw(down, levels[i]);
      }

      // each octave carries `spread` × the weight of the one below it: under 1 the
      // light stays close to its source, over 1 it spreads into a wide haze
      const spread = 0.35 + 0.9 * Math.min(1, Math.max(0, radius));
      let sum = 0;
      for (let i = LEVELS - 1; i >= 0; i--) sum = 1 + spread * sum;
      gain = 1 / sum;
      up.uniforms.uWeight.value = spread;
      for (let i = LEVELS - 2; i >= 0; i--) {
        const src = levels[i + 1];
        up.uniforms.tSrc.value = src.texture;
        up.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        fullscreen.draw(up, levels[i]);
      }
      return levels[0].texture;
    },

    gain: () => gain,
  };
}
