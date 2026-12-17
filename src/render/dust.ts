// ─────────────────────────────────────────────────────────────────────────────
// dust.ts — what makes 60 units a second LOOK like 60 units a second.
//
// Empty space has no speed in it, so the range is salted with things that stand
// still while you fly through them:
//   • motes   — fine dust, by far the most of it
//   • grit    — sparse flecks of debris that tumble and catch the sun
//   • beacons — four lines of faint range markers, one every 120 units: a steady
//               beat going by that quickens when you boost
// Each is drawn as the smear it leaves during one exposure: a near-point when you
// brake, a short dash at cruise, a long needle at full boost.
//
// One draw call, and no work on the CPU: a speck's place in the volume is fixed,
// and the vertex shader wraps it by the distance flown. Three fades keep it out
// of the way — into the distance, around the point everything streams out of
// (the middle of the screen, where the fight is), and in a pocket around the ship.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { PAL } from "../palette.ts";

/** The volume the specks live in, in rail units: wrapped along its depth, which the beacon spacing divides. */
const VOLUME = { halfWidth: 80, halfHeight: 50, depth: 480, behind: 30 };
const MOTES = 520;
const GRIT = 70;
const BEACON_LINES = [[-44, 25], [44, 25], [-44, -25], [44, -25]];
const BEACON_EVERY = 120;
/** Exposure time at cruise, in seconds; it lengthens with the pace, so the smear grows faster than the speed does. */
const SHUTTER = 0.026;
/** How much of the ship's sideways speed the camera shares (it follows loosely): tilts the smear in a turn. */
const SIDESLIP = 0.6;

const VERTEX = /* glsl */ `
  attribute vec4 aSeed; // xyz: its place in the volume (rail units), w: a random number
  attribute vec4 aLook; // radius, brightness, how much of the smear it takes, kind (0 mote, 1 grit, 2 beacon)
  uniform float uTravel;
  uniform vec3 uSmear; // how far everything slides past the camera during one exposure (scene space)
  uniform vec3 uOrigin; // the direction it all streams out of
  uniform vec2 uShip;
  uniform vec2 uViewport;
  uniform float uTime;
  uniform float uGain;
  uniform vec3 uDust;
  uniform vec3 uGlint;
  varying vec3 vLight;
  varying vec4 vShape; // pixels along the smear, pixels across it, its length, its half-width

  const float DEPTH = ${VOLUME.depth.toFixed(1)};
  const float BEHIND = ${VOLUME.behind.toFixed(1)};
  const float REACH = 230.0; // nothing is drawn farther than this: distant dust is only noise
  const float THINNEST = 1.3; // pixels: anything finer is drawn this wide and dimmer, so it never crawls

  void main() {
    float ahead = mod(aSeed.z - uTravel, DEPTH) - BEHIND;
    vec3 head = vec3(aSeed.xy, -ahead);
    vec4 a = viewMatrix * vec4(head, 1.0);
    vec4 b = viewMatrix * vec4(head - uSmear * aLook.z, 1.0); // where it was when the shutter opened
    float depth = -a.z;
    vLight = vec3(0.0);
    vShape = vec4(0.0, 0.0, 1.0, 1.0);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (depth < 1.0 || -b.z < 1.0 || depth > REACH) return; // passing the lens, or too far to matter

    // both ends go to the screen here, so the shape is laid out in pixels and interpolates straight
    vec4 ca = projectionMatrix * a;
    vec4 cb = projectionMatrix * b;
    vec3 na = ca.xyz / ca.w;
    vec3 nb = cb.xyz / cb.w;
    vec2 along = (nb.xy - na.xy) * uViewport * 0.5;
    float len = length(along);
    vec2 dir = len > 1.0e-3 ? along / len : vec2(0.0, 1.0);

    float trueHalf = aLook.x * projectionMatrix[1][1] * uViewport.y * 0.5 / depth;
    float halfWidth = max(trueHalf, THINNEST);
    vec2 corner = dir * (position.y * 2.0 - 1.0) * halfWidth + vec2(-dir.y, dir.x) * position.x * halfWidth;
    vec3 ndc = position.y < 0.5 ? na : nb;
    gl_Position = vec4(ndc.xy + corner / (uViewport * 0.5), ndc.z, 1.0);
    vShape = vec4(position.y < 0.5 ? -halfWidth : len + halfWidth, position.x * halfWidth, len, halfWidth);

    // the same light spread along a longer smear is fainter — but by far less than physics says, or the needles vanish
    float energy = min(1.0, trueHalf / halfWidth) * pow(1.0 + 0.3 * len / halfWidth, -0.35) * uGain;
    float distant = smoothstep(1.0, 7.0, depth) * (1.0 - smoothstep(REACH * 0.4, REACH, depth));
    vec4 origin = projectionMatrix * vec4(mat3(viewMatrix) * uOrigin, 0.0);
    vec2 fromOrigin = (na.xy - origin.xy / max(origin.w, 1.0e-4)) * vec2(uViewport.x / uViewport.y, 1.0);
    float clearCentre = origin.w > 0.0 ? smoothstep(0.22, 0.75, length(fromOrigin)) : 1.0;
    float clearShip = max(smoothstep(6.0, 13.0, length(aSeed.xy - uShip)), smoothstep(6.0, 18.0, ahead));

    float isGrit = float(aLook.w > 0.5 && aLook.w < 1.5);
    float isBeacon = float(aLook.w > 1.5);
    float tumble = pow(0.5 + 0.5 * sin(uTime * (1.5 + 5.0 * aSeed.w) + aSeed.w * 40.0), 6.0); // a facet swings through the sunlight
    float pulse = 0.7 + 0.3 * sin(uTime * 2.4 + aSeed.z * 0.05);
    float shine = mix(1.0, 0.2 + 2.2 * tumble, isGrit) * mix(1.0, pulse, isBeacon);
    vLight = mix(uDust, uGlint, isGrit) * aLook.y * shine * energy * distant * clearCentre * clearShip;
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec3 vLight;
  varying vec4 vShape;
  void main() {
    // distance from the smear's own line, in half-widths: a capsule with soft edges, fading toward its older end
    float along = clamp(vShape.x, 0.0, vShape.z);
    vec2 off = vec2(vShape.x - along, vShape.y) / vShape.w;
    float soft = max(0.0, 1.0 - dot(off, off));
    gl_FragColor = vec4(vLight * soft * soft * (1.0 - 0.8 * along / max(vShape.z, 1.0e-3)), 1.0);
  }
`;

