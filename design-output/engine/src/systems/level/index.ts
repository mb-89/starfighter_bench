// level — draws the mission's places and enemies from the fleet's models, into the ship's
// scene (same sun, same shadows). Everything's place follows from the distance flown (d) and from where the way runs
// in the world (render/bend.ts): the carrier stands still in the world, and so do its rooms; what is built round your
// way (corridors, doors, rocks, enemies) stands on it.
import * as THREE from "three";
import { mark, markAll, markU } from "./mark.ts";
import type { View } from "../../render/view.ts";
import { lerp, clamp, rng } from "../../core/math.ts";
import { loadFleet, type Fleet, type FleetModel } from "../fleet/models.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { atCarrier, inWorld, mapped, onRail, rail, railMatrix, wreck } from "../../render/bend.ts";
import { BLOW } from "../../sim/mission/descent.ts";
import { sheets } from "../../sim/mission/boss.ts";
import { CUT, half, HALVES, leaver, LEAVING } from "./fall.ts";
import { createField } from "./field.ts";
import { createMineWay } from "./mineway.ts";
import { closed } from "../../sim/mission/mine.ts";
import { createRelays } from "./relays.ts";
import { beside } from "../../sim/mission/duct.ts";
import { createSaucerWay } from "./saucerway.ts";
import { ablaze, within } from "../../sim/mission/saucer.ts";
import { routeOf } from "../../sim/mission/spurs.ts";
import { frameAt } from "../../sim/mission/rail.ts";
import { SOLIDS, CLEAR, MOUTH, THROAT, BEND1, HALL0, CARGO, TUNNEL_END, CORE, OUT, BEND2, BAY2, EXIT, insideAt } from "../../sim/mission/level1.ts";
import { solidAt, rockHits } from "../../sim/mission/player.ts";
import { upOf } from "../../sim/mission/foes.ts";
import { K, F, type Enemy, type Mission } from "../../sim/mission/types.ts";
import { createFx } from "../fx/index.ts";
import { allDead, hitAt, lost, Nr, ST_HP } from "../../sim/mission/standing.ts";
import { createCruisers } from "./cruisers.ts";
import { BATTERIES, BATTERY, patrolAt } from "../../sim/mission/fleet.ts";
import { batteryAim, sweep } from "../../render/guns.ts";
import { createParked } from "./parked.ts";
import { createHunter } from "./hunter.ts";
import { ARMS, alive, at as wayAt, find, mouth, part, place as inArm } from "../../sim/mission/room.ts";
import { lie } from "./lie.ts";
import { FLIES, WEAK } from "../../sim/mission/weak.ts";
import { createLevelWrecks, loadWrecks } from "../wreck/index.ts";
import { game } from "../blast/game.ts";
import { lightsOf } from "../blast/index.ts";
import { createArms } from "./arms.ts";
import { LIGHT } from "./passages.ts";
import { rockGeometry, rockMaterial } from "./rocks.ts";

/** How a rock lies at this moment, and its size along its own axes. */
const rockE = new THREE.Euler();
function rockPose(seed: number, k: number, sec: number, q: THREE.Quaternion, s: THREE.Vector3) { const r = rng(seed), w = (r() - 0.5) * (k > 20 ? 0.05 : 0.5); rockE.set(r() * 6 + sec * w, r() * 6 + sec * w * 0.7, r() * 6); q.setFromEuler(rockE); s.set(k * (0.85 + r() * 0.3), k * (0.8 + r() * 0.3), k * (0.9 + r() * 0.3)); }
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
const PATROL = 0.27; // as large as the fighters you fight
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

export interface Level { readonly enclosed: boolean; freed: number; readonly ready: boolean; update(v: View, cam: THREE.PerspectiveCamera, pix: number): void;
  /** Off for the picture of the ship alone in the void, while the place it leaves is being eaten. */
  show(on: boolean): void }

