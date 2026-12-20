// step.ts — one fixed 120 Hz tick. Deterministic: reads only the world, the
// packed input and tuning. Scene changes happen here, so a replay crosses them
// exactly as they happened.

import { type Packed, NEUTRAL, BTN, has, mx, my, boost, brake } from "../core/input.ts";
import { T, DT } from "./tuning.ts";
import { type World, type SceneId, newShip, newCam, newWorld } from "./world.ts";

const TAU = Math.PI * 2;

export function step(w: World, p: Packed) {
  w.tick++;
  w.sceneTick++;
  const s = w.ship, c = w.cam;
  s.px = s.x; s.py = s.y; s.proll = s.roll; s.ppitch = s.pitch;
  c.px = c.x; c.py = c.y; c.pz = c.z; c.pfov = c.fov;
  w.pdist = w.dist;

  switch (w.scene) {
    case "title":
      if (has(p, BTN.start)) enter(w, "warpout");
      break;
    case "warpout":
      if (w.sceneTick >= T.warpOutTicks) enter(w, "training");
      break;
    case "training":
      flight(w, p);
      chaseCam(w);
      if (has(p, BTN.back)) enter(w, "warpin");
      break;
    case "warpin":
      if (w.sceneTick >= T.warpInTicks) enter(w, "title");
      break;
  }
}

export function enter(w: World, scene: SceneId) {
  const s = w.ship;
  if (scene === "warpout") w.from.titleT = w.sceneTick / 120;
  if (scene === "warpin") Object.assign(w.from, { x: s.x, y: s.y, roll: s.roll, pitch: s.pitch, speed: w.speed });
  if (scene === "training") {
    w.ship = newShip();
    w.cam = newCam();
    w.speed = T.cruiseSpeed;
    w.dist = w.pdist = 0;
  }
  w.scene = scene;
  w.sceneTick = 0;
}

/** A world standing at frame `frame` of `scene` (for jumps and the frame tool). */
export function worldAt(scene: SceneId, frame: number): World {
  const w = newWorld("title");
  if (scene !== "title") enter(w, scene);
  for (let i = 0; i < frame; i++) {
    step(w, NEUTRAL);
    if (w.scene !== scene) break; // ran off the end of the scene
  }
  return w;
}

// ── flight: the seed's model, unchanged in feel ─────────────────────────────

function flight(w: World, p: Packed) {
  const s = w.ship;
  const dt = DT;
  let target = T.cruiseSpeed;
  if (boost(p) > 0) target = T.cruiseSpeed + (T.boostSpeed - T.cruiseSpeed) * boost(p);
  else if (brake(p) > 0) target = T.cruiseSpeed + (T.brakeSpeed - T.cruiseSpeed) * brake(p);
  const ds = target - w.speed;
  w.speed += Math.sign(ds) * Math.min(Math.abs(ds), T.throttleAccel * dt);
  w.dist += w.speed * dt;

  s.vx += mx(p) * T.lateralAccel * dt;
  s.vy += -my(p) * T.lateralAccel * dt;
  const damp = Math.exp(-T.lateralDamping * dt);
  s.vx *= damp;
  s.vy *= damp;
  const sp = Math.hypot(s.vx, s.vy);
  if (sp > T.lateralMaxSpeed) {
    s.vx *= T.lateralMaxSpeed / sp;
    s.vy *= T.lateralMaxSpeed / sp;
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  softBox(s, "x", "vx", T.boxHalfWidth);
  softBox(s, "y", "vy", T.boxHalfHeight);

  const targetRoll = -(s.vx / T.lateralMaxSpeed) * T.bankMaxRoll;
  const targetPitch = (s.vy / T.lateralMaxSpeed) * T.pitchFromInput;
  const rl = 1 - Math.exp(-T.bankResponse * dt);
  if (!s.rolling) s.roll += (targetRoll - s.roll) * rl;
  s.pitch += (targetPitch - s.pitch) * rl;

  if (s.rollCd > 0) s.rollCd -= dt;
  if (!s.rolling && s.rollCd <= 0) {
    if (has(p, BTN.rollL)) { s.rolling = true; s.rollT = 0; s.rollDir = -1; }
    else if (has(p, BTN.rollR)) { s.rolling = true; s.rollT = 0; s.rollDir = 1; }
  }
  if (s.rolling) {
    s.rollT += dt / T.rollDuration;
    if (s.rollT >= 1) {
      s.rolling = false;
      s.rollT = 0;
      s.rollCd = T.rollCooldown;
      s.roll = Math.atan2(Math.sin(s.roll), Math.cos(s.roll)); // don't unwind the spin
    } else s.roll = s.rollDir * s.rollT * TAU;
  }
}

function softBox(s: World["ship"], a: "x" | "y", v: "vx" | "vy", half: number) {
  const pos = s[a];
  if (Math.abs(pos) <= half) return;
  const over = Math.abs(pos) - half;
  const sign = Math.sign(pos);
  const k = (1 / T.edgeSoftness) * 40;
  s[v] -= sign * over * k * DT;
  s[v] *= Math.exp(-8 * DT);
  const hard = half * (1 + T.edgeSoftness * 0.5);
  if (Math.abs(s[a]) > hard) { s[a] = sign * hard; s[v] = 0; }
}

function chaseCam(w: World) {
  const s = w.ship, c = w.cam;
  const k = 1 - Math.exp(-T.camLerp * DT);
  c.x += (-s.x * T.camLateralLead - c.x) * k;
  c.y += (T.camHeight + s.y * 0.15 - c.y) * k;
  c.z += (T.camDistance - c.z) * k;
  const boostF = Math.max(0, Math.min(1, (w.speed - T.cruiseSpeed) / (T.boostSpeed - T.cruiseSpeed)));
  const fk = 1 - Math.exp(-T.fovResponse * DT);
  c.fov += (T.fovBase + boostF * T.fovBoostKick - c.fov) * fk;
}
