// collision.ts — everything that touches something else.
//   your shots  : gatling = single target; artillery/rocket = detonate + AOE
//   their bolts : hit you, unless you're mid-roll — then they get batted back
//   bodies      : ramming hurts both of you
//   pickups     : drift toward you when close; rings want to be flown through
import type { World, Projectile, Enemy, Vec3 } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { KIND, damageEnemy, damagePlayer, blast, killEnemy } from "./combat.ts";

const SHIP_R = 1.5;

export function updateCollisions(w: World, dt: number, T: Tuning) {
  const ship = w.ship;
  const pl = w.player;

  // ── your projectiles vs enemies ──
  for (const p of w.projectiles) {
    if (p.detonated) continue;
    const aoe = p.aoeRadius > 0;
    const pr = aoe ? 2.2 : 0.7;
    let hit: Enemy | null = null;
    for (const e of w.enemies) {
      if (!e.alive) continue;
      // cheap reject on z before the swept test
      const r = e.radius + pr;
      if (e.pos.z + r < Math.min(p.prev.z, p.pos.z) || e.pos.z - r > Math.max(p.prev.z, p.pos.z)) continue;
      if (segDist2(p.prev, p.pos, e.pos) <= r * r) { hit = e; break; }
    }
    if (aoe) {
      if (hit || p.life <= 0) detonate(w, p, T);
    } else if (hit) {
      p.detonated = true;
      w.stats.hits++;
      const killed = damageEnemy(w, hit, p.damage, T);
      if (!killed) w.events.push({ kind: "enemyHit", x: p.pos.x, y: p.pos.y, z: hit.pos.z - hit.radius * 0.6, a: hit.shielded ? 1 : 0 });
    }
  }
  w.projectiles = w.projectiles.filter(
    (p) => !p.detonated && p.pos.z > -20 && p.pos.z < 480 && p.life > 0,
  );

  // ── enemy bolts vs you ──
  const deflectR2 = T.rollDeflectRadius * T.rollDeflectRadius;
  for (const b of w.bolts) {
    b.prev.x = b.pos.x; b.prev.y = b.pos.y; b.prev.z = b.pos.z;
    b.pos.x += b.vel.x * dt; b.pos.y += b.vel.y * dt; b.pos.z += b.vel.z * dt;
    b.life -= dt;
    if (b.life <= 0 || !pl.alive) continue;
    if (b.pos.z > 6 || b.prev.z < -6) continue;
    const dx = b.pos.x - ship.pos.x, dy = b.pos.y - ship.pos.y;
    const d2 = dx * dx + dy * dy;
    if (ship.rolling && d2 < deflectR2 && b.pos.z < 5) {
      // batted back: becomes your shot, aimed at whatever is nearest ahead
      b.life = 0;
      deflect(w, b.pos, T);
      continue;
    }
    const r = b.radius + SHIP_R;
    if (b.pos.z <= 1.5 && b.prev.z >= -1.5 && d2 < r * r) {
      b.life = 0;
      damagePlayer(w, b.damage, T, b.pos.x, b.pos.y);
    }
  }
  w.bolts = w.bolts.filter((b) => b.life > 0 && b.pos.z > -25);

  // ── bodies vs you ──
  if (pl.alive) {
    for (const e of w.enemies) {
      if (!e.alive || e.pos.z > 12 || e.pos.z < -8) continue;
      const dx = e.pos.x - ship.pos.x, dy = e.pos.y - ship.pos.y, dz = e.pos.z;
      const r = e.radius * 0.85 + SHIP_R;
      if (dx * dx + dy * dy + dz * dz > r * r) continue;
      const d = KIND[e.kind];
      if (e.kind === "mine") { killEnemy(w, e, T, false); continue; }
      if (pl.invuln > 0 && e.kind !== "missile") continue;
      damagePlayer(w, e.kind === "asteroid" ? d.ram + e.size * 6 : d.ram, T, e.pos.x, e.pos.y);
      // shove the ship off whatever it hit
      const l = Math.hypot(dx, dy) || 1;
      ship.vel.x -= (dx / l) * 22; ship.vel.y -= (dy / l) * 22;
      if (e.kind === "missile" || e.kind === "drone" || (e.kind === "asteroid" && e.size < 3)) killEnemy(w, e, T, false);
      else damageEnemy(w, e, 6, T);
    }
  }

  // ── pickups ──
  for (const p of w.pickups) {
    p.prev.x = p.pos.x; p.prev.y = p.pos.y; p.prev.z = p.pos.z;
    p.life -= dt;
    const dx = ship.pos.x - p.pos.x, dy = ship.pos.y - p.pos.y;
    if (p.kind === "ring") {
      p.pos.z -= w.speed * dt; // rings are fixed in space
      if (p.prev.z > 0 && p.pos.z <= 0 && pl.alive) {
        const d = w.director;
        if (dx * dx + dy * dy < 7.2 * 7.2) {
          d.ringHits++;
          const pts = 150 * d.ringHits;
          w.stats.score += pts;
          pl.energy = Math.min(1, pl.energy + 0.2);
          w.events.push({ kind: "ringPass", x: p.pos.x, y: p.pos.y, z: 0, a: d.ringHits, b: pts });
          if (d.ringHits === d.ringTotal) {
            w.stats.score += 2500;
            pl.shield = T.shieldMax; pl.shieldDown = false;
            w.events.push({ kind: "ringPerfect", a: 2500 });
          }
        } else {
          w.events.push({ kind: "ringMiss" });
        }
        p.life = 0;
      }
      continue;
    }
    // magnet
    const dz = -p.pos.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    if (d < 22 && pl.alive) {
      const pull = (1 - d / 22) * 260;
      p.vel.x += (dx / d) * pull * dt; p.vel.y += (dy / d) * pull * dt;
    }
    p.vel.x *= Math.exp(-1.2 * dt); p.vel.y *= Math.exp(-1.2 * dt);
    p.pos.x += p.vel.x * dt; p.pos.y += p.vel.y * dt; p.pos.z += p.vel.z * dt;
    if (d < 4.2 && pl.alive) {
      p.life = 0;
      if (p.kind === "repair") {
        pl.hull = Math.min(T.hullMax, pl.hull + 22);
        pl.shield = Math.min(T.shieldMax, pl.shield + 20);
      } else {
        w.weapons.rockets = Math.min(T.rocketMax, w.weapons.rockets + 2);
      }
      w.stats.score += 50;
      w.events.push({ kind: "pickup", a: p.kind === "repair" ? 0 : 1, x: p.pos.x, y: p.pos.y, z: 0 });
    }
  }
  w.pickups = w.pickups.filter((p) => p.life > 0 && p.pos.z > -20);
}

