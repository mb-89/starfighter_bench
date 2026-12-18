// combat.ts — the single place damage is applied, so scoring, combos, drops,
// chain reactions and stats all stay consistent no matter what dealt the hit.
import type { World, Enemy, Vec3 } from "../world.ts";
import { rand } from "../world.ts";
import type { Tuning } from "../tuning.ts";

export function comboMult(w: World, T: Tuning) {
  return Math.min(T.comboMaxMult, 1 + Math.floor(w.combo / T.comboStep));
}

/** Returns true if this hit killed the enemy. */
export function damageEnemy(w: World, T: Tuning, e: Enemy, amount: number): boolean {
  if (!e.alive) return false;
  if (e.invuln) {
    e.hitFlash = 0.05;
    w.events.push({ kind: "shieldHit", x: e.pos.x, y: e.pos.y, z: e.pos.z, s: e.radius });
    return false;
  }
  e.hp -= amount;
  e.hitFlash = 0.1;
  if (e.hp > 0) {
    w.events.push({ kind: "hit", x: e.pos.x, y: e.pos.y, z: e.pos.z, s: e.radius, tag: e.kind });
    return false;
  }
  killEnemy(w, T, e);
  return true;
}

export function killEnemy(w: World, T: Tuning, e: Enemy) {
  e.alive = false;
  w.stats.kills += 1;
  w.combo += 1;
  w.comboT = T.comboWindow;
  w.stats.bestCombo = Math.max(w.stats.bestCombo, w.combo);
  const pts = e.score * comboMult(w, T);
  w.score += pts;
  w.events.push({ kind: "kill", x: e.pos.x, y: e.pos.y, z: e.pos.z, n: pts, s: e.radius, tag: e.kind });

  // ── per-kind consequences ──
  if (e.kind === "mine") {
    // mines chain: a shot mine detonates and can take its neighbours with it
    mineBlast(w, T, e.pos, false);
  }
  if (e.kind === "gunship") dropPickup(w, e.pos, "repair");
  else if (e.kind === "lancer" && rand(w) < 0.35) dropPickup(w, e.pos, "rocket");
  else if (e.kind === "drone" && w.stats.kills % 14 === 0) dropPickup(w, e.pos, "repair");
}

export function mineBlast(w: World, T: Tuning, at: Vec3, hurtPlayer: boolean) {
  w.events.push({ kind: "mineBlast", x: at.x, y: at.y, z: at.z, s: 12 });
  const R = 13;
  for (const o of w.enemies) {
    if (!o.alive || o.kind === "bossCore" || o.kind === "bossNode") continue;
    const d = Math.hypot(o.pos.x - at.x, o.pos.y - at.y, o.pos.z - at.z);
    if (d < R) damageEnemy(w, T, o, 6);
  }
  if (hurtPlayer) {
    const d = Math.hypot(w.ship.pos.x - at.x, w.ship.pos.y - at.y, at.z);
    if (d < R) damagePlayer(w, T, T.mineDamage, at);
  }
}

export function dropPickup(w: World, at: Vec3, kind: "repair" | "rocket") {
  w.pickups.push({
    id: w.nextId++, kind,
    pos: { x: at.x, y: at.y, z: at.z }, prev: { x: at.x, y: at.y, z: at.z }, t: 0,
  });
}

/** Returns true if damage was actually applied (not blocked by i-frames). */
export function damagePlayer(w: World, T: Tuning, amount: number, from?: { x: number; y: number; z: number }): boolean {
  const s = w.ship;
  if (!s.alive || s.invuln > 0 || w.mode !== "playing") return false;
  s.shield = Math.max(0, s.shield - amount);
  s.invuln = T.invulnTime;
  w.stats.damageTaken += amount;
  w.combo = 0; // getting hit breaks your combo
  w.comboT = 0;
  w.events.push({
    kind: "playerHit", n: amount,
    x: from ? from.x - s.pos.x : 0, y: from ? from.y - s.pos.y : 0, z: from?.z ?? 0,
  });
  if (s.shield <= 0) {
    s.alive = false;
    w.mode = "dead";
    w.modeT = 0;
    w.success = false;
    w.events.push({ kind: "playerDeath", x: s.pos.x, y: s.pos.y, z: 0 });
  } else if (s.shield < T.lowShield && !w.lowShieldWarned) {
    w.lowShieldWarned = true;
    w.events.push({ kind: "lowShield" });
    w.events.push({ kind: "comms", who: "LANTERN", text: "Shield critical, Halcyon. Grab a repair cell or roll out of that fire." });
  }
  return true;
}
