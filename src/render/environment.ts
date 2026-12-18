// environment.ts — sky dome (gradient, aurora, stars, gas giant, sun) and the
// endless procedural ice canyon. Both are pure shaders; the terrain mesh never
// moves more than one grid cell — its noise is sampled at scrolled world coords
// snapped to the grid, so the geometry never "swims".
import * as THREE from "three";
import { GROUND_Y } from "../world.ts";

export const SUN_DIR = new THREE.Vector3(-0.32, 0.16, -1).normalize();
export const FOG_COLOR = new THREE.Color(0x2a2150);
export const FOG_NEAR = 180;
export const FOG_FAR = 980;

const NOISE = /* glsl */ `
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  float ridged(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0); s += a * n * n; p = p * 2.1 + 9.7; a *= 0.5; } return s; }
`;

// ── SKY ─────────────────────────────────────────────────────────────────────
const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uMood;     // 0 = dusk calm, 1 = Warden (blood-violet)
  uniform vec3 uSunDir;
  varying vec3 vDir;
  ${NOISE}
  void main() {
    vec3 d = normalize(vDir);
    float el = d.y;
    float az = atan(d.x, -d.z);

    // gradient: warm horizon → violet → deep navy zenith
    vec3 horizon = mix(vec3(1.0, 0.50, 0.42), vec3(1.0, 0.22, 0.32), uMood);
    vec3 mid     = mix(vec3(0.36, 0.20, 0.55), vec3(0.42, 0.08, 0.30), uMood);
    vec3 zenith  = mix(vec3(0.02, 0.03, 0.10), vec3(0.04, 0.01, 0.06), uMood);
    float h = clamp(el, -0.2, 1.0);
    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.18, h));
    col = mix(col, zenith, smoothstep(0.12, 0.65, h));
    // below horizon: fade into the fog colour so the terrain edge disappears
    col = mix(col, vec3(${FOG_COLOR.r.toFixed(3)}, ${FOG_COLOR.g.toFixed(3)}, ${FOG_COLOR.b.toFixed(3)}) * 1.25, smoothstep(0.02, -0.08, el));

    // sun: a hot disc + wide glow, low ahead of you
    float sd = max(dot(d, uSunDir), 0.0);
    col += vec3(1.0, 0.55, 0.40) * pow(sd, 8.0) * 0.35;
    col += vec3(1.0, 0.75, 0.55) * pow(sd, 120.0) * 0.9;
    col += vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9997, sd) * 4.0;

    // stars (hash on a direction grid), fading toward the horizon
    vec2 sp = vec2(az * 120.0, el * 240.0);
    vec2 cell = floor(sp);
    float st = hash12(cell);
    vec2 off = hash22(cell) - 0.5;
    float star = smoothstep(0.996, 1.0, st) * smoothstep(0.42, 0.0, length(fract(sp) - 0.5 - off * 0.6));
    col += vec3(0.8, 0.9, 1.0) * star * smoothstep(0.08, 0.45, el) * (0.6 + 0.4 * sin(uTime * 3.0 + st * 80.0)) * 1.4;

    // aurora: curtains whose base wanders with azimuth, rays from 1-D noise
    float base = 0.22 + 0.08 * sin(az * 2.3 + uTime * 0.05) + 0.05 * sin(az * 5.1 - uTime * 0.08);
    float band = smoothstep(base - 0.02, base + 0.02, el) * exp(-max(el - base, 0.0) * 6.0);
    float rays = fbm(vec2(az * 9.0 + uTime * 0.04, uTime * 0.03)) ;
    rays = pow(rays, 2.2) * 2.4;
    float fold = 0.5 + 0.5 * sin(az * 3.0 + fbm(vec2(az * 2.0, uTime * 0.02)) * 6.0);
    vec3 aur = mix(vec3(0.15, 1.0, 0.65), vec3(0.45, 0.4, 1.0), smoothstep(base, base + 0.18, el));
    aur = mix(aur, vec3(1.0, 0.3, 0.6), uMood * 0.7);
    col += aur * band * rays * fold * 0.85 * smoothstep(-0.2, 0.2, -d.z + 0.3);

    // a ringed gas giant hanging off to the right
    vec3 pDir = normalize(vec3(0.62, 0.20, -0.76));
    float pr = 0.16;
    float pd = acos(clamp(dot(d, pDir), -1.0, 1.0));
    if (pd < pr) {
      vec3 n = normalize(d - pDir * cos(pd));
      float lit = clamp(dot(normalize(d - pDir * 0.9), uSunDir) * 1.5 + 0.15, 0.0, 1.0);
      vec3 up = normalize(cross(pDir, vec3(0.2, 1.0, 0.1)));
      float lat = dot(d - pDir, up) / pr;
      float bands = fbm(vec2(lat * 9.0, lat * 2.0 + 3.0));
      vec3 pc = mix(vec3(0.55, 0.38, 0.60), vec3(0.95, 0.70, 0.55), bands);
      float limb = smoothstep(pr, pr * 0.85, pd);
      col = mix(col, pc * (0.08 + lit * 0.9), limb * 0.97);
      col += vec3(1.0, 0.6, 0.5) * smoothstep(pr * 0.98, pr, pd) * 0.4; // atmosphere rim
    }
    // its ring: a thin tilted ellipse
    vec3 rn = normalize(vec3(0.15, 1.0, 0.35));
    float rt = dot(d - pDir, rn);
    float rr = length((d - pDir) - rn * rt) / pr;
    float ring = smoothstep(0.012, 0.0, abs(rt)) * smoothstep(1.35, 1.45, rr) * smoothstep(2.4, 2.1, rr);
    float behind = step(pr, pd) + step(0.0, dot(d - pDir, vec3(0.0, -1.0, 0.0)));
    col += vec3(0.9, 0.75, 0.7) * ring * 0.35 * min(behind, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uMood: { value: 0 }, uSunDir: { value: SUN_DIR } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // pin to the far plane
      }`,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, mat };
}

// ── TERRAIN ─────────────────────────────────────────────────────────────────
export const CELL = 5;

const TERRAIN_COMMON = /* glsl */ `
  uniform float uDist;    // total distance flown (world scroll)
  uniform float uNarrow;  // 0 open sea → 1 spire narrows
  ${NOISE}
  float laneHalf() { return mix(70.0, 32.0, uNarrow); }
  float height(vec2 w) {
    float ax = abs(w.x);
    float lh = laneHalf() + (fbm(vec2(w.y * 0.004, w.x > 0.0 ? 1.0 : 7.0)) - 0.5) * 24.0;
    float wall = smoothstep(lh, lh + 70.0, ax);
    float r = ridged(w * vec2(0.010, 0.006));
    float peaks = wall * (18.0 + r * 120.0 + smoothstep(140.0, 320.0, ax) * 120.0 * fbm(w * 0.003));
    // pressure ridges + floes on the ice sheet
    float ice = (1.0 - wall) * (pow(ridged(w * 0.03), 3.0) * 2.2);
    return peaks + ice;
  }
