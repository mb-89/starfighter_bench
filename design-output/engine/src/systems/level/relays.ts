// relays.ts — the five hidden relays and their hiding places, drawn: the service way under the hangar's wall with its machine hall,
// the container that is none, the niche behind a loose plate, the arm that holds one behind the sliding door. (The drain is one
// of the chamber's ways: arms.ts, passages.ts.) Places and what they do: sim/mission/relays.ts, duct.ts, deck.ts.
import * as THREE from "three";
import { hullMaterial } from "../fleet/hull.ts";
import { inWorld, mapped, onRail } from "../../render/bend.ts";
import { rng } from "../../core/math.ts";
import { DUCT, HALL, POSTS, floorAt, sizeAt } from "../../sim/mission/duct.ts";
import { CARGO, CRATE, THROAT, TUNNEL_END } from "../../sim/mission/level1.ts";
import { frameAt, headingAt } from "../../sim/mission/rail.ts";
import { RELAY, shot } from "../../sim/mission/relays.ts";
import { K } from "../../sim/mission/types.ts";
import { Along, Shape, rect, round, type Fin } from "./passages.ts";
import type { Hull, Kit, Now, Way } from "./ways.ts";

type V = [number, number, number]; type P2 = [number, number];
const RED: V = [1, 0.13, 0.34], COLD: V = [0.62, 0.86, 1];

/** Along the service way. up: over its floor. */
class Duct extends Along {
  private f = { x: 0, z: 0, h: 0 };
  constructor(s: Shape) { super(s, 0); }
  p(t: number, off: number, up: number): V { const f = frameAt(DUCT.at + t, this.f); return [f.x + off * Math.cos(f.h), floorAt(t) + up, f.z - off * Math.sin(f.h)]; }
  spot(t: number) { const q = this.q, [w, h] = sizeAt(t); q.h = headingAt(DUCT.at + t); q.w = w; q.t = h; return q; }
}
/** Its outline at t: a flat floor, the upper corners cut. */
const arch = (w: number, h: number): P2[] => { const c = Math.min(3.2, h * 0.3); return [[-w, 0], [w, 0], [w, h - c * 0.86], [w - c, h], [-w + c, h], [-w, h - c * 0.86]]; };

