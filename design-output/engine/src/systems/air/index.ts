// air — the way down: from space through the thin air and the clouds to the water. Drawn when View.air is there, a pure
// function of it (k, dist, back), the camera and the time; without it nothing here costs anything.
//
// Three pictures round what the others draw:
//   1. behind everything: the planet rising under you (planet/crisp.ts, put in its place by before()), the sky over the
//      stars, and from k ≈ 0.27 the ground itself (paint())
//   2. the clouds: marched at a share of the resolution (update()), then laid into the ships' scene as one quad at
//      CLOUDS_FROM metres of depth: what is further is behind them (the wreck), what is nearer is before them (who you
//      aim at). So nothing you fight ever vanishes in a cloud.
//   3. over the ships: a thin veil of the cloud you are in, a white-out of a fraction of a second, streaks, heat
//
// The others get the air from haze.ts (airAt, fade); fog and lights of the ships' scene are set here, after everyone else.
import * as THREE from "three";
import { mobile } from "../../core/touch.ts";
import type { View } from "../../render/view.ts";
import { SUN_DIR } from "../sky/index.ts";
import { clamp, rng, type V3 } from "../../core/math.ts";
import * as P from "../../core/params.ts";
import { Lines } from "../fx/batch.ts";
import { airAt, heightAt, BASE, LENGTH, RADIUS, type AirNow } from "./haze.ts";
import { volume, detail, flat, TILE } from "./bake.ts";
import { CLOUDS, FULL_VERT, GROUND, GROUND_VERT, OVER, OVER_VERT, SKY, VEIL } from "./shaders.ts";
export { airAt, fade, type AirNow } from "./haze.ts";

/** Metres: clouds cover what is further away than this, and stand behind what is nearer. */
export const CLOUDS_FROM = 520, UNDER = 1100;
/** k: 0 in space … 1 close over the water; dist: metres flown since the descent began; back: from the picture's −z to the
 *  direction of flight, round y (π: you look straight back). turn + back should stay about the same all the way down (the
 *  flight goes one way in the world), and near FLIGHT. */
export interface Air { k: number; dist: number; back: number }

export interface AirSystem {
  /** First of all: puts the planet where it belongs under you, and the dev sliders' look at the air into the view. */
  before(v: View): void;
  /** After the level and the ship: fog, lights, and the clouds' picture. pix: a pixel's width at 1 m. */
  update(v: View, cam: THREE.PerspectiveCamera, pix: number): void;
  /** Sky and ground, into the target that is bound, over the stars and the planet. */
  paint(v: View): void;
  /** The sky here hides the stars altogether: they need not be drawn. */
  covers(v: View): boolean;
}

const UP = new THREE.Vector3(0, 1, 0), lowbake = new URLSearchParams(typeof location === "undefined" ? "" : location.search).has("lowbake") || mobile;
const mod = (a: number, b: number) => ((a % b) + b) % b;

/** From this k on the ground lies whole over the planet. */
const GROUND_FULL = 0.315;
/** turn + back that the light in the clouds is worked out for at the title: the way the rail ends (sim/mission/rail.ts).
 *  Up to 0.35 rad from it nobody sees a difference; further, it is worked out again, which stops the game for a moment. */
export const FLIGHT = 0.12;

/** The next puffs you fly through, as places on the way: one about every GAP metres, small enough to be out again at once. */
const GAP = 1500, PUFFS = 8;
const puffAt = (i: number) => { const r = rng(i * 13 + 5); r(); return { s: (i + 0.15 + 0.7 * r()) * GAP, x: (r() - 0.5) * 36, y: (r() - 0.5) * 26, r: 40 + r() * 18 }; };
/** And scraps of cloud beside your way, one every BIT metres: they are what rushes past. */
const BIT = 170;
const bitAt = (i: number) => { const r = rng(i * 29 + 11); r(); const side = r() < 0.5 ? -1 : 1; return { s: (i + r() * 0.8) * BIT, x: side * (42 + r() * 85), y: (r() - 0.45) * 90, r: 17 + r() * r() * 34 }; };

