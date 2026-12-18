// streaks.ts — everything in flight that is made of light, redrawn from the world every frame.
//
// A tracer, a bolt, an orb, a rocket's flame, the glow around a shell: each is one
// instance of one quad, stretched from where the thing IS back along where it
// came from. Unlike the sprite pools (which remember what was born), this batch
// remembers nothing: the layer refills it from world state each frame, so a
// rebuilt renderer shows exactly the rounds that are in the air, and a paused
// one keeps showing them.
//
// Pure additive light on HDR colours — one draw call for the lot, none when the
// sky is empty.
import * as THREE from "three";
import type { RenderCtx } from "../layer.ts";
import { FOG_PARS, fogUniforms, pixelScale } from "./glsl.ts";

export const TRACER = 0; // a long round: white-hot head, tinted body, tail thinning to nothing
export const DART = 1; // enemy fire: a short fat bolt with a hard bright spine
export const ORB = 2; // a ball of plasma with a halo (no tail)
export const SOFT = 3; // a plain soft glow (no tail)
export const FLAME = 4; // a motor's exhaust: bright at the nozzle, ragged, flickering
export const COLLAR = 5; // a thin circle (no tail): where the lance will cross the ship's plane
export const SHEATH = 6; // a long even glow with no head: what fuses a row of rounds into one stream

export interface Streaks {
  /** Start this frame's batch. */
  begin(simTime: number): void;
  /**
   * One streak. Rail space: the head, and the vector from the head back to its tail
   * (zero for the round shapes). `width` in world units; colour is linear RGB with
   * the HDR glow multiplied in; `phase` (0..1) de-synchronises flicker.
   */
  add(shape: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, width: number, r: number, g: number, b: number, phase: number): void;
  /** Upload and show what was added. */
  end(): void;
  resize(): void;
}

const STRIDE = 12;

