// models.ts — every mesh in the game, built from code (no asset files).
//
// The player flies the HALCYON: a white/ember interceptor with forward-swept
// wings and wingtip engine pods. The enemy is the Shard swarm — dark crystal
// bodies outlined in hot neon edges, which the bloom pass turns into glow.
import * as THREE from "three";

export const COLORS = {
  hull: 0xc9ced8,
  accent: 0xff6a2a,
  dark: 0x1d2330,
  canopy: 0x0c1c2c,
  engine: new THREE.Color(1.0, 0.45, 0.2).multiplyScalar(1.5),
  shard: 0x150a22,
  shardEdge: new THREE.Color(1.0, 0.18, 0.62).multiplyScalar(3.2),
  lancerEdge: new THREE.Color(1.0, 0.42, 0.12).multiplyScalar(3.4),
  gunshipEdge: new THREE.Color(0.75, 0.25, 1.0).multiplyScalar(3.4),
  mineEdge: new THREE.Color(1.0, 0.15, 0.15).multiplyScalar(4),
  bossEdge: new THREE.Color(0.95, 0.25, 1.0).multiplyScalar(3.4),
  ice: 0x9fd6ff,
};

function flat(color: number, metal = 0.5, rough = 0.35, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, flatShading: true, ...extra });
}
function glow(color: THREE.Color | number, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, blending: opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false,
  });
}
function edgeLines(geo: THREE.BufferGeometry, color: THREE.Color, threshold = 20) {
  const m = new THREE.LineBasicMaterial({ color, toneMapped: false });
  return new THREE.LineSegments(new THREE.EdgesGeometry(geo, threshold), m);
}

// ── the HALCYON ─────────────────────────────────────────────────────────────
export interface ShipRig {
  group: THREE.Group; // positioned/rotated by the renderer
  body: THREE.Group; // inner, for hit-flicker
  flames: THREE.Mesh[];
  tipL: THREE.Object3D;
  tipR: THREE.Object3D;
  gunL: THREE.Object3D;
  gunR: THREE.Object3D;
  shieldBubble: THREE.Mesh;
}

