// ─────────────────────────────────────────────────────────────────────────────
// sky.ts — the place: high orbit over a ringed gas giant.
//
// Two draws, behind everything:
//   1. the dome: one triangle over the whole frame — the painted nebula
//      (stage/nebula.ts), the sun at SUN_DIR with its glare, and the giant with
//      its rings (stage/giant.ts);
//   2. the stars: points, in several magnitudes, hidden behind the giant.
//
// The sky is at infinity: it turns with the camera and never slides with it.
// Across a sortie it wheels slowly about the sun (T.skyDrift) — the stars slide
// and the giant climbs the right-hand side of the frame, while the sun, and so
// the light on every hull, stays exactly where it is.
//
// It is the backdrop of every frame, and it is kept dark: the brightest gas sits
// near the palette's nebula colours, far under what a tracer or a bolt puts out.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { SUN_DIR } from "./layer.ts";
import { PAL } from "../palette.ts";
import { createFullscreen } from "./stage/fullscreen.ts";
import { paintNebula, RIVER_POLE } from "./stage/nebula.ts";
import { GIANT_GLSL, giantUniforms } from "./stage/giant.ts";

const STAR_COUNT = 3000;
/**
 * The wheel about the sun at T.skyDrift = 1: about 13° over a 100 s sortie, easing off
 * toward `sweep` radians in a long endless run so the giant never leaves the frame.
 * The sky is composed for the `composed` second of the sortie and wheels through it.
 */
const DRIFT = { sweep: 0.45, time: 140, composed: 50 };

