// scene.ts — PERCEPTUAL layer (STUB: primitives only; replaced by the full renderer).
// Reads world state, draws it. Owns no game logic.
import * as THREE from "three";
import type { GameEvent, World } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";

/** A rail-space point projected to CSS pixels (origin = top-left of the canvas). */
export interface ScreenPoint { x: number; y: number; visible: boolean; }

export interface Engine {
  event(ev: GameEvent, w: World, T: Tuning): void;
  frame(view: FrameView): void;
  /** Rail space (x, y, z ahead) → CSS pixels. `visible` is false behind the camera. */
  project(x: number, y: number, z: number, out: ScreenPoint): ScreenPoint;
  dispose(): void;
}

export function createEngine(parent: HTMLElement): Engine {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060a);
  const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 2000);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  parent.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0x557799, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(3, 6, 8);
  scene.add(key);

  const ship = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4.2, 5), new THREE.MeshStandardMaterial({ color: 0xcfd8e6, flatShading: true }));
  ship.geometry.rotateX(-Math.PI / 2);
  scene.add(ship);

  const geo = {
    enemy: new THREE.OctahedronGeometry(1, 0),
    rock: new THREE.IcosahedronGeometry(1, 0),
    shot: new THREE.BoxGeometry(0.25, 0.25, 3),
    ball: new THREE.SphereGeometry(1, 8, 6),
  };
  const pool = new Map<string, THREE.Mesh>();
  const seen = new Set<string>();
  const put = (key: string, g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, s: number) => {
    let m = pool.get(key);
    if (!m) {
      m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, flatShading: true, emissive: color, emissiveIntensity: 0.35 }));
      pool.set(key, m);
      scene.add(m);
    }
    m.position.set(x, y, -z);
    m.scale.setScalar(s);
    seen.add(key);
  };
  const L = (a: number, b: number, t: number) => a + (b - a) * t;

  const resize = () => {
    const wpx = parent.clientWidth || window.innerWidth, hpx = parent.clientHeight || window.innerHeight;
    renderer.setSize(wpx, hpx);
    camera.aspect = wpx / hpx;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize);
  resize();
  const v = new THREE.Vector3();

  return {
    event() {},
    frame(view) {
      const { w, T, alpha: a } = view;
      const sx = L(w.ship.prevPos.x, w.ship.pos.x, a), sy = L(w.ship.prevPos.y, w.ship.pos.y, a);
      ship.visible = w.ship.alive;
      ship.position.set(sx, sy, 0);
      ship.rotation.set(L(w.ship.prevAim.y, w.ship.aim.y, a), -L(w.ship.prevAim.x, w.ship.aim.x, a), L(w.ship.prevRoll, w.ship.roll, a), "YXZ");
      camera.position.set(-sx * T.camLateralLead + sx, T.camHeight + sy * 0.85, T.camDistance);
      camera.lookAt(sx * 0.9, sy * 0.9, -40);
      seen.clear();
      for (const e of w.enemies) put("e" + e.id, geo.enemy, e.hitFlash > 0 ? 0xffffff : 0xff3d81, L(e.prev.x, e.pos.x, a), L(e.prev.y, e.pos.y, a), L(e.prev.z, e.pos.z, a), e.radius);
      for (const r of w.asteroids) put("a" + r.id, geo.rock, 0x6a6f7c, L(r.prev.x, r.pos.x, a), L(r.prev.y, r.pos.y, a), L(r.prev.z, r.pos.z, a), r.radius);
      for (const p of w.projectiles) put("p" + p.id, p.kind === "gatling" ? geo.shot : geo.ball, p.kind === "gatling" ? 0xffe9a3 : p.kind === "artillery" ? 0xffb347 : 0xff5a3a, L(p.prev.x, p.pos.x, a), L(p.prev.y, p.pos.y, a), L(p.prev.z, p.pos.z, a), p.kind === "gatling" ? 1 : 0.7);
      for (const b of w.bolts) put("b" + b.id, geo.ball, b.deflected ? 0x7fe8ff : 0xff2e7e, L(b.prev.x, b.pos.x, a), L(b.prev.y, b.pos.y, a), L(b.prev.z, b.pos.z, a), b.radius);
      for (const [k, m] of pool) if (!seen.has(k)) { scene.remove(m); (m.material as THREE.Material).dispose(); pool.delete(k); }
      if (view.draw) renderer.render(scene, camera);
    },
    project(x, y, z, out) {
      v.set(x, y, -z).project(camera);
      const el = renderer.domElement;
      out.x = (v.x * 0.5 + 0.5) * el.clientWidth;
      out.y = (-v.y * 0.5 + 0.5) * el.clientHeight;
      out.visible = v.z < 1 && v.z > -1;
      return out;
    },
    dispose() {
      window.removeEventListener("resize", resize);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
