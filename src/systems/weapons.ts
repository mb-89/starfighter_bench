// weapons.ts — three distinct weapon feels:
//   GATLING   : held, short spool then meaty RPM, hard overheat
//   ARTILLERY : press, heavy launch + AOE impact, casing eject, 7s reload
//   ROCKETS   : press, homing on lock, AOE, only 2, slow regen
// Systems push GameEvents (for audio/FX/HUD); detonation + AOE live in collision.ts.
import type { World, Projectile, Vec3, Enemy } from "../world.ts";
import { aimDir, findEnemy } from "../world.ts";
import type { Input } from "../input.ts";
import type { Tuning } from "../tuning.ts";
import { randSigned } from "./rng.ts";
import { HARDPOINTS } from "../hardpoints.ts";

const DEG = Math.PI / 180;
const _dir: Vec3 = { x: 0, y: 0, z: 1 };
const _lead: Vec3 = { x: 0, y: 0, z: 0 };

export function updateWeapons(w: World, input: Input, dt: number, T: Tuning) {
  updateGatling(w, input, dt, T);
  updateArtillery(w, input, dt, T);
  updateRockets(w, input, dt, T);
  integrate(w, dt, T);
}

// ── GATLING ───────────────────────────────────────────────────────────────
// gatlingCd is the barrel's *phase*: it counts down by (rate × dt) and a round
// leaves each time it crosses zero, carrying the remainder. That gives the exact
// average fire rate at any sim rate, and a spool-up that audibly accelerates
// (brr-r-rrt) instead of stuttering. The first round leaves the instant you
// press, so tap-fire stays crisp.
function updateGatling(w: World, input: Input, dt: number, T: Tuning) {
  const g = w.weapons;
  const wantsFire = w.ship.alive && input.gatlingHeld && !g.overheated;

  if (wantsFire) {
    g.gatlingSpool = Math.min(1, g.gatlingSpool + dt / Math.max(0.001, T.gatlingSpoolTime));
    g.heat += dt / Math.max(0.01, T.heatUpTime);
    if (g.heat >= 1) {
      g.heat = 1;
      g.overheated = true;
      w.events.push({ kind: "overheat" });
      return;
    }
    const rate = T.gatlingFireRate * g.gatlingSpool;
    g.gatlingCd -= rate * dt;
    let guard = 0;
    while (g.gatlingCd <= 0 && guard++ < 8) {
      fireRound(w, T, dt);
      g.gatlingCd += 1;
    }
  } else {
    // spool down fast; cool down (overheated stays locked until fully cool)
    g.gatlingSpool = Math.max(0, g.gatlingSpool - dt / Math.max(0.001, T.gatlingSpoolTime * 0.8));
    // the barrel finishes its current phase at full rate, then rests at "ready" (0),
    // so a quick re-press can never beat the rate of fire
    if (g.gatlingCd > 0) g.gatlingCd = Math.max(0, g.gatlingCd - T.gatlingFireRate * dt);
    g.heat = Math.max(0, g.heat - dt / Math.max(0.01, T.coolTime));
    if (g.overheated && g.heat <= 0) {
      g.overheated = false;
      w.events.push({ kind: "gatlingReady" });
    }
  }
}

