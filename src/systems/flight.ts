// flight.ts — the heart of the feel: throttle, lateral movement, bank, roll.
import type { World } from "../world.ts";
import type { Input } from "../input.ts";
import type { Tuning } from "../tuning.ts";

const TAU = Math.PI * 2;

export function updateFlight(w: World, inputIn: Input, dt: number, T: Tuning) {
  const ship = w.ship;
  const input = { ...inputIn };

  // ── who's flying? title = autopilot, victory = fly-out, dead = nobody ──
  if (w.mode === "title") {
    const t = w.time;
    input.moveX = Math.sin(t * 0.37) * 0.55 + Math.sin(t * 1.13) * 0.2;
    input.moveY = Math.sin(t * 0.29 + 1) * 0.35;
    input.boost = input.brake = 0;
    input.rollLeft = input.rollRight = false;
  } else if (w.mode === "victory") {
    input.moveX = -ship.pos.x * 0.06;
    input.moveY = ship.pos.y * 0.06;
    input.boost = 1; input.brake = 0;
    input.rollLeft = input.rollRight = false;
  } else if (w.mode !== "playing" || !ship.alive) {
    input.moveX = input.moveY = input.boost = input.brake = 0;
    input.rollLeft = input.rollRight = false;
  }

  // ── Throttle: current speed chases a target set by boost/brake ──
  let target = T.cruiseSpeed;
  if (input.boost > 0) target = T.cruiseSpeed + (T.boostSpeed - T.cruiseSpeed) * input.boost;
  else if (input.brake > 0) target = T.cruiseSpeed + (T.brakeSpeed - T.cruiseSpeed) * input.brake;
  if (w.mode === "victory") target = T.boostSpeed * 1.6;
  const ds = target - w.speed;
  w.speed += Math.sign(ds) * Math.min(Math.abs(ds), T.throttleAccel * dt);
  w.distance += w.speed * dt;
  if (w.mode === "playing") w.missionDist += w.speed * dt;

  // ── Lateral: stick -> acceleration, damped, clamped, soft box edges ──
  ship.vel.x += input.moveX * T.lateralAccel * dt;
  ship.vel.y += -input.moveY * T.lateralAccel * dt; // stick up (negative) -> move up
  const damp = Math.exp(-T.lateralDamping * dt);
  ship.vel.x *= damp;
  ship.vel.y *= damp;
  const sp = Math.hypot(ship.vel.x, ship.vel.y);
  if (sp > T.lateralMaxSpeed) {
    const k = T.lateralMaxSpeed / sp;
    ship.vel.x *= k;
    ship.vel.y *= k;
  }
  ship.pos.x += ship.vel.x * dt;
  ship.pos.y += ship.vel.y * dt;

  softClamp(ship.pos, ship.vel, "x", T.boxHalfWidth, T.edgeSoftness, dt);
  softClamp(ship.pos, ship.vel, "y", T.boxHalfHeight, T.edgeSoftness, dt);

  // ── Bank + pitch (visual, driven by velocity/input) ──
  const targetRoll = -(ship.vel.x / T.lateralMaxSpeed) * T.bankMaxRoll;
  const targetPitch = (ship.vel.y / T.lateralMaxSpeed) * T.pitchFromInput;
  const rl = 1 - Math.exp(-T.bankResponse * dt);
  if (!ship.rolling) ship.roll += (targetRoll - ship.roll) * rl;
  ship.pitch += (targetPitch - ship.pitch) * rl;

  // ── Barrel roll ──
  if (ship.rollCd > 0) ship.rollCd -= dt;
  if (!ship.rolling && ship.rollCd <= 0) {
    if (input.rollLeft) startRoll(ship, -1);
    else if (input.rollRight) startRoll(ship, 1);
  }
  if (ship.rolling) {
    ship.rollT += dt / T.rollDuration;
    if (ship.rollT >= 1) {
      ship.rolling = false;
      ship.rollT = 0;
      ship.rollCd = T.rollCooldown;
    } else {
      // ease-out spin feels snappier than linear: fast start, settles at the end
      const e = 1 - Math.pow(1 - ship.rollT, 2.2);
      ship.roll = ship.rollDir * e * TAU;
    }
  }

  if (ship.invuln > 0) ship.invuln -= dt;
  w.time += dt;
}

function startRoll(ship: World["ship"], dir: number) {
  ship.rolling = true;
  ship.rollT = 0;
  ship.rollDir = dir;
}

function softClamp(
  pos: { x: number; y: number },
  vel: { x: number; y: number },
  axis: "x" | "y",
  half: number,
  softness: number,
  dt: number,
) {
  const p = pos[axis];
  if (Math.abs(p) <= half) return;
  const over = Math.abs(p) - half;
  const sign = Math.sign(p);
  if (softness <= 0.001) {
    pos[axis] = sign * half;
    vel[axis] = 0;
  } else {
    const k = (1 / softness) * 40;
    vel[axis] -= sign * over * k * dt;
    vel[axis] *= Math.exp(-8 * dt);
    const hardLimit = half * (1 + softness * 0.5);
    if (Math.abs(pos[axis]) > hardLimit) {
      pos[axis] = sign * hardLimit;
      vel[axis] = 0;
    }
  }
}
