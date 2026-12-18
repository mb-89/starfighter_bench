// engine.ts — PERCEPTUAL layer. Reads world state, draws it. Owns no game
// logic: everything here could be deleted and the mission would still play out
// identically in the headless test.
import * as THREE from "three";
import type { World, GameEvent, Enemy } from "../world.ts";
import { ENEMY_KINDS, findEnemy } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { U, hullMaterial, glowMaterial, additive, mulberry } from "./shared.ts";
import { Sky } from "./sky.ts";
import { Post } from "./post.ts";
import { Scenery } from "./scenery.ts";
import { Particles, BeamBatch, SpriteBatch, Billboards, Debris, Lights } from "./fx.ts";
import {
  buildPlayer, buildBoss, buildGate, enemyGeo, rockGeos, slipRingGeo, repairGeo, ammoGeo, GLOW,
  type PlayerModel, type BossModel, type GateModel,
} from "./models.ts";
import { Hud } from "./hud.ts";
import { BOSS_RING_R, BOSS_RING_SQUASH } from "../systems/enemies.ts";
import { aimDir } from "../systems/lockon.ts";

interface View {
  kind: string;
  obj: THREE.Object3D;
  hull: THREE.ShaderMaterial | null;
  glow: THREE.MeshBasicMaterial | null;
  boss: BossModel | null;
  age: number;
  ax: THREE.Vector3; // tumble axis (rocks, mines)
  rate: number;
  emit: number;
}

interface PickView { obj: THREE.Mesh; kind: string; }

export interface FrameInfo {
  gamepad: boolean;
  paused: boolean;
  timeScale: number;
  fxDt: number; // seconds of *game* time this frame (0 while paused)
  screen: string;
}

export interface Engine {
  acc: number; // fixed-timestep accumulator (persisted across HMR of loop/tuning)
  hud: Hud;
  quality: number;
  render: (w: World, T: Tuning, info: FrameInfo, frameDt: number, alpha: number) => void;
  event: (ev: GameEvent, w: World) => void;
  resize: () => void;
  dispose: () => void;
  canvas: HTMLCanvasElement;
  fps: number;
}

const PIXEL_TIERS = [2, 1.5, 1.0, 0.75];
// enemy craft are modelled small and drawn big, so they read at fighting range
const MODEL_SCALE: Partial<Record<string, number>> = { drone: 1.5, interceptor: 1.45, gunship: 1.9, missile: 1.9, bossPod: 1.22 };
const BOSS_SCALE = 1.3;
const TAU = Math.PI * 2;

