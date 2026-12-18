// composite.ts — the last pass: linear HDR in, the finished picture out.
//
// One shader, in the order light would meet a camera:
//   shockwaves bend it → the lens splits and smears it → glow is added →
//   exposure → flash → tone map → grade → vignette → damage → grain → sRGB.
//
// THE TONE MAP holds hue. Below the shoulder the picture passes through
// untouched, so a palette colour lands on screen as authored. Above it the
// brightest channel rolls off toward 1 and the other two follow in proportion;
// only light far over the top is let go toward white. That is what makes a glow
// read as hot — a pale core inside a halo that is still magenta, cyan or orange —
// where a filmic curve would have turned all three the same pinkish white.
//
// ?zebra in the URL swaps the picture for an exposure check (the calibration the
// materials are built on): green = a lit surface at 0.8…threshold, amber stripes
// = over the threshold (starts to glow), red stripes = 3 and up (glow territory).
import * as THREE from "three";
import { passMaterial } from "./fullscreen.ts";

/** Shockwaves that can cross the screen at once (extra ones replace the weakest). */
export const MAX_SHOCKS = 4;
/** Most samples the lens takes per pixel (at rest it takes three: one per colour). */
export const MAX_LENS_TAPS = 8;

const FRAGMENT = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform vec2 uSize;
  uniform float uBloom;
  uniform float uThreshold;
  uniform float uExposure;
  uniform float uFringe;
  uniform float uJolt;
  uniform float uSmear;
  uniform int uTaps;
  uniform vec3 uFlash;
  uniform float uHurt;
  uniform vec3 uHurtColor;
  uniform vec4 uShock[${MAX_SHOCKS}];
  uniform float uVignette;
  uniform float uGrain;
  uniform int uSeed;
  varying vec2 vUv;

  const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

  uint scramble(uint v) {
    uint s = v * 747796405u + 2891336453u;
    uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
    return (w >> 22u) ^ w;
  }
  float random(uvec2 p, uint salt) {
    return float(scramble(p.x + scramble(p.y + scramble(salt)))) * (1.0 / 4294967296.0);
  }

  // Each shock is (centre.xy, radius in screen heights, strength): the picture is
  // pushed outward just ahead of the front and drawn inward just behind it.
  vec2 refract_shocks(vec2 uv, float aspect) {
    vec2 push = vec2(0.0);
    for (int i = 0; i < ${MAX_SHOCKS}; i++) {
      vec4 s = uShock[i];
      if (s.w <= 0.0) continue;
      vec2 d = (uv - s.xy) * vec2(aspect, 1.0);
      float r = length(d);
      float x = (r - s.z) / (0.045 + s.z * 0.14);
      push -= (d / max(r, 1.0e-4)) * (x * exp(-x * x) * s.w);
    }
    return uv + push * vec2(1.0 / aspect, 1.0);
  }

  vec3 tone_map(vec3 c) {
    const float SHOULDER = 0.72; // the roll-off starts here; under it the picture is untouched
    const float WHITEN = 0.14; // how readily over-bright colour lets go of its hue
    float peak = max(c.r, max(c.g, c.b));
    if (peak <= SHOULDER) return c;
    float room = 1.0 - SHOULDER;
    float mapped = 1.0 - room * room / (peak + room - SHOULDER);
    float white = 1.0 - 1.0 / (1.0 + WHITEN * (peak - mapped));
    return mix(c * (mapped / peak), vec3(mapped), white);
  }

  // Restrained: shadows lean blue-black and never quite reach zero, highlights lean warm.
  vec3 grade(vec3 c) {
    float luma = dot(c, LUMA);
    c *= mix(vec3(0.90, 0.97, 1.10), vec3(1.0), smoothstep(0.0, 0.22, luma));
    c *= mix(vec3(1.0), vec3(1.035, 1.0, 0.95), smoothstep(0.45, 1.0, luma));
    return c + vec3(0.0008, 0.0012, 0.0024) * (1.0 - smoothstep(0.0, 0.05, luma));
  }

  vec3 to_srgb(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  }

  void main() {
    float aspect = uSize.x / uSize.y;
    vec2 uv = refract_shocks(vUv, aspect);

    #ifdef ZEBRA
      vec3 raw = texture(tScene, uv).rgb;
      float top = max(raw.r, max(raw.g, raw.b));
      float stripe = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) / 10.0));
      vec3 check = vec3(dot(raw, LUMA)) * 0.4;
      if (top >= 3.0) check = mix(vec3(1.0, 0.1, 0.05), vec3(1.0), stripe);
      else if (top >= uThreshold) check = mix(vec3(1.0, 0.75, 0.0), vec3(0.12), stripe);
      else if (top >= 0.8) check = vec3(0.1, 0.7, 0.25);
      gl_FragColor = vec4(to_srgb(check), 1.0);
      return;
    #endif

    // the lens: colour fringe and speed smear, both radial, both nothing at the centre
    // (uFringe and uSmear grow toward the corners; uJolt splits the whole frame)
    vec2 fromCentre = uv - 0.5;
    vec2 wide = fromCentre * vec2(aspect, 1.0);
    float edge = dot(wide, wide) / (0.25 * (aspect * aspect + 1.0)); // 0 centre … 1 corners
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy + float(uSeed & 63) * 5.588, vec2(0.06711056, 0.00583715))));
    vec3 sum = vec3(0.0);
    vec3 weight = vec3(0.0);
    for (int i = 0; i < ${MAX_LENS_TAPS}; i++) {
      if (i >= uTaps) break;
      float t = (float(i) + jitter) / float(uTaps);
      float s = 2.0 * t - 1.0;
      vec3 w = vec3(clamp(s, 0.0, 1.0), 1.0 - abs(s), clamp(-s, 0.0, 1.0)); // red at one end of the smear, blue at the other
      sum += texture(tScene, 0.5 + fromCentre * (1.0 + (edge * uFringe + uJolt) * s - edge * uSmear * t)).rgb * w;
      weight += w;
    }
    vec3 c = sum / weight;

    c += texture(tBloom, uv).rgb * uBloom;
    c = c * uExposure + uFlash;
    c = grade(tone_map(max(c, 0.0)));
    c *= 1.0 - uVignette * smoothstep(0.25, 1.1, edge);

    // damage: the whole frame flushes for an instant and its border burns — all four sides alike,
    // reaching further in the harder the hit, never as far as the middle where the fight is
    vec2 inset = min(vUv, 1.0 - vUv) * vec2(aspect, 1.0); // distance to each pair of sides, in screen heights
    float reach = mix(0.035, 0.11, uHurt);
    float burn = min(1.25, exp(-inset.x / reach) + exp(-inset.y / reach));
    c = mix(c, c * vec3(1.0, 0.4, 0.36), uHurt * 0.55);
    c += uHurtColor * (uHurt * burn * 0.6);

    // grain, in display space: it doubles as the dither that keeps dark gradients from banding
    uvec2 pixel = uvec2(gl_FragCoord.xy);
    float noise = random(pixel, uint(uSeed)) + random(pixel, uint(uSeed) + 977u) - 1.0;
    vec3 shown = to_srgb(c);
    shown += noise * uGrain * mix(1.0, 0.4, dot(shown, LUMA));
    gl_FragColor = vec4(shown, 1.0);
  }
