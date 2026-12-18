// collision.ts — hit detection, detonation, and AOE.
//   gatling          : single-target; swept test, so it can't tunnel at any sim rate.
//   artillery/rocket : detonate on a proximity fuse OR when life runs out (airburst),
//                      dealing AOE damage and emitting an impact event.
//   enemy bolts      : hurt the ship — unless it is mid barrel-roll, which bats them back.
//   bodies           : flying into an enemy or a rock costs shield.
import type { World, Projectile, Bolt, Vec3 } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { hurtEnemy, hurtShip, hurtAsteroid, breakAsteroid, aoe } from "./damage.ts";
import { randSigned } from "./rng.ts";

const TRACER_RADIUS = 0.7; // generous: the gatling should feel like it connects
const NEAR_MISS = 4.5; // a bolt passing this close without hitting earns a whoosh

export function updateCollisions(w: World, _dt: number, T: Tuning) {
  playerShots(w, T);
  enemyBolts(w, T);
  bodies(w, T);
  cleanup(w);
}

// ── player projectiles ──────────────────────────────────────────────────────
function playerShots(w: World, T: Tuning) {
  for (const p of w.projectiles) {
    if (p.detonated) continue;

    if (p.kind === "gatling") {
      // nearest thing along this tick's path wins: an enemy, else a rock
      let bestT = 2;
      let hitEnemy = -1, hitRock = -1;
      for (let i = 0; i < w.enemies.length; i++) {
        const e = w.enemies[i];
        if (!e.alive) continue;
        const t = sweep(p.prev, p.pos, e.prev, e.pos, e.radius + TRACER_RADIUS);
        if (t < bestT) { bestT = t; hitEnemy = i; }
      }
      for (let i = 0; i < w.asteroids.length; i++) {
        const a = w.asteroids[i];
        if (!a.alive) continue;
        const t = sweep(p.prev, p.pos, a.prev, a.pos, a.radius);
        if (t < bestT) { bestT = t; hitRock = i; hitEnemy = -1; }
      }
      if (bestT <= 1) {
        const hx = p.prev.x + (p.pos.x - p.prev.x) * bestT;
        const hy = p.prev.y + (p.pos.y - p.prev.y) * bestT;
        const hz = p.prev.z + (p.pos.z - p.prev.z) * bestT;
        if (hitEnemy >= 0) {
          const e = w.enemies[hitEnemy];
          if (!e.armored) w.mission.stats.shotsHit += 1;
          hurtEnemy(w, e, p.damage, "gatling", T, hx, hy, hz);
        } else if (hitRock >= 0) {
          hurtAsteroid(w, w.asteroids[hitRock], p.damage, hx, hy, hz);
        }
        p.detonated = true;
      }
      continue;
    }

    // AOE kinds: proximity fuse, rock contact, or airburst at end of life
    const fuse = p.kind === "artillery" ? T.artilleryFuseRadius : T.rocketFuseRadius;
    let tripped = -1;
    let hit = false;
    for (let i = 0; i < w.enemies.length; i++) {
      const e = w.enemies[i];
      if (!e.alive) continue;
      if (sweep(p.prev, p.pos, e.prev, e.pos, e.radius + fuse) <= 1) { hit = true; tripped = i; break; }
    }
    if (!hit) {
      for (const a of w.asteroids) {
        if (!a.alive) continue;
        if (sweep(p.prev, p.pos, a.prev, a.pos, a.radius + 0.8) <= 1) { hit = true; break; }
      }
    }
    if (hit || p.life <= 0) detonate(w, p, tripped, T);
  }
}

function detonate(w: World, p: Projectile, trippedBy: number, T: Tuning) {
  p.detonated = true;
  const arty = p.kind === "artillery";
  w.events.push({ kind: arty ? "artyImpact" : "rocketImpact", x: p.pos.x, y: p.pos.y, z: p.pos.z, radius: p.aoeRadius });
  // the artillery shell also punches whatever tripped its fuse
  // (the spark belongs where the shell burst, not at the centre of whatever it hit)
  if (arty && trippedBy >= 0) hurtEnemy(w, w.enemies[trippedBy], T.artilleryDirectDamage, "artillery", T, p.pos.x, p.pos.y, p.pos.z);
  aoe(w, p.pos.x, p.pos.y, p.pos.z, p.aoeRadius, p.damage, p.kind, T);
}

