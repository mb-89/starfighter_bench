// sky.ts — everything infinitely far away: a procedural nebula (baked once per
// sector into a small cube map, which the hulls also use for reflections),
// crisp stars and the sun drawn live on top, and a ringed planet.
//
// The sky lives in its own scene that follows the camera and turns with the
// rail's "heading", so the route feels like it curves through space.
import * as THREE from "three";
import { U, GLSL_NOISE } from "./shared.ts";

export interface SkyPalette {
  base: [number, number, number];
  a: [number, number, number];
  b: [number, number, number];
  c: [number, number, number];
  band: [number, number, number]; // axis the nebula gathers around
  density: number;
  seed: number;
  sunDir: [number, number, number];
  sunCol: [number, number, number];
  sunSize: number; // angular radius, radians
  giant: number; // 1 = a huge turbulent red giant instead of a point sun
  ambTop: [number, number, number];
  ambBot: [number, number, number];
  rim: [number, number, number];
  fog: [number, number, number];
  planet: null | {
    pos: [number, number, number]; radius: number;
    c1: [number, number, number]; c2: [number, number, number]; atm: [number, number, number];
    rocky: number; ring: number; tilt: number;
  };
}

export const PALETTES: SkyPalette[] = [
  { // 01 SHATTER BELT — cold teal dusk, amber sun, a ringed ice giant
    base: [0.004, 0.008, 0.02], a: [0.02, 0.2, 0.3], b: [0.28, 0.07, 0.3], c: [0.5, 0.22, 0.05],
    band: [0.25, 0.9, 0.35], density: 1.0, seed: 3.1,
    sunDir: [0.55, 0.28, -0.78], sunCol: [1.6, 1.25, 0.9], sunSize: 0.022, giant: 0,
    ambTop: [0.07, 0.13, 0.2], ambBot: [0.05, 0.035, 0.06], rim: [0.15, 0.5, 0.9], fog: [0.012, 0.035, 0.06],
    planet: { pos: [-620, -210, -1150], radius: 330, c1: [0.1, 0.32, 0.42], c2: [0.42, 0.5, 0.5], atm: [0.25, 0.7, 1.1], rocky: 0, ring: 1, tilt: 0.42 },
  },
  { // 02 THE BONEYARD — sick green murk, a pale dead sun, a cratered moon
    base: [0.003, 0.012, 0.01], a: [0.03, 0.22, 0.12], b: [0.16, 0.08, 0.3], c: [0.3, 0.3, 0.1],
    band: [0.7, 0.5, -0.5], density: 1.25, seed: 11.7,
    sunDir: [-0.5, 0.4, -0.76], sunCol: [0.95, 1.25, 1.05], sunSize: 0.03, giant: 0,
    ambTop: [0.06, 0.14, 0.1], ambBot: [0.04, 0.03, 0.06], rim: [0.25, 0.9, 0.5], fog: [0.01, 0.04, 0.028],
    planet: { pos: [540, 260, -1000], radius: 250, c1: [0.16, 0.18, 0.15], c2: [0.34, 0.33, 0.27], atm: [0.3, 0.8, 0.45], rocky: 1, ring: 0, tilt: 0 },
  },
  { // 03 EMBER GATE — black and arterial red around a dying giant
    base: [0.012, 0.002, 0.002], a: [0.42, 0.05, 0.02], b: [0.5, 0.2, 0.03], c: [0.2, 0.03, 0.12],
    band: [0.1, 0.35, -0.93], density: 1.15, seed: 23.4,
    sunDir: [0.08, 0.2, -0.975], sunCol: [1.7, 0.6, 0.3], sunSize: 0.36, giant: 1,
    ambTop: [0.16, 0.06, 0.05], ambBot: [0.06, 0.02, 0.04], rim: [1.0, 0.3, 0.12], fog: [0.05, 0.012, 0.008],
    planet: null,
  },
];

const BAKE_FRAG = /* glsl */ `
uniform vec3 uBase, uA, uB, uC, uBand, uSunDir, uSunCol;
uniform float uDensity, uSeed;
varying vec3 vDir;
${GLSL_NOISE}
void main() {
  vec3 d = normalize(vDir);
  vec3 s = d + uSeed;
  // domain-warped clouds, gathered along a band like a galactic plane
  vec3 warp = vec3(fbm(s * 1.9 + 7.0), fbm(s * 1.9 + 13.0), fbm(s * 1.9 + 19.0));
  float n1 = fbm(s * 1.5 + warp * 1.5);
  float n2 = fbm(s * 3.1 - warp * 1.2 + 5.0);
  float n3 = fbm(s * 5.5 + warp * 2.0 + 31.0);
  float band = exp(-pow(dot(d, normalize(uBand)) * 1.9, 2.0));
  float cloud = smoothstep(0.38, 0.8, n1) * (0.35 + 0.65 * band);
  float wisps = pow(smoothstep(0.42, 0.85, n2), 2.0) * band;
  float lanes = smoothstep(0.48, 0.72, n3) * band;
  vec3 col = uBase * (0.6 + n1);
  col += uA * cloud * uDensity;
  col += uB * wisps * uDensity * 0.9;
  // the sun stains the dust around it
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  col += uC * (pow(sd, 6.0) * 0.5 + pow(sd, 40.0) * 0.8) * (0.5 + n2);
  col += uSunCol * pow(sd, 220.0) * 0.25;
  col *= 1.0 - lanes * 0.72;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`;