`;

export interface Composite {
  material: THREE.ShaderMaterial;
  uniforms: {
    tScene: { value: THREE.Texture | null };
    tBloom: { value: THREE.Texture | null };
    uSize: { value: THREE.Vector2 };
    uBloom: { value: number };
    uThreshold: { value: number };
    uExposure: { value: number };
    uFringe: { value: number };
    uJolt: { value: number };
    uSmear: { value: number };
    uTaps: { value: number };
    uFlash: { value: THREE.Color };
    uHurt: { value: number };
    uHurtColor: { value: THREE.Color };
    uShock: { value: THREE.Vector4[] };
    uVignette: { value: number };
    uGrain: { value: number };
    uSeed: { value: number };
  };
}

export function createComposite(zebra: boolean, hurtColor: number): Composite {
  const shocks: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_SHOCKS; i++) shocks.push(new THREE.Vector4(0, 0, 0, 0));
  const uniforms = {
    tScene: { value: null },
    tBloom: { value: null },
    uSize: { value: new THREE.Vector2(1, 1) },
    uBloom: { value: 1 },
    uThreshold: { value: 1 },
    uExposure: { value: 1 },
    uFringe: { value: 0 },
    uJolt: { value: 0 },
    uSmear: { value: 0 },
    uTaps: { value: 3 },
    uFlash: { value: new THREE.Color(0, 0, 0) },
    uHurt: { value: 0 },
    uHurtColor: { value: new THREE.Color(hurtColor) },
    uShock: { value: shocks },
    uVignette: { value: 0 },
    uGrain: { value: 0 },
    uSeed: { value: 0 },
  };
  const material = passMaterial(FRAGMENT, uniforms);
  if (zebra) material.defines = { ZEBRA: 1 };
  return { material, uniforms };
}
