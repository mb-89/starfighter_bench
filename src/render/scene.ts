// scene.ts — PERCEPTUAL layer. Reads world state, draws it. Owns no game logic.
import * as THREE from "three";
import type { World, GameEvent } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { store } from "../store.ts";

interface Fx { mesh: THREE.Mesh; t: number; life: number; maxR: number; }

export interface Engine {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  shipGroup: THREE.Group;
  stars: THREE.Points;
  enemyPool: Map<number, THREE.Mesh>;
  projPool: Map<number, THREE.Mesh>;
  enemyGeo: THREE.BufferGeometry;
  tracerGeo: THREE.BufferGeometry;
  shellGeo: THREE.BufferGeometry;
  rocketGeo: THREE.BufferGeometry;
  fxGeo: THREE.BufferGeometry;
  fx: Fx[];
  acc: number; // fixed-timestep accumulator (persisted across HMR of loop/tuning)
  lastDist: number; // last simulated distance seen by the renderer (for star scroll)
  hud: Hud;
  resize: () => void;
  render: (w: World, T: Tuning, gamepad: boolean, renderDt: number, alpha: number) => void;
  spawnFx: (ev: GameEvent) => void;
  dispose: () => void;
}

interface Hud {
  reticleFar: HTMLElement;
  reticleNear: HTMLElement;
  lockbox: HTMLElement;
  speedfill: HTMLElement;
  boostfill: HTMLElement;
  heatfill: HTMLElement;
  artyfill: HTMLElement;
  rockets: HTMLElement;
  stats: HTMLElement;
  timestate: HTMLElement;
  pad: HTMLElement;
}

const STAR_COUNT = 1400;
const STAR_FAR = 320;

export function createEngine(parent: HTMLElement): Engine {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060a);
  scene.fog = new THREE.Fog(0x05060a, 120, 300);

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(0, 4, 15);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  parent.appendChild(renderer.domElement);

  // lights
  scene.add(new THREE.AmbientLight(0x557799, 0.7));
  const key = new THREE.DirectionalLight(0xbfe6ff, 1.1);
  key.position.set(3, 6, 8);
  scene.add(key);

  // ── ship ──
  const shipGroup = buildShip();
  scene.add(shipGroup);

  // ── starfield ──
  const starGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    pos[i * 3 + 0] = (Math.random() * 2 - 1) * 90;
    pos[i * 3 + 1] = (Math.random() * 2 - 1) * 60;
    pos[i * 3 + 2] = -Math.random() * STAR_FAR;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0x9fc7ff, size: 0.6, sizeAttenuation: true, transparent: true, opacity: 0.9 });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  const enemyGeo = new THREE.OctahedronGeometry(3, 0);
  const tracerGeo = new THREE.CylinderGeometry(0.18, 0.18, 3.0, 5);
  tracerGeo.rotateX(Math.PI / 2);
  const shellGeo = new THREE.CylinderGeometry(0.7, 0.7, 2.6, 8);
  shellGeo.rotateX(Math.PI / 2);
  const rocketGeo = new THREE.ConeGeometry(0.55, 2.4, 7);
  rocketGeo.rotateX(-Math.PI / 2); // nose toward -z (forward)
  const fxGeo = new THREE.SphereGeometry(1, 16, 12);

  const hud: Hud = {
    reticleFar: byId("reticleFar"),
    reticleNear: byId("reticleNear"),
    lockbox: byId("lockbox"),
    speedfill: byId("speedfill"),
    boostfill: byId("boostfill"),
    heatfill: byId("heatfill"),
    artyfill: byId("artyfill"),
    rockets: byId("rockets"),
    stats: byId("stats"),
    timestate: byId("timestate"),
    pad: byId("pad"),
  };

  const engine: Engine = {
    renderer, scene, camera, shipGroup, stars,
    enemyPool: new Map(), projPool: new Map(),
    enemyGeo, tracerGeo, shellGeo, rocketGeo, fxGeo, fx: [],
    acc: 0, lastDist: -1, hud,
    resize: () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    },
    render: (w, T, gamepad, renderDt, alpha) => renderWorld(engine, w, T, gamepad, renderDt, alpha),
    spawnFx: (ev) => spawnFx(engine, ev),
    dispose: () => {
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
  window.addEventListener("resize", engine.resize);
  return engine;
}

