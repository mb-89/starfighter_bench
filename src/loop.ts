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
import { createWorld, type World } from "./world.ts";
import * as audio from "./audio.ts";

import { updateFlight } from "./systems/flight.ts";
import { updateWeapons } from "./systems/weapons.ts";
import { updateLockOn } from "./systems/lockon.ts";
import { updateEnemies } from "./systems/enemies.ts";
import { updateCollisions } from "./systems/collision.ts";
import { updateMission } from "./systems/mission.ts";
import type { Tuning } from "./tuning.ts";

// ── Simulation rate: the single source of truth. The sim always advances in
// discrete SIM_HZ steps; the renderer interpolates between them.
export const SIM_HZ = 120;
const FIXED = 1 / SIM_HZ;
const MAX_FRAME = 0.05; // clamp huge frame gaps (tab refocus) so we never spiral

function snapshotPrev(w: World) {
  const s = w.ship;
  s.prevPos.x = s.pos.x; s.prevPos.y = s.pos.y;
  s.prevRoll = s.roll; s.prevPitch = s.pitch;
  for (const e of w.enemies) { e.prev.x = e.pos.x; e.prev.y = e.pos.y; e.prev.z = e.pos.z; }
  for (const p of w.projectiles) { p.prev.x = p.pos.x; p.prev.y = p.pos.y; p.prev.z = p.pos.z; }
}

/** One fixed 120 Hz step of the whole simulation. Exported for headless tests. */
export function step(w: World, input: Input, dt: number, T: Tuning) {
  snapshotPrev(w);
  updateFlight(w, input, dt, T);
  updateMission(w, input, dt, T);
  updateEnemies(w, dt, T);
  updateLockOn(w, dt, T);
  updateWeapons(w, input, dt, T);
  updateCollisions(w, dt, T);
}

/** Start a fresh sortie, keeping the scenery scroll so the transition is seamless. */
export function startSortie(old: World): World {
  const w = createWorld("playing");
  w.distance = old.distance;
  w.time = old.time;
  w.ship.pos.x = old.ship.pos.x; w.ship.pos.y = old.ship.pos.y;
  w.ship.prevPos.x = old.ship.pos.x; w.ship.prevPos.y = old.ship.pos.y;
  w.ship.roll = old.ship.roll; w.ship.prevRoll = old.ship.roll;
  w.events.push({ kind: "missionStart" });
  return w;
}

function musicFor(w: World): audio.Track {
  switch (w.mode) {
    case "title": return "title";
    case "playing": return w.boss ? "boss" : w.sector >= 3 ? "none" : "mission";
    case "victory": return "victory";
    case "dead": return "gameover";
    case "results": return w.success ? "victory" : "gameover";
  }
}

export function makeTick() {
  return function tick(engine: Engine, frameDt: number) {
    let w = store.world;
    const tc = store.time;
    const input = readInput();

    // ── meta controls: start / restart / pause ──
    if (input.confirm && (w.mode === "title" || (w.mode === "results" && w.modeT > 1.2))) {
      audio.start();
      audio.play({ kind: "missionStart" });
      store.world = w = startSortie(w);
      tc.paused = false;
      store.userPaused = false;
      input.confirm = false;
    } else if (input.pause && (w.mode === "playing" || store.userPaused)) {
      store.userPaused = !store.userPaused;
      tc.paused = store.userPaused;
    }

    if (tc.paused) {
      engine.acc = 0;
      let steps = tc.pendingSteps;
      tc.pendingSteps = 0;
      while (steps-- > 0) step(w, input, FIXED, TUNING);
    } else {
      // dramatic slow-mo (boss kill) is requested by the sim, timed in real seconds
      let scale = tc.scale;
      if (w.slowmo > 0) {
        w.slowmo -= Math.min(frameDt, MAX_FRAME);
        scale *= 0.3;
      }
      engine.acc += Math.min(frameDt, MAX_FRAME) * scale;
      while (engine.acc >= FIXED) {
        step(w, input, FIXED, TUNING);
        engine.acc -= FIXED;
      }
    }

    const alpha = tc.paused ? 1 : engine.acc / FIXED;

    // drain the authoritative event log -> sound + visual FX, then clear it
    for (const ev of w.events) {
      audio.play(ev);
      engine.spawnFx(ev, w);
    }
    w.events.length = 0;

    audio.setMusic(musicFor(w));
    audio.setEngine(w.mode === "title" ? 0.25 : (w.speed - TUNING.brakeSpeed) / (TUNING.boostSpeed - TUNING.brakeSpeed), w.ship.alive && !tc.paused);
    audio.setLowShield(w.mode === "playing" && w.ship.alive && w.ship.shield < TUNING.lowShield && !tc.paused);

    engine.render(w, TUNING, input.gamepadConnected, frameDt, alpha);
  };
}
