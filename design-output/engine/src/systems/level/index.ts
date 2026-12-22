// level — draws the mission's places and enemies from the fleet's models, into the ship's
// scene (same sun, same shadows). Everything's place follows from the distance flown (d):
// what lies at D is drawn at z = d − D.
import { mobile } from "../../core/touch.ts";
import * as THREE from "three";
import { mark, markU } from "./mark.ts";
import type { View } from "../../render/view.ts";
import { lerp, clamp, rng } from "../../core/math.ts";
import { loadFleet, type Fleet, type FleetModel } from "../fleet/models.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { SOLIDS, DREAD, THROAT, TUNNEL_END, ARENA, CORE, OUT, EXIT, insideAt } from "../../sim/mission/level1.ts";
import { solidAt, rockHits } from "../../sim/mission/player.ts";
import { upOf } from "../../sim/mission/foes.ts";
import { K, F, type Enemy, type Mission } from "../../sim/mission/types.ts";
import { createFx } from "../fx/index.ts";
import { rockGeometry, rockMaterial } from "./rocks.ts";

type Hull = ReturnType<typeof hullMaterial>;

/** Copies of one part, laid out again each frame from what is near. */
class Copies {
  mesh: THREE.InstancedMesh; n = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, private max: number, parent: THREE.Object3D, shadow = true) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(this.mesh);
  }
  add(m: THREE.Matrix4) { if (this.n < this.max) this.mesh.setMatrixAt(this.n++, m); }
  done() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.clearUpdateRanges(); this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16); this.mesh.instanceMatrix.needsUpdate = true; this.n = 0; }
}

/** One enemy's meshes with a material of its own (flash, damage). */
interface Unit { g: THREE.Group; parts: Record<string, THREE.Mesh>; mat: Hull }
class Pool {
  free = 0; units: Unit[] = [];
  constructor(private model: FleetModel, private scene: THREE.Object3D, private shadow = true) {}
  next(): Unit {
    let u = this.units[this.free++];
    if (!u) {
      const mat = hullMaterial(this.model.wear), g = new THREE.Group(), parts: Record<string, THREE.Mesh> = {};
      for (const p of this.model.parts) { const q = new THREE.Mesh(p.geo, mat); q.castShadow = this.shadow; q.receiveShadow = true; parts[p.id] = q; }
      for (const p of this.model.parts) (p.parent ? parts[p.parent] : g).add(parts[p.id]);
      for (const p of this.model.parts) mark(parts[p.id]);
      g.scale.setScalar(this.model.scale); g.rotation.order = "YXZ"; this.scene.add(g);
      u = { g, parts, mat }; this.units.push(u);
    }
    u.g.visible = true; return u;
  }
  done() { for (let i = this.free; i < this.units.length; i++) this.units[i].g.visible = false; this.free = 0; }
}

export interface Level { readonly enclosed: boolean; readonly ready: boolean; update(v: View, cam: THREE.PerspectiveCamera, pix: number): void }

