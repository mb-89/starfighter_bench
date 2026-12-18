// damage.ts — the one place where things get hurt. Every system that deals
// damage (collision, mines, the frigate) goes through these helpers, so scoring,
// combo, stats and the event log stay consistent no matter who pulled the trigger.
import type { World, Enemy, Asteroid, DamageSource } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { rand } from "./rng.ts";

type ShipHitSource = "bolt" | "ram" | "asteroid" | "blast" | "beam";

/** Damage the player. Returns true if it landed (not dead, not in mercy frames). */
export function hurtShip(w: World, amount: number, source: ShipHitSource, T: Tuning): boolean {
  const ship = w.ship;
  if (!ship.alive || ship.invuln > 0 || amount <= 0) return false;
  const before = ship.shield;
  ship.shield = Math.max(0, ship.shield - amount);
  ship.shieldDelay = T.shieldRegenDelay;
  ship.invuln = T.hitInvuln;
  w.mission.stats.damageTaken += amount;
  w.events.push({ kind: "playerHit", x: ship.pos.x, y: ship.pos.y, damage: amount, source });
  dropCombo(w);

  if (ship.shield <= 0) {
    ship.alive = false;
    ship.respawnT = T.respawnTime;
    ship.rolling = false;
    ship.rollT = 0;
    w.mission.stats.deaths += 1;
    w.events.push({ kind: "playerDeath", x: ship.pos.x, y: ship.pos.y });
  } else {
    const low = T.shieldMax * 0.3;
    if (before > low && ship.shield <= low) w.events.push({ kind: "shieldLow" });
  }
  return true;
}

/** Shield regeneration, mercy frames, and the respawn countdown. */
export function updateShipStatus(w: World, dt: number, T: Tuning) {
  const ship = w.ship;
  if (ship.invuln > 0) ship.invuln = Math.max(0, ship.invuln - dt);

  if (!ship.alive) {
    ship.respawnT -= dt;
    // coast to a stop while the wreck burns
    ship.vel.x *= Math.exp(-3 * dt);
    ship.vel.y *= Math.exp(-3 * dt);
    if (ship.respawnT <= 0) {
      ship.alive = true;
      ship.respawnT = 0;
      ship.pos.x = 0; ship.pos.y = 0;
      ship.prevPos.x = 0; ship.prevPos.y = 0;
      ship.vel.x = 0; ship.vel.y = 0;
      ship.aim.x = ship.aim.y = ship.prevAim.x = ship.prevAim.y = 0;
      ship.bank = ship.roll = ship.prevRoll = 0;
      ship.shield = T.shieldMax;
      ship.shieldDelay = 0;
      ship.invuln = 2.0;
      ship.energy = 1;
      ship.energyLocked = false;
      w.events.push({ kind: "playerRespawn" });
    }
    return;
  }

  if (ship.shieldDelay > 0) ship.shieldDelay -= dt;
  else if (ship.shield < T.shieldMax) ship.shield = Math.min(T.shieldMax, ship.shield + T.shieldRegenRate * dt);
}

/**
 * Damage an enemy. Returns true if it died. Armoured targets (the shuttered
 * core) only spark. `x,y,z` is where the hit landed, for the FX.
 */
export function hurtEnemy(w: World, e: Enemy, amount: number, by: DamageSource, T: Tuning, x = e.pos.x, y = e.pos.y, z = e.pos.z): boolean {
  if (!e.alive) return false;
  if (e.armored) {
    w.events.push({ kind: "hit", x, y, z, by, enemy: e.kind, armored: true });
    return false;
  }
  e.hp -= amount;
  e.hitFlash = 0.1;
  if (e.hp <= 0) {
    killEnemy(w, e, by, T);
    return true;
  }
  w.events.push({ kind: "hit", x, y, z, by, enemy: e.kind, armored: false });
  return false;
}