function service(): Shape {
  const S = new Shape(COLD, 0.42), W = new Duct(S), a = DUCT.wall - 0.5, b = DUCT.end + 1.5, r = rng(411);
  W.skin(a, b, arch, (k) => (k === 0 ? "dark" : k === 1 || k === 5 ? "paint" : k === 3 ? "dark" : "plate"), 6);
  const turn = (t: number) => { for (const [p, q] of DUCT.turns) if (t > p && t < q) return Math.sign(headingAt(DUCT.at + q) - headingAt(DUCT.at + p)); return 0; }; // 1: to the left
  // frames, and light that runs with you: a line along both edges of the floor, bars over the roof
  let n = 0; for (let t = a + 6; t < b - 4; t += 11, n++) {
    const q = { ...W.spot(t) }, big = t > HALL.a - 6 && t < HALL.b + 6; W.rib(t - 0.5, t + 0.5, arch, big ? 1.4 : 0.5, n % 2 ? "plate" : "metal");
    if (n % 2) W.box(t + 5.5, 0, q.t - 0.05, q.w * 0.34, 0.14, 0.45, "lamp");
    const s = t > 330 ? turn(t) : 0; if (s) for (const v of [0, 3.6, 7.2]) { // arrows on the outer wall (not where one could see them from the hangar)
      const z = t + v, x = s * (W.spot(z).w - 0.1), y = 3.6, V = (dz: number, dy: number): V => W.p(z + dz, x, y + dy); for (const k of [-1, 1]) { const P: V[] = [V(-1.1, k * 1.7), V(0.2, k * 1.7), V(1.6, 0), V(0.3, 0)]; S.lid(s * k > 0 ? P : P.reverse(), "warn"); }
    }
    else if (!big && r() < 0.7) { const k = r() < 0.5 ? -1 : 1, h = 0.8 + r() * 1.4; W.box(t + 5, k * (q.w - 0.05), 2 + r() * 4, 0.3 + r() * 0.35, h, 1 + r() * 2.6, r() < 0.3 ? "stripe" : r() < 0.5 ? "plate" : "metal"); }
  }
  for (const k of [-1, 1]) { W.bar(a + 1, b - 1, (q) => { const x = k * (q.w - 0.5); return rect(x - 0.16, x + 0.16, 0.02, 0.2); }, "lamp", true, 6); W.bar(a + 1, b - 1, (q) => { const x = k * (q.w - 0.62), y = q.t - 3.6; return round(0.42, 6).map(([u, v]) => [x + u, y + v] as P2); }, "metal", false, 6); W.bar(a + 1, b - 1, (q) => { const x = k * (q.w - 1.7), y = q.t - 1.6; return round(0.6, 6).map(([u, v]) => [x + u, y + v] as P2); }, k > 0 ? "plate" : "metal", false, 6); }
  // the middle of the floor, dashed
  for (let t = a + 8; t < b - 8; t += 14) W.bar(t, t + 5, rect(-0.22, 0.22, 0.02, 0.08), "stripe");
  // what stands in it
  for (const [t, x, w, l] of POSTS) { const h = sizeAt(t)[1]; W.box(t, x, h / 2, w, h / 2, l, "paint"); for (const y of [1.2, 3, 4.8, 6.6]) W.box(t, x, y, w + 0.12, 0.42, l + 0.12, "stripe"); W.box(t - l - 0.15, x, 2.1, w * 0.7, 0.16, 0.12, "warn"); W.box(t - l - 0.15, x, 5.7, w * 0.7, 0.16, 0.12, "warn"); }
  // the hall: tanks on both sides, a gallery, the block the relay stands on
  for (let t = HALL.a + 16; t < HALL.b - 10; t += 26) for (const k of [-1, 1]) {
    if (k < 0 && Math.abs(t - HALL.relay[0]) < 24) continue; const c = 17.5 * k, R = 4.6, ng = (y: number, rr: number): V[] => { const f = W.spot(t), p = W.p(t, c, y); void f; return round(rr, 12).map(([u, v]) => [p[0] + u, p[1], p[2] - v] as V); };
    S.hull(ng(0, R), ng(12, R), "plate"); S.hull(ng(12, R), ng(14, R * 0.6), "metal"); for (const y of [2.5, 9]) S.hull(ng(y, R + 0.25), ng(y + 0.9, R + 0.25), y < 5 ? "stripe" : "metal"); S.hull(ng(5.4, R + 0.1), ng(5.9, R + 0.1), "lamp");
  }
  for (const k of [-1, 1]) { W.bar(HALL.a + 4, HALL.b - 4, rect(k * 21 - 3, k * 21 + 3, 14.4, 15), "metal"); W.bar(HALL.a + 4, HALL.b - 4, rect(k * 17.9 - 0.12, k * 17.9 + 0.12, 16.4, 16.7), "stripe"); }
  { const [t, x, y] = HALL.relay; W.box(t, x, 1.1, 5.2, 1.1, 5.2, "paint"); W.box(t, x, 2.3, 3.6, 0.14, 3.6, "stripe"); W.box(t, x, y / 2, 0.8, y / 2, 0.8, "metal"); W.box(t, x - 7, 4, 1.4, 4, 3.4, "dark"); W.box(t, x - 5.5, 4.4, 0.12, 2.4, 2.4, "lamp"); for (const v of [-3, 3]) W.bar(t - 20, t + v, rect(x - 9, x - 8.2, 1 + v / 6, 1.7 + v / 6), "metal"); }
  return S;
}

/** The relay: a core of light held by three claws between two caps. */
function cage(): Shape {
  const S = new Shape(RED, 0.8), c = (y: number, r: number, n = 8): V[] => round(r, n).map(([u, v]) => [u, y, -v]), band = (y0: number, r0: number, y1: number, r1: number, f: Fin) => S.hull(c(y0, r0), c(y1, r1), f);
  for (const k of [-1, 1]) { const b = (y0: number, r0: number, y1: number, r1: number, f: Fin) => (k > 0 ? band(y0, r0, y1, r1, f) : band(-y1, r1, -y0, r0, f)); b(2.2, 1.7, 2.7, 2, "metal"); b(2.7, 2, 3.5, 1.5, "plate"); b(3.5, 0.6, 4.3, 0.5, "metal"); b(2.95, 2.06, 3.1, 1.98, "lamp"); }
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3, o: V = [Math.cos(a), 0, Math.sin(a)], s: V = [-Math.sin(a), 0, Math.cos(a)], m = (k: number, y: number): V => [o[0] * k, y, o[2] * k]; S.box(m(2.35, 0), [s[0] * -0.34, 0, s[2] * -0.34], [0, 2.7, 0], [o[0] * 0.3, 0, o[2] * 0.3], "paint"); S.box(m(2.72, 0), [s[0] * -0.2, 0, s[2] * -0.2], [0, 1.5, 0], [o[0] * 0.14, 0, o[2] * 0.14], "stripe"); }
  return S;
}
const heart = () => new THREE.OctahedronGeometry(1.5, 1).scale(0.85, 1.25, 0.85);

