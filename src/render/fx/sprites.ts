// sprites.ts — a fixed-capacity pool of camera-facing sprites that the GPU animates.
//
// Every spark, flash, shock ring, fireball lobe and smoke puff is one instance of
// one quad. A sprite is written ONCE, when it is born: where, how fast, how long,
// which colours. From then on the vertex shader works out where it is from the
// sim clock alone — so
//   • nothing is simulated or re-uploaded per frame (a burst costs a few hundred
//     float writes, a quiet frame costs nothing: the mesh is switched off);
//   • pause freezes every sprite mid-air and slow motion crawls, for free;
//   • a sprite born AFTER this frame's bookkeeping still shows up this frame.
// The pool is a ring: when it is full the oldest sprites are overwritten, which is
// the hard cap that lets a chain reaction thin out instead of dropping frames.
//
// FRAMES OF REFERENCE (the `anchor` of a sprite):
//   WORLD  it belongs to the scenery: swept back past the ship by the world scroll
//   SHIP   it rides with the ship's lateral motion (muzzle flash, engine wash)
//   RAIL   it holds its place ahead of the ship (the flash on a foe keeping station)
//
// Two flavours share the vertex shader: a LIGHT pool (HDR: sparks, glows, rings,
// glints — pure additive — and fire, which also hides what is behind it, so a
// fireball has a surface instead of a sum) and a SMOKE pool (lit by the sun, never
// blooms).
import * as THREE from "three";
import type { RenderCtx } from "../layer.ts";
import { SUN_DIR } from "../layer.ts";
import { PAL } from "../../palette.ts";
import { FOG_PARS, fogUniforms, pixelScale } from "./glsl.ts";

// ── shapes of the light pool ──
export const SPARK = 0; // a streak stretched along its own motion: hot head, tapering tail
export const GLOW = 1; // a soft round flash
export const RING = 2; // a thin shock front (its size is the DIAMETER it reaches)
export const FIRE = 3; // a rolling lobe of flame that erodes as it cools
export const STAR = 4; // a four-point glint

export const WORLD = 0;
export const SHIP = 1;
export const RAIL = 2;

/** One sprite, as handed to emit(). Rail space; colours are linear RGB with the HDR glow already multiplied in. */
export interface Sprite {
  x: number; y: number; z: number;
  /** Velocity in the anchor's own frame (u/s). */
  vx: number; vy: number; vz: number;
  /** Seconds from now until it appears (0 = this frame). */
  delay: number;
  life: number;
  size: number; // world units across at birth
  grow: number; // size multiplier reached at death
  drag: number; // velocity damping, 1/s
  r0: number; g0: number; b0: number; // colour at birth
  r1: number; g1: number; b1: number; // colour at death
  shape: number; // light pool: SPARK … STAR
  opacity: number; // smoke pool: 0..1
  seed: number; // 0..1: rotation and noise offset
  stretch: number; // SPARK: seconds of its own motion the streak covers
  spin: number; // rad/s
  aux: number; // RING: thickness of the front (fraction of its final radius) · smoke: fraction of life spent fading in
  anchor: number; // WORLD | SHIP | RAIL
  pierce: number; // 0..1: how much of the distance haze it ignores (a signal flare is not scenery)
}

export function blankSprite(): Sprite {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, delay: 0, life: 1, size: 1, grow: 1, drag: 0,
    r0: 1, g0: 1, b0: 1, r1: 1, g1: 1, b1: 1, shape: GLOW, opacity: 1, seed: 0, stretch: 0, spin: 0, aux: 0, anchor: WORLD, pierce: 0,
  };
}

export interface SpritePool {
  readonly mesh: THREE.Mesh;
  emit(s: Sprite): void;
  /**
   * Move the pool's "now": the sim clock, the forward speed (the world scroll is
   * integrated from it) and where the ship is. Called once per frame, and again
   * whenever something is about to be born at a different moment (an event's tick).
   */
  advance(time: number, speed: number, shipX: number, shipY: number): void;
  resize(): void;
  /** Kill everything (the world was replaced). */
  flush(): void;
}

export interface SpritePoolOptions {
  capacity: number;
  /** true = the smoke flavour (sun-lit, never blooms); false = light. */
  blend: boolean;
  noise: THREE.Texture;
  renderOrder: number;
  /** Sprites never get thinner than this many pixels (0 = no floor). */
  minPixels?: number;
}

