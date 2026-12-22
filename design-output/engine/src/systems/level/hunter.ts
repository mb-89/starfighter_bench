// hunter.ts — the second boss as you see it: asleep in its clamp in the hangar, arms folded; and on the way down, nose on,
// its arms spread, losing one part after another (sim/mission/hunter.ts says which), until it breaks in two.
import * as THREE from "three";
import type { FleetModel } from "../fleet/models.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { inWorld, mapped, rail } from "../../render/bend.ts";
import { lerp, clamp, rng } from "../../core/math.ts";
import { K, type Enemy, type Mission } from "../../sim/mission/types.ts";
import { mark } from "./mark.ts";

type V = [number, number, number];
interface Notes { plates: { at: V; n: V }[]; nodes: { at: V }[]; pods: { at: V; side: number }[]; arms: { hinge: V; folded: number }[]; dock: { at: V; yaw: number } }
const UP = new THREE.Vector3(0, 1, 0);

export function createHunter(model: FleetModel, scene: THREE.Object3D) {
  const N = model.notes as unknown as Notes, g = new THREE.Group(), front = new THREE.Group(), rear = new THREE.Group(), mats: ReturnType<typeof hullMaterial>[] = [];
  const mat = () => { const m = hullMaterial(model.wear); mats.push(m); return m; };
  const body = mat(), marks: THREE.Object3D[] = [], parts: Record<string, THREE.Mesh> = {}, own: Record<string, ReturnType<typeof hullMaterial>> = {};
  scene.add(g); g.rotation.order = "YXZ"; g.add(front, rear);
  for (const p of model.parts) {
    const free = /^(plate|node|pod|spine)/.test(p.id), m = free ? (own[p.id] = mat()) : body, q = parts[p.id] = new THREE.Mesh(p.geo, m); q.castShadow = q.receiveShadow = true;
    if (p.id !== "cradle") { const n = q.children.length; mark(q); marks.push(...q.children.slice(n)); }
  }
  const arms = N.arms.map((a, i) => { const h = new THREE.Group(); h.position.set(...a.hinge); h.add(parts[i ? "armR" : "armL"]); rear.add(h); return h; });
  front.add(parts.front, ...N.plates.map((_, i) => parts[`plate${i}`]), ...N.nodes.map((_, i) => parts[`node${i}`]));
  rear.add(parts.rear, parts.drive, parts.spine); N.pods.forEach((p, i) => arms[p.side < 0 ? 0 : 1].add(parts[`pod${i}`]));
  // the clamp that holds it stays in the hangar
  const cradle = parts.cradle; cradle.rotation.order = "YXZ"; scene.add(cradle);
  const at = new THREE.Vector3(), Qr = new THREE.Quaternion(), ax = new THREE.Vector3();
  /** A part that has come off: thrown out, tumbling about its own middle, and left behind. t: seconds since. */
  const off = (q: THREE.Object3D, mid: V, dir: V, t: number, id: number) => {
    q.visible = t < 3.2; const r = rng(id * 13 + 7); ax.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); Qr.setFromAxisAngle(ax, t * (2 + r() * 3)); q.quaternion.copy(Qr);
    at.set(...mid).applyQuaternion(Qr); q.position.set(mid[0] - at.x + dir[0] * 26 * t, mid[1] - at.y + dir[1] * 26 * t - 5 * t * t, mid[2] - at.z + 16 * t * t);
  };
  const still = (q: THREE.Object3D) => { q.visible = true; q.position.set(0, 0, 0); q.quaternion.identity(); };
  const spread = (k: number) => arms.forEach((h, i) => (h.rotation.y = N.arms[i].folded * (1 - k)));

  return {
    group: g,
    /** Asleep in the hangar, and its empty clamp when it has gone. */
    docked(on: boolean, empty: boolean, sec: number) {
      cradle.visible = on; g.visible = on && !empty; if (!on) return;
      const [, y, z] = N.dock.at, x = -88; inWorld(cradle, x, y, z, N.dock.yaw);
      if (empty) return;
      inWorld(g, x, y, z, N.dock.yaw); front.position.set(0, 0, 0); front.rotation.set(0, 0, 0); rear.position.set(0, 0, 0); rear.rotation.set(0, 0, 0); spread(0);
      for (const q of Object.values(parts)) if (q !== cradle) still(q);
      for (const q of marks) q.visible = false;
      for (const m of mats) { m.u.uGlow.value = 0.05; m.u.uFlash.value = 0.05; m.u.uBurn.value = 0; m.u.uTime.value = sec; }
    },
    fight(m: Mission, a: number, d: number, sec: number) {
      const h = m.hn, b = m.e.find((e) => e.id === h.id && e.k === K.hunter); g.visible = !!b; if (!b) return;
      const T = m.t - 1 + a, zz = d - lerp(b.pd, b.d, a), p = mapped(lerp(b.px, b.x, a), lerp(b.py, b.y, a), zz); g.position.set(p[0], p[1], p[2]);
      g.rotation.set(clamp(b.vy * 0.006, -0.3, 0.3), b.yaw, clamp(-b.vx * 0.006 + b.yaw * 0.25, -0.5, 0.5)); const D = d - zz; if (!rail.straight(D)) g.quaternion.premultiply(Qr.setFromAxisAngle(UP, rail.turn(D)));
      spread(h.stage === 0 ? h.spread : 1);
      const dead = 1 - h.left; body.u.uGlow.value = 1.3; body.u.uBurn.value = dead * 0.55; body.u.uTime.value = sec; body.u.uFlash.value = 0;
      for (const q of marks) q.visible = h.stage < 3;
      const show = (id: string, e: Enemy | undefined, mid: V, dir: V, glow: number) => {
        const q = parts[id], u = own[id].u; if (!e) { q.visible = false; return; }
        if (e.n) off(q, mid, dir, (T - e.shot!) / 120, e.id); else still(q);
        u.uFlash.value = Math.max(0, 1 - (T - e.hit) / 9) * 0.9; u.uBurn.value = clamp((1 - Math.max(0, e.hp) / e.max) * 0.8 + (e.n ? 0.3 : 0)); u.uTime.value = sec; u.uGlow.value = glow;
      };
      const of = (k: number, i: number) => m.e.find((e) => e.par === b.id && e.k === k && e.mi === i), beat = 1.6 + 1.1 * Math.sin(sec * 9);
      N.plates.forEach((q, i) => show(`plate${i}`, of(K.plate, i), q.at, q.n, 1.2));
      N.nodes.forEach((q, i) => { const e = of(K.node, i); show(`node${i}`, e, q.at, [0, 0.4, -1], e && !e.s && !e.n ? beat * 1.5 : 0.4); }); // open: it beats
      N.pods.forEach((q, i) => { const H = N.arms[q.side < 0 ? 0 : 1].hinge, e = of(K.pod, i); show(`pod${i}`, e, [q.at[0] - H[0], q.at[1] - H[1], q.at[2] - H[2]], [q.side, 0.3, 0], 1.4 + (e && e.s ? 1.6 : 0)); });
      const sp = m.e.find((e) => e.par === b.id && e.k === K.spine); still(parts.spine); parts.spine.visible = h.stage < 3; own.spine.u.uGlow.value = h.stage === 2 ? beat * 2 : 1.2; own.spine.u.uFlash.value = sp ? Math.max(0, 1 - (T - sp.hit) / 9) * 0.9 : 0; own.spine.u.uTime.value = sec;
      // its back is broken: the head drops away over its own nose, the rest rolls off behind it
      const t = h.stage === 3 ? (h.t + a) / 120 : 0, k = t * t;
      front.position.set(-3 * t, -4 * k, -9 * t); front.rotation.set(-0.35 * t - 0.1 * k, 0.2 * t, 0.25 * t); rear.position.set(4 * t, 3 * t - 1.5 * k, 16 * t); rear.rotation.set(0.3 * t, -0.25 * t, -0.45 * t);
      if (t) body.u.uBurn.value = clamp(0.6 + t * 0.12);
    },
  };
}