/** As large as the containers beside it, on the same trolley. Its shell; and what closes its ends. */
function crate(): Shape {
  const S = new Shape(RED, 0.25), B = (x: number, y: number, z: number, w: number, h: number, l: number, f: Fin) => S.box([x, y, z], [w / 2, 0, 0], [0, h / 2, 0], [0, 0, l / 2], f);
  for (const k of [-1, 1]) { B(k * 12, 0, 0, 1, 12.8, 32.4, "metal"); B(0, k * 6, 0, 24.6, 1, 32.4, "metal"); for (const z of [-16, 16]) { B(k * 12, 0, z, 2, 14, 2, "paint"); B(0, k * 6, z, 26, 2, 2, "paint"); } for (const y of [-6, 6]) B(k * 12, y, 0, 2, 2, 34, "paint"); for (let i = 0; i < 5; i++) B(k * 12.6, 0, -10.4 + i * 5.2, 0.8, 10, 2, "dark"); for (const z of [-8, 0, 8]) B(k * 11.35, 0, z, 0.3, 11, 1, "plate"); }
  for (const z of [-13.5, 13.5]) B(0, 8, z, 26, 2, 4, "paint"); B(0, 8, 0, 4, 2, 30, "paint"); B(0, 55, 0, 18, 6, 20, "paint"); B(0, 53.6, 0, 18.4, 1.6, 20.4, "stripe");
  for (const x of [-1, 1]) for (const z of [-1, 1]) S.hull([[x * 11 - 0.5, 8, z * 14.5 + 0.5], [x * 11 + 0.5, 8, z * 14.5 + 0.5], [x * 11 + 0.5, 8, z * 14.5 - 0.5], [x * 11 - 0.5, 8, z * 14.5 - 0.5]], [[x * 5 - 0.5, 52, z * 5 + 0.5], [x * 5 + 0.5, 52, z * 5 + 0.5], [x * 5 + 0.5, 52, z * 5 - 0.5], [x * 5 - 0.5, 52, z * 5 - 0.5]], "metal");
  B(5.5, 5.2, -11, 1.2, 1, 1.2, "metal"); return S; // (what the relay hangs from: x 5.5, 11 m further in than its middle)
}
function lids(): Shape { const S = new Shape(RED, 0.3); for (const z of [-15.8, 15.8]) { S.box([0, 0, z], [11.3, 0, 0], [0, 5.3, 0], [0, 0, 0.4], "dark"); for (const x of [-7.4, 0, 7.4]) S.box([x, 0, z], [2.9, 0, 0], [0, 4.4, 0], [0, 0, 0.62], "metal"); for (const x of [-3.7, 3.7]) S.box([x, 0, z], [0.16, 0, 0], [0, 4.4, 0], [0, 0, 0.5], "lamp"); } return S; }

