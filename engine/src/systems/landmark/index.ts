// landmark — the big thing you fly toward: the carrier, generated from its numbers in the
// level data (length, width, height, deck, arch) and a seed. Drawn in its own pass with a
// far camera (it is many kilometres away at the start). Its drives burn blue-white, so you
// see it from the drop; the level brings you over its deck and through the arch.

import * as THREE from "three";
import { merge } from "../actors/index.ts";
import type { View } from "../../render/view.ts";
import { rng } from "../../core/math.ts";
import { SUN_DIR } from "../sky/index.ts";
import { LEVEL, landmarkPath, type Landmark } from "../../sim/level/index.ts";

export interface Landmarks { scene: THREE.Scene; update(v: View): void }

const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

function carrier(l: Landmark) {
  const r = rng(l.seed);
  const L = l.length, W = l.width, H = l.height, top = l.deck, bot = l.deck - H;
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => parts.push(flat(new THREE.BoxGeometry(w, h, d).translate(x, y, z)));
  // main hull: stern at z = 0, bow at z = −L; a long body with a chamfered keel
  const body = new THREE.Shape();
  body.moveTo(-W / 2, top); body.lineTo(W / 2, top); body.lineTo(W / 2, top - H * 0.55);
  body.lineTo(W * 0.3, bot); body.lineTo(-W * 0.3, bot); body.lineTo(-W / 2, top - H * 0.55); body.closePath();
  parts.push(flat(new THREE.ExtrudeGeometry(body, { depth: L * 0.82, bevelEnabled: false }).translate(0, 0, -L * 0.82)));
  // the bow: a wedge
  const bow = new THREE.BufferGeometry();
  const z0 = -L * 0.82, z1 = -L;
  const vtx = [
    [-W / 2, top, z0], [W / 2, top, z0], [W * 0.3, bot, z0], [-W * 0.3, bot, z0],
    [-W * 0.12, top, z1], [W * 0.12, top, z1], [0, top - H * 0.6, z1],
  ];
  const tri = [[0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 6], [3, 0, 4], [3, 4, 6], [4, 5, 6]];
  bow.setAttribute("position", new THREE.Float32BufferAttribute(tri.flatMap((t) => t.flatMap((i) => vtx[i])), 3));
  bow.computeVertexNormals();
  parts.push(bow);
  // engine block at the stern
  for (const x of [-W * 0.3, 0, W * 0.3]) parts.push(flat(new THREE.CylinderGeometry(H * 0.22, H * 0.26, 80, 10).rotateX(Math.PI / 2).translate(x, top - H * 0.45, 30)));
  // side sponsons and the trench down the middle of the deck
  box(W * 0.12, H * 0.35, L * 0.6, W * 0.56, top - H * 0.3, -L * 0.45);
  box(W * 0.12, H * 0.35, L * 0.6, -W * 0.56, top - H * 0.3, -L * 0.45);
  box(W * 0.06, 6, L * 0.75, 0, top + 3, -L * 0.45);
  // deck plating and greebles, kept off the flight lane's middle
  for (let i = 0; i < 260; i++) {
    const z = -r() * L * 0.86, side = r() < 0.5 ? -1 : 1, x = side * (W * 0.12 + r() * W * 0.36);
    const w = 6 + r() * 30, d = 10 + r() * 60, h = 2 + r() * (r() < 0.15 ? 30 : 8);
    box(w, h, d, x, top + h / 2, z);
  }
  // a tall mast and fins near the stern: the silhouette you steer by
  box(30, 260, 120, 0, top + 130, -L * 0.18);
  box(W * 0.5, 16, 60, 0, top + 250, -L * 0.18);
  for (const sx of [-1, 1]) box(12, H * 0.8, 160, sx * W * 0.38, top + H * 0.3, -L * 0.06);
  // hull ribs along the sides
  for (let i = 0; i < 40; i++) {
    const z = -40 - i * (L * 0.8 / 40);
    box(W * 1.02, 8, 10, 0, top - H * 0.25, z);
  }
  // the bridge and the arch over the deck (the level flies you through it)
  const arch = l.arch;
  if (arch) {
    const za = -(arch.at - l.stern);
    const pw = 36, h = arch.top - top + 30;
    box(pw, h, arch.depth, -arch.halfWidth - pw / 2, top + h / 2, za);
    box(pw, h, arch.depth, arch.halfWidth + pw / 2, top + h / 2, za);
    box(arch.halfWidth * 2 + pw * 2, 34, arch.depth, 0, arch.top + 17, za);
    box(80, 90, 60, 0, arch.top + 34 + 45, za + 10); // the bridge on top
    box(140, 14, 40, 0, arch.top + 34 + 80, za + 10);
  }
  // each plate its own shade of worn grey, a few in the fleet's rust red and blue
  for (const p of parts) {
    const n = p.attributes.position.count, c = new Float32Array(n * 3);
    const k = 0.2 + r() * 0.22, tint = r();
    const rgb = tint < 0.08 ? [k * 1.25, k * 0.7, k * 0.55] : tint < 0.14 ? [k * 0.75, k * 0.85, k * 1.15] : [k, k * 1.02, k * 1.06];
    for (let i = 0; i < n; i++) c.set(rgb, i * 3);
    p.setAttribute("color", new THREE.BufferAttribute(c, 3));
  }
  const geo = merge(parts);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.65, flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  const g = new THREE.Group();
  g.add(mesh);

  // lights: running lights along the edges, windows on the bridge, the drives' glow
  const pos: number[] = [], col: number[] = [], size: number[] = [];
  const light = (x: number, y: number, z: number, c: [number, number, number], s: number) => { pos.push(x, y, z); col.push(...c); size.push(s); };
  for (let i = 0; i < 120; i++) {
    const z = -(i / 120) * L * 0.95;
    light(W / 2 + 2, top + 1, z, i % 6 === 0 ? [1, 0.25, 0.2] : [0.9, 0.85, 0.7], i % 6 === 0 ? 5 : 2.5);
    light(-W / 2 - 2, top + 1, z, i % 6 === 0 ? [0.25, 1, 0.4] : [0.9, 0.85, 0.7], i % 6 === 0 ? 5 : 2.5);
  }
  // rows of windows down both flanks: thousands of small lights are what make it read as huge
  for (const sx of [-1, 1]) for (let row = 0; row < 7; row++) {
    const y = top - 30 - row * (H * 0.5 / 7);
    for (let z = -60; z > -L * 0.8; z -= 14) if (r() < 0.55) light(sx * (W / 2 + 1), y, z, r() < 0.1 ? [0.6, 0.8, 1] : [1, 0.82, 0.55], 2.2);
  }
  // guide lights down the flight lane over the deck
  for (let z = -L * 0.05; z > -L * 0.95; z -= 45) for (const x of [-26, 26]) light(x, top + 7, z, [1, 0.62, 0.3], 3);
  for (let i = 0; i < 160; i++) light((r() * 2 - 1) * W * 0.45, top + 2 + r() * 6, -r() * L * 0.86, [1, 0.8, 0.55], 1.6);
  if (arch) {
    const za = -(arch.at - l.stern);
    for (let i = 0; i < 40; i++) light(-35 + (i % 20) * 3.7, arch.top + 70 + Math.floor(i / 20) * 12, za - 21, [0.8, 0.9, 1], 2);
    for (let i = 0; i < 12; i++) { light(-arch.halfWidth, arch.top - i * 9, za - arch.depth / 2 - 1, [0.4, 0.6, 1], 4); light(arch.halfWidth, arch.top - i * 9, za - arch.depth / 2 - 1, [0.4, 0.6, 1], 4); }
  }
  const drives: number[] = [];
  for (const x of [-W * 0.3, 0, W * 0.3]) { light(x, top - H * 0.45, 72, [0.25, 0.4, 0.9], H * 0.55); drives.push(pos.length / 3 - 1); light(x, top - H * 0.45, 76, [0.9, 0.95, 1.1], H * 0.2); }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  pg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  pg.setAttribute("size", new THREE.Float32BufferAttribute(size, 1));
  const pm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: 700 } },
    vertexShader: `attribute vec3 color; attribute float size; varying vec3 vC; uniform float uScale;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
        float px = size * uScale / -mv.z; vC *= clamp(px / 2.0, 0.9, 1.0) * 1.3;
        gl_PointSize = clamp(px, 2.0, 220.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 p = gl_PointCoord*2.0-1.0; float r = dot(p,p);
      if (r > 1.0) discard; gl_FragColor = vec4(vC * exp(-r*4.0), 1.0); }`,
  });
  const pts = new THREE.Points(pg, pm);
  pts.frustumCulled = false;
  g.add(pts);
  return g;
}

export function createLandmarks(): Landmarks {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.position.set(...SUN_DIR).multiplyScalar(50);
  const bounce = new THREE.DirectionalLight(0x4c7cff, 0.7);
  bounce.position.set(0.4, -1, -0.3);
  scene.add(sun, bounce, new THREE.AmbientLight(0x7080a0, 0.5));
  const items = LEVEL.landmarks.filter((l) => l.kind === "carrier").map((l) => ({ l, g: carrier(l) }));
  for (const it of items) scene.add(it.g);
  return {
    scene,
    update(v) {
      const L = v.level;
      scene.visible = (!!L || v.scene === "warpout") && v.cap.theta > 0.05;
      // during the drop (warp out) the carrier is already there, far ahead
      const d = L ? L.d : 0;
      for (const { l, g } of items) {
        const p = landmarkPath(l, d);
        g.position.set(p.x, p.y, d - l.stern);
        g.rotation.y = p.yaw; // far off it lies at an angle; it swings into line as the track bends to it
      }
    },
  };
}

/** The level ahead is visible during the drop, too: the renderer asks for it then. */
export const hasLandmarks = LEVEL.landmarks.length > 0;