export function createLevel(gl: THREE.WebGLRenderer, scene: THREE.Scene, sun: THREE.DirectionalLight): Level {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const fx = createFx(); scene.add(fx.group);
  // the sun's shadows, sharp, round where you are
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12; sun.shadow.radius = 1;
  Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 1, far: 900 }); sun.shadow.camera.updateProjectionMatrix();
  const sunDir = sun.position.clone().normalize();
  gl.localClippingEnabled = true; // (the saucer in its jump: only what is before the tear is seen)
  // three lamps that go where they are needed: blasts, the tunnel's lights, the core
  const lamps = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 420, 1.6); scene.add(l); return l; });
  // your own headlight: only indoors
  const head = new THREE.SpotLight(0xdfeaff, 0, 340, 0.5, 0.7, 1.4); scene.add(head, head.target);
  scene.fog = new THREE.Fog(0x05060a, 1e5, 1e6);

  let torn: ReturnType<typeof createLevelWrecks> | null = null; // what the killed ones leave
  let fleet: Fleet | null = null, build: ReturnType<typeof assemble> | null = null;
  Promise.all([loadFleet("./fleet/fleet.json"), loadWrecks().catch((e) => (console.error("wrecks:", e), null))]).then(([f, w]) => { fleet = f; build = assemble(f); if (w) torn = createLevelWrecks(w, root, { shapes: Array.from({ length: 5 }, (_, i) => rockGeometry(i, 5)), mat: build.rock, pose: rockPose }); }).catch((e) => console.error("fleet:", e));

  function assemble(f: Fleet) {
    const D = f.carrier, R = f.reactor, geo = (m: FleetModel, id: string) => (m.parts.find((p) => p.id === id))!.geo;
    const wear = D.wear, plain = { ...wear, windows: 0 }, area = D.notes.wear as Record<"hull" | "drives" | "bays" | "hall" | "corridor", FleetModel["wear"]>;
    const mats = { hull: hullMaterial({ ...wear, ...area.hull }), drives: hullMaterial({ ...wear, ...area.drives, seed: 4 }), bay: hullMaterial({ ...wear, ...area.bays, seed: 7 }), hall: hullMaterial({ ...wear, ...area.hall, seed: 7 }), rib: hullMaterial({ ...wear, ...area.corridor, seed: 5 }), door: hullMaterial({ ...plain, panel: 11, grime: 0.8, seed: 9 }), cham: hullMaterial({ ...R.wear, windows: 0, seed: 3 }), petal: hullMaterial({ ...R.wear, windows: 0, panel: 6 }), wreck: hullMaterial({ ...f.wreck.wear, grime: 0.9, seed: 21 }) };
    const one = (id: string, mat: THREE.Material) => { const q = new THREE.Mesh(geo(D, id), mat); q.castShadow = q.receiveShadow = true; root.add(q); return q; };
    // the ship in the world: its outside, and the rooms at both ends of your way through it
    const hull = one("hull", mats.hull), drives = one("drives", mats.drives); hull.frustumCulled = drives.frustumCulled = false;
    // what is left of it at the end: two halves, torn at the reactor
    const halves = HALVES.map((side) => { const mat = hullMaterial({ ...wear, ...area.hull, windows: 0, open: true }), g = new THREE.Group(), q = new THREE.Mesh(geo(D, "hull"), mat); mat.u.uCut.value.set(CUT, side); mat.u.uBurn.value = 0.95; q.frustumCulled = false; q.position.set(side > 0 ? 0 : 3300, 0, 1000); g.add(q); if (side < 0) { const dr = new THREE.Mesh(geo(D, "drives"), mats.drives); dr.position.copy(q.position); dr.frustumCulled = false; g.add(dr); } root.add(g); return { g, mat, side }; });
    const hangar = one("hangar", mats.bay), gateWall = one("gate", mats.bay), plug = one("plug", mats.door), exitbay = one("exitbay", mats.bay), bend1 = one("bend", mats.rib), bend2 = one("bend", mats.rib); bend2.scale.x = -1;
    const mk = (id: string, mat: THREE.Material, n: number) => new Copies(geo(D, id), mat, n, root);
    const c = { ribA: mk("ribA", mats.rib, 30), ribB: mk("ribB", mats.rib, 30), door: mk("door", mats.door, 14), beam: mk("beam", mats.door, 14), cargoA: mk("cargoA", mats.hall, 8), cargoB: mk("cargoB", mats.hall, 8), cargoEnd: mk("cargoEnd", mats.hall, 1), cargoOut: mk("cargoOut", mats.hall, 1), engineA: mk("engineA", mats.rib, 30), engineB: mk("engineB", mats.rib, 30), container: mk("container", mats.door, 12) };
    // the chamber with its arms (arms.ts); the core in it
    const arms = createArms(R, mats.cham, root), cham = arms.cham;
    const core = new THREE.Group(); core.scale.setScalar(1.5); root.add(core);
    const petals = Array.from({ length: 12 }, (_, i) => { const p = new THREE.Mesh(geo(R, "petal"), mats.petal), h = new THREE.Group(); h.add(p); core.add(h); void i; return { h, p }; });
    const ring1 = new THREE.Mesh(geo(R, "ring1"), mats.petal), ring2 = new THREE.Mesh(geo(R, "ring2"), mats.petal); ring1.scale.setScalar(1.5); ring2.scale.setScalar(1.5); root.add(ring1, ring2);
    const sunU = { uT: { value: 0 }, uHot: { value: 0 }, uHit: { value: 0 } };
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(25, 24), new THREE.ShaderMaterial({
      uniforms: sunU, vertexShader: "varying vec3 vP, vN, vV; void main(){ vP = position; vec4 w = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }",
      fragmentShader: /* glsl */ `varying vec3 vP, vN, vV; uniform float uT, uHot, uHit;
        vec3 h3(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
        vec2 cell(vec3 p){ vec3 i = floor(p), f = p - i; float a = 9., b = 9.; for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){ vec3 g = vec3(x,y,z), o = g + .5 + .42*sin(uT*1.3 + 6.28*h3(i+g)) - f; float d = dot(o,o); if (d < a){ b = a; a = d; } else if (d < b) b = d; } return sqrt(vec2(a,b)); }
        void main(){ vec3 n = normalize(vP); vec2 c = cell(n*5.2), c2 = cell(n*13. + 4.); float e = c.y - c.x, e2 = c2.y - c2.x, w = fwidth(e);
          float vein = 1. - smoothstep(.05, .05 + w*1.5 + .02, e), fine = 1. - smoothstep(.03, .08, e2);
          float f = dot(normalize(vN), vV); vec3 k = mix(vec3(.80,.16,.02), vec3(1.15,.50,.10), smoothstep(.2, .95, 1. - c.x*.9 + f*.3));
          k = mix(k, vec3(2.0,1.35,.6), vein*.85); k += vec3(.45,.2,.04)*fine*.5; k *= 1. + uHot*.7; k += vec3(1.3,.6,.2)*pow(max(1. - f, 0.), 3.) + vec3(2.)*uHit;
          gl_FragColor = vec4(k, 1.); }`,
    })); core.add(ball);
    // the wreck, dead: no lamps
    mats.wreck.u.uGlow.value = 0;
    const wrecks = f.wreck.parts.map((p) => { const q = new THREE.Mesh(p.geo, mats.wreck), g = new THREE.Group(); q.castShadow = q.receiveShadow = true; q.position.z = p.id === "bow" ? 80 : -125; g.add(q); g.scale.setScalar(f.wreck.scale); root.add(g); return { g, id: p.id }; });
    // rocks
    const rm = rockMaterial(), field = createField(rm); root.add(field.group);
    const rocks = Array.from({ length: 5 }, (_, i) => new Copies(rockGeometry(i, 8), rm, 90, root)), farRocks = rocks.map((_, i) => new Copies(rockGeometry(i, 5), rm, 90, root, false)); // the same shapes, plainer, beyond 450 m
    const only = (m: FleetModel, ...ids: string[]) => ({ ...m, parts: m.parts.filter((p) => ids.includes(p.id)) });
    const pools = { [K.interceptor]: new Pool(f.interceptor, root), [K.swarmer]: new Pool(f.swarmer, root), [K.turret]: new Pool(f.turret, root), [K.platform]: new Pool(f.platform, root), [K.frigate]: new Pool(f.frigate, root), [K.gunship]: new Pool(f.gunship, root), [K.hatch]: new Pool(only(f.vital, "panel"), root), [K.vital]: new Pool(only(f.vital, "collar", "heart"), root), [K.wasp]: new Pool(f.wasp, root) } as Record<number, Pool>;
    // what the ship flies round on its way down
    const junk = new Copies(rockGeometry(2, 9), rm, 1, root), hunter = createHunter(f.hunter, root), parked = createParked(f, root);
    // the fleet that flies with the carrier, the batteries on its flank, and the patrols between them. They keep station with
    // it, so they stand still in its frame
    const fleet = new THREE.Group(); root.add(fleet);
    const cruisers = createCruisers(f.cruiser, geo(f.turret, "base"), f.vital, fleet);
    const batteries = BATTERIES.map((q) => { const mat = hullMaterial(f.turret.wear), rims: THREE.Object3D[] = [], g = new THREE.Group(), h = new THREE.Group(), [base, head, guns] = ["base", "head", "guns"].map((id) => { const o = new THREE.Mesh(geo(f.turret, id), mat); o.receiveShadow = true; mark(o); rims.push(o.children[0]); return o; }); g.position.set(...q); g.rotation.x = Math.PI / 2; g.scale.setScalar(BATTERY); h.add(head, guns); g.add(base, h); fleet.add(g); return { h, guns, mat, rims }; });
    const patrol = f.swarmer.parts.map((p) => new Copies(p.geo, hullMaterial(f.swarmer.wear), 24, fleet, false)), patrolRims = patrol.map((c) => markAll(c.mesh, fleet));
    // who leaves the carrier when it goes
    const away = [new Copies(f.pod.parts[0].geo, hullMaterial(f.pod.wear), LEAVING, root, false), ...f.interceptor.parts.map((p) => new Copies(p.geo, hullMaterial(f.interceptor.wear), LEAVING, root, false))];
    // what the two other ways out have of their own
    const kit = { fleet: f, root, mats, rock: rm, geo }, ways = [createMineWay(kit), createSaucerWay(kit), createRelays(kit)];
    // compile now, on the title, not when the first one flies in
    for (const p of Object.values(pools)) { p.next(); p.done(); }
    return { ways, rock: rm, mats, halves, hull, drives, hangar, gateWall, plug, exitbay, bend1, bend2, c, field, cham, arms, core, petals, ring1, ring2, ball, sunU, wrecks, rocks, farRocks, pools, away, junk, hunter, parked, fleet, cruisers, batteries, patrol, patrolRims };
  }

  // rocks stand where they stand, on whichever way you are: their places in the world
  const PLACE = SOLIDS.map((s) => { if (s.t !== "rock") return null; const f = frameAt(s.d); return [f.x + s.x * Math.cos(f.h), s.y, f.z - s.x * Math.sin(f.h)]; });
  const O = [0, 0, 0], L1 = new THREE.Matrix4(), T1 = new THREE.Matrix4(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), E3 = new THREE.Euler();
  const UP = new THREE.Vector3(0, 1, 0), wreckAxis = new THREE.Vector3(0.3, 1, 0.2).normalize();
  const turned = new THREE.Vector3(); let enclosed = false, compiled = false;

  /** Everything drawn once, unseen, while the title is up: shaders built, meshes on the graphics card. What is first
   *  drawn in the middle of a fight stops the picture. */
  function warm(cam: THREE.Camera) {
    gl.compile(scene, cam);
    const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), was: [THREE.Object3D, boolean, boolean, number][] = [], old = gl.getRenderTarget();
    scene.traverse((o) => { const i = o as THREE.InstancedMesh; was.push([o, o.visible, o.frustumCulled, i.isInstancedMesh ? i.count : -1]); if (!(o as THREE.Light).isLight) o.visible = true; o.frustumCulled = false; if (i.isInstancedMesh && !i.count) i.count = 1; });
    gl.setRenderTarget(tiny); gl.render(scene, cam); gl.setRenderTarget(old); tiny.dispose();
    for (const [o, v, f, n] of was) { o.visible = v; o.frustumCulled = f; if (n >= 0) (o as THREE.InstancedMesh).count = n; }
  }

  function place(v: View, m: Mission, a: number, d: number, cam: THREE.PerspectiveCamera, pix: number) {
    const b = build!, sec = (m.t - 1 + a) / 120, z = (D: number) => d - D, gone0 = wreck.sec, dead = gone0 > BLOW + 0.35, shot = allDead(m); // shot: what has been shot of what stands there (sim/mission/standing.ts)
    for (const q of Object.values(b.mats)) q.u.uTime.value = sec;
    b.field.update(d); inWorld(b.field.group);
    // ── the carrier ──
    const out = m.route !== 1 && m.route !== 3 && (d < THROAT || d > BAY2 - 50) && !within(d); // its outside is seen
    b.hull.visible = b.drives.visible = !dead && out; for (const q of [b.hull, b.drives]) inWorld(q, wreck.x, wreck.y, wreck.z);
    for (const q of b.halves) { q.g.visible = dead; if (!dead) continue; const h = half(q.side, gone0); inWorld(q.g, (q.side > 0 ? 0 : -3300) + h.x + wreck.x, h.y + wreck.y, -1000 + h.z + wreck.z, h.yaw); q.g.rotateZ(h.roll); q.g.rotateX(h.pitch); q.mat.u.uTime.value = sec; q.mat.u.uGlow.value = 0.2; }
    // the second boss: asleep where you come in; and after you on the way down
    if (!m.route && (m.mode === 4 || m.mode === 5)) { b.hunter.docked(false, true, sec); b.hunter.fight(m, a, d, sec); } else b.hunter.docked(d > MOUTH - 700 && d < THROAT + 60, false, sec);
    b.parked.update(d > MOUTH - 700 && d < THROAT + 60 && m.mode < 4, shot);
    // the fleet
    b.fleet.visible = m.mode < 4 && d < THROAT && d > CLEAR - 1400; // (the rocks hide it until then)
    if (b.fleet.visible) {
      inWorld(b.fleet); b.cruisers.update(m, m.t - 1 + a, shot);
      const sx = v.level!.x, sy = v.level!.y;
      b.batteries.forEach((q, i) => {
        const dead = shot.has(i), at = rail.world(...BATTERIES[i], O); q.h.visible = !dead; for (const r of q.rims) r.visible = !dead && m.mode < 2 && Math.hypot(at[0], at[1], at[2]) < 900;
        q.mat.u.uFlash.value = dead ? 0 : Math.max(0, 1 - (m.t - 1 + a - hitAt(m, i)) / 9) * 0.9; q.mat.u.uBurn.value = dead ? 1 : (lost(m, i) / ST_HP.battery) * 0.8; q.mat.u.uTime.value = sec; q.mat.u.uGlow.value = dead ? 0.1 : 1; if (dead) return; // its head is gone, its foot burns
        const w = batteryAim(i, d, sx, sy), x = w[0], y = w[2], z = -w[1]; q.h.rotation.y = Math.atan2(-x, -z); const el = Math.atan2(y, Math.hypot(x, z)); q.guns.rotation.x = el; q.guns.position.set(0, 7.4 - 7.4 * Math.cos(el), -7.4 * Math.sin(el));
      });
      for (let i = 0; i < 24; i++) { if (shot.has(Nr.patrol(i))) continue; const q = patrolAt(i, sec); M.compose(P.set(...q.p), Q.setFromAxisAngle(UP, q.yaw), S1.setScalar(q.f * PATROL * 1.6)); for (const c of b.patrol) c.add(M); } S1.set(1, 1, 1); for (const c of b.patrol) c.done(); for (const r of b.patrolRims) r.follow(m.mode < 2);
    }
    // everyone who can gets off it
    if (gone0 > 0 && gone0 < 45) for (let i = 0; i < LEAVING; i++) { const e = leaver(i, gone0); if (!e) continue; const p = atCarrier(e.p[0], e.p[1], e.p[2], O); M.compose(P.set(p[0], p[1], p[2]), Q.setFromEuler(E3.set(Math.asin(clamp(e.v[1] / Math.hypot(...e.v), -1, 1)), Math.atan2(-e.v[0], -e.v[2]) - rail.f.h, e.kind ? 0 : e.t * 0.8 + i, "YXZ")), S1.setScalar(e.kind ? 0.55 : 1.8)); E3.order = "XYZ"; if (e.kind) for (const c of b.away.slice(1)) c.add(M); else b.away[0].add(M); S1.set(1, 1, 1); }
    for (const c of b.away) c.done();
    const alarm = m.mode === 3 || ablaze(m) ? 1 : 0, burn = Math.max(m.route === 2 ? 0.55 : 0, gone0 > 0 ? clamp(gone0 / BLOW) * 0.95 : 0);
    b.mats.hull.u.uBurn.value = b.mats.drives.u.uBurn.value = burn; b.mats.drives.u.uGlow.value = 2.2;
    b.mats.rib.u.uBurn.value = b.mats.door.u.uBurn.value = alarm * 0.45;
    b.mats.rib.u.uGlow.value = b.mats.bay.u.uGlow.value = alarm ? 0.9 + 0.8 * (Math.sin(sec * 7) > 0 ? 1 : 0) : 1;
    b.mats.cham.u.uBurn.value = m.boss.phase === 4 ? 0.7 : 0; b.mats.cham.u.uGlow.value = 0.32; // (its own lamps are dim: what is lit there are the signs of the four ways)
    const D0 = routeOf(d) === 3 ? beside(d) ?? -1e6 : d, near = (D: number, back = 90, ahead = 1900) => D > D0 - back && D < D0 + ahead; // (in the service way: what lies beside its two ends)
    b.hangar.visible = !dead && near(MOUTH, 760, 4200); inWorld(b.hangar);
    b.gateWall.visible = b.hangar.visible; inWorld(b.gateWall); b.plug.visible = b.hangar.visible && !m.broke && m.cp < 6; inWorld(b.plug);
    b.bend1.visible = near(BEND1, 520, 700); onRail(b.bend1, BEND1);
    b.bend2.visible = false; // (it is part of the hall before the gate now: saucerway.ts)
    b.exitbay.visible = !dead && (near(BAY2, 1100, 900) || d > EXIT) && !m.route; inWorld(b.exitbay);
    const far = 1500, tube = (from: number, n: number, A: Copies, C: Copies, len = 60) => { for (let i = 0; i < n; i++) { const D = from + (i + 0.5) * len; if (near(D, 100, far)) (i % 2 ? A : C).add(railMatrix(M, D)); } };
    tube(HALL0, 2, b.c.ribA, b.c.ribB);
    const end = CARGO.at + CARGO.n * 120; tube(end, 2, b.c.ribB, b.c.ribA);
    for (let i = 0; i < CARGO.n; i++) if (near(CARGO.at + i * 120, 220, far)) (i % 3 === 1 ? b.c.cargoB : b.c.cargoA).add(railMatrix(M, CARGO.at + i * 120));
    if (near(CARGO.at, 100, far)) b.c.cargoEnd.add(railMatrix(M, CARGO.at)); if (near(end - 10, 100, far)) b.c.cargoOut.add(railMatrix(M, end - 10));
    // past the engines: stretched by a hundredth to fit
    for (let i = 0, len = (BEND2 - OUT) / 18; i < 18; i++) { const D = OUT + i * len; if (near(D, 160, far)) (i % 2 ? b.c.engineA : b.c.engineB).add(railMatrix(M, D + len / 2).multiply(L1.makeScale(1, 1, len / 60 + 0.001))); }
    // the reactor's two gates: shut behind you once you are in, and the far one opens when the core goes
    if (m.mode === 2) for (const D of [TUNNEL_END - 3, OUT + 3]) { const w = D < CORE ? (m.arena ? clamp((d - TUNNEL_END - 40) / 30 + (m.boss.phase ? 0 : -1) + (m.arm >= 0 || m.boss.t > 200 ? 9 : 0)) : 0) : m.boss.phase === 4 ? 1 - clamp((m.boss.t - 1 + a) / 90) : 1; if (w > 0) for (const r of [0, Math.PI]) b.c.door.add(railMatrix(M, D).multiply(L1.makeRotationZ(r)).multiply(T1.makeTranslation(0, -(1 - w) * 46, 0))); }
    // what stands in the way
    for (let i = 0; i < SOLIDS.length; i++) {
      const s = SOLIDS[i];
      if (s.t === "rock") {
        if (d > CLEAR + 600 && routeOf(s.d) === 0) continue; const w = PLACE[i]!, q = rail.world(w[0], w[1], w[2], O); if (q[2] > 160 || q[2] < -3600 || Math.abs(q[0]) > 3600 || rockHits(m, i) >= 3) continue;
        rockPose(s.seed!, s.r!, sec, Q, S1); (Math.hypot(q[0], q[2]) > 450 ? b.farRocks : b.rocks)[s.seed! % 5].add(M.compose(P.fromArray(q), Q, S1)); S1.set(1, 1, 1); continue;
      }
      if (s.mine || !near(s.d, 120, 1700)) continue; // (the mine's own: mineway.ts)
      const p = solidAt(s, { t: m.t - 1 + a, rl: m.rl });
      if (s.odd) continue; if (s.t === "box") b.c.container.add(railMatrix(M, s.d, p.x, p.y));
      else if (s.t === "beam") b.c.beam.add(railMatrix(M, s.d, 0, p.y));
      else if (s.t === "door") { const rot = [0, 1, 2, 3][s.rot!] * (Math.PI / 2), ex = p.x - (s.rot === 1 ? s.hw : s.rot === 3 ? -s.hw : 0), ey = p.y - (s.rot === 2 ? s.hh : s.rot === 0 ? -s.hh : 0); b.c.door.add(railMatrix(M, s.d, ex, ey).multiply(L1.makeRotationZ(rot))); }
    }
    for (const w of b.wrecks) { const s = SOLIDS.find((q) => q.t === w.id)!; w.g.visible = near(s.d, 260, 3600); onRail(w.g, s.d, s.x * 1.12, s.y); w.g.quaternion.multiply(Q.setFromAxisAngle(wreckAxis, (w.id === "bow" ? 0.12 : -0.16))); w.g.rotateZ(w.id === "bow" ? 0.7 : -0.5); }
    for (const c of Object.values(b.c)) c.done();
    for (const r of b.rocks) r.done(); for (const r of b.farRocks) r.done();

    // ── the reactor ──
    const inCham = d > CARGO.at - 60 && d < BEND2 - 200, open = lerp(m.boss.popen, m.boss.open, a), ph = m.boss.phase, gone = m.mode === 3 || (ph === 4 && m.boss.t > 150);
    b.cham.visible = inCham; b.core.visible = b.ring1.visible = b.ring2.visible = inCham && m.mode !== 3 && m.cp < 8 && !(ph === 4 && m.boss.t > 420); b.ball.visible = !gone;
    if (inCham) {
      const at = mapped(0, 0, z(CORE)), cx = at[0], zc = at[2]; b.arms.update(m, a, sec, v.level!.x, d - CORE, at, rail.turn(CORE), gone); if (!b.arms.seen(m)) b.core.visible = b.ring1.visible = b.ring2.visible = false;
      b.core.position.set(cx, 0, zc); b.core.rotation.y = rail.turn(CORE) + sec * 0.12;
      b.ring1.position.set(cx, 0, zc); b.ring2.position.set(cx, 0, zc);
      // each ring lies in the plane of its sheet
      const q = sheets(lerp(m.boss.pray, m.boss.ray, a)), o = [0, 0, 0]; [b.ring2, b.ring1].forEach((g, i) => { rail.toPic(q[i][0], q[i][1], q[i][2], CORE, o); g.quaternion.setFromUnitVectors(UP, P.set(o[0], o[1], o[2])); });
      b.petals.forEach(({ h, p }, i) => {
        const up = i < 6 ? 1 : -1, an = (i % 6) * (Math.PI / 3) + (up < 0 ? Math.PI / 6 : 0);
        h.rotation.set(up < 0 ? Math.PI : 0, an, 0, "YXZ");
        const o = open * open * (3 - 2 * open); p.rotation.x = -o * 0.95; p.position.set(0, o * 9, -o * 4 + o * 18); p.scale.setScalar(1);
        if (ph === 4) { // it comes apart: the armour is lifted, and thrown out when the core goes
          const T4 = m.boss.t - 1 + a, u = Math.max(0, T4 - 150) / 120, l = clamp(T4 / 150) ** 2, r = 0.6 + 0.8 * (((i * 7) % 12) / 12), v = 1 - Math.exp(-u * 1.1); p.position.z += l * 14 + v * 260 * r; p.position.y += l * 8 + v * 90 * r; p.rotation.x -= l * 0.5 + u * 2.6 * r; p.rotation.z = u * 1.7 * (r - 1); p.scale.setScalar(clamp((420 - T4) / 90));
        } else p.rotation.z = 0;
      });
      const flung = ph === 4 ? Math.max(0, m.boss.t - 151 + a) / 120 : 0, drift = 1 - Math.exp(-flung * 0.9); [b.ring1, b.ring2].forEach((g, i) => { const k = i ? 1 : -1; g.scale.setScalar(1.5 * (1 + drift * 0.8) * (ph === 4 ? clamp((420 - m.boss.t) / 90) : 1)); if (flung) { g.position.y += k * drift * 120; g.rotateX(k * flung * 1.5); g.rotateZ(flung * 0.9); } });
      const core = m.e.find((e) => e.k === K.core), fl = core ? Math.max(0, 1 - (m.t - 1 + a - core.hit) / 10) : 0, hurt = core ? 1 - core.hp / core.max : 0;
      b.sunU.uT.value = sec * (1 + open); b.sunU.uHot.value = open + (ph === 4 ? 1.4 : 0) + 0.2 * Math.sin(sec * 11) * hurt; b.sunU.uHit.value = fl * 0.8; b.ball.scale.setScalar(1 + 0.035 * Math.sin(sec * 3.1) + 0.05 * fl);
      b.mats.petal.u.uBurn.value = ph >= 3 ? 0.55 : ph === 2 ? hurt * 0.9 : 0; b.mats.petal.u.uGlow.value = 1 + open * 1.4;
    }

    // ── the enemies ──
    const T = m.t - 1 + a, sx = v.level!.x, sy = v.level!.y;
    for (const e of m.e) {
      if (e.k === K.debris) { const D = lerp(e.pd, e.d, a), at = mapped(lerp(e.px, e.x, a), lerp(e.py, e.y, a), d - D); b.junk.add(M.compose(P.set(at[0], at[1], at[2]), Q.setFromEuler(E3.set(sec * 1.3 + e.ox, sec * 0.9, sec * 0.4)), S1.setScalar(6.5))); S1.set(1, 1, 1); continue; }
      const pool = b.pools[e.k]; if (!pool) continue;
      const zz = d - lerp(e.pd, e.d, a) - (e.k === K.hatch && e.n ? (e.vd * (T - e.shot!)) / 120 : 0); if (zz < -3200) continue;
      const off = e.k === K.hatch && e.n ? (T - e.shot!) / 120 : 0, u = pool.next(), g = u.g, x = lerp(e.px, e.x, a) + e.vx * off, y = lerp(e.py, e.y, a) + e.vy * off; // (a panel that came off flies on by itself)
      u.mat.u.uFlash.value = Math.max(0, 1 - (T - e.hit) / 9) * 0.9; u.mat.u.uBurn.value = e.hp < e.max ? (1 - e.hp / e.max) * 0.8 : 0; u.mat.u.uTime.value = sec; u.mat.u.uSeed.value = 1 + (e.id % 23); u.mat.u.uGlow.value = 1.1;
      unit(e, u, m, sec, sx, sy, zz, x, y);
      const D = d - zz, at = mapped(x, y, zz); g.position.set(at[0], at[1], at[2]); if (!rail.straight(D)) g.quaternion.premultiply(Q.setFromAxisAngle(UP, rail.turn(D))); // where the way has turned, so has what flies on it
    }
    b.junk.done(); for (const p of Object.values(b.pools)) p.done();
    for (const w of b.ways) w.update({ v, m, a, d, sec, cam, pix });
    torn?.update(m, T, d, cam.position, pix);
  }

  // a weak point sits on its ship and lies with it: its prongs fore and aft, or up and down where it looks along the ship
  const wq = new THREE.Quaternion(), we = new THREE.Euler(0, 0, 0, "YXZ"), wm = new THREE.Matrix4(), X3 = new THREE.Vector3(), Y3 = new THREE.Vector3(), Z3 = new THREE.Vector3();
  function weakPoint(e: Enemy, u: Unit, m: Mission, sec: number) {
    const p = m.e.find((q) => q.id === e.par), W = p && WEAK[p.k][e.mi], open = e.k === K.vital && !e.s; if (!e.n) { if (!p || !W) { u.g.visible = false; return; }
      Y3.fromArray(W.n); Z3.set(0, Math.abs(W.n[2]) > 0.7 ? 1 : 0, Math.abs(W.n[2]) > 0.7 ? 0 : 1); X3.crossVectors(Y3, Z3).normalize(); Z3.crossVectors(X3, Y3); wq.setFromRotationMatrix(wm.makeBasis(X3, Y3, Z3));
      lie(we, { k: p.k, id: p.id, ex: p.vx, ey: p.vy, yaw: p.yaw, ox: p.ox, free: 0 }, sec); u.g.quaternion.setFromEuler(we).multiply(wq); u.g.scale.setScalar(W.r * 0.1);
    } else { // shot off: it tumbles away
      const t = (m.t - e.shot!) / 120, r = rng(e.id * 13 + 7); X3.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); u.g.quaternion.setFromAxisAngle(X3, r() * 6 + t * (4 + r() * 4)); u.g.scale.setScalar(0.28 * clamp((FLIES - t) / 0.5));
    }
    u.mat.u.uGlow.value = e.k === K.hatch ? 1.2 + 0.5 * Math.sin(sec * 4) : open ? 2.6 + 1.5 * Math.sin(sec * 9) : 0.3; if (e.n) u.mat.u.uBurn.value = 0.8;
  }

  function unit(e: Enemy, u: Unit, m: Mission, sec: number, sx: number, sy: number, zz: number, x: number, y: number) {
    const g = u.g;
    if (e.k === K.interceptor || e.k === K.swarmer || e.k === K.gunship || e.k === K.frigate) {
      lie(g.rotation, { k: e.k, id: e.id, ex: e.vx, ey: e.vy, yaw: e.yaw, ox: e.ox, free: e.k === K.interceptor ? (m.arena ? 1 : 0) : m.mode === 5 ? 2 : 0 }, sec);
      if (e.k !== K.frigate) u.mat.u.uGlow.value = e.k === K.interceptor ? 1.2 + (e.s > 0 ? 1.5 : 0) : e.k === K.swarmer ? 1.7 : 1.3;
    }
    else if (e.k === K.hatch || e.k === K.vital) weakPoint(e, u, m, sec);
    else if (e.k === K.wasp) { // it leans where it goes, and its blades never rest
      const q = sec * 74 + e.id, w = Math.sin(q) * 0.5; g.rotation.set(clamp(e.vy / 260, -0.7, 0.7) + 0.12 * Math.sin(sec * 3 + e.id), e.yaw, clamp(e.vx / 240, -1.1, 1.1)); u.parts.wingA.rotation.z = w * 0.5; u.parts.wingB.rotation.z = -w * 0.6; u.mat.u.uGlow.value = 1.5 + (e.s > 0 ? 3 * (1 - e.s / 40) : 0) + 0.4 * Math.sin(sec * 5);
    }
    else if (e.k === K.turret) {
      const up = upOf(m, e); g.rotation.set(0, 0, up > 0 ? 0 : Math.PI);
      // the head turns to you, the guns lift
      let dx = (sx - x) * up, dz = -zz, dy = (sy - y) * up - 2.4;
      if (e.par >= 0 && !e.s && !e.n && m.e.some((q) => q.id === e.par && q.k === K.frigate)) { const w = sweep(e.par, e.mi, up, sec); dx = w[0] * up; dy = w[1] * up; dz = w[2]; } // else it lays its flak
      u.parts.head.rotation.y = Math.atan2(-dx, -dz);
      const el = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.1, 1.2), kick = e.n > 0 || (e.cd > 170 && e.s === 0) ? Math.max(0, 1 - (380 - e.cd) / 60) * 0 : 0; void kick;
      u.parts.guns.position.set(0, 7.4 - 7.4 * Math.cos(el), 7.4 * Math.sin(el) * -1 * -1); u.parts.guns.rotation.x = el; u.parts.guns.position.z = -7.4 * Math.sin(el);
      u.mat.u.uGlow.value = 1 + (e.s > 0 ? 2.2 : 0);
    } else if (e.k === K.platform) { g.rotation.set(0, 0, 0); u.parts.ring.rotation.y = sec * 0.7; u.parts.core.rotation.y = -sec * 2; u.mat.u.uGlow.value = 1.3 + 0.3 * Math.sin(sec * 4); }
    if (e.k === K.gunship || e.k === K.rocket) void zz;
  }

  function light(v: View, m: Mission, d: number, ways: () => void) {
    const ins = insideAt(d), sec = m.t / 120, b = build;
    for (const l of lamps) { l.intensity = 0; l.distance = 420; }
    head.intensity = 0;
    const fog = scene.fog as THREE.Fog;
    fog.near = lerp(1e5, 260, ins > 0.5 ? 1 : 0); fog.far = lerp(1e6, m.mode === 2 ? 1500 : 1500, ins > 0.5 ? 1 : 0); fog.color.setHex(m.mode === 3 ? 0x1c0703 : 0x05070c);
    if (ins > 0.02) {
      head.position.set(v.ship.pos[0], v.ship.pos[1] + 0.8, -2); head.target.position.set(v.ship.pos[0] * 0.8, v.ship.pos[1] * 0.8, -110); // where you look
      head.intensity = 420 * ins;
      if ((m.arm >= 0 || (d > TUNNEL_END - 30 && d < OUT - 30)) && m.mode !== 3) {
        // the core lights its own chamber; in an arm the passage's own lamps do, and its reactor
        const c = lamps[0], o = m.boss.open; if (m.arm < 0) { const q = mapped(0, 0, d - CORE); c.position.set(q[0], q[1], q[2]); c.distance = 1500; c.color.setRGB(1, 0.62, 0.28); c.intensity = (36000 + o * 16000 + (m.boss.phase === 4 ? 30000 : 0)) * (0.94 + 0.06 * Math.sin(sec * 9));
          // and the two nearest ways that still run light the wall round them
          const near = m.boss.phase < 2 ? [0, 1, 2, 3].filter((i) => alive(m, i)).map((i) => { const e = mouth(i); return { i, e, D: Math.hypot(e[0] - v.level!.x, e[2] - d) }; }).sort((p, q) => p.D - q.D).slice(0, 2) : []; near.forEach(({ i, e }, j) => { const l = lamps[1 + j], q = mapped(e[0] * 0.93, e[1], d - CORE - (e[2] - CORE) * 0.93); l.position.set(q[0], q[1], q[2]); l.color.setRGB(LIGHT[i][0], LIGHT[i][1], LIGHT[i][2]); l.intensity = 2600; l.distance = 260; }); }
        else {
          const i = m.arm, A = ARMS[i], S = find(i, v.level!.x, v.level!.y, d - CORE, m.was[1] ?? 0)[0], where = part(i, S), dir = m.was[3] ?? 1, on = alive(m, i), put = (l: THREE.PointLight, s: number, off: number, up: number, c: readonly number[], k: number, far = 120) => { const [x, y, z] = inArm(i, s, off, up), q = mapped(x, y, d - CORE - z); l.position.set(q[0], q[1], q[2]); l.color.setRGB(c[0], c[1], c[2]); l.intensity = k; l.distance = far; }, c = LIGHT[i].map((q) => (on ? 0.62 + 0.38 * q : 0.25 + 0.2 * q));
          head.intensity = 130;
          if (where === 1 && A.cells.length) { const p = A.cells.find((q, j) => (q[0] - S) * dir > -10 && m.e.some((e) => e.k === K.cell && e.path === 10 + i && e.mi === j)) ?? A.cells[0]; put(lamps[0], p[0] - 9 * dir, p[1], p[2] + 3, on ? [0.3, 0.58, 1] : [1, 0.36, 0.13], on ? 950 + 180 * Math.sin(sec * 9) : 500, 260); put(lamps[1], S + 22 * dir, 0, wayAt(i, S).t * 0.6, c, 520, 170); }
          else { const n = Math.round(S / 28) * 28, w = 1 - Math.abs(S - n) / 14, big = wayAt(i, S).t > 10 ? 1.8 : 1; put(lamps[0], n + 6 * dir, 0, 3, c, (62 + 45 * w) * big, 90); put(lamps[1], n + ((S - n) * dir > 0 ? 34 : -22) * dir, 0, 3, c, (62 + 45 * (1 - w)) * big, 90); }
        }
      } else {
        // lamps along the way, each fading in ahead and out behind; higher and stronger where the room is large
        const alarm = m.mode === 3;
        for (let i = 0; i < 3; i++) {
          const hall = (d > MOUTH - 200 && d < THROAT) || (d > CARGO.at - 120 && d < CARGO.at + CARGO.n * 120) || d > BAY2 - 60, gap = hall ? 110 : 60, k0 = Math.floor(d / gap) + i, D = k0 * gap + gap / 2, l = lamps[((k0 % 3) + 3) % 3], off = (D - d - gap) / (gap * 1.58), w = clamp(1 - off * off), y = hall ? 52 : k0 % 2 ? 27 : -24;
          const q = mapped(hall ? (k0 % 2 ? 40 : -40) : 0, y, d - D); l.position.set(q[0], q[1], q[2]); l.color.setHex(alarm ? 0xff4a1c : hall ? (k0 % 3 === 0 ? 0xffc890 : 0xdfeaff) : k0 % 3 === 0 ? 0xffb066 : 0xffd9ae); l.intensity = (hall ? 5200 : 900) * w * ins * (alarm ? 0.6 + 0.9 * (Math.sin(sec * 7) > 0 ? 1 : 0.2) : 1);
        }
      }
    }
    ways(); // (theirs: first, for a blast wins over them)
    // blasts light what is near them (the strongest three win over the lamps)
    if (game.on) for (const q of lightsOf(game.going).slice(0, 3)) fx.flashes.push({ x: q.x, y: q.y, z: q.z, g: Math.min(9, q.g * 0.2 * Math.pow(q.r / 54, 0.7)), c: q.c });
    fx.flashes.sort((p, q) => q.g - p.g).slice(0, 2).forEach((f, i) => { const l = lamps[2 - i], g = f.g * 2600; if (g > l.intensity) { l.position.set(f.x, f.y, f.z + 6); l.color.setRGB(...f.c); l.intensity = g; } });
    void b; void F;
  }

  // On the way down nothing of what lies behind you is needed any more: the asteroids, the fleet, the ship's inside, the reactor.
  // Their meshes leave the graphics card, which makes room for the planet (systems/air loads then). They stay in the
  // computer's memory and go back up while the title is shown.
  let unloaded = false;
  function unload() {
    const b = build!, keep = new Set<THREE.BufferGeometry>(), out: THREE.Object3D[] = [b.field.group, b.hangar, b.gateWall, b.plug, b.bend1, b.bend2, b.cham, b.core, b.ring1, b.ring2, b.fleet, b.parked.g, ...b.wrecks.map((w) => w.g), ...Object.values(b.c).map((c) => c.mesh), ...b.rocks.map((c) => c.mesh), ...b.farRocks.map((c) => c.mesh)];
    const gone = new Set<THREE.Object3D>(); for (const o of out) o.traverse((q) => gone.add(q));
    scene.traverse((q) => { if (!gone.has(q) && (q as THREE.Mesh).isMesh) keep.add((q as THREE.Mesh).geometry); });
    const done = new Set<unknown>(); let bytes = 0;
    for (const q of gone as Set<THREE.Mesh>) { if (!q.isMesh) continue; if ((q as unknown as THREE.InstancedMesh).isInstancedMesh) (q as unknown as THREE.InstancedMesh).dispose(); if (keep.has(q.geometry) || done.has(q.geometry)) continue; done.add(q.geometry); for (const a of Object.values(q.geometry.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength; q.geometry.dispose(); }
    return bytes;
  }

  return {
    /** Bytes the last unloading freed on the graphics card (for tools). */
    freed: 0,
    get enclosed() { return enclosed; },
    get ready() { return !!build; },
    show(on) { root.visible = fx.group.visible = on; },
    update(v, cam, pix) {
      const L = v.level;
      root.visible = !!L && !!build;
      if (build && L && L.m.mode === 5 && L.m.mt > 30 && !unloaded) { unloaded = true; this.freed = unload(); }
      if (unloaded && !L) { unloaded = false; compiled = false; }
      if (build && !compiled) { compiled = true; root.visible = true; warm(cam); root.visible = !!L; }
      game.begin(v); fx.update(v, pix);
      gl.getDrawingBufferSize(markU.uView.value); markU.uWide.value = Math.max(1.1, markU.uView.value.y / 700);
      if (!L) { enclosed = false; for (const l of lamps) l.intensity = 0; head.intensity = 0; const f = scene.fog as THREE.Fog; f.near = 1e5; f.far = 1e6; sun.castShadow = true; sun.target.position.set(0, 0, 0); sun.position.copy(sunDir).multiplyScalar(50); return; }
      const d = L.d;
      enclosed = (routeOf(d) === 3 || (L.m.route === 1 ? closed(d) : d > THROAT + 60 && d < BEND2 + 120)) && !!build && v.cap.theta >= Math.PI;
      if (build) place(v, L.m, L.a, d, cam, pix);
      light(v, L.m, d, () => { for (const w of build!.ways) w.light?.({ v, m: L.m, a: L.a, d, sec: (L.m.t - 1 + L.a) / 120, cam, pix }, { lamps, head, fog: scene.fog as THREE.Fog }); });
      // shadows follow you, in steps of a texel so their edges do not crawl
      const t = 260 / 2048 * 4; sun.target.position.set(Math.round(v.ship.pos[0] * 0.5 / t) * t, 0, -70); sun.position.copy(sun.target.position).addScaledVector(turned.copy(sunDir).applyAxisAngle(UP, -v.turn), 420);
      // Indoors there is no sun to cast any. Never by sun.castShadow: with another number of shadows every shader is
      // built anew, and the game stood still in the middle of the breach. The old picture just stays unused.
      sun.shadow.autoUpdate = insideAt(d) < 0.98;
    },
  };
}