/** The niche in the wall you leave the hall by, seen from in front; and its plate, which sits a hand's breadth askew. */
function niche(): Shape {
  const S = new Shape(RED, 0.4), w = 6.2, q = (x: number, y: number, z: number): V => [x, y, z], O: P2[] = [[-w, -w], [w, -w], [w, w], [-w, w]];
  for (let i = 0; i < 4; i++) { const [a, b] = O[i], [c, d] = O[(i + 1) % 4]; S.quad(q(a, b, 0), q(c, d, 0), q(c, d, -20), q(a, b, -20), i % 2 ? "paint" : "metal", [true, false, true, false]); } S.quad(q(-w, -w, -20), q(w, -w, -20), q(w, w, -20), q(-w, w, -20), "dark");
  for (const k of [-1, 1]) { S.box([k * 5.6, 0, -9], [0.5, 0, 0], [0, 6, 0], [0, 0, 0.5], "plate"); S.box([k * 4, 0, -9], [1.6, 0, 0], [0, 0.35, 0], [0, 0, 0.35], "metal"); S.box([k * 5.9, 0, -15], [0.2, 0, 0], [0, 4.6, 0], [0, 0, 0.3], "lamp"); } return S;
}
function plate(): Shape { const S = new Shape(); S.box([0, 0, -0.2], [6.05, 0, 0], [0, 6.05, 0], [0, 0, 0.7], "plate"); for (const x of [-1, 1]) for (const y of [-1, 1]) S.box([x * 5, y * 5, 0.6], [0.35, 0, 0], [0, 0.35, 0], [0, 0, 0.25], x * y > 0 && x < 0 ? "dark" : "metal"); return S; }
/** Behind the door's leaf: an arm out of the wall. */
function bracket(): Shape { const S = new Shape(RED, 0.4); for (const y of [-5, 5]) S.box([19, y, 0], [19, 0, 0], [0, 0.6, 0], [0, 0, 0.7], "metal"); S.box([30, 0, 0], [8, 0, 0], [0, 7, 0], [0, 0, 2.2], "paint"); S.box([21.6, 0, 0], [0.5, 0, 0], [0, 5, 0], [0, 0, 1.4], "stripe"); for (const y of [-1, 1]) S.box([0, y * 4.7, 0], [1.4, 0, 0], [0, 0.5, 0], [0, 0, 1.4], "plate"); return S; }

