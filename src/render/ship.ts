// ─────────────────────────────────────────────────────────────────────────────
// ship.ts — the player's fighter, alive.
//
// models/fighter.ts says what the pieces are; this layer moves and lights them,
// every frame, from world state alone — so a rebuilt renderer picks the ship up
// mid-flight with its barrels as hot and its rails as empty as they were:
//
//   gatling     the cluster spins with weapons.gatlingSpool and its barrels glow
//               from dull to cherry red with weapons.heat
//   artillery   the barrel slams back when the shell leaves and eases home; the
//               breech vents glow, and five lamps fill as the next shell is rammed
//   rockets     a round hangs on each wing rail while it is loaded; the lamp above
//               it is amber when ready and solid red when the lock is on
//   engines     plumes stretch and whiten with thrust, gutter on the brake; the
//               retros flare instead
//   surfaces    elevons, flaps and rudders follow the stick
//
// Draw calls: hull, glow, plumes, canopy (+ the shield shell while it flashes).
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { damp, lerp } from "./layer.ts";
import { hullMat } from "./materials.ts";
import { PAL } from "../palette.ts";
import { buildFighter, PART, LIGHT, LIGHT_COUNT, RELOAD_LAMPS, BARREL_TRAVEL } from "./models/fighter.ts";
import { createRig } from "./models/rig.ts";
import { createLights, liveGlow, liveHull, setLight } from "./models/live.ts";

const TAU = Math.PI * 2;

