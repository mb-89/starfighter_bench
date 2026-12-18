// combat.ts — the two places damage is dealt: to an enemy, and to you.
// Everything that kills, scores, chains or drops goes through here so the
// consequences (events, combo, splits, chain reactions) stay in one spot.
import type { World, Enemy, EnemyKind, Vec3 } from "../world.ts";
import { rnd, rnds, ENEMY_KINDS } from "../world.ts";
import type { Tuning } from "../tuning.ts";

export interface KindDef {
  hp: number;
  radius: number;
  score: number;
  ram: number; // damage to you on contact
  lockable: boolean;
  drop: number; // chance of a pickup
  boom: number; // explosion size class
}

export const KIND: Record<EnemyKind, KindDef> = {
  drone:       { hp: 2,   radius: 4.0, score: 100,   ram: 16, lockable: true,  drop: 0.07, boom: 1.0 },
  interceptor: { hp: 6,   radius: 4.6, score: 250,   ram: 22, lockable: true,  drop: 0.2,  boom: 1.3 },
  gunship:     { hp: 30,  radius: 10.5, score: 800,   ram: 35, lockable: true,  drop: 1.0,  boom: 2.4 },
  mine:        { hp: 1,   radius: 2.7, score: 50,    ram: 0,  lockable: false, drop: 0,    boom: 1.6 },
  asteroid:    { hp: 3,   radius: 2.3, score: 20,    ram: 14, lockable: false, drop: 0.03, boom: 0.8 },
  missile:     { hp: 1,   radius: 2.2, score: 75,    ram: 18, lockable: true,  drop: 0,    boom: 0.7 },
  bossPod:     { hp: 70,  radius: 6.4, score: 1500,  ram: 30, lockable: true,  drop: 1.0,  boom: 2.6 },
  boss:        { hp: 600, radius: 12.4, score: 20000, ram: 40, lockable: true,  drop: 0,    boom: 5.0 },
};

export function kindIndex(k: EnemyKind): number { return ENEMY_KINDS.indexOf(k); }

/** Blank enemy with sane defaults; spawners fill in the path. */
export function makeEnemy(w: World, kind: EnemyKind, pos: Vec3): Enemy {
  const d = KIND[kind];
  return {
    id: w.nextId++, kind,
    pos: { ...pos }, prev: { ...pos }, vel: { x: 0, y: 0, z: 0 },
    hp: d.hp, maxHp: d.hp, radius: d.radius,
    alive: true, hitFlash: 0, age: 0, state: 1, stateT: 0,
    from: { ...pos }, ctrl: { ...pos }, hold: { ...pos }, exit: { x: 0, y: 0, z: -80 },
    enterDur: 2, holdDur: 6, loops: 0,
    phase: rnd(w) * 6.283, fireCd: 1 + rnd(w) * 2, burst: 0,
    face: 1, spin: rnd(w) * 6.283, parent: 0, slot: 0,
    wave: false, shielded: false, fuse: 0, size: 1, variant: Math.floor(rnd(w) * 4),
  };
}

export function damageEnemy(w: World, e: Enemy, amount: number, T: Tuning): boolean {
  if (!e.alive) return false;
  if (e.shielded) {
    if (e.hitFlash <= 0) w.events.push({ kind: "shieldPing", x: e.pos.x, y: e.pos.y, z: e.pos.z });
    e.hitFlash = 0.1;
    return false;
  }
  e.hp -= amount;
  e.hitFlash = 0.1;
  if (e.hp <= 0) {
    killEnemy(w, e, T, true);
    return true;
  }
  return false;
}

