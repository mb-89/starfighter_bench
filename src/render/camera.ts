// ─────────────────────────────────────────────────────────────────────────────
// camera.ts — the chase camera: half of how the ship feels.
//
// Four jobs, kept apart so each can be tuned without disturbing the others:
//   FRAMING  behind and above the ship, trailing it on a critically damped
//            spring, holding back a share of its offset so the fighter slides
//            across the frame (parallax), turning toward where the nose points,
//            leaning with the bank. The lens is aimed at the nose line a little
//            way ahead: the ship sits low in the frame and the point the guns
//            converge on stays near the middle, wherever the ship is in its box.
//   SPEED    boost opens the lens and lets the ship pull away; brake pinches it
//            and creeps in.
//   IMPACT   shake (trauma² of smooth noise, mostly rotation), recoil (a spring
//            that bounces home) and FOV punch. Fired through CameraRig by the
//            choreography (events.ts) — the camera never reacts to a combat event
//            on its own, so nothing is shaken twice.
//   STAGING  a short fly-in when a sortie starts, a hold on the wreck, a wider and
//            lower frame while the frigate is out, a push-in through the kill-cam.
//            All read from the world (the sortie clock, ship.alive, world.boss,
//            world.slowmo), so a rebuilt renderer lands on the same frame.
//
// What is smoothed is the ship's motion, not the camera's numbers: every tuning
// value is applied on the way out, so a slider moves the picture at once, even
// while paused. Everything advances on view.fxDt — at fxDt = 0 nothing drifts.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { CameraRig, Layer, RenderCtx } from "./layer.ts";
import { lerp } from "./layer.ts";
import { chase, ease, impulse, rebound, smoothNoise, sprung } from "./stage/motion.ts";

/** The box is wider than it is tall, and so is the screen: the camera gives up less height than width. */
const VERTICAL_LEAD = 0.55;
const LEAN_RATE = 12; // how quickly the horizon follows a change of bank (1/s)
const FOV_SURGE = 0.035; // the lens leads the throttle a touch: the shove you feel as boost bites

// shake at full trauma
const SHAKE_RATE = 17; // noise beats per second
const SHAKE_TURN = 0.024; // yaw / pitch, radians
const SHAKE_ROLL = 0.045;
const SHAKE_SLIDE = 0.22; // world units: a little, so near things judder against far ones
const TRAUMA_FADE = 1.25; // trauma lost per second

// recoil and punch
const RECOIL_RATE = 26; // spring frequency, rad/s: peaks about 45 ms after the shot
const RECOIL_DAMPING = 0.42; // one visible rebound
const RECOIL_PITCH = 0.012; // the muzzle climbs as the camera is thrown up (rad per world unit)
const PUNCH_RATE = 13; // FOV pop: peaks in ~75 ms, gone in half a second

// staging: each is the change at full weight
const INTRO = { time: 2.3, orbit: -1.1, distance: 0.5, height: 0.24, fov: -18, roll: 0.14 };
const WRECK = { slow: 0.7, orbit: 0.3, push: 3.2, hold: 0.7, fov: -6, roll: 0.06 };
const FRIGATE = { back: 5, tilt: 0.045, fov: -4 };
const KILLCAM = { push: 2.4, orbit: -0.08, fov: -5, roll: 0.07 };

export function createCameraRig(ctx: RenderCtx): Layer & CameraRig {
  const cam = ctx.camera;
  const euler = new THREE.Euler(0, 0, 0, "YXZ");

  // the ship as the camera perceives it: a beat behind
  const followX = sprung(), followY = sprung();
  const aimYaw = sprung(), aimPitch = sprung();
  const lean = sprung();
  const throttle = sprung(); // −1 brake … +1 boost, as the lens feels it
  const dolly = sprung(); // the same, slower: the camera body catching up
  // staging weights, 0..1
  const wreck = sprung(), frigate = sprung(), killcam = sprung();
  // impact
  const kickBack = sprung(), kickUp = sprung(), kickRoll = sprung(), fovPop = sprung();
  let trauma = 0;
  let shakeClock = 0;
  let snap = true; // first frame, or a new world: start settled instead of gliding in from nowhere

  return {
    name: "camera",

    shake(amount) {
      if (amount > 0) trauma = Math.min(1, trauma + amount);
    },

    kick(back, up = 0, roll = 0) {
      kickBack.v += impulse(back, RECOIL_RATE, RECOIL_DAMPING);
      kickUp.v += impulse(up, RECOIL_RATE, RECOIL_DAMPING);
      kickRoll.v += impulse(roll, RECOIL_RATE, RECOIL_DAMPING);
    },

    punch(fovDeg) {
      fovPop.v += fovDeg * PUNCH_RATE * Math.E; // a chase() spring thrown at this speed peaks at fovDeg
    },

    reset() {
      snap = true;
    },

    frame(view) {
      const { T, w } = view;
      const dt = view.fxDt;
      const p = ctx.pose;
      const ship = w.ship;
      const slow = w.slowmo > 0;

      if (snap) {
        snap = false;
        followX.x = p.x; followY.x = p.y;
        aimYaw.x = p.yaw; aimPitch.x = p.pitch;
        lean.x = ship.bank;
        throttle.x = dolly.x = p.thrust;
        wreck.x = ship.alive ? 0 : 1;
        frigate.x = w.boss ? 1 : 0;
        killcam.x = slow ? 1 : 0;
        followX.v = followY.v = aimYaw.v = aimPitch.v = lean.v = throttle.v = dolly.v = 0;
        wreck.v = frigate.v = killcam.v = 0;
        kickBack.x = kickBack.v = kickUp.x = kickUp.v = kickRoll.x = kickRoll.v = fovPop.x = fovPop.v = 0;
        trauma = 0;
      }

      // ── perceive ──
      const follow = 2 * T.camLerp * (1 - WRECK.slow * wreck.x); // lingers on a wreck, glides back to the respawn
      chase(followX, p.x, follow, dt);
      chase(followY, p.y, follow, dt);
      chase(aimYaw, p.yaw, follow, dt);
      chase(aimPitch, p.pitch, follow, dt);
      chase(lean, ship.bank, LEAN_RATE, dt); // the bank, not the roll: a barrel roll must not spin the horizon
      chase(throttle, p.thrust, 2 * T.fovResponse, dt);
      chase(dolly, p.thrust, T.fovResponse, dt);
      chase(wreck, ship.alive ? 0 : 1, ship.alive ? 1.8 : 4, dt);
      chase(frigate, w.boss ? 1 : 0, 1.5, dt);
      chase(killcam, slow ? 1 : 0, slow ? 8 : 2.5, dt);
      rebound(kickBack, RECOIL_RATE, RECOIL_DAMPING, dt);
      rebound(kickUp, RECOIL_RATE, RECOIL_DAMPING, dt);
      rebound(kickRoll, RECOIL_RATE, RECOIL_DAMPING, dt);
      chase(fovPop, 0, PUNCH_RATE, dt);
      trauma = Math.max(0, trauma - TRAUMA_FADE * dt);
      shakeClock += SHAKE_RATE * dt;

      const flying = w.mission.mode === "sortie" || w.mission.mode === "endless";
      const intro = flying ? 1 - ease(view.simTime / INTRO.time) : 0;
      const boost = Math.max(0, throttle.x), brake = Math.max(0, -throttle.x);
      const rattle = trauma * trauma * T.camShake;

      // ── where the camera stands: on an arc around a point that trails the ship ──
      const pivotX = followX.x * (1 - T.camLateralLead);
      const pivotY = followY.x * (1 - T.camLateralLead * VERTICAL_LEAD);
      const distance =
        lerp(T.camDistance, T.camDistance * INTRO.distance, intro) +
        T.camBoostDolly * Math.max(0, dolly.x) - T.camBrakeDolly * Math.max(0, -dolly.x) +
        FRIGATE.back * frigate.x - KILLCAM.push * killcam.x - WRECK.push * wreck.x;
      const height = lerp(T.camHeight, T.camHeight * INTRO.height, intro);
      const orbit = INTRO.orbit * intro + WRECK.orbit * wreck.x + KILLCAM.orbit * killcam.x;
      cam.position.set(
        pivotX + Math.sin(orbit) * distance + SHAKE_SLIDE * rattle * smoothNoise(shakeClock, 3),
        pivotY + height + SHAKE_SLIDE * rattle * smoothNoise(shakeClock, 4),
        Math.cos(orbit) * distance,
      );

      // ── where it looks: down the rail at the nose line, turned toward the aim ──
      const aimLook = T.camAimLook * (1 - intro);
      const ahead = T.camLookAhead * (1 - intro) * (1 - WRECK.hold * wreck.x);
      euler.set(
        -Math.atan2(height, distance + ahead) + aimPitch.x * aimLook + FRIGATE.tilt * frigate.x +
          RECOIL_PITCH * kickUp.x * T.camRecoil + SHAKE_TURN * rattle * smoothNoise(shakeClock, 1),
        orbit - aimYaw.x * aimLook + SHAKE_TURN * rattle * smoothNoise(shakeClock, 0),
        lean.x * T.camRollFollow + INTRO.roll * intro + WRECK.roll * wreck.x + KILLCAM.roll * killcam.x +
          kickRoll.x * T.camRecoil + SHAKE_ROLL * rattle * smoothNoise(shakeClock, 2),
        "YXZ",
      );
      cam.quaternion.setFromEuler(euler);
      cam.translateZ(kickBack.x * T.camRecoil); // recoil is felt along the lens, whichever way it points
      cam.translateY(kickUp.x * T.camRecoil);

      // ── the lens ──
      const fov =
        T.fovBase + T.fovBoostKick * boost - T.fovBrakePinch * brake +
        FOV_SURGE * throttle.v * 0.5 * (T.fovBoostKick + T.fovBrakePinch) +
        fovPop.x + INTRO.fov * intro + WRECK.fov * wreck.x + FRIGATE.fov * frigate.x + KILLCAM.fov * killcam.x;
      const clamped = Math.min(140, Math.max(20, fov));
      if (Math.abs(cam.fov - clamped) > 0.005) {
        cam.fov = clamped;
        cam.updateProjectionMatrix();
      }
      cam.updateMatrixWorld();
    },
  };
}
