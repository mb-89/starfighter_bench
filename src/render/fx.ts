// fx.ts — the building blocks of every effect:
//   Particles  : thousands of additive sparks, simulated entirely on the GPU
//                (the CPU only writes a particle once, when it's born)
//   BeamBatch  : camera-facing streaks rebuilt every frame (tracers, bolts,
//                trails, the boss beam)
//   SpriteBatch: soft glow dots rebuilt every frame (bolt cores, halos)
//   Billboards : pooled shockwave rings and flash discs
//   Debris     : tumbling hull chunks
//   Lights     : three short-lived point lights that the hull shader reads
//
// Anything "left behind" is stored with an ABSOLUTE z (distance flown + z
// ahead), so it streams past the camera at exactly the speed you're flying.
import * as THREE from "three";
import { U, hullMaterial } from "./shared.ts";
import { debrisGeo } from "./models.ts";

const SOFT_DISC = /* glsl */ `
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = max(1.0 - d, 0.0);
  a = a * a * (3.0 - 2.0 * a);
`;

// ─────────────────────────────────────────────────────────────────────────────
export class Particles {
  mesh: THREE.Points;
  private n: number;
  private head = 0;
  private aPos: THREE.BufferAttribute;
  private aVel: THREE.BufferAttribute;
  private aMisc: THREE.BufferAttribute;
  private aCol: THREE.BufferAttribute;
  private dirty = false;
  uniforms = { uTime: { value: 0 }, uDist: { value: 0 }, uPx: { value: 600 } };

  constructor(n = 7000) {
    this.n = n;
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.aVel = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.aMisc = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    this.aCol = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    for (const a of [this.aPos, this.aVel, this.aMisc, this.aCol]) a.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) this.aMisc.setXYZW(i, -1000, 0.001, 0, 1);
    g.setAttribute("position", this.aPos);
    g.setAttribute("aVel", this.aVel);
    g.setAttribute("aMisc", this.aMisc);
    g.setAttribute("aCol", this.aCol);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aVel; attribute vec4 aMisc; attribute vec4 aCol;
        uniform float uTime, uDist, uPx;
        varying vec4 vCol;
        void main() {
          float age = uTime - aMisc.x;
          float t = age / aMisc.y;
          if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          float drag = aMisc.w;
          vec3 p = position + aVel * (1.0 - exp(-drag * age)) / drag;
          vec4 mv = viewMatrix * vec4(p.x, p.y, uDist - p.z, 1.0);
          gl_Position = projectionMatrix * mv;
          float grow = aCol.w;
          float size = aMisc.z * (1.0 + grow * t);
          gl_PointSize = min(size * uPx / max(-mv.z, 0.5), 320.0);
          float fade = (1.0 - t); fade *= fade;
          // born white-hot, cools to its colour
          vec3 c = mix(vec3(1.6, 1.5, 1.4) * max(aCol.r, max(aCol.g, aCol.b)), aCol.rgb, smoothstep(0.0, 0.25, t));
          vCol = vec4(c * fade, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vCol;
        void main() { ${SOFT_DISC} gl_FragColor = vec4(vCol.rgb * a * a * a, 1.0); }`,
    });
    this.mesh = new THREE.Points(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  /** z is ABSOLUTE (distance + ahead); vz = 0 means "stays put in space". */
  spawn(x: number, y: number, zAbs: number, vx: number, vy: number, vz: number, life: number, size: number, r: number, g: number, b: number, drag = 1.5, grow = 0) {
    const i = this.head;
    this.head = (this.head + 1) % this.n;
    this.aPos.setXYZ(i, x, y, zAbs);
    this.aVel.setXYZ(i, vx, vy, vz);
    this.aMisc.setXYZW(i, this.uniforms.uTime.value, life, size, Math.max(0.05, drag));
    this.aCol.setXYZW(i, r, g, b, grow);
    this.dirty = true;
  }

  flush() {
    if (!this.dirty) return;
    this.aPos.needsUpdate = this.aVel.needsUpdate = this.aMisc.needsUpdate = this.aCol.needsUpdate = true;
    this.dirty = false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _side = new THREE.Vector3(), _mid = new THREE.Vector3(), _dir = new THREE.Vector3();

export class BeamBatch {
  mesh: THREE.Mesh;
  private max: number;
  private count = 0;
  private pos: Float32Array;
  private col: Float32Array;
  private aPos: THREE.BufferAttribute;
  private aCol: THREE.BufferAttribute;

  constructor(max = 700, capped = true) {
    this.max = max;
    this.pos = new Float32Array(max * 12);
    this.col = new Float32Array(max * 12);
    const uv = new Float32Array(max * 8);
    const idx = new Uint16Array(max * 6);
    for (let i = 0; i < max; i++) {
      uv.set([0, 0, 0, 1, 1, 0, 1, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    }
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    g.setAttribute("position", this.aPos);
    g.setAttribute("aCol", this.aCol);
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec3 aCol; varying vec3 vCol; varying vec2 vUv;
        void main(){ vCol = aCol; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec3 vCol; varying vec2 vUv;
        void main(){
          float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
          float along = ${capped ? "smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.7, vUv.x)" : "1.0"};
          float a = pow(across, 1.6) * along;
          vec3 c = vCol * a + vec3(1.0) * pow(across, 6.0) * along * max(vCol.r, max(vCol.g, vCol.b)) * 0.5;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 21;
  }

  begin() { this.count = 0; }

  /** A streak from tail (x0..) to head (x1..), in render space. */
  add(cam: THREE.Vector3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, width: number, r: number, g: number, b: number, k0 = 1, w0 = width) {
    if (this.count >= this.max) return;
    _a.set(x0, y0, z0); _b.set(x1, y1, z1);
    _dir.subVectors(_b, _a);
    _mid.addVectors(_a, _b).multiplyScalar(0.5).sub(cam);
    _side.crossVectors(_dir, _mid);
    const l = _side.length();
    if (l < 1e-6) return;
    _side.multiplyScalar(0.5 / l);
    const o = this.count * 12;
    const p = this.pos, c = this.col;
    const ax = _side.x * w0, ay = _side.y * w0, az = _side.z * w0;
    const bx = _side.x * width, by = _side.y * width, bz = _side.z * width;
    p[o] = x0 - ax; p[o + 1] = y0 - ay; p[o + 2] = z0 - az;
    p[o + 3] = x0 + ax; p[o + 4] = y0 + ay; p[o + 5] = z0 + az;
    p[o + 6] = x1 - bx; p[o + 7] = y1 - by; p[o + 8] = z1 - bz;
    p[o + 9] = x1 + bx; p[o + 10] = y1 + by; p[o + 11] = z1 + bz;
    // k0 scales the tail end's colour, so ribbons can fade along their length
    for (let i = 0; i < 4; i++) { const k = i < 2 ? k0 : 1; c[o + i * 3] = r * k; c[o + i * 3 + 1] = g * k; c[o + i * 3 + 2] = b * k; }
    this.count++;
  }

  end() {
    this.mesh.geometry.setDrawRange(0, this.count * 6);
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
export class SpriteBatch {
  mesh: THREE.Points;
  private max: number;
  private count = 0;
  private pos: Float32Array;
  private col: Float32Array; // rgb + size
  private aPos: THREE.BufferAttribute;
  private aCol: THREE.BufferAttribute;
  uniforms = { uPx: { value: 600 } };

  constructor(max = 500) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    g.setAttribute("position", this.aPos);
    g.setAttribute("aCol", this.aCol);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec4 aCol; uniform float uPx; varying vec3 vCol;
        void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = min(aCol.w * uPx / max(-mv.z, 0.5), 420.0); vCol = aCol.rgb; }`,
      fragmentShader: /* glsl */ `varying vec3 vCol;
        void main(){ ${SOFT_DISC} gl_FragColor = vec4(vCol * (a * a + pow(a, 8.0) * 1.5), 1.0); }`,
    });
    this.mesh = new THREE.Points(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 22;
  }

