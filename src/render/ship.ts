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
//   shield      a shell of light flashes around the hull when it takes a hit
//               (models/shield.ts), and the hull blinks while ship.invuln lasts —
//               its plumes and a ghost of the shell stay, so you never lose it
//   loss        gone while it is down (the explosion is the effects' business);
//               put back on the range, it condenses out of the shell again
//
// Draw calls: hull, lights, plumes, canopy (+ the shell while it is lit).
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { Layer, RenderCtx } from "./layer.ts";
import { damp, lerp } from "./layer.ts";
import { hullMat } from "./materials.ts";
import { PAL } from "../palette.ts";
import { buildFighter, PART, LIGHT, LIGHT_COUNT, RELOAD_LAMPS, BARREL_TRAVEL } from "./models/fighter.ts";
import { createRig } from "./models/rig.ts";
import { createLights, liveGlow, liveHull, setLight } from "./models/live.ts";
import { createShield } from "./models/shield.ts";
import { flicker, popIn, smooth } from "./models/motion.ts";

const TAU = Math.PI * 2;

/** Full-stick deflection of each control surface, radians (scaled by T.surfaceThrow). */
const SURFACE = { elevon: 0.42, flap: 0.34, rudder: 0.36 };
/** Plume length, in nozzle lengths: on the brake, at cruise, at full boost (scaled by T.flameLength). */
const PLUME = { brake: 0.28, cruise: 1.15, boost: 4.6 };
/** How fast the engines' colour and the retros follow the throttle (1/s): a twentieth of a second, so nothing pops. */
const THROTTLE_EASE = 22;
/** How fast the flash of a hit dies away (1/s), and the seconds its ripple takes from nose to tail. */
const HIT_FADE = 6.5;
const RIPPLE = 0.26;
/** Seconds the ship takes to condense out of its shell when it is put back on the range. */
const MATERIALISE = 0.5;
/** The share of every mercy blink that the hull spends dark, and the seconds a fresh hit holds the blink off. */
const BLINK_DARK = 0.4;
const BLINK_HOLD = 0.1;

const tmp = new THREE.Color();

/** A rocket rail's status lamp: solid red on a lock, amber when loaded, a slow pulse that fills while the next round is made. */
function railLamp(out: THREE.Color, loaded: boolean, locked: boolean, next: number, t: number): void {
  if (loaded && locked) setLight(out, 0xff2a1e, 6 + 2 * Math.sin(t * 26));
  else if (loaded) setLight(out, PAL.shell, 1.8);
  else setLight(out, PAL.shell, 0.5 * next * (0.5 + 0.5 * Math.sin(t * 5)));
}

export function createShip(ctx: RenderCtx): Layer {
  const model = buildFighter();
  const rig = createRig(ctx, model.pivots);
  const part = rig.parts;

  const emit = createLights(LIGHT_COUNT); // what the lit hull adds, per channel
  const light = createLights(LIGHT_COUNT); // what the glow meshes show, per channel
  const wash = new THREE.Color(0, 0, 0);
  light[LIGHT.steady].setRGB(1, 1, 1);

  const hull = rig.skin(ctx.own(model.hull), ctx.own(liveHull(emit, wash)));
  const lamps = rig.skin(ctx.own(model.glow), ctx.own(liveGlow(light)));
  rig.skin(ctx.own(model.flame), ctx.own(liveGlow(light, { additive: true, fog: false })));
  const glass = ctx.own(hullMat(0xffffff, { rough: 0.16, metal: 0.9 }));
  glass.vertexColors = true;
  const canopy = new THREE.Mesh(ctx.own(model.canopy), glass);
  rig.root.add(canopy);

  // the airframe and its shield share the pose; only the airframe grows when the ship condenses
  const shield = createShield(ctx);
  const shellTint = new THREE.Color();
  const body = new THREE.Group();
  body.add(rig.root, shield.mesh);
  ctx.scene.add(body);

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
  let throttle = 0;
  let pitchStick = 0, rollStick = 0;
  let seatR = 1, seatL = 1;
  let sinceHit = 99, hitPower = 0;
  let sinceBack = 99;
  let fresh = true;

  return {
    name: "ship",

    event(ev, _w, T) {
      if (ev.kind === "artyLaunch") sinceShot = 0;
      else if (ev.kind === "playerHit") {
        // a graze lights the shell; a ram or the lance lights it white
        sinceHit = 0;
        hitPower = 0.55 + 0.45 * Math.min(1, ev.damage / Math.max(1, T.ramDamage));
      } else if (ev.kind === "playerRespawn") {
        sinceBack = 0;
        plume = 0; // the engines relight
      }
    },

    reset() {
      fresh = true;
      sinceShot = sinceHit = sinceBack = 99;
    },

    frame(view) {
      const { w, T } = view;
      const p = ctx.pose;
      const dt = view.fxDt;
      const t = view.simTime;
      const guns = w.weapons;

      body.visible = p.alive;
      body.position.set(p.x, p.y, 0);
      body.rotation.set(p.pitch, -p.yaw, p.roll, "YXZ");

      // ── gatling: spin with the spool, glow with the heat ──
      spin = (spin + guns.gatlingSpool * (T.gatlingFireRate / 6) * TAU * dt) % TAU;
      part[PART.gatling].rotation.z = -spin;
      const heat = guns.heat;
      const overheat = guns.overheated ? 0.75 + 0.25 * Math.sin(t * 22) : 1;
      emit[LIGHT.heat].setHex(0xb01a06).lerp(tmp.setHex(0xff3a14), smooth(0.3, 0.8, heat)).multiplyScalar(Math.pow(heat, 1.7) * 3.4 * overheat);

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
      railLamp(light[LIGHT.podR], right, w.lock.locked, next, t);
      railLamp(light[LIGHT.podL], left, w.lock.locked, next, t);

      // ── engines: short cyan at cruise, long white-cyan at boost, guttering on the brake ──
      // the throttle hand is quick, not instant: colour and retros swell and die over a few frames
      throttle = fresh ? p.thrust : damp(throttle, p.thrust, THROTTLE_EASE, dt);
      const boost = Math.max(0, throttle), brake = Math.max(0, -throttle);
      const want = (p.thrust >= 0 ? lerp(PLUME.cruise, PLUME.boost, p.thrust) : lerp(PLUME.cruise, PLUME.brake, -p.thrust)) * T.flameLength;
      plume = fresh ? want : damp(plume, want, 11, dt);
      const gutter = 1 - brake * 0.55 * flicker(t, 23, 0.4);
      for (let side = 0; side < 2; side++) {
        const f = part[side ? PART.flameL : PART.flameR];
        const live = 0.9 + 0.2 * flicker(t, 47, side * 3.1);
        f.scale.set(1 + boost * 0.18, 1 + boost * 0.18, Math.max(0.001, plume * live * gutter));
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
      const throw_ = T.surfaceThrow;
      // as on any aircraft: trailing edges rise to lift the nose, the wing that is to drop
      // raises its elevon, and the rudders swing into the turn
      part[PART.elevonR].quaternion.setFromAxisAngle(hingeR.elevon, -throw_ * SURFACE.elevon * (pitchStick * 0.6 + rollStick));
      part[PART.elevonL].quaternion.setFromAxisAngle(hingeL.elevon, throw_ * SURFACE.elevon * (pitchStick * 0.6 - rollStick));
      part[PART.flapR].quaternion.setFromAxisAngle(hingeR.flap, -throw_ * SURFACE.flap * pitchStick);
      part[PART.flapL].quaternion.setFromAxisAngle(hingeL.flap, throw_ * SURFACE.flap * pitchStick);
      part[PART.rudderR].quaternion.setFromAxisAngle(hingeR.rudder, throw_ * SURFACE.rudder * rollStick);
      part[PART.rudderL].quaternion.setFromAxisAngle(hingeL.rudder, throw_ * SURFACE.rudder * rollStick);

      // ── beacon: a slow double blink under the belly ──
      const beat = t % 1.6;
      setLight(light[LIGHT.beacon], PAL.accent, beat < 0.06 || (beat > 0.18 && beat < 0.24) ? 6 : 0);

      // ── shield: the flash of a hit, the blink of the mercy frames, the return to the range ──
      sinceHit += dt;
      sinceBack += dt;
      const arrive = smooth(0, MATERIALISE, sinceBack); // 0 → 1 as the ship condenses out of its shell
      const forming = 1 - arrive;
      const struck = hitPower * Math.exp(-sinceHit * HIT_FADE);
      const mercy = w.ship.alive && w.ship.invuln > 0;
      // the blink counts down with the mercy frames: its last dark beat ends exactly as they do
      const dark = mercy && forming <= 0 && sinceHit > BLINK_HOLD && T.mercyBlink > 0 && (w.ship.invuln * T.mercyBlink) % 1 < BLINK_DARK;
      hull.visible = lamps.visible = canopy.visible = !dark;
      rig.root.scale.setScalar(Math.max(0.001, popIn(arrive)));
      // a shell that is nearly spent burns amber instead of cyan
      const spent = smooth(0.4, 0.1, w.ship.shield / Math.max(1, T.shieldMax));
      shellTint.setHex(PAL.shield).lerp(tmp.setHex(PAL.retro), spent * 0.8);
      wash.copy(shellTint).multiplyScalar((struck * 0.55 + forming * forming * 2.2) * T.shieldFlash);
      const front = forming > 0 ? lerp(-1.25, 1.25, sinceBack / MATERIALISE) : lerp(-1.25, 1.5, Math.min(1, sinceHit / RIPPLE));
      const ghost = mercy ? (dark ? 0.5 : 0.12) * (0.8 + 0.2 * flicker(t, 37, 4.2)) : 0;
      shield.set((struck + forming * 1.1) * T.shieldFlash, ghost * T.shieldFlash, front, 1 + forming * forming * 0.3 + struck * 0.03, shellTint);

      fresh = false;
    },
  };
}
