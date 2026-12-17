// nebula.ts — the deep sky, painted once.
//
// The gas clouds are far too expensive to compute per pixel per frame (dozens of
// noise octaves) and never change, so they are rendered a single time at boot
// into a cube map; from then on the sky costs one texture read per pixel.
//
// THE COMPOSITION is designed, not just noise:
//   • a river of gas on a great circle that starts behind the sun and sweeps
//     across the upper half of the forward view — teal near the sun, violet as
//     it runs away from it, cut by dark dust lanes;
//   • the dust nearest the sun catches its light: ember;
//   • everywhere else, faint wisps and unresolved star dust — and the middle of
//     the forward view kept the darkest, because that is where the fight is.
// Brightness tops out around the palette's own nebula colours, which are dark on
// purpose: tracers, bolts and the HUD must always read against this.
import * as THREE from "three";
import { passMaterial, type Fullscreen } from "./fullscreen.ts";
import { SUN_DIR } from "../layer.ts";
import { PAL } from "../../palette.ts";

const FACE_SIZE = 1024;

/**
 * Pole of the great circle the river of gas runs along: from the sun, across the
 * upper half of the forward view, to the right-hand edge of the frame.
 */
export const RIVER_POLE = new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z).cross(new THREE.Vector3(0.8, 0.12, -0.59)).normalize();

