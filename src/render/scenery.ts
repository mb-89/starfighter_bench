// scenery.ts — the set dressing you fly past but never touch. This is where
// the sense of speed comes from: dust streaks right at the lens, rocks and
// dead ships sliding by outside the play box, and the slipgate tunnel.
import * as THREE from "three";
import { hullMaterial, mulberry, U } from "./shared.ts";
import { part, merge, rock, type RGB } from "./geo.ts";
import { rockGeos } from "./models.ts";

// ── speed streaks: thin quads that stretch with velocity, wrapped in a box
//    around the camera so there are always some near the lens ──
const STREAK_N = 900;
const STREAK_RANGE = 520;

function buildStreaks(): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const r = mulberry(99);
  const base = new Float32Array(STREAK_N * 4 * 3);
  const corner = new Float32Array(STREAK_N * 4 * 3);
  const idx = new Uint16Array(STREAK_N * 6);
  for (let i = 0; i < STREAK_N; i++) {
    // keep the tube around the ship clear so streaks frame the action
    let x = 0, y = 0;
    do { x = (r() * 2 - 1) * 110; y = (r() * 2 - 1) * 70; } while (Math.hypot(x, y * 1.4) < 9);
    const z = r() * STREAK_RANGE;
    const bright = 0.3 + r() * 0.7;
    for (let k = 0; k < 4; k++) {
      base.set([x, y, z], (i * 4 + k) * 3);
      corner.set([k < 2 ? 0 : 1, k % 2 ? 1 : -1, bright], (i * 4 + k) * 3);
    }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(base, 3));
  g.setAttribute("aCorner", new THREE.BufferAttribute(corner, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uDist: { value: 0 }, uLen: { value: 1 }, uColor: { value: new THREE.Color(0.5, 0.75, 1) }, uCam: { value: new THREE.Vector3() }, uGain: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 aCorner;
      uniform float uDist, uLen; uniform vec3 uCam;
      varying float vA; varying float vSide;
      void main() {
        float z = mod(position.z + uDist, ${STREAK_RANGE.toFixed(1)});   // 0 far … RANGE just behind the lens
        vec3 p = vec3(position.xy + uCam.xy * 0.6, uCam.z + 40.0 - ${STREAK_RANGE.toFixed(1)} + z);
        p.z -= aCorner.x * uLen;
        vec3 toCam = normalize(uCam - p);
        vec3 side = normalize(cross(vec3(0.0, 0.0, 1.0), toCam));
        p += side * aCorner.y * (0.035 + 0.012 * uLen * 0.1);
        float fadeIn = smoothstep(0.0, 120.0, z);
        vA = aCorner.z * fadeIn * (1.0 - aCorner.x * 0.85);
        vSide = aCorner.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uGain; varying float vA; varying float vSide;
      void main() { gl_FragColor = vec4(uColor * vA * uGain * (1.0 - abs(vSide)), 1.0); }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 15;
  return { mesh, mat };
}

// ── slipgate tunnel: a cylinder of streaming light around the camera ──
function buildTunnel(): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const g = new THREE.CylinderGeometry(34, 34, 900, 48, 1, true);
  g.rotateX(Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    uniforms: { uTime: U.uTime, uPower: { value: 0 }, uC1: { value: new THREE.Color(0.2, 0.9, 2.4) }, uC2: { value: new THREE.Color(1.6, 0.4, 2.0) }, uScroll: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; varying float vZ; void main(){ vUv = uv; vZ = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uPower, uScroll; uniform vec3 uC1, uC2;
      varying vec2 vUv; varying float vZ;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main() {
        float a = vUv.x * 64.0;
        float z = vUv.y * 9.0 + uScroll;
        // long streaks: stretched along the tunnel, tight around it
        float s1 = n(vec2(a, z * 0.9));
        float s2 = n(vec2(a * 2.7 + 9.0, z * 2.3));
        float streak = pow(s1, 6.0) * 1.5 + pow(s2, 10.0) * 2.2;
        float pulse = 0.6 + 0.4 * sin(z * 2.0 - uTime * 3.0);
        vec3 c = mix(uC1, uC2, n(vec2(a * 0.2, z * 0.3 + uTime * 0.4))) * streak * pulse;
        float far = smoothstep(-450.0, -60.0, vZ);  // dissolve into the far glow
        c += mix(uC1, uC2, 0.5) * (1.0 - far) * 0.45;
        gl_FragColor = vec4(c * uPower, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 14;
  mesh.visible = false;
  return { mesh, mat };
}

// ── a derelict capital ship, grown from boxes ──
function hulkGeo(seed: number): THREE.BufferGeometry {
  const r = mulberry(seed);
  const P: THREE.BufferGeometry[] = [];
  const A: RGB = [0.16, 0.17, 0.19], B: RGB = [0.1, 0.105, 0.12], C: RGB = [0.24, 0.22, 0.2];
  const len = 60 + r() * 60;
  // keel
  P.push(part(new THREE.BoxGeometry(6 + r() * 5, 5 + r() * 4, len), A));
  // superstructure blocks, thinning toward the bow, with gaps where it broke
  let z = -len / 2;
  while (z < len / 2) {
    const l = 5 + r() * 12;
    if (r() > 0.22) {
      const w = (7 + r() * 12) * (0.5 + 0.5 * (1 - Math.abs(z / len)));
      const h = 4 + r() * 9;
      P.push(part(new THREE.BoxGeometry(w, h, l * 0.92), r() > 0.5 ? A : B, { p: [(r() - 0.5) * 3, (r() - 0.3) * 4, z + l / 2], r: [0, 0, (r() - 0.5) * 0.1] }));
      if (r() > 0.6) P.push(part(new THREE.BoxGeometry(1.2, 6 + r() * 12, 1.2), C, { p: [(r() - 0.5) * w, h / 2 + 4, z + l / 2] }));
      if (r() > 0.55) P.push(part(new THREE.BoxGeometry(w + 6 + r() * 10, 0.8, l * 0.5), B, { p: [0, (r() - 0.5) * 3, z + l / 2] }));
    }
    z += l;
  }
  // snapped ribs at the break
  for (let i = 0; i < 6; i++) {
    P.push(part(new THREE.BoxGeometry(0.7, 0.7, 6 + r() * 9), C, { p: [(r() - 0.5) * 9, (r() - 0.5) * 7, len / 2 + 3], r: [(r() - 0.5) * 0.7, (r() - 0.5) * 0.7, 0] }));
  }
  return merge(P);
}

function plateGeo(): THREE.BufferGeometry {
  return merge([
    part(new THREE.BoxGeometry(2.4, 0.18, 1.6), [0.17, 0.18, 0.2]),
    part(new THREE.BoxGeometry(0.3, 0.3, 2.6), [0.24, 0.22, 0.2], { p: [0.6, 0.2, 0.3], r: [0.2, 0.4, 0] }),
  ]);
}

interface Item { x: number; y: number; z: number; rx: number; ry: number; rz: number; sp: number; s: number; }

/** One recycled population of instanced props. */
class Field {
  mesh: THREE.InstancedMesh;
  private items: Item[] = [];
  private rand: () => number;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private sv = new THREE.Vector3();

  constructor(
    geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial, n: number, seed: number,
    private range: number,
    private place: (r: () => number, out: Item) => void,
  ) {
    this.rand = mulberry(seed);
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      const it: Item = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sp: 0, s: 1 };
      place(this.rand, it);
      it.z = this.rand() * range; // distance ahead
      this.items.push(it);
    }
  }

  update(moved: number, dt: number) {
    let i = 0;
    for (const it of this.items) {
      it.z -= moved;
      if (it.z < -80) {
        this.place(this.rand, it);
        it.z += this.range;
      }
      it.rx += it.sp * dt; it.ry += it.sp * 0.7 * dt;
      this.e.set(it.rx, it.ry, it.rz);
      this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(it.x, it.y, -it.z), this.q, this.sv.setScalar(it.s));
      this.mesh.setMatrixAt(i++, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Keep props outside the corridor the player actually flies in. */
function outside(r: () => number, minR: number, maxX: number, maxY: number, it: Item) {
  // bigger props keep further out (it.s is set before this is called), so
  // nothing you can't hit ever pokes into the space you can fly in
  const keep = minR + it.s;
  do { it.x = (r() * 2 - 1) * maxX; it.y = (r() * 2 - 1) * maxY; } while (Math.hypot(it.x, it.y * 1.5) < keep);
}

export class Scenery {
  group = new THREE.Group();
  streaks: THREE.ShaderMaterial;
  tunnel: THREE.Mesh;
  tunnelMat: THREE.ShaderMaterial;
  private sets: { fields: Field[]; group: THREE.Group }[] = [];
  private sector = -1;
  private last = -1;

  constructor() {
    const s = buildStreaks();
    this.streaks = s.mat;
    this.group.add(s.mesh);
    const t = buildTunnel();
    this.tunnel = t.mesh; this.tunnelMat = t.mat;
    this.group.add(t.mesh);

    const far = { fogNear: 520, fogFar: 1150 };
    const rocks = rockGeos();
    const mk = (fields: Field[]) => {
      const g = new THREE.Group();
      for (const f of fields) g.add(f.mesh);
      g.visible = false;
      this.group.add(g);
      this.sets.push({ fields, group: g });
    };

    // 01 — the belt: a wall of tumbling rock either side, a few giants beyond
    mk([
      new Field(rocks[0], hullMaterial({ gloss: 0.15, ...far }), 70, 1, 1200, (r, it) => { it.s = 3 + r() * r() * 22; outside(r, 36, 230, 130, it); it.sp = (r() - 0.5) * 0.5; it.rz = r() * 6; }),
      new Field(rocks[3], hullMaterial({ gloss: 0.15, ...far }), 60, 2, 1200, (r, it) => { it.s = 2 + r() * r() * 16; outside(r, 34, 200, 110, it); it.sp = (r() - 0.5) * 0.8; it.rz = r() * 6; }),
      new Field(rocks[5], hullMaterial({ gloss: 0.15, ...far }), 9, 3, 1500, (r, it) => { it.s = 50 + r() * 70; outside(r, 170, 420, 230, it); it.sp = (r() - 0.5) * 0.06; it.rz = r() * 6; }),
      new Field(rock(5, 0), hullMaterial({ gloss: 0.1, fogNear: 200, fogFar: 520 }), 150, 4, 560, (r, it) => { it.s = 0.25 + r() * 0.9; outside(r, 26, 90, 60, it); it.sp = (r() - 0.5) * 3; it.rz = r() * 6; }),
    ]);
    // 02 — the boneyard: dead capital ships and a snow of hull plate
    mk([
      new Field(hulkGeo(7), hullMaterial({ gloss: 0.35, panel: 0.2, tint: 0x8a8e96, ...far }), 5, 5, 1400, (r, it) => { it.s = 1.6 + r() * 1.8; outside(r, 125, 320, 170, it); it.sp = 0; it.rx = (r() - 0.5) * 0.9; it.ry = (r() - 0.5) * 2.4; it.rz = (r() - 0.5) * 1.6; }),
      new Field(hulkGeo(19), hullMaterial({ gloss: 0.35, panel: 0.2, tint: 0x8a8e96, ...far }), 5, 6, 1400, (r, it) => { it.s = 1.2 + r() * 1.6; outside(r, 115, 300, 160, it); it.sp = 0; it.rx = (r() - 0.5) * 1.2; it.ry = (r() - 0.5) * 3; it.rz = (r() - 0.5) * 2; }),
      new Field(hulkGeo(43), hullMaterial({ gloss: 0.35, panel: 0.2, tint: 0x8a8e96, ...far }), 3, 7, 1700, (r, it) => { it.s = 3.5 + r() * 2.5; outside(r, 200, 480, 240, it); it.sp = 0; it.rx = (r() - 0.5) * 0.6; it.ry = (r() - 0.5) * 2; it.rz = (r() - 0.5); }),
      new Field(plateGeo(), hullMaterial({ gloss: 0.6, fogNear: 240, fogFar: 600 }), 220, 8, 640, (r, it) => { it.s = 0.5 + r() * r() * 5; outside(r, 27, 110, 70, it); it.sp = (r() - 0.5) * 2.4; it.rz = r() * 6; }),
      new Field(rocks[1], hullMaterial({ gloss: 0.15, ...far }), 30, 9, 1200, (r, it) => { it.s = 2 + r() * r() * 12; outside(r, 50, 220, 120, it); it.sp = (r() - 0.5) * 0.5; it.rz = r() * 6; }),
    ]);
    // 03 — the ember gate: scorched shards drifting toward the giant
    mk([
      new Field(rocks[2], hullMaterial({ gloss: 0.3, tint: 0xa08080, ...far }), 60, 10, 1200, (r, it) => { it.s = 2 + r() * r() * 20; outside(r, 50, 240, 130, it); it.sp = (r() - 0.5) * 0.5; it.rz = r() * 6; }),
      new Field(rocks[4], hullMaterial({ gloss: 0.3, tint: 0xa08080, ...far }), 10, 11, 1600, (r, it) => { it.s = 40 + r() * 60; outside(r, 160, 420, 220, it); it.sp = (r() - 0.5) * 0.05; it.rz = r() * 6; }),
      new Field(rock(8, 0), hullMaterial({ gloss: 0.1, tint: 0xb07060, fogNear: 200, fogFar: 520 }), 130, 12, 560, (r, it) => { it.s = 0.25 + r() * 0.8; outside(r, 26, 90, 60, it); it.sp = (r() - 0.5) * 3; it.rz = r() * 6; }),
    ]);
  }

  setSector(i: number) {
    this.sector = i;
    this.sets.forEach((s, k) => (s.group.visible = k === i));
    const c = this.streaks.uniforms.uColor.value as THREE.Color;
    if (i === 0) c.setRGB(0.5, 0.78, 1.0); else if (i === 1) c.setRGB(0.55, 1.0, 0.75); else c.setRGB(1.0, 0.55, 0.35);
  }

  update(dist: number, speed: number, dt: number, cam: THREE.Vector3, warp: number, boost: number) {
    if (this.last < 0) this.last = dist;
    const moved = Math.max(0, Math.min(dist - this.last, 400));
    this.last = dist;
    const set = this.sets[this.sector];
    if (set) for (const f of set.fields) f.update(moved, dt);

    const u = this.streaks.uniforms;
    u.uDist.value = dist % STREAK_RANGE;
    u.uLen.value = 0.4 + speed * 0.055 + warp * 90;
    u.uGain.value = 0.55 + boost * 0.9 + warp * 2.5;
    (u.uCam.value as THREE.Vector3).copy(cam);

    this.tunnel.visible = warp > 0.002;
    if (this.tunnel.visible) {
      this.tunnel.position.set(cam.x, cam.y, cam.z - 380);
      this.tunnelMat.uniforms.uPower.value = warp;
      this.tunnelMat.uniforms.uScroll.value = (dist * 0.012) % 1000;
    }
  }
}