function fireRound(w: World, T: Tuning, dt: number) {
  const ship = w.ship;
  const g = w.weapons;
  // chin-mounted rotary cannon
  const ox = ship.pos.x + HARDPOINTS.gatling.x, oy = ship.pos.y + HARDPOINTS.gatling.y, oz = HARDPOINTS.gatling.z;
  aimDir(ship.aim, _dir);

  // aim assist: bend the round toward a lead-corrected target close to the nose line
  if (T.aimAssistStrength > 0 && T.aimAssistDeg > 0) {
    let bestDot = -1;
    let found = false;
    let bx = 0, by = 0, bz = 0;
    for (const e of w.enemies) {
      if (!e.alive || e.armored || e.pos.z < 6) continue; // never bend a round into armour
      leadPoint(e, ox, oy, oz, T.gatlingTracerSpeed, dt, _lead);
      const dx = _lead.x - ox, dy = _lead.y - oy, dz = _lead.z - oz;
      const len = Math.hypot(dx, dy, dz) || 1;
      const dot = (_dir.x * dx + _dir.y * dy + _dir.z * dz) / len;
      // the cone is widened by the target's angular size, so big hulls are sticky too
      const cosMax = Math.cos(T.aimAssistDeg * DEG + Math.atan2(e.radius * 0.5, len));
      if (dot >= cosMax && dot > bestDot) { bestDot = dot; found = true; bx = dx / len; by = dy / len; bz = dz / len; }
    }
    if (found) {
      const k = T.aimAssistStrength;
      _dir.x += (bx - _dir.x) * k;
      _dir.y += (by - _dir.y) * k;
      _dir.z += (bz - _dir.z) * k;
    }
  }

  // spread: a small random cone, so the stream looks chunky and alive
  _dir.x += randSigned(w) * T.gatlingSpread;
  _dir.y += randSigned(w) * T.gatlingSpread;
  const len = Math.hypot(_dir.x, _dir.y, _dir.z) || 1;
  const v = T.gatlingTracerSpeed / len;

  push(w, {
    kind: "gatling",
    pos: { x: ox, y: oy, z: oz }, prev: { x: ox, y: oy, z: oz },
    vel: { x: _dir.x * v, y: _dir.y * v, z: _dir.z * v },
    life: T.gatlingTracerLife, age: 0, homingId: null, aoeRadius: 0,
    damage: T.gatlingDamage, heat: g.heat,
  });
  g.gatlingShots += 1;
  w.mission.stats.shots += 1;
  w.events.push({ kind: "gatlingFire", x: ox, y: oy, z: oz, heat: g.heat });
}

/** Where to shoot so a round of speed `v` from (ox,oy,oz) meets the enemy. */
function leadPoint(e: Enemy, ox: number, oy: number, oz: number, v: number, dt: number, out: Vec3) {
  // the enemy has already moved this tick: (pos - prev) is its true per-tick motion
  const vx = (e.pos.x - e.prev.x) / dt, vy = (e.pos.y - e.prev.y) / dt, vz = (e.pos.z - e.prev.z) / dt;
  let t = Math.hypot(e.pos.x - ox, e.pos.y - oy, e.pos.z - oz) / v;
  for (let i = 0; i < 2; i++) {
    out.x = e.pos.x + vx * t; out.y = e.pos.y + vy * t; out.z = e.pos.z + vz * t;
    t = Math.hypot(out.x - ox, out.y - oy, out.z - oz) / v;
  }
  out.x = e.pos.x + vx * t; out.y = e.pos.y + vy * t; out.z = e.pos.z + vz * t;
}

// ── ARTILLERY ─────────────────────────────────────────────────────────────
function updateArtillery(w: World, input: Input, dt: number, T: Tuning) {
  const a = w.weapons;
  if (a.artilleryReload > 0) {
    a.artilleryReload -= dt;
    if (a.artilleryReload <= 0) {
      a.artilleryReload = 0;
      w.events.push({ kind: "artyReady" });
    }
  }

  // casing eject (the ping) fires once, a beat after the shot
  if (a.artilleryEject > 0) {
    a.artilleryEject -= dt;
    if (a.artilleryEject <= 0) {
      a.artilleryEject = 0;
      w.events.push({ kind: "shellEject", x: w.ship.pos.x + HARDPOINTS.casing.x, y: w.ship.pos.y + HARDPOINTS.casing.y, z: HARDPOINTS.casing.z });
    }
  }

  if (!input.artilleryPressed || !w.ship.alive) return;
  if (a.artilleryReload > 0) {
    w.events.push({ kind: "artyDenied" });
    return;
  }
  // dorsal cannon, along the spine
  const ox = w.ship.pos.x + HARDPOINTS.artillery.x, oy = w.ship.pos.y + HARDPOINTS.artillery.y, oz = HARDPOINTS.artillery.z;
  aimDir(w.ship.aim, _dir);
  const v = T.artilleryShellSpeed;
  push(w, {
    kind: "artillery",
    pos: { x: ox, y: oy, z: oz }, prev: { x: ox, y: oy, z: oz },
    vel: { x: _dir.x * v, y: _dir.y * v, z: _dir.z * v },
    life: T.artilleryShellLife, age: 0, homingId: null,
    aoeRadius: T.artilleryAoeRadius, damage: T.artilleryAoeDamage, heat: 0,
  });
  a.artilleryReload = T.artilleryReloadTime;
  a.artilleryEject = T.artilleryEjectDelay;
  w.mission.stats.shells += 1;
  w.events.push({ kind: "artyLaunch", x: ox, y: oy, z: oz });
}

