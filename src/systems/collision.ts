// collision.ts — hit detection, detonation, and AOE.
//   gatling  : single-target, removed on hit or when it expires.
//   artillery/rocket : detonate on contact OR when life runs out (airburst),
//                      dealing AOE damage and emitting an impact event.
import type { World, Projectile } from "../world.ts";
import type { Tuning } from "../tuning.ts";

const GATLING_HIT = 5;
const CONTACT = 6; // proximity that triggers an AOE detonation

export function updateCollisions(w: World, _dt: number, _T: Tuning) {
  for (const p of w.projectiles) {
    if (p.detonated) continue;

    if (p.kind === "gatling") {
      for (const e of w.enemies) {
        if (!e.alive) continue;
        if (dist2(e, p) <= GATLING_HIT * GATLING_HIT) {
          damage(w, e, p.damage);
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
      if (dist2(e, p) <= CONTACT * CONTACT) { hit = true; break; }
    }
    if (hit || p.life <= 0) detonate(w, p);
  }

  // cleanup
  w.projectiles = w.projectiles.filter(
    (p) => !p.detonated && p.pos.z > -20 && (p.aoeRadius > 0 || p.life > 0),
  );
}

function detonate(w: World, p: Projectile) {
  p.detonated = true;
  w.events.push({
    kind: p.kind === "artillery" ? "artyImpact" : "rocketImpact",
    x: p.pos.x, y: p.pos.y, z: p.pos.z,
  });
  const r2 = p.aoeRadius * p.aoeRadius;
  for (const e of w.enemies) {
    if (!e.alive) continue;
    if (dist2(e, p) <= r2) damage(w, e, p.damage);
  }
}

function damage(w: World, e: { hp: number; alive: boolean; hitFlash: number }, amount: number) {
  e.hp -= amount;
  e.hitFlash = 0.12;
  if (e.hp <= 0) { e.alive = false; w.score += 1; }
}

function dist2(e: { pos: { x: number; y: number; z: number } }, p: Projectile) {
  const dx = e.pos.x - p.pos.x, dy = e.pos.y - p.pos.y, dz = e.pos.z - p.pos.z;
  return dx * dx + dy * dy + dz * dz;
}