// ── enemy fire ──────────────────────────────────────────────────────────────
function enemyBolts(w: World, T: Tuning) {
  const ship = w.ship;
  for (const b of w.bolts) {
    if (b.life <= 0) continue;

    if (b.deflected) {
      // batted back: it is ours now
      for (const e of w.enemies) {
        if (!e.alive) continue;
        if (sweep(b.prev, b.pos, e.prev, e.pos, e.radius + b.radius) <= 1) {
          hurtEnemy(w, e, 3, "deflect", T, b.pos.x, b.pos.y, b.pos.z);
          b.life = 0;
          break;
        }
      }
      continue;
    }

    // rocks are cover
    let blocked = false;
    for (const a of w.asteroids) {
      if (!a.alive) continue;
      if (sweep(b.prev, b.pos, a.prev, a.pos, a.radius) <= 1) { blocked = true; break; }
    }
    if (blocked) { b.life = 0; continue; }

    if (!ship.alive) continue;
    // did it cross the ship's plane this tick? (the ship's body spans a little in z)
    if (b.prev.z > -1.5 && b.pos.z <= 1.5) {
      // lateral distance at the moment it is level with the ship
      const span = b.prev.z - b.pos.z;
      const k = span > 1e-6 ? Math.min(1, Math.max(0, b.prev.z / span)) : 1;
      const bx = b.prev.x + (b.pos.x - b.prev.x) * k;
      const by = b.prev.y + (b.pos.y - b.prev.y) * k;
      const d = Math.hypot(bx - ship.pos.x, by - ship.pos.y);
      if (d <= T.shipRadius + b.radius) {
        if (ship.rolling && T.rollDeflects) {
          deflect(w, b);
        } else if (hurtShip(w, b.damage, "bolt", T)) {
          b.life = 0;
        }
      } else if (d <= T.shipRadius + b.radius + NEAR_MISS && b.prev.z > 0 && b.pos.z <= 0) {
        w.events.push({ kind: "nearMiss", x: bx, y: by, z: 0 });
      }
    }
  }
}

function deflect(w: World, b: Bolt) {
  const speed = Math.hypot(b.vel.x, b.vel.y, b.vel.z) * 1.7;
  // back the way it came, with a little scatter
  let dx = -b.vel.x + randSigned(w) * 10;
  let dy = -b.vel.y + randSigned(w) * 10;
  let dz = Math.abs(b.vel.z);
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len; dy /= len; dz /= len;
  b.vel.x = dx * speed; b.vel.y = dy * speed; b.vel.z = dz * speed;
  b.pos.z = Math.max(b.pos.z, 1.6);
  b.prev.x = b.pos.x; b.prev.y = b.pos.y; b.prev.z = b.pos.z;
  b.deflected = true;
  b.life = 3;
  w.mission.stats.deflects += 1;
  w.score += 25;
  w.events.push({ kind: "deflect", x: b.pos.x, y: b.pos.y, z: b.pos.z });
}

// ── bodies: ramming enemies, clipping rocks ─────────────────────────────────
function bodies(w: World, T: Tuning) {
  const ship = w.ship;
  if (!ship.alive) return;

  for (const e of w.enemies) {
    if (!e.alive || e.parentId !== null) continue; // hull-mounted parts never reach the ship
    if (Math.abs(e.pos.z) > e.radius + 1.2) continue;
    const d = Math.hypot(e.pos.x - ship.pos.x, e.pos.y - ship.pos.y);
    if (d > e.radius * 0.85 + T.shipRadius) continue;
    if (hurtShip(w, T.ramDamage, "ram", T)) {
      hurtEnemy(w, e, 4, "ram", T);
      shove(w, e.pos.x, e.pos.y, 26);
    }
  }

  for (const a of w.asteroids) {
    if (!a.alive) continue;
    if (Math.abs(a.pos.z) > a.radius * 0.8 + 1.2) continue;
    const d = Math.hypot(a.pos.x - ship.pos.x, a.pos.y - ship.pos.y);
    if (d > a.radius * 0.85 + T.shipRadius) continue;
    if (hurtShip(w, T.asteroidDamage, "asteroid", T)) {
      shove(w, a.pos.x, a.pos.y, 34);
      if (a.radius < 4) breakAsteroid(w, a, false);
    }
  }
}

/** Knock the ship away from (x, y). */
function shove(w: World, x: number, y: number, speed: number) {
  const s = w.ship;
  let dx = s.pos.x - x, dy = s.pos.y - y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) { dx = 0; dy = 1; } else { dx /= len; dy /= len; }
  s.vel.x += dx * speed;
  s.vel.y += dy * speed;
}

// ── swept sphere test ───────────────────────────────────────────────────────
/**
 * Point moving a0→a1 against a sphere of radius r moving b0→b1 over the same
 * tick. Returns the fraction of the tick (0..1) at first contact, or 2 for a miss.
 */
function sweep(a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3, r: number): number {
  // work in the sphere's frame: the point travels from s to s + d
  const sx = a0.x - b0.x, sy = a0.y - b0.y, sz = a0.z - b0.z;
  const dx = a1.x - b1.x - sx, dy = a1.y - b1.y - sy, dz = a1.z - b1.z - sz;
  const c = sx * sx + sy * sy + sz * sz - r * r;
  if (c <= 0) return 0; // already inside
  const a = dx * dx + dy * dy + dz * dz;
  if (a < 1e-12) return 2;
  const b = sx * dx + sy * dy + sz * dz;
  if (b >= 0) return 2; // moving away
  const disc = b * b - a * c;
  if (disc < 0) return 2;
  const t = (-b - Math.sqrt(disc)) / a;
  return t <= 1 ? t : 2;
}

// ── cleanup (in place: no per-tick garbage) ─────────────────────────────────
function cleanup(w: World) {
  compact(w.projectiles, (p) => !p.detonated && p.life > 0 && p.pos.z < 700 && p.pos.z > -30);
  compact(w.bolts, (b) => b.life > 0 && b.pos.z > -30 && b.pos.z < 500);
  compact(w.enemies, (e) => e.alive);
  compact(w.asteroids, (a) => a.alive);
}

export function compact<T>(arr: T[], keep: (item: T) => boolean) {
  let n = 0;
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (keep(item)) arr[n++] = item;
  }
  arr.length = n;
}
