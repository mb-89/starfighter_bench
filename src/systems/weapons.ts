// weapons.ts — three distinct weapon feels:
//   GATLING   : held, short spool then meaty RPM, hard overheat
//   ARTILLERY : press, heavy launch + AOE impact, casing eject, 7s reload
//   ROCKETS   : press, homing on lock, AOE, only 2, slow regen
// Systems push GameEvents (for audio/FX); detonation + AOE live in collision.ts.
import type { World, Projectile } from "../world.ts";
import type { Input } from "../input.ts";
import type { Tuning } from "../tuning.ts";
import { rand } from "../world.ts";
import { aimDir } from "./aim.ts";

export function updateWeapons(w: World, inputIn: Input, dt: number, T: Tuning) {
  // weapons only answer the trigger while you're actually flying the sortie
  const armed = w.mode === "playing" && w.ship.alive;
  const input = armed ? inputIn : { ...inputIn, gatlingHeld: false, artilleryPressed: false, rocketPressed: false };
  updateGatling(w, input, dt, T);
  updateArtillery(w, input, dt, T);
  updateRockets(w, input, dt, T);
  integrate(w, dt, T);
}

// ── GATLING ───────────────────────────────────────────────────────────────
function updateGatling(w: World, input: Input, dt: number, T: Tuning) {
  const g = w.weapons;
  if (g.gatlingCd > 0) g.gatlingCd -= dt;

  const wantsFire = input.gatlingHeld && !g.overheated;

  if (wantsFire) {
    g.gatlingSpool = Math.min(1, g.gatlingSpool + dt / T.gatlingSpoolTime);
    g.heat += dt / T.heatUpTime;
    if (g.heat >= 1) {
      g.heat = 1;
      g.overheated = true;
      w.events.push({ kind: "overheat" });
    }
    const rate = T.gatlingFireRate * g.gatlingSpool;
    if (g.gatlingSpool > 0.12 && g.gatlingCd <= 0 && rate > 0.5) {
      fireTracer(w, T);
      g.gatlingCd = 1 / rate;
    }
  } else {
    // spool down fast; cool down (overheated stays locked until fully cool)
    g.gatlingSpool = Math.max(0, g.gatlingSpool - dt / (T.gatlingSpoolTime * 0.8));
    g.heat = Math.max(0, g.heat - dt / T.coolTime);
    if (g.overheated && g.heat <= 0) g.overheated = false;
  }
}

function fireTracer(w: World, T: Tuning) {
  const ox = w.ship.pos.x, oy = w.ship.pos.y;
  const a = aimDir(w, T);
  const s = T.gatlingSpread;
  const dx = a.x + (rand(w) * 2 - 1) * s;
  const dy = a.y + (rand(w) * 2 - 1) * s;
  const dz = a.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  const v = T.gatlingTracerSpeed;
  // alternate between the two wing guns for a chunkier stream
  const side = (w.stats.shots % 2 === 0 ? -1 : 1) * 1.4;
  push(w, {
    kind: "gatling",
    pos: { x: ox + side, y: oy - 0.2, z: 2 }, prev: { x: ox + side, y: oy - 0.2, z: 2 },
    // relative-to-ship velocity along the sight line (+ scroll, which integrate removes)
    vel: { x: (dx / len) * v, y: (dy / len) * v, z: (dz / len) * v + w.speed },
    life: T.gatlingTracerLife, homingId: null, aoeRadius: 0, damage: T.gatlingDamage,
  });
  w.stats.shots += 1;
  w.events.push({ kind: "gatling", x: ox, y: oy });
}

// ── ARTILLERY ─────────────────────────────────────────────────────────────
function updateArtillery(w: World, input: Input, dt: number, T: Tuning) {
  const a = w.weapons;
  if (a.artilleryReload > 0) a.artilleryReload -= dt;

  // casing eject (Garand ping) fires once, a beat after the shot
  if (a.artilleryEject > 0) {
    a.artilleryEject -= dt;
    if (a.artilleryEject <= 0) {
      a.artilleryEject = 0;
      w.events.push({ kind: "shellEject" });
    }
  }

  if (input.artilleryPressed && a.artilleryReload <= 0) {
    const ox = w.ship.pos.x, oy = w.ship.pos.y;
    push(w, {
      kind: "artillery",
      pos: { x: ox, y: oy, z: 3 }, prev: { x: ox, y: oy, z: 3 },
      vel: fireVel(w, T, T.artilleryShellSpeed),
      life: T.artilleryShellLife, homingId: null,
      aoeRadius: T.artilleryAoeRadius, damage: T.artilleryDirectDamage,
    });
    a.artilleryReload = T.artilleryReloadTime;
    a.artilleryEject = T.artilleryEjectDelay;
    w.events.push({ kind: "artyLaunch", x: ox, y: oy });
  }
}

// ── ROCKETS ───────────────────────────────────────────────────────────────
function updateRockets(w: World, input: Input, dt: number, T: Tuning) {
  const r = w.weapons;
  if (r.rockets < T.rocketMax) {
    r.rocketRegen += dt;
    if (r.rocketRegen >= T.rocketRegenTime) {
      r.rocketRegen -= T.rocketRegenTime;
      r.rockets = Math.min(T.rocketMax, r.rockets + 1);
    }
  }

  if (input.rocketPressed && r.rockets > 0 && w.lock.locked && w.lock.targetId !== null) {
    const ox = w.ship.pos.x, oy = w.ship.pos.y;
    push(w, {
      kind: "rocket",
      pos: { x: ox, y: oy, z: 3 }, prev: { x: ox, y: oy, z: 3 },
      vel: fireVel(w, T, T.rocketSpeed * 0.6),
      life: T.rocketLife, homingId: w.lock.targetId,
      aoeRadius: T.rocketAoeRadius, damage: T.rocketAoeDamage,
    });
    r.rockets -= 1;
    w.events.push({ kind: "rocketLaunch", x: ox, y: oy });
  }
}

// ── projectile motion (homing + scroll) ─────────────────────────────────────
function integrate(w: World, dt: number, T: Tuning) {
  for (const p of w.projectiles) {
    if (p.kind === "rocket" && p.homingId !== null) {
      const t = w.enemies.find((e) => e.id === p.homingId && e.alive);
      if (t) {
        const dx = t.pos.x - p.pos.x, dy = t.pos.y - p.pos.y, dz = t.pos.z - p.pos.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
        const steer = T.rocketHomingRate * dt;
        p.vel.x += ((dx / len) * speed - p.vel.x) * steer;
        p.vel.y += ((dy / len) * speed - p.vel.y) * steer;
        p.vel.z += ((dz / len) * speed - p.vel.z) * steer;
      }
    }
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    // world scrolls toward the ship at w.speed, so subtract it from closing z
    p.pos.z += (p.vel.z - w.speed) * dt;
    p.life -= dt;
  }
}

function fireVel(w: World, T: Tuning, v: number) {
  const a = aimDir(w, T);
  return { x: a.x * v, y: a.y * v, z: a.z * v + w.speed };
}

function push(w: World, p: Omit<Projectile, "id" | "detonated">) {
  (p as Projectile).id = w.nextId++;
  (p as Projectile).detonated = false;
  w.projectiles.push(p as Projectile);
}