export function killEnemy(w: World, e: Enemy, T: Tuning, credit: boolean) {
  if (!e.alive) return;
  // the boss core doesn't just pop — it comes apart over a few seconds
  if (e.kind === "boss" && w.boss.phase < 4) {
    e.hp = 1; e.shielded = true;
    w.boss.phase = 4; w.boss.dyingT = 0; w.boss.beam = 0;
    w.slowmo = 2.2;
    w.bolts.length = 0;
    for (const o of w.enemies) if (o !== e && o.alive && (o.kind === "missile" || o.kind === "drone")) killEnemy(w, o, T, false);
    w.events.push({ kind: "bossDying", x: e.pos.x, y: e.pos.y, z: e.pos.z });
    return;
  }

  e.alive = false;
  const d = KIND[e.kind];
  const size = e.kind === "asteroid" ? 0.55 + e.size * 0.45 : d.boom;
  w.events.push({ kind: "enemyDie", x: e.pos.x, y: e.pos.y, z: e.pos.z, a: size, b: kindIndex(e.kind) });

  if (credit) {
    const s = w.stats;
    s.kills++;
    s.combo++;
    s.comboT = T.comboWindow;
    if (s.combo > s.maxCombo) s.maxCombo = s.combo;
    const mult = Math.min(T.multMax, 1 + Math.floor(s.combo / T.comboPerMult));
    if (mult > s.mult) w.events.push({ kind: "comboUp", a: mult });
    s.mult = mult;
    const base = e.kind === "asteroid" ? d.score * e.size : d.score;
    const pts = base * s.mult;
    s.score += pts;
    w.events.push({ kind: "score", x: e.pos.x, y: e.pos.y, z: e.pos.z, a: pts, b: s.mult });
  }

  // drops: the less healthy you are, the more likely it's a repair
  if (credit && w.mode === "playing" && rnd(w) < d.drop) {
    const hurt = 1 - w.player.hull / T.hullMax;
    const kind = rnd(w) < 0.35 + hurt * 0.55 ? "repair" : "rocket";
    w.pickups.push({
      id: w.nextId++, kind,
      pos: { ...e.pos }, prev: { ...e.pos },
      vel: { x: rnds(w) * 4, y: rnds(w) * 4, z: -w.speed * 0.55 },
      life: 14, chain: 0,
    });
  }

  if (e.kind === "asteroid" && e.size > 1) {
    const n = e.size === 3 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const c = makeEnemy(w, "asteroid", e.pos);
      c.size = e.size - 1;
      setAsteroidSize(c);
      const a = rnd(w) * 6.283;
      c.exit = { x: Math.cos(a) * (6 + rnd(w) * 7), y: Math.sin(a) * (6 + rnd(w) * 7), z: rnds(w) * 10 };
      c.pos.x += Math.cos(a) * 1.5; c.pos.y += Math.sin(a) * 1.5;
      c.prev = { ...c.pos };
      w.enemies.push(c);
    }
  }

  if (e.kind === "mine") {
    // blast: hurts you, and lights the fuse on every mine nearby (chain reaction)
    const r2 = T.mineBlastRadius * T.mineBlastRadius;
    const sx = w.ship.pos.x - e.pos.x, sy = w.ship.pos.y - e.pos.y, sz = -e.pos.z;
    if (sx * sx + sy * sy + sz * sz < r2) damagePlayer(w, T.mineDamage, T, e.pos.x, e.pos.y);
    for (const o of w.enemies) {
      if (!o.alive || o === e) continue;
      const dx = o.pos.x - e.pos.x, dy = o.pos.y - e.pos.y, dz = o.pos.z - e.pos.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r2 * 2.2) continue;
      if (o.kind === "mine") { if (o.fuse <= 0) o.fuse = 0.07 + rnd(w) * 0.12; }
      else if (d2 < r2) damageEnemy(w, o, 5, T);
    }
  }

  if (e.kind === "bossPod") {
    let left = 0;
    for (const o of w.enemies) if (o.alive && o.kind === "bossPod") left++;
    w.hitstop = Math.max(w.hitstop, 0.05);
    if (left === 0 && w.boss.phase === 1) {
      w.boss.phase = 2; w.boss.attack = 0; w.boss.attackT = -2.2; w.boss.beam = 0;
      const core = w.enemies.find((o) => o.id === w.boss.id);
      if (core) core.shielded = false;
      w.events.push({ kind: "bossPhase", a: 2 });
    }
  }
  if (e.kind === "gunship") w.hitstop = Math.max(w.hitstop, 0.045);
}

export function setAsteroidSize(e: Enemy) {
  e.radius = 1.5 + e.size * 1.6;
  e.hp = e.maxHp = e.size === 1 ? 2 : e.size === 2 ? 7 : 16;
}

/** Splash damage from a detonation at p. */
export function blast(w: World, p: Vec3, radius: number, dmg: number, T: Tuning) {
  for (const e of w.enemies) {
    if (!e.alive) continue;
    const dx = e.pos.x - p.x, dy = e.pos.y - p.y, dz = e.pos.z - p.z;
    const r = radius + e.radius;
    if (dx * dx + dy * dy + dz * dz <= r * r) {
      w.stats.hits++;
      damageEnemy(w, e, dmg, T);
    }
  }
}

export function damagePlayer(w: World, amount: number, T: Tuning, fromX: number, fromY: number) {
  const pl = w.player;
  if (!pl.alive || pl.invuln > 0 || w.director.warpT >= 0) return;
  if (w.mode !== "playing" && w.mode !== "attract") return;
  pl.invuln = T.hitInvuln;
  pl.hitT = 0;
  pl.shieldDelay = T.shieldRegenDelay;
  const dx = fromX - w.ship.pos.x, dy = fromY - w.ship.pos.y;

  // the title-screen demo pilot is immortal: all the flash, none of the dying
  if (w.mode === "attract") {
    w.events.push({ kind: "playerHit", a: amount, b: 1, x: dx, y: dy });
    return;
  }

  w.stats.damage += amount;
  if (w.stats.combo > 0) {
    if (w.stats.mult > 1) w.events.push({ kind: "comboLost" });
    w.stats.combo = 0; w.stats.mult = 1; w.stats.comboT = 0;
  }

  if (pl.shield > 0) {
    pl.shield -= amount;
    w.events.push({ kind: "playerHit", a: amount, b: 1, x: dx, y: dy });
    if (pl.shield <= 0) {
      // overflow bleeds into the hull at half strength
      pl.hull += pl.shield * 0.5;
      pl.shield = 0;
      pl.shieldDown = true;
      w.events.push({ kind: "shieldBreak" });
    }
  } else {
    pl.hull -= amount;
    w.events.push({ kind: "playerHit", a: amount, b: 0, x: dx, y: dy });
  }

  if (pl.hull <= 0) {
    pl.hull = 0;
    pl.alive = false;
    pl.deadT = 0;
    w.mode = "dying";
    w.slowmo = 1.2;
    w.hitstop = 0.08;
    w.lock.locks.length = 0;
    w.events.push({ kind: "playerDie", x: w.ship.pos.x, y: w.ship.pos.y, z: 0 });
  }
}