function detonate(w: World, p: Projectile, T: Tuning) {
  p.detonated = true;
  w.events.push({
    kind: p.kind === "artillery" ? "artyImpact" : "rocketImpact",
    x: p.pos.x, y: p.pos.y, z: p.pos.z,
  });
  blast(w, p.pos, p.aoeRadius, p.damage, T);
}

function deflect(w: World, at: Vec3, T: Tuning) {
  let best: Enemy | null = null, bd = 1e9;
  for (const e of w.enemies) {
    if (!e.alive || e.pos.z < 15 || e.shielded || e.kind === "asteroid" || e.kind === "mine") continue;
    const d = Math.hypot(e.pos.x - at.x, e.pos.y - at.y, e.pos.z);
    if (d < bd) { bd = d; best = e; }
  }
  let dx = 0, dy = 0, dz = 1;
  if (best) {
    const l = bd || 1;
    dx = (best.pos.x - at.x) / l; dy = (best.pos.y - at.y) / l; dz = best.pos.z / l;
  }
  const v = 300;
  w.projectiles.push({
    id: w.nextId++, kind: "deflect",
    pos: { x: at.x, y: at.y, z: 2 }, prev: { x: at.x, y: at.y, z: 2 },
    vel: { x: dx * v, y: dy * v, z: dz * v },
    life: 1.4, age: 0, homingId: 0, aoeRadius: 0, damage: 4, detonated: false,
  });
  w.stats.score += 25;
  w.events.push({ kind: "deflect", x: at.x, y: at.y, z: 2 });
}

/** squared distance from point c to segment a→b */
function segDist2(a: Vec3, b: Vec3, c: Vec3): number {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  let t = l2 > 0 ? (acx * abx + acy * aby + acz * abz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = a.x + abx * t - c.x, dy = a.y + aby * t - c.y, dz = a.z + abz * t - c.z;
  return dx * dx + dy * dy + dz * dz;
}
