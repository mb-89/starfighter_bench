// enemies.ts — enemy AI (STUB: weaving darts only; replaced by the full roster).
import type { World, Enemy, EnemyKind } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { rand } from "./rng.ts";
import { killEnemy } from "./damage.ts";

export function spawnEnemy(w: World, kind: EnemyKind, x: number, y: number, z: number, T: Tuning): Enemy {
  const e: Enemy = {
    id: w.nextId++, kind,
    pos: { x, y, z }, prev: { x, y, z }, vel: { x: 0, y: 0, z: 0 },
    hp: T.dartHp, maxHp: T.dartHp, radius: 2.6, alive: true, age: 0,
    brain: "weave", state: 0, stateT: 0, phase: rand(w) * Math.PI * 2, seed: rand(w),
    anchor: { x, y, z }, slot: { x: 0, y: 0 }, fireCd: 2 + rand(w) * 3, burst: 0, fuse: 0,
    armored: false, lockable: true, parentId: null, score: 100, hitFlash: 0,
  };
  w.enemies.push(e);
  w.events.push({ kind: "enemySpawn", id: e.id, enemy: kind, x, y, z });
  return e;
}

export function updateEnemies(w: World, dt: number, T: Tuning) {
  for (const e of w.enemies) {
    if (!e.alive) continue;
    e.age += dt;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.fuse > 0) {
      e.fuse -= dt;
      if (e.fuse <= 0) { killEnemy(w, e, "blast", T); continue; }
    }
    if (e.brain === "static") continue; // practice target (tests): motionless in rail space
    e.pos.z -= (w.speed + T.dartSpeed) * dt;
    e.phase += dt * T.enemyDriftFreq;
    e.pos.x = e.anchor.x + Math.sin(e.phase) * T.enemyDriftAmp;
    e.pos.y = e.anchor.y + Math.cos(e.phase * 0.7) * T.enemyDriftAmp * 0.5;
    e.vel.x = (e.pos.x - e.prev.x) / dt; e.vel.y = (e.pos.y - e.prev.y) / dt; e.vel.z = (e.pos.z - e.prev.z) / dt;
    if (e.pos.z < -25) e.alive = false; // passed the ship: gone (no score)
  }
}
