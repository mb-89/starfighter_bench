// saucerway.ts — the gate at the end of the burning carrier, the hangar behind it, the saucer and its jump, drawn. The models: saucer.js
// and dock.js (cad-workbench). Sim: sim/mission/saucer.ts, saucerplay.ts. The light that is no lamp: saucerjump.ts.
//
// The dock is one model in two places. While you are in the ship it lies where your way leads, at the height of your way; seen from
// outside it hangs under the drives, LIFT lower (nobody sees both). And when the carrier breaks it goes with the rear half.
import * as THREE from "three";
import type { Kit, Now, Way } from "./ways.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { mark } from "./mark.ts";
import { inWorld, mapped, onRail, rail, wreck } from "../../render/bend.ts";
import { ARMS, BERTH, DOCK, FALL, FALLS, LIFT, OPENS, RELAYS, ablaze } from "../../sim/mission/saucer.ts";
import { DISC, GUNS, JUMP, PH, TURRET, faces, leaving, sheet } from "../../sim/mission/saucerplay.ts";
import { SAUCER } from "../../sim/mission/spurs.ts";
import { BEND2, EXIT, THROAT } from "../../sim/mission/level1.ts";
import { BLOW } from "../../sim/mission/descent.ts";
import type { Enemy, Mission } from "../../sim/mission/types.ts";
import { half } from "./fall.ts";
import { createSheet, createTear, hauled } from "./saucerjump.ts";
import { clamp, lerp } from "../../core/math.ts";

/** Where a fuel line of the hangar is torn and burns: side, height, how far along. */
const FIRES = [[-118, -104, 610], [126, -100, 700], [-150, -60, 800], [140, -104, 905], [-120, -104, 985]] as const;
const A = SAUCER.at, Q = Math.PI / 2, ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
/** On the way out everybody knows: seconds after you are out yourself (and always the same: nothing holds you up there) it is let go, is
 *  free of the dock, and cuts space open. Until it is free it goes as in the dock (leaving); then a wide turn round the stern and past
 *  behind you, off to the side of where you look, in the carrier's frame. Whoever looks sees it; what is to be shot is elsewhere. */
const AWAY = { go: BLOW - 9, free: 7.9, cut: 14.5 }, PATH = [[-4892, -392, -1000], [-5190, -330, -1000], [-1490, 40, -3220], [-1683, 130, -3520]], END_V = 158;
/** Where it is so many seconds after it is let go, and which way it heads. */
function away(t: number, p: THREE.Vector3, f: THREE.Vector3) {
  const D = AWAY.cut - AWAY.free, u = clamp((t - AWAY.free) / D), v = 1 - u, [a, b, c, d] = PATH, k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u], e = [-v * v, v * v - 2 * v * u, 2 * v * u - u * u, u * u]; const at = (w: number[], i: number) => a[i] * w[0] + b[i] * w[1] + c[i] * w[2] + d[i] * w[3];
  p.set(at(k, 0), at(k, 1), at(k, 2)); f.set(at(e, 0), at(e, 1), at(e, 2)).normalize(); if (t > AWAY.cut) p.addScaledVector(f, END_V * (t - AWAY.cut));
}

