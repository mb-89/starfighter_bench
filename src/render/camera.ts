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
//   STAGING  a short fly-in when a sortie starts, a hold on the wreck (let go in
//            time to be back on station when the ship returns), a long lens from
//            well back while the frigate is out (so it looms over the ship
//            instead of matching it), a push-in through the kill-cam. All read
//            from the world (the sortie clock, ship.alive and its respawn
//            countdown, world.boss, world.slowmo), so a rebuilt renderer — or a
//            step along the flight tape — lands on the frame a camera that never
//            blinked would show.
//
// What is smoothed is the ship's motion, not the camera's numbers: every tuning
// value is applied on the way out, so a slider moves the picture at once, even
// while paused. Everything advances on view.fxDt — at fxDt = 0 nothing drifts.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from "three";
import type { CameraRig, Layer, RenderCtx } from "./layer.ts";
import { lerp } from "./layer.ts";
import { arrived, chase, ease, impulse, rebound, smoothNoise, sprung } from "./stage/motion.ts";

/** The box is wider than it is tall, and so is the screen: the camera gives up less height than width. */
const VERTICAL_LEAD = 0.55;
const LEAN_RATE = 12; // how quickly the horizon follows a change of bank (1/s)
const FOV_SURGE = 0.035; // the lens leads the throttle a touch: the shove you feel as boost bites
/** Starting without a past, the most the nose is taken to have got ahead of the camera (rad). */
const SNAP_AIM_LAG = 0.1;

// shake at full trauma (a hit worth 0.5 moves the picture a quarter of this)
const SHAKE_RATE = 17; // noise beats per second
const SHAKE_TURN = 0.036; // yaw / pitch, radians: about 3 % of the frame
const SHAKE_ROLL = 0.06;
const SHAKE_SLIDE = 0.32; // world units: a little, so near things judder against far ones
const TRAUMA_FADE = 1.25; // trauma lost per second

// recoil and punch
const RECOIL_RATE = 26; // spring frequency, rad/s: peaks about 45 ms after the shot
const RECOIL_DAMPING = 0.42; // one visible rebound
const RECOIL_PITCH = 0.04; // the muzzle climbs as the camera is thrown up (rad per world unit): the sky jolts too
const PUNCH_RATE = 13; // FOV pop: peaks in ~75 ms, gone in half a second

// staging: `rate` / `release` are how fast a move is taken up and let go (1/s), the rest is the change at full weight
const INTRO = { time: 2.3, orbit: -1.1, distance: 0.5, height: 0.24, fov: -18, roll: 0.14 };
// `home`: the hold ends this long (s) before the ship is back, so the camera has returned to meet it
const WRECK = { rate: 4, release: 1.8, home: 0.8, slow: 0.7, orbit: 0.3, push: 3.2, hold: 0.7, fov: -6, roll: 0.06 };
// The frigate is 92 across but parks 150 away, where a wide lens makes it no bigger than the fighter.
// So: a long lens from well back and a little higher — the ship keeps its size, what is behind it grows.
const FRIGATE = { rate: 1.5, back: 16, rise: 2, tilt: 0.045, fov: -24 };
const KILLCAM = { rate: 8, release: 2.5, push: 2.4, orbit: -0.08, fov: -5, roll: 0.07 };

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
      // A wreck is held until a little before the ship comes back — in the middle of its box, nose
      // level — and then let go: the camera is already there when the ship appears, still easing out.
      const leave = Math.min(WRECK.home, 0.4 * T.respawnTime);
      const held = !ship.alive && ship.respawnT > leave;
      const there = ship.alive || held ? 1 : 0; // 0: on the way home ahead of the ship

      if (snap) {
        // No memory of the frames before this one (a new renderer, a new sortie, a step along the
        // flight tape): take up what a camera that had been following all along would be doing, as
        // far as the world tells — how far into each staging move, how far behind a moving ship.
        snap = false;
        wreck.x = ship.alive ? 0
          : held ? arrived(T.respawnTime - ship.respawnT, WRECK.rate)
          : 1 - arrived(leave - ship.respawnT, WRECK.release);
        frigate.x = !w.boss ? 0 : w.boss.state === "arriving" ? arrived(w.boss.stateT, FRIGATE.rate) : 1;
        killcam.x = slow ? arrived(T.killcamTime - w.slowmo, KILLCAM.rate) : 0;
        wreck.v = frigate.v = killcam.v = 0;

        const lag = 1 / Math.max(0.5, T.camLerp * (1 - WRECK.slow * wreck.x)); // a chase() spring trails by 2 / omega
        followX.x = p.x - p.vx * lag; followX.v = p.vx;
        followY.x = p.y - p.vy * lag; followY.v = p.vy;
        // the nose swings faster than the camera follows it, so how fast it is turning this instant says
        // less about the last eighth of a second: believe it only up to SNAP_AIM_LAG
        const yawRate = (ship.aim.x - ship.prevAim.x) * view.simHz, pitchRate = (ship.aim.y - ship.prevAim.y) * view.simHz;
        const yawBehind = Math.min(SNAP_AIM_LAG, Math.max(-SNAP_AIM_LAG, yawRate * lag));
        const pitchBehind = Math.min(SNAP_AIM_LAG, Math.max(-SNAP_AIM_LAG, pitchRate * lag));
        aimYaw.x = p.yaw - yawBehind; aimYaw.v = yawBehind / lag;
        aimPitch.x = p.pitch - pitchBehind; aimPitch.v = pitchBehind / lag;
        lean.x = ship.bank; lean.v = 0;
        if (!there) {
          const left = 1 - arrived(leave - ship.respawnT, 2 / lag); // of the way home from the wreck
          followX.x *= left; followY.x *= left; aimYaw.x *= left; aimPitch.x *= left; lean.x *= left;
          followX.v = followY.v = aimYaw.v = aimPitch.v = 0;
        }
        // the throttle as the lens has felt it so far is, near enough, how far the speed has got
        const pace = p.speed >= T.cruiseSpeed
          ? (p.speed - T.cruiseSpeed) / Math.max(1, T.boostSpeed - T.cruiseSpeed)
          : (p.speed - T.cruiseSpeed) / Math.max(1, T.cruiseSpeed - T.brakeSpeed);
        throttle.x = dolly.x = Math.min(1, Math.max(-1, pace));
        throttle.v = dolly.v = 0;

        kickBack.x = kickBack.v = kickUp.x = kickUp.v = kickRoll.x = kickRoll.v = fovPop.x = fovPop.v = 0;
        trauma = 0;
      }

      // ── perceive ──
      const follow = 2 * T.camLerp * (1 - WRECK.slow * wreck.x); // lingers on a wreck, glides back to station
      chase(followX, p.x * there, follow, dt);
      chase(followY, p.y * there, follow, dt);
      chase(aimYaw, p.yaw * there, follow, dt);
      chase(aimPitch, p.pitch * there, follow, dt);
      chase(lean, ship.bank * there, LEAN_RATE, dt); // the bank, not the roll: a barrel roll must not spin the horizon
      chase(throttle, p.thrust, 2 * T.fovResponse, dt);
      chase(dolly, p.thrust, T.fovResponse, dt);
      chase(wreck, held ? 1 : 0, held ? WRECK.rate : WRECK.release, dt);
      chase(frigate, w.boss ? 1 : 0, FRIGATE.rate, dt);
      chase(killcam, slow ? 1 : 0, slow ? KILLCAM.rate : KILLCAM.release, dt);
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

      // one staging move at a time: a wreck is held square in the frame, whatever else was going on
      const loom = frigate.x * (1 - wreck.x);
      const lead = T.camLateralLead * (1 - wreck.x);

      // ── where the camera stands: on an arc around a point that trails the ship ──
      const pivotX = followX.x * (1 - lead);
      const pivotY = followY.x * (1 - lead * VERTICAL_LEAD);
      const distance =
        lerp(T.camDistance, T.camDistance * INTRO.distance, intro) +
        T.camBoostDolly * Math.max(0, dolly.x) - T.camBrakeDolly * Math.max(0, -dolly.x) +
        FRIGATE.back * loom - KILLCAM.push * killcam.x - WRECK.push * wreck.x;
      const height = lerp(T.camHeight, T.camHeight * INTRO.height, intro) + FRIGATE.rise * loom;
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
        -Math.atan2(height, distance + ahead) + aimPitch.x * aimLook + FRIGATE.tilt * loom +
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
        fovPop.x + INTRO.fov * intro + WRECK.fov * wreck.x + FRIGATE.fov * loom + KILLCAM.fov * killcam.x;
      const clamped = Math.min(140, Math.max(20, fov));
      if (Math.abs(cam.fov - clamped) > 0.005) {
        cam.fov = clamped;
        cam.updateProjectionMatrix();
      }
      cam.updateMatrixWorld();
    },
  };
}
