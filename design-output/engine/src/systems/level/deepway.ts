// deepway.ts — the deep shaft of the mine, drawn: what they left in it, the slabs that turn, the walls with three holes, the skins, the eggs,
// the young, the folds that run up at you; and the small signs of all that further up. Rules: sim/mission/deep.ts, deepplay.ts. How much
// of the warp shows in the mine is one number, SHOWS (deep.ts).
import * as THREE from "three";
import type { Kit, Now } from "./ways.ts";
import { mapped, onRail, rail, railMatrix } from "../../render/bend.ts";
import { clamp, lerp, rng } from "../../core/math.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { tubeAt } from "../../sim/mission/mine.ts";
import { BEAT, DEEP, EGGS, FOLDS, HOLES, SHOWS, SLAB, SLABS, VEILS, WAVES } from "../../sim/mission/deep.ts";
import { waveAt } from "../../sim/mission/deepplay.ts";
import { lit } from "../../sim/mission/ping.ts";
import { K } from "../../sim/mission/types.ts";
import { type Lines, type RGB, type Sprites } from "../fx/batch.ts";
import { createWarp } from "../../render/warpwindow.ts";
import { Grown, fleshMaterial, hole, type FleshU } from "./flesh.ts";
import { egg, young } from "./queenshape.ts";
import { tear, wave } from "./deepfold.ts";
import { createQueen } from "./deepqueen.ts";
import { endWall, outline, skin, slabShape } from "./minerock.ts";
import { bakeAt, setCube, steel, type Switch } from "./minelight.ts";
import { stands } from "./minemove.ts";
import { grownAt, world } from "./mineplace.ts";
import { markAll } from "./mark.ts";

