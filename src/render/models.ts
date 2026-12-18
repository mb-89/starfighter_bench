// models.ts — every ship in the game, built from code. No asset files.
// Convention: noses point toward -z (the way you fly). The Archon and its pods
// are the exception: they are built already facing you (+z).
import * as THREE from "three";
import { part, merge, mirrorX, slab, edgeAt, loft, hexSection, tubeZ, rock, hexa, type RGB, type Edge } from "./geo.ts";
import { hullMaterial, glowMaterial, additive, U } from "./shared.ts";

// ── paint ──
const WHITE: RGB = [0.6, 0.64, 0.7];
const MID: RGB = [0.26, 0.29, 0.34];
const DARK: RGB = [0.05, 0.06, 0.085];
const ACCENT: RGB = [1.0, 0.3, 0.03];

const E_HULL: RGB = [0.44, 0.12, 0.13];
const E_PLATE: RGB = [0.52, 0.48, 0.52];
const E_DARK: RGB = [0.075, 0.065, 0.09];
const E_TRIM: RGB = [0.95, 0.5, 0.1];

export const GLOW = {
  engine: [0.5, 2.2, 4.2] as RGB,
  enemy: [4.2, 0.35, 0.9] as RGB,
  enemyHot: [4.5, 1.3, 0.25] as RGB,
  gate: [0.5, 2.6, 4.0] as RGB,
  ring: [3.6, 2.0, 0.35] as RGB,
};

