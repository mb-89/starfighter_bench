// arms.ts — the reactor's chamber and its four arms as you see them: the wall, the passages with their gates, the halls, the
// shield reactors, the beams they send to the core, and the shield those make round it. All numbers from sim/mission/room.ts.
import * as THREE from "three";
import type { FleetModel } from "../fleet/models.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { lerp } from "../../core/math.ts";
import { ARM, ARMS, MID, hole } from "../../sim/mission/room.ts";
import { B } from "../../sim/mission/boss.ts";
import { K, type Mission } from "../../sim/mission/types.ts";

type Hull = ReturnType<typeof hullMaterial>;
const SEGS = 24, R0 = 420, DEG = Math.PI / 180, FROM = 407, TO = 599, N = 7;

export function createArms(R: FleetModel, wall: Hull, inner: Hull, root: THREE.Object3D) {
  const geo = (id: string) => R.parts.find((p) => p.id === id)!.geo, cham = new THREE.Group(); root.add(cham);
  const M = new THREE.Matrix4(), T = new THREE.Matrix4(), A = new THREE.Matrix4();
  const many = (id: string, mat: Hull, list: THREE.Matrix4[], dynamic = false) => { const q = new THREE.InstancedMesh(geo(id), mat, list.length); list.forEach((m, i) => q.setMatrixAt(i, m)); q.frustumCulled = false; q.receiveShadow = false; if (dynamic) q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); cham.add(q); return q; };
  const round = (a: number) => new THREE.Matrix4().makeRotationY(a).multiply(T.makeTranslation(0, 0, -R0));
  /** An arm's frame: −z outwards, x across, y from its own height; without the height for what belongs to the wall. */
  const frame = (i: number, y = 60) => { const a = ARMS[i]; return new THREE.Matrix4().makeRotationY(-a.az).multiply(T.makeRotationZ(a.k < 0 ? Math.PI : 0)).multiply(T.makeTranslation(0, y, 0)); };
  const F = ARMS.map((_, i) => frame(i)), taken = new Set<number>(), key = (a: number) => ((Math.round(a / (15 * DEG)) % SEGS) + SEGS) % SEGS;
  for (const a of ARMS) { taken.add(key(-a.az + 15 * DEG)); taken.add(key(-a.az - 15 * DEG)); }
  many("seg", wall, Array.from({ length: SEGS }, (_, i) => i).filter((i) => i % (SEGS / 2) && !taken.has(i)).map((i) => round(i * 15 * DEG)));
  many("gate", wall, [0, SEGS / 2].map((i) => round(i * 15 * DEG)));
  many("mouth", wall, ARMS.map((_, i) => frame(i, 0).multiply(round(15 * DEG)))); many("back", wall, ARMS.map((_, i) => frame(i, 0).multiply(round(-15 * DEG))));
  const cap = new THREE.Mesh(geo("cap"), wall), floor = new THREE.Mesh(geo("cap"), wall); floor.rotation.x = Math.PI; cham.add(cap, floor);
  const at = (i: number, u: number, y: number, p: number) => F[i].clone().multiply(T.makeTranslation(u, y, -p));
  const L = (TO - FROM) / N, all = ARMS.map((_, i) => i);
  const inside = [
    many("duct", inner, all.flatMap((i) => [-1, 1].flatMap((s) => Array.from({ length: N }, (_, j) => at(i, s * ARM.leg, 0, FROM + (j + 0.5) * L).multiply(T.makeScale(1, 1, L / 28 + 0.001)))))),
    many("hall", inner, all.map((i) => at(i, 0, 0, MID))),
    ...(["slot", "ledge"] as const).map((k) => many(k, inner, all.flatMap((i) => ARMS[i].gates.filter((g) => g.kind === k).map((g) => { const h = hole(g, 0), s = ARMS[i].k; return at(i, -ARM.leg + h.u, h.y * s, g.p); })))),
  ];
  // leaves: two to every shutter, two to every door at the end of a way out
  const shut = all.flatMap((i) => ARMS[i].gates.filter((g) => g.kind === "shutter").map((g) => ({ i, g }))), leaves = many("leaf", inner, Array.from({ length: (shut.length + 4) * 2 }, () => new THREE.Matrix4()), true); inside.push(leaves);
  const pair = (n: number, i: number, u: number, p: number, w: number) => { for (const s of [0, 1]) { leaves.setMatrixAt(n * 2 + s, A.copy(F[i]).multiply(T.makeTranslation(u + (s ? -w : w), 0, -p)).multiply(M.makeRotationZ(s * Math.PI))); } };

  // the shield reactors; what is theirs is blue, as your own shield is
  const cells = all.map((i) => { const g = new THREE.Group(), mat = hullMaterial({ ...R.wear, windows: 0, panel: 6 }); g.matrixAutoUpdate = false; g.matrix.copy(at(i, ARM.cell, 0, MID)); g.add(new THREE.Mesh(geo("cell"), mat), new THREE.Mesh(geo("heart"), mat)); cham.add(g); return { g, mat, heart: g.children[1] }; });
  const uT = { value: 0 }, glsl = "varying vec3 vP, vN, vV; varying vec2 vUv;", vert = `${glsl} void main(){ vP = position; vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`;
  const energy = (u: Record<string, { value: number }>, body: string, back = false) => new THREE.ShaderMaterial({ uniforms: { uT, ...u }, vertexShader: vert, fragmentShader: `${glsl} uniform float uT; ${Object.keys(u).map((k) => `uniform float ${k};`).join(" ")} ${body}`, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: back ? THREE.DoubleSide : THREE.FrontSide });
  const hearts = cells.map(({ g }) => { const u = { uHit: { value: 0 } }, q = new THREE.Mesh(new THREE.SphereGeometry(4.5, 24, 16), energy(u, "void main(){ float f = abs(dot(normalize(vN), vV)); float b = .75 + .25*sin(uT*9. + vP.y*2.); gl_FragColor = vec4((vec3(.10,.42,1.25)*(.55 + f*f*1.3) + vec3(.5,.8,1.)*pow(f, 7.)*1.5)*b + vec3(1.2)*uHit, 1.); }")); q.renderOrder = 17; g.add(q); return { q, u }; });
  const beams = all.map((i) => {
    const from = new THREE.Vector3(0, 87, 23).applyMatrix4(frame(i, 0).multiply(round(15 * DEG))), len = from.length() - B.shield, u = { uOn: { value: 1 } };
    const q = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, len, 12, 1, true), energy(u, `void main(){ float f = abs(dot(normalize(vN), vV)), s = vUv.y*${(len / 26).toFixed(1)} + uT*3.4; float p = pow(.5 + .5*sin(s*6.2832), 6.); gl_FragColor = vec4((vec3(.08,.34,1.)*(.35 + 1.1*p)*f*f + vec3(.6,.85,1.)*pow(f, 9.)*(.4 + 1.2*p))*uOn, 1.); }`));
    q.position.copy(from).multiplyScalar((from.length() + B.shield) / 2 / from.length()); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().normalize()); q.renderOrder = 17; q.frustumCulled = false; cham.add(q); return { q, u };
  });
  // a line of blue light round the way into an arm whose reactor still runs, red round one that is dead
  const mouths = all.map((i) => { const m = new THREE.MeshBasicMaterial({ color: 0x2f8cff, toneMapped: false }), g = new THREE.Group(); for (const [x, y, w, h] of [[0, 11, 24, 0.9], [0, -11, 24, 0.9], [12, 0, 0.9, 22.9], [-12, 0, 0.9, 22.9]]) { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.8), m); q.position.set(x, 60 + y, 11.4); g.add(q); } g.applyMatrix4(frame(i, 0).multiply(round(15 * DEG))); cham.add(g); return m; });
  const uS = { uOn: { value: 1 }, uHit: { value: 0 } }, shield = new THREE.Mesh(new THREE.IcosahedronGeometry(B.shield, 12), energy(uS, `
    vec2 hex(vec2 p){ vec2 r = vec2(1., 1.732), h = r*.5, a = mod(p, r) - h, b = mod(p - h, r) - h; vec2 g = dot(a,a) < dot(b,b) ? a : b; g = abs(g); return vec2(.5 - max(dot(g, normalize(r)), g.x), 0.); }
    void main(){ vec3 n = normalize(vP), q = abs(n); vec2 p = q.y > q.x && q.y > q.z ? n.xz/q.y : q.x > q.z ? n.zy/q.x : n.xy/q.z;
      float f = abs(dot(normalize(vN), vV)), e = 1. - smoothstep(.02, .09, hex(p*7.).x), w = .5 + .5*sin(n.y*9. - uT*2.6);
      vec3 c = vec3(.10,.42,1.15)*(pow(max(1. - f, 0.), 2.2)*1.5 + e*(.10 + .30*w) + .035) + vec3(.7,.9,1.)*(pow(max(1. - f, 0.), 7.)*.8 + uHit*(e*1.1 + .12));
      gl_FragColor = vec4(c*uOn, 1.); }`, true)); shield.renderOrder = 17; cham.add(shield);

  return {
    cham,
    /** at: the core in the picture; turn: which way the chamber lies there. */
    update(m: Mission, a: number, sec: number, at: number[], turn: number, gone: boolean) {
      cham.position.set(at[0], 0, at[2]); cham.rotation.y = turn; uT.value = sec;
      const near = m.mode === 2 || (m.mode === 1 && m.arena > 0); for (const q of inside) q.visible = near; for (const c of cells) c.g.visible = near;
      if (near) { shut.forEach(({ i, g }, n) => pair(n, i, -ARM.leg, g.p, hole(g, m.t - 1 + a).w)); all.forEach((i) => pair(shut.length + i, i, ARM.leg, ARM.door, 8.3 * m.boss.doors[i])); leaves.instanceMatrix.needsUpdate = true; }
      let hit = 0;
      all.forEach((i) => {
        const on = !!((m.boss.cells >> i) & 1) && !gone, e = m.e.find((q) => q.k === K.cell && q.path === 10 + i), c = cells[i], fl = e ? Math.max(0, 1 - (m.t - 1 + a - e.hit) / 9) : 0;
        c.heart.visible = hearts[i].q.visible = on; hearts[i].u.uHit.value = fl * 0.8; c.mat.u.uFlash.value = fl * 0.5; c.mat.u.uBurn.value = on ? (e ? (1 - e.hp / e.max) * 0.7 : 0) : 0.9; c.mat.u.uGlow.value = on ? 1.4 : 0; c.mat.u.uTime.value = sec;
        mouths[i].color.setRGB(...((on ? [0.06, 0.36, 1.35] : [0.5, 0.05, 0.02]) as [number, number, number])); beams[i].q.visible = on && m.mode !== 3; beams[i].u.uOn.value = 1 - 0.6 * fl; hit = Math.max(hit, 0);
      });
      const core = m.e.find((e) => e.k === K.core), n = [0, 1, 2, 3].reduce((q, i) => q + ((m.boss.cells >> i) & 1), 0);
      shield.visible = n > 0 && !gone && m.mode !== 3; uS.uOn.value = lerp(0.55, 1, n / 4) * (n < 3 && Math.sin(sec * 31) * Math.sin(sec * 7.3) > 0.55 + n * 0.12 ? 0.35 : 1); uS.uHit.value = core ? Math.max(0, 1 - (m.t - 1 + a - core.hit) / 10) : 0;
    },
  };
}