/** Cheap smooth noise in 0..1 from sim time: flames flicker the same way in every screenshot. */
function flicker(t: number, rate: number, seed: number): number {
  return 0.5 + 0.25 * Math.sin(t * rate + seed) + 0.15 * Math.sin(t * rate * 2.31 + seed * 1.7) + 0.1 * Math.sin(t * rate * 4.77 + seed * 2.9);
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createShip(ctx: RenderCtx): Layer {
  const model = buildFighter();
  const rig = createRig(ctx, model.pivots);
  const part = rig.parts;

  const emit = createLights(LIGHT_COUNT); // what the lit hull adds, per channel
  const light = createLights(LIGHT_COUNT); // what the glow meshes show, per channel
  const wash = new THREE.Color(0, 0, 0);
  light[LIGHT.steady].setRGB(1, 1, 1);

  rig.skin(ctx.own(model.hull), ctx.own(liveHull(emit, wash)));
  rig.skin(ctx.own(model.glow), ctx.own(liveGlow(light)));
  rig.skin(ctx.own(model.flame), ctx.own(liveGlow(light, { additive: true, fog: false })));
  const glass = ctx.own(hullMat(0xffffff, { rough: 0.16, metal: 0.9 }));
  glass.vertexColors = true;
  rig.root.add(new THREE.Mesh(ctx.own(model.canopy), glass));
  ctx.scene.add(rig.root);

  // rest poses the animation offsets from
  const barrelHome = part[PART.barrel].position.z;
  const rocketHome = part[PART.rocketR].position.z;
  const hingeR = { elevon: new THREE.Vector3(...model.hinge.elevon), flap: new THREE.Vector3(...model.hinge.flap), rudder: new THREE.Vector3(...model.hinge.rudder) };
  const hingeL = { elevon: hingeR.elevon.clone(), flap: hingeR.flap.clone(), rudder: hingeR.rudder.clone() };
  hingeL.elevon.x *= -1; hingeL.flap.x *= -1; hingeL.rudder.x *= -1;

  // the little that is remembered between frames (all of it re-derived or eased from the world)
  let spin = 0;
  let sinceShot = 99;
  let plume = 1;
  let pitchStick = 0, rollStick = 0;
  let seatR = 1, seatL = 1;
  let fresh = true;

  return {
    name: "ship",

    event(ev) {
      if (ev.kind === "artyLaunch") sinceShot = 0;
    },

    reset() { fresh = true; },

    frame(view) {
      const { w, T } = view;
      const p = ctx.pose;
      const dt = view.fxDt;
      const t = view.simTime;
      const guns = w.weapons;

      rig.root.visible = p.alive;
      rig.root.position.set(p.x, p.y, 0);
      rig.root.rotation.set(p.pitch, -p.yaw, p.roll, "YXZ");

      // ── gatling: spin with the spool, glow with the heat ──
      spin = (spin + guns.gatlingSpool * (T.gatlingFireRate / 6) * TAU * dt) % TAU;
      part[PART.gatling].rotation.z = -spin;
      const heat = guns.heat;
      const overheat = guns.overheated ? 0.75 + 0.25 * Math.sin(t * 22) : 1;
      setLight(emit[LIGHT.heat], heat < 0.5 ? 0xb01a06 : 0xff3a14, Math.pow(heat, 1.7) * 3.4 * overheat);

      // ── artillery: recoil, hot vents, reload lamps ──
      const reloading = guns.artilleryReload > 0;
      sinceShot = reloading ? T.artilleryReloadTime - guns.artilleryReload : sinceShot + dt;
      const slam = sinceShot < 0.03 ? sinceShot / 0.03 : Math.pow(1 - smooth(0.03, 0.75, sinceShot), 2);
      part[PART.barrel].position.z = barrelHome + BARREL_TRAVEL * slam;
      const vent = Math.exp(-sinceShot * 1.5);
      setLight(light[LIGHT.breech], PAL.shell, vent * 7 * (0.85 + 0.15 * flicker(t, 31, 2)));
      const rammed = reloading ? 1 - guns.artilleryReload / Math.max(0.01, T.artilleryReloadTime) : 1;
      for (let i = 0; i < RELOAD_LAMPS; i++) {
        const fill = Math.min(1, Math.max(0, rammed * RELOAD_LAMPS - i));
        if (!reloading) setLight(light[LIGHT.reload + i], PAL.engine, 1.5);
        else setLight(light[LIGHT.reload + i], PAL.shell, fill >= 1 ? 2.2 : fill * (1.2 + 1.2 * Math.sin(t * 20) ** 2));
      }

      // ── rockets: a round on each rail while loaded; the lamp says ready / locked ──
      const right = guns.rockets >= 2 || (guns.rockets === 1 && guns.rocketSide > 0);
      const left = guns.rockets >= 2 || (guns.rockets === 1 && guns.rocketSide < 0);
      const next = guns.rocketRegen / Math.max(0.01, T.rocketRegenTime);
      // a spent rail vanishes at once (the rocket is in flight); a new round slides on
      seatR = right ? (fresh ? 1 : damp(seatR, 1, 9, dt)) : 0;
      seatL = left ? (fresh ? 1 : damp(seatL, 1, 9, dt)) : 0;
      part[PART.rocketR].scale.setScalar(seatR > 0.001 ? 1 : 0);
      part[PART.rocketL].scale.setScalar(seatL > 0.001 ? 1 : 0);
      part[PART.rocketR].position.z = rocketHome + (1 - seatR) * 1.1;
      part[PART.rocketL].position.z = rocketHome + (1 - seatL) * 1.1;
      const locked = w.lock.locked;
      const lamp = (loaded: boolean, out: THREE.Color) => {
        if (loaded && locked) setLight(out, 0xff2a1e, 6 + 2 * Math.sin(t * 26));
        else if (loaded) setLight(out, PAL.shell, 1.8);
        else setLight(out, PAL.shell, 0.5 * next * (0.5 + 0.5 * Math.sin(t * 5)));
      };
      lamp(right, light[LIGHT.podR]);
      lamp(left, light[LIGHT.podL]);

      // ── engines: short cyan at cruise, long white-cyan at boost, guttering on the brake ──
      const boost = Math.max(0, p.thrust), brake = Math.max(0, -p.thrust);
      const want = p.thrust >= 0 ? lerp(1.15, 4.6, boost) : lerp(1.15, 0.28, brake);
      plume = fresh ? want : damp(plume, want, 11, dt);
      const gutter = 1 - brake * 0.55 * flicker(t, 23, 0.4);
      for (const side of [0, 1]) {
        const f = part[side ? PART.flameL : PART.flameR];
        const live = 0.9 + 0.2 * flicker(t, 47, side * 3.1);
        f.scale.set(1 + boost * 0.18, 1 + boost * 0.18, plume * live * gutter);
      }
      const hot = smooth(0, 1, boost);
      light[LIGHT.flame].setHex(PAL.engine).lerp(tmp.setHex(PAL.engineHot), hot * 0.7).multiplyScalar((1.5 + boost * 2.2) * gutter * (1 - brake * 0.5));
      setLight(light[LIGHT.flameCore], PAL.engineHot, (2.4 + boost * 4.5) * gutter * (1 - brake * 0.6));
      light[LIGHT.engine].setHex(PAL.engine).lerp(tmp.setHex(PAL.engineHot), 0.35 + hot * 0.5).multiplyScalar((4.5 + boost * 5) * (1 - brake * 0.65));
      setLight(emit[LIGHT.engine], PAL.engine, (0.5 + boost * 1.2) * (1 - brake * 0.6));

      // ── retros: flare on the brake ──
      const flare = brake * (0.8 + 0.4 * flicker(t, 39, 1.2));
      part[PART.retroR].scale.set(1, 1, Math.max(0.001, flare * 1.7));
      part[PART.retroL].scale.set(1, 1, Math.max(0.001, flare * 1.7 * (0.9 + 0.2 * flicker(t, 41, 5))));
      setLight(light[LIGHT.retro], PAL.retro, brake * 7);

      // ── control surfaces follow the stick ──
      const alive = w.ship.alive ? 1 : 0;
      const pull = -(T.invertY ? -view.input.moveY : view.input.moveY) * alive; // + = nose up
      const bank = view.input.moveX * alive; // + = roll right
      pitchStick = fresh ? pull : damp(pitchStick, pull, 16, dt);
      rollStick = fresh ? bank : damp(rollStick, bank, 16, dt);
      part[PART.elevonR].quaternion.setFromAxisAngle(hingeR.elevon, SURFACE.elevon * (pitchStick * 0.6 + rollStick));
      part[PART.elevonL].quaternion.setFromAxisAngle(hingeL.elevon, -SURFACE.elevon * (pitchStick * 0.6 - rollStick));
      part[PART.flapR].quaternion.setFromAxisAngle(hingeR.flap, SURFACE.flap * pitchStick);
      part[PART.flapL].quaternion.setFromAxisAngle(hingeL.flap, -SURFACE.flap * pitchStick);
      part[PART.rudderR].quaternion.setFromAxisAngle(hingeR.rudder, SURFACE.rudder * rollStick);
      part[PART.rudderL].quaternion.setFromAxisAngle(hingeL.rudder, SURFACE.rudder * rollStick);

      // ── beacon: a slow double blink under the belly ──
      const beat = t % 1.6;
      setLight(light[LIGHT.beacon], PAL.accent, beat < 0.06 || (beat > 0.18 && beat < 0.24) ? 6 : 0);

      fresh = false;
    },
  };
}

/** Full-stick deflection of each control surface, radians. */
const SURFACE = { elevon: 0.42, flap: 0.34, rudder: 0.36 };

const tmp = new THREE.Color();