export function createDust(ctx: RenderCtx): Layer {
  const beaconsPerLine = VOLUME.depth / BEACON_EVERY;
  const count = MOTES + GRIT + BEACON_LINES.length * beaconsPerLine;
  const seeds = new Float32Array(count * 4);
  const looks = new Float32Array(count * 4);
  let filled = 0;
  const add = (x: number, y: number, z: number, radius: number, brightness: number, smear: number, kind: number) => {
    const at = filled++ * 4;
    seeds[at] = x; seeds[at + 1] = y; seeds[at + 2] = z; seeds[at + 3] = ctx.random();
    looks[at] = radius; looks[at + 1] = brightness; looks[at + 2] = smear; looks[at + 3] = kind;
  };
  const across = (half: number) => (ctx.random() * 2 - 1) * half;
  for (let i = 0; i < MOTES; i++) {
    add(across(VOLUME.halfWidth), across(VOLUME.halfHeight), ctx.random() * VOLUME.depth, 0.05 + 0.08 * ctx.random(), 0.35 + 0.75 * ctx.random(), 1, 0);
  }
  for (let i = 0; i < GRIT; i++) {
    add(across(VOLUME.halfWidth), across(VOLUME.halfHeight), ctx.random() * VOLUME.depth, 0.12 + 0.2 * ctx.random(), 0.7 + 0.8 * ctx.random(), 0.8, 1);
  }
  for (const [x, y] of BEACON_LINES) {
    for (let k = 0; k < beaconsPerLine; k++) add(x, y, k * BEACON_EVERY, 0.34, 2.4, 0.45, 2);
  }

  const geometry = ctx.own(new THREE.InstancedBufferGeometry());
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
  geometry.setIndex([0, 2, 1, 2, 3, 1]);
  geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute("aLook", new THREE.InstancedBufferAttribute(looks, 4));
  geometry.instanceCount = count;

  const smear = new THREE.Vector3();
  const origin = new THREE.Vector3(0, 0, -1);
  const viewport = new THREE.Vector4();
  const uniforms = {
    uTravel: { value: 0 },
    uSmear: { value: smear },
    uOrigin: { value: origin },
    uShip: { value: new THREE.Vector2() },
    uViewport: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uGain: { value: 1 },
    uDust: { value: new THREE.Color(PAL.dust) },
    uGlint: { value: new THREE.Color(PAL.sun) },
  };
  const material = ctx.own(new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  }));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  // the smear is laid out in pixels, so it has to know how many are being drawn right now
  mesh.onBeforeRender = (renderer) => {
    renderer.getCurrentViewport(viewport);
    uniforms.uViewport.value.set(viewport.z, viewport.w);
  };
  ctx.scene.add(mesh);

  return {
    name: "dust",
    frame(view) {
      mesh.visible = view.T.showSpeedLines;
      if (!mesh.visible) return;
      const w = view.w;
      const flown = w.distance - ((1 - view.alpha) * w.speed) / view.simHz;
      uniforms.uTravel.value = ((flown % VOLUME.depth) + VOLUME.depth) % VOLUME.depth;
      const pace = w.speed / Math.max(1, view.T.cruiseSpeed);
      smear.set(-ctx.pose.vx * SIDESLIP, -ctx.pose.vy * SIDESLIP, w.speed).multiplyScalar(SHUTTER * pace * Math.sqrt(pace));
      if (smear.lengthSq() > 1e-10) origin.copy(smear).normalize().negate();
      else origin.set(0, 0, -1);
      uniforms.uShip.value.set(ctx.pose.x, ctx.pose.y);
      uniforms.uTime.value = view.simTime;
      uniforms.uGain.value = Math.min(1.1, Math.max(0.4, 0.25 + 0.55 * pace)); // dust barely shows at a crawl and lifts with speed
    },
  };
}
