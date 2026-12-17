// beam.ts — the frigate's lance: a beam you can read from any angle, including down its throat.
//
// The lance points almost straight at the camera, where a flat ribbon would
// collapse into a sliver. So it is drawn as what it is, a glowing cylinder: the
// mesh is only a box around it, and for every pixel the shader finds how close
// that line of sight passes to the beam's axis and lights it accordingly — a
// white core, a sheath of plasma streaming toward the ship, a halo. The edge of
// the sheath is the edge of the damage (T.bossBeamRadius), exactly.
//
// The same mesh, starved down to a thread, is the telegraph: it flickers while
// the aim still follows the ship and burns steady once the aim has locked.
import * as THREE from "three";
import type { RenderCtx } from "../layer.ts";
import { FOG_PARS, fogUniforms, pixelScale } from "./glsl.ts";

export interface Beam {
  /**
   * Show the lance from `a` to `b` (rail space).
   * `radius`  the sheath's radius in world units
   * `power`   overall brightness (0 = dark … 1 = full)
   * `live`    0 = the telegraph thread … 1 = the beam itself
   * `steady`  telegraph only: 0 = hunting flicker … 1 = locked
   */
  show(ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius: number, power: number, live: number, steady: number, simTime: number): void;
  hide(): void;
}

/** The halo reaches this many radii out (and the box that carries it is this wide). */
const HALO = 2.4;
/** The last stretch of the beam, behind the ship, thins out into nothing over this many units. */
const TAIL_FADE = 9;