// ── ROCKETS ───────────────────────────────────────────────────────────────
function updateRockets(w: World, input: Input, dt: number, T: Tuning) {
  const r = w.weapons;
  if (r.rockets < T.rocketMax) {
    r.rocketRegen += dt;
    if (r.rocketRegen >= T.rocketRegenTime) {
      r.rocketRegen -= T.rocketRegenTime;
      r.rockets = Math.min(T.rocketMax, r.rockets + 1);
      if (r.rockets >= T.rocketMax) r.rocketRegen = 0;
      w.events.push({ kind: "rocketRegen", rockets: r.rockets });
    }
  } else {
    r.rocketRegen = 0;
  }

  if (!input.rocketPressed || !w.ship.alive) return;
  if (r.rockets <= 0) {
    w.events.push({ kind: "rocketDenied", reason: "empty" });
    return;
  }
  if (!w.lock.locked || w.lock.targetId === null) {
    w.events.push({ kind: "rocketDenied", reason: "nolock" });
    return;
  }

  // off alternating wing pods: a sideways shove, then the motor catches and it curves in
  const side = r.rocketSide;
  r.rocketSide = -side;
  const ox = w.ship.pos.x + side * HARDPOINTS.rocketPod.x, oy = w.ship.pos.y + HARDPOINTS.rocketPod.y, oz = HARDPOINTS.rocketPod.z;
  aimDir(w.ship.aim, _dir);
  const v = T.rocketLaunchSpeed;
  push(w, {
    kind: "rocket",
    pos: { x: ox, y: oy, z: oz }, prev: { x: ox, y: oy, z: oz },
    vel: { x: _dir.x * v + side * T.rocketKick, y: _dir.y * v + T.rocketKick * 0.35, z: _dir.z * v },
    life: T.rocketLife, age: 0, homingId: w.lock.targetId,
    aoeRadius: T.rocketAoeRadius, damage: T.rocketAoeDamage, heat: 0,
  });
  r.rockets -= 1;
  w.mission.stats.rocketsFired += 1;
  w.events.push({ kind: "rocketLaunch", x: ox, y: oy, z: oz, side });
}

// ── projectile motion (rocket motor + homing) ───────────────────────────────
// Velocities are in the ship's rail frame: a round keeps its muzzle velocity no
// matter how the throttle changes afterwards, so boosting never weakens a shot.
function integrate(w: World, dt: number, T: Tuning) {
  for (const p of w.projectiles) {
    p.age += dt;
    if (p.kind === "rocket") {
      let speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z) || 1;
      let dx = p.vel.x / speed, dy = p.vel.y / speed, dz = p.vel.z / speed;
      if (p.age >= T.rocketArmTime) {
        let t = findEnemy(w, p.homingId);
        if (!t) {
          t = retarget(w, p, dx, dy, dz);
          p.homingId = t ? t.id : null;
        }
        if (t) {
          const tx = t.pos.x - p.pos.x, ty = t.pos.y - p.pos.y, tz = t.pos.z - p.pos.z;
          const tl = Math.hypot(tx, ty, tz) || 1;
          const k = Math.min(1, T.rocketHomingRate * dt);
          dx += (tx / tl - dx) * k;
          dy += (ty / tl - dy) * k;
          dz += (tz / tl - dz) * k;
          const dl = Math.hypot(dx, dy, dz) || 1;
          dx /= dl; dy /= dl; dz /= dl;
        }
      }
      speed = Math.min(T.rocketSpeed, speed + T.rocketAccel * dt);
      p.vel.x = dx * speed; p.vel.y = dy * speed; p.vel.z = dz * speed;
    }
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;
    p.life -= dt;
  }
}

/** The rocket's target is gone: pick whatever is closest to straight ahead of it. */
function retarget(w: World, p: Projectile, dx: number, dy: number, dz: number): Enemy | null {
  let best: Enemy | null = null;
  let bestDot = Math.cos(40 * DEG);
  for (const e of w.enemies) {
    if (!e.alive || !e.lockable) continue;
    const ex = e.pos.x - p.pos.x, ey = e.pos.y - p.pos.y, ez = e.pos.z - p.pos.z;
    const el = Math.hypot(ex, ey, ez) || 1;
    if (el > 170) continue;
    const dot = (ex * dx + ey * dy + ez * dz) / el;
    if (dot > bestDot) { bestDot = dot; best = e; }
  }
  return best;
}

function push(w: World, p: Omit<Projectile, "id" | "detonated">) {
  const full = p as Projectile;
  full.id = w.nextId++;
  full.detonated = false;
  w.projectiles.push(full);
}
