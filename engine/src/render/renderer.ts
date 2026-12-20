// renderer.ts — draws a View in five passes:
//   1. sky    (camera at the origin: never gets closer)
//   2. planet (same camera, its own pass so sky points never draw over it)
//   3. dust   (the real camera)
//   4. void   (full-screen layer, real space shows through its window)
//   5. ship   (always on top, lit by the sun or by the void)

import * as THREE from "three";
import type { View } from "./view.ts";
import * as variants from "../core/variants.ts";
import { createSky, type SkyImpl } from "../systems/sky/index.ts";
import { createSun } from "../systems/sky/sun.ts";
import { createPlanet } from "../systems/planet/index.ts";
import { setAspect } from "../sim/camera.ts";
import { createDust } from "../systems/dust/index.ts";
import { createVoid } from "../systems/warp/void.ts";
import { createShip } from "../systems/ship/index.ts";
import { createPassTimer, type PassTimer } from "../core/passes.ts";

export interface Renderer {
  canvas: HTMLCanvasElement;
  draw(v: View, tick: number): void;
  resize(w?: number, h?: number): void;
  /** what each pass costs (GPU and CPU ms), for the dev panel */
  passes: PassTimer;
}

export function createRenderer(parent: HTMLElement): Renderer {
  const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.autoClear = false;
  gl.setClearColor(0x000000, 1);
  parent.appendChild(gl.domElement);

  const cam = new THREE.PerspectiveCamera(68, 1, 0.1, 6000);
  const skyCam = new THREE.PerspectiveCamera(68, 1, 1, 20000);

  const skyScene = new THREE.Scene();
  let sky: SkyImpl = createSky(variants.active("sky"));
  skyScene.add(sky.object, createSun());
  variants.onChange((system, id) => {
    if (system === "planet") { planet.dispose?.(); planet = createPlanet(id); return; }
    if (system !== "sky") return;
    skyScene.remove(sky.object);
    sky.dispose();
    sky = createSky(id);
    skyScene.add(sky.object);
  });

  let planet = createPlanet();
  const dustScene = new THREE.Scene();
  const dust = createDust();
  dustScene.add(dust.object);
  const vd = createVoid();
  const ship = createShip(gl);

  let fixed: [number, number] | null = null;
  function resize(w?: number, h?: number) {
    if (w && h) fixed = [w, h];
    const [W, H] = fixed ?? [parent.clientWidth || innerWidth, parent.clientHeight || innerHeight];
    gl.setSize(W, H);
    cam.aspect = skyCam.aspect = W / H;
    setAspect(W / H); // the ship may fly to the edge of this window
  }
  resize();
  addEventListener("resize", () => resize());

  const passes = createPassTimer(gl.getContext() as WebGL2RenderingContext);
  const up = new THREE.Vector3(0, 1, 0);
  const tgt = new THREE.Vector3();
  return {
    canvas: gl.domElement,
    resize,
    passes,
    draw(v, tick) {
      cam.position.set(...v.cam.pos);
      cam.up.copy(up);
      cam.lookAt(tgt.set(...v.cam.target));
      cam.rotateZ(v.cam.roll);
      cam.fov = v.cam.fov;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      skyCam.quaternion.copy(cam.quaternion);
      skyCam.fov = cam.fov;
      skyCam.updateProjectionMatrix();
      skyCam.updateMatrixWorld();

      const T = passes;
      T.begin("update (CPU)");
      sky.update(v);
      planet.update(v);
      dust.update(v);
      vd.update(v, cam, gl.domElement.height, tick);
      ship.update(v);
      T.end();

      gl.clear();
      T.begin("sky");
      gl.render(skyScene, skyCam);
      T.begin("planet");
      gl.clearDepth();
      gl.render(planet.scene, skyCam);
      T.begin("dust");
      gl.clearDepth();
      gl.render(dustScene, cam);
      T.begin("void");
      gl.render(vd.scene, cam);
      T.begin("ship");
      gl.clearDepth();
      gl.render(ship.scene, cam);
      T.frameDone();
    },
  };
}