`;

export function createTerrain() {
  const W = 900, L = 1300;
  const geo = new THREE.PlaneGeometry(W, L, W / CELL, L / CELL);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -L / 2 + 80); // extends from +80 (behind the camera) to far ahead

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uDist: { value: 0 },
      uNarrow: { value: 0 },
      uTime: { value: 0 },
      uMood: { value: 0 },
      uSunDir: { value: SUN_DIR },
      uFogColor: { value: FOG_COLOR },
      uFogNear: { value: FOG_NEAR },
      uFogFar: { value: FOG_FAR },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      ${TERRAIN_COMMON}
      varying vec3 vPos;   // render-space position
      varying vec2 vWorld; // scrolled world xz
      varying float vWall;
      void main() {
        vec4 rp = modelMatrix * vec4(position, 1.0);
        vec2 w = vec2(rp.x, rp.z - uDist);
        float h = height(w);
        rp.y += h;
        vPos = rp.xyz;
        vWorld = w;
        vWall = smoothstep(laneHalf() - 6.0, laneHalf() + 30.0, abs(w.x));
        gl_Position = projectionMatrix * viewMatrix * rp;
      }`,
    fragmentShader: /* glsl */ `
      ${TERRAIN_COMMON}
      uniform float uTime;
      uniform float uMood;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform vec3 uCamPos;
      varying vec3 vPos;
      varying vec2 vWorld;
      varying float vWall;

      // voronoi edge distance → glowing cracks in the ice
      float cracks(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        float d1 = 8.0, d2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y));
          vec2 o = hash22(i + g);
          float d = length(g + o - f);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        return d2 - d1;
      }

      void main() {
        vec3 N = normalize(cross(dFdx(vPos), dFdy(vPos)));
        if (N.y < 0.0) N = -N;
        vec3 V = normalize(uCamPos - vPos);
        float dist = length(uCamPos - vPos);
        float sunL = max(dot(N, uSunDir), 0.0);

        // ── rock + snow walls ──
        float snow = smoothstep(0.62, 0.8, N.y + (vnoise(vWorld * 0.08) - 0.5) * 0.25);
        vec3 rock = mix(vec3(0.05, 0.05, 0.09), vec3(0.11, 0.09, 0.16), vnoise(vWorld * 0.05));
        vec3 snowC = vec3(0.72, 0.80, 0.98);
        vec3 wallAlb = mix(rock, snowC, snow);
        vec3 sunC = mix(vec3(1.0, 0.62, 0.45), vec3(1.0, 0.35, 0.40), uMood);
        vec3 skyAmb = mix(vec3(0.20, 0.16, 0.36), vec3(0.24, 0.10, 0.22), uMood);
        vec3 wall = wallAlb * (skyAmb * (0.6 + 0.4 * N.y) + sunC * sunL * 1.4);
        // back-lit rim on ridges facing away from the sun
        wall += sunC * pow(1.0 - max(dot(N, V), 0.0), 4.0) * 0.25 * snow;

        // ── glassy ice sheet ──
        vec3 R = reflect(-V, N);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 5.0) * 0.75 + 0.04;
        vec3 skyRef = mix(vec3(0.95, 0.45, 0.42), vec3(0.30, 0.18, 0.50), smoothstep(0.0, 0.3, R.y));
        skyRef = mix(skyRef, vec3(0.9, 0.2, 0.3), uMood * 0.6);
        vec3 deep = vec3(0.012, 0.05, 0.085);
        vec3 ice = mix(deep, skyRef, fres);
        float glint = pow(max(dot(R, uSunDir), 0.0), 400.0) * 3.0 + pow(max(dot(R, uSunDir), 0.0), 24.0) * 0.18;
        ice += vec3(1.0, 0.75, 0.6) * glint;
        float c = cracks(vWorld * 0.045);
        float c2 = cracks(vWorld * 0.16 + 3.0);
        vec3 crackC = mix(vec3(0.15, 0.85, 1.0), vec3(1.0, 0.25, 0.65), uMood);
        float pulse = 0.65 + 0.35 * sin(vWorld.y * 0.02 + uTime * 1.5);
        ice += crackC * (smoothstep(0.028, 0.0, c) * 0.95 * pulse * smoothstep(8.0, 40.0, dist) + smoothstep(0.02, 0.0, c2) * 0.15);
        // frost speckle
        ice += vec3(0.6, 0.8, 1.0) * step(0.985, hash12(floor(vWorld * 1.3))) * 0.25 * smoothstep(250.0, 30.0, dist);

        vec3 col = mix(ice, wall, vWall);

        // distance fog + a low ground haze
        float f = smoothstep(uFogNear, uFogFar, dist);
        float haze = exp(-max(vPos.y - ${GROUND_Y.toFixed(1)}, 0.0) * 0.04) * 0.22 * smoothstep(60.0, 500.0, dist);
        col = mix(col, uFogColor, clamp(f + haze, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = GROUND_Y;
  mesh.frustumCulled = false;
  return { mesh, mat };
}

/** Called every frame: snap the scroll to the grid, shift the mesh by the remainder. */
export function scrollTerrain(t: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial }, distance: number) {
  const snapped = Math.floor(distance / CELL) * CELL;
  const frac = distance - snapped;
  t.mesh.position.z = frac;
  // the vertex shader computes world z = renderZ - distance = localZ - snapped:
  // constant per vertex between snaps, so features never slide across the grid
  t.mat.uniforms.uDist.value = distance;
}
