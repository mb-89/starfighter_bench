// drive.ts — driving the track that is drawn: the game's own simulation, input and camera; the picture as plain as can be.
import * as THREE from "three";
import { BTN, initInput, type Packed, sampleInput, setFingers, setMission } from "../../src/core/input.ts";
import * as pads from "../../src/core/pad.ts";
import { DT } from "../../src/sim/tuning.ts";
import { viewOf } from "../../src/render/view.ts";
import { setAspect } from "../../src/sim/camera.ts";
import { step } from "../../src/sim/step.ts";
import type { World } from "../../src/sim/world.ts";
import { TRAIN } from "../../src/sim/mission/ground.ts";
import { bit, RIBBON, STEP, surface } from "../../src/sim/mission/track.ts";
import { type Draft, type Laid, lay } from "../../src/sim/mission/draft.ts";
import { put } from "../../src/sim/mission/driver.ts";
import { createAim } from "../../src/systems/desert/trackaim.ts";

/** The colours of a bend, by what it needs: stick, A, brake, both. The rail and the road under it. */
const RAIL = [0x3f7bff, 0xff3a2a, 0xffffff, 0xffffff, 0xffb400], GROUND = [0x1c3f86, 0x842219, 0x07090b, 0x07090b, 0x6a4b00], PLAIN = 0x262e35, SOIL = [0, 0x9fd8ea, 0x8a6f4d, 0x1fae5f];
export interface Lap { sec: number; whole: boolean; hands: string; bends: { hits: number; u: number | null; v: number | null }[]; rows: string }

