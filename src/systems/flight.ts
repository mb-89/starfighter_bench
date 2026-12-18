// flight.ts — the heart of the feel: throttle, lateral movement, nose aim,
// bank, barrel roll, plus the slow stuff riding on the airframe (shield, energy).
import type { World } from "../world.ts";
import type { Input } from "../input.ts";
import type { Tuning } from "../tuning.ts";

const TAU = Math.PI * 2;

export function updateFlight(w: World, input: Input, dt: number, T: Tuning) {
  const ship = w.ship;
  const pl = w.player;
  const d = w.director;
  const warping = d.warpT >= 0;
  const control = pl.alive && w.mode !== "victory";

  // ── Boost energy: a reserve you spend, not a free hold ──
  const wantBoost = control && input.boost > 0.15 && !warping;
  if (wantBoost && (pl.boosting ? pl.energy > 0 : pl.energy > T.boostMinEnergy)) {
    if (!pl.boosting) { pl.boosting = true; w.events.push({ kind: "boostOn" }); }
    pl.energy = Math.max(0, pl.energy - T.boostDrain * input.boost * dt);
    pl.energyDelay = T.energyRegenDelay;
  } else {
    if (pl.boosting) { pl.boosting = false; w.events.push({ kind: "boostOff" }); }
    if (pl.energyDelay > 0) pl.energyDelay -= dt;
    else pl.energy = Math.min(1, pl.energy + T.energyRegen * dt);
  }

  // ── Throttle: current speed chases a target set by boost/brake ──
  let target = T.cruiseSpeed * d.cruiseMul;
  if (warping) target = T.warpSpeed;
  else if (pl.boosting) target += (T.boostSpeed - T.cruiseSpeed) * input.boost;
  else if (control && input.brake > 0) target += (T.brakeSpeed - T.cruiseSpeed) * input.brake;
  if (w.mode === "dead" || w.mode === "dying") target *= 0.6;
  const ds = target - w.speed;
  const accel = warping ? 520 : T.throttleAccel;
  w.speed += Math.sign(ds) * Math.min(Math.abs(ds), accel * dt);
  w.distance += w.speed * dt;

  const mx = control ? input.moveX : 0;
  const my = control ? input.moveY : 0;

  // ── Lateral: stick -> acceleration, damped, clamped, soft box edges ──
  ship.vel.x += mx * T.lateralAccel * dt;
  ship.vel.y += -my * T.lateralAccel * dt; // stick up (negative) -> move up
  const damp = Math.exp(-T.lateralDamping * dt);
  ship.vel.x *= damp;
  ship.vel.y *= damp;
  const cap = T.lateralMaxSpeed * (ship.rolling ? 1.5 : 1);
  const sp = Math.hypot(ship.vel.x, ship.vel.y);
  if (sp > cap) {
    const k = cap / sp;
    ship.vel.x *= k;
    ship.vel.y *= k;
  }
  if (!pl.alive) {
    // a dead stick: the wreck sinks and corkscrews
    ship.vel.y -= 26 * dt;
    pl.deadT += dt;
    if (pl.deadT > 2.4 && w.mode === "dying") w.mode = "dead";
  }
  ship.pos.x += ship.vel.x * dt;
  ship.pos.y += ship.vel.y * dt;

  if (pl.alive) {
    softClamp(ship.pos, ship.vel, "x", T.boxHalfWidth, T.edgeSoftness, dt);
    softClamp(ship.pos, ship.vel, "y", T.boxHalfHeight, T.edgeSoftness, dt);
  }

  // ── Nose aim: the stick swings the nose; guns fire where the nose points ──
  const ty = mx * T.aimMaxYaw;
  const tp = -my * T.aimMaxPitch;
  const ky = 1 - Math.exp(-(mx !== 0 ? T.aimResponse : T.aimReturn) * dt);
  const kp = 1 - Math.exp(-(my !== 0 ? T.aimResponse : T.aimReturn) * dt);
  ship.aimYaw += (ty - ship.aimYaw) * ky;
  ship.aimPitch += (tp - ship.aimPitch) * kp;

  // ── Bank + pitch (visual, driven by velocity) ──
  const targetRoll = -(ship.vel.x / T.lateralMaxSpeed) * T.bankMaxRoll;
  const targetPitch = (ship.vel.y / T.lateralMaxSpeed) * T.pitchFromInput;
  const rl = 1 - Math.exp(-T.bankResponse * dt);
  if (!pl.alive) ship.roll += dt * 7.5;
  else if (!ship.rolling) ship.roll += (targetRoll - ship.roll) * rl;
  ship.pitch += (targetPitch - ship.pitch) * rl;

  // ── Barrel roll: a dash with i-frames that bats bolts back ──
  if (ship.rollCd > 0) ship.rollCd -= dt;
  if (control && !ship.rolling && ship.rollCd <= 0) {
    if (input.rollLeft) startRoll(w, -1, T);
    else if (input.rollRight) startRoll(w, 1, T);
  }
  if (ship.rolling) {
    ship.rollT += dt / T.rollDuration;
    if (ship.rollT >= 1) {
      ship.rolling = false;
      ship.rollT = 0;
      ship.rollCd = T.rollCooldown;
      ship.roll = targetRoll;
      ship.prevRoll = targetRoll;
    } else {
      // ease the spin so it snaps in and settles; left roll = left wing drops
      const t = ship.rollT;
      const e = t * t * (3 - 2 * t);
      ship.roll = -ship.rollDir * e * TAU + targetRoll;
    }
  }

  // ── Shield recharge ──
  if (pl.alive) {
    if (pl.invuln > 0) pl.invuln -= dt;
    pl.hitT += dt;
    if (pl.shieldDelay > 0) pl.shieldDelay -= dt;
    else if (pl.shield < T.shieldMax) {
      pl.shield = Math.min(T.shieldMax, pl.shield + T.shieldRegenRate * dt);
      if (pl.shieldDown && pl.shield > T.shieldMax * 0.25) {
        pl.shieldDown = false;
        w.events.push({ kind: "shieldUp" });
      }
    }
  }

  // ── Combo clock ──
  const s = w.stats;
  if (s.comboT > 0) {
    s.comboT -= dt;
    if (s.comboT <= 0 && s.combo > 0) {
      if (s.mult > 1) w.events.push({ kind: "comboLost" });
      s.combo = 0; s.mult = 1;
    }
  }

  w.time += dt;
}

function startRoll(w: World, dir: number, T: Tuning) {
  const ship = w.ship;
  ship.rolling = true;
  ship.rollT = 0;
  ship.rollDir = dir;
  ship.vel.x += dir * T.rollDash;
  w.events.push({ kind: "roll", a: dir });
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