// The cube faces, in WebGL's order and orientation: [toward, per +u, per +v].
const FACES: [number, number, number][][] = [
  [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  [[-1, 0, 0], [0, 0, 1], [0, -1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, 0, 1], [1, 0, 0], [0, -1, 0]],
  [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],
];

const PAINT = /* glsl */ `
  uniform vec3 uFaceZ;
  uniform vec3 uFaceX;
  uniform vec3 uFaceY;
  uniform vec3 uSun;
  uniform vec3 uPole;
  uniform vec3 uVoid;
  uniform vec3 uTeal;
  uniform vec3 uViolet;
  uniform vec3 uEmber;
  uniform vec3 uStar;
  varying vec2 vUv;

  uint scramble(uvec3 p) {
    p *= uvec3(0x9E3779B1u, 0x85EBCA77u, 0xC2B2AE3Du);
    uint h = p.x ^ p.y ^ p.z;
    h ^= h >> 15; h *= 0x2C1B3C6Du;
    h ^= h >> 12; h *= 0x297A2D39u;
    return h ^ (h >> 15);
  }
  vec3 slope(ivec3 cell) {
    uint h = scramble(uvec3(cell));
    return vec3(float(h & 1023u), float((h >> 10) & 1023u), float((h >> 20) & 1023u)) / 511.5 - 1.0;
  }
  // gradient noise, roughly −1..1
  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = p - i;
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    ivec3 c = ivec3(i);
    float x00 = mix(dot(slope(c), f), dot(slope(c + ivec3(1, 0, 0)), f - vec3(1, 0, 0)), u.x);
    float x10 = mix(dot(slope(c + ivec3(0, 1, 0)), f - vec3(0, 1, 0)), dot(slope(c + ivec3(1, 1, 0)), f - vec3(1, 1, 0)), u.x);
    float x01 = mix(dot(slope(c + ivec3(0, 0, 1)), f - vec3(0, 0, 1)), dot(slope(c + ivec3(1, 0, 1)), f - vec3(1, 0, 1)), u.x);
    float x11 = mix(dot(slope(c + ivec3(0, 1, 1)), f - vec3(0, 1, 1)), dot(slope(c + ivec3(1, 1, 1)), f - vec3(1, 1, 1)), u.x);
    return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z) * 1.35;
  }
  float billow(vec3 p, int octaves) {
    float sum = 0.0, gain = 0.5;
    for (int i = 0; i < octaves; i++) {
      sum += gain * noise(p);
      p = p * 2.03 + vec3(17.1, -9.3, 5.7);
      gain *= 0.5;
    }
    return sum;
  }
  // 0..1, bright along thin creases: filaments
  float crease(vec3 p, int octaves) {
    float sum = 0.0, gain = 0.5;
    for (int i = 0; i < octaves; i++) {
      float n = 1.0 - abs(noise(p));
      sum += gain * n * n;
      p = p * 2.07 + vec3(-4.3, 13.9, 8.1);
      gain *= 0.5;
    }
    return sum;
  }

  void main() {
    vec2 f = vUv * 2.0 - 1.0;
    vec3 d = normalize(uFaceZ + f.x * uFaceX + f.y * uFaceY);

    float toSun = dot(d, uSun);
    float off = dot(d, uPole); // 0 on the river's centreline

    vec3 q = d * 1.7;
    vec3 warp = vec3(billow(q + 3.1, 4), billow(q + 19.7, 4), billow(q - 11.3, 4));
    float cloud = billow(q * 1.35 + warp * 1.6, 6);
    float threads = crease(q * 2.6 + warp * 2.2, 5);
    float lanes = smoothstep(0.5, 0.8, crease(q * 1.9 - warp * 1.4 + 7.0, 4));

    // the river: a band, patchy along its length, thinning toward the middle of the forward view
    float river = exp(-pow(off / 0.27, 2.0)) * (0.5 + 0.95 * smoothstep(-0.3, 0.45, billow(d * 0.9 + 40.0, 3)));
    float calm = 1.0 - 0.55 * smoothstep(0.80, 0.985, dot(d, vec3(0.0, -0.08, -1.0)));
    float gas = river * smoothstep(-0.2, 0.45, cloud) * (0.5 + 0.8 * threads) * (1.0 - 0.82 * lanes) * calm;
    float wisps = smoothstep(0.02, 0.55, billow(q * 0.8 + warp + 9.0, 5)) * (1.0 - 0.6 * lanes) * calm;

    // teal where the river leaves the sun, violet where it runs out of the frame — a ragged
    // boundary, not a blend: the two mixed evenly are a flat blue
    float turn = smoothstep(0.2, 0.8, (0.9 - toSun) / 0.62 + 0.9 * billow(q * 0.8 - 23.0, 3));
    vec3 tint = mix(uTeal, uViolet, turn);

    // ember: the dust nearest the sun is lit by it instead of glowing on its own
    float lit = pow(max(toSun, 0.0), 24.0);
    tint = mix(tint, uEmber * 0.16, smoothstep(0.25, 0.8, lit + 0.25 * cloud));

    // faint over most of its length, with a few bright knots where the gas is thickest
    vec3 c = uVoid;
    c += tint * (gas * 1.3 + gas * gas * 1.3);
    c += mix(uViolet, uTeal, 0.25) * wisps * 0.22;
    c += uEmber * lit * 0.012;

    // unresolved stars: fine speckle, thickest along the river
    uint speck = scramble(uvec3(ivec3(floor(d * 820.0))));
    float spark = pow(float(speck & 65535u) / 65535.0, 400.0);
    c += uStar * spark * (0.02 + 0.3 * river) * (1.0 - 0.7 * lanes);

    gl_FragColor = vec4(c, 1.0);
  }
`;

/** Paint the nebula cube map (once: the result belongs to the caller's `own`). */
export function paintNebula(
  renderer: THREE.WebGLRenderer,
  fullscreen: Fullscreen,
  own: <R extends { dispose(): void }>(resource: R) => R,
): THREE.CubeTexture {
  // sRGB bytes: enough precision in the dark for a sky this dim, at half the memory of a float cube
  const target = own(new THREE.WebGLCubeRenderTarget(FACE_SIZE, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, depthBuffer: false }));
  const lin = (hex: number) => new THREE.Color(hex);
  const uniforms = {
    uFaceZ: { value: new THREE.Vector3() },
    uFaceX: { value: new THREE.Vector3() },
    uFaceY: { value: new THREE.Vector3() },
    uSun: { value: new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z) },
    uPole: { value: RIVER_POLE },
    uVoid: { value: lin(PAL.void) },
    uTeal: { value: lin(PAL.nebulaTeal) },
    uViolet: { value: lin(PAL.nebulaViolet) },
    uEmber: { value: lin(PAL.nebulaEmber) },
    uStar: { value: lin(PAL.star) },
  };
  const paint = passMaterial(PAINT, uniforms);
  const before = renderer.getRenderTarget();
  for (let face = 0; face < 6; face++) {
    uniforms.uFaceZ.value.fromArray(FACES[face][0]);
    uniforms.uFaceX.value.fromArray(FACES[face][1]);
    uniforms.uFaceY.value.fromArray(FACES[face][2]);
    fullscreen.draw(paint, target, face);
  }
  renderer.setRenderTarget(before);
  paint.dispose(); // the brush is not needed again
  return target.texture;
}