// ── ship model from primitives (stylised Arwing-ish wedge) ──
function buildShip(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 4.2, 5),
    new THREE.MeshStandardMaterial({ color: 0xcfd8e6, metalness: 0.5, roughness: 0.35 }),
  );
  body.rotation.x = -Math.PI / 2;
  g.add(body);

  const wingMat = new THREE.MeshStandardMaterial({ color: 0x8894a8, metalness: 0.4, roughness: 0.5 });
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 1.3), wingMat);
  wingL.position.set(-1.7, 0, 0.4);
  wingL.rotation.z = 0.18;
  g.add(wingL);
  const wingR = wingL.clone();
  wingR.position.x = 1.7;
  wingR.rotation.z = -0.18;
  g.add(wingR);

  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x35c9ff }),
  );
  glow.position.set(0, 0, 2.1);
  glow.scale.z = 1.6;
  g.add(glow);
  g.userData.glow = glow;
  return g;
}

const _v = new THREE.Vector3();

function renderWorld(e: Engine, w: World, T: Tuning, gamepad: boolean, renderDt: number, alpha: number) {
  const rdt = Math.min(renderDt, 0.05);
  const a = T.interpolate ? alpha : 1; // 1 = show latest sim state exactly

  // ── ship transform (interpolated between the last two sim ticks) ──
  const sx = lerp(w.ship.prevPos.x, w.ship.pos.x, a);
  const sy = lerp(w.ship.prevPos.y, w.ship.pos.y, a);
  const sroll = lerpAngle(w.ship.prevRoll, w.ship.roll, a);
  const spitch = lerp(w.ship.prevPitch, w.ship.pitch, a);
  e.shipGroup.position.set(sx, sy, 0);
  e.shipGroup.rotation.z = sroll;
  e.shipGroup.rotation.x = -spitch;
  const boostF = clamp((w.speed - T.cruiseSpeed) / Math.max(1, T.boostSpeed - T.cruiseSpeed), 0, 1);
  const glow = e.shipGroup.userData.glow as THREE.Mesh;
  glow.scale.z = 1.6 + boostF * 2.4;

  // ── camera follow + boost FOV kick (cosmetic; smoothed by real frame dt) ──
  const camTargetX = -sx * T.camLateralLead;
  const camTargetY = T.camHeight + sy * 0.15;
  const k = 1 - Math.exp(-T.camLerp * rdt);
  e.camera.position.x += (camTargetX - e.camera.position.x) * k;
  e.camera.position.y += (camTargetY - e.camera.position.y) * k;
  e.camera.position.z += (T.camDistance - e.camera.position.z) * k;
  e.camera.lookAt(sx * 0.25, sy * 0.25, -40);
  const fovTarget = T.fovBase + boostF * T.fovBoostKick;
  const fk = 1 - Math.exp(-T.fovResponse * rdt);
  e.camera.fov += (fovTarget - e.camera.fov) * fk;
  e.camera.updateProjectionMatrix();

  // ── starfield scroll: driven by SIMULATED distance, so pause/slow-mo/step
  //    are all honored (stars freeze when the sim freezes) ──
  if (e.lastDist < 0) e.lastDist = w.distance;
  const dz = clamp(w.distance - e.lastDist, 0, 40);
  e.lastDist = w.distance;
  const sp = e.stars.geometry.getAttribute("position") as THREE.BufferAttribute;
  const arr = sp.array as Float32Array;
  for (let i = 0; i < STAR_COUNT; i++) {
    let z = arr[i * 3 + 2] + dz;
    if (z > e.camera.position.z + 5) {
      z -= STAR_FAR;
      arr[i * 3 + 0] = (Math.random() * 2 - 1) * 90;
      arr[i * 3 + 1] = (Math.random() * 2 - 1) * 60;
    }
    arr[i * 3 + 2] = z;
  }
  sp.needsUpdate = true;

  syncEnemies(e, w, a);
  syncProjectiles(e, w, a);
  updateFx(e, rdt);
  updateHud(e, w, T, boostF, gamepad, sx, sy, a);

  e.renderer.render(e.scene, e.camera);
}

