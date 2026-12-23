// ship — the ship you fly, plus two light rigs: the sun for real space and a
// tired, colourless tube for the void. The renderer blends them.
//
// Ships: three designs from the CAD workbench (public/ships/; a new export is swapped
// in while you fly), Draft A (built here by the forge), and
// the seed's cone-and-wings.

import { SKIN } from "../../render/skin.ts";
import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { astern, gunTurn, JOINT_BACK } from "../../sim/mission/attitude.ts";
import { flicker } from "../warp/timeline.ts";
import { SUN_DIR } from "../sky/index.ts";
import { register, active, onChange as onVariant } from "../../core/variants.ts";
import * as params from "../../core/params.ts";
import { buildModel, type Model } from "../../forge/model.ts";
import { wearU, studioEnv } from "../../forge/material.ts";
import { design, POSE_IDS, PAINT_IDS, DESIGN_LEN } from "./draftA.ts";
import { loadShip, buildShip, type ShipModel, type Pose } from "./imported.ts";
import { F } from "../../sim/mission/types.ts";
import { own } from "../wreck/index.ts";

/** Metres to world units: the same for every ship, so sizes compare (Draft A: 46 m → 5.2). */
const METRE = 5.2 / 46;
const SHIPS = "./ships/";

register("ship", "Ship", [
  { id: "draftc", label: "Draft C", note: "your sketch: the interceptor, wide octagon body, one iris" },
  { id: "draftc2", label: "Draft C, chisel", note: "refined: a low wedge, a raked mouth with gill slats, a slit visor under a brow, heavy guns" },
  { id: "draftc2b", label: "Draft C, ram", note: "refined: a broad blunt bow, a frowning grille, a framed greenhouse, heavy guns" },
  { id: "draftc2c", label: "Draft C, fork", note: "refined: a split bow with the grille between its prongs, a narrow canopy, heavy guns" },
  { id: "bulwark2", label: "Bulwark II", note: "the gunship in one piece: guns behind shutters in its cheeks, radiators let into the deck" },
  { id: "heron", label: "Heron", note: "the racer: a long beak, two drives in nacelles, wings that swing back for speed" },
  { id: "bulwark", label: "Bulwark", note: "the gunship: twin cannon in the shoulders, armour slabs that close in front" },
  { id: "draftA", label: "Draft A", note: "the forge's first ship: big, worn, heavy guns" },
  { id: "seed", label: "Seed", note: "the seed's cone-and-wings ship" },
]);

// Until the energy system exists, the drives' share of the energy is a slider. Below 1/3 the
// small thrusters go out pair by pair; above it the iris opens with it (all the way at full).
params.group("drives", "Drives", [
  { id: "drive.energy", label: "Energy in the drives (until the energy system)", min: 0, max: 1, step: 0.01, def: 0.6 },
], { under: "ship" });
/** How far the iris is open in battle, for this much energy in the drives. */
export const irisFor = (e: number) => Math.min(1, Math.max(0, (e - 1 / 3) / (2 / 3)));

/** Draft A's length on screen, in world units (the seed ship is about 4.2). */
const FLIGHT_LEN = 5.2;

export interface Ship {
  scene: THREE.Scene;
  /** the sun, for the level's shadows and dimming */
  sun: THREE.DirectionalLight;
  update(v: View): void;
  /** For a picture of the place alone, lit as in real space (the warp bends that picture): on before, off after. */
  around(v: View, on: boolean): void;
  /** The chosen ship for its silhouette: a name that changes with it, and its triangles (null: not loaded yet). */
  outline(): { key: string; points(): Float32Array } | null;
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
  let dirty = true, builds = 0;
  params.onChange((id) => {
    if (!id || (id.startsWith("a.") && !POSE_IDS.includes(id) && !PAINT_IDS.includes(id))) dirty = true;
  });
  onVariant((sys) => { if (sys === "ship") dirty = true; });
  function rebuildA() {
    dirty = false;
    if (model) { a.remove(model.root); model.dispose(); model = null; }
    if (active("ship") !== "draftA") return;
    model = buildModel(design()); builds++;
    model.root.scale.setScalar(FLIGHT_LEN / DESIGN_LEN);
    a.add(model.root);
  }

