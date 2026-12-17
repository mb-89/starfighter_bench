// step.ts — ONE fixed simulation step: the order in which the systems run.
// Everything here is engine-free and deterministic: (world, input, dt, tuning) in,
// a mutated world + a list of GameEvents out. loop.ts calls this 120 times per
// simulated second; tests and the headless text renderer call it directly.
import type { World } from "../world.ts";
import type { Input } from "../input.ts";
import type { Tuning } from "../tuning.ts";
import { updateMission } from "./mission.ts";
import { updateFlight } from "./flight.ts";
import { updateShipStatus, updateCombo } from "./damage.ts";
import { updateHazards } from "./hazards.ts";
import { updateEnemies } from "./enemies.ts";
import { updateBoss } from "./boss.ts";
import { updateBolts } from "./bolts.ts";
import { updateLockOn } from "./lockon.ts";
import { updateWeapons } from "./weapons.ts";
import { updateCollisions } from "./collision.ts";

/** Capture "state one tick ago" so the renderer can interpolate. Runs before any system. */
function snapshotPrev(w: World) {
  const s = w.ship;
  s.prevPos.x = s.pos.x; s.prevPos.y = s.pos.y;
  s.prevAim.x = s.aim.x; s.prevAim.y = s.aim.y;
  s.prevRoll = s.roll;
  for (const e of w.enemies) { e.prev.x = e.pos.x; e.prev.y = e.pos.y; e.prev.z = e.pos.z; }
  for (const p of w.projectiles) { p.prev.x = p.pos.x; p.prev.y = p.pos.y; p.prev.z = p.pos.z; }
  for (const b of w.bolts) { b.prev.x = b.pos.x; b.prev.y = b.pos.y; b.prev.z = b.pos.z; }
  for (const a of w.asteroids) { a.prev.x = a.pos.x; a.prev.y = a.pos.y; a.prev.z = a.pos.z; }
  const boss = w.boss;
  if (boss) {
    boss.prev.x = boss.pos.x; boss.prev.y = boss.pos.y; boss.prev.z = boss.pos.z;
    boss.prevShutter = boss.shutter;
    boss.prevBeamX = boss.beamX; boss.prevBeamY = boss.beamY;
  }
}

export function step(w: World, input: Input, dt: number, T: Tuning) {
  snapshotPrev(w);
  w.time += dt;
  w.tick += 1;
  if (w.slowmo > 0) w.slowmo = Math.max(0, w.slowmo - dt);

  updateMission(w, dt, T); // the director: phases, wave spawns, debrief
  updateFlight(w, input, dt, T); // throttle, lateral motion, aim, bank, roll
  updateShipStatus(w, dt, T); // shield regen, mercy frames, respawn
  updateHazards(w, dt, T); // the debris field
  updateEnemies(w, dt, T); // AI movement + enemy fire
  updateBoss(w, dt, T); // the frigate
  updateBolts(w, dt, T); // enemy shots in flight
  updateLockOn(w, dt, T); // who the rockets would chase
  updateWeapons(w, input, dt, T); // gatling / artillery / rockets + their projectiles
  updateCollisions(w, dt, T); // hits, detonations, AOE, ramming, cleanup
  updateCombo(w, dt); // kill-chain window
}