// ── exhaust flame: an additive cone with a white-hot root ──
const FLAME_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const FLAME_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uPower; uniform float uTime;
varying vec2 vUv;
void main() {
  float t = vUv.y;
  float flick = 0.86 + 0.14 * sin(uTime * 71.0 + t * 23.0) * sin(uTime * 37.0);
  float a = pow(1.0 - t, 2.2) * flick;
  vec3 c = mix(uColor, vec3(1.3), pow(1.0 - t, 7.0)) * a * (0.55 + uPower * 0.9);
  gl_FragColor = vec4(c, 1.0);
}`;

export function flameMaterial(col: RGB): THREE.ShaderMaterial {
  return additive(new THREE.ShaderMaterial({
    vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(col[0], col[1], col[2]) }, uPower: { value: 0 }, uTime: U.uTime },
  })) as THREE.ShaderMaterial;
}

function flameGeo(r: number, len: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.02, r, len, 10, 4, true);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, len / 2);
  return g;
}

function disc(r: number, z: number, faceBack: boolean, seg = 12): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, seg);
  if (!faceBack) g.rotateY(Math.PI);
  g.translate(0, 0, z);
  return g;
}

// ─────────────────────────────────────────────────────────────────────────────
// KESTREL — the player's ship
// ─────────────────────────────────────────────────────────────────────────────
export interface PlayerModel {
  root: THREE.Group;
  body: THREE.Group;
  barrels: THREE.Mesh;
  flames: THREE.Mesh[];
  flameMat: THREE.ShaderMaterial;
  hull: THREE.ShaderMaterial;
  glass: THREE.ShaderMaterial;
  nozzle: THREE.MeshBasicMaterial;
}

export function buildPlayer(): PlayerModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const P: THREE.BufferGeometry[] = [];

  // fuselage
  P.push(part(loft([
    { z: -3.9, pts: hexSection(0.05, 0.03, 0.05) },
    { z: -2.6, pts: hexSection(0.28, 0.2, 0.2) },
    { z: -1.2, pts: hexSection(0.52, 0.42, 0.3) },
    { z: 0.2, pts: hexSection(0.7, 0.52, 0.36) },
    { z: 1.6, pts: hexSection(0.72, 0.44, 0.36) },
    { z: 2.5, pts: hexSection(0.5, 0.3, 0.26) },
  ]), WHITE));
  // nose cap + spine
  P.push(part(loft([
    { z: -3.92, pts: hexSection(0.055, 0.035, 0.055) },
    { z: -3.2, pts: hexSection(0.2, 0.14, 0.15) },
  ]), ACCENT));
  P.push(part(new THREE.BoxGeometry(0.26, 0.1, 2.3), DARK, { p: [0, 0.5, 1.15] }));
  // intakes
  for (const s of [-1, 1]) {
    P.push(part(hexa([
      [s * 0.62, -0.22, -0.9], [s * 0.62, 0.32, -0.9], [s * 1.02, 0.22, -0.55], [s * 1.02, -0.16, -0.55],
      [s * 0.62, -0.26, 0.6], [s * 0.62, 0.36, 0.6], [s * 1.02, 0.3, 0.6], [s * 1.02, -0.22, 0.6],
    ]), DARK));
  }

  // wings: drooped delta, orange outer panels, canted winglets
  const wRoot: Edge = { x: 0.6, y: -0.02, z0: -0.5, z1: 2.0, t: 0.2 };
  const wTip: Edge = { x: 3.8, y: -0.5, z0: 1.25, z1: 2.25, t: 0.06 };
  const wMid = edgeAt(wRoot, wTip, 0.74);
  const wing = [
    part(slab(wRoot, wMid), WHITE),
    part(slab(wMid, wTip), ACCENT),
    part(slab({ x: 3.8, y: -0.5, z0: 1.3, z1: 2.25, t: 0.07 }, { x: 4.08, y: 0.62, z0: 1.95, z1: 2.6, t: 0.04 }, "x"), DARK),
    // canard
    part(slab({ x: 0.35, y: 0.05, z0: -2.3, z1: -1.5, t: 0.08 }, { x: 1.5, y: -0.03, z0: -1.75, z1: -1.45, t: 0.03 }), MID),
    // tail fin
    part(slab({ x: 0.52, y: 0.3, z0: 1.0, z1: 2.4, t: 0.1 }, { x: 1.08, y: 1.5, z0: 2.1, z1: 2.75, t: 0.04 }, "x"), WHITE),
    part(slab({ x: 0.98, y: 1.3, z0: 1.92, z1: 2.7, t: 0.05 }, { x: 1.1, y: 1.56, z0: 2.16, z1: 2.78, t: 0.04 }, "x"), ACCENT),
    // engine nacelle + rings
    part(tubeZ(0.46, 0.4, 2.6, 8), MID, { p: [1.15, 0.08, 1.35] }),
    part(tubeZ(0.43, 0.43, 0.16, 8), DARK, { p: [1.15, 0.08, 0.02] }),
    part(tubeZ(0.37, 0.47, 0.36, 8), DARK, { p: [1.15, 0.08, 2.8] }),
    // rocket pod
    part(tubeZ(0.17, 0.17, 1.2, 6), DARK, { p: [2.1, -0.44, 1.15] }),
  ];
  for (const g of wing) { P.push(g); P.push(mirrorX(g)); }
  // gatling housing
  P.push(part(tubeZ(0.17, 0.13, 1.1, 6), DARK, { p: [0, -0.34, -2.05] }));

  const hull = hullMaterial({ gloss: 0.7, panel: 1.1, fogNear: 9000, fogFar: 9999 });
  body.add(new THREE.Mesh(merge(P), hull));

  const glass = hullMaterial({ gloss: 2.4, fogNear: 9000, fogFar: 9999 });
  const canopy = new THREE.Mesh(part(new THREE.IcosahedronGeometry(1, 1), [0.015, 0.03, 0.05], { s: [0.33, 0.3, 1.15], p: [0, 0.5, -0.95] }), glass);
  body.add(canopy);

  // rotary barrels
  const bp: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    bp.push(part(tubeZ(0.04, 0.04, 1.5, 5), MID, { p: [Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0] }));
  }
  bp.push(part(tubeZ(0.14, 0.14, 0.08, 6), DARK, { p: [0, 0, -0.5] }));
  const barrels = new THREE.Mesh(merge(bp), hull);
  barrels.position.set(0, -0.34, -3.0);
  body.add(barrels);

  // engine glow + flames
  const nozzle = glowMaterial(...GLOW.engine);
  const flameMat = flameMaterial(GLOW.engine);
  const flames: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const n = new THREE.Mesh(disc(0.34, 2.96, true), nozzle);
    n.position.set(s * 1.15, 0.08, 0);
    body.add(n);
    const f = new THREE.Mesh(flameGeo(0.33, 2.4), flameMat);
    f.position.set(s * 1.15, 0.08, 2.95);
    body.add(f);
    flames.push(f);
  }
  // nav lights: port red, starboard green
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), glowMaterial(4, 0.2, 0.2));
  navL.position.set(-4.08, 0.64, 2.3);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), glowMaterial(0.2, 4, 0.5));
  navR.position.set(4.08, 0.64, 2.3);
  body.add(navL, navR);

  return { root, body, barrels, flames, flameMat, hull, glass, nozzle };
}

// ─────────────────────────────────────────────────────────────────────────────
// ENEMIES — geometry is built once and shared; each spawn gets its own material
// so hit flashes are per-ship.
// ─────────────────────────────────────────────────────────────────────────────
export interface EnemyGeo {
  hull: THREE.BufferGeometry;
  glow?: THREE.BufferGeometry; // unlit HDR bits (eyes, engines)
  glowCol: RGB;
  panel: number;
  gloss: number;
}

function droneGeo(): EnemyGeo {
  // You mostly meet these nose-on, so the silhouette is built for that view:
  // three twisted vanes around a fat dart, lit at the nose and at each tip.
  const P: THREE.BufferGeometry[] = [];
  const G: THREE.BufferGeometry[] = [];
  P.push(part(new THREE.OctahedronGeometry(1, 0), E_HULL, { s: [1.0, 0.86, 2.4] }));
  P.push(part(new THREE.OctahedronGeometry(1, 0), E_PLATE, { s: [0.62, 0.5, 1.2], p: [0, 0.42, 0.2] }));
  P.push(part(tubeZ(0.5, 0.42, 0.7, 6), E_DARK, { p: [0, 0, 1.75] }));
  const vane = slab({ x: 0.45, y: 0, z0: -0.7, z1: 1.3, t: 0.36 }, { x: 3.0, y: 0, z0: 0.5, z1: 1.9, t: 0.14 });
  const tip = slab({ x: 2.35, y: 0.02, z0: 0.3, z1: 1.8, t: 0.2 }, { x: 3.1, y: 0.02, z0: 0.45, z1: 1.95, t: 0.16 });
  for (const a of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) {
    // twist about the vane's own axis first, then swing it round the hull
    P.push(part(part(vane, E_HULL, { r: [0.85, 0, 0] }), E_HULL, { r: [0, 0, a] }));
    P.push(part(part(tip, E_TRIM, { r: [0.85, 0, 0] }), E_TRIM, { r: [0, 0, a] }));
    G.push(part(new THREE.IcosahedronGeometry(0.2, 0), [1, 1, 1], { p: [Math.cos(a) * 3.12, Math.sin(a) * 3.12, 0.4] }));
  }
  G.push(part(new THREE.IcosahedronGeometry(0.42, 0), [1, 1, 1], { p: [0, 0, -2.15] }));
  G.push(part(disc(0.4, 2.12, true, 6), [1, 1, 1]));
  return { hull: merge(P), glow: merge(G), glowCol: GLOW.enemy, panel: 0, gloss: 0.5 };
}

function interceptorGeo(): EnemyGeo {
  const P: THREE.BufferGeometry[] = [];
  P.push(part(loft([
    { z: -4.0, pts: hexSection(0.04, 0.03, 0.04) },
    { z: -1.6, pts: hexSection(0.56, 0.4, 0.36) },
    { z: 0.8, pts: hexSection(0.8, 0.58, 0.5) },
    { z: 2.6, pts: hexSection(0.5, 0.36, 0.32) },
  ]), E_HULL));
  const wing = [
    // forward-swept gull wings: the tips lead the nose and ride high
    part(slab({ x: 0.5, y: -0.1, z0: 0.2, z1: 2.4, t: 0.34 }, { x: 3.7, y: 1.25, z0: -1.7, z1: -0.7, t: 0.14 }), E_PLATE),
    part(tubeZ(0.11, 0.11, 2.1, 5), E_DARK, { p: [3.7, 1.25, -2.3] }),
    part(slab({ x: 2.9, y: 0.95, z0: -1.1, z1: -0.2, t: 0.2 }, { x: 3.72, y: 1.27, z0: -1.72, z1: -0.7, t: 0.16 }), E_TRIM),
    part(tubeZ(0.36, 0.3, 1.7, 6), E_DARK, { p: [0.85, 0.05, 2.0] }),
    // ventral blades, canted out
    part(slab({ x: 0.5, y: -0.2, z0: 0.8, z1: 2.3, t: 0.2 }, { x: 1.9, y: -1.7, z0: 1.7, z1: 2.5, t: 0.08 }), E_HULL),
  ];
  for (const g of wing) { P.push(g); P.push(mirrorX(g)); }
  P.push(part(slab({ x: 0, y: -0.3, z0: 1.0, z1: 2.4, t: 0.12 }, { x: 0, y: -1.6, z0: 2.0, z1: 2.6, t: 0.04 }, "x"), E_PLATE));
  P.push(part(slab({ x: 0, y: 0.3, z0: 1.2, z1: 2.4, t: 0.12 }, { x: 0, y: 1.2, z0: 2.1, z1: 2.6, t: 0.04 }, "x"), E_PLATE));
  const G = [
    part(new THREE.BoxGeometry(0.6, 0.16, 1.1), [1, 1, 1], { p: [0, 0.52, -1.1], r: [0.16, 0, 0] }),
    part(disc(0.28, 2.86, true, 6), [1, 1, 1], { p: [0.85, 0.05, 0] }),
    part(disc(0.28, 2.86, true, 6), [1, 1, 1], { p: [-0.85, 0.05, 0] }),
    part(new THREE.IcosahedronGeometry(0.17, 0), [1, 1, 1], { p: [3.7, 1.25, -3.4] }),
    part(new THREE.IcosahedronGeometry(0.17, 0), [1, 1, 1], { p: [-3.7, 1.25, -3.4] }),
  ];
  return { hull: merge(P), glow: merge(G), glowCol: GLOW.enemy, panel: 0, gloss: 0.7 };
}

function gunshipGeo(): EnemyGeo {
  const P: THREE.BufferGeometry[] = [];
  P.push(part(loft([
    { z: -4.8, pts: hexSection(1.0, 0.7, 0.9) },
    { z: -2.6, pts: hexSection(2.2, 1.5, 1.4) },
    { z: 2.0, pts: hexSection(2.5, 1.6, 1.5) },
    { z: 4.4, pts: hexSection(1.6, 1.1, 1.0) },
  ]), E_HULL));
  P.push(part(new THREE.BoxGeometry(2.6, 0.35, 4.4), E_PLATE, { p: [0, 1.62, 0.2] }));
  P.push(part(new THREE.IcosahedronGeometry(1, 0), E_PLATE, { s: [0.95, 0.6, 1.3], p: [0, 1.95, -1.7] }));
  P.push(part(new THREE.BoxGeometry(1.8, 0.7, 3.6), E_DARK, { p: [0, -1.6, 0.4] }));
  const side = [
    part(new THREE.BoxGeometry(1.7, 0.45, 2.2), E_DARK, { p: [2.9, 0, 0.3] }),
    part(loft([
      { z: -2.6, pts: hexSection(0.6, 0.55, 0.55) },
      { z: -1.2, pts: hexSection(0.95, 0.8, 0.8) },
      { z: 2.2, pts: hexSection(0.95, 0.8, 0.8) },
      { z: 3.0, pts: hexSection(0.6, 0.5, 0.5) },
    ]), E_PLATE, { p: [4.0, 0, 0] }),
    part(tubeZ(0.3, 0.3, 3.4, 6), E_DARK, { p: [4.0, 0.15, -4.0] }),
    part(tubeZ(0.42, 0.42, 0.5, 6), E_TRIM, { p: [4.0, 0.15, -5.5] }),
    part(slab({ x: 4.0, y: 0.7, z0: 0.6, z1: 2.8, t: 0.14 }, { x: 4.6, y: 2.3, z0: 2.0, z1: 3.1, t: 0.05 }, "x"), E_PLATE),
  ];
  for (const g of side) { P.push(g); P.push(mirrorX(g)); }
  const G: THREE.BufferGeometry[] = [part(new THREE.BoxGeometry(1.2, 0.14, 0.5), [1, 1, 1], { p: [0, 2.0, -2.75], r: [0.4, 0, 0] })];
  for (const [x, y] of [[-1.1, 0.5], [1.1, 0.5], [-1.1, -0.45], [1.1, -0.45]]) G.push(part(disc(0.42, 4.44, true, 6), [1, 1, 1], { p: [x, y, 0] }));
  for (const s of [-1, 1]) G.push(part(disc(0.26, -5.78, false, 6), [1, 1, 1], { p: [s * 4.0, 0.15, 0] }));
  return { hull: merge(P), glow: merge(G), glowCol: GLOW.enemyHot, panel: 0.55, gloss: 0.5 };
}

function mineGeo(): EnemyGeo {
  const P: THREE.BufferGeometry[] = [];
  const G: THREE.BufferGeometry[] = [];
  P.push(part(new THREE.IcosahedronGeometry(1.35, 0), E_HULL));
  const ico = new THREE.IcosahedronGeometry(1, 0).getAttribute("position");
  const seen: string[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < ico.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(ico, i).normalize();
    const key = v.toArray().map((n) => n.toFixed(2)).join(",");
    if (seen.includes(key)) continue;
    seen.push(key);
    const q = new THREE.Quaternion().setFromUnitVectors(up, v);
    const e = new THREE.Euler().setFromQuaternion(q);
    P.push(part(new THREE.ConeGeometry(0.2, 1.25, 4), E_PLATE, { p: [0, 1.7, 0] }).applyQuaternion(q));
    G.push(part(new THREE.IcosahedronGeometry(0.13, 0), [1, 1, 1], { p: [v.x * 2.36, v.y * 2.36, v.z * 2.36] }));
    void e;
  }
  const hull = merge(P);
  hull.computeVertexNormals();
  return { hull, glow: merge(G), glowCol: [4.5, 0.5, 0.15], panel: 0, gloss: 0.4 };
}

function missileGeo(): EnemyGeo {
  const P: THREE.BufferGeometry[] = [];
  P.push(part(tubeZ(0.26, 0.26, 1.8, 6), E_PLATE));
  const nose = new THREE.ConeGeometry(0.26, 0.9, 6);
  nose.rotateX(-Math.PI / 2);
  P.push(part(nose, E_TRIM, { p: [0, 0, -1.35] }));
  for (let i = 0; i < 4; i++) {
    P.push(part(slab({ x: 0.2, y: 0, z0: 0.3, z1: 0.9, t: 0.05 }, { x: 0.75, y: 0, z0: 0.7, z1: 1.0, t: 0.02 }), E_DARK, { r: [0, 0, (i / 4) * Math.PI * 2 + 0.78] }));
  }
  return { hull: merge(P), glow: part(disc(0.22, 0.92, true, 6), [1, 1, 1]), glowCol: GLOW.enemyHot, panel: 0, gloss: 0.6 };
}

function podGeo(): EnemyGeo {
  // faces +z (toward you)
  const P: THREE.BufferGeometry[] = [];
  P.push(part(new THREE.IcosahedronGeometry(3.7, 0), E_PLATE, { s: [1, 1, 0.9] }));
  P.push(part(tubeZ(1.0, 1.25, 3.2, 8), E_DARK, { p: [0, 0, 3.6] }));
  P.push(part(tubeZ(1.3, 1.3, 0.5, 8), E_TRIM, { p: [0, 0, 5.2] }));
  for (let i = 0; i < 3; i++) {
    P.push(part(slab({ x: 2.6, y: 0, z0: -2.4, z1: 1.6, t: 0.5 }, { x: 5.6, y: 0, z0: -1.0, z1: 0.4, t: 0.12 }), E_HULL, { r: [0, 0, (i / 3) * Math.PI * 2 + 0.5] }));
  }
  const G = [part(disc(0.85, 5.5, true, 10), [1, 1, 1])];
  return { hull: merge(P), glow: merge(G), glowCol: GLOW.enemyHot, panel: 0.5, gloss: 0.6 };
}

let _geos: Record<string, EnemyGeo> | null = null;
let _rocks: THREE.BufferGeometry[] | null = null;

export function enemyGeo(kind: string): EnemyGeo {
  if (!_geos) {
    _geos = {
      drone: droneGeo(), interceptor: interceptorGeo(), gunship: gunshipGeo(),
      mine: mineGeo(), missile: missileGeo(), bossPod: podGeo(),
    };
  }
  return _geos[kind];
}

export function rockGeos(): THREE.BufferGeometry[] {
  if (!_rocks) _rocks = [rock(11, 1), rock(23, 1), rock(37, 1), rock(51, 2), rock(68, 1), rock(79, 2)];
  return _rocks;
}

// ─────────────────────────────────────────────────────────────────────────────
// THE ARCHON
// ─────────────────────────────────────────────────────────────────────────────
export interface BossModel {
  root: THREE.Group;
  ring: THREE.Group; // spins
  petals: THREE.Group[]; // armour over the eye
  eye: THREE.MeshBasicMaterial;
  trim: THREE.MeshBasicMaterial;
  hull: THREE.ShaderMaterial;
}

export function buildBoss(ringR: number, squash: number): BossModel {
  const root = new THREE.Group();
  const hull = hullMaterial({ gloss: 0.55, panel: 0.42, fill: 0.6, fogNear: 420, fogFar: 760 });
  const eye = glowMaterial(...GLOW.enemy);
  const trim = glowMaterial(1.6, 0.14, 0.4);

  const P: THREE.BufferGeometry[] = [];
  P.push(part(new THREE.IcosahedronGeometry(7.2, 1), E_HULL));
  const collar = new THREE.TorusGeometry(7.5, 1.0, 6, 14);
  P.push(part(collar, E_PLATE, { p: [0, 0, 1.2] }));
  P.push(part(new THREE.TorusGeometry(3.9, 0.5, 6, 20), E_PLATE, { p: [0, 0, 6.6] }));
  // dorsal + ventral towers, rear spines
  P.push(part(slab({ x: 0, y: 6, z0: -5, z1: 2, t: 1.6 }, { x: 0, y: 15, z0: -7, z1: -4.5, t: 0.4 }, "x"), E_PLATE));
  P.push(part(slab({ x: 0, y: -6, z0: -5, z1: 2, t: 1.6 }, { x: 0, y: -13, z0: -7, z1: -4.5, t: 0.4 }, "x"), E_PLATE));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const cone = new THREE.ConeGeometry(2.4, 30, 5);
    cone.rotateX(-Math.PI / 2); // tip toward -z (away from you)
    P.push(part(cone, E_DARK, { p: [Math.cos(a) * 5, Math.sin(a) * 5, -17] }));
  }
  root.add(new THREE.Mesh(merge(P), hull));

  const eyeMesh = new THREE.Mesh(disc(3.5, 7.0, true, 24), eye);
  root.add(eyeMesh);
  const pupil = new THREE.Mesh(part(new THREE.TorusGeometry(1.5, 0.28, 5, 18), E_DARK, { p: [0, 0, 7.15] }), hull);
  root.add(pupil);

  // armour petals: four wedges that fold out when the pods are gone
  const petals: THREE.Group[] = [];
  const petalGeo = part(hexa([
    [0, -4.3, -0.45], [0, 4.3, -0.45], [-6.0, 0.5, 0.7], [-6.0, -0.5, 0.7],
    [0, -4.3, 0.45], [0, 4.3, 0.45], [-6.0, 0.5, 1.6], [-6.0, -0.5, 1.6],
  ]), E_PLATE);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * 6.1, Math.sin(a) * 6.1, 6.9);
    holder.rotation.z = a;
    const pivot = new THREE.Group();
    pivot.add(new THREE.Mesh(petalGeo, hull));
    holder.add(pivot);
    root.add(holder);
    petals.push(pivot);
  }

  // the ring: squashed by its parent so it reads as a tilted hoop that turns
  const squashG = new THREE.Group();
  squashG.scale.set(1, squash, 1);
  const ring = new THREE.Group();
  squashG.add(ring);
  root.add(squashG);
  const R: THREE.BufferGeometry[] = [];
  R.push(part(new THREE.TorusGeometry(ringR, 1.35, 6, 56), E_PLATE, { p: [0, 0, -3] }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    R.push(part(new THREE.BoxGeometry(3.4, 3.6, 3.6), E_DARK, { r: [0, 0, a], p: [Math.cos(a) * ringR, Math.sin(a) * ringR, -3] }));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    R.push(part(new THREE.BoxGeometry(ringR - 8, 0.9, 0.9), E_DARK, { p: [(ringR + 7) / 2, 0, -3] }).rotateZ(a));
  }
  const ringGeo = merge(R);
  ringGeo.computeVertexNormals();
  ring.add(new THREE.Mesh(ringGeo, hull));
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.28, 4, 72).translate(0, 0, -1.5), trim));

  return { root, ring, petals, eye, trim, hull };
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIPGATE + rings + pickups
// ─────────────────────────────────────────────────────────────────────────────
const PORTAL_FRAG = /* glsl */ `
uniform float uTime; uniform float uPower; uniform vec3 uColor;
varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float swirl = n(vec2(a * 3.0 + r * 5.0 - uTime * 1.6, r * 7.0 - uTime * 2.4));
  swirl += 0.5 * n(vec2(a * 7.0 - r * 9.0 + uTime * 2.2, r * 15.0 - uTime * 4.0));
  float edge = smoothstep(1.0, 0.82, r);
  float rim = smoothstep(0.55, 1.0, r) * edge;
  float core = smoothstep(0.9, 0.0, r);
  vec3 c = uColor * (rim * (0.5 + swirl * 1.4) + core * swirl * 0.35) * uPower;
  c += vec3(1.4) * pow(swirl * rim, 3.0) * uPower;
  gl_FragColor = vec4(c, 1.0);
}`;

export interface GateModel { root: THREE.Group; portal: THREE.ShaderMaterial; glow: THREE.MeshBasicMaterial; }

export function buildGate(): GateModel {
  const root = new THREE.Group();
  const hull = hullMaterial({ gloss: 0.5, panel: 0.16, fogNear: 500, fogFar: 900 });
  const P: THREE.BufferGeometry[] = [];
  const R = 46;
  const torus = new THREE.TorusGeometry(R, 3.2, 6, 8);
  torus.rotateZ(Math.PI / 8);
  P.push(part(torus, MID));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    P.push(part(new THREE.BoxGeometry(9, 11, 12), DARK, { r: [0, 0, a], p: [Math.cos(a) * (R + 1.5), Math.sin(a) * (R + 1.5), 0] }));
    P.push(part(new THREE.BoxGeometry(14, 2.2, 3), MID, { r: [0, 0, a], p: [Math.cos(a) * (R + 9), Math.sin(a) * (R + 9), 0] }));
  }
  root.add(new THREE.Mesh(merge(P), hull));
  const glow = glowMaterial(...GLOW.gate);
  const G: THREE.BufferGeometry[] = [new THREE.TorusGeometry(R - 3.6, 0.45, 4, 72)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const b = new THREE.BoxGeometry(1.0, 6, 0.8);
    b.rotateZ(a); b.translate(Math.cos(a) * (R - 3.4), Math.sin(a) * (R - 3.4), 6.2);
    G.push(b);
  }
  for (const g of G) { g.deleteAttribute("uv"); g.deleteAttribute("normal"); }
  root.add(new THREE.Mesh(merge(G.map((g) => (g.index ? g.toNonIndexed() : g))), glow));
  const portal = additive(new THREE.ShaderMaterial({
    vertexShader: FLAME_VERT, fragmentShader: PORTAL_FRAG, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uPower: { value: 1 }, uColor: { value: new THREE.Color(0.25, 1.1, 2.2) } },
  })) as THREE.ShaderMaterial;
  const pm = new THREE.Mesh(new THREE.CircleGeometry(R - 3, 48), portal);
  root.add(pm);
  return { root, portal, glow };
}

export function slipRingGeo(): THREE.BufferGeometry {
  const a = new THREE.TorusGeometry(7.2, 0.3, 5, 40);
  const b = new THREE.TorusGeometry(8.3, 0.07, 4, 40);
  for (const g of [a, b]) { g.deleteAttribute("uv"); g.deleteAttribute("normal"); }
  return merge([a.toNonIndexed(), b.toNonIndexed()]);
}

export function repairGeo(): THREE.BufferGeometry {
  const a = new THREE.BoxGeometry(1.7, 0.5, 0.5), b = new THREE.BoxGeometry(0.5, 1.7, 0.5);
  for (const g of [a, b]) { g.deleteAttribute("uv"); g.deleteAttribute("normal"); }
  return merge([a.toNonIndexed(), b.toNonIndexed()]);
}

export function ammoGeo(): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(0.8, 0);
  g.scale(0.6, 0.6, 1.5);
  return g;
}

export function debrisGeo(): THREE.BufferGeometry {
  return part(new THREE.TetrahedronGeometry(1, 0), [0.22, 0.2, 0.26]);
}