export function createRelays(k: Kit): Way {
  const wear = k.fleet.carrier.wear, mat = (panel: number, seed: number): Hull => hullMaterial({ ...wear, windows: 0, panel, edge: 0.06, grime: 0.8, seed }), add = (s: Shape, m: THREE.Material) => { const g = new THREE.Mesh(s.done(), m); g.receiveShadow = true; k.root.add(g); return g; };
  const wayMat = mat(3, 61), duct = add(service(), wayMat); duct.frustumCulled = false;
  const box = mat(4, 62), shell = add(crate(), box), shut = add(lids(), box), wall = mat(3, 63), hole = add(niche(), wall), cover = add(plate(), wall), arm = add(bracket(), mat(2.4, 64));
  const cg = cage().done(), hg = heart(), units = RELAY.map((_, i) => { const m = mat(1.2, 70 + i), g = new THREE.Group(), core = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), h = new THREE.Mesh(hg, core), c = new THREE.Mesh(cg, m); g.add(c, h); g.scale.setScalar([1, 0.72, 0.9, 1, 0.9][i]); k.root.add(g); return { g, c, h, m, core }; });
  // in the drain it hangs from the roof on a rod
  const rod = new THREE.Mesh(((s) => { s.box([0, 9, 0], [0.5, 0, 0], [0, 5.5, 0], [0, 0, 0.5], "metal"); return s.done(); })(new Shape()), units[2].m); units[2].g.add(rod);
  const END = CARGO.at + CARGO.n * 120 - 10;
  return {
    update({ m, a, d, sec }: Now) {
      const near = (D: number, back: number, ahead: number) => d > D - ahead && d < D + back, inside = m.mode < 4 && m.route !== 1 && m.route !== 2;
      duct.visible = inside && (m.route === 3 || (d > THROAT - 1100 && d < THROAT + 30) || near(CARGO.at, 160, 120)); if (duct.visible) inWorld(duct); wayMat.u.uTime.value = sec;
      const late = m.route === 3 && d > DUCT.at + DUCT.len - 700; // out of its end one looks into the cargo hall
      const T = m.t - 1 + a, seen = (e: number) => m.e.find((q) => q.k === K.cover && q.mi === e), flash = (e?: { hit: number }) => (e ? Math.max(0, 1 - (T - e.hit) / 9) * 0.8 : 0);
      shell.visible = inside && (late || near(CRATE.d, 60, 1500)); shut.visible = shell.visible && !m.cov[0]; if (shell.visible) { for (const q of [shell, shut]) onRail(q, CRATE.d, CRATE.x, CRATE.y); box.u.uFlash.value = flash(seen(0)); box.u.uBurn.value = m.cov[0] ? 0.55 : 0; box.u.uTime.value = sec; }
      hole.visible = inside && (late || near(END, 60, 1500)); cover.visible = hole.visible && !m.cov[1]; if (hole.visible) { onRail(hole, END, RELAY[3][0], RELAY[3][1]); onRail(cover, END - 1.2, RELAY[3][0], RELAY[3][1]); cover.rotateZ(0.022); wall.u.uFlash.value = flash(seen(1)); wall.u.uTime.value = sec; }
      arm.visible = inside && near(TUNNEL_END - 101, 60, 900); if (arm.visible) onRail(arm, RELAY[4][2], RELAY[4][0], RELAY[4][1]);
      units.forEach((u, i) => {
        const [x, y, D] = RELAY[i], gone = shot(m, i); u.g.visible = inside && (i === 0 ? m.route === 3 && Math.abs(D - d) < 900 : i === 2 ? m.mode === 2 && m.arm === 4 : (late || near(D, 60, 1300)) && !(i === 1 && !m.cov[0]) && !(i === 3 && !m.cov[1])); if (!u.g.visible) return;
        onRail(u.g, D, x, y); const e = m.e.find((q) => q.k === K.relay && q.mi === i), f = flash(e), p = 0.75 + 0.25 * Math.sin(sec * 9 + i * 2) + (Math.sin(sec * 31 + i) > 0.93 ? 0.8 : 0);
        u.c.rotation.y = gone ? 0.4 : sec * 0.35; u.c.rotation.z = gone ? 0.28 : 0; u.h.visible = !gone; u.h.rotation.y = -sec * 1.7; u.h.scale.setScalar(1 + 0.08 * Math.sin(sec * 13)); u.core.color.setRGB(RED[0] * 1.9 * p + f * 2, RED[1] * 1.9 * p + f * 2, RED[2] * 1.9 * p + f * 2);
        u.m.u.uGlow.value = gone ? 0 : 1.4 * p; u.m.u.uFlash.value = f * 0.6; u.m.u.uBurn.value = gone ? 0.9 : e ? (1 - e.hp / e.max) * 0.6 : 0; u.m.u.uTime.value = sec;
      });
    },
    light({ v, m, d, sec }: Now, { lamps, head }) {
      if (m.mode >= 4) return;
      const put = (l: THREE.PointLight, x: number, y: number, D: number, c: readonly number[], p: number, far: number) => { const q = mapped(x, y, d - D); l.position.set(q[0], q[1], q[2]); l.color.setRGB(c[0], c[1], c[2]); l.intensity = p; l.distance = far; };
      if (m.route === 3 && d > DUCT.at + DUCT.wall - 30) {
        const t = d - DUCT.at, n = Math.round(t / 34) * 34, w = 1 - Math.abs(t - n) / 17, big = t > HALL.a - 20 && t < HALL.b ? 2.6 : 1, y = floorAt(t) + sizeAt(t)[1] * 0.72; put(lamps[0], 0, y, DUCT.at + n + 8, COLD, (70 + 60 * w) * big, 90 * Math.sqrt(big)); put(lamps[1], 0, y, DUCT.at + n + (t > n ? 42 : -26), COLD, (70 + 60 * (1 - w)) * big, 90 * Math.sqrt(big)); head.intensity = 170;
        const D = RELAY[0][2] - d; if (Math.abs(D) < 200 && !shot(m, 0)) put(lamps[2], RELAY[0][0] + 3, RELAY[0][1], RELAY[0][2] - 4, RED, 240 + 90 * Math.sin(sec * 9), 90); else lamps[2].intensity = 0; return;
      }
      if (m.mode === 2 && m.arm === 4) { const [x, y, D] = RELAY[2], r = Math.hypot(x - v.level!.x, D - d); if (r < 160 && !shot(m, 2)) put(lamps[2], x, y - 3, D, RED, 260, 80); return; }
      for (const i of [1, 3, 4]) { const [x, y, D] = RELAY[i]; if (shot(m, i) || (i === 1 && !m.cov[0]) || (i === 3 && !m.cov[1]) || D - d > 260 || D - d < -10 || lamps[2].intensity > 6000) continue; put(lamps[2], x + (i === 4 ? -2 : 0), y, D - 5, RED, i === 4 ? 260 : 400, 60); }
    },
  };
}
