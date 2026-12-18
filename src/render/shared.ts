// shared.ts — uniforms every material reads (sun, ambient, fog, sky reflection,
// the three dynamic "flash" lights) plus the hull material itself. One object
// per uniform, shared by reference: set a value once and every hull in the
// scene picks it up on the next draw.
import * as THREE from "three";

export const U = {
  uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.75).normalize() },
  uSunCol: { value: new THREE.Color(1.5, 1.3, 1.1) },
  uAmbTop: { value: new THREE.Color(0.1, 0.16, 0.24) },
  uAmbBot: { value: new THREE.Color(0.05, 0.04, 0.07) },
  uRimCol: { value: new THREE.Color(0.2, 0.5, 0.9) },
  uFogCol: { value: new THREE.Color(0.02, 0.05, 0.09) },
  uEnv: { value: null as THREE.Texture | null },
  uEnvRot: { value: new THREE.Matrix3() },
  uLPos: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
  uLCol: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
  uTime: { value: 0 },
};

const HULL_VERT = /* glsl */ `
attribute vec3 aCol;
varying vec3 vN; varying vec3 vNo; varying vec3 vW; varying vec3 vO; varying vec3 vC;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 wp = modelMatrix * p;
  vW = wp.xyz;
  vO = position;
  vNo = normal;
  vN = mat3(modelMatrix) * n;
  vC = aCol;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const HULL_FRAG = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uAmbTop, uAmbBot, uRimCol, uFogCol;
uniform samplerCube uEnv; uniform mat3 uEnvRot;
uniform vec3 uLPos[3]; uniform vec3 uLCol[3];
uniform vec3 uTint; uniform vec3 uGlow;
uniform float uFlash, uGloss, uPanel, uFogNear, uFogFar, uFade, uFill;
varying vec3 vN; varying vec3 vNo; varying vec3 vW; varying vec3 vO; varying vec3 vC;

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  vec3 toCam = cameraPosition - vW;
  float dist = length(toCam);
  // far things dissolve in through a screen-door instead of popping
  float fog = smoothstep(uFogNear, uFogFar, dist);
  float gone = max(smoothstep(0.55, 1.0, fog), 1.0 - uFade);
  if (gone > 0.0 && gone >= ign(gl_FragCoord.xy)) discard;

  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = toCam / dist;
  vec3 base = vC * uTint;

  // plating: panel seams + a little per-panel tone variation
  if (uPanel > 0.0) {
    vec3 q = vO * uPanel;
    vec3 f = abs(fract(q + 0.5) - 0.5);
    vec3 use = step(abs(normalize(vNo)), vec3(0.8));
    float d = min(min(mix(1.0, f.x, use.x), mix(1.0, f.y, use.y)), mix(1.0, f.z, use.z));
    float seam = 1.0 - smoothstep(0.0, 0.045, d);
    float tone = hash(floor(q + 0.5));
    base *= (0.82 + 0.3 * tone) * (1.0 - seam * 0.55);
  }

  float nl = dot(N, uSunDir);
  float diff = max(nl, 0.0);
  float wrap = max((nl + 0.4) / 1.4, 0.0);
  vec3 amb = mix(uAmbBot, uAmbTop, N.y * 0.5 + 0.5);
  vec3 col = base * (amb + uSunCol * (diff * 0.8 + wrap * 0.2));

  vec3 H = normalize(uSunDir + V);
  float nh = max(dot(N, H), 0.0);
  col += uSunCol * pow(nh, 48.0) * uGloss * 0.9 * step(0.0, nl);

  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 R = reflect(-V, N);
  vec3 env = textureLod(uEnv, uEnvRot * R, 3.0).rgb;
  col += env * (0.25 + fres * 2.2) * uGloss;
  col += uRimCol * fres * 0.5 * (0.35 + uGloss);

  // explosions, muzzle flashes and engines throw light on nearby hulls
  for (int i = 0; i < 3; i++) {
    vec3 L = uLPos[i] - vW;
    float d2 = dot(L, L);
    float att = 1.0 / (1.0 + d2 * 0.012);
    col += (base + 0.06) * uLCol[i] * max(dot(N, L * inversesqrt(d2 + 1e-4)) * 0.75 + 0.25, 0.0) * att;
  }

  // a headlamp from the camera: hostile hulls must read even when backlit
  col += base * uFill * (0.3 + 0.7 * max(dot(N, V), 0.0));

  col += uGlow;
  col = mix(col, vec3(2.6, 2.3, 2.0), uFlash);
  col = mix(col, uFogCol, fog * 0.8);
  gl_FragColor = vec4(col, 1.0);
}`;

export interface HullOpts {
  tint?: THREE.ColorRepresentation;
  gloss?: number;
  panel?: number;
  fogNear?: number;
  fogFar?: number;
  fill?: number; // camera-side fill light (enemies), 0 = none
}

/** Faceted, lit hull. Every instance gets its own uFlash/uTint/uFade but
 *  shares the compiled program and all the scene-wide uniforms. */
export function hullMaterial(o: HullOpts = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: HULL_VERT,
    fragmentShader: HULL_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      ...U,
      uTint: { value: new THREE.Color(o.tint ?? 0xffffff) },
      uGlow: { value: new THREE.Color(0, 0, 0) },
      uFlash: { value: 0 },
      uFade: { value: 1 },
      uGloss: { value: o.gloss ?? 0.5 },
      uPanel: { value: o.panel ?? 0 },
      uFogNear: { value: o.fogNear ?? 250 },
      uFogFar: { value: o.fogFar ?? 440 },
      uFill: { value: o.fill ?? 0 },
    },
  });
}

/** Unlit HDR colour: anything meant to bloom. */
export function glowMaterial(r: number, g: number, b: number, opts: Partial<THREE.MeshBasicMaterialParameters> = {}): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ fog: false, ...opts });
  m.color.setRGB(r, g, b);
  return m;
}

export function additive(m: THREE.Material): THREE.Material {
  m.transparent = true;
  m.blending = THREE.AdditiveBlending;
  m.depthWrite = false;
  return m;
}

// ── tiny deterministic rng for model + scenery generation ──
export function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => {
    let t = (s = (s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const GLSL_NOISE = /* glsl */ `
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec3(17.1, 3.7, 9.2); a *= 0.5; }
  return s;
}`;
