// enemies.ts — placeholder targets: spawn by distance, weave, scroll toward you.
import type { World, Enemy } from "../world.ts";
import type { Tuning } from "../tuning.ts";

export function updateEnemies(w: World, dt: number, T: Tuning) {
  // ── spawn on a distance cadence ──
  while (w.distance - w.lastSpawnDistance >= T.spawnEveryMeters) {
    w.lastSpawnDistance += T.spawnEveryMeters;
    spawn(w, T);
  }

  // ── move ──
  for (const e of w.enemies) {
    if (!e.alive) continue;
    e.pos.z -= w.speed * dt; // scroll toward the ship
    e.phase += dt * T.enemyDriftFreq;
    e.pos.x = e.baseX + Math.sin(e.phase) * T.enemyDriftAmp;
    e.pos.y = e.baseY + Math.cos(e.phase * 0.7) * T.enemyDriftAmp * 0.5;
    if (e.hitFlash > 0) e.hitFlash -= dt;
  }
  // despawn ones that passed the ship
  w.enemies = w.enemies.filter((e) => e.alive && e.pos.z > -18);
}

function spawn(w: World, T: Tuning) {
  const baseX = (Math.random() * 2 - 1) * T.boxHalfWidth * 1.1;
  const baseY = (Math.random() * 2 - 1) * T.boxHalfHeight * 1.1;
  const e: Enemy = {
    id: w.nextId++,
    pos: { x: baseX, y: baseY, z: 260 },
    prev: { x: baseX, y: baseY, z: 260 },
    baseX,
    baseY,
    hp: T.enemyHp,
    alive: true,
    phase: Math.random() * Math.PI * 2,
    hitFlash: 0,
  };
  w.enemies.push(e);
}
