// mission.ts — game flow: title → sortie → (death | victory) → results.
import type { World } from "../world.ts";
import type { Input } from "../input.ts";
import type { Tuning } from "../tuning.ts";
import { runScript } from "./script.ts";
import { updateBoss } from "./boss.ts";

export const SECTOR_WIDTH = [1, 1, 0, 0.55]; // canyon openness per sector (render reads blend)

export function updateMission(w: World, input: Input, dt: number, T: Tuning) {
  w.modeT += dt;

  // canyon walls ease toward the current sector's width
  const target = 1 - (SECTOR_WIDTH[w.sector] ?? 1);
  w.sectorBlend += (target - w.sectorBlend) * (1 - Math.exp(-0.35 * dt));

  // combo decays
  if (w.comboT > 0) {
    w.comboT -= dt;
    if (w.comboT <= 0) w.combo = 0;
  }

  switch (w.mode) {
    case "title":
      break; // loop.ts watches input.confirm and starts a fresh world
    case "playing":
      w.stats.time += dt;
      runScript(w, T);
      updateBoss(w, dt, T);
      break;
    case "dead":
      if (w.modeT > 3.2) { w.mode = "results"; w.modeT = 0; }
      break;
    case "victory":
      updateBoss(w, dt, T);
      if (w.modeT > 4.5) { w.mode = "results"; w.modeT = 0; }
      break;
    case "results":
      break;
  }
}

/** Score bonuses + rank, computed once for the results screen. */
export function grade(w: World, T: Tuning) {
  const acc = w.stats.shots > 0 ? Math.min(1, w.stats.hits / w.stats.shots) : 0;
  const shieldBonus = w.success ? Math.round(w.ship.shield) * 50 : 0;
  const accBonus = Math.round(acc * 5000);
  const clearBonus = w.success ? 10000 : 0;
  const total = w.score + shieldBonus + accBonus + clearBonus;
  let rank = "D";
  if (w.success) {
    rank = total > 62000 ? "S" : total > 48000 ? "A" : total > 34000 ? "B" : "C";
  }
  return { acc, shieldBonus, accBonus, clearBonus, total, rank };
}
