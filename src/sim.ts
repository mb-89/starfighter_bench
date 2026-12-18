// ─────────────────────────────────────────────────────────────────────────────
// sim.ts — ONE fixed step of the whole simulation. Pure: (world, input, dt,
// tuning) in, mutated world + events out. No DOM, no Three.js, no audio — the
// browser loop and the headless test both call exactly this.
// ─────────────────────────────────────────────────────────────────────────────
import type { World } from "./world.ts";
import type { Input } from "./input.ts";
import type { Tuning } from "./tuning.ts";
import { updateFlight } from "./systems/flight.ts";
import { updateWeapons } from "./systems/weapons.ts";
import { updateLockOn } from "./systems/lockon.ts";
import { updateEnemies } from "./systems/enemies.ts";
import { updateCollisions } from "./systems/collision.ts";
import { updateDirector } from "./systems/director.ts";

// Capture "state one tick ago" so the renderer can interpolate. Called at the
// top of every fixed step, before any system mutates the world.
function snapshotPrev(w: World) {
  const s = w.ship;
  s.prevPos.x = s.pos.x; s.prevPos.y = s.pos.y;
  s.prevRoll = s.roll; s.prevPitch = s.pitch;
  s.prevAimYaw = s.aimYaw; s.prevAimPitch = s.aimPitch;
  for (const e of w.enemies) { e.prev.x = e.pos.x; e.prev.y = e.pos.y; e.prev.z = e.pos.z; }
  for (const p of w.projectiles) { p.prev.x = p.pos.x; p.prev.y = p.pos.y; p.prev.z = p.pos.z; }
}

export function stepWorld(w: World, input: Input, dt: number, T: Tuning) {
  snapshotPrev(w);
  updateDirector(w, dt, T);
  updateFlight(w, input, dt, T);
  updateEnemies(w, dt, T);
  updateLockOn(w, dt, T);
  updateWeapons(w, input, dt, T);
  updateCollisions(w, dt, T);
}
