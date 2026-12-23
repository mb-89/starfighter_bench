// renderer.ts — draws a View:
//   1. sky    (camera at the origin: never gets closer)
//   2. planet (same camera; one pass over its own pixels)
//   3. dust   (the real camera)
//   4. void   (full-screen layer, real space shows through its window)
//   5. ship, and in a mission the level round it (one scene: they share lights and shadows)
// into a target with edge smoothing and room above white; post.ts turns that into the picture.
//
// Budget: 60 frames a second. If the machine cannot hold it, the resolution steps down a
// little at a time, and back up when there is room; the picture is never dropped otherwise.

import * as THREE from "three";
import { createPost } from "./post.ts"; // first: it changes how three's materials encode colour
import type { View } from "./view.ts";
import * as variants from "../core/variants.ts";
import * as P from "../core/params.ts";
import { createSky, type SkyImpl } from "../systems/sky/index.ts";
import { createSun } from "../systems/sky/sun.ts";
import { createPlanet } from "../systems/planet/index.ts";
import { setAspect } from "../sim/camera.ts";
import { createDust } from "../systems/dust/index.ts";
import { createVoid } from "../systems/warp/void.ts";
import { createShip } from "../systems/ship/index.ts";
import { createPing } from "./ping.ts";
import { makeSheet, type Sheet } from "./silhouette.ts";
import { createPassTimer, type PassTimer } from "../core/passes.ts";
import { mobile } from "../core/touch.ts";
import { fallen, bent, rail } from "./bend.ts";
import { game } from "../systems/blast/game.ts";
import { compute, createBlasts, FULL, REDUCED, type Blasts } from "../systems/blast/index.ts";
import { createLevel } from "../systems/level/index.ts";
import { createDesert } from "../systems/desert/index.ts";
import { createAir } from "../systems/air/index.ts";

export interface Renderer {
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  draw(v: View, tick: number): void;
  resize(w?: number, h?: number): void;
  /** what each pass costs (GPU and CPU ms), for the dev panel */
  passes: PassTimer;
  /** Tell it how long frames take (ms); it keeps the resolution where 60 a second holds. */
  pace(ms: number): void;
  readonly scale: number;
  /** The chosen ship's silhouette. Ask once per frame on the title: it is made a slice at a time (until then the last one, or none). */
  silhouette(): Sheet | null;
  /** The level's models are loaded. */
  readonly ready: boolean;
  /** The training ground is there to be flown. */
  readonly trainable: boolean; /** Button names for the screens over the track. */ labels(l: { bank: string; brake: string; stick: string; round: boolean }): void;
  /** The explosions drawn last; null until they are worked out. */ readonly blasts: { going: number; loose: number; count: Record<string, number> } | null;
  readonly info: { calls: number; triangles: number };
}

P.group("res", "Resolution", [
  { id: "res.max", label: "Sharpest (screen pixels per pixel drawn)", min: 0.5, max: 2, step: 0.05, def: 2 },
  { id: "res.auto", label: "Hold 60 per second by stepping down (0 = off)", min: 0, max: 1, step: 1, def: 1 },
]);

