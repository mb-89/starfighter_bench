// arms.ts — the reactor's chamber and its four side chambers as you see them: the wall with its portals, the passages and halls
// (shapes: passages.ts), the pylons, the lines and beams that carry their power to the core, and the shield it makes there.
// All numbers from sim/mission/room.ts. What still feeds the shield is lit; what is dead is dark, and shut.
import * as THREE from "three";
import type { FleetModel } from "../fleet/models.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { clamp, lerp, rng } from "../../core/math.ts";
import { ARMS, MAIN, armOf, at, crown, hole, place, type Path } from "../../sim/mission/room.ts";
import { B } from "../../sim/mission/boss.ts";
import { K, type Mission } from "../../sim/mission/types.ts";
import { GRATES, conduit, drain, drainMouths, grate, inner, leaf, portal, pylon } from "./passages.ts";

type Hull = ReturnType<typeof hullMaterial>;
const SEGS = 36, DEG = Math.PI / 180, all = [0, 1, 2, 3];
const TINT: [number, number, number][] = [[0.6, 1, 1.35], [1.6, 0.85, 0.5], [1.05, 0.7, 1.5], [0.65, 1.3, 0.8]];

export function createArms(R: FleetModel, wall: Hull, root: THREE.Object3D) {
  const geo = (id: string) => R.parts.find((p) => p.id === id)!.geo, cham = new THREE.Group(), room = new THREE.Group(); root.add(cham); cham.add(room);
  const T = new THREE.Matrix4(), C = new THREE.Color();
  const round = (a: number) => new THREE.Matrix4().makeRotationY(-a * DEG).multiply(T.makeTranslation(0, 0, -MAIN.r)); // a: degrees from ahead, to the right
  const many = (id: string, list: number[]) => { const q = new THREE.InstancedMesh(geo(id), wall, list.length); list.forEach((a, i) => { q.setMatrixAt(i, round(a)); const n = all.reduce((o, j) => { const w = Math.max(0, Math.cos((a - [50, 130, -140, -50][j]) * DEG)) ** 3; return o.map((c, k) => c + (TINT[j][k] - 1) * w); }, [1, 1, 1]); q.setColorAt(i, C.setRGB(n[0], n[1], n[2])); }); q.frustumCulled = false; room.add(q); return q; };
  const deg = (A: Path, j: number) => Math.round(Math.atan2(A.x[j], A.z[j]) / DEG / 10) * 10, taken = new Set(ARMS.flatMap((A) => [deg(A, 6), deg(A, A.n - 7)]));
  many("seg", Array.from({ length: SEGS }, (_, i) => (i - 17) * 10).filter((a) => a % 180 && !taken.has(a))); many("gate", [0, 180]);
  const cap = new THREE.Mesh(geo("cap"), wall), floor = new THREE.Mesh(geo("cap"), wall); floor.rotation.x = Math.PI; room.add(cap, floor);

  // the fifth way (relays.ts): its mouths are two of a row of drains, all alike
  const old = hullMaterial({ ...R.wear, windows: 0, panel: 7, grime: 0.95, seed: 26 }), pipe = new THREE.Mesh(drain().done(), hullMaterial({ ...R.wear, windows: 0, panel: 2.2, edge: 0.06, grime: 1, seed: 36 })); room.add(new THREE.Mesh(drainMouths().done(), wall)); cham.add(pipe);
  { const g = new THREE.InstancedMesh(grate().done(), old, GRATES.length); GRATES.forEach((a, i) => g.setMatrixAt(i, round(a).multiply(T.makeTranslation(0, ARMS[4].y[0], 0)))); g.frustumCulled = false; room.add(g); }

  const uT = { value: 0 }, glsl = "varying vec3 vP, vN, vV; varying vec2 vUv;", vert = `${glsl} void main(){ vP = position; vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`;
  const energy = (u: Record<string, { value: unknown }>, body: string, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ uniforms: { uT, ...u }, vertexShader: vert, fragmentShader: `${glsl} uniform float uT; ${body}`, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o });
  const wear = { ...R.wear, windows: 0 }, up = new THREE.Vector3(0, 1, 0);

  const arms = all.map((i) => {
    const A = ARMS[i], out = hullMaterial({ ...wear, panel: 9, seed: 20 + i }), mat = hullMaterial({ ...wear, panel: [1.7, 2.4, 1.9, 1.5][i], edge: 0.07, seed: 30 + i }), tint = TINT[i].map((q) => 0.9 + (q - 1) * 0.45) as [number, number, number]; out.u.uTint.value.setRGB(...TINT[i]); mat.u.uTint.value.setRGB(...tint);
    room.add(new THREE.Mesh(portal(i).done(), out));
    const near = new THREE.Group(); cham.add(near); near.add(new THREE.Mesh(inner(i).done(), mat));
    // the line that carries its power, along the way and up to the crown
    const uL = { uOn: { value: 1 } }, line = new THREE.Mesh(conduit(i), energy(uL, `uniform float uOn; void main(){ float f = abs(dot(normalize(vN), vV)), p = pow(.5 + .5*sin((vUv.x*${(A.len / 20).toFixed(1)} - uT*2.6)*6.2832), 5.); gl_FragColor = vec4(mix(vec3(.01,.02,.05), vec3(.10,.42,1.25)*(.45 + 1.5*p) + vec3(.5,.75,1.)*pow(f, 4.)*(.25 + p), uOn), 1.); }`, { transparent: false, depthWrite: true, blending: THREE.NoBlending })); near.add(line);
    // the pylons: what stands, what hangs, the crystal between
    const cells = A.cells.map(([s, off, y], j) => {
      const q = at(i, s), lo = A.bore ? Math.sqrt(q.w ** 2 - off ** 2) + y : q.t + y, hi = A.bore ? Math.sqrt(q.w ** 2 - off ** 2) - y : q.t - y, m = hullMaterial({ ...wear, panel: 2, edge: 0.07, seed: 41 + i * 3 + j }), g = new THREE.Group(), p = place(i, s, off, y); g.position.set(p[0], p[1], -p[2]); g.rotation.y = at(i, s).h; near.add(g);
      const foot = new THREE.Mesh(pylon(A.r, lo, hi, 1).done(), m), head = new THREE.Mesh(pylon(A.r, lo, hi, -1).done(), m), top = new THREE.Group(); head.position.y = -hi; top.position.y = hi; top.add(head); g.add(foot, top);
      const uC = { uHit: { value: 0 } }, cry = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.8, 1, 6, 1).translate(0, 0.5, 0), energy(uC, "uniform float uHit; void main(){ float f = abs(dot(normalize(vN), vV)); float b = .8 + .2*sin(uT*7. + vP.y*5.); gl_FragColor = vec4((vec3(.12,.48,1.35)*(.7 + f*1.1) + vec3(.6,.85,1.)*pow(f, 5.)*1.4 + vec3(.7,.9,1.)*(1. - abs(vP.y))*.0)*b + vec3(1.1)*uHit, 1.); }", { transparent: false, depthWrite: true, blending: THREE.NoBlending })), low = new THREE.Mesh(cry.geometry, cry.material); cry.scale.set(A.r * 0.62, A.r * 1.05, A.r * 0.62); low.scale.copy(cry.scale); low.rotation.x = Math.PI; const crystal = new THREE.Group(); crystal.add(cry, low); g.add(crystal);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(A.r * 1.02, 20, 14), energy({}, "void main(){ float f = abs(dot(normalize(vN), vV)); gl_FragColor = vec4(vec3(.05,.2,.62)*pow(f, 3.)*(.8 + .2*sin(uT*9.)), 1.); }")); halo.renderOrder = 17; crystal.add(halo);
      return { g, m, top, crystal, uC, was: false, died: -1e9, hi, lo };
    });
    // the beam to the core: from the crown over its portal to the shield
    const c = crown(i), from = new THREE.Vector3(c[0], c[1], -c[2]), len = from.length() - B.shield, uB = { uOn: { value: 1 } };
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, len, 18, 1, true), energy(uB, `uniform float uOn; void main(){ float f = abs(dot(normalize(vN), vV)), s = vUv.y*${(len / 60).toFixed(1)} + uT*2.6, p = pow(.5 + .5*sin(s*6.2832), 7.); gl_FragColor = vec4((vec3(.06,.28,.95)*(.30 + .9*p)*f*f*f + vec3(.55,.82,1.)*pow(f, 14.)*(1.2 + 2.*p))*uOn, 1.); }`));
    beam.position.copy(from).multiplyScalar((from.length() + B.shield) / 2 / from.length()); beam.quaternion.setFromUnitVectors(up, from.clone().normalize()); beam.renderOrder = 17; beam.frustumCulled = false; room.add(beam);
    const head = new THREE.Mesh(geo("emitter"), out); head.position.copy(from); head.scale.setScalar(1.25); head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), from.clone().normalize()); room.add(head);
    return { A, out, mat, near, uL, cells, uB, beam, dir: from.normalize(), shut: 0, died: -1e9, was: false };
  });
  // leaves: two to every press, to every door at the end of a way out, and to every way in (they shut when it is dead)
  const doors = [...all.flatMap((i) => ARMS[i].gates.filter((g) => g.kind === "shutter").map((g) => ({ i, g, s: g.s, l: g.len / 2 }))), ...all.map((i) => ({ i, g: null, s: ARMS[i].door, l: 2.6 })), ...all.map((i) => ({ i, g: null, s: 3, l: 2.6 }))], red = hullMaterial({ ...wear, panel: 1, edge: 0.03, seed: 12 });
  const leaves = new THREE.InstancedMesh(leaf().done(), red, doors.length * 2); leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage); leaves.frustumCulled = false; cham.add(leaves);
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), pair = (n: number, o: number) => { const { i, s, l } = doors[n], q = at(i, s), w = q.w + 0.5, t = q.t + 0.6, c = Math.cos(q.h), e = Math.sin(q.h); for (const k of [0, 1]) { const f = k ? -1 : 1; X.set(c * w * f, 0, -e * w * f); Y.set(0, t * f, 0); Z.set(-e * l, 0, -c * l).negate(); M.makeBasis(X, Y, Z); M.setPosition(q.x + c * o * f, q.y, -(q.z + e * o * f)); leaves.setMatrixAt(n * 2 + k, M); } };
  // splinters of a crystal that burst
  const bits = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.95, 2.4), toneMapped: false }), 26); bits.frustumCulled = false; bits.visible = false; cham.add(bits); const Q = new THREE.Quaternion();

  // the shield: tiles of light. On the side of a beam that is gone, tiles are gone too
  const uS = { uOn: { value: 1 }, uHit: { value: 0 }, uDir: { value: arms.map((a) => new THREE.Vector4(a.dir.x, a.dir.y, a.dir.z, 1)) } }, shield = new THREE.Mesh(new THREE.IcosahedronGeometry(B.shield, 14), energy(uS, `
    uniform float uOn, uHit; uniform vec4 uDir[4];
    vec4 hex(vec2 p){ vec2 r = vec2(1., 1.732), h = r*.5, a = mod(p, r) - h, b = mod(p - h, r) - h; vec2 g = dot(a,a) < dot(b,b) ? a : b; vec2 id = p - g; g = abs(g); return vec4(.5 - max(dot(g, normalize(r)), g.x), id, 0.); }
    float rnd(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y)*p.x); }
    void main(){ vec3 n = normalize(vP), q = abs(n); vec2 p = q.y > q.x && q.y > q.z ? n.xz/q.y : q.x > q.z ? n.zy/q.x : n.xy/q.z;
      vec4 t = hex(p*6. + 40.); float f = abs(dot(normalize(vN), vV)), e = 1. - smoothstep(.02, .09, t.x), w = .5 + .5*sin(n.y*9. - uT*2.6);
      float best = -2., live = 1., spot = 0.; for (int i = 0; i < 4; i++) { float d = dot(normalize(vec3(n.x, 0., n.z)), normalize(vec3(uDir[i].x, 0., uDir[i].z))); if (d > best) { best = d; live = uDir[i].w; } spot += uDir[i].w*exp((dot(n, uDir[i].xyz) - 1.)*60.); }
      float r = rnd(floor(t.yz*8. + .5)), hole = step(r, .62*(1. - live)), flick = live < .5 ? .45 + .55*step(.35, fract(sin(floor(uT*9. + r*20.)*12.9)*43.7)) : 1.;
      vec3 c = vec3(.10,.42,1.15)*(pow(max(1. - f, 0.), 2.)*1.4 + e*(.22 + .34*w) + .07) + vec3(.7,.9,1.)*(pow(max(1. - f, 0.), 7.)*.6 + uHit*(e*1.1 + .12)) + vec3(.5,.8,1.2)*spot*1.6;
      gl_FragColor = vec4(c*uOn*flick*(1. - hole), 1.); }`, { side: THREE.DoubleSide })); shield.renderOrder = 17; room.add(shield);

  let last = 0;
  return {
    cham, room,
    /** Is the great chamber to be seen from there? (Deep in a way it is not: nothing of it is drawn then.) */
    seen(m: Mission) { if (m.arm < 0) return true; const s = m.was[1] ?? 0, A = ARMS[m.arm]; return m.was[3] < 0 ? s > A.len - 60 || s < 250 : s < 60 || s > A.len - 250; },
    /** x, z: you, in the chamber; at: the core in the picture; turn: which way the chamber lies there. */
    update(m: Mission, a: number, sec: number, x: number, z: number, pos: number[], turn: number, gone: boolean) {
      const dt = clamp(sec - last, 0, 0.1); last = sec; cham.position.set(pos[0], 0, pos[2]); cham.rotation.y = turn; uT.value = sec;
      const inside = m.mode === 2 || (m.mode === 1 && m.arena > 0), T0 = m.t - 1 + a; room.visible = this.seen(m); bits.visible = false; red.u.uGlow.value = 0.35 + 1.3 * Math.max(0, Math.sin(sec * 6)) ** 2;
      arms.forEach((q, i) => {
        const on = !!((m.boss.cells >> i) & 1) && !gone; if (!on && q.was) q.died = sec; q.was = on; const dead = on ? 0 : clamp((sec - q.died) / 1.4), blink = dead > 0 && dead < 1 ? (Math.sin(sec * 47) * Math.sin(sec * 13) > 0 ? 1 : 0.1) * (1 - dead) : 0;
        q.shut = clamp(q.shut + (on || (m.arm === i && (m.was[1] ?? 0) < 70) ? -dt : dt) * 0.8);
        q.out.u.uGlow.value = on ? 1.5 + 0.2 * Math.sin(sec * 2 + i) : blink; q.mat.u.uGlow.value = on ? 1 : Math.max(blink, 0.28); q.uL.uOn.value = on ? 1 : blink; q.beam.visible = m.mode !== 3 && (on || blink > 0.05); uS.uDir.value[i].w = on ? 1 : 0;
        const [e, o] = [at(i, 0), at(i, q.A.len)].map((s) => ({ x: s.x, z: s.z })), open = q.shut < 1 || m.boss.doors[i] > 0; q.near.visible = inside && (m.arm === i || (m.arm < 0 && open && Math.min(Math.hypot(e.x - x, e.z - z), Math.hypot(o.x - x, o.z - z)) < 640));
        let hurt = 0; q.cells.forEach((c, j) => {
          const s = m.e.find((k) => k.k === K.cell && armOf(k) === i && k.mi === j), lives = !!s && on; if (!lives && c.was) c.died = sec; c.was = lives; const t = lives ? 0 : sec - c.died, fl = s ? Math.max(0, 1 - (T0 - s.hit) / 9) : 0; hurt = Math.max(hurt, fl);
          c.crystal.visible = lives; c.crystal.rotation.y = sec * 1.3 + j; c.uC.uHit.value = fl * 0.8; c.m.u.uFlash.value = fl * 0.5; c.m.u.uBurn.value = lives && s ? (1 - s.hp / s.max) * 0.6 : 0.62; c.m.u.uGlow.value = lives ? 1.3 : 0; c.m.u.uTime.value = sec;
          // what hung there comes down, and lies where it fell
          const fall = lives ? 0 : Math.min(1, (t / 1.15) ** 2), drop = c.hi + c.lo; c.top.position.y = c.hi - (drop - q.A.r * 1.1) * fall; c.top.rotation.set(fall * 1.15, 0, fall * (j % 2 ? -0.5 : 0.7)); c.top.position.x = fall * q.A.r * 0.5;
          if (t < 1.6 && !lives) { const r = rng(i * 7 + j + 3); bits.visible = q.near.visible; for (let n = 0; n < bits.count; n++) { const u = r() * 6.283, v = r() * 2 - 1, k = 18 + r() * 60, l = (1 - Math.exp(-t * 2.2)) / 2.2, h = Math.sqrt(1 - v * v); X.set(Math.cos(u) * h * k * l, v * k * l * 0.6 - 5 * t * t, Math.sin(u) * h * k * l).add(c.g.position); Q.setFromEuler(new THREE.Euler(t * 9 * r(), t * 7 * r(), u)); const b = q.A.r * (0.1 + 0.2 * r()) * clamp((1.6 - t) * 2); bits.setMatrixAt(n, M.compose(X, Q, Y.set(b * 0.5, b * 1.6, b * 0.5))); } bits.instanceMatrix.needsUpdate = true; }
        });
        q.uB.uOn.value = on ? 1 - 0.55 * hurt : blink;
      });
      { const e = at(4, 0), o = at(4, ARMS[4].len); pipe.visible = inside && (m.arm === 4 || (m.arm < 0 && Math.min(Math.hypot(e.x - x, e.z - z), Math.hypot(o.x - x, o.z - z)) < 640)); }
      leaves.visible = inside; if (inside) { doors.forEach((q, n) => { const w = at(q.i, q.s).w + 0.5; pair(n, q.g ? hole(q.i, q.g, T0).w : n < doors.length - 4 ? w * m.boss.doors[q.i] : w * (1 - arms[q.i].shut)); }); leaves.instanceMatrix.needsUpdate = true; }
      const core = m.e.find((e) => e.k === K.core), n = all.reduce((q, i) => q + ((m.boss.cells >> i) & 1), 0);
      shield.visible = n > 0 && !gone && m.mode !== 3; uS.uOn.value = lerp(0.6, 1, n / 4) * (n < 3 && Math.sin(sec * 31) * Math.sin(sec * 7.3) > 0.55 + n * 0.12 ? 0.35 : 1); uS.uHit.value = core ? Math.max(0, 1 - (T0 - core.hit) / 10) : 0;
    },
  };
}
