// flight.ts — the heart of the feel: throttle, lateral movement, aim, bank, roll.
import type { World, Ship } from "../world.ts";
import type { Input } from "../input.ts";
import type { Tuning } from "../tuning.ts";
import { clamp } from "./rng.ts";

const TAU = Math.PI * 2;

export function updateFlight(w: World, input: Input, dt: number, T: Tuning) {
  const ship = w.ship;
  const alive = ship.alive;

  // ── Throttle: current speed chases a target set by boost/brake ──
  // Boost and brake drain one shared gauge; run it dry and it locks until it
  // has recovered to energyRelockAt. energyDrainTime <= 0 switches the gauge off.
  const wantBoost = alive ? clamp(input.boost, 0, 1) : 0;
  const wantBrake = alive && wantBoost <= 0 ? clamp(input.brake, 0, 1) : 0;
  const demand = Math.max(wantBoost, wantBrake);
  const unlimited = T.energyDrainTime <= 0;
  const prevThrust = ship.thrust;
  let thrust = 0;

  if (demand > 0.02 && (unlimited || (!ship.energyLocked && ship.energy > 0))) {
    thrust = wantBoost > 0 ? wantBoost : -wantBrake;
    if (!unlimited) {
      ship.energy -= (demand * dt) / T.energyDrainTime;
      ship.energyDelay = T.energyRechargeDelay;
      if (ship.energy <= 0) {
        ship.energy = 0;
        ship.energyLocked = true;
        w.events.push({ kind: "energyEmpty" });
      }
    }
  } else {
    if (ship.energyDelay > 0) ship.energyDelay -= dt;
    else ship.energy = Math.min(1, ship.energy + dt / Math.max(0.01, T.energyRechargeTime));
    if (ship.energyLocked && ship.energy >= T.energyRelockAt) ship.energyLocked = false;
  }
  if (unlimited) { ship.energy = 1; ship.energyLocked = false; }
  ship.thrust = thrust;

  const ON = 0.05;
  if (thrust > ON && prevThrust <= ON) w.events.push({ kind: "boostStart" });
  if (thrust <= ON && prevThrust > ON) w.events.push({ kind: "boostEnd" });
  if (thrust < -ON && prevThrust >= -ON) w.events.push({ kind: "brakeStart" });
  if (thrust >= -ON && prevThrust < -ON) w.events.push({ kind: "brakeEnd" });

  let target = T.cruiseSpeed;
  if (thrust > 0) target = T.cruiseSpeed + (T.boostSpeed - T.cruiseSpeed) * thrust;
  else if (thrust < 0) target = T.cruiseSpeed + (T.brakeSpeed - T.cruiseSpeed) * -thrust;
  const ds = target - w.speed;
  w.speed += Math.sign(ds) * Math.min(Math.abs(ds), T.throttleAccel * dt);
  w.distance += w.speed * dt;

  // ── Lateral: stick -> acceleration, damped, clamped, soft box edges ──
  const mx = alive ? clamp(input.moveX, -1, 1) : 0;
  const my = alive ? clamp(T.invertY ? -input.moveY : input.moveY, -1, 1) : 0;
  ship.vel.x += mx * T.lateralAccel * dt;
  ship.vel.y += -my * T.lateralAccel * dt; // stick up (negative) -> move up
  const damp = Math.exp(-T.lateralDamping * dt);
  ship.vel.x *= damp;
  ship.vel.y *= damp;
  // clamp speed (a barrel-roll dash is allowed to overshoot while it lasts)
  const maxSp = T.lateralMaxSpeed + (ship.rolling ? T.rollDashSpeed : 0);
  const sp = Math.hypot(ship.vel.x, ship.vel.y);
  if (sp > maxSp) {
    const k = maxSp / sp;
    ship.vel.x *= k;
    ship.vel.y *= k;
  }
  ship.pos.x += ship.vel.x * dt;
  ship.pos.y += ship.vel.y * dt;

  // soft box: push back near edges instead of a hard wall
  softClamp(ship.pos, ship.vel, "x", T.boxHalfWidth, T.edgeSoftness, dt);
  softClamp(ship.pos, ship.vel, "y", T.boxHalfHeight, T.edgeSoftness, dt);

  // ── Aim: the nose leads the stick, and every weapon follows the nose ──
  const stick = Math.hypot(mx, my);
  const aimRate = stick > 0.08 ? T.aimResponse : T.aimReturn;
  const ak = 1 - Math.exp(-aimRate * dt);
  ship.aim.x += (mx * T.aimYawMax - ship.aim.x) * ak;
  ship.aim.y += (-my * T.aimPitchMax - ship.aim.y) * ak;

  // ── Bank (visual lean, driven by lateral velocity) ──
  // + roll = left wing down, so flying right (vel.x > 0) leans negative.
  const targetBank = -(ship.vel.x / Math.max(1, T.lateralMaxSpeed)) * T.bankMaxRoll;
  ship.bank += (targetBank - ship.bank) * (1 - Math.exp(-T.bankResponse * dt));

  // ── Barrel roll: a full spin layered on top of the bank ──
  if (ship.rollCd > 0) ship.rollCd -= dt;
  if (alive && !ship.rolling && ship.rollCd <= 0) {
    if (input.rollLeft) startRoll(w, ship, -1, T);
    else if (input.rollRight) startRoll(w, ship, 1, T);
  }
  if (ship.rolling) {
    ship.rollT += dt / Math.max(0.05, T.rollDuration);
    if (ship.rollT >= 1) {
      ship.rolling = false;
      ship.rollT = 0;
      ship.rollCd = T.rollCooldown;
      ship.roll = ship.bank;
      // the spin just wrapped a whole turn: shift prevRoll by the same turn so the
      // renderer's interpolation stays continuous (no shortest-path guessing needed)
      ship.prevRoll += ship.rollDir * TAU;
      w.events.push({ kind: "rollEnd" });
    } else {
      ship.roll = ship.bank - ship.rollDir * spinEase(ship.rollT) * TAU;
    }
  } else {
    ship.roll = ship.bank;
  }
}

/** Mostly linear (reads as a crisp roll) with a touch of ease at both ends. */
function spinEase(t: number): number {
  const smooth = t * t * (3 - 2 * t);
  return 0.6 * t + 0.4 * smooth;
}

function startRoll(w: World, ship: Ship, dir: number, T: Tuning) {
  ship.rolling = true;
  ship.rollT = 0;
  ship.rollDir = dir;
  ship.vel.x += dir * T.rollDashSpeed;
  w.events.push({ kind: "rollStart", dir });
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
    // spring back proportional to overshoot
    const k = (1 / softness) * 40;
    vel[axis] -= sign * over * k * dt;
    vel[axis] *= Math.exp(-8 * dt);
    // hard stop a little past the edge so it can never escape
    const hardLimit = half * (1 + softness * 0.5);
    if (Math.abs(pos[axis]) > hardLimit) {
      pos[axis] = sign * hardLimit;
      vel[axis] = 0;
    }
  }
}