const A = MINE.at, ECHO: RGB = [0.4, 0.9, 1];
type Herd = { mesh: THREE.InstancedMesh; life: THREE.InstancedBufferAttribute; mat: { u: FleshU }; n: number; rim: { follow(on?: boolean): void } };
export function createDeep(kit: Kit, root: THREE.Object3D, w: ReturnType<typeof createWarp>, wall: THREE.Material, hm: THREE.Material, sw: { shafts: Switch; hall: Switch }) {
  const hide = <T extends THREE.Object3D>(q: T) => { q.visible = false; root.add(q); return q; }, M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), S1 = new THREE.Matrix4(), first = (o: THREE.Object3D) => { o.onBeforeRender = (gl) => w.draw(gl); };
  const herd = (g: THREE.BufferGeometry, max: number, size: number): Herd => { const mat = fleshMaterial(w, { size, many: true, grain: 0.9 }), life = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); g.setAttribute("life", life); const mesh = new THREE.InstancedMesh(g, mat, max); mesh.frustumCulled = false; first(mesh); hide(mesh); return { mesh, life, mat, n: 0, rim: markAll(mesh, root) }; };
  const put = (h: Herd, m: THREE.Matrix4, open: number, flash: number) => { if (h.n >= h.mesh.instanceMatrix.count) return; h.mesh.setMatrixAt(h.n, m); h.life.setXY(h.n++, open, flash); }, done = (h: Herd, rim = true) => { h.mesh.count = h.n; h.mesh.visible = h.n > 0; h.mesh.instanceMatrix.needsUpdate = h.life.needsUpdate = true; h.rim.follow(rim); h.n = 0; };
  const eggs = herd(egg(), 26, 3.4), brood = herd(young(), 30, 1.9);
  // the slabs, and the walls with the holes
  const slabs = SLABS.map((L, i) => { const o = hide(new THREE.Mesh(slabShape(L.half, L.off, i * 7 + 2), wall)); first(o); return o; }), ew = endWall(), walls = FOLDS.map(() => hide(new THREE.Mesh(ew, wall))), holes = HOLES.x.map((_x, i) => { const t = tear(w, 6, i * 2.1, false); first(t); return hide(t); });
  // the skins: each hangs on the wall all round, and is held by its knot; strands run from there
  const veils = VEILS.map(([s, x, y], i) => {
    const [W, H, cy] = skin(s), G = new Grown(), r = rng(60 + i), rim = (a: number) => { const [u, v] = outline(a, W + 3, H + 3); return [u, cy + v]; }, n = 15;
    G.sheet(96, 14, (u, v) => { const [X, Yy] = rim(u * Math.PI * 2), q = v ** 0.8, st = Math.abs(Math.sin(u * Math.PI * n)); return [[x + (X - x) * q, y + (Yy - y) * q, -9 * Math.sin(q * Math.PI) * (0.7 + 0.3 * st) + 2.2 * (1 - st) * Math.sin(q * Math.PI)], Math.max(0, Math.sin(u * Math.PI * 2 * n + i) * 0.5 + 0.62 * Math.sin(v * Math.PI) - 0.32 + 0.25 * Math.sin(u * 31 + v * 9)) * (v > 0.12 && v < 0.93 ? 1 : 0), 0.95]; });
    for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * Math.PI * 2, [X, Yy] = rim(a), j = r() * 3; G.tube([[x, y, 0.5, 1.7], [x + (X - x) * 0.3 + j, y + (Yy - y) * 0.3, -5, 0.8], [x + (X - x) * 0.7, y + (Yy - y) * 0.7 + j, -5, 0.7], [X, Yy, 0, 2.2]], 7, 16); }
    G.ball([x, y, 0.6], [4.6, 4.2, 3.6], 18, 14, (t, a) => [1 + 0.1 * Math.sin(a * 5 + t * 8), Math.max(hole(t, a, 0.5, Math.PI / 2, 0.22, 0.75), hole(t, a, 0.75, 0.4, 0.1, 0.4), hole(t, a, 0.3, 2.7, 0.1, 0.4)), 0.3]);
    const mat = fleshMaterial(w, { size: 8, sheer: true, grain: 2.4 }), o = hide(new THREE.Mesh(G.done(), mat)); mat.u.uBreath.value.set(0.7, 1.3, 30); mat.u.uTorn.value.set(x, y, 0, 0); first(o); return { o, mat, s, x, y, gone: -1 };
  });
  const waves = [0, 1, 2, 3].map((i) => { const o = hide(wave(w, i * 1.9)); o.frustumCulled = false; o.renderOrder = 2; first(o); return o; });
  // what they left: ships of theirs that did not get out; and some shells of eggs, over a crate, a good way before one meets the first egg
  const dm = steel({ panel: 5, edge: 0.25, grime: 1, seed: 47 }, sw.shafts); dm.u.uGlow.value = 0; dm.u.uTint.value.setRGB(0.5, 0.5, 0.52); const lost = ([["gunship", 6985, -9, 0, 0.5, 0.35, 1], ["swarmer", 7395, 12, 0, 2.2, 1.9, 1.5], ["interceptor", 7590, -15, 0, -1.2, 0.8, 1.4], ["gunship", 7760, 14, 0, 2.6, -0.5, 1]] as [keyof Kit["fleet"], number, number, number, number, number, number][]).flatMap(([name, s, x, , yaw, roll, big]) => { const f = kit.fleet[name]; if (!f) return []; const lo = tubeAt(s)[1], g = hide(new THREE.Group()), y = lo - 2; for (const p of f.parts) { const q = p.geo.clone(), at = new THREE.Matrix4().multiplyMatrices(stands(s, x, y), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.2, yaw, roll))).multiply(new THREE.Matrix4().makeScale(f.scale * big, f.scale * big, f.scale * big)); bakeAt(q, at); g.add(new THREE.Mesh(q, dm)); } return [{ g, s, x, y, yaw, roll, k: f.scale * big }]; });
  const shells: [number, number, number, number][] = [[7424, -7, 0.3, 0.42], [7427, -8.4, -0.4, 0.3], [7421.5, -8, 0.7, 0.24], [7735, 9, 0.2, 0.5]];
  const queen = createQueen(root, w, sw.hall, hm), cubes = [eggs.mat.u, brood.mat.u]; void DEEP;
  return {
    queen,
    update(n: Now, s: number, lines: Lines, sprites: Sprites) {
      const { m, a, d, sec } = n, T = m.t - 1 + a, q = m.sp ?? {}; w.time = sec; w.how = SHOWS; w.fine = s > DEEP.dark ? 4 : 3;
      for (const u of [...cubes, ...veils.map((v) => v.mat.u)]) { u.uT.value = sec; setCube(u.uCube, world(s + 120, 0, 0), rail.f.h, sw.shafts.uLamps.value); for (const c of u.uCube.value) c.addScalar(0.10); u.uCube.value[4].addScalar(0.4); u.uCube.value[2].add(VIOLET); }
      SLABS.forEach((L, i) => { const o = slabs[i]; o.visible = L.s > s - 12 && L.s < s + 900; if (o.visible) { onRail(o, A + L.s, 0, SLAB.cy); o.rotateZ(L.ph + (L.w * T) / 120); } });
      const fi = FOLDS.findIndex((f) => f.s > s - 3 && f.s < s + 700); walls.forEach((o, i) => { o.visible = i === fi; if (o.visible) onRail(o, A + FOLDS[i].s); }); holes.forEach((t, i) => { t.visible = fi >= 0; if (fi < 0) return; onRail(t, A + FOLDS[fi].s + 1.5, HOLES.x[i], HOLES.y[i]); const right = q.fk === fi && q.fr === i, k = right ? 1 : 0; t.u.uR.value = HOLES.r * 1.12; t.u.uT.value = sec; t.u.uIn.value = 0.6; t.u.uPoint.value += (k * (q.fl > 0 ? 1.3 : 0.75) - t.u.uPoint.value) * 0.08; t.u.uEdge.value = right && q.fl > 0 ? 2.4 : 1; });
      // the skins
      veils.forEach((v, i) => { const e = m.e.find((o) => o.k === K.veil && o.mi === i); if (e || s < v.s - 700 || s > v.s + 60) v.gone = -1; else if (v.gone < 0 && (q.nv ?? 0) > i) v.gone = T; const t = v.gone < 0 ? 0 : (T - v.gone) / 120; v.o.visible = v.s > s - 6 && v.s < s + 690 && (!!e || (v.gone >= 0 && t < 1.1)); if (!v.o.visible) return; onRail(v.o, A + v.s); v.mat.u.uTorn.value.w = t > 0 ? 3 + 74 * t : 0; v.mat.u.uFlash.value = e ? Math.max(0, 1 - (T - e.hit) / 9) * 0.5 : 0; v.mat.u.uMid.value.copy(v.o.position); v.mat.u.uVein.value = 0.5 + 0.2 * Math.sin(sec * 1.4); });
      // eggs and young
      for (const e of m.e) {
        if (e.k === K.egg && e.d > d - 30) { const k = e.s ? clamp(e.s / 78) : 0, f = Math.max(0, 1 - (T - e.hit) / 9); railMatrix(M, e.d, e.x, e.y).multiply(M2.makeRotationZ(Math.atan2(e.x, -e.y))); M.multiply(M2.makeTranslation(0, -4.5, 0)).multiply(S1.makeScale(1 + 0.12 * k + 0.05 * Math.sin(sec * (3 + 14 * k) + e.id), 1 + 0.22 * k, 1 + 0.12 * k)); put(eggs, M, 0.35 + 0.65 * k, f * 0.5 + k * 0.12); }
        else if (e.k === K.brood) { const x = lerp(e.px, e.x, a), y = lerp(e.py, e.y, a), D = lerp(e.pd, e.d, a), p = mapped(x, y, d - D), k = clamp((e.t + 8) / 40); M.makeRotationY(rail.turn(D) + Math.PI + e.yaw + 0.3 * Math.sin(sec * 7 + e.id)).multiply(M2.makeRotationZ(sec * 1.3 + e.id)); M.setPosition(p[0], p[1], p[2]); M.multiply(S1.makeScale(k, k * (1 + 0.12 * Math.sin(sec * 11 + e.id)), k)); put(brood, M, 1, 0.1); }
      }
      const live = eggs.n; if (SHOWS > 0) for (const [S, x, h, k] of shells) if (S > s - 20 && S < s + 500) { const lo = tubeAt(S)[1]; railMatrix(M, A + S, x, lo - 5 + h).multiply(M2.makeRotationZ(0.3 * k)).multiply(S1.makeScale(k, k * 0.8, k)); put(eggs, M, 0.2, 0); } done(eggs, live > 0 && s > DEEP.grown - 700); done(brood);
      for (const l of lost) { l.g.visible = l.s > s - 40 && l.s < s + 900; if (l.g.visible) { onRail(l.g, A + l.s, l.x, l.y); l.g.rotateY(l.yaw * 0); l.g.quaternion.multiply(E.setFromEuler(EU.set(0.2, l.yaw, l.roll))); l.g.scale.setScalar(l.k); } }
      // what runs up the shaft at you
      let j = 0; const run = (S: number, x: number, y: number, r: number, i: number) => { const by = S - s; if (by <= -2 || by > BEAT.see || j >= waves.length) return; const o = waves[j++], D = waveAt(S, s); o.visible = true; onRail(o, A + D); o.u.uHole.value.set(x, y, r, 0); o.u.uT.value = sec; o.u.uSeed.value = i * 1.3; o.u.uOpen.value = clamp((BEAT.see - by) / 60); o.u.uIn.value = 0.75; o.u.uSize.value = 26; };
      for (const o of waves) o.visible = false; if (s > DEEP.beat - BEAT.see && s < DEEP.nest) WAVES.forEach((v, i) => run(v.s, v.x, v.y, v.r, i)); if (q.who === 2) { if (q.ws) run(q.ws, q.wx, q.wy, q.wr, 1); if (q.vs) run(q.vs, q.vx, q.vy, q.vr, 2); }
      // echoes that are no ship: a small one far up in the gallery; and in the dark, before you and in the rock, one that is far too large
      if (m.pg.length && SHOWS > 0) { const small = s > 2350 && s < 2950, big = s > DEEP.dark - 250 && s < DEEP.folds + 200; if (small || big) { const S = small ? 2990 : Math.max(s + 430, 9900), k = small ? 0.16 : 1, x0 = small ? 30 : 150 * Math.cos((s - DEEP.dark) / 260), y0 = small ? 16 : 12 + 20 * Math.sin(s / 140), D = A + S, b = lit(m, x0, y0, D, a) * (small ? 0.5 : 0.75); if (b > 0.02) shape(lines, d - D, x0, y0, k, sec, b, Math.sign(-Math.sin((s - DEEP.dark) / 260)) || 1); } }
      queen.update(n, lines, sprites);
    },
  };
}
const VIOLET = new THREE.Vector3(0.30, 0.10, 0.28), E = new THREE.Quaternion(), EU = new THREE.Euler();
/** What a ping makes of something that is alive and very large: outlines of a long back, ringed, and of legs that move. */
function shape(lines: Lines, z: number, x0: number, y0: number, k: number, sec: number, b: number, way: number) {
  const at = (t: number): [number, number, number] => { const q = t * 5 - 1; return [x0 - way * k * (t - 0.4) * 150, y0 + k * (18 * Math.sin(q + sec * 0.7) + 8 * Math.cos(t * 9)), z - k * 26 * Math.sin(t * 4)]; }, thick = (t: number) => k * (4 + 26 * Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 1.4), N = 22;
  for (let i = 0; i < N; i++) { const t = i / N, c = at(t), r = thick(t), e = at((i + 1) / N), r2 = thick((i + 1) / N); let px = 0, py = 0, pz = 0; for (let j = 0; j <= 14; j++) { const a = (j / 14) * Math.PI * 2, x = c[0], y = c[1] + Math.sin(a) * r, Z = c[2] + Math.cos(a) * r; if (j) lines.add(px, py, pz, x, y, Z, 0.35 * k + 0.05, 0.35 * k + 0.05, ECHO, b * 0.5, b * 0.5, 0.3); px = x; py = y; pz = Z; } for (const s of [-1, 1]) lines.add(c[0], c[1] + s * r, c[2], e[0], e[1] + s * r2, e[2], 0.5 * k + 0.05, 0.5 * k + 0.05, ECHO, b * 0.8, b * 0.8, 0.3); }
  for (let i = 0; i < 6; i++) { const c = at(0.12 + i * 0.05), s = i % 2 ? 1 : -1, w = Math.sin(sec * 1.6 + i * 1.1), kx = c[0] + way * k * (14 + 10 * w), ky = c[1] + s * k * 44, ex = c[0] + way * k * (40 + 22 * w), ey = c[1] + s * k * (70 - 14 * w); lines.add(c[0], c[1], c[2], kx, ky, c[2] + 12 * k, 0.8 * k + 0.05, 0.6 * k + 0.05, ECHO, b, b, 0.3); lines.add(kx, ky, c[2] + 12 * k, ex, ey, c[2] + 20 * k, 0.6 * k + 0.05, 0.2 * k, ECHO, b, b * 0.6, 0.3); }
}
void grownAt;