const STRIDE = 25;
// Float32 keeps ~7 digits: re-base the clock and the scroll long before that costs a sprite its smoothness.
const REBASE_TIME = 600;
const REBASE_SCROLL = 6000;

const VERTEX = /* glsl */ `
uniform float uTime;
uniform float uScroll;
uniform float uSpeed;
uniform vec2 uShip;
uniform float uPixel;
uniform float uMinPx;
uniform vec2 uLens;
uniform vec3 uSun;

attribute vec4 aA; // origin.xyz, birth
attribute vec4 aB; // velocity.xyz, life
attribute vec4 aC; // size, grow, drag, scroll at birth
attribute vec4 aD; // colour at birth, anchor
attribute vec4 aE; // colour at death, shape | opacity
attribute vec4 aF; // seed, stretch, spin, aux
attribute float aG; // haze ignored

varying vec2 vUv;
varying vec3 vColor;
varying vec3 vEnd;
varying vec4 vMisc; // life fraction, shape | opacity, seed, aux
varying vec2 vSpin;
varying float vCap;
varying float vFog;
varying vec3 vSun;

${FOG_PARS}

void main() {
  vUv = position.xy;
  vColor = vec3(0.0);
  vEnd = vec3(0.0);
  vMisc = vec4(0.0);
  vSpin = vec2(1.0, 0.0);
  vCap = 1.0;
  vFog = 0.0;
  vSun = vec3(0.0, 0.0, 1.0);

  float age = uTime - aA.w;
  float life = aB.w;
  if (life <= 0.0 || age < -0.0125 || age >= life) {
    // an empty slot, not born yet, or spent: off the screen
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  age = max(age, 0.0); // born within this very tick
  float k = age / life;

  float drag = aC.z;
  float slow = exp(-drag * age);
  float coast = drag > 0.001 ? (1.0 - slow) / drag : age;
  vec3 p = aA.xyz + aB.xyz * coast;
  vec3 v = aB.xyz * slow;
  float anchor = aD.w;
  if (anchor < 0.5) {
    p.z += uScroll - aC.w; // the world has scrolled this far since it was born
    v.z += uSpeed;
  } else if (anchor < 1.5) {
    p.xy += uShip;
  }

  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  float depth = max(-mvPosition.z, 0.001);

  float rest = 1.0 - k;
  bool ring = aE.w > 1.5 && aE.w < 2.5;
  #ifdef BLEND
    ring = false;
  #endif
  // everything swells fast and settles; a shock front leaves faster still
  float grown = mix(1.0, aC.y, 1.0 - (ring ? rest * rest * rest * rest : rest * rest));
  float size = aC.x * grown;
  float floorSize = uPixel * depth / projectionMatrix[1][1] * uMinPx;
  float thin = 1.0;
  if (size < floorSize) {
    thin = size / floorSize;
    size = floorSize;
  }

  bool streak = false;
  #ifndef BLEND
  if (aF.y > 0.0) {
    vec3 along = (viewMatrix * vec4(v, 0.0)).xyz * min(aF.y, age + 0.004);
    float len = length(along);
    vec3 dir = len > 0.0001 ? along / len : vec3(0.0, 1.0, 0.0);
    vec3 side = cross(dir, normalize(mvPosition.xyz));
    float sl = length(side);
    if (sl > 0.02) {
      // head at the particle, tail where it was a moment ago
      side /= sl;
      mvPosition.xyz += -along * (0.5 - 0.5 * position.x) + dir * (position.x * size * 0.5) + side * (position.y * size * 0.5);
      vCap = size / (len + size);
      streak = true;
    }
  }
  #endif
  if (!streak) mvPosition.xy += position.xy * size * 0.5;
  gl_Position = projectionMatrix * mvPosition;

  float lens = smoothstep(uLens.x, uLens.y, depth);
  float fog = fogAmount(depth) * (1.0 - aG);
  float turn = aF.x * 6.2832 + aF.z * age;
  vSpin = vec2(cos(turn), sin(turn));
  #ifdef BLEND
    float cooled = 1.0 - (1.0 - k) * (1.0 - k) * (1.0 - k);
    vColor = mix(aD.rgb, aE.rgb, cooled);
    vMisc = vec4(k, aE.w * lens, aF.x, aF.w);
    vFog = fog;
    vSun = normalize(mat3(viewMatrix) * uSun);
  #else
    float shape = aE.w;
    float aux = aF.w;
    // a shock front keeps its width in world units while its radius grows
    if (ring) aux = clamp(aux * aC.y / grown, 0.03, 0.95);
    float seen = lens * (1.0 - fog) * mix(thin, 1.0, 0.4);
    // fire grades between its two colours per pixel (by heat); everything else cools as it ages
    bool fire = shape > 2.5 && shape < 3.5;
    vColor = (fire ? aD.rgb : mix(aD.rgb, aE.rgb, k)) * seen;
    vEnd = aE.rgb * seen;
    vMisc = vec4(k, shape, aF.x, aux);
  #endif
}
`;