// ── explosion FX: expanding, fading sphere spawned from impact events ──
function spawnFx(e: Engine, ev: GameEvent) {
  if (ev.kind !== "artyImpact" && ev.kind !== "rocketImpact") return;
  const arty = ev.kind === "artyImpact";
  const m = new THREE.Mesh(
    e.fxGeo,
    new THREE.MeshBasicMaterial({
      color: arty ? 0xffb04a : 0xff7a5a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  m.position.set(ev.x ?? 0, ev.y ?? 0, -(ev.z ?? 0));
  m.scale.setScalar(0.5);
  e.scene.add(m);
  e.fx.push({ mesh: m, t: 0, life: arty ? 0.5 : 0.4, maxR: arty ? 22 : 16 });
}

function updateFx(e: Engine, rdt: number) {
  for (const f of e.fx) {
    f.t += rdt;
    const k = Math.min(1, f.t / f.life);
    f.mesh.scale.setScalar(0.5 + k * f.maxR);
    (f.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
  }
  e.fx = e.fx.filter((f) => {
    if (f.t >= f.life) {
      e.scene.remove(f.mesh);
      (f.mesh.material as THREE.Material).dispose();
      return false;
    }
    return true;
  });
}

function lerp(x0: number, x1: number, a: number) { return x0 + (x1 - x0) * a; }
function lerpAngle(a0: number, a1: number, a: number) {
  // shortest-path angle lerp so barrel-roll wrap doesn't spin backwards
  let d = (a1 - a0) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a0 + d * a;
}

function syncEnemies(e: Engine, w: World, a: number) {
  const seen = new Set<number>();
  for (const en of w.enemies) {
    if (!en.alive) continue;
    seen.add(en.id);
    let m = e.enemyPool.get(en.id);
    if (!m) {
      m = new THREE.Mesh(
        e.enemyGeo,
        new THREE.MeshStandardMaterial({ color: 0xff6a6a, metalness: 0.3, roughness: 0.5, emissive: 0x000000 }),
      );
      e.enemyPool.set(en.id, m);
      e.scene.add(m);
    }
    m.position.set(
      en.prev.x + (en.pos.x - en.prev.x) * a,
      en.prev.y + (en.pos.y - en.prev.y) * a,
      -(en.prev.z + (en.pos.z - en.prev.z) * a),
    );
    m.rotation.x += 0.03;
    m.rotation.y += 0.02;
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(en.hitFlash > 0 ? 0xffffff : 0x220000);
  }
  for (const [id, m] of e.enemyPool) {
    if (!seen.has(id)) {
      e.scene.remove(m);
      (m.material as THREE.Material).dispose();
      e.enemyPool.delete(id);
    }
  }
}

function syncProjectiles(e: Engine, w: World, a: number) {
  const seen = new Set<number>();
  for (const p of w.projectiles) {
    seen.add(p.id);
    let m = e.projPool.get(p.id);
    if (!m) {
      let geo = e.tracerGeo, color = 0x9dff6a;
      if (p.kind === "artillery") { geo = e.shellGeo; color = 0xffb04a; }
      else if (p.kind === "rocket") { geo = e.rocketGeo; color = 0xff5a5a; }
      m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
      e.projPool.set(p.id, m);
      e.scene.add(m);
    }
    m.position.set(
      p.prev.x + (p.pos.x - p.prev.x) * a,
      p.prev.y + (p.pos.y - p.prev.y) * a,
      -(p.prev.z + (p.pos.z - p.prev.z) * a),
    );
  }
  for (const [id, m] of e.projPool) {
    if (!seen.has(id)) {
      e.scene.remove(m);
      (m.material as THREE.Material).dispose();
      e.projPool.delete(id);
    }
  }
}

function updateHud(e: Engine, w: World, T: Tuning, boostF: number, gamepad: boolean, sx: number, sy: number, a: number) {
  const W = window.innerWidth, H = window.innerHeight;
  // reticles: project two points ahead of the (interpolated) ship
  place(e.hud.reticleFar, e.camera, sx * 0.15, sy * 0.15, -42, W, H);
  place(e.hud.reticleNear, e.camera, sx * 0.55, sy * 0.55, -16, W, H);

  // lock box on the current target
  const lb = e.hud.lockbox;
  if (w.lock.targetId !== null) {
    const t = w.enemies.find((en) => en.id === w.lock.targetId && en.alive);
    if (t) {
      const tx = t.prev.x + (t.pos.x - t.prev.x) * a;
      const ty = t.prev.y + (t.pos.y - t.prev.y) * a;
      const tz = t.prev.z + (t.pos.z - t.prev.z) * a;
      place(lb, e.camera, tx, ty, -tz, W, H);
      lb.style.opacity = String(0.4 + w.lock.progress * 0.6);
      lb.className = w.lock.locked ? "locked" : "acquiring";
      const s = 60 - w.lock.progress * 22;
      lb.style.width = lb.style.height = `${s}px`;
      lb.style.margin = `${-s / 2}px 0 0 ${-s / 2}px`;
    } else lb.style.opacity = "0";
  } else lb.style.opacity = "0";

  const throttleF = clamp((w.speed - T.brakeSpeed) / Math.max(1, T.boostSpeed - T.brakeSpeed), 0, 1);
  e.hud.speedfill.style.width = `${throttleF * 100}%`;
  e.hud.boostfill.style.width = `${boostF * 100}%`;

  // heat: fills as it heats; turns red and full when overheated (locked out)
  const wep = w.weapons;
  e.hud.heatfill.style.width = `${wep.heat * 100}%`;
  e.hud.heatfill.style.background = wep.overheated ? "#ff5a5a" : wep.heat > 0.75 ? "#ffd24a" : "#ff9a4a";

  // artillery: bar fills as it reloads; full = ready
  const artyReady = clamp(1 - wep.artilleryReload / T.artilleryReloadTime, 0, 1);
  e.hud.artyfill.style.width = `${artyReady * 100}%`;
  e.hud.artyfill.style.opacity = artyReady >= 1 ? "1" : "0.6";

  // rockets: filled/empty pips + regen shimmer on the next one
  let pips = "";
  for (let i = 0; i < T.rocketMax; i++) pips += i < wep.rockets ? "◆" : "◇";
  e.hud.rockets.textContent = pips;

  e.hud.stats.textContent = `SPD ${w.speed.toFixed(0)}  DIST ${w.distance.toFixed(0)}  HITS ${w.score}`;

  const tc = store.time;
  if (tc.paused) {
    e.hud.timestate.textContent = "❚❚ PAUSED  · (period) steps 1 tick";
    e.hud.timestate.style.color = "#ffd24a";
  } else {
    e.hud.timestate.textContent = tc.scale === 1 ? "▶ 1× realtime" : `▶ ${tc.scale}×`;
    e.hud.timestate.style.color = tc.scale === 1 ? "#7dffa8" : "#35c9ff";
  }

  e.hud.pad.style.display = gamepad ? "none" : "block";
}

function place(el: HTMLElement, cam: THREE.PerspectiveCamera, x: number, y: number, z: number, W: number, H: number) {
  _v.set(x, y, z).project(cam);
  el.style.left = `${(_v.x * 0.5 + 0.5) * W}px`;
  el.style.top = `${(-_v.y * 0.5 + 0.5) * H}px`;
}

function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el;
}
function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }
