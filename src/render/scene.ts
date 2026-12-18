// scene.ts — PERCEPTUAL layer. Reads world state, draws it. Owns no game logic.
// Builds the scene graph from environment/models/particles/post/hud and keeps a
// pool of meshes per sim entity id. Cosmetic state (camera shake, flashes,
// particles) lives here, keyed off the event log.
import * as THREE from "three";
import type { World, GameEvent } from "../world.ts";
import { GROUND_Y } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { createSky, createTerrain, scrollTerrain, FOG_COLOR, FOG_NEAR, FOG_FAR, SUN_DIR } from "./environment.ts";
import { buildShip, buildEnemy, buildBoss, buildSpire, buildBeam, buildPickup, type EnemyVisual, type ShipRig, type BossVisual } from "./models.ts";
import { Particles, Shards, Trail } from "./particles.ts";
import { createPost, type Post } from "./post.ts";
import { Hud } from "./hud.ts";

export interface Engine {
  acc: number; // fixed-timestep accumulator (persisted across HMR of loop/tuning)
  render: (w: World, T: Tuning, gamepad: boolean, renderDt: number, alpha: number) => void;
  spawnFx: (ev: GameEvent, w: World) => void;
  dispose: () => void;
}

const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const FX = {
  pink: C(1.0, 0.25, 0.7), hot: C(1.0, 0.7, 0.4), orange: C(1.0, 0.45, 0.12), red: C(1.0, 0.12, 0.15),
  cyan: C(0.35, 0.85, 1.0), white: C(1, 1, 1), green: C(0.3, 1.0, 0.55), violet: C(0.7, 0.3, 1.0),
  ice: C(0.6, 0.9, 1.0), tracer: C(1.0, 0.85, 0.45),
};
const KIND_COLOR: Record<string, THREE.Color> = { drone: FX.pink, lancer: FX.orange, gunship: FX.violet, mine: FX.red, bossNode: FX.pink, bossCore: FX.pink };

interface Ring { mesh: THREE.Mesh; t: number; life: number; r0: number; r1: number; }

export function createEngine(parent: HTMLElement): Engine {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG_COLOR, FOG_NEAR, FOG_FAR);

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.3, 3000);
  camera.position.set(-8, 2.4, 12); // the title shot, so the first frame is already framed

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  parent.appendChild(renderer.domElement);

  // ── environment ──
  const sky = createSky();
  scene.add(sky.mesh);
  const terrain = createTerrain();
  scene.add(terrain.mesh);

  // reflections: a PMREM of the sky so the hull picks up aurora + sunset
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(sky.mesh.geometry, sky.mat);
  envSky.scale.setScalar(0.5);
  envScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(envScene, 0.02, 0.1, 2000);
  scene.environment = envRT.texture;
  (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.45;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(0x8a7cff, 0x0c3346, 0.7));
  const sun = new THREE.DirectionalLight(0xffb08a, 1.6);
  sun.position.copy(SUN_DIR).multiplyScalar(100);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xa8c8ff, 0.9);
  fill.position.set(3, 8, 10);
  scene.add(fill);

  // ── ship ──
  const ship: ShipRig = buildShip();
  scene.add(ship.group);
  const trailL = new Trail(C(0.45, 0.85, 1.0).multiplyScalar(1.6), 0.16);
  const trailR = new Trail(C(0.45, 0.85, 1.0).multiplyScalar(1.6), 0.16);
  scene.add(trailL.mesh, trailR.mesh);

  // ── fx pools ──
  const particles = new Particles();
  scene.add(particles.points);
  const shards = new Shards();
  scene.add(shards.mesh);
  const rings: Ring[] = [];
  const ringGeo = new THREE.RingGeometry(0.85, 1, 48);

  // projectiles (shared geometries/materials, mesh per live projectile)
  const tracerGeo = new THREE.BoxGeometry(0.22, 0.22, 5.5);
  const tracerMat = new THREE.MeshBasicMaterial({ color: FX.tracer.clone().multiplyScalar(4), toneMapped: false });
  const deflectMat = new THREE.MeshBasicMaterial({ color: FX.cyan.clone().multiplyScalar(5), toneMapped: false });
  const shellGeo = new THREE.SphereGeometry(0.9, 10, 8);
  const shellMat = new THREE.MeshBasicMaterial({ color: C(1, 0.6, 0.2).multiplyScalar(5), toneMapped: false });
  const rocketGeo = new THREE.ConeGeometry(0.45, 2.2, 6).rotateX(-Math.PI / 2);
  const rocketMat = new THREE.MeshBasicMaterial({ color: C(1, 0.4, 0.4).multiplyScalar(3), toneMapped: false });
  const projPool = new Map<number, THREE.Mesh>();

  // enemy bullets: instanced core + halo
  const MAXB = 400;
  const orbCore = new THREE.InstancedMesh(new THREE.SphereGeometry(0.6, 10, 8), new THREE.MeshBasicMaterial({ color: C(1, 0.55, 0.85).multiplyScalar(2.2), toneMapped: false }), MAXB);
  const orbHalo = new THREE.InstancedMesh(new THREE.SphereGeometry(1.35, 10, 8), new THREE.MeshBasicMaterial({ color: C(1, 0.05, 0.45).multiplyScalar(0.9), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), MAXB);
  const needleMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.35, 3.2, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C(1, 0.5, 0.15).multiplyScalar(4), toneMapped: false }), MAXB);
  for (const m of [orbCore, orbHalo, needleMesh]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }

  const enemyPool = new Map<number, EnemyVisual>();
  const obstaclePool = new Map<number, THREE.Group>();
  const pickupPool = new Map<number, THREE.Group>();
  let boss: BossVisual | null = null;

  // boss beam
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0);
  const beamCore = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: C(1, 0.6, 0.9).multiplyScalar(3), toneMapped: false, transparent: true, depthWrite: false }));
  const beamGlow = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: C(1, 0.1, 0.55).multiplyScalar(1.1), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const beamTele = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: C(1, 0.1, 0.3).multiplyScalar(3), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  for (const m of [beamCore, beamGlow, beamTele]) { m.visible = false; m.frustumCulled = false; scene.add(m); }

  // speed lines
  const SL = 160;
  const slPos = new Float32Array(SL * 6);
  const slGeo = new THREE.BufferGeometry();
  slGeo.setAttribute("position", new THREE.BufferAttribute(slPos, 3).setUsage(THREE.DynamicDrawUsage));
  const slMat = new THREE.LineBasicMaterial({ color: C(0.7, 0.9, 1).multiplyScalar(1.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const speedLines = new THREE.LineSegments(slGeo, slMat);
  speedLines.frustumCulled = false;
  scene.add(speedLines);
  const slSeed = () => {
    const a = Math.random() * Math.PI * 2, r = 9 + Math.random() * 34;
    return [Math.cos(a) * r, Math.sin(a) * r * 0.7 + 2, -Math.random() * 260 + 20];
  };
  for (let i = 0; i < SL; i++) { const [x, y, z] = slSeed(); slPos.set([x, y, z, x, y, z - 6], i * 6); }

  const post: Post = createPost(renderer, scene, camera);
  const hud = new Hud();

  // ── cosmetic state ──
  let trauma = 0;
  let rumble = 0;
  let damagePulse = 0;
  let flash = 0;
  let aberr = 0;
  let shieldFlash = 0;
  let lastDist = -1;
  let time = 0;
  let gunSide = 0;
  let mood = 0;
  let deathAt: THREE.Vector3 | null = null;
  let modeSeen = "";
  let modeClock = 0;
  const hitDir = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const mtx = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const camTarget = new THREE.Vector3();
  const lookTarget = new THREE.Vector3(0, 0, -40);

  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    post.setSize(w, h);
  };
  window.addEventListener("resize", resize);
  resize();

  // ── helpers ──
  function ring(x: number, y: number, z: number, r0: number, r1: number, life: number, color: THREE.Color) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(x, y, z);
    m.lookAt(camera.position);
    scene.add(m);
    rings.push({ mesh: m, t: 0, life, r0, r1 });
  }
  function explosion(x: number, y: number, z: number, size: number, color: THREE.Color, shardN = 0) {
    particles.burst(x, y, z, 1, 0, color.clone().multiplyScalar(2), Math.min(size * 4, 26), 0.2, { drag: 0, grow: Math.min(size * 6, 40) });
    particles.burst(x, y, z, Math.round(18 + size * 10), 22 + size * 9, color.clone().multiplyScalar(2.2), 0.9 + size * 0.12, 0.7 + size * 0.05, { drag: 2.2 });
    particles.burst(x, y, z, Math.round(6 + size * 3), 6 + size * 2, color.clone().multiplyScalar(0.5), size * 2.2, 1.1, { drag: 1.5, grow: size * 1.5 });
    if (shardN) shards.burst(x, y, z, shardN, 18 + size * 4, color.clone().multiplyScalar(1.8), 0.35 + size * 0.09);
    ring(x, y, z, 0.5, size * 3.2, 0.45, color.clone().multiplyScalar(1.4));
  }
  function addTrauma(v: number) { trauma = Math.min(1, trauma + v); }

  function spawnFx(ev: GameEvent, w: World) {
    hud.onEvent(ev, w);
    const x = ev.x ?? 0, y = ev.y ?? 0, z = -(ev.z ?? 0);
    switch (ev.kind) {
      case "gatling": {
        const g = (gunSide++ % 2 === 0) ? ship.gunL : ship.gunR;
        g.getWorldPosition(tmp);
        particles.emit(tmp.x, tmp.y, tmp.z, 0, 0, -20, 1.6, 1.2, 0.6, 1.5, 0.05, 0, 0, false);
        break;
      }
      case "artyLaunch": {
        ship.group.getWorldPosition(tmp);
        particles.burst(tmp.x, tmp.y - 0.4, tmp.z - 3, 22, 14, FX.orange.clone().multiplyScalar(2), 1.3, 0.35, { scroll: false });
        addTrauma(0.18);
        aberr = Math.max(aberr, 0.4);
        break;
      }
      case "shellEject": {
        ship.group.getWorldPosition(tmp);
        particles.emit(tmp.x + 1, tmp.y + 0.5, tmp.z + 1, 6, 9, 4, 1.6, 1.3, 0.7, 0.45, 0.5, 0.5, 0, true);
        break;
      }
      case "rocketLaunch": {
        ship.group.getWorldPosition(tmp);
        particles.burst(tmp.x, tmp.y - 0.6, tmp.z, 16, 10, FX.hot.clone().multiplyScalar(1.5), 1.2, 0.4);
        break;
      }
      case "artyImpact": explosion(x, y, z, 9, FX.orange, 0); addTrauma(0.22); break;
      case "rocketImpact": explosion(x, y, z, 6.5, C(1, 0.3, 0.25), 0); addTrauma(0.14); break;
      case "mineBlast": explosion(x, y, z, 6, FX.red, 10); addTrauma(0.16); break;
      case "hit":
        particles.burst(x, y, z + (ev.s ?? 2) * 0.6, 5, 16, (KIND_COLOR[ev.tag ?? ""] ?? FX.pink).clone().lerp(FX.white, 0.5).multiplyScalar(2.4), 0.55, 0.25, { drag: 4 });
        break;
      case "shieldHit":
        particles.burst(x, y, z + (ev.s ?? 3), 4, 10, FX.cyan.clone().multiplyScalar(2.2), 0.7, 0.2, { drag: 5 });
        break;
      case "kill": {
        const s = ev.s ?? 2.5;
        const col = KIND_COLOR[ev.tag ?? ""] ?? FX.pink;
        explosion(x, y, z, s * 1.3, col, Math.round(8 + s * 4));
        if (s > 4) addTrauma(0.2);
        break;
      }
      case "multikill": ring(x, y, z, 2, 40, 0.6, C(1, 0.8, 0.3).multiplyScalar(2)); break;
      case "playerHit": {
        addTrauma(0.55);
        damagePulse = 1;
        aberr = 1;
        shieldFlash = 1;
        hitDir.set(ev.x ?? 0, ev.y ?? 0).normalize();
        ship.group.getWorldPosition(tmp);
        particles.burst(tmp.x, tmp.y, tmp.z, 26, 26, FX.cyan.clone().multiplyScalar(2.5), 0.7, 0.4, { scroll: false });
        break;
      }
      case "playerDeath": {
        ship.group.getWorldPosition(tmp);
        deathAt = tmp.clone();
        explosion(tmp.x, tmp.y, tmp.z, 9, FX.orange, 30);
        shards.burst(tmp.x, tmp.y, tmp.z, 30, 30, C(2, 2, 2.2), 0.7);
        flash = 0.8;
        addTrauma(1);
        break;
      }
      case "deflect":
        particles.burst(x, y, z, 12, 24, FX.cyan.clone().multiplyScalar(3), 0.6, 0.3, { drag: 4, scroll: false });
        ring(x, y, z, 0.3, 4, 0.25, FX.cyan.clone().multiplyScalar(3));
        break;
      case "scrape": {
        ship.group.getWorldPosition(tmp);
        particles.burst(tmp.x, tmp.y, tmp.z, 40, 30, FX.ice.clone().multiplyScalar(2.5), 0.6, 0.5);
        shards.burst(tmp.x, tmp.y, tmp.z - 2, 10, 14, FX.ice.clone().multiplyScalar(1.5), 0.5);
        break;
      }
      case "enemyFire":
        particles.emit(x, y, z, 0, 0, 0, 2.5, 0.4, 1.4, 3, 0.12, 0, 0, true);
        break;
      case "pickup": {
        ship.group.getWorldPosition(tmp);
        particles.burst(tmp.x, tmp.y, tmp.z, 30, 18, (ev.tag === "repair" ? FX.green : FX.orange).clone().multiplyScalar(2.5), 0.7, 0.5, { scroll: false });
        ring(tmp.x, tmp.y, tmp.z, 1, 9, 0.4, (ev.tag === "repair" ? FX.green : FX.orange).clone().multiplyScalar(2));
        shieldFlash = Math.max(shieldFlash, 0.6);
        break;
      }
      case "bossAppear": rumble = 4.5; break;
      case "bossPhase": {
        if (w.boss) {
          const b = w.boss;
          explosion(b.x, b.y, -b.z, 12, FX.pink, 50);
          flash = 0.35;
          addTrauma(0.5);
        }
        break;
      }
      case "beamFire": addTrauma(0.35); break;
      case "bossBlast": explosion(x, y, z, ev.s ?? 6, Math.random() < 0.5 ? FX.pink : FX.orange, 12); addTrauma(0.15); break;
      case "bossDeath": {
        explosion(x, y, z, 20, FX.pink, 120);
        explosion(x, y, z, 10, FX.white, 0);
        ring(x, y, z, 2, 160, 1.4, C(1, 0.5, 0.9).multiplyScalar(2));
        flash = 0.7;
        addTrauma(1);
        break;
      }
      case "missionStart": flash = 0.25; deathAt = null; break;
    }
  }

  // ── per-frame ──
  function render(w: World, T: Tuning, gamepad: boolean, renderDt: number, alpha: number) {
    const rdt = Math.min(renderDt, 0.05);
    time += rdt;
    const a = T.interpolate ? alpha : 1;
    if (w.mode !== modeSeen) { modeSeen = w.mode; modeClock = 0; }
    modeClock += rdt;

    // scroll delta since last frame (render-space +z)
    const dist = w.distance - (T.interpolate ? w.speed * (1 - a) / 120 : 0);
    if (lastDist < 0 || Math.abs(dist - lastDist) > 200) lastDist = dist;
    const dz = Math.max(0, dist - lastDist);
    lastDist = dist;

    // ── mood: sectors + boss tint the world ──
    const moodTarget = w.boss && w.boss.phase < 5 ? 1 : 0;
    mood += (moodTarget - mood) * (1 - Math.exp(-0.6 * rdt));
    sky.mat.uniforms.uTime.value = time;
    sky.mat.uniforms.uMood.value = mood;
    terrain.mat.uniforms.uTime.value = time;
    terrain.mat.uniforms.uMood.value = mood;
    terrain.mat.uniforms.uNarrow.value = w.sectorBlend;
    scrollTerrain(terrain, dist);

    // ── ship ──
    const sx = lerp(w.ship.prevPos.x, w.ship.pos.x, a);
    const sy = lerp(w.ship.prevPos.y, w.ship.pos.y, a);
    const sroll = lerpAngle(w.ship.prevRoll, w.ship.roll, a);
    const spitch = lerp(w.ship.prevPitch, w.ship.pitch, a);
    let shipZ = 0;
    if (w.mode === "victory" || (w.mode === "results" && w.success)) {
      const t = w.mode === "victory" ? w.modeT : 4.5 + w.modeT;
      shipZ = -(Math.max(0, t - 1.2) ** 2) * 18;
    }
    ship.group.position.set(sx, sy, shipZ);
    ship.group.rotation.set(-spitch, -w.ship.vel.x / T.lateralMaxSpeed * 0.12, sroll);
    ship.group.visible = w.ship.alive;
    ship.body.visible = !(w.ship.invuln > 0 && Math.floor(time * 24) % 2 === 0);
    const boostF = clamp((w.speed - T.cruiseSpeed) / Math.max(1, T.boostSpeed - T.cruiseSpeed), 0, 1.6);
    const brakeF = clamp((T.cruiseSpeed - w.speed) / Math.max(1, T.cruiseSpeed - T.brakeSpeed), 0, 1);
    ship.flames.forEach((f, i) => {
      const flick = 0.9 + Math.sin(time * 60 + i * 2) * 0.1;
      f.scale.set(1, (1 + boostF * 2.2 - brakeF * 0.6) * flick, 1);
    });
    shieldFlash = Math.max(0, shieldFlash - rdt * 2.5);
    (ship.shieldBubble.material as THREE.MeshBasicMaterial).opacity = shieldFlash * 0.7;
    ship.shieldBubble.rotation.y += rdt * 2;

    // wingtip ribbons (+ a faint exhaust stream)
    ship.group.updateMatrixWorld();
    ship.tipL.getWorldPosition(tmp); trailL.update(tmp, dz, w.ship.alive ? 0.6 + boostF * 0.8 : 0);
    ship.tipR.getWorldPosition(tmp); trailR.update(tmp, dz, w.ship.alive ? 0.6 + boostF * 0.8 : 0);
    if (w.ship.alive && Math.random() < 0.7) {
      ship.flames[2].getWorldPosition(tmp);
      particles.emit(tmp.x + (Math.random() - 0.5) * 0.4, tmp.y + (Math.random() - 0.5) * 0.4, tmp.z + 1, 0, 0, 0, 1.0, 0.5, 0.25, 0.6 + boostF * 0.4, 0.25, 1, 2, true);
    }
    // ambient ice dust ahead, so speed reads even over open sky
    for (let i = 0; i < 2; i++) {
      particles.emit((Math.random() - 0.5) * 140, GROUND_Y + Math.random() * 50, -260 - Math.random() * 60, 0, 0, 0, 0.5, 0.65, 0.9, 0.45, 6, 0, 0, true);
    }
    // the dead ship keeps smoking where it fell
    if (deathAt && w.mode !== "title" && Math.random() < 0.5) {
      particles.emit(deathAt.x + (Math.random() - 0.5) * 3, deathAt.y, deathAt.z, (Math.random() - 0.5) * 3, 3, 0, 1.2, 0.4, 0.15, 2, 0.9, 1, 3, false);
    }

    // ── camera ──
    const cineTitle = w.mode === "title";
    if (cineTitle) {
      const t = time * 0.11;
      // low rear three-quarter: the canyon, sun and aurora fill the frame
      camTarget.set(sx - 8 + Math.sin(t) * 3, sy + 2.4 + Math.sin(t * 0.7) * 0.8, 12 + Math.cos(t * 1.3) * 2);
      lookTarget.lerp(tmp2.set(sx + 5, sy + 3.5, -45), 1 - Math.exp(-3 * rdt));
    } else if (w.mode === "victory" || (w.mode === "results" && w.success)) {
      camTarget.set(sx * 0.3, sy + 6, 18);
      lookTarget.lerp(tmp2.set(sx, sy, shipZ - 10), 1 - Math.exp(-4 * rdt));
    } else {
      // must match aim.ts sightPoint()'s idealised camera so the reticle tells the truth
      camTarget.set(sx * (1 - T.camLateralLead), T.camHeight + sy * T.camVerticalFollow, T.camDistance);
      lookTarget.lerp(tmp2.set(sx * 0.7, sy * T.camVerticalFollow, -40), 1 - Math.exp(-12 * rdt));
    }
    // the swoop from title to chase is slower than normal follow
    const follow = w.mode === "playing" && w.modeT < 1.6 ? 2.6 : cineTitle ? 1.5 : T.camLerp;
    const k = 1 - Math.exp(-follow * rdt);
    camera.position.lerp(camTarget, k);

    trauma = Math.max(0, trauma - rdt * 1.6);
    if (rumble > 0) { rumble -= rdt; trauma = Math.max(trauma, 0.25 * Math.min(1, rumble)); }
    const sh = trauma * trauma;
    const n = (s: number) => Math.sin(time * 37 + s) * 0.6 + Math.sin(time * 61 + s * 3) * 0.4;
    camera.position.x += n(1) * sh * 1.2;
    camera.position.y += n(2) * sh * 0.9;
    camera.lookAt(lookTarget);
    // bank the camera a little with the ship; it sells the turn
    if (!cineTitle) camera.rotateZ(sroll * 0.1 * (w.ship.rolling ? 0 : 1) + n(3) * sh * 0.05);
    const fovTarget = T.fovBase + Math.min(1, boostF) * T.fovBoostKick - brakeF * 4 + (cineTitle ? -12 : 0);
    camera.fov += (fovTarget - camera.fov) * (1 - Math.exp(-T.fovResponse * rdt));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.mesh.position.copy(camera.position);
    particles.setScale(renderer.getSize(tmp2 as unknown as THREE.Vector2).y * renderer.getPixelRatio(), camera.fov);

    // ── world entities ──
    syncEnemies(w, a);
    syncBoss(w, a, rdt);
    syncProjectiles(w, a);
    syncBullets(w);
    syncObstacles(w, a);
    syncPickups(w, a);

    // speed lines
    const slOn = T.showSpeedLines && w.mode !== "title" ? clamp((boostF - 0.1) * 1.4, 0, 1) + (w.mode === "victory" ? 1 : 0) : 0;
    slMat.opacity += (slOn * 0.55 - slMat.opacity) * (1 - Math.exp(-6 * rdt));
    if (slMat.opacity > 0.01) {
      const len = 4 + boostF * 10;
      for (let i = 0; i < SL; i++) {
        let zz = slPos[i * 6 + 2] + dz * 2.6;
        if (zz > 25) { const [x, y] = slSeed(); slPos[i * 6] = slPos[i * 6 + 3] = x; slPos[i * 6 + 1] = slPos[i * 6 + 4] = y; zz = -240 - Math.random() * 20; }
        slPos[i * 6 + 2] = zz;
        slPos[i * 6 + 5] = zz - len;
      }
      (slGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    }

    // fx
    particles.update(rdt, dz);
    shards.update(rdt, dz);
    for (const r of rings) {
      r.t += rdt;
      const kk = Math.min(1, r.t / r.life);
      const e = 1 - Math.pow(1 - kk, 3);
      r.mesh.scale.setScalar(r.r0 + (r.r1 - r.r0) * e);
      r.mesh.position.z += dz;
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - kk;
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      if (rings[i].t >= rings[i].life) { scene.remove(rings[i].mesh); (rings[i].mesh.material as THREE.Material).dispose(); rings.splice(i, 1); }
    }

    // ── post ──
    damagePulse = Math.max(0, damagePulse - rdt * 2.2);
    flash = Math.max(0, flash - rdt * 2.4);
    aberr = Math.max(boostF * 0.25, aberr - rdt * 2.5);
    post.lens.uTime.value = time;
    post.lens.uDamage.value = damagePulse;
    post.lens.uFlash.value = flash;
    post.lens.uAberration.value = aberr;
    post.lens.uDir.value.copy(hitDir);
    post.lens.uLow.value = w.mode === "playing" && w.ship.shield < T.lowShield ? 1 : 0;
    post.bloom.strength = 0.8 + mood * 0.15;

    hud.update(w, T, camera, rdt, gamepad, sx, sy);
    post.composer.render(rdt);
  }

  function syncEnemies(w: World, a: number) {
    const seen = new Set<number>();
    for (const en of w.enemies) {
      if (!en.alive) continue;
      seen.add(en.id);
      let v = enemyPool.get(en.id);
      if (!v) {
        v = buildEnemy(en.kind);
        enemyPool.set(en.id, v);
        scene.add(v.root);
      }
      const x = lerp(en.prev.x, en.pos.x, a), y = lerp(en.prev.y, en.pos.y, a), z = lerp(en.prev.z, en.pos.z, a);
      v.root.position.set(x, y, -z);
      const vz = en.pos.z - en.prev.z, vx = en.pos.x - en.prev.x;
      switch (en.kind) {
        case "drone":
          v.root.rotation.set(0, 0, -vx * 4);
          v.spinner.rotation.z = en.spin * 1.5;
          break;
        case "lancer": {
          const face = vz < 0.05 ? Math.PI : 0; // nose toward its travel
          v.root.rotation.y += (face - v.root.rotation.y) * 0.08;
          v.root.rotation.z = Math.sin(en.spin * 2) * 0.4;
          v.spinner.rotation.z = en.spin * 3;
          break;
        }
        case "gunship":
          v.spinner.rotation.y = en.spin * 0.8;
          v.root.children.forEach((c) => { if (c.userData.ring) { c.rotation.x = Math.PI / 2; c.rotation.z = en.spin * 1.6; } });
          break;
        case "mine":
          v.spinner.rotation.set(en.spin * 0.9, en.spin * 1.3, 0);
          if (v.core) v.core.scale.setScalar(1 + Math.sin(en.spin * 8) * 0.25);
          break;
        case "bossNode":
          v.spinner.rotation.set(0, en.spin * 2.2, 0);
          break;
        case "bossCore":
          v.root.visible = false; // drawn by syncBoss
          break;
      }
      // hit flash + "almost dead" stutter
      const flashOn = en.hitFlash > 0 || (en.hp / en.maxHp < 0.35 && Math.floor(en.spin * 14) % 2 === 0 && en.maxHp > 3);
      for (const m of v.edgeMats) m.color.copy(flashOn ? FX.white : v.baseEdge).multiplyScalar(flashOn ? 4 : 1);
      if (en.invuln) for (const m of v.edgeMats) m.color.copy(v.baseEdge).multiplyScalar(0.35);
    }
    for (const [id, v] of enemyPool) {
      if (!seen.has(id)) {
        scene.remove(v.root);
        v.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && (o as THREE.LineSegments).isLineSegments) m.dispose(); });
        enemyPool.delete(id);
      }
    }
  }

  function syncBoss(w: World, a: number, rdt: number) {
    const b = w.boss;
    if (!b || b.phase >= 5) {
      if (boss) { scene.remove(boss.root); boss = null; }
      for (const m of [beamCore, beamGlow, beamTele]) m.visible = false;
      return;
    }
    if (!boss) { boss = buildBoss(); boss.root.scale.setScalar(1.35); scene.add(boss.root); }
    const x = lerp(b.prevX, b.x, a), y = lerp(b.prevY, b.y, a), z = lerp(b.prevZ, b.z, a);
    boss.root.position.set(x, y, -z);
    boss.lattice.rotation.set(time * 0.13, -time * 0.21, 0);
    boss.halo.rotation.set(Math.sin(time * 0.3) * 0.25, 0, time * (b.phase >= 3 ? 0.5 : 0.18));
    const core = w.enemies.find((e) => e.id === b.coreId);
    const exposed = b.phase >= 2;
    // plates peel outward once the lattice breaks
    for (const p of boss.plates) {
      const target = exposed ? 6 + (b.phase >= 4 ? b.phaseT * 25 : 0) : 0;
      const cur = p.position.length();
      const nl = cur + (target - cur) * (1 - Math.exp(-3 * rdt));
      p.position.copy(p.userData.dir as THREE.Vector3).multiplyScalar(nl);
    }
    boss.shell.rotation.z = time * 0.35;
    const pulse = 0.5 + 0.5 * Math.sin(time * (b.phase >= 3 ? 14 : 6));
    const flashOn = !!core && core.hitFlash > 0;
    boss.coreMat.color.setRGB(1.0, 0.35, 0.85).multiplyScalar(exposed ? 3 + pulse * 3 : 1.2);
    if (flashOn) boss.coreMat.color.setRGB(6, 6, 6);
    boss.core.scale.setScalar(exposed ? 1 + pulse * 0.12 : 0.8);
    for (const m of boss.edgeMats) m.color.setRGB(0.95, 0.25, 1.0).multiplyScalar(flashOn ? 2 : b.phase === 0 ? 1 + pulse : 3.4);

    // beam
    const bm = b.beam;
    for (const m of [beamCore, beamGlow, beamTele]) m.visible = false;
    if (bm.state > 0 && b.phase < 4) {
      tmp.set(x, y, -z);
      tmp2.set(bm.ex, bm.ey, 4); // ends just behind the ship, never engulfs the camera
      const dir = tmp2.clone().sub(tmp);
      const len = dir.length();
      dir.normalize();
      quat.setFromUnitVectors(UP, dir);
      const place = (m: THREE.Mesh, r: number) => { m.visible = true; m.position.copy(tmp); m.quaternion.copy(quat); m.scale.set(r, len, r); };
      if (bm.state === 1) {
        place(beamTele, 0.12 + (bm.t / bm.dur) * 0.25);
        (beamTele.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.35 * Math.sin(time * 40);
        particles.emit(x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 20, -z + (Math.random() - 0.5) * 10, (x - 0) * 0, 0, 0, 2, 0.4, 1.4, 1.2, 0.3, 0, 0, false);
      } else {
        const flick = 0.85 + Math.random() * 0.3;
        place(beamCore, 0.8 * flick);
        place(beamGlow, 2.0 * flick);
        if (Math.random() < 0.6) particles.emit(bm.ex, bm.ey, 0, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 10, 2.5, 0.8, 1.8, 0.9, 0.25, 2, 0, false);
      }
    }
  }

  function syncProjectiles(w: World, a: number) {
    const seen = new Set<number>();
    for (const p of w.projectiles) {
      seen.add(p.id);
      let m = projPool.get(p.id);
      if (!m) {
        if (p.kind === "artillery") m = new THREE.Mesh(shellGeo, shellMat);
        else if (p.kind === "rocket") m = new THREE.Mesh(rocketGeo, rocketMat);
        else m = new THREE.Mesh(tracerGeo, p.kind === "deflect" ? deflectMat : tracerMat);
        projPool.set(p.id, m);
        scene.add(m);
      }
      const x = lerp(p.prev.x, p.pos.x, a), y = lerp(p.prev.y, p.pos.y, a), z = lerp(p.prev.z, p.pos.z, a);
      m.position.set(x, y, -z);
      // orient along relative motion
      tmp.set(p.pos.x - p.prev.x, p.pos.y - p.prev.y, -(p.pos.z - p.prev.z));
      if (tmp.lengthSq() > 1e-6) { tmp.add(m.position); m.lookAt(tmp); }
      if (p.kind === "artillery") particles.emit(x, y, -z + 1, 0, 0, 0, 1.6, 0.7, 0.2, 1.4, 0.35, 0, 1.5, true);
      if (p.kind === "rocket") {
        particles.emit(x, y, -z + 1.2, 0, 0, 0, 2.2, 0.9, 0.5, 0.9, 0.18, 0, 0, true);
        particles.emit(x, y, -z + 1.2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 0, 0.35, 0.3, 0.35, 1.4, 0.9, 1, 2.5, true);
      }
    }
    for (const [id, m] of projPool) if (!seen.has(id)) { scene.remove(m); projPool.delete(id); }
  }

  function syncBullets(w: World) {
    let no = 0, nn = 0;
    const s = 1 + Math.sin(time * 30) * 0.15;
    for (const b of w.bullets) {
      if (b.kind === "orb" && no < MAXB) {
        mtx.makeScale(s, s, s).setPosition(b.pos.x, b.pos.y, -b.pos.z);
        orbCore.setMatrixAt(no, mtx);
        orbHalo.setMatrixAt(no, mtx);
        no++;
      } else if (b.kind === "needle" && nn < MAXB) {
        tmp.set(b.pos.x, b.pos.y, -b.pos.z);
        tmp2.set(b.vel.x, b.vel.y, -b.vel.z).normalize();
        quat.setFromUnitVectors(new THREE.Vector3(0, 0, -1), tmp2);
        mtx.compose(tmp, quat, new THREE.Vector3(1, 1, 1));
        needleMesh.setMatrixAt(nn, mtx);
        nn++;
      }
    }
    orbCore.count = orbHalo.count = no;
    needleMesh.count = nn;
    orbCore.instanceMatrix.needsUpdate = orbHalo.instanceMatrix.needsUpdate = needleMesh.instanceMatrix.needsUpdate = true;
  }

  function syncObstacles(w: World, a: number) {
    const seen = new Set<number>();
    for (const o of w.obstacles) {
      seen.add(o.id);
      let g = obstaclePool.get(o.id);
      if (!g) {
        g = o.kind === "spire" ? buildSpire(o.top - GROUND_Y, o.r, o.seed) : buildBeam(o.half, o.r);
        obstaclePool.set(o.id, g);
        scene.add(g);
      }
      const z = lerp(o.prevZ, o.z, a);
      if (o.kind === "spire") g.position.set(o.x, GROUND_Y, -z);
      else g.position.set(o.x, o.y, -z);
    }
    for (const [id, g] of obstaclePool) if (!seen.has(id)) { scene.remove(g); obstaclePool.delete(id); }
  }

  function syncPickups(w: World, a: number) {
    const seen = new Set<number>();
    for (const p of w.pickups) {
      seen.add(p.id);
      let g = pickupPool.get(p.id);
      if (!g) { g = buildPickup(p.kind); pickupPool.set(p.id, g); scene.add(g); }
      g.position.set(lerp(p.prev.x, p.pos.x, a), lerp(p.prev.y, p.pos.y, a), -lerp(p.prev.z, p.pos.z, a));
      g.rotation.y = p.t * 3;
      (g.userData.ring as THREE.Object3D).rotation.x = p.t * 2;
    }
    for (const [id, g] of pickupPool) if (!seen.has(id)) { scene.remove(g); pickupPool.delete(id); }
  }

  return {
    acc: 0,
    render,
    spawnFx,
    dispose: () => {
      window.removeEventListener("resize", resize);
      envRT.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

function lerp(x0: number, x1: number, a: number) { return x0 + (x1 - x0) * a; }
function lerpAngle(a0: number, a1: number, a: number) {
  let d = (a1 - a0) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a0 + d * a;
}
function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }
