// actors — draws what is in a level: enemies, rocks, rounds, missiles, drones, wrecks
// and the barrier in the arch. Everything is generated here from seeds and shapes; no
// textures. Reads View.level only.
//
// Coordinates: the ship's frame (sim/game/types.ts): a thing at track distance a is at
// z = d − a, d being the ship's (interpolated) place on the track.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { View } from "../../render/view.ts";
import { rng } from "../../core/math.ts";
import { SUN_DIR } from "../sky/index.ts";

const DT = 1 / 120;
const MAX = 96;

/** System colours (shared with the reticle): drives green, shields blue / violet, weapons red. */
export const HUE = { drives: [0.35, 1, 0.55], blue: [0.35, 0.65, 1], violet: [0.72, 0.4, 1], weapons: [1, 0.3, 0.22] };

function noiseRock(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const r = rng(seed);
  const bumps = Array.from({ length: 7 }, () => [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, 0.15 + r() * 0.35] as const);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let k = 1;
    for (const [x, y, z, s] of bumps) k -= s * Math.max(0, v.x * x + v.y * y + v.z * z - 0.4) * 1.2;
    k *= 0.85 + 0.15 * Math.sin(v.x * 7 + seed) * Math.sin(v.y * 5 - seed) ;
    p.setXYZ(i, v.x * k, v.y * k * (0.75 + r() * 0.05), v.z * k);
  }
  g.computeVertexNormals();
  return g.index ? g.toNonIndexed() : g;
}

const box = (w: number, h: number, l: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
function cone(r: number, l: number, seg: number, x = 0, y = 0, z = 0) {
  return new THREE.ConeGeometry(r, l, seg).rotateX(-Math.PI / 2).translate(x, y, z);
}
/** Merge shapes, keeping only position and normal (the materials need nothing else). */
export function merge(gs: THREE.BufferGeometry[]) {
  return mergeGeometries(gs.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal" && k !== "color") n.deleteAttribute(k);
    if (!n.attributes.normal) n.computeVertexNormals();
    return n;
  }))!;
}

/** Enemy shapes, built at radius ~1 and scaled by each foe's radius. Nose to +z (toward you). */
function shapes(): Record<string, THREE.BufferGeometry> {
  const fighter = merge([
    cone(0.6, 2.0, 5).rotateX(Math.PI), // nose toward the ship
    box(2.3, 0.22, 0.8, 0, 0, -0.35),
    box(0.2, 0.9, 0.7, 1.05, 0.1, -0.4), box(0.2, 0.9, 0.7, -1.05, 0.1, -0.4),
    box(0.7, 0.45, 0.8, 0, 0.2, -0.6),
  ]);
  const dart = merge([cone(0.45, 2.4, 3).rotateX(Math.PI), box(1.6, 0.18, 0.6, 0, 0, -0.6)]);
  const gunboat = merge([
    box(1.1, 0.5, 1.8), box(1.9, 0.18, 0.9, 0, -0.05, -0.2), box(0.5, 0.45, 0.6, 0, 0.42, -0.3),
    box(0.12, 0.12, 0.9, 0.55, 0.2, 0.7), box(0.12, 0.12, 0.9, -0.55, 0.2, 0.7), box(0.12, 0.12, 0.9, 0, -0.3, 0.8),
  ]);
  const turret = merge([box(1.4, 0.4, 1.4, 0, -0.5, 0), new THREE.CylinderGeometry(0.55, 0.65, 0.6, 8).translate(0, -0.05, 0), box(0.14, 0.14, 1.2, 0.18, 0.15, 0.6), box(0.14, 0.14, 1.2, -0.18, 0.15, 0.6)]);
  const boss = merge([
    new THREE.OctahedronGeometry(0.75, 0).scale(1.6, 0.55, 1.1),
    box(2.6, 0.12, 0.8, 0, 0, -0.1), box(0.5, 0.9, 1.6, 0, 0.1, -0.4),
    new THREE.TorusGeometry(0.62, 0.05, 6, 24).translate(0, 0, 0.6),
  ]);
  const part = merge([new THREE.SphereGeometry(0.6, 8, 6), box(0.16, 0.16, 1.3, 0.2, 0, 0.6), box(0.16, 0.16, 1.3, -0.2, 0, 0.6)]);
  return { fighter, polar: fighter, dart, gunboat, turret, boss, part };
}

function pointsMat(size: number) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uSize: { value: size }, uScale: { value: 600 } },
    vertexShader: `attribute vec3 color; attribute float size; varying vec3 vC;
      uniform float uSize; uniform float uScale;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
        gl_PointSize = clamp(uSize * size * uScale / -mv.z, 1.5, 64.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 p = gl_PointCoord*2.0-1.0; float r = dot(p,p);
      if (r > 1.0) discard; float a = exp(-r*3.0); gl_FragColor = vec4(vC * a, 1.0); }`,
  });
}

class Pts {
  pos: Float32Array; col: Float32Array; size: Float32Array; n = 0; obj: THREE.Points; geo = new THREE.BufferGeometry();
  constructor(public max: number, size: number) {
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    this.obj = new THREE.Points(this.geo, pointsMat(size));
    this.obj.frustumCulled = false;
  }
  add(x: number, y: number, z: number, r: number, g: number, b: number, s = 1) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b; this.size[i] = s;
  }
  done() {
    this.geo.setDrawRange(0, this.n);
    for (const k of ["position", "color", "size"]) (this.geo.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
    this.n = 0;
  }
}

class Lines {
  pos: Float32Array; col: Float32Array; n = 0; obj: THREE.LineSegments; geo = new THREE.BufferGeometry();
  constructor(public max: number) {
    this.pos = new Float32Array(max * 6); this.col = new Float32Array(max * 6);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.obj = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.obj.frustumCulled = false;
  }
  add(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, r: number, g: number, b: number, k2 = 1) {
    if (this.n >= this.max) return;
    const j = this.n++ * 6;
    this.pos.set([x1, y1, z1, x2, y2, z2], j);
    this.col.set([r, g, b, r * k2, g * k2, b * k2], j);
  }
  done() {
    this.geo.setDrawRange(0, this.n * 2);
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.n = 0;
  }
}

export interface Actors { scene: THREE.Scene; update(v: View): void }

export function createActors(): Actors {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
  sun.position.set(...SUN_DIR).multiplyScalar(50);
  const bounce = new THREE.DirectionalLight(0x4c7cff, 0.6);
  bounce.position.set(0.4, -1, -0.3);
  scene.add(sun, bounce, new THREE.AmbientLight(0x8090b0, 0.45));

  // foes: one instanced mesh per kind
  const S = shapes();
  const hull = (c: number) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.35, roughness: 0.55, flatShading: true, emissive: 0x3a1a12 });
  const meshes: Record<string, THREE.InstancedMesh> = {};
  const kindMat: Record<string, number> = { fighter: 0x9aa0aa, polar: 0x9a98b0, dart: 0xa8948a, gunboat: 0x8f988c, turret: 0x8d939c, boss: 0x7c8490, part: 0x9aa0aa };
  for (const [k, geo] of Object.entries(S)) {
    const m = new THREE.InstancedMesh(geo, hull(kindMat[k]), k === "boss" ? 2 : MAX);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((k === "boss" ? 2 : MAX) * 3), 3);
    m.frustumCulled = false;
    meshes[k] = m;
    scene.add(m);
  }
  const rocks = [0, 1, 2, 3].map((i) => {
    const m = new THREE.InstancedMesh(noiseRock(101 + i * 17), new THREE.MeshStandardMaterial({ color: 0x6b625a, roughness: 0.95, metalness: 0.05, flatShading: true }), 160);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  });

  // engine glows and lights on the foes, rounds, sparks, explosions, drones
  const glow = new Pts(1200, 1);
  const rounds = new Pts(600, 1);
  const lines = new Lines(1600);
  scene.add(glow.obj, rounds.obj, lines.obj);

  // the barrier in the arch: lines of light across the opening, in the shield's colour
  const wallGeo = new THREE.PlaneGeometry(200, 120, 1, 1);
  const wallMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vP; uniform float uT; uniform float uA;
      void main(){ vec2 p = vP / 6.0; vec2 h = abs(fract(vec2(p.x + p.y*0.5, p.y*0.866)) - 0.5);
        float l = smoothstep(0.47, 0.5, max(h.x, h.y)); float s = 0.5 + 0.5*sin(vP.y*0.2 - uT*3.0);
        vec3 c = vec3(0.45, 0.6, 1.0) * (l * (0.7 + 0.6*s) + 0.05);
        float edge = smoothstep(100.0, 92.0, abs(vP.x)) * smoothstep(60.0, 54.0, abs(vP.y));
        gl_FragColor = vec4(c * edge * uA, 1.0); }`,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  scene.add(wall);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3(), C = new THREE.Color();
  const counts: Record<string, number> = {};

  return {
    scene,
    update(v) {
      const L = v.level;
      scene.visible = !!L && v.cap.theta > 0.05;
      if (!L) return;
      const g = L.g, d = L.d, k = 1 - L.alpha, t = g.tick / 120;
      const zOf = (a: number, va: number) => d - (a - va * DT * k);
      for (const key in meshes) counts[key] = 0;
      const rc = [0, 0, 0, 0];
      wall.visible = false;
      for (const f of g.foes) {
        const z = zOf(f.a, f.va);
        if (z > 40 || z < -1400) continue;
        if (f.t === "wall") {
          wall.visible = true;
          wall.position.set(0, 12, z);
          wallMat.uniforms.uT.value = t;
          continue;
        }
        if (f.t === "rock") {
          const i = f.id & 3;
          if (rc[i] >= 160) continue;
          E.set(f.ph + t * 0.3 * Math.sin(f.ph), f.ph * 2 + t * 0.2, f.ph * 3);
          Q.setFromEuler(E);
          M.compose(P.set(f.x, f.y, z), Q, SC.setScalar(f.r));
          rocks[i].setMatrixAt(rc[i]++, M);
          continue;
        }
        const m = meshes[f.t];
        if (!m) continue;
        const i = counts[f.t]++;
        if (i >= m.instanceMatrix.count) continue;
        const bank = f.t === "fighter" || f.t === "polar" ? Math.cos(f.age / 120 * 0.8 + f.ph) * 0.5 : 0;
        E.set(0, f.t === "turret" ? 0 : 0, bank);
        Q.setFromEuler(E);
        M.compose(P.set(f.x, f.y, z), Q, SC.setScalar(f.r));
        m.setMatrixAt(i, M);
        const flash = f.hit < 6 ? 1 : 0;
        const tint = f.t === "polar" ? (f.pol === 1 ? HUE.blue : HUE.violet) : [1, 1, 1];
        C.setRGB(0.6 + 0.4 * tint[0] + flash * 2, 0.6 + 0.4 * tint[1] + flash * 2, 0.6 + 0.4 * tint[2] + flash * 2);
        m.setColorAt(i, C);
        // engine glow at the back, a light on the nose
        const back = f.t === "turret" ? 0 : -f.r * 0.9;
        if (f.t !== "turret") glow.add(f.x, f.y, z + back, 1, 0.45, 0.25, f.r * 1.5);
        const pc = f.t === "polar" ? (f.pol === 1 ? HUE.blue : HUE.violet) : HUE.weapons;
        glow.add(f.x, f.y + f.r * 0.25, z + f.r * 0.5, pc[0], pc[1], pc[2], f.r * 0.8 * (0.6 + 0.4 * Math.sin(t * 6 + f.ph)));
      }
      for (const key in meshes) { meshes[key].count = Math.min(counts[key], meshes[key].instanceMatrix.count); meshes[key].instanceMatrix.needsUpdate = true; if (meshes[key].instanceColor) meshes[key].instanceColor!.needsUpdate = true; }
      rocks.forEach((m, i) => { m.count = rc[i]; m.instanceMatrix.needsUpdate = true; });

      // the ship's rounds: tracers; theirs: hot points
      for (const s of g.shots) {
        const z = zOf(s.a, s.va);
        const c = s.k >= 2 ? [1, 0.55, 0.3] : [1, 0.35, 0.22];
        lines.add(s.x, s.y, z, s.x, s.y, z + 7, c[0] * 1.4, c[1] * 1.4, c[2] * 1.4, 0);
      }
      for (const b of g.eb) {
        const z = d - (b.a - b.va * DT * k), x = b.x - b.vx * DT * k, y = b.y - b.vy * DT * k;
        const c = b.k === 1 ? HUE.blue : b.k === 2 ? HUE.violet : [1, 0.72, 0.35];
        rounds.add(x, y, z, c[0], c[1], c[2], b.k ? 1.5 : 1.1);
        rounds.add(x, y, z, 1, 1, 1, 0.45);
      }
      // missiles and their trails
      for (const m of g.mis) {
        const z = d - m.a;
        glow.add(m.x, m.y, z, 1, 0.85, 0.6, 1.1);
        const tr = m.trail;
        for (let i = 3; i < tr.length; i += 3) {
          const f = i / tr.length;
          lines.add(tr[i - 3], tr[i - 2], d - tr[i - 1], tr[i], tr[i + 1], d - tr[i + 2], 0.5 * f, 0.5 * f, 0.55 * f);
        }
        if (tr.length >= 3) lines.add(tr[tr.length - 3], tr[tr.length - 2], d - tr[tr.length - 1], m.x, m.y, z, 0.5, 0.5, 0.55);
      }
      // salvage drones
      for (const dr of g.drones) glow.add(dr.x, dr.y, d - dr.a, 0.5, 1, 0.9, 0.5);
      // the ping's trails: where things were, fixed in space
      const trails = g.ping > 0 ? 1 : g.pingFade / 120;
      if (trails > 0) for (const f of g.foes) {
        if (f.t === "rock" || f.t === "wall") continue;
        for (let i = 0; i < f.hist.length; i += 3) {
          const k2 = (i / f.hist.length) * trails;
          glow.add(f.hist[i], f.hist[i + 1], d - f.hist[i + 2], 0.55 * k2, 0.95 * k2, 0.85 * k2, 0.7);
        }
      }
      // explosions, sparks, the railgun's line, the barrier breaking
      for (const x of g.fx) {
        const z = d - x.a, age = (x.t + L.alpha) / 120;
        if (x.k === "boom") {
          const r = rng(Math.round(x.a * 7 + x.x * 13 + x.y * 17));
          const n = Math.min(40, 12 + x.s * 8), life = 0.75 + x.s * 0.08;
          const f = Math.max(0, 1 - age / life);
          glow.add(x.x, x.y, z, 1.6 * f, 1.1 * f * f, 0.6 * f * f * f, x.s * 4 * (0.4 + age * 2) * f);
          for (let i = 0; i < n; i++) {
            const u = r() * 2 - 1, th = r() * 6.283, s = Math.sqrt(1 - u * u), sp = (6 + r() * 18) * Math.sqrt(x.s);
            const dd = sp * (1 - Math.exp(-age * 3));
            glow.add(x.x + Math.cos(th) * s * dd, x.y + Math.sin(th) * s * dd, z + u * dd, 1.2 * f, 0.6 * f * f, 0.25 * f, 0.9);
          }
        } else if (x.k === "spark") {
          const f = 1 - x.t / 20;
          glow.add(x.x, x.y, z, 1.4 * f, 0.9 * f, 0.5 * f, 1.4);
        } else if (x.k === "rail") {
          const f = 1 - x.t / 24;
          const c = g.pol === 1 ? HUE.blue : HUE.violet;
          lines.add(x.x, x.y, z, x.x2!, x.y2!, d - x.a2!, (c[0] + 1) * f, (c[1] + 1) * f, (c[2] + 1) * f, 0.6);
          glow.add(x.x2!, x.y2!, d - x.a2!, c[0] * 2 * f, c[1] * 2 * f, c[2] * 2 * f, 3 + x.s * 0.1);
        } else if (x.k === "shatter") {
          const r = rng(77), f = Math.max(0, 1 - age / 1);
          for (let i = 0; i < 160; i++) {
            const px = (r() * 2 - 1) * 95, py = 12 + (r() * 2 - 1) * 55, sp = 10 + r() * 30;
            glow.add(px + Math.sign(px) * sp * age, py + Math.sign(py - 12) * sp * age * 0.5, z - r() * 30 * age, 0.4 * f, 0.6 * f, 1.2 * f, 1.2);
          }
        }
      }
      glow.done(); rounds.done(); lines.done();
    },
  };
}