export function buildShip(): ShipRig {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const hull = flat(COLORS.hull, 0.55, 0.3);
  const accent = flat(COLORS.accent, 0.3, 0.45);
  const dark = flat(COLORS.dark, 0.6, 0.5);

  // fuselage: a hexagonal lathe, nose at -z
  const prof = [
    [0.0, -3.6], [0.32, -3.2], [0.62, -2.2], [0.86, -0.8], [0.95, 0.6], [0.85, 1.7], [0.6, 2.25], [0.0, 2.3],
  ].map(([r, z]) => new THREE.Vector2(r, -z));
  const fus = new THREE.LatheGeometry(prof, 6);
  fus.rotateX(-Math.PI / 2);
  fus.rotateZ(Math.PI / 6);
  fus.scale(1, 0.72, 1);
  body.add(new THREE.Mesh(fus, hull));

  // canopy
  const can = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: COLORS.canopy, metalness: 0.9, roughness: 0.08, emissive: 0x0a3550, emissiveIntensity: 0.8 }),
  );
  can.scale.set(0.8, 0.75, 2.3);
  can.position.set(0, 0.42, -0.9);
  body.add(can);

  // dorsal spine stripe
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 3.2), accent);
  spine.position.set(0, 0.62, 0.7);
  body.add(spine);

  // forward-swept wings (extruded planform), mirrored
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.6, 0.9);
  wingShape.lineTo(4.6, -0.4); // swept FORWARD toward the tip
  wingShape.lineTo(4.9, 0.25);
  wingShape.lineTo(4.4, 1.0);
  wingShape.lineTo(0.7, 2.0);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.06, bevelSegments: 1 });
  wingGeo.rotateX(Math.PI / 2); // lay flat: shape y → z
  wingGeo.translate(0, 0.05, 0);
  const stripeShape = new THREE.Shape();
  stripeShape.moveTo(2.4, 0.42); stripeShape.lineTo(3.4, -0.02); stripeShape.lineTo(3.6, 0.35); stripeShape.lineTo(2.6, 0.85); stripeShape.closePath();
  const stripeGeo = new THREE.ShapeGeometry(stripeShape);
  stripeGeo.rotateX(Math.PI / 2);
  stripeGeo.translate(0, 0.14, 0);

  const mk = (side: 1 | -1) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(wingGeo, hull));
    const st = new THREE.Mesh(stripeGeo, new THREE.MeshStandardMaterial({ color: COLORS.accent, side: THREE.DoubleSide, roughness: 0.5 }));
    g.add(st);
    // engine pod at ~70% span
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 2.6, 8), dark);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(3.0, -0.05, 1.3);
    g.add(pod);
    const intake = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.09, 6, 12), accent);
    intake.position.set(3.0, -0.05, 0.0);
    g.add(intake);
    // vertical tip fin, canted outward
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 1.1), accent);
    fin.geometry.translate(0, 0.5, 0);
    fin.position.set(4.6, 0.1, 0.5);
    fin.rotation.z = -0.35;
    fin.rotation.x = 0.35;
    g.add(fin);
    // gun barrel under the wing root
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.8, 5), dark);
    gun.rotation.x = Math.PI / 2;
    gun.position.set(1.4, -0.16, -0.6);
    g.add(gun);
    // engine flame
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.2, 10, 1, true), glow(COLORS.engine, 0.9));
    flame.geometry.translate(0, -1.1, 0);
    flame.rotation.x = -Math.PI / 2; // points +z (backwards)
    flame.position.set(3.0, -0.05, 2.6);
    g.add(flame);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.34, 12), glow(new THREE.Color(1, 0.75, 0.5).multiplyScalar(2)));
    core.position.set(3.0, -0.05, 2.62);
    g.add(core);
    const tip = new THREE.Object3D(); tip.position.set(4.75, 0.15, 0.8); g.add(tip);
    const muzzle = new THREE.Object3D(); muzzle.position.set(1.4, -0.16, -1.5); g.add(muzzle);
    if (side < 0) g.scale.x = -1;
    body.add(g);
    return { flame, tip, muzzle };
  };
  const L = mk(-1), R = mk(1);

  // central engine
  const cflame = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 12, 1, true), glow(COLORS.engine, 0.9));
  cflame.geometry.translate(0, -1.5, 0);
  cflame.rotation.x = -Math.PI / 2;
  cflame.position.set(0, 0, 2.3);
  body.add(cflame);

  // fix mirrored winding on the left side
  body.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      const m = (o as THREE.Mesh).material as THREE.Material;
      m.side = THREE.DoubleSide;
    }
  });

  const shieldBubble = new THREE.Mesh(
    new THREE.IcosahedronGeometry(5.2, 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.8, 1.0).multiplyScalar(1.6), transparent: true, opacity: 0, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  shieldBubble.scale.set(1.1, 0.55, 0.9);
  group.add(shieldBubble);

  return { group, body, flames: [L.flame, R.flame, cflame], tipL: L.tip, tipR: R.tip, gunL: L.muzzle, gunR: R.muzzle, shieldBubble };
}

// ── Shard swarm ─────────────────────────────────────────────────────────────
export interface EnemyVisual {
  root: THREE.Group;
  spinner: THREE.Object3D;
  edgeMats: THREE.LineBasicMaterial[];
  baseEdge: THREE.Color;
  core?: THREE.Mesh;
}

const shardBody = flat(COLORS.shard, 0.3, 0.25, { emissive: 0x12001a });

