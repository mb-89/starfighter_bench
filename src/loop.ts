// ─────────────────────────────────────────────────────────────────────────────
// loop.ts — the per-frame step. main.ts holds a reference to makeTick()'s result
// and swaps it whenever THIS module (or anything it imports: tuning, systems,
// ui flow) changes. Game state lives in store.world and is untouched by the
// swap, so the reload is bumpless — the new logic simply takes over next frame.
// ─────────────────────────────────────────────────────────────────────────────

import { store } from "./store.ts";
import { TUNING } from "./tuning.ts";
import { readInput, readMenu, rumble, neutralInput, type Input } from "./input.ts";
import type { Engine } from "./render/engine.ts";
import { stepWorld } from "./sim.ts";
import { botInput, makeBot, type BotState } from "./bot.ts";
import { updateUi, uiEvent } from "./ui.ts";
import * as audio from "./audio/audio.ts";

// ── Simulation rate: the single source of truth. The sim always advances in
// discrete SIM_HZ steps; the renderer interpolates between them. Bump to 240 here
// if you ever want to test a higher-rate sim — nothing else needs to change.
export const SIM_HZ = 120;
const FIXED = 1 / SIM_HZ;
const MAX_FRAME = 0.05; // clamp huge frame gaps (tab refocus) so we never spiral

// Dev conveniences: `?bot` lets the autopilot fly a real run (handy for watching
// balance changes), `?sector=2` launches straight into a later sector.
const QUERY = new URLSearchParams(location.search);
const AUTOPILOT = QUERY.has("bot");

export function makeTick() {
  return function tick(engine: Engine, frameDt: number) {
    const tc = store.time;
    const real = Math.min(frameDt, MAX_FRAME);

    updateUi(readMenu(), engine); // may swap store.world (launch / respawn / title)
    const w = store.world;
    const attract = w.mode === "attract";
    const frozen = store.screen === "pause" || (tc.paused && store.screen === "play");

    // Player input. Edge-triggered buttons are latched until a sim step consumes
    // them, so a press is never lost on a frame that happens to run zero steps.
    const raw = readInput();
    const L = store.latch;
    L.arty ||= raw.artilleryPressed; L.rocket ||= raw.rocketPressed;
    L.rollL ||= raw.rollLeft; L.rollR ||= raw.rollRight;
    const live = store.screen === "play";
    let input: Input = live ? raw : neutralInput();
    if (!store.botMem) store.botMem = makeBot();

    const step = () => {
      if (attract || (AUTOPILOT && live)) {
        input = botInput(w, store.botMem as BotState, FIXED, TUNING, 0.85);
      } else if (live) {
        input.artilleryPressed = L.arty; input.rocketPressed = L.rocket;
        input.rollLeft = L.rollL; input.rollRight = L.rollR;
      }
      stepWorld(w, input, FIXED, TUNING);
      L.arty = L.rocket = L.rollL = L.rollR = false;
    };

    // The sim can ask for time dilation — a freeze-frame on a big kill, slow
    // motion on a death. Both are consumed in REAL time here.
    let scale = attract ? 1 : tc.scale;
    if (!frozen) {
      if (w.hitstop > 0) { w.hitstop -= real; scale *= 0.04; }
      else if (w.slowmo > 0) { w.slowmo -= real; scale *= 0.3; }
    }

    if (frozen) {
      // frozen sim: advance only the exact number of requested single steps
      engine.acc = 0;
      let steps = store.screen === "play" ? tc.pendingSteps : 0;
      tc.pendingSteps = 0;
      while (steps-- > 0) step();
      scale = 0;
    } else {
      engine.acc += real * scale;
      let guard = 0;
      while (engine.acc >= FIXED && guard++ < 40) {
        step();
        engine.acc -= FIXED;
      }
      if (engine.acc >= FIXED) engine.acc = 0;
    }

    // alpha = how far we are between the last sim step and the next one.
    // When frozen there's no "between", so snap to the current state.
    const alpha = frozen ? 1 : engine.acc / FIXED;

    // drain the authoritative event log -> sound, visual FX, flow; then clear it
    for (const ev of w.events) {
      audio.play(ev, w);
      engine.event(ev, w);
      uiEvent(ev, w);
      if (!attract) {
        if (ev.kind === "playerHit") rumble(ev.b ? 0.3 : 0.9, 0.6, ev.b ? 90 : 200);
        else if (ev.kind === "playerDie" || ev.kind === "bossDie") rumble(1, 1, 700);
        else if (ev.kind === "artyLaunch") rumble(0.5, 0.2, 110);
        else if (ev.kind === "warpStart") rumble(0.4, 0.8, 900);
      }
    }
    w.events.length = 0;

    audio.update(w, TUNING, frozen);

    // render always runs at real frame rate; fxDt drives cosmetic simulation
    engine.render(w, TUNING, {
      gamepad: raw.gamepadConnected,
      paused: frozen,
      timeScale: tc.scale,
      fxDt: real * scale,
      screen: store.screen,
    }, frameDt, alpha);
  };
}
