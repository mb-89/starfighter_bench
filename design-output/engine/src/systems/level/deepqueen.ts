// deepqueen.ts — moves the queen (her shapes: queenshape.ts; her rules: sim/mission/queen.ts), the tear she hangs in, the limbs she reaches
// through the walls with, and the two tears before her that lead to her or back to you.
import * as THREE from "three";
import type { Now } from "./ways.ts";
import { mapped, onRail, rail } from "../../render/bend.ts";
import { clamp, lerp } from "../../core/math.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { NEST } from "../../sim/mission/deep.ts";
import { AT, BIG, END, Q, eyes, foldAt, lance, limbOf } from "../../sim/mission/queen.ts";
import { K } from "../../sim/mission/types.ts";
import { SP, type Lines, type RGB, type Sprites } from "../fx/batch.ts";
import type { Warp } from "../../render/warpwindow.ts";
import { fleshMaterial, type V } from "./flesh.ts";
import { back, head, jaw, leg, reach, trunk, wing } from "./queenshape.ts";
import { tear } from "./deepfold.ts";
import { setCube, type Switch } from "./minelight.ts";
import { HALL_LAMPS, clampArm, cradle } from "./minegear.ts";
import { mark } from "./mark.ts";

const A = MINE.at, ROSE: RGB = [1, 0.36, 0.74], soft = (t: number) => { const u = clamp(t); return u * u * (3 - 2 * u); };
/** Where in the hall something is, as its lamps see it (it repeats itself). */
const inHall = (s: number, x: number, y: number): V => [x, y, -((((s - NEST.at - 120) % NEST.period) + NEST.period) % NEST.period)];
export function createQueen(root: THREE.Object3D, w: Warp, hall: Switch, hm: THREE.Material) {
  const g = new THREE.Group(), all = new THREE.Group(); g.visible = false; root.add(g); g.add(all); const mat = fleshMaterial(w, { size: 11 }), web = fleshMaterial(w, { size: 15, both: true }), M = (q: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D) => { const o = new THREE.Mesh(q, m); o.frustumCulled = false; p.add(o); return o; }; web.u.uBreath.value.set(0.5, 1.1, 40); mat.u.uBreath.value.set(0.22, 1.7, 26);
  const body = M(trunk(), mat, all), skull = new THREE.Group(), rump = new THREE.Group(); body.onBeforeRender = (gl) => w.draw(gl); skull.position.set(0, 19, 6); all.add(skull, rump); M(head(), mat, skull); const jg = jaw(), jaws = [1, -1].map((s) => { const o = M(jg, mat, skull); o.position.set(s * 2.2, -3, 7); if (s < 0) { o.scale.x = -1; } return o; });
  rump.position.set(0, -13, -3); const bk = M(back(), mat, rump); bk.position.set(0, 13, 3);
  // six legs: shoulder, knee, foot
  const legs = ([[8, 13, 1, 34, 24, 8, 50, 6, 12], [10, 5, 1, 40, 8, 12, 58, -16, 8], [8, -5, 1, 30, -2, 14, 42, -36, 10]] as number[][]).flatMap(([x, y, z, kx, ky, kz, ex, ey, ez], i) => [1, -1].map((s) => { const o = new THREE.Group(); o.position.set(s * x, y, z); all.add(o); M(leg([s * ex, ey - y + 6, ez], [s * kx, ky - y + 14, kz]), mat, o); return { o, s, i }; }));
  const wings = [1, -1].flatMap((s) => [1, -1].map((up) => { const o = new THREE.Group(); o.position.set(s * 6, up > 0 ? 15 : 7, -7); all.add(o); M(wing(s, up * (up > 0 ? 1 : 0.8), 11 + s + up * 3), web, o); return { o, s, up }; }));
  const great = tear(w, 30, 0.7, false); great.u.uIn.value = 0.42; great.u.uSoft.value = 4.6; root.add(great); great.visible = false; great.renderOrder = -1;
  const within = tear(w, 9, 0, false); within.visible = false; within.renderOrder = 5; within.frustumCulled = false; root.add(within);
  const rg = reach(), limbs = Array.from({ length: 6 }, () => { const m = fleshMaterial(w, { size: 7 }), o = M(rg, m, root), t = tear(w, 8, Math.random()); t.visible = o.visible = false; mark(o); root.add(t); return { o, m, t }; }); limbs.forEach((l, i) => { l.t.u.uSeed.value = i * 1.7; });
  const two = [0, 1].map((i) => { const t = tear(w, 7, i * 2.3); t.visible = false; root.add(t); return t; });
  const ring = M(cradle().done(), hm, root); { const n = ring.geometry.attributes.position.count; ring.geometry.setAttribute("bake", new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.55), 3)); } ring.visible = false;
  const cg = clampArm().done(); cg.setAttribute("bake", new THREE.BufferAttribute(new Float32Array(cg.attributes.position.count * 3).fill(0.6), 3)); const clamps = Array.from({ length: 6 }, () => { const o = M(cg, hm, root); o.visible = false; return o; });
  const dir = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), back3 = new THREE.Vector3(0.5, 0.16, 0.42);
  return {
    light: { k: 0, x: 0, y: 0, z: 0, c: ROSE as RGB },
    update({ m, a, d, sec }: Now, lines: Lines, sprites: Sprites) {
      const s = d - A, q = m.sp, is = !!q && q.who === 2; this.light.k = 0; const lies = A + NEST.lies, seenAsleep = !is && m.route === 1 && s > NEST.at - 900 && s < NEST.lies && m.mode === 0, up = is || seenAsleep; for (const l of limbs) l.o.visible = l.t.visible = false; for (const t of two) t.visible = false; within.visible = false;
      ring.visible = s > NEST.at - 900 && s < NEST.lies + 80 && (seenAsleep || is); for (const c of clamps) c.visible = ring.visible; if (!up) { g.visible = great.visible = false; return; }
      const T = m.t - 1 + a, e = m.e.find((o) => o.k === K.queen), ph = is ? q!.ph : 0, pT = is ? q!.T - 1 + a : 0, x = is ? lerp(q!.px, q!.x, a) : 0, y = is ? lerp(q!.py, q!.y, a) : 4, z = is ? (ph ? lerp(q!.pz, q!.z, a) : lies - d) : lies - d, D = d + z, dk = is ? lerp(q!.pdk, q!.dk, a) : 0, here = is ? lerp(q!.pin, q!.in, a) : 0;
      if (ring.visible) { onRail(ring, lies); const free = is && q!.free ? clamp((T - q!.free) / 70) : 0; clamps.forEach((c, i) => { const an = (i / 6) * Math.PI * 2 + 0.52; onRail(c, lies + 4, Math.cos(an) * 62, 3 + Math.sin(an) * 46); c.rotateZ(an + Math.PI / 2 + free * (i % 2 ? 1.1 : -1.1)); c.rotateX(-free * 0.9 - (i % 3) * 0.1); }); }
      // the fall into it: she first, then you
      const gone = ph === 4, u0 = gone ? clamp(pT / END.drawn) : 0, u1 = gone ? clamp((pT - 60) / (END.you - 60)) : 0;
      onRail(g, D, x, y); g.visible = !(gone && pT > END.drawn); g.scale.setScalar(BIG * (1 - 0.93 * u0 * u0)); if (gone) g.position.z -= 40 * u0 * u0; great.visible = true; onRail(great, D + (gone ? 0 : 24), x * 0.6, y); great.u.uT.value = sec; great.visible = ph !== 2 || pT < 160; const wide = gone ? 66 * (1 - 0.35 * soft(pT / 180)) + 60 * u1 ** 4 : ph === 0 ? 50 : ph === 2 ? 62 * (1 - clamp(pT / 150)) : ph === 3 ? 66 * soft(pT / 150) : 62; great.u.uR.value = Math.max(0.1, wide); great.u.uIn.value = (gone ? 0.7 + 0.5 * u1 : 0.8) * (1 - 0.3 * dk); great.u.uSize.value = 30; great.u.uPoint.value = gone ? soft(u1) * 0.9 : 0.12; great.rotation.z = 0;
      if (gone && pT > END.you - 2) { const k = clamp((pT - END.you) / (END.out - END.you)); within.visible = true; g.visible = great.visible = false; within.position.set(0, 0, -30); within.rotation.set(0, 0, 0); within.u.uR.value = 90; within.u.uOpen.value = 1; within.u.uEdge.value = 0; within.u.uT.value = sec; within.u.uSize.value = 11 - 5 * k; within.u.uIn.value = 0.85 * Math.min(1, k * 6 + 0.4); within.u.uPoint.value = k * k * 0.9; return; }
      // how much of her is here, how much light falls on her, what is open
      const glare = ph === 2 ? Math.max(eyes(q!), Math.min(1, q!.seen / 90) * 0.8) : 1, fl = e ? Math.max(0, 1 - (T - e.hit) / 9) * 0.55 : 0, open = ph === 2 ? 0.25 + 0.75 * glare : ph === 0 ? 0.55 + 0.1 * Math.sin(sec * 0.7) : 1; for (const k of [mat, web]) { setCube(k.u.uCube, inHall(D - A, x, y), 0, hall.uLamps.value, HALL_LAMPS); const c = k.u.uCube.value; for (let i = 0; i < 6; i++) { c[i].multiplyScalar(2.4); c[i].addScaledVector(back3, (i === 5 ? 1.5 : i === 4 ? 0.62 : 0.4) * (1 - dk * 0.97)); } }
      const mid = mapped(x, y, -z); for (const k of [mat, web]) { k.u.uT.value = sec; k.u.uMid.value.set(mid[0], mid[1], mid[2]); k.u.uFlash.value = fl; k.u.uOpen.value = open * (gone ? 1 : 1); k.u.uLight.value = (ph === 2 ? 0.12 + 0.75 * glare : ph === 0 ? 0.45 : 0.85); k.u.uVein.value = ph === 2 ? 0.05 + 0.9 * glare : 0.6 + here * 0.6; k.u.uIn.value = ph === 0 || ph === 2 ? 1 : ph === 1 ? 0.35 : ph === 3 ? 0.2 + 0.8 * here : 1 - u0; }
      // how she lies: in her tear; or on the wall, head to you, her back drawn after her
      const on = ph === 2 ? soft(pT / 120) : ph === 3 ? 1 - soft(pT / 160) : 0, an = is ? q!.a : 0, mv = ph === 2 && q!.mv > 0 ? Math.sin((1 - q!.mv / q!.mt) * Math.PI) : 0; all.rotation.set(0.1 * Math.sin(sec * 0.6) + on * 0.25, 0.12 * Math.sin(sec * 0.43), on * wrap(Math.atan2(Math.cos(an), -Math.sin(an)))); all.position.y = 0; all.scale.setScalar(on ? 1 - 0.18 * on : 1); rump.rotation.set(on * 1.45 + 0.09 * Math.sin(sec * 0.8), 0.08 * Math.sin(sec * 0.55 + 1), 0.05 * Math.sin(sec * 0.7));
      skull.rotation.set(0.12 + 0.12 * Math.sin(sec * 0.9) - on * 0.2, clamp((v0(m) - x) / 160, -0.5, 0.5), 0.16 * Math.sin(sec * 0.5)); const bite = is && q!.at ? soft(q!.u / 50) * 0.7 : 0.12 + 0.1 * Math.sin(sec * 1.7); jaws.forEach((o, i) => o.rotation.set(0, (i ? -1 : 1) * bite, 0));
      const run = sec * (ph === 2 ? 5 + 9 * mv : 0.8), far = ph === 2 ? 0.16 + 0.26 * mv : 0.06; legs.forEach(({ o, s, i }) => { const p = run + i * 2.1 + (s > 0 ? 0 : Math.PI); o.rotation.set(Math.sin(p) * far * 1.2, s * Math.cos(p) * far, s * (Math.max(0, Math.cos(p)) * far * 0.8 + here * -0.12)); if (here) o.position.z = 1 + here * 6; });
      wings.forEach(({ o, s, up }) => { const f = Math.sin(sec * 0.9 + up) * 0.12; o.rotation.set(0, s * (0.15 + on * 0.75 + f - here * 0.25), s * up * (-on * 0.55 + f * 0.5)); });
      // what she does
      if (ph) {
        const eye = mapped(x + AT.eyes[0], y + AT.eyes[1] * (ph === 2 ? 0.3 : 1), -(z - AT.eyes[2])), k = ph < 4 ? eyes(q!) : 0; if (k > 0.05) { sprites.bend = null; sprites.add(SP.glow, eye[0], eye[1], eye[2] + 4, 9 + 13 * k, 0, 0, 0, ROSE, 0.55 * k); }
        const l = lance(q!); if (l) { const f = l.near > 0.62 ? 1 : 0.35 + 0.5 * l.near, p = mapped(l.x, l.y, 0); lines.bend = null; lines.add(eye[0], eye[1], eye[2], p[0], p[1], p[2], 0.45, 0.10 + 0.12 * l.near, ROSE, 1.1 * f, 0.8 * f, 0.55); if (l.near > 0.62) lines.add(eye[0], eye[1], eye[2], p[0], p[1], p[2], 1.8, 0.4, ROSE, 0.25, 0.12, 0); sprites.bend = null; sprites.add(SP.ring, p[0], p[1], p[2] - 2, 6 - 3 * l.near, 0.3, 1, 0, ROSE, 0.8 * f); }
        lines.bend = sprites.bend = mapped; this.light = { k: 900 * (1 - dk) + 3000 * k + (e && here > 0.5 ? 1500 : 0), x: eye[0], y: eye[1], z: eye[2] + 26, c: ROSE };
      }
      // her limbs, each out of its own small tear
      let n = 0; for (const o of m.e) { if (o.k !== K.limb || n >= limbs.length) continue; const L = limbOf(o, o.t - 1 + a), l = limbs[n++], p = mapped(L.x, L.y, d - o.d), c = Math.cos(L.a), si = Math.sin(L.a); l.t.visible = L.open > 0.01; l.t.position.set(p[0], p[1], p[2]); dir.set(c, si, 0.35).normalize(); l.t.quaternion.setFromUnitVectors(Z, dir); l.t.u.uR.value = 15; l.t.u.uOpen.value = L.open; l.t.u.uT.value = sec; l.t.u.uIn.value = 0.75; l.t.u.uPoint.value = 0.5 * (1 - L.out);
        l.o.visible = L.out > 0.01; l.o.position.copy(l.t.position); dir.set(c, si, 0); l.o.quaternion.setFromUnitVectors(Y, dir); l.o.rotateY(sec * 0.25 + o.id); l.o.scale.set(1, Math.max(0.02, L.out), 1); const k = l.m; k.u.uT.value = sec; k.u.uMid.value.set(p[0] + c * 34, p[1] + si * 34, p[2]); k.u.uFlash.value = Math.max(0, 1 - (T - o.hit) / 9) * 0.6; k.u.uLight.value = 1; k.u.uVein.value = 1.2; k.u.uBreath.value.set(0.3, 4, 30); for (let i = 0; i < 6; i++) k.u.uCube.value[i].copy(mat.u.uCube.value[i]); }
      // the room folded round her
      if (ph === 3) two.forEach((t, i) => { const [X, Yy] = foldAt(q!, i, T), p = mapped(X, Yy, -Q.fold), right = i === q!.fr, k = lerp(0, 1, q!.fo); t.visible = k > 0.01; t.position.set(p[0], p[1], p[2]); t.u.uR.value = Q.hole; t.u.uOpen.value = k; t.u.uT.value = sec; t.u.uIn.value = 0.62; t.u.uPoint.value = right ? 0.9 + (q!.fl > 0 ? 0.5 : 0) : 0; t.u.uEdge.value = right && q!.fl > 0 ? 2.2 : 1; });
    },
  };
}
const wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q)), v0 = (m: Now["m"]) => (m.aim ? m.aim.x * 40 : 0);
