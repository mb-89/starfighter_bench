// ship — the ship you fly, plus two light rigs: the sun for real space and a
// tired fluorescent tube for the void. The renderer blends them.
//
// Ships: the latest one from the CAD workbench (public/ships/, swapped in while
// you fly when a new one is exported), Draft A (built here by the forge), and
// the seed's cone-and-wings.

import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { flicker } from "../warp/timeline.ts";
import { SUN_DIR } from "../sky/index.ts";
import { register, active, onChange as onVariant } from "../../core/variants.ts";
import * as params from "../../core/params.ts";
import { buildModel, type Model } from "../../forge/model.ts";
import { wearU, studioEnv } from "../../forge/material.ts";
import { design, POSE_IDS, PAINT_IDS, DESIGN_LEN } from "./draftA.ts";
import { loadShip, buildShip, type ShipModel } from "./imported.ts";

/** Metres to world units: the same for every ship, so sizes compare (Draft A: 46 m → 5.2). */
const METRE = 5.2 / 46;
const SHIPS = "./ships/";

register("ship", "Ship", [
  { id: "latest", label: "Latest from the workbench", note: "the newest ship exported from the CAD workbench (now Draft C); swapped in while you fly" },
  { id: "draftA", label: "Draft A", note: "the forge's first ship: big, worn, heavy guns" },
  { id: "seed", label: "Seed", note: "the seed's cone-and-wings ship" },
]);

// Until the energy system exists, the drives' share of the energy is a slider. Below 1/3 the
// small thrusters go out pair by pair; above it the iris opens with it (all the way at full).
params.group("drives", "Drives", [
  { id: "drive.energy", label: "Energy in the drives (until the energy system)", min: 0, max: 1, step: 0.01, def: 0.6 },
]);
/** How far the iris is open in battle, for this much energy in the drives. */
export const irisFor = (e: number) => Math.min(1, Math.max(0, (e - 1 / 3) / (2 / 3)));

/** Draft A's length on screen, in world units (the seed ship is about 4.2). */
const FLIGHT_LEN = 5.2;

export interface Ship {
  scene: THREE.Scene;
  /** the sun, for the level's shadows and dimming */
  sun: THREE.DirectionalLight;
  update(v: View): void;
}