export function createRenderer(parent: HTMLElement): Renderer {
  const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: !mobile, powerPreference: "high-performance", alpha: false });
  gl.autoClear = false;
  gl.setClearColor(0x000000, 1);
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  gl.info.autoReset = false;
  parent.appendChild(gl.domElement);

  const cam = new THREE.PerspectiveCamera(68, 1, 0.1, 6000);
  const skyCam = new THREE.PerspectiveCamera(68, 1, 1, 20000);
  const post = createPost(gl), ping = createPing(); setTimeout(() => ping.warm(gl), 200);

  const skyScene = new THREE.Scene();
  let sky: SkyImpl = createSky(variants.active("sky"));
  skyScene.add(sky.object, createSun());
  variants.onChange((system, id) => {
    if (system !== "sky") return;
    skyScene.remove(sky.object);
    sky.dispose();
    sky = createSky(id);
    skyScene.add(sky.object);
  });

  const planet = createPlanet(gl);
  const dustScene = new THREE.Scene();
  const dust = createDust();
  dustScene.add(dust.object);
  const vd = createVoid();
  const ship = createShip(gl);
  const level = createLevel(gl, ship.scene, ship.sun);
  const air = createAir(gl, ship.scene, ship.sun);
  const desert = createDesert(gl, ship.scene, ship.sun);

  let fixed: [number, number] | null = null, scale = 1;
  const ratio = () => Math.max(0.5, Math.min(devicePixelRatio, P.get("res.max"), mobile ? 1.6 : 9) * scale);
  function resize(w?: number, h?: number) {
    if (w && h) fixed = [w, h];
    const [W, H] = fixed ?? [parent.clientWidth || innerWidth, parent.clientHeight || innerHeight];
    gl.setPixelRatio(ratio());
    gl.setSize(W, H);
    post.resize(gl.domElement.width, gl.domElement.height);
    cam.aspect = skyCam.aspect = W / H;
    setAspect(W / H); // the ship may fly to the edge of this window
  }
  resize();
  addEventListener("resize", () => resize());
  P.onChange((id) => { if (!id || id.startsWith("res.")) { scale = 1; resize(); } });

  // explosions: the fluid behind them is worked out on the side, then the shaders are built; until then the old ones are drawn
  let blasts: Blasts | null = null;
  setTimeout(() => { compute().then(async (t) => { const b = createBlasts(gl, t); await b.warm(cam); blasts = b; game.ready = true; }).catch((e) => console.warn("explosions:", e)); }, 300);
  const glows: THREE.Object3D[] = [], sunDir = new THREE.Vector3();
  /** The ships and the place; then the explosions, and the ping's grid over what is there; then all that shines and has to be seen through them: shots, marks, shield, flames. */
  function solidFirst(v: View) {
    glows.length = 0; const from = v.air ? 17 : 9; ship.scene.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh && o.renderOrder >= from) glows.push(o); }); for (const o of glows) o.layers.set(1);
    post.target.resolveDepthBuffer = true; gl.render(ship.scene, cam); post.target.resolveDepthBuffer = false;
    if (blasts && game.on && (game.going.length || game.loose.length)) { passes.begin("explosions"); sunDir.copy(ship.sun.position).sub(ship.sun.target.position).normalize();
    blasts!.draw(game.going, cam, post.target, game.sky(v, [sunDir.x, sunDir.y, sunDir.z]), mobile ? REDUCED : FULL, undefined, game.loose); }
    if (ping.on(v)) { passes.begin("ping"); ping.draw(gl, v, cam, post.target, gl.domElement.height); }
    passes.begin("shots, marks"); const auto = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; cam.layers.set(1); gl.setRenderTarget(post.target); gl.render(ship.scene, cam); cam.layers.set(0); gl.shadowMap.autoUpdate = auto; for (const o of glows) o.layers.set(0);
  }

  const passes = createPassTimer(gl.getContext() as WebGL2RenderingContext);
  let real: THREE.WebGLRenderTarget | null = null;
  let due = false; // a new size waits for the next picture: a canvas whose size changes after it was drawn is black until then
  let slow = 0, fast = 0, avg = 16.7, calm = 0, steps = 0, before = 0, cap = 16.7;
  const up = new THREE.Vector3(0, 1, 0);
  const tgt = new THREE.Vector3();
  let sheet: Sheet | null = null, sheetOf = "", making: ReturnType<typeof makeSheet> | null = null;
  return {
    canvas: gl.domElement,
    camera: cam,
    resize,
    passes,
    get scale() { return scale; },
    get ready() { return level.ready; },
    get trainable() { return desert.ready; },
    labels: desert.labels,
    silhouette() {
      const s = ship.outline();
      if (s && s.key !== sheetOf) { making?.return(undefined as never); making = makeSheet(gl, s.points()); sheetOf = s.key; }
      if (making) try { const r = making.next(); if (r.done) { sheet = r.value; making = null; } } catch (e) { making = null; console.warn(e); }
      return sheet;
    },
    get blasts() { return blasts && { going: game.going.length, loose: game.loose.length, count: { ...blasts.count } }; },
    get info() { return { calls: gl.info.render.calls, triangles: gl.info.render.triangles }; },
    pace(ms) {
      if (P.get("res.auto") < 0.5 || ms > 250) return;
      if (calm > 0) { calm--; avg = ms; return; } // the frames right after a change do not count
      avg += (ms - avg) * 0.08;
      slow = avg > cap * 1.115 ? slow + 1 : 0;
      fast = avg < cap * 1.03 ? fast + 1 : 0;
      if (slow > (avg > cap * 1.6 ? 14 : 40) && scale > 0.5) {
        // fewer pixels twice and no faster: the screen itself is held lower (a phone saving power). Keep it sharp then.
        if (steps >= 2 && avg > before * 0.94) { cap = avg; scale = 1; steps = 0; }
        else { if (!steps) before = avg; steps++; scale = Math.max(0.5, scale * (avg > cap * 1.6 ? 0.78 : 0.88)); }
        slow = 0; calm = 6; due = true;
      }
      // it is held to 60 by the screen, so "fast" only says there may be room: try rarely
      else if (fast > 900 && scale < 1) { scale = Math.min(1, scale * 1.08); fast = 0; due = true; }
    },
    draw(v, tick) {
      if (due) { due = false; resize(); }
      air.before(v);
      const inLevel = !!v.level;
      cam.near = inLevel ? 0.6 : 0.1; cam.far = inLevel ? 17000 : 6000;
      cam.position.set(...v.cam.pos);
      cam.up.copy(up);
      cam.lookAt(tgt.set(...v.cam.target));
      cam.rotateZ(v.cam.roll);
      cam.fov = v.cam.fov;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      bent.on = inLevel; if (v.level) { const q = v.level; rail.set(q.d, q.look, q.x, q.pic); fallen(q.m, q.a); }
      skyCam.quaternion.setFromAxisAngle(up, v.turn).multiply(cam.quaternion);
      skyCam.fov = cam.fov;
      skyCam.updateProjectionMatrix();
      skyCam.updateMatrixWorld();
      const pix = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, gl.domElement.height);

      gl.info.reset();
      const T = passes; T.begin("level, ship (CPU)");
      level.update(v, cam, pix);
      ship.update(v);
      T.begin("clouds");
      air.update(v, cam, pix); // after the others: it sets their fog and light
      desert.update(v, cam);
      // one side of the warp is eating the other: real space goes into a picture of its own, to be bent
      const eaten = vd.needsReal(v);
      if (eaten) { real ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: false, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping }); real.setSize(gl.domElement.width, gl.domElement.height); }
      gl.setRenderTarget(eaten ? real : post.target);
      gl.clear();
      if (desert.covers(v)) { T.begin("sky"); desert.paint(cam); }
      else if (!level.enclosed) {
        T.begin("sky");
        sky.update(v);
        planet.update(v, pix);
        dust.update(v, pix);
        if (!air.covers(v)) { gl.render(skyScene, skyCam); post.clampWhite(); }
        T.begin("planet");
        gl.clearDepth();
        gl.render(planet.scene, skyCam);
        if (v.air) { T.begin("air"); air.paint(v); }
        T.begin("dust");
        gl.clearDepth();
        if (!v.air) gl.render(dustScene, cam);
      }
      const part = inLevel && v.cap.theta < Math.PI; // the place you are leaving or coming to is part of what is eaten
      if (part) { ship.around(v, true); gl.clearDepth(); gl.render(ship.scene, cam); ship.around(v, false); level.show(false); desert.show(false); }
      T.begin("void");
      if (eaten) { gl.setRenderTarget(post.target); gl.clear(); }
      vd.update(v, cam, gl.domElement.height, tick, eaten ? real!.texture : undefined);
      gl.render(vd.scene, cam);
      T.begin("ship");
      gl.clearDepth();
      if (inLevel && !part && (ping.on(v) || (blasts && game.on && (game.going.length || game.loose.length)))) solidFirst(v); else gl.render(ship.scene, cam);
      if (part) { level.show(true); desert.show(true); }
      T.begin("post");
      post.finish({ fade: v.fade, hurt: v.hurt, ab: v.ab });
      T.frameDone();
    },
  };
}