export function createLevel(gl: THREE.WebGLRenderer, scene: THREE.Scene, sun: THREE.DirectionalLight): Level {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const fx = createFx(); scene.add(fx.group);
  // the sun's shadows, sharp, round where you are
  sun.castShadow = true; { const n = mobile ? 1024 : 2048; sun.shadow.mapSize.set(n, n); }; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12; sun.shadow.radius = 1;
  Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 1, far: 900 }); sun.shadow.camera.updateProjectionMatrix();
  const sunDir = sun.position.clone().normalize();
  // three lamps that go where they are needed: blasts, the tunnel's lights, the core
  const lamps = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 420, 1.6); scene.add(l); return l; });
  // your own headlight: only indoors
  const head = new THREE.SpotLight(0xdfeaff, 0, 340, 0.5, 0.7, 1.4); scene.add(head, head.target);
  scene.fog = new THREE.Fog(0x05060a, 1e5, 1e6);

  let fleet: Fleet | null = null, build: ReturnType<typeof assemble> | null = null;
  loadFleet("./fleet/fleet.json").then((f) => { fleet = f; build = assemble(f); }).catch((e) => console.error("fleet:", e));

  function assemble(f: Fleet) {
    const D = f.dread, R = f.reactor, geo = (m: FleetModel, id: string) => m.parts.find((p) => p.id === id)!.geo;
    const wear = D.wear, plain = { ...wear, windows: 0 };
    const mats = { hull: hullMaterial({ ...wear, panel: 38, windows: 5, edge: 1.2 }), mod: hullMaterial(wear), rib: hullMaterial({ ...wear, windows: 0, seed: 5 }), door: hullMaterial({ ...plain, panel: 11, grime: 0.8, seed: 9 }), cham: hullMaterial({ ...R.wear, windows: 0, seed: 3 }), petal: hullMaterial({ ...R.wear, windows: 0, panel: 6 }), stern: hullMaterial({ ...wear, panel: 20, windows: 4, edge: 0.7 }), wreck: hullMaterial({ ...f.wreck.wear, grime: 1 }) };
    const hull = new THREE.Mesh(geo(D, "hull"), mats.hull); hull.castShadow = hull.receiveShadow = true; hull.frustumCulled = false; root.add(hull);
    const mk = (id: string, mat: THREE.Material, n: number) => new Copies(geo(D, id), mat, n, root);
    const c = { wallA: mk("wallA", mats.mod, 26), wallB: mk("wallB", mats.mod, 26), wallC: mk("wallC", mats.mod, 26), floorA: mk("floorA", mats.mod, 14), floorB: mk("floorB", mats.mod, 14), girder: mk("girder", mats.mod, 8), ribA: mk("ribA", mats.rib, 26), ribB: mk("ribB", mats.rib, 26), door: mk("door", mats.door, 14), beam: mk("beam", mats.door, 12) };
    const throat = new THREE.Mesh(geo(D, "throat"), mats.mod), plug = new THREE.Mesh(geo(D, "plug"), mats.door), stern = new THREE.Mesh(geo(D, "stern"), mats.stern);
    for (const q of [throat, plug, stern]) { q.castShadow = q.receiveShadow = true; root.add(q); }
    // the chamber turns as one; the core in it turns the other way
    const cham = new THREE.Group(); root.add(cham);
    const segs = 20, seg = new THREE.InstancedMesh(geo(R, "seg"), mats.cham, segs - 2), gate = new THREE.InstancedMesh(geo(R, "gate"), mats.cham, 2), M = new THREE.Matrix4(), T = new THREE.Matrix4();
    let ns = 0, ng = 0;
    for (let i = 0; i < segs; i++) { const a = (i / segs) * Math.PI * 2; M.makeRotationY(a).multiply(T.makeTranslation(0, 0, -250)); if (i % 10 === 0) gate.setMatrixAt(ng++, M); else seg.setMatrixAt(ns++, M); }
    for (const q of [seg, gate]) { q.receiveShadow = false; q.frustumCulled = false; cham.add(q); }
    const cap = new THREE.Mesh(geo(R, "cap"), mats.cham), floor = new THREE.Mesh(geo(R, "cap"), mats.cham); floor.rotation.x = Math.PI; cham.add(cap, floor);
    const core = new THREE.Group(); root.add(core);
    const petals = Array.from({ length: 12 }, (_, i) => { const p = new THREE.Mesh(geo(R, "petal"), mats.petal), h = new THREE.Group(); h.add(p); core.add(h); void i; return { h, p }; });
    const ring1 = new THREE.Mesh(geo(R, "ring1"), mats.petal), ring2 = new THREE.Mesh(geo(R, "ring2"), mats.petal); root.add(ring1, ring2);
    const sunU = { uT: { value: 0 }, uHot: { value: 0 }, uHit: { value: 0 } };
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(25, 24), new THREE.ShaderMaterial({
      uniforms: sunU, vertexShader: "varying vec3 vP, vN, vV; void main(){ vP = position; vec4 w = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }",
      fragmentShader: /* glsl */ `varying vec3 vP, vN, vV; uniform float uT, uHot, uHit;
        vec3 h3(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
        vec2 cell(vec3 p){ vec3 i = floor(p), f = p - i; float a = 9., b = 9.; for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){ vec3 g = vec3(x,y,z), o = g + .5 + .42*sin(uT*1.3 + 6.28*h3(i+g)) - f; float d = dot(o,o); if (d < a){ b = a; a = d; } else if (d < b) b = d; } return sqrt(vec2(a,b)); }
        void main(){ vec3 n = normalize(vP); vec2 c = cell(n*5.2), c2 = cell(n*13. + 4.); float e = c.y - c.x, e2 = c2.y - c2.x, w = fwidth(e);
          float vein = 1. - smoothstep(.05, .05 + w*1.5 + .02, e), fine = 1. - smoothstep(.03, .08, e2);
          float f = dot(normalize(vN), vV); vec3 k = mix(vec3(.80,.16,.02), vec3(1.15,.50,.10), smoothstep(.2, .95, 1. - c.x*.9 + f*.3));
          k = mix(k, vec3(2.0,1.35,.6), vein*.85); k += vec3(.45,.2,.04)*fine*.5; k *= 1. + uHot*.7; k += vec3(1.3,.6,.2)*pow(1. - f, 3.) + vec3(2.)*uHit;
          gl_FragColor = vec4(k, 1.); }`,
    })); core.add(ball);
    const emit = new Pool({ ...R, scale: 1, parts: R.parts.filter((p) => p.id === "emitter"), wear: { ...R.wear, windows: 0, panel: 4 } }, root);
    // the wreck, dead: no lamps
    mats.wreck.u.uGlow.value = 0;
    const wrecks = f.wreck.parts.map((p) => { const q = new THREE.Mesh(p.geo, mats.wreck), g = new THREE.Group(); q.castShadow = q.receiveShadow = true; q.position.z = p.id === "bow" ? 80 : -125; g.add(q); g.scale.setScalar(f.wreck.scale); root.add(g); return { g, id: p.id }; });
    // rocks
    const rm = rockMaterial(), rocks = Array.from({ length: 5 }, (_, i) => new Copies(rockGeometry(i), rm, 40, root));
    const pools = { [K.interceptor]: new Pool(f.interceptor, root), [K.swarmer]: new Pool(f.swarmer, root), [K.turret]: new Pool(f.turret, root), [K.platform]: new Pool(f.platform, root), [K.frigate]: new Pool(f.frigate, root), [K.emitter]: emit } as Record<number, Pool>;
    // compile now, on the title, not when the first one flies in
    for (const p of Object.values(pools)) { p.next(); p.done(); }
    return { mats, hull, c, throat, plug, stern, cham, core, petals, ring1, ring2, ball, sunU, wrecks, rocks, pools };
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), E3 = new THREE.Euler(), YPI = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const wreckAxis = new THREE.Vector3(0.3, 1, 0.2).normalize();
  let enclosed = false, compiled = false;

  /** Everything drawn once, unseen, while the title is up: shaders built, meshes on the graphics card. What is first
   *  drawn in the middle of a fight stops the picture. */
  function warm(cam: THREE.Camera) {
    gl.compile(scene, cam);
    const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), was: [THREE.Object3D, boolean, boolean, number][] = [], old = gl.getRenderTarget();
    scene.traverse((o) => { const i = o as THREE.InstancedMesh; was.push([o, o.visible, o.frustumCulled, i.isInstancedMesh ? i.count : -1]); if (!(o as THREE.Light).isLight) o.visible = true; o.frustumCulled = false; if (i.isInstancedMesh && !i.count) i.count = 1; });
    gl.setRenderTarget(tiny); gl.render(scene, cam); gl.setRenderTarget(old); tiny.dispose();
    for (const [o, v, f, n] of was) { o.visible = v; o.frustumCulled = f; if (n >= 0) (o as THREE.InstancedMesh).count = n; }
  }

  function place(v: View, m: Mission, a: number, d: number) {
    const b = build!, sec = (m.t - 1 + a) / 120, z = (D: number) => d - D, dead = m.mode === 4 && m.mt > 372;
    const seen = d > DREAD - 9000;
    for (const q of Object.values(b.mats)) q.u.uTime.value = sec;
    // ── the dreadnought ──
    // It is the landmark: far away it is drawn nearer than it is (and so three times as large), all
    // of it by the same amount; from 1.5 km on it stands exactly where the simulation has it.
    const away = DREAD - d, lift = away > 1500 && m.mode !== 4 ? (away - 1500) * 0.86 : 0, zD = (D: number) => z(D) + lift, front = lift ? away - lift - 160 : 1e9;
    b.hull.visible = !dead && (d < THROAT + 60 || d > EXIT - 700); b.hull.position.z = zD(DREAD);
    const alarm = m.mode === 3 ? 1 : 0, burn = m.mode === 4 ? clamp(m.mt / 330) * 0.9 : 0;
    b.mats.hull.u.uBurn.value = b.mats.stern.u.uBurn.value = burn;
    b.mats.rib.u.uBurn.value = b.mats.door.u.uBurn.value = alarm * 0.45;
    b.mats.rib.u.uGlow.value = alarm ? 0.9 + 0.8 * (Math.sin(sec * 7) > 0 ? 1 : 0) : 1;
    b.mats.cham.u.uBurn.value = m.boss.phase === 4 ? 0.7 : 0;
    const near = (D: number, back = 90, ahead = 1900) => D > d - back && D < d + ahead;
    if (seen && d < THROAT + 60) for (let i = 0; i < 12; i++) {
      const D = DREAD + 60 + i * 120; if (D < d - 150) continue;
      const kind = [b.c.wallA, b.c.wallB, b.c.wallC], zz = zD(D);
      kind[i % 3].add(M.makeTranslation(0, 0, zz)); kind[(i + 1) % 3].add(M.compose(P.set(0, 0, zz), YPI, S1));
      (i % 2 ? b.c.floorA : b.c.floorB).add(M.makeTranslation(0, 0, zz));
    }
    b.throat.visible = near(THROAT, 60, 11000); b.throat.position.z = zD(THROAT);
    b.plug.visible = b.throat.visible && !m.broke && m.cp < 6; b.plug.position.z = zD(THROAT) - 1;
    const far = 1500;
    if (d > THROAT - 1500 && d < TUNNEL_END + 100) for (let D = THROAT + 34, i = 0; D < TUNNEL_END + 5; D += 60, i++) if (near(D, 80, far)) (i % 2 ? b.c.ribA : b.c.ribB).add(M.makeTranslation(0, 0, z(D)));
    if (d > ARENA - 900) for (let D = OUT + 34, i = 0; D < EXIT; D += 60, i++) if (near(D, 80, far)) (i % 2 ? b.c.ribB : b.c.ribA).add(M.makeTranslation(0, 0, z(D)));
    b.stern.visible = !dead && near(EXIT, 5000, 1700); b.stern.position.z = z(EXIT);
    // what stands in the way
    for (let i = 0; i < SOLIDS.length; i++) {
      const s = SOLIDS[i]; if (!near(s.d, 120, s.t === "rock" ? Math.min(3600, front) : 1700)) continue;
      const p = solidAt(s, { t: m.t - 1 + a }), zz = z(s.d);
      if (s.t === "girder") b.c.girder.add(M.makeTranslation(0, p.y, zz));
      else if (s.t === "beam") b.c.beam.add(M.makeTranslation(0, p.y, zz));
      else if (s.t === "door") { const rot = [0, 1, 2, 3][s.rot!] * (Math.PI / 2), ex = p.x - (s.rot === 1 ? s.hw : s.rot === 3 ? -s.hw : 0), ey = p.y - (s.rot === 2 ? s.hh : s.rot === 0 ? -s.hh : 0); b.c.door.add(M.compose(P.set(ex, ey, zz), Q.setFromEuler(E3.set(0, 0, rot)), S1)); }
      else if (s.t === "rock") { if (rockHits(m, i) >= 3) continue; const r = rng(s.seed!), k = s.r!, w = (r() - 0.5) * (k > 20 ? 0.05 : 0.5); E3.set(r() * 6 + sec * w, r() * 6 + sec * w * 0.7, r() * 6); b.rocks[s.seed! % 5].add(M.compose(P.set(s.x, s.y, zz), Q.setFromEuler(E3), S1.set(k * (0.85 + r() * 0.3), k * (0.8 + r() * 0.3), k * (0.9 + r() * 0.3)))); S1.set(1, 1, 1); }
    }
    for (const w of b.wrecks) { const s = SOLIDS.find((q) => q.t === w.id)!; w.g.visible = near(s.d, 260, Math.min(3600, front)); w.g.position.set(s.x * 1.12, s.y, z(s.d)); w.g.quaternion.setFromAxisAngle(wreckAxis, (w.id === "bow" ? 0.12 : -0.16)); w.g.rotateZ(w.id === "bow" ? 0.7 : -0.5); }
    for (const c of Object.values(b.c)) c.done();
    for (const r of b.rocks) r.done();

    // ── the reactor ──
    const inCham = d > THROAT + 200 && d < OUT + 700, ba = lerp(m.boss.pa, m.boss.a, a), open = lerp(m.boss.popen, m.boss.open, a), ph = m.boss.phase, gone = ph === 4 && (m.boss.t > 60 || m.mode === 3);
    b.cham.visible = inCham; b.core.visible = b.ring1.visible = b.ring2.visible = inCham && !gone && m.mode !== 3 && m.cp < 8;
    if (inCham) {
      const zc = z(CORE); b.cham.position.z = zc; b.cham.rotation.y = -ba;
      b.core.position.set(0, 0, zc); b.core.rotation.y = ba * 1.5;
      b.ring1.position.set(0, 0, zc); b.ring2.position.set(0, 0, zc);
      const wob = ph >= 2 ? 1.6 : 0.6; b.ring1.rotation.set(0.5 + Math.sin(sec * 0.5) * 0.3 * wob, sec * 0.5, 0.2); b.ring2.rotation.set(-0.7 + Math.sin(sec * 0.4 + 1) * 0.3 * wob, -sec * 0.36, 0.5);
      b.petals.forEach(({ h, p }, i) => {
        const up = i < 6 ? 1 : -1, an = (i % 6) * (Math.PI / 3) + (up < 0 ? Math.PI / 6 : 0);
        h.rotation.set(up < 0 ? Math.PI : 0, an, 0, "YXZ");
        const o = open * open * (3 - 2 * open); p.rotation.x = -o * 0.95; p.position.set(0, o * 9, -o * 4 + o * 18);
      });
      const core = m.e.find((e) => e.k === K.core), fl = core ? Math.max(0, 1 - (m.t - 1 + a - core.hit) / 10) : 0, hurt = core ? 1 - core.hp / core.max : 0;
      b.sunU.uT.value = sec * (1 + open); b.sunU.uHot.value = open + (ph === 4 ? 1.4 : 0) + 0.2 * Math.sin(sec * 11) * hurt; b.sunU.uHit.value = fl * 0.8; b.ball.scale.setScalar(1 + 0.035 * Math.sin(sec * 3.1) + 0.05 * fl);
      b.mats.petal.u.uBurn.value = ph >= 3 ? 0.55 : ph === 2 ? hurt * 0.9 : 0; b.mats.petal.u.uGlow.value = 1 + open * 1.4;
    }

    // ── the enemies ──
    const T = m.t - 1 + a, sx = v.ship.pos[0], sy = v.ship.pos[1];
    for (const e of m.e) {
      const pool = b.pools[e.k]; if (!pool) continue;
      const zz = d - lerp(e.pd, e.d, a); if (zz < -3200) continue;
      const u = pool.next(), g = u.g, x = lerp(e.px, e.x, a), y = lerp(e.py, e.y, a);
      g.position.set(x, y, zz);
      u.mat.u.uFlash.value = Math.max(0, 1 - (T - e.hit) / 9) * 0.9; u.mat.u.uBurn.value = e.hp < e.max ? (1 - e.hp / e.max) * 0.8 : 0; u.mat.u.uTime.value = sec; u.mat.u.uSeed.value = 1 + (e.id % 23); u.mat.u.uGlow.value = 1.1;
      unit(e, u, m, sec, sx, sy, zz, x, y);
    }
    for (const p of Object.values(b.pools)) p.done();
  }

  function unit(e: Enemy, u: Unit, m: Mission, sec: number, sx: number, sy: number, zz: number, x: number, y: number) {
    const g = u.g;
    if (e.k === K.interceptor) { const c = Math.cos(e.yaw); g.rotation.set(clamp(e.vy * 0.012, -0.6, 0.6) * c, e.yaw - clamp(e.vx * 0.006, -0.5, 0.5) * c, clamp(-e.vx * 0.026, -1.35, 1.35) * c); u.mat.u.uGlow.value = 1.2 + (e.s > 0 ? 1.5 : 0); }
    else if (e.k === K.swarmer) { g.rotation.set(clamp(e.vy * 0.02, -0.6, 0.6), Math.PI + clamp(e.vx * 0.02, -0.7, 0.7), sec * 5 + e.id); u.mat.u.uGlow.value = 1.7; }
    else if (e.k === K.turret) {
      const up = upOf(m, e); g.rotation.set(0, 0, up > 0 ? 0 : Math.PI);
      // the head turns to you, the guns lift
      const dx = (sx - x) * up, dz = -zz, dy = (sy - y) * up - 2.4; u.parts.head.rotation.y = Math.atan2(-dx, -dz); 
      const el = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.1, 1.2), kick = e.n > 0 || (e.cd > 170 && e.s === 0) ? Math.max(0, 1 - (380 - e.cd) / 60) * 0 : 0; void kick;
      u.parts.guns.position.set(0, 7.4 - 7.4 * Math.cos(el), 7.4 * Math.sin(el) * -1 * -1); u.parts.guns.rotation.x = el; u.parts.guns.position.z = -7.4 * Math.sin(el);
      u.mat.u.uGlow.value = 1 + (e.s > 0 ? 2.2 : 0);
    } else if (e.k === K.platform) { g.rotation.set(0, 0, 0); u.parts.ring.rotation.y = sec * 0.7; u.parts.core.rotation.y = -sec * 2; u.mat.u.uGlow.value = 1.3 + 0.3 * Math.sin(sec * 4); }
    else if (e.k === K.frigate) g.rotation.set(0, e.yaw, 0);
    else if (e.k === K.emitter) { g.rotation.set(0, Math.atan2(x, zz - (m.d - CORE)) , Math.sin(sec + e.mi) * 0.2); u.mat.u.uGlow.value = 1.2; }
  }

  function light(v: View, m: Mission, d: number) {
    const ins = insideAt(d), sec = m.t / 120, b = build;
    for (const l of lamps) l.intensity = 0;
    head.intensity = 0;
    const fog = scene.fog as THREE.Fog;
    fog.near = lerp(1e5, 260, ins > 0.5 ? 1 : 0); fog.far = lerp(1e6, m.mode === 2 ? 1500 : 1500, ins > 0.5 ? 1 : 0); fog.color.setHex(m.mode === 3 ? 0x1c0703 : 0x05070c);
    if (ins > 0.02) {
      head.position.set(v.ship.pos[0], v.ship.pos[1] + 0.8, -2); head.target.position.set(v.ship.pos[0] * 0.8, v.ship.pos[1] * 0.8, -120); head.intensity = 420 * ins;
      if (d > ARENA - 420 && d < OUT - 30 && m.mode !== 3) {
        // the core lights its own chamber
        const c = lamps[0], o = m.boss.open; c.position.set(0, 0, d - CORE); c.color.setRGB(1, 0.62, 0.28); c.intensity = (5200 + o * 5200 + (m.boss.phase === 4 ? 9000 : 0)) * (0.94 + 0.06 * Math.sin(sec * 9));
      } else {
        const alarm = m.mode === 3;
        for (let i = 0; i < 3; i++) { const k0 = Math.floor((d - THROAT) / 60) + i, D = THROAT + 34 + k0 * 60, l = lamps[((k0 % 3) + 3) % 3], off = (D - d - 60) / 95, w = clamp(1 - off * off); l.position.set(0, k0 % 2 ? 27 : -24, d - D); l.color.setHex(alarm ? 0xff4a1c : k0 % 3 === 0 ? 0xffb066 : 0xffd9ae); l.intensity = 900 * w * ins * (alarm ? 0.6 + 0.9 * (Math.sin(sec * 7) > 0 ? 1 : 0.2) : 1); }
      }
    }
    // blasts light what is near them (the strongest three win over the lamps)
    fx.flashes.sort((p, q) => q.g - p.g).slice(0, 2).forEach((f, i) => { const l = lamps[2 - i], g = f.g * 2600; if (g > l.intensity) { l.position.set(f.x, f.y, f.z + 6); l.color.setRGB(...f.c); l.intensity = g; } });
    void b; void F;
  }

  return {
    get enclosed() { return enclosed; },
    get ready() { return !!build; },
    update(v, cam, pix) {
      const L = v.level;
      root.visible = !!L && !!build;
      if (build && !compiled) { compiled = true; root.visible = true; warm(cam); root.visible = !!L; }
      fx.update(v, pix);
      gl.getDrawingBufferSize(markU.uView.value); markU.uWide.value = Math.max(1.1, markU.uView.value.y / 700);
      if (!L) { enclosed = false; for (const l of lamps) l.intensity = 0; head.intensity = 0; const f = scene.fog as THREE.Fog; f.near = 1e5; f.far = 1e6; sun.castShadow = true; return; }
      const d = L.d;
      enclosed = d > THROAT + 40 && d < EXIT - 1500 && !!build;
      if (build) place(v, L.m, L.a, d);
      light(v, L.m, d);
      // shadows follow you, in steps of a texel so their edges do not crawl
      const t = 260 / 2048 * 4; sun.target.position.set(Math.round(v.ship.pos[0] * 0.5 / t) * t, 0, -70); sun.position.copy(sun.target.position).addScaledVector(sunDir, 420);
      // Indoors there is no sun to cast any. Never by sun.castShadow: with another number of shadows every shader is
      // built anew, and the game stood still in the middle of the breach. The old picture just stays unused.
      sun.shadow.autoUpdate = insideAt(d) < 0.98;
    },
  };
}
