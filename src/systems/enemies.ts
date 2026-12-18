// enemies.ts — the Shard swarm: spawning, movement patterns, and enemy fire.
// Also integrates everything else that lives "out in the world": enemy bullets,
// terrain obstacles and pickups (they all just scroll and drift).
import type { World, Enemy, EnemyKind, Obstacle } from "../world.ts";
import { rand, randRange } from "../world.ts";
import type { Tuning } from "../tuning.ts";

interface KindDef { hp: number; radius: number; score: number; }
const KINDS: Record<EnemyKind, KindDef> = {
  drone: { hp: 2, radius: 2.4, score: 100 },
  lancer: { hp: 4, radius: 2.6, score: 250 },
  gunship: { hp: 14, radius: 5, score: 600 },
  mine: { hp: 1, radius: 2.2, score: 50 },
  bossNode: { hp: 28, radius: 3.8, score: 1500 },
  bossCore: { hp: 110, radius: 8.5, score: 12000 },
};

export interface SpawnOpts {
  x?: number; y?: number; z?: number;
  amp?: number; phase?: number; holdZ?: number; side?: number; fireCd?: number;
}

export function spawnEnemy(w: World, T: Tuning, kind: EnemyKind, pattern: string, o: SpawnOpts = {}): Enemy {
  const d = KINDS[kind];
  let hp = d.hp;
  if (kind === "bossNode") hp = T.bossNodeHp;
  if (kind === "bossCore") hp = T.bossCoreHp;
  const x = o.x ?? 0, y = o.y ?? 0, z = o.z ?? 280;
  const e: Enemy = {
    id: w.nextId++, kind, pattern,
    pos: { x, y, z }, prev: { x, y, z }, vel: { x: 0, y: 0, z: 0 },
    baseX: x, baseY: y,
    phase: o.phase ?? rand(w) * Math.PI * 2,
    amp: o.amp ?? T.enemyDriftAmp,
    holdZ: o.holdZ ?? 90,
    side: o.side ?? 1,
    hp, maxHp: hp, alive: true, invuln: false,
    radius: d.radius, score: d.score,
    t: 0, state: 0, stateT: 0,
    fireCd: o.fireCd ?? randRange(w, 1.2, 3.5),
    burst: 0, hitFlash: 0, spin: rand(w) * 6,
  };
  w.enemies.push(e);
  w.stats.spawned += 1;
  return e;
}

export function spawnObstacle(w: World, o: Partial<Obstacle> & { kind: Obstacle["kind"] }): Obstacle {
  const ob: Obstacle = {
    id: w.nextId++, kind: o.kind,
    x: o.x ?? 0, y: o.y ?? 0, z: o.z ?? 300, prevZ: o.z ?? 300,
    r: o.r ?? 3, top: o.top ?? 40, half: o.half ?? 40,
    scraped: false, seed: rand(w),
  };
  w.obstacles.push(ob);
  return ob;
}