const DIR_VERT = /* glsl */ `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const DOME_FRAG = /* glsl */ `
uniform samplerCube uNeb;
uniform vec3 uSunDir, uSunCol;
uniform float uSunSize, uGiant, uTime, uDim, uStreak;
varying vec3 vDir;
${GLSL_NOISE}
vec3 starLayer(vec3 d, float scale, float density, float size) {
  vec3 p = d * scale;
  vec3 ip = floor(p);
  vec3 fp = fract(p) - 0.5;
  float h = hash13(ip);
  if (h > density) return vec3(0.0);
  vec3 off = (hash33(ip + 3.3) - 0.5) * 0.6;
  float dist = length(fp - off);
  float tw = 0.8 + 0.2 * sin(uTime * (1.5 + h * 60.0) + h * 80.0);
  float b = smoothstep(size, 0.0, dist) * tw;
  // a few hot blue, a few warm, mostly white
  float t = hash13(ip + 9.1);
  vec3 tint = mix(vec3(0.7, 0.85, 1.3), vec3(1.3, 0.95, 0.7), t);
  return tint * b * (0.35 + 3.0 * pow(h / density, 5.0));
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = texture(uNeb, d).rgb;
  float lum = dot(col, vec3(0.3, 0.5, 0.2));
  vec3 stars = starLayer(d, 70.0, 0.18, 0.2) + starLayer(d, 130.0, 0.22, 0.24) * 0.7 + starLayer(d, 240.0, 0.3, 0.3) * 0.4;
  col += stars * (1.0 - smoothstep(0.05, 0.4, lum) * 0.75);

  vec3 sdir = normalize(uSunDir);
  float c = dot(d, sdir);
  float ang = acos(clamp(c, -1.0, 1.0));
  if (uGiant > 0.5) {
    // a red giant: boiling granulation, limb darkening, a ragged corona
    float r = ang / uSunSize;
    vec3 q = d * 9.0;
    float boil = fbm(q + vec3(0.0, uTime * 0.05, 0.0)) * 0.6 + fbm(q * 2.7 - uTime * 0.04) * 0.4;
    float limb = sqrt(max(1.0 - r * r, 0.0));
    vec3 surf = mix(vec3(1.3, 0.16, 0.03), vec3(3.2, 1.3, 0.35), smoothstep(0.3, 0.75, boil)) * (0.3 + 0.7 * limb);
    float discMask = smoothstep(1.0, 0.97, r);
    float corona = exp(-max(r - 1.0, 0.0) * 5.0) * (0.55 + 0.45 * fbm(d * 14.0 + uTime * 0.03));
    col = mix(col, surf, discMask);
    col += vec3(1.5, 0.32, 0.08) * corona * (1.0 - discMask) * 0.9;
    col += vec3(0.5, 0.08, 0.03) * exp(-max(r - 1.0, 0.0) * 1.1) * 0.35;
  } else {
    float discMask = smoothstep(uSunSize, uSunSize * 0.82, ang);
    col += uSunCol * discMask * 9.0;
    col += uSunCol * (exp(-ang * 26.0) * 1.3 + exp(-ang * 7.0) * 0.22);
    // diffraction spikes
    vec3 t1 = normalize(cross(sdir, vec3(0.0, 1.0, 0.0)));
    vec3 t2 = cross(sdir, t1);
    float sx = abs(dot(d, t1)), sy = abs(dot(d, t2));
    float spike = exp(-sy * 260.0) * exp(-sx * 9.0) + exp(-sx * 260.0) * exp(-sy * 14.0);
    col += uSunCol * spike * 0.7 * step(0.0, c);
  }
  gl_FragColor = vec4(col * uDim, 1.0);
}`;

const PLANET_VERT = /* glsl */ `
uniform mat4 uLocal;
varying vec3 vN; varying vec3 vP; varying vec3 vO;
void main() {
  vO = position;
  vN = normalize(mat3(uLocal) * normal);
  vP = (uLocal * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const PLANET_FRAG = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uC1, uC2, uAtm;
uniform float uRocky, uDim;
varying vec3 vN; varying vec3 vP; varying vec3 vO;
${GLSL_NOISE}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(-vP);
  vec3 L = normalize(uSunDir);
  vec3 o = normalize(vO);
  vec3 alb;
  if (uRocky > 0.5) {
    float n = fbm(o * 3.0) * 0.6 + fbm(o * 9.0 + 4.0) * 0.4;
    float crater = smoothstep(0.62, 0.5, fbm(o * 6.0 + 20.0));
    alb = mix(uC1, uC2, smoothstep(0.3, 0.7, n)) * (0.6 + 0.4 * crater);
    // a glowing wound across the surface
    float crack = smoothstep(0.035, 0.0, abs(fbm(o * 2.2 + 50.0) - 0.5));
    alb += vec3(0.9, 0.25, 0.05) * crack * 0.6;
  } else {
    float turb = fbm(o * vec3(2.0, 9.0, 2.0) + 3.0);
    float bands = fbm(vec3(o.y * 7.0 + turb * 1.1, turb * 0.6, 1.0));
    float storm = smoothstep(0.7, 0.9, fbm(o * vec3(5.0, 14.0, 5.0) + 11.0));
    alb = mix(uC1, uC2, smoothstep(0.3, 0.7, bands)) + vec3(0.25, 0.22, 0.16) * storm;
  }
  float nl = dot(N, L);
  float day = smoothstep(-0.08, 0.3, nl);
  vec3 col = alb * uSunCol * day * 0.75;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
  col += uAtm * fres * (0.12 + 0.9 * smoothstep(-0.3, 0.4, nl));
  col += alb * 0.012;
  gl_FragColor = vec4(col * uDim, 1.0);
}`;

const RING_FRAG = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uC2, uCenter;
uniform float uInner, uOuter, uRadius, uDim;
varying vec3 vN; varying vec3 vP; varying vec3 vO;
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
void main() {
  float r = length(vO.xy);
  float u = (r - uInner) / (uOuter - uInner);
  float dens = n1(u * 9.0) * 0.5 + n1(u * 31.0) * 0.3 + n1(u * 97.0) * 0.2;
  dens *= smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.92, u);
  dens *= 1.0 - smoothstep(0.03, 0.0, abs(u - 0.58)) * 0.95; // a gap
  // planet shadow: march toward the sun, see if the planet is in the way
  vec3 L = normalize(uSunDir);
  vec3 oc = vP - uCenter;
  float b = dot(oc, L);
  float c = dot(oc, oc) - uRadius * uRadius;
  float disc = b * b - c;
  float shadow = (disc > 0.0 && -b + sqrt(disc) > 0.0) ? 0.06 : 1.0;
  vec3 col = mix(uC2, vec3(0.7, 0.62, 0.5), n1(u * 13.0 + 5.0)) * uSunCol * 0.55 * shadow;
  gl_FragColor = vec4(col * dens * uDim, dens * 0.92);
}`;

export class Sky {
  scene = new THREE.Scene();
  group = new THREE.Group();
  private cube: THREE.WebGLCubeRenderTarget;
  private cubeCam: THREE.CubeCamera;
  private bakeScene = new THREE.Scene();
  private bakeMat: THREE.ShaderMaterial;
  private domeMat: THREE.ShaderMaterial;
  private planet: THREE.Mesh;
  private planetMat: THREE.ShaderMaterial;
  private ring: THREE.Mesh;
  private ringMat: THREE.ShaderMaterial;
  private sunLocal = new THREE.Vector3();
  private m4 = new THREE.Matrix4();
  sector = -1;
  dim = 1;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.cube = new THREE.WebGLCubeRenderTarget(512, {
      type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    this.cubeCam = new THREE.CubeCamera(1, 100, this.cube);
    this.bakeMat = new THREE.ShaderMaterial({
      vertexShader: DIR_VERT, fragmentShader: BAKE_FRAG, side: THREE.BackSide, depthTest: false, depthWrite: false,
      uniforms: {
        uBase: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() },
        uC: { value: new THREE.Vector3() }, uBand: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() },
        uSunCol: { value: new THREE.Vector3() }, uDensity: { value: 1 }, uSeed: { value: 0 },
      },
    });
    this.bakeScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), this.bakeMat));

    this.domeMat = new THREE.ShaderMaterial({
      vertexShader: DIR_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide, depthTest: false, depthWrite: false,
      uniforms: {
        uNeb: { value: this.cube.texture }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Vector3() },
        uSunSize: { value: 0.02 }, uGiant: { value: 0 }, uTime: U.uTime, uDim: { value: 1 }, uStreak: { value: 0 },
      },
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 32), this.domeMat);
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);

    this.planetMat = new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG,
      uniforms: {
        uLocal: { value: new THREE.Matrix4() }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Vector3() },
        uC1: { value: new THREE.Vector3() }, uC2: { value: new THREE.Vector3() }, uAtm: { value: new THREE.Vector3() },
        uRocky: { value: 0 }, uDim: { value: 1 },
      },
    });
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), this.planetMat);
    this.group.add(this.planet);

    this.ringMat = new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT, fragmentShader: RING_FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      uniforms: {
        uLocal: { value: new THREE.Matrix4() }, uSunDir: this.planetMat.uniforms.uSunDir, uSunCol: this.planetMat.uniforms.uSunCol,
        uC2: this.planetMat.uniforms.uC2, uCenter: { value: new THREE.Vector3() },
        uInner: { value: 1.35 }, uOuter: { value: 2.35 }, uRadius: { value: 1 }, uDim: this.planetMat.uniforms.uDim,
      },
    });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 2.35, 128, 1), this.ringMat);
    this.planet.add(this.ring);

    this.scene.add(this.group);
    U.uEnv.value = this.cube.texture;
  }

  /** Bake the nebula for a sector and point every light at its sun. */
  setSector(i: number) {
    const p = PALETTES[Math.min(i, PALETTES.length - 1)];
    this.sector = i;
    const b = this.bakeMat.uniforms;
    b.uBase.value.fromArray(p.base); b.uA.value.fromArray(p.a); b.uB.value.fromArray(p.b); b.uC.value.fromArray(p.c);
    b.uBand.value.fromArray(p.band); b.uSunDir.value.fromArray(p.sunDir); b.uSunCol.value.fromArray(p.sunCol);
    b.uDensity.value = p.density; b.uSeed.value = p.seed;
    const prevTarget = this.renderer.getRenderTarget();
    this.cubeCam.update(this.renderer, this.bakeScene);
    this.renderer.setRenderTarget(prevTarget);

    const d = this.domeMat.uniforms;
    this.sunLocal.fromArray(p.sunDir).normalize();
    d.uSunDir.value.copy(this.sunLocal); d.uSunCol.value.fromArray(p.sunCol);
    d.uSunSize.value = p.sunSize; d.uGiant.value = p.giant;

    U.uSunCol.value.setRGB(p.sunCol[0], p.sunCol[1], p.sunCol[2]);
    U.uAmbTop.value.setRGB(p.ambTop[0], p.ambTop[1], p.ambTop[2]);
    U.uAmbBot.value.setRGB(p.ambBot[0], p.ambBot[1], p.ambBot[2]);
    U.uRimCol.value.setRGB(p.rim[0], p.rim[1], p.rim[2]);
    U.uFogCol.value.setRGB(p.fog[0], p.fog[1], p.fog[2]);

    const pl = p.planet;
    this.planet.visible = !!pl;
    if (pl) {
      this.planet.position.fromArray(pl.pos);
      this.planet.scale.setScalar(pl.radius);
      this.planet.rotation.set(pl.tilt, 0.6, pl.tilt * 0.6);
      this.planet.updateMatrix();
      const u = this.planetMat.uniforms;
      u.uLocal.value.copy(this.planet.matrix);
      u.uSunDir.value.copy(this.sunLocal); u.uSunCol.value.fromArray(p.sunCol);
      u.uC1.value.fromArray(pl.c1); u.uC2.value.fromArray(pl.c2); u.uAtm.value.fromArray(pl.atm);
      u.uRocky.value = pl.rocky;
      this.ring.visible = pl.ring > 0;
      this.ring.rotation.set(Math.PI / 2 - 0.12, 0, 0);
      this.ring.updateMatrix();
      this.ringMat.uniforms.uLocal.value.multiplyMatrices(this.planet.matrix, this.ring.matrix);
      this.ringMat.uniforms.uCenter.value.fromArray(pl.pos);
      this.ringMat.uniforms.uRadius.value = pl.radius;
    }
  }

  /** Follow the camera, turn with the route, and keep the lights in sync. */
  update(camera: THREE.Camera, yaw: number, pitch: number, roll: number) {
    this.group.position.copy(camera.position);
    this.group.rotation.set(pitch, yaw, roll, "YXZ");
    this.group.updateMatrixWorld(true);
    U.uSunDir.value.copy(this.sunLocal).applyQuaternion(this.group.quaternion).normalize();
    // reflections look up the baked cube in sky-local space
    this.m4.makeRotationFromQuaternion(this.group.quaternion).invert();
    U.uEnvRot.value.setFromMatrix4(this.m4);
    this.domeMat.uniforms.uDim.value = this.dim;
    this.planetMat.uniforms.uDim.value = this.dim;
  }
}
