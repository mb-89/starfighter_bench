// ─────────────────────────────────────────────────────────────────────────────
// loop.ts — the per-frame step. main.ts holds a reference to makeTick()'s result
// and swaps it whenever THIS module (or anything it imports: tuning, systems)
// changes. Game state lives in store.world and is untouched by the swap, so the
// reload is bumpless — the new logic simply takes over on the next frame.
// ─────────────────────────────────────────────────────────────────────────────

import { store } from "./store.ts";
import { TUNING } from "./tuning.ts";
import { readInput, type Input } from "./input.ts";
import type { Engine } from "./render/scene.ts";
import type { World } from "./world.ts";
import * as audio from "./audio.ts";

import { updateFlight } from "./systems/flight.ts";
import { updateWeapons } from "./systems/weapons.ts";
import { updateLockOn } from "./systems/lockon.ts";
import { updateEnemies } from "./systems/enemies.ts";
import { updateCollisions } from "./systems/collision.ts";
import type { Tuning } from "./tuning.ts";

// ── Simulation rate: the single source of truth. The sim always advances in
// discrete SIM_HZ steps; the renderer interpolates between them. Bump to 240 here
// if you ever want to test a higher-rate sim — nothing else needs to change.
export const SIM_HZ = 120;
const FIXED = 1 / SIM_HZ;
const MAX_FRAME = 0.05; // clamp huge frame gaps (tab refocus) so we never spiral

// Capture "state one tick ago" so the renderer can interpolate. Called at the
// top of every fixed step, before any system mutates the world.
function snapshotPrev(w: World) {
  const s = w.ship;
  s.prevPos.x = s.pos.x; s.prevPos.y = s.pos.y;
  s.prevRoll = s.roll; s.prevPitch = s.pitch;
  for (const e of w.enemies) { e.prev.x = e.pos.x; e.prev.y = e.pos.y; e.prev.z = e.pos.z; }
  for (const p of w.projectiles) { p.prev.x = p.pos.x; p.prev.y = p.pos.y; p.prev.z = p.pos.z; }
}

function step(w: World, input: Input, dt: number, T: Tuning) {
  snapshotPrev(w);
  updateFlight(w, input, dt, T);
  updateEnemies(w, dt, T);
  updateLockOn(w, dt, T);
  updateWeapons(w, input, dt, T);
  updateCollisions(w, dt, T);
}

export function makeTick() {
  return function tick(engine: Engine, frameDt: number) {
    const w = store.world;
    const tc = store.time;
    const input = readInput();

    if (tc.paused) {
      // frozen sim: advance only the exact number of requested single steps
      engine.acc = 0;
      let steps = tc.pendingSteps;
      tc.pendingSteps = 0;
      while (steps-- > 0) step(w, input, FIXED, TUNING);
    } else {
      // realtime, scaled: 0.5x slow-mo, 2x fast, etc.
      engine.acc += Math.min(frameDt, MAX_FRAME) * tc.scale;
      while (engine.acc >= FIXED) {
        step(w, input, FIXED, TUNING);
        engine.acc -= FIXED;
      }
    }

    // alpha = how far we are between the last sim step and the next one.
    // When paused/stepping there's no "between", so snap to the current state.
    const alpha = tc.paused ? 1 : engine.acc / FIXED;

    // drain the authoritative event log -> sound + visual FX, then clear it
    for (const ev of w.events) {
      audio.play(ev);
      engine.spawnFx(ev);
    }
    w.events.length = 0;

    // render always runs at real frame rate; renderDt drives cosmetic smoothing
    engine.render(w, TUNING, input.gamepadConnected, frameDt, alpha);
  };
}