/** Remove an enemy from play, score it, feed the combo, and set off mines. */
export function killEnemy(w: World, e: Enemy, by: DamageSource, T: Tuning) {
  if (!e.alive) return;
  e.alive = false;
  e.hp = 0;

  const c = w.combo;
  c.count += 1;
  c.timer = T.comboWindow;
  const mult = Math.min(T.comboMaxMult, 1 + Math.floor(c.count / Math.max(1, T.comboStep)));
  if (mult > c.mult) w.events.push({ kind: "combo", mult });
  c.mult = mult;
  const gained = e.score * c.mult;
  w.score += gained;
  const st = w.mission.stats;
  st.kills += 1;
  if (c.count > st.bestCombo) st.bestCombo = c.count;

  w.events.push({ kind: "kill", x: e.pos.x, y: e.pos.y, z: e.pos.z, by, enemy: e.kind, radius: e.radius, score: gained });

  if (e.kind === "mine") {
    blast(w, e.pos.x, e.pos.y, e.pos.z, T.mineBlastRadius, T.mineBlastDamage, T.mineBlastPlayerDamage, T);
  }
}

/**
 * A secondary explosion (mine, wreck). Hurts enemies and rocks in the radius;
 * other mines caught in it don't die at once — they get a short fuse, so a
 * cluster goes off as a ripple instead of a single frame.
 */
export function blast(w: World, x: number, y: number, z: number, radius: number, enemyDamage: number, playerDamage: number, T: Tuning) {
  w.events.push({ kind: "blast", x, y, z, radius });
  aoe(w, x, y, z, radius, enemyDamage, "blast", T);
  if (playerDamage > 0) {
    const s = w.ship;
    const d = Math.hypot(s.pos.x - x, s.pos.y - y, z);
    if (d <= radius + T.shipRadius) hurtShip(w, playerDamage, "blast", T);
  }
}

/** Area damage with linear falloff to T.aoeFalloff at the rim. */
export function aoe(w: World, x: number, y: number, z: number, radius: number, damage: number, by: DamageSource, T: Tuning) {
  const enemies = w.enemies;
  // index loop: killing a mine appends nothing, but be explicit about not iterating new entries
  for (let i = 0, n = enemies.length; i < n; i++) {
    const e = enemies[i];
    if (!e.alive) continue;
    const d = Math.hypot(e.pos.x - x, e.pos.y - y, e.pos.z - z) - e.radius;
    if (d > radius) continue;
    if (e.kind === "hull") continue; // armour plating shrugs a blast off: the burst itself is the show
    if (e.kind === "mine" && by === "blast") {
      if (e.fuse <= 0) e.fuse = 0.06 + rand(w) * 0.14; // ripple
      continue;
    }
    const k = 1 - (1 - T.aoeFalloff) * Math.max(0, d) / Math.max(1e-6, radius);
    hurtEnemy(w, e, damage * k, by, T);
  }
  for (const a of w.asteroids) {
    if (!a.alive) continue;
    const d = Math.hypot(a.pos.x - x, a.pos.y - y, a.pos.z - z) - a.radius;
    if (d <= radius) breakAsteroid(w, a, by !== "blast"); // explosives shatter any rock
  }
}

export function hurtAsteroid(w: World, a: Asteroid, amount: number, x: number, y: number, z: number) {
  if (!a.alive) return;
  a.hp -= amount;
  if (a.hp <= 0) breakAsteroid(w, a);
  else w.events.push({ kind: "asteroidHit", x, y, z });
}

/** Shatter a rock. It only pays when the pilot's own weapon did it (not a tripped mine, not the hull). */
export function breakAsteroid(w: World, a: Asteroid, pays = true) {
  if (!a.alive) return;
  a.alive = false;
  if (pays) w.score += Math.round(a.radius) * 5;
  w.events.push({ kind: "asteroidBreak", x: a.pos.x, y: a.pos.y, z: a.pos.z, radius: a.radius });
}

/** Tick the combo window; the chain drops when it runs out. */
export function updateCombo(w: World, dt: number) {
  const c = w.combo;
  if (c.count === 0) return;
  c.timer -= dt;
  if (c.timer <= 0) dropCombo(w);
}

export function dropCombo(w: World) {
  const c = w.combo;
  if (c.mult > 1) w.events.push({ kind: "comboLost" });
  c.count = 0;
  c.mult = 1;
  c.timer = 0;
}