const FRAGMENT_ADD = /* glsl */ `
uniform sampler2D uNoise;

varying vec2 vUv;
varying vec3 vColor;
varying vec3 vEnd;
varying vec4 vMisc;
varying vec2 vSpin;
varying float vCap;

void main() {
  float k = vMisc.x;
  float shape = vMisc.y;
  float r = length(vUv);
  float fade = 1.0 - k;
  float m = 0.0;
  float cover = 0.0; // how much of what is behind it this sprite hides (only fire is thick enough to)
  vec3 col = vColor;

  if (shape < 0.5) {
    // SPARK: a round hot head; behind it the streak narrows and dims toward the tail
    float x = vUv.x * 0.5 + 0.5;
    float head = 1.0 - 0.5 * vCap;
    float d;
    float gain = 1.0;
    if (x > head) {
      d = length(vec2((x - head) / (0.5 * vCap), vUv.y));
    } else {
      float t = x / head;
      d = abs(vUv.y) / mix(0.35, 1.0, t);
      gain = t * t;
    }
    float f = max(0.0, 1.0 - d * d);
    m = f * f * gain * fade * sqrt(fade);
  } else if (shape < 1.5) {
    // GLOW: a wide soft skirt around a hot heart
    float g = max(0.0, 1.0 - r);
    m = g * g * (0.3 + 1.7 * g * g) * fade * fade;
  } else if (shape < 2.5) {
    // RING: a hard leading edge with a soft wake inside it
    float w = vMisc.w;
    float d = (r - (1.0 - w)) / w;
    float crest = d > 0.0 ? 1.0 - smoothstep(0.0, 1.0, d) : exp(d * 1.6);
    m = crest * fade * sqrt(fade) * step(r, 1.0);
  } else if (shape < 3.5) {
    // FIRE: two octaves of drifting noise eat the lobe away as it cools
    vec2 q = vec2(vSpin.x * vUv.x - vSpin.y * vUv.y, vSpin.y * vUv.x + vSpin.x * vUv.y);
    float seed = vMisc.z;
    float n1 = texture2D(uNoise, q * 0.23 + vec2(seed * 7.31, seed * 3.17) + k * vec2(0.09, -0.06)).r;
    float n2 = texture2D(uNoise, q * 0.52 - vec2(seed * 1.73, seed * 9.21) - k * vec2(0.05, 0.12)).g;
    float body = max(0.0, 1.0 - r * r);
    float dens = body * (0.3 + 0.9 * n1) * (0.45 + 1.1 * n2);
    float cut = 0.04 + k * 0.62;
    m = smoothstep(cut, cut + 0.2, dens) * (1.0 - smoothstep(0.75, 1.0, k));
    // white-hot where it is dense and young, through the tint, down to a deep ember at the rim and with age
    float heat = clamp((dens - 0.1) * 1.6, 0.0, 1.0) * (1.0 - 0.88 * k);
    vec3 white = mix(vColor, vec3(dot(vColor, vec3(0.2126, 0.7152, 0.0722))), 0.65) * 2.0;
    col = mix(vEnd * 0.35, vEnd, smoothstep(0.0, 0.2, heat));
    col = mix(col, vColor, smoothstep(0.2, 0.6, heat));
    col = mix(col, white, smoothstep(0.7, 1.0, heat));
    cover = m * 0.85;
  } else {
    // STAR: a small hot heart and four spikes, turned by the sprite's own angle
    vec2 q = abs(vec2(vSpin.x * vUv.x - vSpin.y * vUv.y, vSpin.y * vUv.x + vSpin.x * vUv.y));
    float g = max(0.0, 1.0 - r);
    float spikes = exp(-q.y * 16.0) * max(0.0, 1.0 - q.x) + exp(-q.x * 16.0) * max(0.0, 1.0 - q.y);
    m = (1.4 * g * g * g + spikes * (0.3 + 0.7 * g)) * fade * fade;
  }

  gl_FragColor = vec4(col * m, cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const FRAGMENT_BLEND = /* glsl */ `