export function createDrive(canvas: HTMLCanvasElement, on: { lap(l: Lap): void; stop(): void; say(text: string): void; speed(v: number, laps: string): void }) {
  let gl: THREE.WebGLRenderer | null = null, going = false, w: World, laid: Laid, end = 0, acc = 0, last = 0, tick = 0, wait = 0, lap0 = 0, was = 0, rows: number[][] = [], bends: Lap["bends"] = [], hands = "keys", laps = 0, best = 0, road: THREE.Object3D | null = null;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.6, 9000), root = new THREE.Group(), aim = createAim(), ship = new THREE.Group(); ship.scale.setScalar(0.55); scene.background = new THREE.Color(0x27333d); scene.fog = new THREE.Fog(0x27333d, 200, 2600); scene.add(root, ship);
  const flat = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...o });
  { // the ship: an arrowhead with a keel, so that you see how it lies
    const f = (v: number[], c: number) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); ship.add(new THREE.Mesh(g, flat({ color: c, fog: false }))); };
    f([0, 0, -6, 0, 0.9, 3, -4.4, -0.2, 4], 0xdfe6ea); f([0, 0, -6, 4.4, -0.2, 4, 0, 0.9, 3], 0xaab6bf); f([0, 0, -6, -4.4, -0.2, 4, 0, -0.6, 3, 0, 0, -6, 0, -0.6, 3, 4.4, -0.2, 4], 0x5b6872); f([0, 0.9, 3, 0, 2.3, 4.6, 0, 0.5, 4.2], 0xffffff); f([-0.9, 0.35, 3.6, 0.9, 0.35, 3.6, 0, -0.35, 3.6], 0x43e0ff);
  }
  const build = (tier: number[]) => {
    if (road) { root.remove(road); road.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); }); } const g = (road = new THREE.Group()), o = RIBBON, T = laid.ribbon.bits, n = T.length, closed = laid.ribbon.closed;
    const pos: number[] = [], col: number[] = [], C = new THREE.Color(), quad = (a: number[], b: number[], c: number[], d: number[], hex: number) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); C.setHex(hex); for (let i = 0; i < 6; i++) col.push(C.r, C.g, C.b); };
    const at = (i: number, u: number, h: number) => { const b = T[((i % n) + n) % n]; return [b.x + b.fz * u, surface(b, u) + h, -(b.z - b.fx * u)]; }, of = (s: number) => laid.bends.findIndex((q) => s >= q.from - o - 6 && s <= q.to - o + 6);
    for (let i = 0; i < (closed ? n : n - 1); i++) { const s = i * STEP, j = of(s), t = j < 0 ? -1 : (tier[j] ?? -1), W = T[i].w, W1 = T[(i + 1) % n].w, soil = laid.ribbon.soil?.[i] ?? 0, stripe = Math.floor(s / 20) % 2; let c = soil ? SOIL[soil] : t < 0 ? PLAIN : GROUND[t]; C.setHex(c).multiplyScalar(stripe ? 1 : 0.8); c = C.getHex();
      quad(at(i, -W, 0), at(i, W, 0), at(i + 1, W1, 0), at(i + 1, -W1, 0), c); for (const e of [-1, 1]) { const r = t < 0 ? 0x9aa7b0 : t > 1 && t < 4 && Math.floor(s / 8) % 2 ? 0x111111 : RAIL[t]; quad(at(i, e * W, 0), at(i + 1, e * W1, 0), at(i + 1, e * W1, 1.6), at(i, e * W, 1.6), r); }
      if (i % Math.round(60 / STEP) === 0) for (const e of [-1, 1]) { const a = at(i, e * (W + 3), 0), b = [a[0], a[1] + 9, a[2]], d = T[i], k = 0.5; quad(a, [a[0] + d.fz * k, a[1], a[2] + d.fx * k], [b[0] + d.fz * k, b[1], b[2] + d.fx * k], b, 0x5a6872); } }
    { const a = closed ? 0 : 3, b = T.length - 1 - (closed ? 0 : Math.round(30 / STEP)); for (const i of closed ? [a] : [a, b]) for (let k = 0; k < 8; k++) for (let r = 0; r < 2; r++) { const W = T[i].w, u = -W + (k * W) / 4; quad(at(i + r, u, 0.06), at(i + r, u + W / 4, 0.06), at(i + r + 1, u + W / 4, 0.06), at(i + r + 1, u, 0.06), (k + r) % 2 ? 0xffffff : 0x000000); } }
    const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); const M = new THREE.Mesh(G, flat({ vertexColors: true })); M.frustumCulled = false; g.add(M);
    let x = 0, z = 0; for (const b of T) { x += b.x / n; z -= b.z / n; } const grid = new THREE.GridHelper(12000, 200, 0x4a5c69, 0x4a5c69), floor = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), flat({ color: 0x141b20 })); grid.position.set(Math.round(x / 60) * 60, T[0].y - 26, Math.round(z / 60) * 60); floor.rotation.x = -Math.PI / 2; floor.position.copy(grid.position).setY(T[0].y - 27); g.add(grid, floor); root.add(g);
  };
  const size = () => { const r = canvas.getBoundingClientRect(); if (!gl || !r.width) return; gl.setPixelRatio(Math.min(2, devicePixelRatio)); gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; setAspect(cam.aspect); };
  const start = () => { w = put(RIBBON + (laid.ribbon.closed ? 4 : 10), 125); w.m!.boost = 1; tick = lap0 = 0; was = 0; wait = 0; rows = []; bends = laid.bends.map(() => ({ hits: 0, u: null, v: null })); };
  const finish = (whole: boolean) => { const sec = (tick - lap0) / 120; if (sec > 4 && rows.length) { const l: Lap = { sec, whole, hands, bends, rows: rows.map((r) => r.join(",")).join(";") }; if (whole) { laps++; best = best ? Math.min(best, sec) : sec; const n = bends.reduce((v, b) => v + +(b.hits > 0), 0); on.say(`${sec.toFixed(2)} s, ${n ? `the rail in ${n} of ${bends.length} bends` : "no rail touched"}`); } on.lap(l); } lap0 = tick; rows = []; bends = laid.bends.map(() => ({ hits: 0, u: null, v: null })); };
  const thumbs = new Map<number, { x: number; k: "steer" | "bank" | "brake"; v: number }>();
  canvas.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") return; const r = canvas.getBoundingClientRect(), X = (e.clientX - r.left) / r.width, Y = (e.clientY - r.top) / r.height; thumbs.set(e.pointerId, { x: e.clientX, k: X < 0.5 ? "steer" : Y < 0.5 ? "brake" : "bank", v: 0 }); hands = "touch"; });
  addEventListener("pointermove", (e) => { const t = thumbs.get(e.pointerId); if (t) t.v = Math.max(-1, Math.min(1, (e.clientX - t.x) / 55)); }); for (const k of ["pointerup", "pointercancel"] as const) addEventListener(k, (e) => thumbs.delete(e.pointerId));
  const one = (p: Packed) => { // one tick
    const m = w.m!, shake = m.shake, b0 = m.hs; step(w, p); tick++; const s = m.hs - RIBBON, b = bit(m.hs), u = (w.ship.x - b.x) * b.fz - (m.d - TRAIN.d - b.z) * b.fx, B = laid.bends;
    let j = B.findIndex((q) => m.hs < q.tail); if (j >= 0) { const q = B[j]; if (b0 < q.from && m.hs >= q.from) { bends[j].u = Math.round(u * 10) / 10; bends[j].v = Math.round(w.speed); } }
    if (m.shake > shake + 0.01) { if (j < 0) j = B.length - 1; const o = B[j - 1]; if (o && m.hs < B[j].from && m.hs - o.tail < 60) j--; if (bends[j]) bends[j].hits++; }
    if (tick % 6 === 0) rows.push([Math.round(s), Math.round(u * 10), Math.round((p[0] / 127) * 100), (p[4] & BTN.bank ? 1 : 0) | (p[3] > 40 ? 2 : 0) | (p[2] > 40 ? 4 : 0), Math.round(w.speed)]);
    if (laid.ribbon.closed ? was > laid.ribbon.length * 0.8 && s < laid.ribbon.length * 0.2 : s > end) { finish(true); if (!laid.ribbon.closed) wait = 1.6; } was = s;
  };
  function frame(now: number) {
    if (!going) return; requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000); last = now; pads.poll(); if (pads.pad.using) hands = "controller"; if (pads.hit("pause")) { stop(); return; } const p = sampleInput(), keep = (q: Packed): Packed => [q[0], 0, q[2], q[3], q[4] & BTN.bank]; if (!pads.pad.using && !thumbs.size && (p[0] || p[4])) hands = "keys";
    if (wait > 0) { wait -= dt; if (wait <= 0) start(); } else { acc += dt; let n = 0; while (acc >= DT && n++ < 30 && wait <= 0) { acc -= DT; one(keep(p)); } if (n >= 30) acc = 0; }
    draw(wait > 0 ? 1 : acc / DT);
  }
  const back = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function draw(a: number) {
    if (!gl) return; const v = viewOf(w, a, ""), L = v.level!, c = Math.cos(L.look), s = Math.sin(L.look), z = L.d - TRAIN.d; root.rotation.y = -L.look; root.position.set(-(L.x * c + z * s) + L.pic, 0, -(L.x * s - z * c)); aim.update(L.m, L.x, z, (L.m.t - 1 + a) / 120);
    ship.position.set(...v.ship.pos); ship.rotation.set(-v.ship.pitch, v.ship.yaw, v.ship.roll); cam.up.copy(up); cam.position.set(...v.cam.pos); cam.lookAt(back.set(...v.cam.target)); cam.rotateZ(v.cam.roll); cam.fov = v.cam.fov; cam.updateProjectionMatrix(); gl.render(scene, cam); on.speed(w.speed, laps ? `${laps} ${laps > 1 ? "laps" : "lap"}, best ${best.toFixed(2)} s` : "");
  }
  function stop() { if (!going) return; finish(false); going = false; setMission(false); thumbs.clear(); on.stop(); }
  root.add(aim.mesh); let input = false; addEventListener("resize", size);
  return {
    get on() { return going; }, stop,
    go(d: Draft, tier: number[]) {
      if (!input) { input = true; initInput(); setFingers(() => { if (!thumbs.size) return null; const o = { x: 0, y: 0, boost: 0, brake: 0, btn: 0 }; for (const t of thumbs.values()) { if (t.k === "steer") o.x = t.v; else if (t.k === "brake") o.brake = 1; else o.btn |= BTN.bank; } return o; }); }
      if (!gl) gl = new THREE.WebGLRenderer({ canvas, antialias: true }); laid = lay(d); end = laid.ribbon.length - 34; build(tier); size(); laps = 0; best = 0; start(); going = true; setMission(true); acc = 0; last = performance.now(); requestAnimationFrame(frame);
    },
    /** For the tests: so many ticks with these hands, and one picture. */
    hold(n: number, p: Packed) { for (let i = 0; i < n; i++) { if (wait > 0) start(); one(p); } draw(1); return { s: w.m!.hs - RIBBON, v: w.speed, bends }; }, again: start,
  };
}