export function createSaucerWay(k: Kit): Way {
  const D = k.fleet.dock, S = k.fleet.saucer, T = k.fleet.turret, g = (m: typeof D, id: string) => k.geo(m, id);
  const mats = { gate: hullMaterial({ ...D.wear, panel: 13, seed: 31, grime: 0.7 }), hall: hullMaterial({ ...D.wear, panel: 26, seed: 33 }), out: hullMaterial({ ...D.wear, panel: 90, edge: 1.1, relief: 0.45, seed: 35 }), ship: hullMaterial({ ...S.wear, seed: 6 }), ring: hullMaterial({ ...S.wear, panel: 5, seed: 8 }) };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, to: THREE.Object3D, shadow = false) => { const q = new THREE.Mesh(geo, mat); q.castShadow = shadow; q.receiveShadow = true; to.add(q); return q; };
  const many = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, to: THREE.Object3D) => { const q = new THREE.InstancedMesh(geo, mat, n); q.frustumCulled = false; q.receiveShadow = true; to.add(q); return q; };

  // ── the dock ──
  const dock = new THREE.Group(), hold = new THREE.Group(); hold.add(dock); k.root.add(hold);
  const junction = mesh(g(D, "junction"), k.mats.rib, dock), frame = mesh(g(D, "frame"), mats.gate, dock), leaves = [mesh(g(D, "leaf"), mats.gate, dock), mesh(g(D, "leaf"), mats.gate, dock)], bolts = many(g(D, "bolt"), mats.gate, RELAYS, dock), guides = many(g(D, "guide"), mats.gate, RELAYS, dock);
  const hall = new THREE.Group(); dock.add(hall); const front = mesh(g(D, "front"), mats.hall, hall), bays = many(g(D, "bay"), mats.hall, 6, hall), cradle = mesh(g(D, "cradle"), mats.hall, hall), bridges = many(g(D, "gantry"), mats.gate, FALLS.length, hall), arms = many(g(D, "arm"), mats.gate, ARMS.length, hall);
  const stern = mesh(g(D, "stern"), mats.hall, dock), doors = [mesh(g(D, "door"), mats.out, dock), mesh(g(D, "door"), mats.out, dock)], pod = mesh(g(D, "pod"), mats.out, dock); void front;
  const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), P = new THREE.Vector3(), R = new THREE.Quaternion(), R2 = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1), C = new THREE.Color(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < 6; i++) bays.setMatrixAt(i, M.makeTranslation(0, 0, -(DOCK.from + 105 * (i + 0.5))));
  cradle.position.set(0, DOCK.lo, -BERTH.s); doors[1].scale.x = -1; leaves[1].rotation.z = Math.PI; stern.position.z = 0;
  // the five lamps on the gate, one for each relay, in the relays' own colour; and round each the bright inside of its housing
  const lens = new THREE.InstancedMesh(new THREE.SphereGeometry(12.4, 24, 8, 0, Math.PI * 2, 0, 1.0).rotateX(Q).translate(0, 0, -6.8), new THREE.MeshBasicMaterial(), RELAYS), bowl = new THREE.InstancedMesh(new THREE.RingGeometry(10.2, 13.2, 24), new THREE.MeshBasicMaterial(), RELAYS); lens.frustumCulled = bowl.frustumCulled = false; dock.add(lens, bowl);
  // (a basic colour is not lit, only shown: over 1 it glows as every lamp here does)
  const bolt = (i: number) => (i - 2) * 34;

  // ── the saucer ──
  const ship = new THREE.Group(), body = new THREE.Group(); ship.add(body); k.root.add(ship); const hull = mesh(g(S, "hull"), mats.ship, body, true), ring = mesh(g(S, "ring"), mats.ring, body, true); hull.frustumCulled = ring.frustumCulled = false; void hull;
  const guns = GUNS.map((v) => { const mat = hullMaterial(T.wear), base = new THREE.Group(), head = new THREE.Group(), parts = ["base", "head", "guns"].map((id) => { const q = mesh(g(T, id), mat, id === "base" ? base : head); mark(q); return q; }); base.add(head); base.position.set(v[0], v[1] > 0 ? 19.6 : -17.6, v[2]); if (v[1] < 0) base.rotation.x = Math.PI; base.scale.setScalar(0.62); body.add(base); return { base, head, barrels: parts[2], mat, rims: parts.map((q) => q.children[0]) }; });
  // (the red rim every enemy has is hidden by the hull behind them: so each stands in a collar of red lamps, lit while it lives)
  const collar = new THREE.InstancedMesh(new THREE.TorusGeometry(8.6, 0.5, 5, 28).rotateX(Q), new THREE.MeshBasicMaterial(), GUNS.length); collar.frustumCulled = false; body.add(collar); GUNS.forEach((v, i) => collar.setMatrixAt(i, M.makeTranslation(v[0], v[1] > 0 ? 20.6 : -18.6, v[2])));
  const flame = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: "varying float vZ; varying vec3 vN, vV; void main(){ vZ = position.z; vec4 p = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix*p; }", fragmentShader: "varying float vZ; varying vec3 vN, vV; uniform float uT, uK; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6), z = clamp(vZ, 0., 1.), d = .8 + .2*sin(z*34. - uT*50.); gl_FragColor = vec4(mix(vec3(1.6,.95,.5), vec3(1.1,.28,.06), z)*f*(1. - z)*(1. - z)*d*uK, 1.); }" });
  const cone = new THREE.CylinderGeometry(0.28, 1, 1, 14, 6, true).rotateX(Q).translate(0, 0, 0.5), flames = [-18, 0, 18].map((x) => { const q = new THREE.Mesh(cone, flame); q.position.set(x, 0, 92); q.renderOrder = 12; body.add(q); return q; });
  // (the same flame where a gun was torn out of its feed, and from the hangar's torn fuel lines)
  const torches = GUNS.map((v) => { const q = new THREE.Mesh(cone, flame); q.position.set(v[0], v[1] > 0 ? 20 : -18, v[2]); q.rotation.set(v[1] > 0 ? -Q - 0.25 : Q + 0.25, 0, 0); q.renderOrder = 12; q.visible = false; body.add(q); return q; });
  const jets = FIRES.map(([x, y, q], i) => { const m = new THREE.Mesh(cone, flame); m.position.set(x, y, -q); m.rotation.set(-Q + 0.12 * (i % 3), x > 0 ? -0.5 : 0.5, 0, "YXZ"); m.renderOrder = 12; hall.add(m); return m; });
  const blade = createSheet(); body.add(blade.mesh); const tear = createTear(), tearHold = new THREE.Group(); tearHold.add(tear.group); k.root.add(tearHold);
  const v3 = new THREE.Vector3(), F = new THREE.Vector3(), F2 = new THREE.Vector3();
  // what of it has reached the plane of the tear is on the other side
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 1e7); for (const q of [mats.ship, mats.ring, ...guns.map((q) => q.mat)]) q.clippingPlanes = [plane];

  /** The dock where it is now, and how much of it is to be seen. in_: you are in the ship; doors: how far they stand open. */
  function place(n: Now, in_: boolean) {
    if (in_) { onRail(hold, A); dock.position.set(0, 0, 0); dock.rotation.set(0, 0, 0); return; }
    const dead = wreck.sec > BLOW + 0.35; if (dead) { const h = half(-1, wreck.sec); inWorld(hold, -3300 + h.x + wreck.x, h.y + wreck.y, -1000 + h.z + wreck.z, h.yaw); hold.rotateZ(h.roll); hold.rotateX(h.pitch); dock.position.set(-400, -LIFT, 0); } else { inWorld(hold, wreck.x, wreck.y, wreck.z); dock.position.set(-3700, -LIFT, -1000); }
    dock.rotation.set(0, Q, 0); void n;
  }
  function gate(m: Mission, a: number) {
    const t = m.sp?.gate ? (m.t - 1 + a - m.sp.gate) / 120 : -1, up = 62 * ease((t - OPENS.bolts) / OPENS.leaves), sec = m.t / 120; leaves[0].position.y = up; leaves[1].position.y = -up;
    for (let i = 0; i < RELAYS; i++) { const gone = (m.rl >> i) & 1, off = up + (gone ? 24 * (t < 0 ? 0.25 : ease(0.25 + t / OPENS.bolts)) : 0); bolts.setMatrixAt(i, M.makeTranslation(bolt(i), off, 0)); guides.setMatrixAt(i, M.makeTranslation(bolt(i), up, 0)); M.makeTranslation(bolt(i), off + 6, -DOCK.gate + 14.6); lens.setMatrixAt(i, M); M.makeTranslation(bolt(i), off + 6, -DOCK.gate + 15.7); bowl.setMatrixAt(i, M);
      const p = gone ? 0 : 0.88 + 0.12 * Math.sin(sec * 5 + i * 1.3); lens.setColorAt(i, gone ? C.setRGB(0.012, 0.016, 0.02) : C.setRGB(2.5 * p, 0.42 * p, 0.95 * p)); bowl.setColorAt(i, gone ? C.setRGB(0.02, 0.022, 0.026) : C.setRGB(0.75 * p, 0.09 * p, 0.25 * p)); }
    for (const q of [bolts, guides, lens, bowl]) q.instanceMatrix.needsUpdate = true; lens.instanceColor!.needsUpdate = bowl.instanceColor!.needsUpdate = true;
  }
  const slide = (k0: number) => { doors[0].position.x = 172 * k0; doors[1].position.x = -172 * k0; };

  return {
    update(n) {
      const { m, a, d, sec } = n, sp = m.sp, on2 = m.route === 2 && !!sp, sD = d - A, s = on2 ? sD : d - BEND2;
      const inside = on2 ? s < DOCK.to + 260 && wreck.sec < 0 : !m.route && d > BEND2 - 1900 && d < BEND2 + 480 && m.mode !== 5, outside = !inside && (on2 ? s < 9000 : m.route !== 1 && m.route !== 3 && (d < THROAT || d > EXIT - 200)), open = !inside ? false : on2 || !!sp?.gate;
      hold.visible = inside || outside; for (const q of Object.values(mats)) q.u.uTime.value = sec;
      const fire = m.mode === 3 || ablaze(m), strobe = Math.sin(sec * 7) > 0 ? 1 : 0; mats.gate.u.uBurn.value = fire ? 0.12 : 0; mats.gate.u.uGlow.value = fire ? 0.9 + 0.7 * strobe : 1; mats.hall.u.uBurn.value = 0.16; mats.hall.u.uGlow.value = 1.2; mats.out.u.uBurn.value = on2 ? 0.45 : wreck.sec > 0 ? clamp(wreck.sec / BLOW) * 0.9 : 0; mats.out.u.uGlow.value = wreck.sec > BLOW ? 0.2 : 1.3;
      const T0 = wreck.sec - AWAY.go, route0 = !m.route && wreck.sec > 0 && (m.mode === 5 || m.mode === 1) ? T0 : -1, T2 = on2 ? lerp(sp!.T - 1 / 120, sp!.T, a) : 0;
      if (hold.visible) {
        place(n, inside); junction.visible = inside && s < 900; frame.visible = inside && s < 1000; for (const q of [...leaves, bolts, guides, lens, bowl]) q.visible = frame.visible; if (inside) gate(m, a);
        hall.visible = open || route0 > -2; stern.visible = hall.visible || outside; pod.visible = outside || (on2 && s > DOCK.to - 120); doors[0].visible = doors[1].visible = stern.visible;
        slide(on2 ? ease((T2 - 0.6) / 3.6) : ease((route0 + 1.2) / 3.4));
        if (hall.visible) {
          jets.forEach((q, i) => q.scale.set(6, 6, 62 + 9 * Math.sin(sec * 17 + i * 2) + 5 * Math.sin(sec * 41 + i)));
          FALLS.forEach((f, i) => { const t = sp?.[`f${i}`] ? (m.t - 1 + a - sp[`f${i}`]) / 120 : -1, u = clamp(t / FALL), q = u * (2 - u) * 0.35 + u * 0.65, jam = t > FALL ? 0.03 * Math.exp(-(t - FALL) * 5) * Math.sin((t - FALL) * 40) : 0; bridges.setMatrixAt(i, M.compose(P.set(0, lerp(f.from, f.to, t < 0 ? 0 : q), -f.s), R.setFromEuler(E.set(0.35 * Math.sin(Math.PI * u) + jam, f.yaw * q, f.tilt * q + 0.12 * Math.sin(Math.PI * u) + jam, "YXZ")), ONE)); });
          const back = on2 ? ease((T2 - 0.1) / 1.8) : route0 > -1.5 ? ease((route0 + 1.5) / 1.8) : 0; ARMS.forEach((q, i) => arms.setMatrixAt(i, M.compose(P.set(q[0] * 184, q[2], -q[1]), R.setFromAxisAngle(Y, (q[0] > 0 ? 0 : Math.PI) + q[0] * back * (1.1 + 0.2 * (i % 3))), ONE)));
          bridges.instanceMatrix.needsUpdate = arms.instanceMatrix.needsUpdate = true;
        }
      }

      // ── the saucer: where, and how it lies ──
      let see = false, w = 0, jump = -1, burn = 0, charge = 0; const lost = m.route === 2 && sp ? GUNS.map((_, i) => !m.e.some((e) => e.k === TURRET && e.mi === i && e.hp > 0)) : null; tear.group.visible = false; blade.mesh.visible = false; ship.scale.set(1, 1, 1); plane.normal.set(0, 0, 1); plane.constant = 1e7; let haul: ReturnType<typeof hauled> = null;
      if (on2) {
        const q = (key: string) => { const p = sp![`_${key}`] ?? sp![key]; let to = sp![key] - p; if (key === "q" && to < -1) to += Math.PI * 2; return p + to * a; }; see = sp!.ph !== PH.gone; w = q("q");
        const sd = q("d"), x = q("x"), y = q("y"); onRail(ship, sd, x, y); ship.quaternion.multiply(R.setFromAxisAngle(Z, q("r"))).multiply(R2.setFromAxisAngle(X, q("p"))).multiply(R.setFromAxisAngle(Y, q("a")));
        burn = 0.05 + lost!.filter(Boolean).length * 0.025; charge = clamp((sp!.w - 1) / 9);
        if (sp!.jt >= 0) { jump = (m.t - 1 + a - sp!.jt) / 120; onRail(tearHold, sp!.jd, 0, 4); tear.update(jump, true, sec, n.pix); haul = see ? hauled(jump, sd - sp!.jd) : null; if (haul && jump > JUMP.open) onRail(ship, sp!.jd + (haul.stern + haul.bow) / 2, x, y); }
        blade.update(sp!.ph === PH.fight && sp!.edge && m.mode !== 1 ? (sp!.t - 1 + a) / 120 : -1, sec);
      } else if (route0 > -3 || (inside && open)) {
        // the way everybody knows: it goes by itself, whether you look or not
        const t = Math.max(0, route0), p = leaving(t), cut = AWAY.cut; see = true; w = sec * 0.9; charge = clamp((t - cut + 2.6) / 2.4); w += charge * charge * 9; jump = route0 > cut ? t - cut : -1;
        dock.updateWorldMatrix(true, false); const at = (o: THREE.Object3D, q: readonly number[]) => { M.copy(hold.matrixWorld).multiply(M2.compose(dock.position, R.setFromEuler(dock.rotation), ONE)); M.decompose(o.position, o.quaternion, v3); o.position.copy(P.set(q[0], q[1], -q[2]).applyMatrix4(M)); };
        if (route0 > AWAY.free) fix(t); else at(ship, p);
        if (jump >= 0) { haul = hauled(jump, -JUMP.ahead); if (!haul) see = false; tear.update(jump, false, sec, n.pix); }
      }
      if (haul && jump > JUMP.open) { const L = (haul.bow - haul.stern) / (2 * DISC.r); if (!on2) { ship.position.copy(tearHold.position); ship.quaternion.copy(tearHold.quaternion); ship.translateZ(-(haul.stern + haul.bow) / 2); } ship.scale.set(haul.thin, haul.thin, L); plane.setFromNormalAndCoplanarPoint(v3.set(0, 0, 1).applyQuaternion(tearHold.quaternion), tearHold.position); }
      ship.visible = see; if (!see) return;
      ring.rotation.y = -w; mats.ship.u.uBurn.value = burn; mats.ship.u.uGlow.value = on2 ? 1.1 + charge * 0.9 : 2.2 + charge; mats.ship.u.uLight.value = on2 ? 1 : 2.4; // (far off and against the sun: there its lights are what one sees)
      mats.ring.u.uGlow.value = 1 + 2.6 * charge * (0.85 + 0.15 * Math.sin(sec * 31)); flame.uniforms.uT.value = sec; const push = on2 && sp!.ph === PH.dock ? clamp(sp!.T - 1.6) : route0 >= 0 ? clamp(route0 - 1.6) : inside ? 0 : 1; for (const [i, f] of flames.entries()) f.scale.set(6, 6, 0.1 + push * (46 + 8 * Math.sin(sec * 23 + i * 2) + 40 * charge)); for (const f of flames) f.visible = !(haul && jump > JUMP.open); collar.visible = !haul || jump < JUMP.open;
      // its guns: they follow you with their barrels; where one was, a stump that burns
      const u = n.v.level!; collar.instanceColor && (collar.instanceColor.needsUpdate = true); body.updateWorldMatrix(true, false); const you = P.set(u.pic, u.y, 0), all = new Map<number, Enemy>(); for (const e of m.e) if (e.k === TURRET) all.set(e.mi, e);
      guns.forEach((q, i) => {
        const e = on2 ? all.get(i) : null, dead = on2 && !e; q.head.visible = !dead; q.mat.u.uTime.value = sec; q.mat.u.uBurn.value = dead ? 1 : e && e.hp < e.max ? (1 - e.hp / e.max) * 0.8 : 0; q.mat.u.uFlash.value = e ? Math.max(0, 1 - (m.t - 1 + a - e.hit) / 9) * 0.9 : 0; q.mat.u.uGlow.value = dead ? 0.1 : e && e.s > 0 ? 1.2 + 2.2 * (1 - e.s / 62) : 1.1;
        collar.setColorAt(i, e || !on2 ? C.setRGB(1.9, 0.16, 0.08).multiplyScalar(e && e.s > 0 ? 1.7 : on2 ? 1 : 0.35) : C.setRGB(0.015, 0.012, 0.012));
        const live = !!e && m.mode !== 1 && faces(m2w(m, u), e); for (const r of q.rims) r.visible = live;
        torches[i].visible = dead && sp!.ph <= PH.flee && !haul; if (dead) { torches[i].scale.set(1.7, 1.7, 17 + 4 * Math.sin(sec * 19 + i * 2.1)); return; }
        if (on2 && sp!.ph === PH.fight) { v3.copy(you); q.base.worldToLocal(v3); q.head.rotation.y = Math.atan2(-v3.x, -v3.z); const el = clamp(Math.atan2(v3.y - 7, Math.hypot(v3.x, v3.z)), -0.05, 1.35); q.barrels.rotation.x = el; q.barrels.position.set(0, 7.4 - 7.4 * Math.cos(el), -7.4 * Math.sin(el)); } else { q.head.rotation.y = 0; q.barrels.rotation.x = 0; q.barrels.position.set(0, 0, 0); }
      });
    },
    light(n, l) {
      const { m, d, sec } = n, sp = m.sp;
      // the gate has a floodlight of its own over the hall before it: what it is, and that it is shut, is to be seen from far away
      if (m.route !== 1 && m.route !== 3 && m.mode === 3) { const s = d - (m.route ? A : BEND2), w = ease((s + 620) / 200) * (1 - ease((s - 260) / 90)); if (w > 0) { const q = rail.world(-3965, 14, -1000, [0, 0, 0]), L = l.lamps[2]; L.position.set(q[0], q[1], q[2]); L.color.setRGB(1, 0.86, 0.68); L.distance = 420; L.intensity = lerp(L.intensity, 3200, w); l.fog.near = lerp(l.fog.near, 600, w); l.fog.far = lerp(l.fog.far, 2200, w); } if (!m.route) return; }
      if (m.route !== 2 || !sp || d - A > DOCK.to + 200) { if (m.route === 2 && sp && sheet(m) === 2) { const q = mapped(sp.x, sp.y, d - sp.d); l.lamps[0].position.set(q[0] * 0.5, q[1] * 0.5, q[2] * 0.4); l.lamps[0].color.setRGB(1, 0.5, 0.2); l.lamps[0].intensity = 3500; l.lamps[0].distance = 500; } return; }
      const s = d - A, k0 = ease((s - DOCK.gate + 60) / 220) * (1 - ease((s - DOCK.to + 40) / 160)); if (k0 <= 0) return;
      // the hall: the ship's drive and the light under it, the fire that comes through the gate, and one high over the deck where you are
      const put = (i: number, x: number, y: number, S: number, c: number, I: number, far: number) => { const q = mapped(x, y, s - S), L = l.lamps[i]; L.position.set(q[0], q[1], q[2]); L.color.setHex(c); L.distance = far; L.intensity = lerp(L.intensity, I, k0); }, f = 0.8 + 0.2 * Math.sin(sec * 17) * Math.sin(sec * 7.3);
      put(0, 0, sp.y - 50, sp.d - A - 20, 0xffc48a, 12000, 700); put(1, 0, 20, Math.max(DOCK.from - 20, s - 140), 0xff5a1c, 7000 * f, 620); put(2, 0, 120, Math.min(DOCK.to - 60, s + 230), 0xff8a50, 9000, 700); l.head.intensity *= 1 - 0.5 * k0; l.fog.near = lerp(l.fog.near, 420, k0); l.fog.far = lerp(l.fog.far, 2300, k0);
    },
  };
  /** Once it is free of the dock it goes its own way, and leans into the turn; the tear stands where it will be. */
  function fix(t: number) {
    const put = (o: THREE.Object3D, lean: number) => { const q = rail.world(P.x, P.y, P.z, [0, 0, 0]); o.position.set(q[0], q[1], q[2]); const c = Math.cos(rail.f.h), n = Math.sin(rail.f.h); o.quaternion.setFromRotationMatrix(M.lookAt(v3.set(0, 0, 0), F.set(F.x * c - F.z * n, F.y, F.x * n + F.z * c), Y)); o.rotateZ(lean); };
    away(Math.min(t, AWAY.cut) - 0.4, P, F2); away(t, P, F); const turn = F2.x * F.z - F2.z * F.x; put(ship, -clamp(turn * 1.6, -0.6, 0.6) * (1 - clamp((t - AWAY.cut + 1) / 1)));
    away(AWAY.cut + JUMP.open, P, F); P.addScaledVector(F, JUMP.ahead); put(tearHold, 0);
  }
}
/** (faces() asks a world, and only for these) */
const m2w = (m: Mission, u: { x: number; y: number }) => ({ m, ship: { x: u.x, y: u.y } }) as unknown as Parameters<typeof faces>[0];