// ── per-frame update ─────────────────────────────────────────────────────────
export function updateEnemies(w: World, dt: number, T: Tuning) {
  for (const e of w.enemies) {
    if (!e.alive) continue;
    e.t += dt;
    e.stateT += dt;
    e.spin += dt;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.kind === "bossCore" || e.kind === "bossNode") continue; // boss.ts drives these
    move(w, e, dt, T);
    if (w.mode === "playing" && w.ship.alive) fire(w, e, dt, T);
  }
  w.enemies = w.enemies.filter((e) => {
    if (!e.alive) return false;
    if (e.kind === "bossCore" || e.kind === "bossNode") return true;
    if (e.pattern === "lancer" && e.state === 0) return true; // still arriving from behind
    return e.pos.z > -25 && e.pos.z < 620 && e.pos.y < 120;
  });

  // ── enemy bullets ──
  for (const b of w.bullets) {
    b.prev.x = b.pos.x; b.prev.y = b.pos.y; b.prev.z = b.pos.z;
    b.pos.x += b.vel.x * dt;
    b.pos.y += b.vel.y * dt;
    b.pos.z += b.vel.z * dt;
    b.life -= dt;
  }
  w.bullets = w.bullets.filter((b) => b.life > 0 && b.pos.z > -14);

  // ── terrain obstacles: anchored to the ground, so they scroll at full speed ──
  for (const o of w.obstacles) {
    o.prevZ = o.z;
    o.z -= w.speed * dt;
  }
  w.obstacles = w.obstacles.filter((o) => o.z > -40);

  // ── pickups: drift with the world, then get magnetised toward the ship ──
  for (const p of w.pickups) {
    p.prev.x = p.pos.x; p.prev.y = p.pos.y; p.prev.z = p.pos.z;
    p.t += dt;
    const dx = w.ship.pos.x - p.pos.x, dy = w.ship.pos.y - p.pos.y, dzp = -p.pos.z;
    const d = Math.hypot(dx, dy, dzp);
    if (d < 34 && w.ship.alive) {
      const pull = 70 * dt / Math.max(d, 1);
      p.pos.x += dx * pull * 1.4;
      p.pos.y += dy * pull * 1.4;
      p.pos.z += dzp * pull;
    } else {
      p.pos.z -= w.speed * 0.7 * dt;
    }
  }
  w.pickups = w.pickups.filter((p) => p.pos.z > -16);
}

function move(w: World, e: Enemy, dt: number, T: Tuning) {
  const p = e.pos;
  switch (e.pattern) {
    case "weave": {
      // drift toward you, weaving gently around a base point
      p.z -= (w.speed + 18) * dt;
      p.x = e.baseX + Math.sin(e.phase + e.t * T.enemyDriftFreq) * e.amp;
      p.y = e.baseY + Math.cos((e.phase + e.t * T.enemyDriftFreq) * 0.7) * e.amp * 0.5;
      break;
    }
    case "snake": {
      // a chain following the same sine path, offset in phase
      p.z -= (w.speed + 26) * dt;
      p.x = e.baseX + Math.sin(e.t * 1.7 + e.phase) * e.amp;
      p.y = e.baseY + Math.sin(e.t * 2.3 + e.phase) * e.amp * 0.35;
      break;
    }
    case "swoop": {
      // enter from off-screen on one side, carve across in front of you
      p.z -= (w.speed + 10) * dt;
      const k = smooth(Math.min(1, e.t / 3.4));
      p.x = e.side * 62 - e.side * 124 * k;
      p.y = e.baseY + Math.sin(k * Math.PI) * 8;
      break;
    }
    case "lancer": {
      // arrive from BEHIND the camera, overtake, turn, attack, then peel away
      if (e.state === 0) {
        p.z += (e.holdZ - p.z) * (1 - Math.exp(-1.5 * dt));
        p.x = e.baseX + Math.sin(e.t * 2.0 + e.phase) * 4;
        p.y = e.baseY + Math.cos(e.t * 1.6 + e.phase) * 2;
        if (e.stateT > 1.8) { e.state = 1; e.stateT = 0; e.fireCd = 0.3 + rand(w) * 0.6; }
      } else if (e.state === 1) {
        p.x = e.baseX + Math.sin(e.t * 1.4 + e.phase) * 9;
        p.y = e.baseY + Math.sin(e.t * 1.9 + e.phase) * 4;
        if (e.stateT > 4.2) { e.state = 2; e.stateT = 0; }
      } else {
        e.vel.z += 140 * dt;
        p.z += e.vel.z * dt;
        p.y += 14 * dt;
      }
      break;
    }
    case "hover": {
      // gunship: approach, hold station ahead of you while firing, then climb out
      if (e.state === 0) {
        p.z += (e.holdZ - p.z) * (1 - Math.exp(-1.1 * dt));
        p.x = e.baseX + Math.sin(e.t * 0.8 + e.phase) * 6;
        p.y = e.baseY;
        if (Math.abs(p.z - e.holdZ) < 6) { e.state = 1; e.stateT = 0; }
      } else if (e.state === 1) {
        p.x = e.baseX + Math.sin(e.t * 0.8 + e.phase) * 12;
        p.y = e.baseY + Math.sin(e.t * 1.3) * 3;
        if (e.stateT > 11) { e.state = 2; e.stateT = 0; }
      } else {
        e.vel.y += 30 * dt;
        p.y += e.vel.y * dt;
        p.z += 40 * dt;
      }
      break;
    }
    case "mine": {
      p.z -= w.speed * dt;
      p.y = e.baseY + Math.sin(e.t * 1.4 + e.phase) * 1.5;
      break;
    }
    default:
      p.z -= w.speed * dt;
  }
}