const DOME_VERTEX = /* glsl */ `
  uniform vec3 uSunward;
  varying vec3 vRay;
  varying vec2 vLens; // where this pixel sits on the lens (tangent of the angle off its axis)
  varying vec3 vSunLens; // where the sun sits on it; z > 0 while the sun is in front of the camera
  void main() {
    // the view ray of this corner, in world space, straight from the camera's own matrices
    vLens = vec2(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1]);
    vRay = transpose(mat3(viewMatrix)) * vec3(vLens, -1.0);
    vec3 sun = mat3(viewMatrix) * uSunward;
    vSunLens = vec3(sun.xy / max(-sun.z, 1.0e-4), -sun.z);
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

const DOME_FRAGMENT = /* glsl */ `
  uniform samplerCube tNebula;
  uniform mat3 uToSky;
  uniform vec3 uSunColor;
  uniform vec3 uDay;
  uniform vec3 uBand;
  uniform vec3 uNight;
  uniform vec3 uRing;
  varying vec3 vRay;
  varying vec2 vLens;
  varying vec3 vSunLens;
  ${GIANT_GLSL}

  const float SUN_SIZE = 0.0115; // radians: a small hard disc — this far out the sun is a point with teeth
  const float SUN_PEAK = 26.0;

  // The sun, and what a lens makes of it.
  vec3 sunlight(vec3 ray) {
    float a = length(ray - uSunward);
    float aa = fwidth(a);
    float disc = 1.0 - smoothstep(SUN_SIZE - aa, SUN_SIZE + aa, a);
    float corona = 0.8 * exp(-a * 46.0) + 0.03 / (1.0 + a * a * 260.0);
    // the streaks are the lens's doing: they stay square to the frame however the camera leans
    vec2 o = abs(vLens - vSunLens.xy);
    float streaks = vSunLens.z > 0.0 ? exp(-o.y * 520.0 - o.x * 7.5) + 0.55 * exp(-o.x * 520.0 - o.y * 13.0) : 0.0;
    return uSunColor * (disc * SUN_PEAK + corona + streaks * 0.3);
  }

  // Cloud bands by latitude, their edges ruffled along the longitude.
  vec3 cloudTops(vec3 n) {
    float lat = dot(n, uAxis);
    vec3 e1 = normalize(cross(uAxis, vec3(0.31, 0.42, 0.85)));
    vec3 e2 = cross(uAxis, e1);
    float lon = atan(dot(n, e2), dot(n, e1));
    float w = lat + 0.016 * sin(lon * 5.0 + lat * 31.0) + 0.009 * sin(lon * 11.0 - lat * 47.0 + 1.3);
    float b = 0.5 + 0.27 * sin(w * 17.0 + 0.4) + 0.16 * sin(w * 39.0 + 1.9) + 0.09 * sin(w * 83.0 + 0.7);
    vec3 c = mix(uBand, uDay, smoothstep(0.22, 0.78, b));
    c = mix(c, uDay * 1.12, 0.5 * exp(-lat * lat * 60.0));
    return c * (1.0 - 0.35 * smoothstep(0.55, 0.95, abs(lat)));
  }

  // The rings' own colour: dusky close in, pale ice across the broad ring, greyer at the rim.
  vec3 ringTint(float rho) {
    vec3 c = mix(uBand, uRing, smoothstep(1.3, 1.7, rho));
    return mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))), 0.45 * smoothstep(1.95, 2.2, rho));
  }

  void main() {
    vec3 ray = normalize(vRay);
    vec3 d = uToSky * ray;
    vec3 c = texture(tNebula, d).rgb + sunlight(ray);

    // The geometry is worked out for every pixel, hit or miss: the edges are softened with
    // screen-space derivatives, and those are only defined outside a branch.
    float R = uGiantRadius;
    float b = dot(d, uGiant);
    float miss2 = dot(uGiant, uGiant) - b * b; // squared distance by which the ray misses the centre
    float miss = sqrt(max(miss2, 0.0));
    float surface = b - sqrt(max(R * R - miss2, 0.0));
    vec3 n = normalize(surface * d - uGiant);
    float toRings = -dot(n, uAxis) * R / dot(uSunward, uAxis); // from the cloud tops, along the sun ray, to the ring plane
    float shade = length(n * R + toRings * uSunward) / R;
    vec4 hit = ringCrossing(d);
    float rho = length(hit.xyz) / R;
    float cover = b > 0.0 ? clamp((R - miss) / max(fwidth(miss), 1.0e-6) + 0.5, 0.0, 1.0) : 0.0;
    float rhoBlur = fwidth(rho);
    float shadeBlur = fwidth(shade);

    // rings
    vec4 rings = vec4(0.0);
    if (hit.w > 0.0 && rho > 1.2 && rho < 2.35) {
      float along = dot(hit.xyz, uSunward);
      float offAxis = length(hit.xyz - along * uSunward);
      float sunlit = along < 0.0 ? smoothstep(R * 0.94, R * 1.06, offAxis) : 1.0; // the planet's shadow lies across them
      float density = ringDensity(rho, rhoBlur);
      float forward = pow(max(dot(d, uSunward), 0.0), 3.0); // ice scatters the light onward: brighter toward the sun
      rings.rgb = ringTint(rho) * (0.12 + 0.2 * density) * (1.0 + 1.2 * forward) * (0.05 + 0.95 * sunlit);
      rings.a = ringOpacity(density);
    }
    bool ringsInFront = cover > 0.0 && hit.w < surface;
    if (!ringsInFront) c = mix(c, rings.rgb, rings.a);

    // the planet
    if (cover > 0.0) {
      float mu = dot(n, uSunward);
      float mv = max(dot(n, -d), 0.0);
      float day = smoothstep(-0.08, 0.22, mu); // a soft terminator: the air carries the light a little way round
      vec3 lit = cloudTops(n) * day * (0.12 + 0.88 * max(mu, 0.0)) * mix(0.55, 1.0, sqrt(mv)) * 0.62;
      if (toRings > 0.0) lit *= 1.0 - 0.8 * ringOpacity(ringDensity(shade, shadeBlur)); // the rings' shadow on the daylight
      float air = pow(1.0 - mv, 4.0) * smoothstep(-0.4, 0.15, mu); // a thin bright arc hugging the sunward limb
      vec3 planet = uNight * (0.55 + 0.45 * mv) + lit + mix(uDay, vec3(1.0), 0.5) * air * 0.4;
      c = mix(c, planet, cover);
    }
    if (ringsInFront) c = mix(c, rings.rgb, rings.a);

    gl_FragColor = vec4(c, 1.0);
  }
`;

const STAR_VERTEX = /* glsl */ `
  attribute vec3 aLook; // brightness, size (pixels at 1080p), warmth
  uniform mat3 uFromSky;
  uniform float uPixels;
  uniform vec3 uCool;
  uniform vec3 uWarm;
  varying vec3 vLight;
  ${GIANT_GLSL}
  void main() {
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * (uFromSky * position), 1.0);
    gl_Position = clip.xyww; // pinned to the far plane
    gl_PointSize = max(3.0, aLook.y * uPixels); // never under three pixels: a smaller sprite twinkles as it crosses the pixel grid
    vLight = mix(uCool, uWarm, aLook.z) * aLook.x * giantClear(position);
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  varying vec3 vLight;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    gl_FragColor = vec4(vLight * exp(-dot(p, p) * 6.0), 1.0);
  }