export function buildEnemy(kind: string): EnemyVisual {
  const root = new THREE.Group();
  const spinner = new THREE.Group();
  root.add(spinner);
  const edgeMats: THREE.LineBasicMaterial[] = [];
  const addShape = (geo: THREE.BufferGeometry, edge: THREE.Color, parent: THREE.Object3D = spinner) => {
    const m = new THREE.Mesh(geo, shardBody);
    const e = edgeLines(geo, edge.clone());
    edgeMats.push(e.material as THREE.LineBasicMaterial);
    m.add(e);
    parent.add(m);
    return m;
  };
  let baseEdge = COLORS.shardEdge;
  let core: THREE.Mesh | undefined;

  switch (kind) {
    case "drone": {
      const g = new THREE.OctahedronGeometry(1.6, 0); g.scale(1, 0.55, 1.9);
      addShape(g, baseEdge);
      for (const s of [-1, 1]) {
        const f = new THREE.TetrahedronGeometry(1.2, 0); f.scale(1.6, 0.25, 0.9); f.translate(s * 1.9, 0, 0.6);
        addShape(f, baseEdge);
      }
      core = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), glow(COLORS.shardEdge));
      spinner.add(core);
      break;
    }
    case "lancer": {
      baseEdge = COLORS.lancerEdge;
      const g = new THREE.ConeGeometry(0.9, 6, 4); g.rotateX(-Math.PI / 2);
      addShape(g, baseEdge);
      for (const s of [-1, 1]) {
        const b = new THREE.BoxGeometry(3.2, 0.12, 1.4); b.translate(s * 1.6, 0, 1.6); b.rotateY(s * 0.5);
        addShape(b, baseEdge);
      }
      core = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), glow(COLORS.lancerEdge));
      core.position.z = 2.2;
      spinner.add(core);
      break;
    }
    case "gunship": {
      baseEdge = COLORS.gunshipEdge;
      const g = new THREE.IcosahedronGeometry(3.2, 0); g.scale(1.3, 0.8, 1.1);
      addShape(g, baseEdge);
      const ring = new THREE.TorusGeometry(5, 0.35, 4, 6);
      const r = addShape(ring, baseEdge, root);
      r.userData.ring = true;
      for (const s of [-1, 1]) {
        const p = new THREE.OctahedronGeometry(1.4, 0); p.translate(s * 5, 0, 0);
        addShape(p, baseEdge, r);
      }
      core = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), glow(COLORS.gunshipEdge));
      spinner.add(core);
      break;
    }
    case "mine": {
      baseEdge = COLORS.mineEdge;
      addShape(new THREE.DodecahedronGeometry(1.5, 0), baseEdge);
      const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      for (const [x, y, z] of dirs) {
        // ConeGeometry points +y; rotate it to the spike's direction
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z));
        const cc = new THREE.ConeGeometry(0.35, 1.4, 4); cc.translate(0, 1.8, 0); cc.applyQuaternion(q);
        addShape(cc, baseEdge);
      }
      core = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), glow(COLORS.mineEdge));
      spinner.add(core);
      break;
    }
    case "bossNode": {
      baseEdge = COLORS.bossEdge;
      const g = new THREE.OctahedronGeometry(3.4, 0); g.scale(1, 1.5, 1);
      addShape(g, baseEdge);
      const g2 = new THREE.OctahedronGeometry(2.2, 0); g2.rotateY(Math.PI / 4); g2.scale(1.8, 0.4, 1.8);
      addShape(g2, baseEdge);
      core = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), glow(COLORS.bossEdge));
      spinner.add(core);
      break;
    }
  }
  return { root, spinner, edgeMats, baseEdge, core };
}

// ── THE WARDEN ──────────────────────────────────────────────────────────────
export interface BossVisual {
  root: THREE.Group;
  shell: THREE.Group; // closes over the core while shielded
  lattice: THREE.Group;
  halo: THREE.Group;
  core: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  edgeMats: THREE.LineBasicMaterial[];
  plates: THREE.Mesh[];
}

export function buildBoss(): BossVisual {
  const root = new THREE.Group();
  const edgeMats: THREE.LineBasicMaterial[] = [];
  const addShape = (geo: THREE.BufferGeometry, parent: THREE.Object3D, edge = COLORS.bossEdge) => {
    const m = new THREE.Mesh(geo, shardBody);
    const e = edgeLines(geo, edge.clone());
    edgeMats.push(e.material as THREE.LineBasicMaterial);
    m.add(e);
    parent.add(m);
    return m;
  };

  const coreMat = glow(new THREE.Color(1.0, 0.35, 0.85).multiplyScalar(4)) as THREE.MeshBasicMaterial;
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2, 1), coreMat);
  root.add(core);

  // armoured shell: 8 plates that peel away when the lattice breaks
  const shell = new THREE.Group();
  root.add(shell);
  const plates: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.CylinderGeometry(0, 4.6, 7.5, 3, 1);
    g.translate(0, 5.2, 0);
    const p = addShape(g, shell);
    const a = (i / 8) * Math.PI * 2;
    p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a), Math.sin(a), (i % 2 ? 0.5 : -0.5)).normalize());
    p.userData.dir = new THREE.Vector3(Math.cos(a), Math.sin(a), (i % 2 ? 0.5 : -0.5)).normalize();
    plates.push(p);
  }

  // outer lattice: a slowly counter-rotating wire icosahedron
  const lattice = new THREE.Group();
  const latGeo = new THREE.IcosahedronGeometry(13, 1);
  const lat = new THREE.LineSegments(new THREE.EdgesGeometry(latGeo, 1), new THREE.LineBasicMaterial({ color: new THREE.Color(0.6, 0.3, 1.0).multiplyScalar(1.6), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, toneMapped: false }));
  lattice.add(lat);
  root.add(lattice);

  // halo: big thin rings with spikes
  const halo = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const r = new THREE.TorusGeometry(19 + i * 4, 0.25, 4, 48);
    const m = new THREE.Mesh(r, glow(new THREE.Color(1.0, 0.25, 0.7).multiplyScalar(1.4 - i * 0.3), 0.7));
    m.rotation.x = Math.PI / 2 + (i - 1) * 0.35;
    m.rotation.y = i * 0.6;
    halo.add(m);
  }
  for (let i = 0; i < 12; i++) {
    const g = new THREE.ConeGeometry(0.8, 9, 3);
    g.translate(0, 23, 0);
    const s = addShape(g, halo);
    s.rotation.z = (i / 12) * Math.PI * 2;
  }
  root.add(halo);

  return { root, shell, lattice, halo, core, coreMat, edgeMats, plates };
}