export function createEngine(parent: HTMLElement): Engine {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.autoClear = false;
  parent.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.3, 2600);
  camera.position.set(0, 4, 15);
  camera.rotation.order = "YXZ";

  const sky = new Sky(renderer);
  const post = new Post(renderer, sky.scene, scene, camera);
  const scenery = new Scenery();
  scene.add(scenery.group);

  const particles = new Particles(7000);
  const beams = new BeamBatch(800);
  const ribbons = new BeamBatch(80, false);
  const sprites = new SpriteBatch(600);
  const boards = new Billboards(30);
  const debris = new Debris(140);
  const lights = new Lights();
  scene.add(debris.mesh, boards.group, particles.mesh, beams.mesh, ribbons.mesh, sprites.mesh);

  // ── player ──
  const ship: PlayerModel = buildPlayer();
  scene.add(ship.root);
  const shieldMat = additive(new THREE.ShaderMaterial({
    side: THREE.FrontSide,
    uniforms: { uHit: { value: 0 }, uColor: { value: new THREE.Color(0.2, 0.9, 2.2) }, uTime: U.uTime, uDir: { value: new THREE.Vector3(0, 0, 1) } },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; varying vec3 vO;
      void main(){ vO = position; vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `uniform float uHit, uTime; uniform vec3 uColor, uDir; varying vec3 vN; varying vec3 vV; varying vec3 vO;
      void main(){
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        // hex-ish cell shimmer
        vec3 p = vO * 5.0;
        float cells = abs(sin(p.x + sin(p.y * 1.7 + uTime * 3.0)) * sin(p.y * 1.15 + p.z) * sin(p.z * 1.3 - uTime * 2.0));
        float lines = smoothstep(0.08, 0.0, cells);
        float side = pow(max(dot(normalize(vO), normalize(uDir)), 0.0), 2.0);
        float a = (fres * 0.9 + lines * 0.5 + side * 1.2) * uHit;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
  })) as THREE.ShaderMaterial;
  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), shieldMat);
  shield.scale.set(4.6, 2.4, 4.8);
  shield.visible = false;
  ship.root.add(shield);

  // ── slipgate ──
  const gate: GateModel = buildGate();
  gate.root.visible = false;
  scene.add(gate.root);

  // ── shared pickup geometry / materials ──
  const ringGeo = slipRingGeo();
  const ringMat = glowMaterial(...GLOW.ring);
  const repGeo = repairGeo();
  const repMat = glowMaterial(0.4, 3.4, 1.0);
  const amGeo = ammoGeo();
  const amMat = glowMaterial(3.6, 1.5, 0.25);

  const views = new Map<number, View>();
  const picks = new Map<number, PickView>();
  const hud = new Hud();
  const rand = mulberry(4242);
  const R = () => rand();
  const RS = () => rand() * 2 - 1;

  // ── render-only state ──
  const S = {
    world: null as World | null,
    time: 0, // fx clock (game seconds)
    dist: 0, // interpolated distance for this frame
    lastDist: 0,
    trauma: 0,
    fovKick: 0,
    flash: 0, flashCol: new THREE.Color(1, 1, 1),
    hurt: 0, shieldFx: 0, glitch: 0, ca: 0,
    muzzle: 0,
    barrelSpin: 0,
    fade: 0, // screen fade-in
    yaw: 0, pitch: 0, roll: 0,
    trailL: [] as number[], trailR: [] as number[],
    wreckBoom: false,
    deathHidden: false,
    beamEmit: 0, washAcc: 0, trailAcc: 0,
    frameMs: 16, slowT: 0, fastT: 0,
    W: 1, H: 1,
    sx: 0, sy: 0,
  };

  const engine: Engine = {
    acc: 0, hud, quality: 1, fps: 60,
    canvas: renderer.domElement,
    render: (w, T, info, frameDt, alpha) => renderWorld(w, T, info, frameDt, alpha),
    event: (ev, w) => onEvent(ev, w),
    resize,
    dispose: () => {
      window.removeEventListener("resize", resize);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };

  // start in the tier the URL asks for (?q=0..3), else a sensible default
  const qp = new URLSearchParams(location.search).get("q");
  engine.quality = qp !== null ? Math.max(0, Math.min(3, parseInt(qp) || 0)) : (window.devicePixelRatio > 1.5 ? 1 : 2);
  if (qp !== null) S.slowT = -1e9; // pinned

  function resize() {
    const W = (S.W = parent.clientWidth || window.innerWidth);
    const H = (S.H = parent.clientHeight || window.innerHeight);
    const pr = Math.min(window.devicePixelRatio || 1, PIXEL_TIERS[engine.quality]);
    renderer.setPixelRatio(pr);
    renderer.setSize(W, H);
    post.setSize(W, H, pr);
    post.bloom.enabled = engine.quality < 3 || pr >= 0.75;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();
  sky.setSector(0);
  scenery.setSector(0);

  // ───────────────────────────────────────────────────────────────────────────
  // effects recipes
  // ───────────────────────────────────────────────────────────────────────────
  function shake(amount: number, x = 0, y = 0, z = 0) {
    // closer = harder
    const d = Math.hypot(x - S.sx, y - S.sy, z);
    const k = 1 / (1 + d * 0.012);
    S.trauma = Math.min(1, S.trauma + amount * k);
  }

  function sparks(x: number, y: number, zAbs: number, n: number, speed: number, r: number, g: number, b: number, vz0 = 0, size = 0.5, life = 0.7) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, c = R() * 2 - 1, s = Math.sqrt(1 - c * c);
      const sp = speed * (0.25 + R() * 0.9);
      particles.spawn(x, y, zAbs, s * Math.cos(a) * sp, s * Math.sin(a) * sp, c * sp + vz0, life * (0.5 + R()), size * (0.6 + R() * 0.8), r, g, b, 0.9 + R(), 0);
    }
  }

  function explode(x: number, y: number, z: number, size: number, hot: [number, number, number], w: World, rocky = false) {
    const zAbs = S.dist + z;
    const drift = w.speed * 0.45;
    // a blast right in front of the lens would white the frame out: the closer
    // it is, the more it's held back
    const near = clamp((z + 18) / 80, 0.22, 1);
    const r = hot[0] * near, g = hot[1] * near, b = hot[2] * near;
    if (!rocky) {
      boards.spawn(1, x, y, zAbs, size * 2, size * 10, 0.3, r * 1.6 + 1.5 * near, g * 1.6 + 1.2 * near, b * 1.6 + 0.9 * near);
      boards.spawn(0, x, y, zAbs, size * 2, size * 15, 0.45 + size * 0.1, r * 0.8, g * 0.8, b * 0.8);
      // fireball: fat, slow, growing puffs
      const n = Math.round(12 * size);
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, c = R() * 2 - 1, s = Math.sqrt(1 - c * c);
        const sp = (5 + R() * 20) * Math.sqrt(size);
        particles.spawn(x + RS() * size, y + RS() * size, zAbs + RS() * size, s * Math.cos(a) * sp, s * Math.sin(a) * sp, c * sp + drift,
          0.35 + R() * 0.55 + size * 0.08, (1.6 + R() * 2.2) * size, r, g, b, 2.6, 1.4);
      }
      sparks(x, y, zAbs, Math.round(22 * size), 70 + size * 25, r * 1.2 + 0.6, g * 1.4 + 0.6, b + 0.4, drift, 0.45, 0.8);
      // lingering embers
      for (let i = 0; i < Math.round(7 * size); i++) {
        particles.spawn(x + RS() * size * 2, y + RS() * size * 2, zAbs, RS() * 9, RS() * 9, RS() * 9 + drift, 1 + R() * 1.2, 0.5 + R() * 0.5, r, g * 0.5, b * 0.3, 0.6, 0);
      }
      lights.flash(x, y, zAbs, r * 3 * size, g * 3 * size, b * 3 * size, 0.4);
    } else {
      boards.spawn(1, x, y, zAbs, size, size * 5, 0.2, 1.2, 1.0, 0.8);
      sparks(x, y, zAbs, Math.round(14 * size), 30 + size * 10, 0.7, 0.6, 0.5, drift * 0.4, 0.7, 0.9);
    }
    debris.spawn(x, y, zAbs, Math.round((rocky ? 6 : 4) * size), 26 + size * 8, (rocky ? 0.6 : 0.42) * size, R);
    shake(0.12 * size, x, y, z);
  }

  function onEvent(ev: GameEvent, w: World) {
    hud.event(ev, w);
    const x = ev.x ?? 0, y = ev.y ?? 0, z = ev.z ?? 0;
    const zAbs = S.dist + z;
    switch (ev.kind) {
      case "gatling":
        S.muzzle = 0.045;
        S.trauma = Math.min(1, S.trauma + 0.012);
        if (R() < 0.5) particles.spawn(x + RS() * 0.2, y, S.dist + 4, RS() * 14, RS() * 14, w.speed + 60 + R() * 60, 0.12 + R() * 0.1, 0.3, 0.8, 1.8, 2.4, 3, 0);
        break;
      case "artyLaunch":
        boards.spawn(1, x, y, S.dist + 5, 1, 9, 0.16, 4.5, 3.0, 1.4);
        boards.spawn(0, x, y, S.dist + 6, 1, 7, 0.3, 2.4, 1.4, 0.5);
        sparks(x, y, S.dist + 5, 16, 40, 3.5, 2.0, 0.6, w.speed + 60, 0.4, 0.3);
        S.trauma = Math.min(1, S.trauma + 0.32);
        S.fovKick += 3.5;
        lights.flash(x, y, S.dist + 3, 5, 3.4, 1.4, 0.2);
        break;
      case "artyImpact":
        explode(x, y, z, 2.6, [3.4, 1.7, 0.4], w);
        boards.spawn(0, x, y, zAbs, 3, 30, 0.7, 2.0, 1.1, 0.35);
        S.flash = Math.max(S.flash, 0.1 / (1 + z * 0.01));
        break;
      case "shellEject":
        // the spent casing tumbles away, glinting
        particles.spawn(x + 0.7, y + 0.3, S.dist + 1, 10 + R() * 5, 9 + R() * 4, w.speed - 25, 0.8, 0.34, 3.0, 2.0, 0.6, 0.4, 0);
        break;
      case "rocketLaunch":
        boards.spawn(1, x, y, S.dist + 2, 0.5, 4, 0.14, 3.6, 2.4, 1.2);
        S.trauma = Math.min(1, S.trauma + 0.06);
        break;
      case "rocketImpact":
        explode(x, y, z, 1.6, [3.6, 1.5, 0.35], w);
        break;
      case "enemyHit":
        sparks(x, y, zAbs, 4, 34, ev.a ? 0.6 : 3.2, ev.a ? 2.2 : 2.2, ev.a ? 3.4 : 1.0, w.speed * 0.6, 0.4, 0.3);
        boards.spawn(1, x, y, zAbs, 0.4, 2.6, 0.1, ev.a ? 0.6 : 2.6, ev.a ? 2.0 : 2.0, ev.a ? 3.0 : 1.2);
        break;
      case "shieldPing":
        boards.spawn(0, x, y, zAbs - 9, 4, 13, 0.35, 0.5, 1.8, 3.4);
        break;
      case "enemyDie": {
        const kind = ENEMY_KINDS[ev.b ?? 0];
        const size = ev.a ?? 1;
        if (kind === "asteroid") explode(x, y, z, size, [1, 0.8, 0.6], w, true);
        else if (kind === "mine") { explode(x, y, z, size, [3.8, 0.9, 0.2], w); boards.spawn(0, x, y, zAbs, 2, 16, 0.5, 3.0, 0.8, 0.2); }
        else explode(x, y, z, size, kind === "gunship" || kind === "bossPod" ? [3.6, 1.5, 0.4] : [3.4, 0.9, 1.1], w);
        if (size > 2) { S.flash = Math.max(S.flash, 0.12); boards.spawn(0, x, y, zAbs, 3, 36, 0.8, 2.2, 1.2, 0.5); }
        break;
      }
      case "enemyFire":
        boards.spawn(1, x, y, zAbs, 0.5, ev.a ? 5 : 3.2, 0.13, 3.6, ev.a ? 1.4 : 0.4, ev.a ? 0.3 : 1.4);
        break;
      case "missileLaunch":
        boards.spawn(1, x, y, zAbs, 0.5, 4, 0.2, 3.6, 1.6, 0.4);
        break;
      case "mineArm":
        boards.spawn(1, x, y, zAbs, 1, 7, 0.3, 4.5, 0.4, 0.1);
        break;
      case "playerHit": {
        const amt = (ev.a ?? 10) / 30;
        S.trauma = Math.min(1, S.trauma + 0.3 + amt * 0.5);
        S.ca = Math.max(S.ca, 0.008 + amt * 0.01);
        S.glitch = Math.max(S.glitch, 0.35 + amt * 0.5);
        if (ev.b) {
          S.shieldFx = 1;
          shieldMat.uniforms.uHit.value = 1.3;
          (shieldMat.uniforms.uDir.value as THREE.Vector3).set(x, y, -3).normalize();
        } else {
          S.hurt = 1;
          sparks(S.sx, S.sy, S.dist + 0.5, 22, 30, 3.4, 1.4, 0.4, w.speed, 0.45, 0.6);
        }
        break;
      }
      case "shieldBreak":
        boards.spawn(0, S.sx, S.sy, S.dist, 2, 22, 0.5, 0.4, 1.6, 3.4);
        sparks(S.sx, S.sy, S.dist, 30, 40, 0.5, 2.0, 3.6, w.speed, 0.4, 0.6);
        S.glitch = 1; S.flash = Math.max(S.flash, 0.12); S.flashCol.setRGB(0.4, 0.8, 1);
        break;
      case "shieldUp":
        shieldMat.uniforms.uHit.value = 0.7;
        (shieldMat.uniforms.uDir.value as THREE.Vector3).set(0, 1, 0);
        break;
      case "playerDie":
        explode(x, y, 0, 2.2, [3.6, 1.6, 0.4], w);
        S.trauma = 1; S.flash = 0.35; S.flashCol.setRGB(1, 0.8, 0.6);
        S.wreckBoom = false; S.deathHidden = false;
        break;
      case "roll":
        sparks(S.sx, S.sy, S.dist + 1, 8, 18, 0.5, 2.0, 3.4, w.speed, 0.35, 0.3);
        break;
      case "deflect":
        boards.spawn(1, x, y, S.dist + 2, 1, 7, 0.18, 1.2, 3.2, 4.2);
        boards.spawn(0, x, y, S.dist + 2, 1, 8, 0.28, 0.6, 2.2, 3.6);
        sparks(x, y, S.dist + 2, 12, 50, 1.0, 3.0, 4.0, w.speed, 0.4, 0.3);
        shieldMat.uniforms.uHit.value = 1;
        break;
      case "pickup": {
        const c: [number, number, number] = ev.a ? [3.6, 1.6, 0.3] : [0.5, 3.4, 1.1];
        boards.spawn(0, S.sx, S.sy, S.dist, 1, 12, 0.4, ...c);
        sparks(S.sx, S.sy, S.dist + 1, 18, 26, ...c, w.speed, 0.4, 0.5);
        S.flash = Math.max(S.flash, 0.06); S.flashCol.setRGB(c[0] / 3.6, c[1] / 3.6, c[2] / 3.6);
        break;
      }
      case "ringPass":
        boards.spawn(0, x, y, S.dist, 7, 20, 0.45, 3.6, 2.2, 0.5);
        boards.spawn(1, x, y, S.dist, 3, 13, 0.25, 2.4, 1.6, 0.5);
        sparks(x, y, S.dist + 1, 26, 46, 3.6, 2.4, 0.6, w.speed * 0.8, 0.45, 0.6);
        S.fovKick += 5;
        break;
      case "ringPerfect":
        S.flash = 0.3; S.flashCol.setRGB(1, 0.75, 0.3);
        break;
      case "sector":
        if (sky.sector !== (ev.a ?? 0)) { sky.setSector(ev.a ?? 0); scenery.setSector(ev.a ?? 0); }
        break;
      case "gateSpawn":
        gate.root.visible = true;
        break;
      case "warpStart":
        S.flash = 0.9; S.flashCol.setRGB(0.6, 0.9, 1);
        S.trauma = Math.min(1, S.trauma + 0.6);
        gate.root.visible = false;
        break;
      case "warpMid":
        S.flash = 0.9; S.flashCol.setRGB(1, 1, 1);
        sky.setSector(ev.a ?? 0);
        scenery.setSector(ev.a ?? 0);
        break;
      case "warpEnd":
        S.flash = 0.7; S.flashCol.setRGB(1, 1, 1);
        S.trauma = Math.min(1, S.trauma + 0.5);
        boards.spawn(0, S.sx, S.sy, S.dist - 4, 4, 70, 0.9, 1.5, 2.4, 3.2);
        break;
      case "bossPhase":
        S.flash = 0.45; S.flashCol.setRGB(1, 0.4, 0.3);
        S.trauma = Math.min(1, S.trauma + 0.7);
        break;
      case "bossBeam":
        S.trauma = Math.min(1, S.trauma + 0.6);
        S.flash = Math.max(S.flash, 0.25); S.flashCol.setRGB(1, 0.5, 0.35);
        break;
      case "bossDying":
        S.flash = 0.7; S.flashCol.setRGB(1, 0.9, 0.8);
        S.trauma = 1;
        break;
      case "bossBoom":
        explode(x, y, z, 1.4 + (ev.a ?? 1), [3.6, 1.5, 0.5], w);
        break;
      case "bossDie":
        for (let i = 0; i < 5; i++) explode(x + RS() * 12, y + RS() * 10, z + RS() * 6, 4 + R() * 2, [3.8, 1.8, 0.6], w);
        for (let i = 0; i < 4; i++) boards.spawn(0, x, y, zAbs, 6, 90 + i * 60, 1.1 + i * 0.5, 3.0 - i * 0.5, 1.6, 0.8 + i * 0.4);
        sparks(x, y, zAbs, 260, 150, 4, 2.6, 1.2, w.speed * 0.4, 0.7, 2.2);
        debris.spawn(x, y, zAbs, 60, 70, 2.2, R);
        S.flash = 0.9; S.flashCol.setRGB(1, 0.95, 0.85);
        S.trauma = 1;
        break;
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // entity views
  // ───────────────────────────────────────────────────────────────────────────
  function makeView(e: Enemy): View {
    const v: View = { kind: e.kind, obj: new THREE.Group(), hull: null, glow: null, boss: null, age: 0, ax: new THREE.Vector3(RS(), RS(), RS()).normalize(), rate: 0.3 + R() * 1.1, emit: 0 };
    if (e.kind === "boss") {
      v.boss = buildBoss(BOSS_RING_R / BOSS_SCALE, BOSS_RING_SQUASH);
      v.obj = v.boss.root;
      v.obj.scale.setScalar(BOSS_SCALE);
      v.hull = v.boss.hull;
    } else if (e.kind === "asteroid") {
      const geos = rockGeos();
      v.hull = hullMaterial({ gloss: 0.15 });
      const m = new THREE.Mesh(geos[(e.id + e.variant) % geos.length], v.hull);
      m.scale.setScalar(e.radius * 1.08);
      m.quaternion.setFromAxisAngle(v.ax, R() * TAU);
      v.obj = m;
    } else {
      const g = enemyGeo(e.kind);
      v.hull = hullMaterial({ gloss: g.gloss, panel: g.panel, fill: 0.75, fogNear: e.kind === "bossPod" ? 420 : 250, fogFar: e.kind === "bossPod" ? 760 : 440 });
      v.obj.add(new THREE.Mesh(g.hull, v.hull));
      if (g.glow) {
        v.glow = glowMaterial(...g.glowCol, { side: THREE.DoubleSide });
        v.obj.add(new THREE.Mesh(g.glow, v.glow));
      }
      v.obj.scale.setScalar(MODEL_SCALE[e.kind] ?? 1);
    }
    v.hull.uniforms.uFade.value = 0;
    scene.add(v.obj);
    return v;
  }

  function dropView(v: View) {
    scene.remove(v.obj);
    v.hull?.dispose();
    v.glow?.dispose();
    if (v.boss) { v.boss.eye.dispose(); v.boss.trim.dispose(); }
  }

  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
  const _eye = new THREE.Vector3(), _tgt = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _zAxis = new THREE.Vector3(0, 0, 1);

  function syncEnemies(w: World, a: number, dt: number) {
    const seen = new Set<number>();
    for (const e of w.enemies) {
      if (!e.alive) continue;
      seen.add(e.id);
      let v = views.get(e.id);
      if (!v || v.kind !== e.kind) { if (v) dropView(v); v = makeView(e); views.set(e.id, v); }
      v.age += dt;
      const x = e.prev.x + (e.pos.x - e.prev.x) * a;
      const y = e.prev.y + (e.pos.y - e.prev.y) * a;
      const z = e.prev.z + (e.pos.z - e.prev.z) * a;
      v.obj.position.set(x, y, -z);
      if (v.hull) {
        // big hulls only blush when hit: a full white flash on something that size blinds
        v.hull.uniforms.uFlash.value = Math.max(0, Math.min(1, e.hitFlash / 0.1)) * (e.kind === "boss" ? 0.16 : e.kind === "bossPod" || e.kind === "gunship" ? 0.4 : 0.85);
        v.hull.uniforms.uFade.value = Math.min(1, v.age / 0.45);
      }

      switch (e.kind) {
        case "drone": case "interceptor": case "gunship": case "missile": {
          // fly along the path when moving fast, otherwise square up to the player
          const sp = Math.hypot(e.vel.x, e.vel.y, e.vel.z);
          _eye.set(x, y, -z);
          if (sp > 24 || e.kind === "missile") _tgt.set(x - e.vel.x, y - e.vel.y, -z + e.vel.z);
          else _tgt.set(x - (S.sx - x) * 0.6, y - (S.sy - y) * 0.6, -z - z);
          _m.lookAt(_tgt, _eye, _up);
          _q.setFromRotationMatrix(_m);
          const bank = Math.max(-0.9, Math.min(0.9, e.vel.x * 0.03)) * (sp > 24 && e.vel.z > 0 ? -1 : 1);
          _q2.setFromAxisAngle(_zAxis, e.kind === "missile" ? v.age * 6 : bank);
          _q.multiply(_q2);
          if (v.age < 0.05) v.obj.quaternion.copy(_q); else v.obj.quaternion.slerp(_q, 1 - Math.exp(-7 * dt));
          if (v.glow) {
            const pulse = e.kind === "gunship" ? 0.8 + 0.2 * Math.sin(S.time * 9) : 1;
            const col = enemyGeo(e.kind).glowCol;
            v.glow.color.setRGB(col[0] * pulse, col[1] * pulse, col[2] * pulse);
          }
          if (e.kind === "missile") {
            v.emit += dt * 70;
            while (v.emit >= 1) {
              v.emit -= 1;
              particles.spawn(x + RS() * 0.2, y + RS() * 0.2, S.dist + z + 1.2, RS() * 3, RS() * 3, w.speed * 0.2, 0.5 + R() * 0.3, 1.1, 3.2, 1.0, 0.25, 2, 1.2);
            }
            sprites.add(x, y, -z, 3.2, 3.6, 1.2, 0.3);
          }
          break;
        }
        case "asteroid":
          _q.setFromAxisAngle(v.ax, v.rate * dt);
          v.obj.quaternion.premultiply(_q);
          break;
        case "mine": {
          _q.setFromAxisAngle(v.ax, 0.6 * dt);
          v.obj.quaternion.premultiply(_q);
          const armed = e.fuse > 0;
          const p = armed ? 0.5 + 0.5 * Math.sin(S.time * 60) : 0.55 + 0.45 * Math.sin(S.time * 3 + e.id);
          v.glow!.color.setRGB(4.5 * p + 0.4, 0.5 * p, 0.15 * p);
          sprites.add(x, y, -z, armed ? 9 : 4.5, 2.2 * p, 0.25 * p, 0.08 * p);
          break;
        }
        case "bossPod": {
          _eye.set(x, y, -z); _tgt.set(S.sx, S.sy, 0);
          _m.lookAt(_tgt, _eye, _up); // built facing +z, so +z goes to the ship
          v.obj.quaternion.setFromRotationMatrix(_m);
          const charge = e.fireCd < 0.5 ? 1.8 : 1;
          v.glow!.color.setRGB(GLOW.enemyHot[0] * charge, GLOW.enemyHot[1] * charge, GLOW.enemyHot[2] * charge);
          break;
        }
        case "boss": {
          const B = w.boss, bm = v.boss!;
          bm.ring.rotation.z = e.spin;
          for (const p of bm.petals) p.rotation.y = -B.open * 1.2;
          // the eye: sullen while shielded, furious once exposed, white while it charges
          let er = 1.6, eg = 0.16, eb = 0.5;
          if (B.phase >= 2) { er = 3.0; eg = 0.62; eb = 0.2; }
          if (B.phase === 3) { er = 3.6; eg = 0.35 + 0.3 * Math.sin(S.time * 14); eb = 0.12; }
          if (B.beam === 1) { const k = Math.min(1, B.beamT / 1.5); er += 2 * k; eg += 2.4 * k; eb += 2 * k; }
          if (B.beam === 2) { er = 5; eg = 3.6; eb = 2.6; }
          if (B.phase === 4) { const f = 0.5 + 0.5 * Math.sin(S.time * 40); er = 8 * f; eg = 5 * f; eb = 2 * f; }
          bm.eye.color.setRGB(er, eg, eb);
          const tp = B.phase === 3 ? 1.6 + Math.sin(S.time * 10) * 0.6 : 1;
          bm.trim.color.setRGB(1.8 * tp, 0.15 * tp, 0.45 * tp);
          v.obj.rotation.set(Math.sin(S.time * 0.5) * 0.04, Math.sin(S.time * 0.37) * 0.06, B.phase === 4 ? Math.sin(S.time * 23) * 0.05 : 0);
          sprites.add(x, y, -z + 10, 24 + (B.beam ? 10 : 0), er * 0.1, eg * 0.1, eb * 0.1);
          drawBeam(w, e, x, y, z, dt);
          break;
        }
      }
    }
    for (const [id, v] of views) if (!seen.has(id)) { dropView(v); views.delete(id); }
  }

  function drawBeam(w: World, e: Enemy, x: number, y: number, z: number, dt: number) {
    const B = w.boss;
    if (B.beam === 0) return;
    const cam = camera.position;
    const ex = x, ey = y, ez = -(z - 10);
    const tx = B.beamX, ty = B.beamY, tz = 30;
    if (B.beam === 1) {
      const k = Math.min(1, B.beamT / 1.5);
      const fl = 0.6 + 0.4 * Math.sin(S.time * (30 + k * 60));
      beams.add(cam, ex, ey, ez, tx, ty, tz, 0.25 + k * 0.5, 3.5 * fl, 0.5 * fl, 0.4 * fl);
      sprites.add(ex, ey, ez, 10 + k * 18, 1.6 * k + 0.6, 0.8 * k + 0.15, 0.5 * k + 0.1);
      // motes drawn into the eye
      if (R() < 0.6) {
        const a = R() * TAU, r = 14 + R() * 10;
        particles.spawn(ex + Math.cos(a) * r, ey + Math.sin(a) * r, S.dist - ez + 2, -Math.cos(a) * r * 2.2, -Math.sin(a) * r * 2.2, w.speed, 0.42, 0.8, 4, 1.4, 0.6, 0.1, 0);
      }
    } else {
      const fl = 0.85 + 0.15 * Math.sin(S.time * 90);
      // drawn from your end back to the eye, dimmed at your end, so the part
      // that passes the canopy doesn't wash the whole screen out
      beams.add(cam, tx, ty, tz, ex, ey, ez, 7.5 * fl, 0.7, 0.09, 0.05, 0.3);
      beams.add(cam, tx, ty, tz, ex, ey, ez, 3.4 * fl, 2.0, 0.45, 0.16, 0.3);
      beams.add(cam, tx, ty, tz, ex, ey, ez, 1.2, 3.2, 2.4, 1.8, 0.35);
      sprites.add(ex, ey, ez, 30, 2.4, 1.1, 0.5);
      S.trauma = Math.min(1, S.trauma + dt * 1.4);
      S.beamEmit += dt * 120;
      while (S.beamEmit >= 1) {
        S.beamEmit -= 1;
        const t = R();
        const px = ex + (tx - ex) * t, py = ey + (ty - ey) * t, pz = ez + (tz - ez) * t;
        particles.spawn(px, py, S.dist - pz, RS() * 22, RS() * 22, w.speed * 0.3, 0.3 + R() * 0.3, 0.7, 4.5, 1.6, 0.5, 1.5, 0);
      }
      const L = U.uLCol.value[2], P = U.uLPos.value[2];
      P.set(tx, ty, 2); L.setRGB(4, 1.0, 0.45);
    }
  }

  function syncProjectiles(w: World, a: number, dt: number) {
    const cam = camera.position;
    for (const p of w.projectiles) {
      const x = p.prev.x + (p.pos.x - p.prev.x) * a;
      const y = p.prev.y + (p.pos.y - p.prev.y) * a;
      const z = p.prev.z + (p.pos.z - p.prev.z) * a;
      const vx = p.vel.x, vy = p.vel.y, vz = p.vel.z;
      if (p.kind === "gatling") {
        const k = Math.min(0.024, p.age + 0.004);
        beams.add(cam, x - vx * k, y - vy * k, -(z - vz * k), x, y, -z, 0.42, 0.7, 2.9, 3.4);
      } else if (p.kind === "deflect") {
        const k = 0.03;
        beams.add(cam, x - vx * k, y - vy * k, -(z - vz * k), x, y, -z, 1.1, 2.0, 4.2, 5.0);
        sprites.add(x, y, -z, 3, 1.4, 3.4, 4.2);
      } else if (p.kind === "artillery") {
        const k = 0.05;
        beams.add(cam, x - vx * k, y - vy * k, -(z - vz * k), x, y, -z, 1.7, 4.2, 2.2, 0.6);
        sprites.add(x, y, -z, 5.5, 4.6, 2.8, 1.0);
        for (let i = 0; i < 2; i++) particles.spawn(x + RS() * 0.3, y + RS() * 0.3, S.dist + z - R() * 2, RS() * 5, RS() * 5, w.speed * 0.5, 0.35 + R() * 0.25, 1.4, 3.4, 1.5, 0.3, 2, 0.8);
      } else {
        const k = 0.02;
        beams.add(cam, x - vx * k, y - vy * k, -(z - vz * k), x, y, -z, 0.7, 4, 3, 2);
        sprites.add(x, y, -z, 2.4, 4.2, 2.6, 1.2);
        // smoke that hangs where the rocket was: this is what draws the curl
        for (let i = 0; i < 2; i++) {
          const t = R();
          particles.spawn(x - vx * dt * t + RS() * 0.15, y - vy * dt * t + RS() * 0.15, S.dist + z - vz * dt * t, RS() * 2.5, RS() * 2.5, w.speed * 0.25, 0.55 + R() * 0.45, 0.95, 2.6, 1.15, 0.3, 2.5, 1.6);
        }
      }
    }
    for (const b of w.bolts) {
      const x = b.prev.x + (b.pos.x - b.prev.x) * a;
      const y = b.prev.y + (b.pos.y - b.prev.y) * a;
      const z = b.prev.z + (b.pos.z - b.prev.z) * a;
      const k = 0.038;
      if (b.hue) {
        beams.add(cam, x - b.vel.x * k, y - b.vel.y * k, -(z - b.vel.z * k), x, y, -z, 1.4, 3.4, 0.95, 0.12);
        sprites.add(x, y, -z, 3.4, 2.2, 0.65, 0.1);
      } else {
        beams.add(cam, x - b.vel.x * k, y - b.vel.y * k, -(z - b.vel.z * k), x, y, -z, 1.4, 3.2, 0.25, 1.0);
        sprites.add(x, y, -z, 3.2, 2.6, 0.3, 0.9);
      }
    }
  }

  function syncPickups(w: World, a: number) {
    const seen = new Set<number>();
    for (const p of w.pickups) {
      seen.add(p.id);
      let v = picks.get(p.id);
      if (!v) {
        const mesh = p.kind === "ring" ? new THREE.Mesh(ringGeo, ringMat) : p.kind === "repair" ? new THREE.Mesh(repGeo, repMat) : new THREE.Mesh(amGeo, amMat);
        v = { obj: mesh, kind: p.kind };
        scene.add(mesh);
        picks.set(p.id, v);
      }
      const x = p.prev.x + (p.pos.x - p.prev.x) * a;
      const y = p.prev.y + (p.pos.y - p.prev.y) * a;
      const z = p.prev.z + (p.pos.z - p.prev.z) * a;
      v.obj.position.set(x, y, -z);
      if (p.kind === "ring") {
        v.obj.rotation.z = S.time * 0.8 + p.chain;
        const s = 1 + 0.04 * Math.sin(S.time * 6 + p.chain);
        v.obj.scale.setScalar(s);
        // fade in out of the distance
        v.obj.visible = z < 420;
      } else {
        v.obj.rotation.set(S.time * 1.6, S.time * 2.3, 0);
        const c = p.kind === "repair" ? [0.4, 3.0, 1.0] : [3.4, 1.4, 0.3];
        const pulse = 0.7 + 0.3 * Math.sin(S.time * 8);
        sprites.add(x, y, -z, 6.5, c[0] * 0.5 * pulse, c[1] * 0.5 * pulse, c[2] * 0.5 * pulse);
      }
    }
    for (const [id, v] of picks) if (!seen.has(id)) { scene.remove(v.obj); picks.delete(id); }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // the frame
  // ───────────────────────────────────────────────────────────────────────────
  const _v = new THREE.Vector3();
  const aimNear = { x: 0, y: 0, z: 0 }, aimFar = { x: 0, y: 0, z: 0 };
  const _ad = { x: 0, y: 0, z: 1 };

  function project(x: number, y: number, z: number, out: { x: number; y: number }): boolean {
    _v.set(x, y, z).project(camera);
    out.x = (_v.x * 0.5 + 0.5) * S.W;
    out.y = (-_v.y * 0.5 + 0.5) * S.H;
    return _v.z < 1 && _v.z > -1;
  }

  function renderWorld(w: World, T: Tuning, info: FrameInfo, frameDt: number, alpha: number) {
    const rdt = Math.min(frameDt, 0.05);
    const dt = Math.min(info.fxDt, 0.05);
    const a = T.interpolate ? alpha : 1;

    // a fresh world (new run / respawn): forget everything tied to the old one
    if (S.world !== w) {
      S.world = w;
      for (const v of views.values()) dropView(v);
      views.clear();
      for (const v of picks.values()) scene.remove(v.obj);
      picks.clear();
      S.trailL.length = 0; S.trailR.length = 0;
      S.lastDist = w.distance;
      S.fade = 0; S.hurt = 0; S.glitch = 0; S.wreckBoom = false; S.deathHidden = false;
      gate.root.visible = false;
      ship.root.visible = true;
      if (sky.sector !== w.director.sector) { sky.setSector(w.director.sector); scenery.setSector(w.director.sector); }
    }

    adaptQuality(frameDt, info);

    S.time += dt;
    U.uTime.value = S.time;
    S.dist = w.distance - (1 - a) * w.speed * (1 / 120);
    particles.uniforms.uTime.value = S.time;
    particles.uniforms.uDist.value = S.dist;

    const d = w.director;
    const warp = d.warpT >= 0 ? Math.sin(Math.min(1, d.warpT / T.warpDuration) * Math.PI) : 0;
    const warpIn = d.warpT >= 0 ? Math.min(1, d.warpT * 3) * Math.min(1, (T.warpDuration - d.warpT) * 2.5) : 0;

    // ── ship transform (interpolated between the last two sim ticks) ──
    const sh = w.ship;
    const sx = (S.sx = lerp(sh.prevPos.x, sh.pos.x, a));
    const sy = (S.sy = lerp(sh.prevPos.y, sh.pos.y, a));
    const sroll = lerp(sh.prevRoll, sh.roll, a);
    const spitch = lerp(sh.prevPitch, sh.pitch, a);
    const yaw = lerp(sh.prevAimYaw, sh.aimYaw, a);
    const pit = lerp(sh.prevAimPitch, sh.aimPitch, a);
    const pl = w.player;
    ship.root.position.set(sx, sy, 0);
    ship.root.rotation.set(pit * 1.15 + spitch * 0.55, -yaw * 1.35, sroll, "YXZ");
    const boostF = clamp((w.speed - T.cruiseSpeed) / Math.max(1, T.boostSpeed - T.cruiseSpeed), 0, 1);
    const brakeF = clamp((T.cruiseSpeed - w.speed) / Math.max(1, T.cruiseSpeed - T.brakeSpeed), 0, 1);

    // engines: flame length and colour follow the throttle
    const power = clamp(boostF + warpIn * 1.5, 0, 2.5);
    ship.flameMat.uniforms.uPower.value = power;
    for (const f of ship.flames) f.scale.set(1 + power * 0.25, 1 + power * 0.25, (0.75 - brakeF * 0.45 + power * 1.7) * (0.94 + 0.06 * Math.sin(S.time * 50)));
    ship.nozzle.color.setRGB(GLOW.engine[0] * (0.6 + power * 1.2), GLOW.engine[1] * (0.6 + power * 0.5), GLOW.engine[2] * (0.6 + power * 0.3));
    S.barrelSpin += w.weapons.gatlingSpool * 42 * dt;
    ship.barrels.rotation.z = S.barrelSpin;
    // gun heat makes the barrels glow
    const heat = w.weapons.heat;
    (ship.hull.uniforms.uGlow.value as THREE.Color).setRGB(0, 0, 0);

    // death: burn, tumble, then go up properly
    if (!pl.alive) {
      if (pl.deadT < 0.95) {
        for (let i = 0; i < 3; i++) particles.spawn(sx + RS(), sy + RS(), S.dist + RS(), RS() * 8, RS() * 8 + 6, w.speed * 0.3, 0.5 + R() * 0.4, 2.2, 3.6, 1.4, 0.3, 2, 1.2);
      } else if (!S.wreckBoom) {
        S.wreckBoom = true;
        explode(sx, sy, 0, 3.4, [3.8, 1.8, 0.5], w);
        debris.spawn(sx, sy, S.dist, 26, 50, 0.9, R);
        S.flash = 0.45; S.flashCol.setRGB(1, 0.8, 0.6);
        ship.root.visible = false;
      }
    } else if (!ship.root.visible) ship.root.visible = true;

    // shield bubble
    const sh2 = shieldMat.uniforms.uHit;
    sh2.value = Math.max(0, sh2.value - rdt * 2.6);
    if (sh.rolling) sh2.value = Math.max(sh2.value, 0.55);
    shield.visible = sh2.value > 0.01 && pl.alive;

    // ── camera: chase, lead, lean, kick, shake ──
    S.trauma = Math.max(0, S.trauma - T.shakeDecay * rdt);
    const tr = S.trauma * S.trauma * T.shakeAmount;
    const t = S.time * 31;
    const shx = (Math.sin(t * 1.3) + Math.sin(t * 2.9 + 1.7)) * 0.5 * tr;
    const shy = (Math.sin(t * 1.7 + 4.1) + Math.sin(t * 3.3)) * 0.5 * tr;
    const k = 1 - Math.exp(-T.camLerp * rdt);
    const portrait = S.W < S.H;
    const camDist = T.camDistance * (portrait ? 1.25 : 1) - boostF * 1.6 + brakeF * 1.6;
    const ctX = sx * T.camFollowX;
    const ctY = sy * T.camFollowY + T.camHeight;
    camera.position.x += (ctX - camera.position.x) * k;
    camera.position.y += (ctY - camera.position.y) * k;
    camera.position.z += (camDist - camera.position.z) * k;
    _tgt.set(sx * 0.78 + yaw * 26, sy * 0.8 + 1.0 + pit * 22, -60);
    _eye.copy(camera.position);
    _eye.x += shx; _eye.y += shy;
    _m.lookAt(_eye, _tgt, _up);
    camera.quaternion.setFromRotationMatrix(_m);
    // route curvature (sky turns) + ship lean + shake roll
    const dd = S.dist;
    S.yaw = Math.sin(dd * 0.0011) * 0.55 + Math.sin(dd * 0.00037 + 1) * 0.8;
    S.pitch = Math.sin(dd * 0.0008 + 2) * 0.16;
    const turn = Math.cos(dd * 0.0011) * 0.55 * 0.0011 + Math.cos(dd * 0.00037 + 1) * 0.8 * 0.00037;
    S.roll = turn * 160;
    const camRoll = S.roll * 0.5 + clamp(sroll, -1, 1) * T.camRollFromBank + Math.sin(t * 2.1) * tr * 0.02;
    _q.setFromAxisAngle(_zAxis, camRoll);
    camera.quaternion.multiply(_q);
    const cx = camera.position.x, cy = camera.position.y;
    camera.position.x += shx; camera.position.y += shy;

    S.fovKick = Math.max(0, S.fovKick - S.fovKick * 6 * rdt);
    let fovTarget = T.fovBase + boostF * T.fovBoostKick + warp * T.fovWarpKick - brakeF * 5 + S.fovKick;
    const fk = 1 - Math.exp(-T.fovResponse * rdt);
    let fov = (camera.userData.fov ?? T.fovBase) as number;
    fov += (fovTarget - fov) * fk;
    camera.userData.fov = fov;
    // keep the horizontal view usable on portrait phones
    camera.fov = portrait ? Math.min(105, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) / Math.max(0.45, camera.aspect * 0.78)) * 180) / Math.PI) : fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const px = S.H / (2 * Math.tan((camera.fov * Math.PI) / 360));
    particles.uniforms.uPx.value = px * renderer.getPixelRatio();
    sprites.uniforms.uPx.value = px * renderer.getPixelRatio();

    sky.dim = 1 - warpIn * 0.88; // the tunnel replaces the sky while you are in the gate
    sky.update(camera, S.yaw, S.pitch, S.roll);
    scenery.update(S.dist, w.speed, dt, camera.position, warpIn, boostF);

    // gate
    if (d.gateZ > 0) {
      gate.root.visible = true;
      gate.root.position.set(0, 0, -(d.gateZ - (1 - a) * w.speed / 120));
      gate.root.rotation.z = S.time * 0.05;
      gate.portal.uniforms.uPower.value = 0.8 + 0.2 * Math.sin(S.time * 3);
    } else if (gate.root.visible && d.warpT < 0) gate.root.visible = false;

    // ── per-frame batches ──
    beams.begin(); ribbons.begin(); sprites.begin();
    syncEnemies(w, a, dt);
    syncProjectiles(w, a, dt);
    syncPickups(w, a);

    // muzzle flash
    S.muzzle = Math.max(0, S.muzzle - dt);
    let lr = 0.25 + power * 0.5, lg = 1.0 + power * 0.8, lb = 2.0 + power;
    if (S.muzzle > 0 && pl.alive) {
      ship.barrels.getWorldPosition(_v);
      sprites.add(_v.x, _v.y, _v.z - 1.1, 1.8 + R() * 1.2, 1.6, 2.4, 3.0);
      lr += 2; lg += 4; lb += 5;
    }
    if (heat > 0.5 && pl.alive) {
      ship.barrels.getWorldPosition(_v);
      const h = (heat - 0.5) * 2;
      sprites.add(_v.x, _v.y, _v.z - 0.2, 1.3 + h * 1.4, 3.6 * h, 0.9 * h * h, 0.1 * h);
    }
    lights.update(dt, S.dist, sx, sy, pl.alive ? lr : 0, pl.alive ? lg : 0, pl.alive ? lb : 0);

    // wingtip trails + boost sparks
    drawTrails(w, T, a, dt, boostF, warpIn, sroll);

    beams.end(); ribbons.end(); sprites.end();
    boards.update(dt, S.dist, camera.quaternion);
    debris.update(dt, S.dist);
    particles.flush();

    // ── reticles + HUD ──
    const ad = aimDir({ ...sh, aimYaw: yaw, aimPitch: pit }, _ad);
    const tgtE = findEnemy(w, w.lock.aimId);
    const farZ = tgtE ? clamp(tgtE.pos.z, 40, 260) : 130;
    aimNear.x = sx + (ad.x / ad.z) * 42; aimNear.y = sy + (ad.y / ad.z) * 42; aimNear.z = -42;
    aimFar.x = sx + (ad.x / ad.z) * farZ; aimFar.y = sy + (ad.y / ad.z) * farZ; aimFar.z = -farZ;
    hud.frame(w, T, { project, W: S.W, H: S.H, info, dt: rdt, aimNear, aimFar, a, boostF, fps: engine.fps, quality: engine.quality });

    // ── lens ──
    const u = post.u;
    S.flash = Math.max(0, S.flash - rdt * (S.flash > 0.5 ? 2.4 : 1.6));
    S.hurt = Math.max(0, S.hurt - rdt * 1.8);
    S.shieldFx = Math.max(0, S.shieldFx - rdt * 2.6);
    S.glitch = Math.max(0, S.glitch - rdt * 3.2);
    S.ca = Math.max(0, S.ca - rdt * 0.03);
    S.fade = Math.min(1, S.fade + rdt * 1.6);
    const low = pl.alive && w.mode === "playing" ? clamp(1 - pl.hull / (T.hullMax * 0.3), 0, 1) : 0;
    u.uBlur.value = boostF * 0.11 + warpIn * 0.32 + S.fovKick * 0.004;
    u.uCA.value = 0.0012 + S.ca + boostF * 0.002 + warpIn * 0.012 + S.trauma * 0.003;
    u.uGlitch.value = S.glitch;
    u.uHurt.value = S.hurt * 0.8 + low * (0.22 + 0.12 * Math.sin(S.time * 6));
    u.uShield.value = S.shieldFx * 0.6;
    u.uFlash.value = S.flash;
    (u.uFlashCol.value as THREE.Color).copy(S.flashCol);
    u.uDesat.value = !pl.alive ? clamp(pl.deadT * 0.6, 0, 0.85) : 0;
    u.uTime.value = S.time + (info.paused ? performance.now() * 0.001 : 0);
    u.uFade.value = S.fade;
    _v.set(sx * 0.5, sy * 0.5, -80).project(camera);
    (u.uCenter.value as THREE.Vector2).set(clamp(_v.x * 0.5 + 0.5, 0.3, 0.7), clamp(_v.y * 0.5 + 0.5, 0.3, 0.7));
    post.bloom.strength = 0.6 + warpIn * 0.12;

    post.render(rdt);
    camera.position.x = cx; camera.position.y = cy;
  }

  function drawTrails(w: World, T: Tuning, a: number, dt: number, boostF: number, warpIn: number, sroll: number) {
    const cam = camera.position;
    const pl = w.player;
    const lat = Math.hypot(w.ship.vel.x, w.ship.vel.y) / T.lateralMaxSpeed;
    const inten = pl.alive ? clamp(lat * 0.9 + boostF * 0.8 + (w.ship.rolling ? 1 : 0) + warpIn * 2, 0, 2) : 0;
    ship.root.updateMatrixWorld(true);
    // wingtip ribbons: sampled on a fixed clock so they look the same at any
    // frame rate; the newest point rides the wingtip every frame
    S.trailAcc += dt;
    const push = S.trailAcc >= 0.016;
    if (push) S.trailAcc = 0;
    for (const [arr, sgn] of [[S.trailL, -1], [S.trailR, 1]] as const) {
      _v.set(sgn * 4.05, 0.5, 2.3).applyMatrix4(ship.body.matrixWorld);
      if (push || arr.length < 8) arr.push(_v.x, _v.y, S.dist - _v.z, inten);
      else { const o = arr.length - 4; arr[o] = _v.x; arr[o + 1] = _v.y; arr[o + 2] = S.dist - _v.z; arr[o + 3] = inten; }
      // keep ~14 units of ribbon: it must end well before it reaches the camera
      while (arr.length > 8 && (arr.length > 160 || S.dist - arr[2] > 14)) arr.splice(0, 4);
      const n = arr.length / 4;
      for (let i = 1; i < n; i++) {
        const o0 = (i - 1) * 4, o1 = i * 4;
        const f0 = (i - 1) / (n - 1), f1 = i / (n - 1);
        const i0 = arr[o0 + 3] * f0 * f0, i1 = arr[o1 + 3] * f1 * f1;
        if (i1 < 0.01) continue;
        ribbons.add(cam, arr[o0], arr[o0 + 1], S.dist - arr[o0 + 2], arr[o1], arr[o1 + 1], S.dist - arr[o1 + 2], 0.06 + f1 * 0.2, 0.35 * i1, 1.1 * i1, 1.9 * i1, i0 / i1, 0.06 + f0 * 0.2);
      }
    }
    // engine wash: always a little, a lot under boost
    if (pl.alive) {
      S.washAcc += (boostF * 200 + warpIn * 300) * dt;
      while (S.washAcc >= 1) {
        S.washAcc -= 1;
        const s = R() < 0.5 ? -1 : 1;
        _v.set(s * 1.15 + RS() * 0.15, 0.08 + RS() * 0.15, 3.2).applyMatrix4(ship.body.matrixWorld);
        particles.spawn(_v.x, _v.y, S.dist - _v.z - R() * 2, RS() * 3, RS() * 3, w.speed * 0.2 - 20, 0.14 + R() * 0.2, 0.5 + R() * 0.3, 0.5, 1.5, 2.6, 1.5, 0.4);
      }
    }
    void sroll;
  }

  function adaptQuality(frameDt: number, info: FrameInfo) {
    S.frameMs += (frameDt * 1000 - S.frameMs) * 0.05;
    engine.fps = 1000 / Math.max(1, S.frameMs);
    if (S.slowT < -1e8 || info.paused) return; // pinned by ?q=
    // drop a tier after ~2 s under ~40 fps; climb back after 6 s of headroom
    if (S.frameMs > 25) { S.slowT += frameDt; S.fastT = 0; } else if (S.frameMs < 13) { S.fastT += frameDt; S.slowT = 0; } else { S.slowT = 0; S.fastT = 0; }
    if (S.slowT > 2 && engine.quality < PIXEL_TIERS.length - 1) { engine.quality++; S.slowT = 0; resize(); }
    if (S.fastT > 6 && engine.quality > 0 && window.devicePixelRatio > PIXEL_TIERS[engine.quality]) { engine.quality--; S.fastT = 0; resize(); }
  }

  return engine;
}

function lerp(x0: number, x1: number, a: number) { return x0 + (x1 - x0) * a; }
function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }
