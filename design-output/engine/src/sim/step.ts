// step.ts — one fixed 120 Hz tick. Deterministic: reads only the world, the
// packed input and tuning. Scene changes happen here, so a replay crosses them
// exactly as they happened.

import { type Packed, NEUTRAL, BTN, has, mx, my, boost, brake } from "../core/input.ts";
import { T, DT } from "./tuning.ts";
import { type World, type SceneId, newShip, newCam, newWorld } from "./world.ts";
import { sceneLength } from "../core/params.ts";
import { chaseRest, screenBox } from "./camera.ts";
import { picX } from "./mission/see.ts";
import { arrive } from "./mission/training.ts";
import { missionStep, newMission, newTraining, END, lost } from "./mission/index.ts";
import { approachStep, approachStart, approachSpeed, tearStep, noTear, outTimes, inTimes, foldStep, PLANET_R, WARP_VIS, WARP_ACCEL_TAU } from "./warp.ts";

const TAU = Math.PI * 2;

export function step(w: World, p: Packed) {
  w.tick++;
  w.sceneTick++;
  const s = w.ship, c = w.cam;
  s.px = s.x; s.py = s.y; s.proll = s.roll; s.ppitch = s.pitch;
  c.px = c.x; c.py = c.y; c.pz = c.z; c.pfov = c.fov;
  w.pdist = w.dist;
  w.pspin = w.spin;
  w.ap.pL = w.ap.L;
  const sceneT = (w.sceneTick - 1) / 120; // time at the start of this tick
  foldStep(w, sceneT, w.tear.seed);

  switch (w.scene) {
    case "title":
      if (has(p, BTN.start)) { if (has(p, BTN.training)) newTraining(w); else w.m = has(p, BTN.game) ? newMission(w.tick) : null; enter(w, "warpout"); }
      break;
    case "warpout":
      approachStep(w.ap, sceneT, DT, w.tear.seed);
      tearStep(w.tear, sceneT, DT, outTimes(w.tear.seed).openAt);
      w.dist += (T.cruiseSpeed + approachSpeed(w.ap)) * DT;
      if (w.m?.train) { // through the gate at full speed, and on: from there it flies as it always does (you have it in your hands little by little: m.auth)
        const drop = outTimes(w.tear.seed).drop;
        if (sceneT < drop) arrive(w, drop - sceneT); else { missionStep(w, [p[0], p[1], p[2], p[3], 0]); chaseCam(w); }
      } else if (w.m && sceneT >= outTimes(w.tear.seed).drop) missionStep(w, NEUTRAL, false); // they are already there
      if (w.sceneTick >= sceneLength("warpout", w.tear.seed)) enter(w, w.m ? "level" : "training");
      break;
    case "training":
      approachStep(w.ap, Infinity, DT); // still braking into orbit
      w.dist += approachSpeed(w.ap) * DT;
      flight(w, p);
      w.spin += w.speed * DT / PLANET_R;
      chaseCam(w);
      if (has(p, BTN.back)) enter(w, "warpin");
      break;
    case "level": {
      const m = w.m!;
      approachStep(w.ap, Infinity, DT);
      missionStep(w, p);
      w.dist = Math.max(0, w.dist + w.speed * DT);
      w.spin += w.speed * DT / PLANET_R;
      chaseCam(w);
      if (lost(m)) { w.ship = newShip(); w.cam = newCam(); w.speed = T.cruiseSpeed; enter(w, "title"); break; }
      if (m.mode === 4 && (m.mt > END.all * 120 || (m.mt > END.early * 120 && has(p, BTN.start)))) { w.ship = newShip(); w.cam = newCam(); w.speed = T.cruiseSpeed; enter(w, "title"); } // (here the next level will begin)
      else if (has(p, BTN.quit) || m.leave) enter(w, "warpin");
      break;
    }
    case "warpin":
      // leaving orbit: once folded up, speed grows exponentially; you fly on past the orbit point
      if (sceneT >= inTimes(w.tear.seed).go) w.speed = Math.min(WARP_VIS, w.speed * Math.exp(DT / WARP_ACCEL_TAU));
      w.dist += w.speed * DT;
      w.ap.L -= (w.speed - T.cruiseSpeed) / PLANET_R * DT;
      if (w.m?.train) { const m = w.m, V = (m.leave ? w.speed : 60 * Math.exp(-sceneT / 1.2)) * DT; m.pd = m.d; m.d += Math.cos(m.look) * V; s.x -= Math.sin(m.look) * V; m.t++; }
      else if (w.m) { w.m.pd = w.m.d; w.m.d += w.speed * DT; w.m.t++; } // what you leave behind stays where it is
      tearStep(w.tear, sceneT, DT, inTimes(w.tear.seed).c0);
      if (w.sceneTick >= sceneLength("warpin", w.tear.seed)) enter(w, "title");
      break;
  }
}

export function enter(w: World, scene: SceneId) {
  const s = w.ship;
  if (scene === "warpout") {
    w.from.titleT = w.sceneTick / 120;
    w.tear = noTear(w.tick);
    w.ap = approachStart(w.tear.seed);
    w.speed = T.cruiseSpeed;
  }
  if (scene === "warpin") {
    const c = w.cam;
    Object.assign(w.from, { x: w.m ? picX(w) : s.x, y: s.y, vx: s.vx, vy: s.vy, roll: s.roll, pitch: s.pitch, speed: w.speed, cx: c.x - (w.m ? picX(w) : s.x), cy: c.y - s.y, cz: c.z, fov: c.fov });
    w.ap.v = 0; // whatever braking was left is done
    w.tear = noTear(w.tick);
  }
  if (scene === "title") w.m = null;
  if (scene === "level" && !w.m) w.m = newMission(w.tick);
  if (scene === "level" && w.scene === "warpout" && !w.m!.train) w.m!.auth = 0; // out of the warp it comes into your hands little by little
  if ((scene === "training" || scene === "level") && !w.m?.train) { // (on the training ground you are flying already)
    w.ship = newShip();
    w.cam = newCam();
    w.speed = T.cruiseSpeed;
  }
  w.scene = scene;
  w.sceneTick = 0;
}

/** A world standing at frame `frame` of `scene` (for jumps and the frame tool). */
export function worldAt(scene: SceneId, frame: number, game = false): World {
  const w = newWorld("title");
  if (game) w.m = newMission(w.tick); // on the way into the level, not into free flight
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
  const box = screenBox();
  edgeStop(s, "x", "vx", -box.x, box.x);
  edgeStop(s, "y", "vy", box.yLo, box.yHi);

  const targetRoll = -(s.vx / T.lateralMaxSpeed) * T.bankMaxRoll;
  const targetPitch = -(s.vy / T.lateralMaxSpeed) * T.pitchFromInput;
  const rl = 1 - Math.exp(-T.bankResponse * dt);
  if (!s.rolling) s.roll += (targetRoll - s.roll) * rl;
  s.pitch += (targetPitch - s.pitch) * rl;

  if (s.rollCd > 0) s.rollCd -= dt;
  if (!s.rolling && s.rollCd <= 0) {
    if (has(p, BTN.dash)) { s.rolling = true; s.rollT = 0; s.rollDir = mx(p) < 0 ? -1 : mx(p) > 0 ? 1 : s.vx < 0 ? -1 : 1; }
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

/**
 * Keep the ship inside [lo, hi] without a bounce: near an edge the outward
 * speed fades out, at the edge it stops.
 */
function edgeStop(s: World["ship"], a: "x" | "y", v: "vx" | "vy", lo: number, hi: number) {
  const zone = (hi - lo) * T.edgeSoftness * 0.5;
  const out = s[v] > 0 ? hi - s[a] : s[a] - lo; // room left in the direction of travel
  if (out < zone) s[v] *= Math.max(0, out / zone);
  if (s[a] > hi) { s[a] = hi; s[v] = Math.min(0, s[v]); }
  if (s[a] < lo) { s[a] = lo; s[v] = Math.max(0, s[v]); }
}

function chaseCam(w: World) {
  const s = w.ship, c = w.cam;
  const k = 1 - Math.exp(-T.camLerp * DT);
  const r = chaseRest(w.m ? picX(w) : s.x, s.y, w.m?.arena === 1).pos;
  c.x += (r[0] - c.x) * k;
  c.y += (r[1] - c.y) * k;
  c.z += (r[2] - c.z) * k;
  const boostF = Math.max(0, Math.min(1, (w.speed - T.cruiseSpeed) / (T.boostSpeed - T.cruiseSpeed)));
  const fk = 1 - Math.exp(-T.fovResponse * DT);
  c.fov += (T.fovBase + boostF * T.fovBoostKick - (w.m ? w.m.br * 13 : 0) - c.fov) * fk; // braking looks closer
}