`;

export function createSky(ctx: RenderCtx): Layer {
  const sunward = new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z);
  const giant = giantUniforms(sunward);
  const toSky = new THREE.Matrix3();
  const fromSky = new THREE.Matrix3();
  const wheel = new THREE.Matrix4();
  const viewport = new THREE.Vector4();

  // ── the dome ──
  const nebula = paintNebula(ctx.renderer, createFullscreen(ctx.renderer, ctx.own), ctx.own);
  const domeGeometry = ctx.own(new THREE.BufferGeometry());
  domeGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const domeMaterial = ctx.own(new THREE.ShaderMaterial({
    vertexShader: DOME_VERTEX,
    fragmentShader: DOME_FRAGMENT,
    uniforms: {
      ...giant,
      tNebula: { value: nebula },
      uToSky: { value: toSky },
      uSunColor: { value: new THREE.Color(PAL.sun) },
      uDay: { value: new THREE.Color(PAL.planetDay) },
      uBand: { value: new THREE.Color(PAL.planetBand) },
      uNight: { value: new THREE.Color(PAL.planetNight) },
      uRing: { value: new THREE.Color(PAL.ring) },
    },
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  }));
  const dome = new THREE.Mesh(domeGeometry, domeMaterial);
  dome.frustumCulled = false;
  dome.renderOrder = -1000;

  // ── the stars ──
  // Three in five are scattered evenly; the rest crowd toward the river of gas.
  const directions = new Float32Array(STAR_COUNT * 3);
  const looks = new Float32Array(STAR_COUNT * 3);
  const v = new THREE.Vector3();
  const side = new THREE.Vector3().crossVectors(RIVER_POLE, new THREE.Vector3(0, 0, 1)).normalize();
  const other = new THREE.Vector3().crossVectors(RIVER_POLE, side);
  for (let i = 0; i < STAR_COUNT; i++) {
    const turn = ctx.random() * Math.PI * 2;
    if (ctx.random() < 0.6) {
      const y = ctx.random() * 2 - 1, r = Math.sqrt(1 - y * y);
      v.set(Math.cos(turn) * r, y, Math.sin(turn) * r);
    } else {
      // a band: small offsets from the river's great circle (the sum of three randoms is near enough a bell curve)
      const off = (ctx.random() + ctx.random() + ctx.random() - 1.5) * 0.42;
      v.copy(side).multiplyScalar(Math.cos(turn)).addScaledVector(other, Math.sin(turn)).addScaledVector(RIVER_POLE, off).normalize();
    }
    v.toArray(directions, i * 3);
    // magnitudes: a long tail of faint ones, a handful bright enough to carry a little glow
    const m = ctx.random();
    const bright = m ** 6;
    const brightest = m ** 40;
    looks[i * 3] = 0.03 + 1.1 * bright + 5 * brightest;
    looks[i * 3 + 1] = 3 + 1.5 * bright + 3.5 * brightest;
    looks[i * 3 + 2] = ctx.random() < 0.22 ? 0.5 + 0.5 * ctx.random() : 0.25 * ctx.random();
  }
  const starGeometry = ctx.own(new THREE.BufferGeometry());
  starGeometry.setAttribute("position", new THREE.BufferAttribute(directions, 3));
  starGeometry.setAttribute("aLook", new THREE.BufferAttribute(looks, 3));
  const starMaterial = ctx.own(new THREE.ShaderMaterial({
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    uniforms: {
      ...giant,
      uFromSky: { value: fromSky },
      uPixels: { value: 1 },
      uCool: { value: new THREE.Color(PAL.star) },
      uWarm: { value: new THREE.Color(PAL.sun) },
    },
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  }));
  const stars = new THREE.Points(starGeometry, starMaterial);
  stars.frustumCulled = false;
  stars.renderOrder = -999;
  // a star is a point of light, not an object: its size follows the pixels being drawn, not the lens
  stars.onBeforeRender = (renderer) => {
    renderer.getCurrentViewport(viewport);
    starMaterial.uniforms.uPixels.value = viewport.w / 1080;
  };

  ctx.scene.add(dome, stars);

  return {
    name: "sky",
    frame(view) {
      const turned = Math.exp(-DRIFT.composed / DRIFT.time) - Math.exp(-Math.max(0, view.simTime) / DRIFT.time);
      fromSky.setFromMatrix4(wheel.makeRotationAxis(sunward, -view.T.skyDrift * DRIFT.sweep * turned));
      toSky.copy(fromSky).transpose();
    },
  };
}