export function createShip(renderer?: THREE.WebGLRenderer): Ship {
  const scene = new THREE.Scene();
  if (renderer) scene.environment = studioEnv(renderer, 0.6);
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 4.2, 5),
    new THREE.MeshStandardMaterial({ color: 0xcfd8e6, metalness: 0.5, roughness: 0.35 }),
  );
  body.rotation.x = -Math.PI / 2;
  g.add(body);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x8894a8, metalness: 0.4, roughness: 0.5 });
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 1.3), wingMat);
  wingL.position.set(-1.7, 0, 0.4);
  wingL.rotation.z = 0.18;
  g.add(wingL);
  const wingR = wingL.clone();
  wingR.position.x = 1.7;
  wingR.rotation.z = -0.18;
  g.add(wingR);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 12), new THREE.MeshBasicMaterial({ color: 0x35c9ff }));
  glow.position.set(0, 0, 2.1);
  g.add(glow);
  g.rotation.order = "YXZ";
  scene.add(g);

  // draft A, built by the forge from its numbers
  const a = new THREE.Group();
  a.rotation.order = "YXZ";
  scene.add(a);
  let model: Model | null = null;
  let dirty = true;
  params.onChange((id) => {
    if (!id || (id.startsWith("a.") && !POSE_IDS.includes(id) && !PAINT_IDS.includes(id))) dirty = true;
  });
  onVariant((sys) => { if (sys === "ship") dirty = true; });
  function rebuildA() {
    dirty = false;
    if (model) { a.remove(model.root); model.dispose(); model = null; }
    if (active("ship") !== "draftA") return;
    model = buildModel(design());
    model.root.scale.setScalar(FLIGHT_LEN / DESIGN_LEN);
    a.add(model.root);
  }

  // the latest workbench ship: loaded from public/ships/, checked again every few seconds
  const w = new THREE.Group();
  w.rotation.order = "YXZ";
  w.scale.setScalar(METRE);
  scene.add(w);
  let latest: ShipModel | null = null, latestAt = 0, checking = false;
  async function checkLatest() {
    if (checking || active("ship") !== "latest") return;
    checking = true;
    try {
      const idx = await fetch(SHIPS + "index.json", { cache: "no-store" }).then((r) => r.json());
      if (idx.at !== latestAt) {
        const ship = buildShip(await loadShip(SHIPS + idx.file + "?at=" + idx.at));
        if (latest) { w.remove(latest.root); latest.dispose(); }
        latest = ship;
        latestAt = idx.at;
        w.add(ship.root);
        console.info(`ship: ${ship.name} (${ship.triangles} triangles, ${ship.length.toFixed(1)} m)`);
      }
    } catch (e) {
      console.warn("ship: could not load the workbench ship", e);
    } finally {
      checking = false;
    }
  }
  checkLatest();
  setInterval(checkLatest, 4000);
  onVariant((sys) => { if (sys === "ship") checkLatest(); });

  // real space: sun + faint blue bounce from the planet
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(...SUN_DIR).multiplyScalar(50);
  const bounce = new THREE.DirectionalLight(0x4c7cff, 0.5);
  bounce.position.set(0.4, -1, -0.3).multiplyScalar(50);
  const amb = new THREE.AmbientLight(0x8090b0, 0.35);
  // the void: hard light from straight above, sickly, plus a cold rim from behind
  const tube = new THREE.DirectionalLight(0xd9e6a2, 2.2);
  tube.position.set(0.15, 1, 0.1).multiplyScalar(50);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 0.9);
  rim.position.set(0, 0.2, 1).multiplyScalar(50);
  scene.add(sun, sun.target, bounce, bounce.target, amb, tube, tube.target, rim, rim.target);

  return {
    scene, sun,
    update(v) {
      const out = 1 - v.inside; // indoors the sun and the planet's light are gone
      if (dirty) rebuildA();
      const useA = !!model, useW = active("ship") === "latest" && !!latest;
      g.visible = !useA && !useW;
      a.visible = useA;
      w.visible = useW;
      if (useW && latest) {
        w.position.set(...v.ship.pos);
        w.rotation.set(-v.ship.pitch, v.ship.yaw, v.ship.roll);
        // battle in real space, warp round a warp (sim/warp.ts times the switchover); boosting only
        // lights the afterburners; the energy in the drives opens the iris and keeps the thrusters lit
        const energy = params.get("drive.energy");
        latest.place({ warp: v.warp, iris: irisFor(energy), t: v.t, throttle: v.throttle, burn: v.burn, energy, wake: v.wake });
        wearU.uWear.value = params.get("a.wear");
        wearU.uDirt.value = params.get("a.dirt");
        wearU.uPanel.value = params.get("a.panel");
        wearU.uSeed.value = params.get("a.seed");
        wearU.uGlow.value = Math.max(0.6, v.ship.glow / 1.6);
      }
      g.position.set(...v.ship.pos);
      g.rotation.set(-v.ship.pitch, v.ship.yaw, v.ship.roll);
      glow.scale.set(1, 1, v.ship.glow);
      if (model) {
        a.position.copy(g.position);
        a.rotation.copy(g.rotation);
        const boost = Math.min(1, Math.max(0, (v.ship.glow - 1.6) / 2.4));
        model.pose({ guns: 1, boost, hunker: 0 });
        wearU.uWear.value = params.get("a.wear");
        wearU.uDirt.value = params.get("a.dirt");
        wearU.uPanel.value = params.get("a.panel");
        wearU.uSeed.value = params.get("a.seed");
        wearU.uGlow.value = v.ship.glow / 1.6;
      }
      const k = v.voidLight;
      sun.intensity = 2.6 * (1 - k) * out;
      bounce.intensity = 0.5 * (1 - k) * out;
      amb.intensity = (0.35 - 0.13 * v.inside) * (1 - k) + 0.04 * k;
      tube.intensity = 2.2 * k * flicker(v.t);
      rim.intensity = 0.9 * k * (0.4 + v.points.behind * 0.6);
      scene.environmentIntensity = (0.45 - 0.3 * v.inside) * (1 - k);
    },
  };
}