const VERTEX = /* glsl */ `
uniform vec3 uA;
uniform vec3 uB;
uniform float uHull;

varying vec3 vWorld;

void main() {
  vec3 axis = uB - uA;
  float len = max(length(axis), 0.001);
  vec3 u = axis / len;
  vec3 n1 = normalize(cross(u, abs(u.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 n2 = cross(u, n1);
  // a box around the cylinder, with room for the halo and the round ends
  vec3 world = uA + u * (position.z * (len + 2.0 * uHull) - uHull) + (n1 * position.x + n2 * position.y) * uHull;
  vWorld = world;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uA;
uniform vec3 uB;
uniform float uRadius;
uniform float uPower;
uniform float uLive;
uniform float uSteady;
uniform float uTime;
uniform float uPixel;
uniform float uTailFade;
uniform vec3 uCore;
uniform vec3 uSheath;
uniform sampler2D uNoise;
uniform mat4 uViewProjection;

varying vec3 vWorld;

${FOG_PARS}

void main() {
  vec3 eye = cameraPosition;
  vec3 ray = normalize(vWorld - eye);
  vec3 axis = uB - uA;
  float len = max(length(axis), 0.001);
  vec3 u = axis / len;

  // the closest approach of this line of sight to the beam's axis
  vec3 w0 = eye - uA;
  float b = dot(ray, u);
  float d = dot(ray, w0);
  float e = dot(u, w0);
  float sine2 = max(1.0 - b * b, 0.0004);
  float along = clamp((e - b * d) / sine2, 0.0, len);
  float t = dot(uA + u * along - eye, ray);
  if (t <= 0.0) discard; // that part of the beam is behind the lens
  vec3 off = eye + ray * t - (uA + u * along);
  float dist = length(off);

  // never thinner than a pixel and a half, however far away
  float radius = max(uRadius, t * uPixel * 1.5);
  float thin = uRadius / radius;
  float q = dist / radius;
  if (q >= ${HALO.toFixed(1)}) discard;

  // plasma streaming down the beam, wrapped around it
  vec3 n1 = normalize(cross(u, abs(u.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 n2 = cross(u, n1);
  float around = atan(dot(off, n2), dot(off, n1)) / 6.2832;
  float run = along / max(uRadius, 0.3);
  // (sampled at a fixed level: the wrap-around seam must not smear)
  float n = textureLod(uNoise, vec2(run * 0.035 - uTime * 2.6, around + run * 0.012), 0.0).r;
  float fine = textureLod(uNoise, vec2(run * 0.09 - uTime * 4.3, around * 2.0 - uTime * 0.35), 0.0).b;

  // looking down the beam you see more of it: brighter, up to a point
  float depthGain = min(1.0 / sqrt(sine2), 2.6);

  // LIVE: white core, a sheath with a hard edge at the damage radius, a soft halo
  float core = smoothstep(0.62, 0.3, q);
  float sheath = smoothstep(1.0, 0.86, q) * (0.5 + 0.9 * n) * (0.65 + 0.7 * fine);
  float skirt = max(0.0, 1.0 - q / ${HALO.toFixed(1)});
  skirt = skirt * skirt * skirt * (0.7 + 0.5 * n);
  vec3 beam = uCore * core * (1.6 + 0.5 * fine) + uSheath * (sheath * 1.25 + skirt * 0.6);
  beam *= 0.7 + 0.3 * depthGain;

  // TELEGRAPH: a thread; broken and jittery while it hunts, solid with pulses running to the ship once locked
  float thread = max(0.0, 1.0 - q * 0.9);
  thread *= thread;
  float hunt = step(0.42, textureLod(uNoise, vec2(run * 0.004 - uTime * 1.9, uTime * 0.7), 0.0).g) * (0.55 + 0.45 * sin(uTime * 61.0));
  float pulse = 0.75 + 0.25 * sin(along * 0.35 + uTime * 34.0);
  vec3 tele = uSheath * thread * mix(hunt * 0.75, pulse * 1.6, uSteady) * mix(thin, 1.0, 0.5);

  vec3 col = mix(tele, beam, uLive) * uPower;

  // behind the ship it thins away; at the far end it sinks into the haze like everything else
  col *= smoothstep(len, len - uTailFade, along);
  col *= 1.0 - fogAmount(t);
  col *= smoothstep(0.6, 2.5, t);

  // hidden by whatever stands between the lens and the beam — judged where the sight line enters the sheath
  float enter = t - sqrt(max(radius * radius - dist * dist, 0.0)) * min(1.0 / sqrt(sine2), 12.0);
  vec4 clip = uViewProjection * vec4(eye + ray * max(enter, 0.6), 1.0);
  gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0);

  gl_FragColor = vec4(col, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createBeam(ctx: RenderCtx, noise: THREE.Texture, core: number, sheath: number, renderOrder: number): Beam {
  // x, y: −1…1 across; z: 0…1 along. Only the inside faces are drawn, so the lens may sit inside the box.
  const geo = ctx.own(new THREE.BoxGeometry(2, 2, 1).translate(0, 0, 0.5));
  const uniforms = {
    ...fogUniforms(),
    uA: { value: new THREE.Vector3() },
    uB: { value: new THREE.Vector3(0, 0, -1) },
    uHull: { value: 1 },
    uRadius: { value: 1 },
    uPower: { value: 0 },
    uLive: { value: 0 },
    uSteady: { value: 0 },
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uTailFade: { value: TAIL_FADE },
    uCore: { value: new THREE.Color(core).multiplyScalar(9) },
    uSheath: { value: new THREE.Color(sheath).multiplyScalar(5) },
    uNoise: { value: noise },
    uViewProjection: { value: new THREE.Matrix4() },
  };
  const mat = ctx.own(new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true,
    fog: true,
  }));

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = renderOrder;
  // the matrices are only final once every layer has had its say about the camera
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    uniforms.uViewProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    uniforms.uPixel.value = pixelScale(ctx.size) / camera.projectionMatrix.elements[5];
  };
  ctx.scene.add(mesh);

  return {
    show(ax, ay, az, bx, by, bz, radius, power, live, steady, simTime) {
      uniforms.uA.value.set(ax, ay, -az);
      uniforms.uB.value.set(bx, by, -bz);
      uniforms.uRadius.value = radius;
      uniforms.uHull.value = Math.max(radius * HALO, 1.5);
      uniforms.uPower.value = power;
      uniforms.uLive.value = live;
      uniforms.uSteady.value = steady;
      uniforms.uTime.value = simTime % 512;
      mesh.visible = power > 0;
    },

    hide() {
      mesh.visible = false;
    },
  };
}