uniform sampler2D uNoise;
uniform vec3 uSunTint;

varying vec2 vUv;
varying vec3 vColor;
varying vec4 vMisc;
varying vec2 vSpin;
varying float vFog;
varying vec3 vSun;

${FOG_PARS}

void main() {
  float k = vMisc.x;
  float r2 = dot(vUv, vUv);
  if (r2 >= 1.0) discard;

  vec2 q = vec2(vSpin.x * vUv.x - vSpin.y * vUv.y, vSpin.y * vUv.x + vSpin.x * vUv.y);
  float seed = vMisc.z;
  float n1 = texture2D(uNoise, q * 0.21 + vec2(seed * 5.13, seed * 8.71) + k * vec2(0.04, 0.07)).r;
  float n2 = texture2D(uNoise, q * 0.47 + vec2(seed * 2.37, seed * 1.91) - k * vec2(0.06, 0.03)).g;
  float body = 1.0 - r2;
  float dens = body * (0.3 + 0.7 * n1) * (0.55 + 0.9 * n2);
  float cut = mix(0.03, 0.4, k); // wisps thin out as the puff ages
  float a = smoothstep(cut, cut + 0.32, dens);
  a *= smoothstep(0.0, max(vMisc.w, 0.001), k) * pow(1.0 - k, 1.3) * vMisc.y;

  // a soft ball lit by the sun: one bright shoulder, hollows in shade
  vec3 nrm = normalize(vec3(vUv, sqrt(body) + 0.3));
  float sun = clamp(dot(nrm, vSun) * 0.5 + 0.5, 0.0, 1.0);
  vec3 lit = vColor * (0.45 + 0.95 * sun * sun) + uSunTint * (0.22 * pow(sun, 5.0));
  lit *= 0.7 + 0.6 * n1;
  lit = min(lit, vec3(0.9)); // smoke never blooms
  #ifdef USE_FOG
    lit = mix(lit, fogColor, vFog);
  #endif

  gl_FragColor = vec4(lit * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createSpritePool(ctx: RenderCtx, o: SpritePoolOptions): SpritePool {
  const capacity = o.capacity;
  const data = new Float32Array(capacity * STRIDE);
  const buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1);
  buffer.setUsage(THREE.DynamicDrawUsage);

  const geo = ctx.own(new THREE.InstancedBufferGeometry());
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  const names = ["aA", "aB", "aC", "aD", "aE", "aF"];
  for (let i = 0; i < names.length; i++) geo.setAttribute(names[i], new THREE.InterleavedBufferAttribute(buffer, 4, i * 4));
  geo.setAttribute("aG", new THREE.InterleavedBufferAttribute(buffer, 1, 24));
  geo.instanceCount = capacity;

  const uniforms = {
    ...fogUniforms(),
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uSpeed: { value: 0 },
    uShip: { value: new THREE.Vector2() },
    uPixel: { value: pixelScale(ctx.size) },
    uMinPx: { value: o.minPixels ?? 0 },
    uLens: { value: new THREE.Vector2(o.blend ? 2.5 : 1.0, o.blend ? 9.0 : 4.0) },
    uSun: { value: new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z) },
    uSunTint: { value: new THREE.Color(PAL.sun) },
    uNoise: { value: o.noise },
  };
  const mat = ctx.own(new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: o.blend ? FRAGMENT_BLEND : FRAGMENT_ADD,
    defines: o.blend ? { BLEND: 1 } : {},
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    premultipliedAlpha: true, // rgb is added as it stands; alpha only says how much of the background it hides
    fog: true,
  }));

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = o.renderOrder;
  ctx.scene.add(mesh);

  let head = 0;
  let clock = Number.NaN; // sim seconds; NaN until the first advance()
  let scroll = 0; // metres of world scroll integrated so far
  let timeBase = 0, scrollBase = 0; // what the float32 attributes are measured from
  let shipX = 0, shipY = 0;
  let aliveUntil = -Infinity;

  // One reusable upload range: three clears the list after each upload, so "empty" means "start a new range".
  const range = { start: 0, count: 0 };
  const touch = (offset: number) => {
    const ranges = buffer.updateRanges;
    if (ranges.length === 0) {
      range.start = offset;
      range.count = STRIDE;
      ranges.push(range);
    } else if (offset === range.start + range.count) {
      range.count += STRIDE;
    } else if (offset < range.start || offset > range.start + range.count) {
      range.start = 0; // wrapped around the ring: send the lot
      range.count = data.length;
    }
    buffer.needsUpdate = true;
  };
  const touchAll = () => {
    const ranges = buffer.updateRanges;
    if (ranges.length === 0) ranges.push(range);
    range.start = 0;
    range.count = data.length;
    buffer.needsUpdate = true;
  };

  const rebase = () => {
    const newTime = clock - 1, newScroll = scroll - 1;
    const dt = newTime - timeBase, ds = newScroll - scrollBase;
    const now = clock - timeBase;
    for (let at = 0; at < data.length; at += STRIDE) {
      if (now - data[at + 3] >= data[at + 7]) { data[at + 7] = 0; continue; } // spent: an empty slot from here on
      data[at + 3] -= dt;
      data[at + 11] -= ds;
    }
    timeBase = newTime;
    scrollBase = newScroll;
    touchAll();
  };

  return {
    mesh,

    emit(s) {
      if (clock !== clock) return; // no clock yet: nothing can be placed in time
      const at = head * STRIDE;
      head = (head + 1) % capacity;
      const riding = s.anchor === SHIP;
      data[at] = riding ? s.x - shipX : s.x;
      data[at + 1] = riding ? s.y - shipY : s.y;
      data[at + 2] = -s.z;
      data[at + 3] = clock + s.delay - timeBase;
      data[at + 4] = s.vx;
      data[at + 5] = s.vy;
      data[at + 6] = -s.vz;
      data[at + 7] = s.life;
      data[at + 8] = s.size;
      data[at + 9] = s.grow;
      data[at + 10] = s.drag;
      data[at + 11] = scroll - scrollBase;
      data[at + 12] = s.r0;
      data[at + 13] = s.g0;
      data[at + 14] = s.b0;
      data[at + 15] = s.anchor;
      data[at + 16] = s.r1;
      data[at + 17] = s.g1;
      data[at + 18] = s.b1;
      data[at + 19] = o.blend ? s.opacity : s.shape;
      data[at + 20] = s.seed;
      data[at + 21] = s.stretch;
      data[at + 22] = s.spin;
      data[at + 23] = s.aux;
      data[at + 24] = s.pierce;
      touch(at);
      const until = clock + s.delay + s.life;
      if (until > aliveUntil) aliveUntil = until;
      mesh.visible = true;
    },

    advance(time, speed, sx, sy) {
      const dt = time - clock;
      if (dt > -0.05 && dt < 0.5) scroll += speed * dt; // (anything else is a new world or a long stall: no lurch)
      clock = time;
      shipX = sx;
      shipY = sy;
      if (clock - timeBase > REBASE_TIME || clock < timeBase || scroll - scrollBase > REBASE_SCROLL) rebase();
      uniforms.uTime.value = clock - timeBase;
      uniforms.uScroll.value = scroll - scrollBase;
      uniforms.uSpeed.value = speed;
      uniforms.uShip.value.set(sx, sy);
      mesh.visible = clock < aliveUntil;
    },

    resize() {
      uniforms.uPixel.value = pixelScale(ctx.size);
    },

    flush() {
      for (let at = 0; at < data.length; at += STRIDE) data[at + 7] = 0;
      touchAll();
      head = 0;
      clock = Number.NaN;
      scroll = timeBase = scrollBase = 0;
      aliveUntil = -Infinity;
      mesh.visible = false;
    },
  };
}
