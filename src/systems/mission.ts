// mission.ts — the director (STUB: distance-trickle of darts; replaced by the scripted sortie).
import type { World } from "../world.ts";
import { createWorld } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { rand } from "./rng.ts";
import { spawnEnemy } from "./enemies.ts";

/** Wipe the world in place (the store keeps the same object) and start a sortie. */
export function beginSortie(w: World, T: Tuning, seed = (w.rng ^ 0x9e3779b9) >>> 0) {
  const fresh = createWorld(seed);
  Object.assign(w, fresh);
  w.speed = T.cruiseSpeed;
  w.ship.shield = T.shieldMax;
  w.weapons.rockets = T.rocketMax;
  w.mission.mode = T.missionMode === "endless" ? "endless" : "sortie";
  w.events.push({ kind: "sortieStart" });
}

export function updateMission(w: World, dt: number, T: Tuning) {
  w.mission.t += dt;
  if (w.mission.mode === "results") return; // debrief: nothing new spawns
  while (w.distance - w.lastSpawnDistance >= T.spawnEveryMeters) {
    w.lastSpawnDistance += T.spawnEveryMeters;
    const x = (rand(w) * 2 - 1) * T.boxHalfWidth * 1.1;
    const y = (rand(w) * 2 - 1) * T.boxHalfHeight * 1.1;
    spawnEnemy(w, "dart", x, y, T.enemySpawnZ, T);
  }
}