function fire(w: World, e: Enemy, dt: number, T: Tuning) {
  e.fireCd -= dt * T.enemyFireScale;
  if (e.fireCd > 0) return;
  const z = e.pos.z;
  switch (e.kind) {
    case "drone": {
      if (z > 55 && z < 230 && rand(w) < 0.55) aimed(w, e, T, "orb", 1);
      e.fireCd = randRange(w, 3.5, 6.5);
      break;
    }
    case "lancer": {
      if (e.state !== 1) { e.fireCd = 0.2; return; }
      aimed(w, e, T, "needle", 1.35);
      e.burst += 1;
      if (e.burst >= 3) { e.burst = 0; e.fireCd = 1.6; } else e.fireCd = 0.13;
      break;
    }
    case "gunship": {
      if (e.state !== 1) { e.fireCd = 0.3; return; }
      // alternating: a 3-shot aimed burst, then a 5-orb fan
      if (e.burst < 3) {
        aimed(w, e, T, "orb", 1.05);
        e.burst += 1;
        e.fireCd = 0.14;
      } else {
        fan(w, e, T, 5, 0.22);
        e.burst = 0;
        e.fireCd = 1.9;
      }
      break;
    }
    default:
      e.fireCd = 99;
  }
}

/** Fire one bullet at the ship (with a little lead on its lateral motion). */
export function aimed(w: World, e: { pos: { x: number; y: number; z: number } }, T: Tuning, kind: "orb" | "needle", speedMul: number, spread = 0) {
  const sp = T.enemyBulletSpeed * speedMul;
  const tti = e.pos.z / sp;
  const tx = w.ship.pos.x + w.ship.vel.x * tti * 0.45 + spread;
  const ty = w.ship.pos.y + w.ship.vel.y * tti * 0.45;
  shoot(w, e.pos, tx - e.pos.x, ty - e.pos.y, -e.pos.z, sp, kind);
}

export function fan(w: World, e: { pos: { x: number; y: number; z: number } }, T: Tuning, n: number, spreadRad: number) {
  const sp = T.enemyBulletSpeed * 0.9;
  const bx = w.ship.pos.x - e.pos.x, by = w.ship.pos.y - e.pos.y, bz = -e.pos.z;
  const base = Math.atan2(bx, -bz);
  for (let i = 0; i < n; i++) {
    const a = base + (i - (n - 1) / 2) * spreadRad;
    shoot(w, e.pos, Math.sin(a) * Math.abs(bz), by, -Math.cos(a) * Math.abs(bz), sp, "orb");
  }
}

export function shoot(w: World, from: { x: number; y: number; z: number }, dx: number, dy: number, dz: number, speed: number, kind: "orb" | "needle") {
  const len = Math.hypot(dx, dy, dz) || 1;
  w.bullets.push({
    id: w.nextId++, kind,
    pos: { x: from.x, y: from.y, z: from.z }, prev: { x: from.x, y: from.y, z: from.z },
    vel: { x: (dx / len) * speed, y: (dy / len) * speed, z: (dz / len) * speed },
    life: 6, radius: kind === "orb" ? 1.1 : 0.8, damage: 0,
  });
  if (w.bullets.length % 3 === 1) w.events.push({ kind: "enemyFire", x: from.x, y: from.y, z: from.z, tag: kind });
}

function smooth(t: number) { return t * t * (3 - 2 * t); }
