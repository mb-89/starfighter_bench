// collision.ts — everything that touches everything.
//   player shots → enemies (single-target tracers, AOE shells/rockets)
//   enemy bullets → player (or get batted back by a barrel roll)
//   player ↔ enemy bodies, mines, terrain obstacles, pickups
import type { World, Projectile, Enemy } from "../world.ts";
import { GROUND_Y } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { damageEnemy, damagePlayer, mineBlast } from "./combat.ts";

const CONTACT = 3.5; // extra proximity that triggers an AOE detonation
const SHIP_R = 1.6; // the hitbox is smaller than the model, on purpose

export function updateCollisions(w: World, _dt: number, T: Tuning) {
  // ── player projectiles ──
  for (const p of w.projectiles) {
    if (p.detonated) continue;

    if (p.kind === "gatling" || p.kind === "deflect") {
      for (const e of w.enemies) {
        if (!e.alive) continue;
        const r = e.radius + 1.6;
        if (dist2(e, p) <= r * r) {
          if (!e.invuln) w.stats.hits += p.kind === "gatling" ? 1 : 0;
          damageEnemy(w, T, e, p.damage);
          p.detonated = true;
          break;
        }
      }
      continue;
    }

    // AOE kinds: detonate on contact or airburst at end of life
    let hit = false;
    for (const e of w.enemies) {
      if (!e.alive) continue;
      const r = e.radius + CONTACT;
      if (dist2(e, p) <= r * r) { hit = true; break; }
    }
    if (hit || p.life <= 0) detonate(w, T, p);
  }
  w.projectiles = w.projectiles.filter(
    (p) => !p.detonated && p.pos.z > -20 && p.pos.z < 700 && (p.aoeRadius > 0 || p.life > 0),
  );

  const s = w.ship;
  if (!s.alive || w.mode !== "playing") return;
  const sx = s.pos.x, sy = s.pos.y;

  // ── enemy bullets vs the ship (barrel roll bats them back) ──
  for (const b of w.bullets) {
    if (b.life <= 0) continue;
    // swept test along this tick's motion so fast needles can't tunnel through
    const d = segPointDist(b.prev, b.pos, sx, sy, 0);
    if (s.rolling && d < T.deflectRadius) {
      b.life = 0;
      w.stats.deflects += 1;
      w.events.push({ kind: "deflect", x: b.pos.x, y: b.pos.y, z: b.pos.z });
      const tgt = nearestAhead(w, b.pos.x, b.pos.y);
      let dx = 0, dy = 0, dz = 1;
      if (tgt) { dx = tgt.pos.x - b.pos.x; dy = tgt.pos.y - b.pos.y; dz = Math.max(10, tgt.pos.z - b.pos.z); }
      const len = Math.hypot(dx, dy, dz) || 1;
      w.projectiles.push({
        id: w.nextId++, kind: "deflect", detonated: false,
        pos: { ...b.pos }, prev: { ...b.pos },
        vel: { x: (dx / len) * T.deflectSpeed, y: (dy / len) * T.deflectSpeed, z: (dz / len) * T.deflectSpeed + w.speed },
        life: 1.6, homingId: null, aoeRadius: 0, damage: T.deflectDamage,
      });
      continue;
    }
    if (d < b.radius + SHIP_R) {
      b.life = 0;
      damagePlayer(w, T, T.bulletDamage, b.pos);
    }
  }

  // ── ramming enemies / mines ──
  for (const e of w.enemies) {
    if (!e.alive) continue;
    const dx = e.pos.x - sx, dy = e.pos.y - sy, dz = e.pos.z;
    if (e.kind === "mine") {
      if (Math.hypot(dx, dy, dz) < 7) {
        e.alive = false;
        mineBlast(w, T, e.pos, true);
      }
      continue;
    }
    const r = e.radius + SHIP_R;
    if (dx * dx + dy * dy + dz * dz < r * r) {
      if (damagePlayer(w, T, T.ramDamage, e.pos)) {
        damageEnemy(w, T, e, 3);
        s.vel.x -= Math.sign(dx || 1) * 30;
        s.vel.y -= Math.sign(dy || 1) * 20;
      }
    }
  }

  // ── terrain obstacles ──
  for (const o of w.obstacles) {
    if (o.scraped) continue;
    if (Math.abs(o.z) > o.r + 1.2) continue;
    let hit = false;
    if (o.kind === "spire") {
      hit = Math.abs(sx - o.x) < o.r + 1.0 && sy < o.top && sy > GROUND_Y;
      if (hit) s.vel.x += Math.sign(sx - o.x || 1) * 38;
    } else {
      hit = Math.abs(sy - o.y) < o.r + 0.9 && Math.abs(sx - o.x) < o.half;
      if (hit) s.vel.y += Math.sign(sy - o.y || 1) * 32;
    }
    if (hit) {
      o.scraped = true;
      w.events.push({ kind: "scrape", x: sx, y: sy, z: 0 });
      damagePlayer(w, T, T.obstacleDamage, { x: o.kind === "spire" ? o.x : sx, y: o.kind === "beam" ? o.y : sy, z: 0 });
    }
  }

  // ── pickups ──
  for (const p of w.pickups) {
    if (Math.hypot(p.pos.x - sx, p.pos.y - sy, p.pos.z) < 4.5) {
      p.pos.z = -999; // removed next filter
      if (p.kind === "repair") {
        s.shield = Math.min(T.shieldMax, s.shield + T.repairAmount);
        if (s.shield >= T.lowShield) w.lowShieldWarned = false;
      } else {
        w.weapons.rockets = Math.min(T.rocketMax + 1, w.weapons.rockets + 1);
      }
      w.score += 200;
      w.events.push({ kind: "pickup", tag: p.kind, x: sx, y: sy, z: 0 });
    }
  }
  w.pickups = w.pickups.filter((p) => p.pos.z > -100);
}

function detonate(w: World, T: Tuning, p: Projectile) {
  p.detonated = true;
  w.events.push({
    kind: p.kind === "artillery" ? "artyImpact" : "rocketImpact",
    x: p.pos.x, y: p.pos.y, z: p.pos.z,
  });
  const r2 = p.aoeRadius * p.aoeRadius;
  let kills = 0;
  // snapshot: AOE can trigger mine chains which push into w.enemies
  for (const e of [...w.enemies]) {
    if (!e.alive) continue;
    if (dist2(e, p) <= r2 && damageEnemy(w, T, e, p.damage)) kills += 1;
  }
  if (kills >= 3) {
    const bonus = kills * 150;
    w.score += bonus;
    w.events.push({ kind: "multikill", n: kills, x: p.pos.x, y: p.pos.y, z: p.pos.z, s: bonus });
  }
}

function nearestAhead(w: World, x: number, y: number): Enemy | null {
  let best: Enemy | null = null, bd = Infinity;
  for (const e of w.enemies) {
    if (!e.alive || e.invuln || e.pos.z < 5) continue;
    const d = Math.hypot(e.pos.x - x, e.pos.y - y) + e.pos.z * 0.15;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function segPointDist(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, px: number, py: number, pz: number) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  let t = l2 > 0 ? ((px - a.x) * abx + (py - a.y) * aby + (pz - a.z) * abz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(a.x + abx * t - px, a.y + aby * t - py, a.z + abz * t - pz);
}

function dist2(e: { pos: { x: number; y: number; z: number } }, p: Projectile) {
  const dx = e.pos.x - p.pos.x, dy = e.pos.y - p.pos.y, dz = e.pos.z - p.pos.z;
  return dx * dx + dy * dy + dz * dz;
}
