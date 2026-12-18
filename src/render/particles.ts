// particles.ts — the juice. One big additive point-sprite pool (sparks, glows,
// embers, smoke-ish puffs) plus an instanced pool of tumbling crystal shards for
// when Shard enemies shatter. Everything lives in render space; particles that
// belong to the world scroll toward the camera with the distance flown.
import * as THREE from "three";

const MAX = 6000;

export class Particles {
  points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3);
  private size = new Float32Array(MAX);
  private alpha = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private maxLife = new Float32Array(MAX);
  private drag = new Float32Array(MAX);
  private grow = new Float32Array(MAX);
  private scroll = new Uint8Array(MAX);
  private baseCol = new Float32Array(MAX * 3);
  private cursor = 0;
  private geo: THREE.BufferGeometry;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: /* glsl */ `
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        uniform float uScale;
        varying vec3 vCol; varying float vA;
        void main() {
          vCol = aColor; vA = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aAlpha <= 0.0 ? 0.0 : clamp(aSize * uScale / -mv.z, 0.0, 180.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol; varying float vA;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          float a = smoothstep(0.5, 0.0, d);
          a = a * a;
          gl_FragColor = vec4(vCol * a * vA, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
  }

  setScale(viewportH: number, fovDeg: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = viewportH / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  emit(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    r: number, g: number, b: number,
    size: number, life: number, drag = 2, grow = 0, scroll = true,
  ) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.baseCol[i * 3] = r; this.baseCol[i * 3 + 1] = g; this.baseCol[i * 3 + 2] = b;
    this.size[i] = size; this.life[i] = life; this.maxLife[i] = life;
    this.drag[i] = drag; this.grow[i] = grow; this.scroll[i] = scroll ? 1 : 0;
  }

  /** Spherical burst. */
  burst(x: number, y: number, z: number, n: number, speed: number, color: THREE.Color, size: number, life: number, opts: { drag?: number; grow?: number; jitter?: number; scroll?: boolean } = {}) {
    for (let k = 0; k < n; k++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const sp = speed * (0.35 + Math.random() * 0.65);
      const j = opts.jitter ?? 0.25;
      this.emit(
        x, y, z,
        s * Math.cos(th) * sp, u * sp, s * Math.sin(th) * sp,
        color.r * (1 - j + Math.random() * j), color.g * (1 - j + Math.random() * j), color.b * (1 - j + Math.random() * j),
        size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), opts.drag ?? 2.5, opts.grow ?? 0, opts.scroll ?? true,
      );
    }
  }

  update(dt: number, scrollDz: number) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const d = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= d; this.vel[i * 3 + 1] *= d; this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt + (this.scroll[i] ? scrollDz : 0);
      this.size[i] += this.grow[i] * dt;
      this.alpha[i] = k * k * (3 - 2 * k);
      // cool from white-hot toward the base colour as it ages
      const hot = Math.max(0, k - 0.7) / 0.3;
      this.col[i * 3] = this.baseCol[i * 3] + hot * 1.5;
      this.col[i * 3 + 1] = this.baseCol[i * 3 + 1] + hot * 1.3;
      this.col[i * 3 + 2] = this.baseCol[i * 3 + 2] + hot * 1.0;
    }
    for (const name of ["position", "aColor", "aSize", "aAlpha"]) (this.geo.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
  }
}

// ── tumbling crystal shards ─────────────────────────────────────────────────
const SHARDS = 400;
export class Shards {
  mesh: THREE.InstancedMesh;
  private p = new Float32Array(SHARDS * 3);
  private v = new Float32Array(SHARDS * 3);
  private r = new Float32Array(SHARDS * 3);
  private rv = new Float32Array(SHARDS * 3);
  private s = new Float32Array(SHARDS);
  private life = new Float32Array(SHARDS);
  private cursor = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private vs = new THREE.Vector3();
  private vp = new THREE.Vector3();

  constructor() {
    const geo = new THREE.TetrahedronGeometry(1, 0);
    geo.scale(0.6, 1.6, 0.5);
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a1036, metalness: 0.4, roughness: 0.2, flatShading: true, emissive: 0xffffff, emissiveIntensity: 1 });
    this.mesh = new THREE.InstancedMesh(geo, mat, SHARDS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const c = new THREE.Color(0, 0, 0);
    for (let i = 0; i < SHARDS; i++) { this.mesh.setColorAt(i, c); this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); }
  }

  burst(x: number, y: number, z: number, n: number, speed: number, color: THREE.Color, size: number) {
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % SHARDS;
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const sp = speed * (0.4 + Math.random() * 0.6);
      this.p.set([x, y, z], i * 3);
      this.v.set([s * Math.cos(th) * sp, u * sp + 4, s * Math.sin(th) * sp], i * 3);
      this.r.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], i * 3);
      this.rv.set([(Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18], i * 3);
      this.s[i] = size * (0.5 + Math.random() * 0.8);
      this.life[i] = 0.9 + Math.random() * 0.9;
      this.mesh.setColorAt(i, color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number, scrollDz: number) {
    for (let i = 0; i < SHARDS; i++) {
      if (this.life[i] <= 0) { this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); continue; }
      this.life[i] -= dt;
      const d = Math.exp(-1.2 * dt);
      this.v[i * 3] *= d; this.v[i * 3 + 1] = this.v[i * 3 + 1] * d - 22 * dt; this.v[i * 3 + 2] *= d;
      this.p[i * 3] += this.v[i * 3] * dt;
      this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt;
      this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt + scrollDz;
      for (let a = 0; a < 3; a++) this.r[i * 3 + a] += this.rv[i * 3 + a] * dt;
      const sc = this.s[i] * Math.min(1, this.life[i] * 2);
      this.e.set(this.r[i * 3], this.r[i * 3 + 1], this.r[i * 3 + 2]);
      this.q.setFromEuler(this.e);
      this.vp.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]);
      this.vs.setScalar(sc);
      this.m.compose(this.vp, this.q, this.vs);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ── engine ribbons from the wingtips ────────────────────────────────────────
const TRAIL_N = 46;
export class Trail {
  mesh: THREE.Mesh;
  private pts: THREE.Vector3[] = [];
  private posArr = new Float32Array(TRAIL_N * 2 * 3);
  private aArr = new Float32Array(TRAIL_N * 2);
  private geo: THREE.BufferGeometry;

  constructor(color: THREE.Color, private width = 0.22) {
    for (let i = 0; i < TRAIL_N; i++) this.pts.push(new THREE.Vector3());
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.posArr, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aA", new THREE.BufferAttribute(this.aArr, 1).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color }, uOpacity: { value: 1 } },
      vertexShader: `attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA * uOpacity, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
  }

  reset(p: THREE.Vector3) { for (const q of this.pts) q.copy(p); }

  update(head: THREE.Vector3, scrollDz: number, opacity: number) {
    for (const q of this.pts) q.z += scrollDz;
    const recycled = this.pts.pop()!; // oldest point becomes the new head
    this.pts.unshift(recycled.copy(head));
    for (let i = 0; i < TRAIL_N; i++) {
      const p = this.pts[i];
      const k = 1 - i / (TRAIL_N - 1);
      const w = this.width * (0.3 + k);
      this.posArr.set([p.x, p.y + w, p.z], i * 6);
      this.posArr.set([p.x, p.y - w, p.z], i * 6 + 3);
      this.aArr[i * 2] = this.aArr[i * 2 + 1] = k * k;
    }
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uOpacity.value = opacity;
    (this.geo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute("aA") as THREE.BufferAttribute).needsUpdate = true;
  }
}