  // the latest workbench ship: loaded from public/ships/, checked again every few seconds
  const w = new THREE.Group();
  w.rotation.order = "YXZ";
  w.scale.setScalar(METRE);
  scene.add(w);
  let latest: ShipModel | null = null, latestKey = "", latestId = "", checking = false;
  const fromCAD = () => !["draftA", "seed"].includes(active("ship"));
  async function checkLatest() {
    if (checking || !fromCAD()) return;
    checking = true;
    try {
      const idx = await fetch(SHIPS + "index.json", { cache: "no-store" }).then((r) => r.json());
      const id = active("ship"), e = idx.ships[id];
      if (e && id + e.at !== latestKey) {
        const ship = buildShip(await loadShip(SHIPS + e.file));
        if (latest) { w.remove(latest.root); latest.dispose(); }
        latest = ship;
        SKIN.battle?.dispose(); SKIN.fast?.dispose(); SKIN.scale = METRE;
        const out = { doors: 1, guns: 1, barrel: 1, lance: 1, wings: 0 };
        SKIN.battle = ship.skin([{ ...out, doors: 0, guns: 0, barrel: 0 }, { ...out, run: 0 }, { ...out, run: 1 }]);
        SKIN.fast = ship.skin([{ wings: 1, iris: 1 }]);
        latestKey = id + e.at; latestId = id;
        w.add(ship.root);
        console.info(`ship: ${ship.name} (${ship.triangles} triangles, ${ship.length.toFixed(1)} m)`);
      }
    } catch (e) {
      console.warn("ship: could not load the workbench ship", e);
    } finally {
      checking = false;
    }
    if (fromCAD() && !latestKey.startsWith(active("ship"))) setTimeout(checkLatest, 300); // chosen again meanwhile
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
  // the void: hard light from straight above, neutral white (no tint on the paint),
  // plus a faintly cool rim from behind
  const tube = new THREE.DirectionalLight(0xf4f2ee, 2.2);
  tube.position.set(0.15, 1, 0.1).multiplyScalar(50);
  const rim = new THREE.DirectionalLight(0xdde6f0, 0.9);
  rim.position.set(0, 0.2, 1).multiplyScalar(50);
  scene.add(sun, sun.target, bounce, bounce.target, amb, tube, tube.target, rim, rim.target);

  const lit = (v: View, k: number) => { // k: 0 real space, 1 the void
    const out = 1 - v.inside; // indoors the sun and the planet's light are gone
    sun.intensity = 2.6 * (1 - k) * out;
    bounce.intensity = 0.5 * (1 - k) * out;
    amb.intensity = (0.35 - 0.13 * v.inside) * (1 - k) + 0.04 * k;
    tube.intensity = 2.2 * k * flicker(v.t);
    rim.intensity = 0.9 * k * (0.4 + v.points.behind * 0.6);
    scene.environmentIntensity = (0.45 - 0.3 * v.inside) * (1 - k);
    scene.environmentRotation.y = -v.turn;
  };
  let was: boolean[] = [];
  /** The triangles of some meshes as they stand in `root`. */
  const flat = (root: THREE.Object3D, meshes: THREE.Mesh[]) => {
    root.updateWorldMatrix(true, true);
    const back = root.matrixWorld.clone().invert(), all = meshes.map((m) => { const p = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry).getAttribute("position").clone(); return p.applyMatrix4(m.matrixWorld).applyMatrix4(back).array; });
    const out = new Float32Array(all.reduce((n, p) => n + p.length, 0)); let at = 0;
    for (const p of all) { out.set(p, at); at += p.length; }
    return out;
  };
  return {
    scene, sun,
    outline() {
      const id = active("ship");
      if (id === "seed") return { key: id, points: () => flat(g, [body, wingL, wingR]) };
      if (id === "draftA") return model && !dirty ? { key: id + builds, points: () => { model!.pose({ guns: 0, boost: 0, hunker: 0 }); return flat(a, model!.meshes); } } : null;
      return latest && latestId === id ? { key: latestKey, points: () => latest!.flat({ wings: 0 }) } : null;
    },
    around(v, on) {
      const all = [g, a, w];
      if (on) { was = all.map((q) => q.visible); for (const q of all) q.visible = false; lit(v, 0); }
      else { all.forEach((q, i) => (q.visible = was[i])); lit(v, v.voidLight); }
    },
    update(v) {
      if (dirty) rebuildA();
      const useA = !!model, useW = fromCAD() && !!latest;
      g.visible = !useA && !useW;
      a.visible = useA;
      w.visible = useW && !(own.torn && v.level?.m.mode === 1);
      if (useW && latest) {
        w.position.set(...v.ship.pos);
        const turned = latest.swings ? v.ship.back ?? 0 : 0; // (a ship whose guns cannot swing round flies on tail first)
        w.rotation.set(-v.ship.pitch, v.ship.yaw + turned, v.ship.roll);
        // battle in real space, warp round a warp (sim/warp.ts times the switchover); boosting only
        // lights the afterburners; the energy in the drives opens the iris and keeps the thrusters lit
        const m = v.level?.m;
        if (!m) { const energy = params.get("drive.energy"); latest.place({ warp: v.warp, iris: irisFor(energy), t: v.t, throttle: v.throttle, burn: v.burn, energy, wake: v.wake }); }
        else {
          // in a mission the ship is a picture of the power split: all drives folds it up for speed,
          // all shields closes it, all weapons opens it; heat, rockets, lance and drones are the real ones
          const [dr, sh, we, rail] = m.shape, soft = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
          const a = v.level!.a, [gx, gy] = gunTurn(m.aim.pgx + (m.aim.gx - m.aim.pgx) * a + v.level!.wr[0], m.aim.pgy + (m.aim.gy - m.aim.pgy) * a + v.level!.wr[1], m.mode === 5 ? astern(v.level!.look, v.ship.roll) : { yaw: v.ship.yaw, pitch: -v.ship.pitch, roll: v.ship.roll }, m.mode === 5 ? JOINT_BACK : undefined), joint = (q: number) => Math.min(1, Math.max(0, 0.5 + q / (2 * latest!.aimMax)));
          const swungBy = v.ship.swung ?? 0, W = soft(m.wings), guns = soft(m.arms * 1.6), barrel = soft(m.arms * 1.6 - 0.6); // out in the middle of their bays; then the barrels, while they slide to the front (or, turned round, to the back)
          const extra: Pose = v.warp > 0.001 ? {} : {
            wings: W, iris: Math.max(irisFor(m.pw[0]), soft(dr)), doors: soft(guns * 3), guns, barrel, run: 0.5 + ((latest.swings ? swungBy : 0) - 0.5) * barrel, ...(m.mode === 5 && latest.swings ? { back: swungBy * soft(guns * 2.5 - 1.5), backX: 0.5 + (gx * swungBy) / (2 * JOINT_BACK), backY: 0.5 - (gy * swungBy) / (2 * JOINT_BACK), aimX: 0.5, aimY: 0.5 } : { aimX: joint(gx), aimY: joint(gy) }),
            heat: Math.max(m.heat, we * 0.35), ready: m.mis / 6, launch: m.r.reduce((x, q) => Math.max(x, soft((q.t + 30) / 24) * soft((46 - q.t) / 24)), 0), drones: m.dr.length ? 1 : 0,
            lance: m.mode === 5 ? 0 : Math.max(1 - W, rail), shield: m.pw[1] > 0.03 && m.shield > 0.02 ? 1 : 0, rail: Math.max(rail, m.rail > 0 ? 0.4 : 0), armour: soft(sh), over: soft(we),
          };
          const J = v.level!.push, push = J ? { move: J.move.map((q, i) => (i === 1 ? q : q * Math.cos(turned)) / METRE) as [number, number, number], turn: J.turn } : undefined;
          const e = m.fx.filter((f) => f.k === F.hullHit || f.k === F.crash).pop(), age = e ? (m.t - e.t) / 120 : 9;
          latest.place({ warp: v.warp, iris: irisFor(m.pw[0]), t: v.t, throttle: m.mode === 5 ? 0.12 : v.throttle, burn: m.mode === 5 ? 0 : v.burn, energy: m.pw[0], wake: v.wake, push, extra, flash: age < 0.22 ? 1 - age / 0.22 : 0, hurt: Math.max(0, 0.96 - m.hull) * 0.95 });
        }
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
      lit(v, v.voidLight);
    },
  };
}