  begin() { this.count = 0; }
  add(x: number, y: number, z: number, size: number, r: number, g: number, b: number) {
    if (this.count >= this.max) return;
    const i = this.count++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = size;
  }
  end() {
    this.mesh.geometry.setDrawRange(0, this.count);
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
interface Board { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; t: number; life: number; r0: number; r1: number; zAbs: number; x: number; y: number; on: boolean; }

export class Billboards {
  group = new THREE.Group();
  private pool: Board[] = [];

  constructor(n = 28) {
    const geo = new THREE.PlaneGeometry(2, 2);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uColor: { value: new THREE.Color() }, uT: { value: 0 }, uMode: { value: 0 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uT, uMode; varying vec2 vUv;
          void main(){
            float r = length(vUv);
            float a;
            if (uMode < 0.5) {            // shockwave ring: thin, bright leading edge
              float w = mix(0.22, 0.05, uT);
              a = smoothstep(1.0 - w, 1.0 - w * 0.25, r) * smoothstep(1.0, 1.0 - w * 0.2, r);
              a += smoothstep(1.0, 0.0, r) * 0.06;
              a *= (1.0 - uT) * (1.0 - uT);
            } else {                      // flash: hot core, soft falloff
              a = pow(max(1.0 - r, 0.0), 2.2) * (1.0 - uT);
              a += pow(max(1.0 - r, 0.0), 9.0) * (1.0 - uT) * 2.0;
            }
            gl_FragColor = vec4(uColor * a, 1.0);
          }`,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 19;
      this.group.add(mesh);
      this.pool.push({ mesh, mat, t: 0, life: 1, r0: 1, r1: 1, zAbs: 0, x: 0, y: 0, on: false });
    }
  }

  spawn(mode: 0 | 1, x: number, y: number, zAbs: number, r0: number, r1: number, life: number, r: number, g: number, b: number) {
    let best = this.pool[0];
    for (const p of this.pool) { if (!p.on) { best = p; break; } if (p.t / p.life > best.t / best.life) best = p; }
    best.on = true; best.t = 0; best.life = life; best.r0 = r0; best.r1 = r1; best.x = x; best.y = y; best.zAbs = zAbs;
    best.mat.uniforms.uMode.value = mode;
    (best.mat.uniforms.uColor.value as THREE.Color).setRGB(r, g, b);
    best.mesh.visible = true;
  }

  update(dt: number, dist: number, camQ: THREE.Quaternion) {
    for (const p of this.pool) {
      if (!p.on) continue;
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { p.on = false; p.mesh.visible = false; continue; }
      const e = 1 - Math.pow(1 - k, 3);
      p.mesh.scale.setScalar(p.r0 + (p.r1 - p.r0) * e);
      p.mesh.position.set(p.x, p.y, dist - p.zAbs);
      p.mesh.quaternion.copy(camQ);
      p.mat.uniforms.uT.value = k;
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
interface Chunk { x: number; y: number; zAbs: number; vx: number; vy: number; vz: number; ax: number; ay: number; az: number; rot: number; rs: number; s: number; t: number; life: number; }

export class Debris {
  mesh: THREE.InstancedMesh;
  private chunks: Chunk[] = [];
  private max: number;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private axis = new THREE.Vector3();

  constructor(max = 140) {
    this.max = max;
    this.mesh = new THREE.InstancedMesh(debrisGeo(), hullMaterial({ gloss: 0.5, fogNear: 600, fogFar: 900 }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  spawn(x: number, y: number, zAbs: number, n: number, speed: number, size: number, rand: () => number) {
    for (let i = 0; i < n; i++) {
      if (this.chunks.length >= this.max) this.chunks.shift();
      const a = rand() * 6.283, b = Math.acos(rand() * 2 - 1);
      const sp = speed * (0.35 + rand() * 0.85);
      this.chunks.push({
        x, y, zAbs,
        vx: Math.sin(b) * Math.cos(a) * sp, vy: Math.sin(b) * Math.sin(a) * sp, vz: Math.cos(b) * sp * 0.7,
        ax: rand() - 0.5, ay: rand() - 0.5, az: rand() - 0.5,
        rot: rand() * 6, rs: (rand() - 0.5) * 16, s: size * (0.4 + rand() * 0.9), t: 0, life: 1.2 + rand() * 1.4,
      });
    }
  }

  update(dt: number, dist: number) {
    let n = 0;
    for (const c of this.chunks) {
      c.t += dt;
      if (c.t >= c.life) continue;
      c.x += c.vx * dt; c.y += c.vy * dt; c.zAbs += c.vz * dt;
      c.rot += c.rs * dt;
      this.axis.set(c.ax, c.ay, c.az).normalize();
      this.q.setFromAxisAngle(this.axis, c.rot);
      const k = 1 - c.t / c.life;
      this.s.setScalar(c.s * Math.min(1, k * 3));
      this.m.compose(this.v.set(c.x, c.y, dist - c.zAbs), this.q, this.s);
      this.mesh.setMatrixAt(n++, this.m);
      this.chunks[n - 1] = c;
    }
    this.chunks.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
interface Light { x: number; y: number; zAbs: number; r: number; g: number; b: number; t: number; life: number; }

/** Slot 0 is the ship's own (engine + muzzle); 1 and 2 go to the latest blasts. */
export class Lights {
  private l: Light[] = [0, 1, 2].map(() => ({ x: 0, y: 0, zAbs: 0, r: 0, g: 0, b: 0, t: 1, life: 1 }));
  private next = 1;

  flash(x: number, y: number, zAbs: number, r: number, g: number, b: number, life: number) {
    const L = this.l[this.next];
    this.next = this.next === 1 ? 2 : 1;
    L.x = x; L.y = y; L.zAbs = zAbs; L.r = r; L.g = g; L.b = b; L.t = 0; L.life = life;
  }

  update(dt: number, dist: number, shipX: number, shipY: number, r: number, g: number, b: number) {
    U.uLPos.value[0].set(shipX, shipY, -1.5);
    U.uLCol.value[0].setRGB(r, g, b);
    for (let i = 1; i < 3; i++) {
      const L = this.l[i];
      L.t += dt;
      const k = Math.max(0, 1 - L.t / L.life);
      U.uLPos.value[i].set(L.x, L.y, dist - L.zAbs);
      U.uLCol.value[i].setRGB(L.r * k * k, L.g * k * k, L.b * k * k);
    }
  }
}