// ── terrain hazards ─────────────────────────────────────────────────────────
const iceMat = new THREE.MeshStandardMaterial({
  color: 0x6fa8d8, metalness: 0.1, roughness: 0.15, flatShading: true,
  transparent: true, opacity: 0.82, emissive: 0x10345a, emissiveIntensity: 0.8,
});
const iceEdge = new THREE.Color(0.4, 0.9, 1.0).multiplyScalar(1.8);

export function buildSpire(height: number, r: number, seed: number) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(r * 0.55, r * 1.1, height, 6, 1);
  geo.translate(0, height / 2, 0);
  const m = new THREE.Mesh(geo, iceMat);
  m.rotation.y = seed * 6;
  m.add(edgeLines(geo, iceEdge, 10));
  g.add(m);
  // crystal cap
  const cap = new THREE.ConeGeometry(r * 0.55, r * 2.4, 6);
  cap.translate(0, height + r * 1.2, 0);
  const cm = new THREE.Mesh(cap, iceMat);
  cm.rotation.y = seed * 6;
  cm.add(edgeLines(cap, iceEdge, 10));
  g.add(cm);
  // a couple of side crystals
  for (let i = 0; i < 3; i++) {
    const h = r * (1.5 + ((seed * 7.3 + i * 1.7) % 1) * 2.5);
    const c = new THREE.ConeGeometry(r * 0.35, h, 5);
    c.translate(0, h / 2, 0);
    const cmm = new THREE.Mesh(c, iceMat);
    const a = seed * 20 + i * 2.1;
    cmm.position.set(Math.cos(a) * r * 0.9, height * (0.05 + i * 0.07), Math.sin(a) * r * 0.9);
    cmm.rotation.z = Math.cos(a) * -0.6;
    cmm.rotation.x = Math.sin(a) * 0.6;
    g.add(cmm);
  }
  return g;
}

export function buildBeam(half: number, r: number) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(r, r, half * 2, 6, 1);
  geo.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(geo, iceMat);
  m.add(edgeLines(geo, iceEdge, 10));
  g.add(m);
  // energy core inside so it reads as dangerous
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.35, half * 2, 6, 1).rotateZ(Math.PI / 2), glow(new THREE.Color(0.4, 0.9, 1).multiplyScalar(3)));
  g.add(inner);
  // anchor crystals at both ends
  for (const s of [-1, 1]) {
    const a = new THREE.OctahedronGeometry(r * 2.4, 0);
    a.translate(s * half, 0, 0);
    const am = new THREE.Mesh(a, iceMat);
    am.add(edgeLines(a, iceEdge, 10));
    g.add(am);
  }
  return g;
}

export function buildPickup(kind: string) {
  const g = new THREE.Group();
  const col = kind === "repair" ? new THREE.Color(0.3, 1.0, 0.55).multiplyScalar(3) : new THREE.Color(1.0, 0.55, 0.2).multiplyScalar(3);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.16, 6, 20), glow(col));
  g.add(ring);
  const inner = kind === "repair"
    ? (() => {
      const c = new THREE.Group();
      c.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.38, 0.38), glow(col)));
      c.add(new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.4, 0.38), glow(col)));
      return c;
    })()
    : new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), glow(col));
  g.add(inner);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), glow(col.clone().multiplyScalar(0.12), 0.5));
  g.add(halo);
  g.userData.ring = ring;
  return g;
}