export function createAir(gl: THREE.WebGLRenderer, ships: THREE.Scene, sun: THREE.DirectionalLight): AirSystem {
  const u = {
    uR: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2() }, uO: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uZen: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Vector3(1, 0.93, 0.83) }, uSkyC: { value: new THREE.Vector3() }, uBall: { value: new THREE.Vector3(0.2, 0.32, 0.34) },
    uPl: { value: new THREE.Vector4(0, -1, 0, 1.5) }, uSky: { value: new THREE.Vector4() }, uPix: { value: 0.001 }, uT: { value: 0 }, uSize: { value: new THREE.Vector2() },
    tVol: { value: null as THREE.Texture | null }, tDet: { value: null as THREE.Texture | null }, tWisp: { value: null as THREE.Texture | null }, tLand: { value: null as THREE.Texture | null },
    uPuff: { value: Array.from({ length: PUFFS }, () => new THREE.Vector4()) }, uGrow: { value: 0 }, uOn: { value: 0 }, uCell: { value: 37 }, uCir: { value: 0 },
    uVP: { value: new THREE.Matrix4() }, uHead: { value: 0 }, uIn: { value: 0 }, uShade: { value: 1 },
    uFlow: { value: new THREE.Vector3() }, uWhite: { value: 0 }, uHeat: { value: 0 }, uWet: { value: 0 }, uRun: { value: 0 },
  };
  const some = <K extends keyof typeof u>(...k: K[]) => Object.fromEntries(k.map((q) => [q, u[q]]));
  const base = some("uR", "uTan", "uO", "uSun", "uZen", "uHor", "uSunC", "uSkyC", "uBall", "uPl", "uSky", "uPix", "uT");
  const over = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false } as const;
  const plane = new THREE.PlaneGeometry(2, 2), full = (m: THREE.Material) => { const q = new THREE.Mesh(plane, m); q.frustumCulled = false; return q; };

  // ── behind everything ──
  const back = new THREE.Scene(), cam0 = new THREE.PerspectiveCamera();
  const skyQ = full(new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader: SKY, uniforms: { ...base, ...some("uSize") }, ...over, depthTest: false }));
  const fan = new THREE.BufferGeometry();
  {
    const A = 270, RINGS = 200, W = 2.7, R0 = 14, R1 = 1.5e5, p = new Float32Array((A + 1) * (RINGS + 1) * 3), ix = new Uint32Array(A * RINGS * 6);
    for (let j = 0, q = 0; j <= RINGS; j++) for (let i = 0; i <= A; i++) { p[q++] = (i / A - 0.5) * W; p[q++] = R0 * Math.pow(R1 / R0, j / RINGS); p[q++] = 0; }
    // near rings first: what is behind a hill is not coloured
    for (let j = 0, q = 0; j < RINGS; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; ix[q++] = a; ix[q++] = a + 1; ix[q++] = b; ix[q++] = a + 1; ix[q++] = b + 1; ix[q++] = b; }
    fan.setAttribute("position", new THREE.BufferAttribute(p, 3)); fan.setIndex(new THREE.BufferAttribute(ix, 1));
  }
  const ground = new THREE.Mesh(fan, new THREE.ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: GROUND, uniforms: { ...base, ...some("tLand", "tWisp", "tVol", "uVP", "uHead", "uIn", "uShade") }, ...over, depthWrite: true, side: THREE.DoubleSide }));
  ground.frustumCulled = false; skyQ.renderOrder = 1; ground.renderOrder = 2; back.add(skyQ, ground);

  // ── the clouds' own picture ──
  const rt = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const march = new THREE.Scene(), marchQ = full(new THREE.ShaderMaterial({ defines: { PUFFS }, glslVersion: THREE.GLSL3, vertexShader: FULL_VERT, fragmentShader: CLOUDS, uniforms: { ...base, ...some("tVol", "tDet", "tWisp", "uSize", "uPuff", "uGrow", "uOn", "uCell", "uCir", "uFlow") }, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  march.add(marchQ);
  const size = { value: new THREE.Vector2(4, 4) }; marchQ.material = Object.assign(marchQ.material, {}); (marchQ.material as THREE.ShaderMaterial).uniforms.uSize = size;
  const texel = { value: new THREE.Vector2() }, lay = (m: THREE.ShaderMaterial, order: number) => { const q = full(m); q.renderOrder = order; q.visible = false; ships.add(q); return q; };
  // (order: after the hulls, before everything that glows, which starts at 18)
  const overQ = lay(new THREE.ShaderMaterial({ vertexShader: OVER_VERT, fragmentShader: OVER, uniforms: { tAll: { value: rt.textures[0] }, uAt: { value: CLOUDS_FROM }, uTexel: texel }, ...over }), 12);
  const veilQ = lay(new THREE.ShaderMaterial({ vertexShader: OVER_VERT, fragmentShader: VEIL, uniforms: { ...base, ...some("tWisp", "uFlow", "uWhite", "uHeat", "uWet", "uRun"), tNear: { value: rt.textures[1] }, uAt: { value: 24 } }, ...over }), 13);

  // Under the clouds the hills stand before them: the ground once more, only as a depth, just nearer than the clouds' quad.
  const flatAt = { value: 0 }, hills = new THREE.Mesh(fan, new THREE.ShaderMaterial({ defines: { FLAT_AT: 1 }, vertexShader: GROUND_VERT, fragmentShader: "void main(){ gl_FragColor = vec4(0.); }", uniforms: { ...base, ...some("tLand", "uVP", "uHead"), uFlat: flatAt }, colorWrite: false, side: THREE.DoubleSide }));
  hills.frustumCulled = false; hills.renderOrder = -1; hills.visible = false; ships.add(hills);

  // ── specks of ice and vapour that run away from you: the speed ──
  const N = 420, DEEP = 900, specks: number[][] = [], lines = new Lines(N), run = new THREE.Group(); { const r = rng(17); for (let i = 0; i < N; i++) { const a = r() * 6.2832, d = 7 + Math.pow(r(), 0.8) * 120; specks.push([Math.cos(a) * d, Math.sin(a) * d * 0.8, r() * DEEP, 0.4 + r() * 0.6]); } }
  run.add(lines.mesh); run.visible = false; ships.add(run);

  // ── what they are made of, a slice per frame ──
  let sunFor = NaN;
  function* bake() { u.tDet.value = yield* detail(); u.tVol.value = yield* light(FLIGHT); yield; gl.initTexture(u.tDet.value!); yield; gl.initTexture(u.tVol.value!); }
  function* light(to: number) { sunFor = to; return yield* volume(new THREE.Vector3(...SUN_DIR).applyAxisAngle(UP, -to), lowbake); }
  let work: Generator<void, unknown> | null = bake();
  const push = (ms: number) => { const t = performance.now(); while (work && performance.now() - t < ms) if (work.next().done) work = null; };

  // the lights of the ships' scene, as they are in space
  const amb = ships.children.find((o) => (o as THREE.AmbientLight).isAmbientLight) as THREE.AmbientLight | undefined, bounce = ships.children.find((o) => (o as THREE.DirectionalLight).isDirectionalLight && o !== sun) as THREE.DirectionalLight | undefined;
  const was = { sun: sun.color.clone(), amb: amb?.color.clone(), bounce: bounce?.color.clone() }; let mine = false, warm = false, asked = false, ready = false, frames = 0;
  // All of this is large and needed last of all. The fall towards the planet is where it is loaded: you are still in space then,
  // and the asteroids and the ship's inside have just been thrown out (systems/level). The graphics driver builds the shaders on
  // the side, the clouds' data comes in slices, and the air fades in when it is there.
  const aside = !!gl.getContext().getSupportedExtensions()?.includes("KHR_parallel_shader_compile"), EARLY = 0.16; let held = 1, last = 0;
  const begin = () => { if (asked) return; asked = true; maps(); const done = () => { ready = true; }; if (!aside) return done(); gl.compileAsync(back, cam0).then(() => gl.compileAsync(march, cam0)).then(done, done); };
  /** The flat maps. */
  const maps = () => { if (u.tLand.value) return; const f = flat(gl, lowbake); u.tLand.value = f.land; u.tWisp.value = f.wisp; };
  /** Everything drawn once, tiny: what the driver still puts off until then happens here. */
  const build = () => {
    maps(); const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), old = gl.getRenderTarget(); u.uOn.value = u.uCir.value = 1; u.uTan.value.set(1, 1);
    rt.setSize(4, 4); gl.setRenderTarget(rt); gl.render(march, cam0); gl.setRenderTarget(tiny); gl.render(back, cam0); gl.setRenderTarget(old); tiny.dispose();
  };
  let now: AirNow | null = null, ball = 1.5;

  /** Everything here in the frame of the air: the flight goes to −z. */
  function aim(v: View, cam: THREE.PerspectiveCamera, pix: number) {
    const a = v.air!, n = (now = airAt(a.k)), rush = P.get("air.rush"), s = a.dist * rush, q = new THREE.Quaternion().setFromAxisAngle(UP, -a.back), p = cam.position.clone().applyQuaternion(q);
    q.multiply(cam.quaternion); u.uR.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
    const t = Math.tan((cam.fov * Math.PI) / 360); u.uTan.value.set(t * cam.aspect, t); u.uPix.value = pix;
    u.uO.value.set(p.x, n.height + p.y, p.z - s); u.uT.value = v.t % 1000;
    u.uSun.value.set(...SUN_DIR).applyAxisAngle(UP, -(v.turn + a.back));
    u.uZen.value.set(...n.zen); u.uHor.value.set(...n.hor); u.uSunC.value.set(...n.sunColor).multiplyScalar(n.sun); u.uSkyC.value.set(...n.skyColor);
    const pl = new THREE.Vector3(...v.planet.dir).applyAxisAngle(UP, -(v.turn + a.back)); u.uPl.value.set(pl.x, pl.y, pl.z, ball); u.uSky.value.set(n.wide, n.full, n.rim, n.see);
    // the ground's fan turns in steps of its own spokes, so that its corners stay where they are on the ground
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q), step = 2.7 / 270; u.uHead.value = Math.round(Math.atan2(f.x, -f.z) / step) * step;
    cam0.fov = cam.fov; cam0.aspect = cam.aspect; cam0.near = Math.max(4, n.height * 0.15); cam0.far = 4e5; cam0.updateProjectionMatrix(); u.uVP.value.makeRotationFromQuaternion(q).invert().premultiply(cam0.projectionMatrix);
    u.uIn.value = clamp((a.k - 0.255) / (GROUND_FULL - 0.255)); u.uOn.value = n.clouds; u.uGrow.value = P.get("air.cover") * 130 - (1 - n.clouds) * 160 - 60 * clamp((a.k - 0.74) / 0.14);
    u.uCir.value = clamp((a.k - 0.12) / 0.12) * (1 - 0.35 * clamp((a.k - 0.7) / 0.2)); u.uCell.value = TILE / (lowbake ? 112 : 160); u.uShade.value = n.clouds;
    // how steep the way is: what you came through stands higher behind you by this much per metre
    const e = 0.01, slope = clamp((heightAt(a.k - e) - heightAt(a.k + e)) / (2 * e * LENGTH * rush), 0, 0.6); u.uFlow.value.set(0, slope, 1).normalize();
    // the puffs you fly through, and the white of being in one
    const on = clamp((a.k - 0.44) / 0.05) * clamp((0.75 - a.k) / 0.03), i0 = Math.floor(s / GAP); let white = 0;
    const j0 = Math.floor((s + 300) / BIT);
    u.uPuff.value.forEach((w, j) => {
      if (j > 1) { // scraps: from a little ahead to a thousand metres behind, growing in and shrinking away at both ends
        const c = bitAt(j0 + 2 - j), dz = s - c.s; w.set(c.x, n.height + c.y + dz * slope, -c.s, c.r * on * clamp((dz + 300) / 80) * clamp(((PUFFS - 3) * BIT - 300 - dz) / 200)); return;
      }
      const c = puffAt(i0 + 1 - j - (s - puffAt(i0).s < -450 ? 1 : 0)), dz = s - c.s, r = c.r * on; // dz: metres behind you
      w.set(c.x, n.height + c.y + dz * slope, -c.s, dz > -600 && on > 0 ? r : 0);
      const d = Math.hypot(c.x * 0.6, c.y * 0.6, dz); if (r > 10) white = Math.max(white, clamp((r * 0.98 - d) / (r * 0.55)));
    });
    // and through the cirrus: a breath of white
    const ci = clamp(1 - Math.abs(n.height - 7800) / 260) * 0.35;
    u.uWhite.value = Math.max(white * white * (3 - 2 * white) * 0.93, ci) * P.get("air.wash");
    u.uHeat.value = n.heat * P.get("air.heat"); u.uWet.value = clamp((a.k - 0.3) / 0.1); u.uRun.value = s % 90000;
    return { s, slope, n };
  }

  return {
    covers: (v) => !!v.air && airAt(v.air.k).full >= 1 && airAt(v.air.k).rim >= 1,
    before(v) {
      const at = P.get("air.at");
      if (at >= 0) {
        // the dev sliders: the game's picture as it is, put into the air. In free flight the frame turns, in the level the camera.
        const look = P.get("air.look"), tilt = P.get("air.tilt"), turnCam = v.level ? look : 0, [sx, sy] = v.ship.pos;
        v.air = { k: at, dist: at * LENGTH, back: v.level ? 0 : look }; if (!v.level) v.turn = FLIGHT - look;
        const spin = (q: V3): V3 => { const x = q[0] - sx, c = Math.cos(turnCam), s = Math.sin(turnCam); return [sx + x * c + q[2] * s, q[1], -x * s + q[2] * c]; };
        const d = 40 * Math.tan(tilt); v.cam.pos = spin([v.cam.pos[0], v.cam.pos[1] - d * 0.05, v.cam.pos[2]]); v.cam.target = spin([v.cam.target[0], v.cam.target[1] + d * 1.15, v.cam.target[2]]);
      }
      else if (v.air && v.level && !warm) {
        begin(); if (ready && !work) { warm = true; build(); held = 0; } else if (v.air.k < EARLY) { v.air = null; return; } else { warm = true; build(); held = 0; } // (this deep it has to be there)
      }
      if (v.air && held < 1) { held = Math.min(1, held + clamp(v.t - last, 0, 0.1) / 5); v.air = { ...v.air, k: v.air.k * held * held * (3 - 2 * held) }; }
      last = v.t;
      const a = v.air; if (!a) return;
      // The planet comes up under you: from where it is in space to straight down, and so large that its rim is a horizon.
      const k = clamp(a.k / 0.24), e = k * k * (3 - 2 * k), n = airAt(a.k), dip = Math.sqrt((2 * n.height) / RADIUS), wide = Math.PI / 2 - dip;
      const from = new THREE.Vector3(...v.planet.dir), q = new THREE.Quaternion().setFromUnitVectors(from, new THREE.Vector3(0, -1, 0)); from.applyQuaternion(new THREE.Quaternion().slerp(q, e));
      ball = v.planet.theta + (wide - v.planet.theta) * e;
      v.planet = { ...v.planet, dir: [from.x, from.y, from.z], theta: a.k >= GROUND_FULL ? 0 : ball }; // (0: not drawn, the ground covers it)
    },
    update(v, cam, pix) {
      // a browser that cannot build shaders on the side does it on the title, where nothing moves
      if (!aside && !asked && !v.level && ++frames > 40) begin();
      if (ready && !warm && !v.level) { warm = true; build(); }
      if (work && asked && !v.air) push(lowbake ? 60 : v.scene === "title" ? 8 : 3);
      const fog = ships.fog as THREE.Fog;
      overQ.visible = veilQ.visible = run.visible = !!v.air;
      hills.visible = !!v.air && heightAt(v.air.k) < BASE;
      if (!v.air) { if (mine) { mine = false; sun.color.copy(was.sun); if (was.amb) amb!.color.copy(was.amb); if (was.bounce) bounce!.color.copy(was.bounce); fog.color.setHex(0x05060a); } return; }
      while (work) push(1e9); mine = true;
      const want = v.turn + v.air.back; if (Math.abs(mod(want - sunFor + Math.PI, 2 * Math.PI) - Math.PI) > 0.35) { const g = light(want); let q = g.next(); while (!q.done) q = g.next(); u.tVol.value!.dispose(); u.tVol.value = q.value; }
      const { s, slope, n } = aim(v, cam, pix);
      fog.near = n.fog.near; fog.far = n.fog.far; fog.color.setRGB(...n.fog.color);
      sun.intensity *= n.sun; sun.color.setRGB(...n.sunColor);
      if (amb) { amb.intensity *= n.sky; amb.color.setRGB(...n.skyColor); } ships.environmentIntensity *= 1 + 0.25 * (n.sky - 1);
      if (bounce && was.bounce) bounce.color.copy(was.bounce).lerp(new THREE.Color(0.35, 0.6, 0.62), clamp((v.air.k - 0.3) / 0.4)), bounce.intensity *= 1 + 0.8 * clamp((v.air.k - 0.3) / 0.4);
      // nothing you fight is further than this, and no cloud nearer, once you are under them
      const at = hills.visible ? UNDER : CLOUDS_FROM, e = cam.projectionMatrix.elements; (overQ.material as THREE.ShaderMaterial).uniforms.uAt.value = at; flatAt.value = (e[10] * -(at - 60) + e[14]) / (at - 60);
      // specks
      const sharp = clamp((v.air.k - 0.08) / 0.2); run.rotation.y = v.air.back; lines.begin(pix);
      for (const [x, y, z0, b] of specks) { const z = mod(z0 + s, DEEP) - 60, L = 5 + 7 * b, f = clamp((z + 60) / 40) * clamp((DEEP - 60 - z) / 400) * b * (0.22 + 0.42 * sharp); lines.add(x, y + z * slope, z, x, y + (z + L) * slope, z + L, 0.02, 0.02, [0.86, 0.93, 1], f, f * 0.1); }
      lines.end();
      // the march
      const [W, H] = [gl.domElement.width, gl.domElement.height], k = Math.min(P.get("air.sharp"), Math.sqrt((mobile ? 1.6e5 : 6.5e5) / (W * H))), w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k));
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h); size.value.set(w, h); texel.value.set(1 / w, 1 / h); u.uPix.value = pix / k;
      const old = gl.getRenderTarget(); gl.setRenderTarget(rt); gl.render(march, cam0); gl.setRenderTarget(old); u.uPix.value = pix;
    },
    paint(v) { if (!v.air || !now) return; ground.visible = u.uIn.value > 0; u.uSize.value.set(gl.domElement.width, gl.domElement.height); gl.clearDepth(); gl.render(back, cam0); },
  };
}