const VERTEX = /* glsl */ `
uniform float uPixel;
uniform float uMinPx;

attribute vec4 aHead; // head.xyz, width
attribute vec4 aTail; // head → tail, shape
attribute vec4 aTint; // colour, phase

varying vec2 vUv;
varying vec3 vColor;
varying vec3 vMisc; // shape, phase, how much of the quad's length is the round head

${FOG_PARS}

void main() {
  vec4 mv = viewMatrix * vec4(aHead.xyz, 1.0);
  vec3 tail = (viewMatrix * vec4(aTail.xyz, 0.0)).xyz;
  float depth = max(-mv.z, 0.001);

  // never thinner than a pixel or so: a distant round dims instead of flickering in and out
  float width = aHead.w;
  float floorW = uPixel * depth / projectionMatrix[1][1] * uMinPx;
  float thin = 1.0;
  if (width < floorW) {
    thin = width / floorW;
    width = floorW;
  }

  float cap = 1.0;
  float len = length(tail);
  if (len > 0.0001) {
    vec3 dir = tail / len;
    vec3 side = cross(normalize(mv.xyz), dir); // (this order keeps the quad facing the lens)
    float sl = length(side);
    side = sl > 0.001 ? side / sl : vec3(1.0, 0.0, 0.0);
    mv.xyz += tail * (0.5 - 0.5 * position.x) - dir * (position.x * width * 0.5) + side * (position.y * width * 0.5);
    cap = width / (len + width);
  } else {
    mv.xy += position.xy * width * 0.5;
  }
  gl_Position = projectionMatrix * mv;

  vUv = position.xy;
  float lens = smoothstep(1.0, 3.5, depth);
  vColor = aTint.rgb * (lens * (1.0 - fogAmount(depth)) * mix(thin, 1.0, 0.5));
  vMisc = vec3(aTail.w, aTint.w, cap);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uTime;

varying vec2 vUv;
varying vec3 vColor;
varying vec3 vMisc;

void main() {
  float shape = vMisc.x;
  float phase = vMisc.y;
  float cap = vMisc.z;
  float r = length(vUv);
  vec3 col = vColor;
  float m = 0.0;
  float heart = 0.0; // how much of this pixel burns white

  if (shape < 0.5 || (shape > 3.5 && shape < 4.5) || (shape > 0.5 && shape < 1.5) || shape > 5.5) {
    // the long shapes: x runs 0 (tail) … 1 (head), with a round nose of length cap
    float x = vUv.x * 0.5 + 0.5;
    float nose = 1.0 - 0.5 * cap;
    float t = clamp(x / nose, 0.0, 1.0); // 0 tail … 1 where the nose begins
    float across = abs(vUv.y);
    float d = x > nose ? length(vec2((x - nose) / (0.5 * cap), vUv.y)) : across;

    if (shape < 0.5) {
      // TRACER: the body narrows and fades toward the tail
      float wide = mix(0.3, 1.0, t);
      float f = max(0.0, 1.0 - (x > nose ? d : across / wide));
      m = f * f * (0.12 + 0.88 * t * t);
      heart = smoothstep(0.55, 1.0, f) * smoothstep(0.35, 1.0, t);
    } else if (shape > 5.5) {
      // SHEATH: no head at all — it swells from nothing and melts back to nothing, so a row of them is seamless
      float f = max(0.0, 1.0 - across);
      m = f * f * smoothstep(0.0, 0.45, x) * (1.0 - smoothstep(0.55, 1.0, x));
    } else if (shape < 1.5) {
      // DART: widest behind the nose, a hard spine, a short tail
      float wide = mix(0.2, 1.0, smoothstep(0.0, 0.7, t));
      float f = max(0.0, 1.0 - (x > nose ? d : across / wide));
      m = f * f * (0.25 + 0.75 * t);
      heart = smoothstep(0.5, 0.95, f) * smoothstep(0.1, 0.8, t);
    } else {
      // FLAME: a ragged tongue, flickering along its length
      float lick = 0.75 + 0.25 * sin(t * 19.0 - uTime * 90.0 + phase * 40.0) * sin(t * 7.0 + uTime * 53.0 + phase * 17.0);
      float wide = mix(0.15, 1.0, t * t) * lick;
      float f = max(0.0, 1.0 - (x > nose ? d : across / wide));
      m = f * f * t * (0.4 + 0.6 * t) * (0.8 + 0.2 * lick);
      heart = smoothstep(0.45, 1.0, f) * smoothstep(0.55, 1.0, t);
    }
  } else if (shape < 2.5) {
    // ORB: a dense ball, a bright rim that breathes, a wide halo
    float g = max(0.0, 1.0 - r);
    float pulse = 0.85 + 0.15 * sin(uTime * 11.0 + phase * 6.2832);
    float ball = smoothstep(0.5, 0.38, r);
    float rim = smoothstep(0.12, 0.0, abs(r - 0.42)) * pulse;
    m = g * g * 0.55 + ball * 0.9 + rim * 0.8;
    heart = smoothstep(0.34, 0.0, r) * 0.85;
  } else if (shape < 3.5) {
    // SOFT: a wide skirt around a hot middle
    float g = max(0.0, 1.0 - r);
    m = g * g * (0.3 + 1.7 * g * g);
  } else {
    // COLLAR: a thin circle
    float edge = abs(r - 0.9) / 0.07;
    m = max(0.0, 1.0 - edge * edge) + 0.12 * smoothstep(1.0, 0.6, r);
  }

  vec3 white = vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))) * 1.6 + col * 0.6;
  gl_FragColor = vec4(mix(col, white, heart) * m, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createStreaks(ctx: RenderCtx, capacity: number, renderOrder: number): Streaks {
  const data = new Float32Array(capacity * STRIDE);
  const buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1);
  buffer.setUsage(THREE.DynamicDrawUsage);

  const geo = ctx.own(new THREE.InstancedBufferGeometry());
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  geo.setAttribute("aHead", new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  geo.setAttribute("aTail", new THREE.InterleavedBufferAttribute(buffer, 4, 4));
  geo.setAttribute("aTint", new THREE.InterleavedBufferAttribute(buffer, 4, 8));
  geo.instanceCount = 0;

  const uniforms = {
    ...fogUniforms(),
    uTime: { value: 0 },
    uPixel: { value: pixelScale(ctx.size) },
    uMinPx: { value: 2.0 },
  };
  const mat = ctx.own(new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true, // light is simply added
    fog: true,
  }));

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = renderOrder;
  ctx.scene.add(mesh);

  const range = { start: 0, count: 0 };
  let count = 0;

  return {
    begin(simTime) {
      count = 0;
      uniforms.uTime.value = simTime % 512; // the flicker only needs the fraction: keep it precise
    },

    add(shape, x, y, z, tx, ty, tz, width, r, g, b, phase) {
      if (count >= capacity) return;
      const at = count * STRIDE;
      count++;
      data[at] = x; data[at + 1] = y; data[at + 2] = -z; data[at + 3] = width;
      data[at + 4] = tx; data[at + 5] = ty; data[at + 6] = -tz; data[at + 7] = shape;
      data[at + 8] = r; data[at + 9] = g; data[at + 10] = b; data[at + 11] = phase;
    },

    end() {
      geo.instanceCount = count;
      mesh.visible = count > 0;
      if (count === 0) return;
      range.start = 0;
      range.count = count * STRIDE;
      if (buffer.updateRanges.length === 0) buffer.updateRanges.push(range);
      buffer.needsUpdate = true;
    },

    resize() {
      uniforms.uPixel.value = pixelScale(ctx.size);
    },
  };
}
