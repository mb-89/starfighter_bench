// ─────────────────────────────────────────────────────────────────────────────
// hud.ts — the flight instruments: composition root.
//
// PERCEPTUAL layer, like the renderer and the audio: it reads the world and
// reacts to GameEvents, and the sim never knows it exists. This file builds the
// frame (layout.ts), mounts one small instrument per job into it, and fans
// events and frames out to them — each one fenced, so a crash in the key strip
// can never take the gunsight down with it.
//
// The rules every instrument follows:
//   • read-only: nothing in here writes to the world
//   • game-driven motion runs on SIM time (motion.ts), so it freezes on pause,
//     crawls in slow motion and repeats exactly in the screenshot tool
//   • the DOM is touched only when a value changed (dom.ts)
//   • a rebuilt HUD (hot reload) picks everything up from the world alone
// ─────────────────────────────────────────────────────────────────────────────
import "./theme.ts";
import type { GameEvent, World } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";
import type { Engine } from "../render/scene.ts";
import type { HudPart } from "./part.ts";
import { createLayout, type Instrument } from "./layout.ts";
import { createReticle } from "./reticle.ts";
import { createLockBox } from "./lockbox.ts";
import { createStatus } from "./status.ts";
import { createFlight } from "./flight.ts";
import { createWeapons } from "./weapons.ts";
import { createMission } from "./mission.ts";
import { createHints } from "./hints.ts";
import { createKeyStrip } from "./keystrip.ts";
import { createTimeControl } from "./timecontrol.ts";
import { createToasts } from "./toasts.ts";
import { createCards } from "./cards.ts";
import { createTouch } from "./touch.ts";
import { createTuningPanel } from "./dev/tuning-panel.ts";
import { createTelemetry } from "./dev/telemetry.ts";

export interface Hud {
  event(ev: GameEvent, w: World, T: Tuning): void;
  /** `engine` may be null for a frame while the renderer is being rebuilt. */
  frame(view: FrameView, engine: Engine | null): void;
  /** Transient notice (hot-reload diffs, save states, errors). */
  toast(title: string, lines?: string[], tone?: "info" | "good" | "warn"): void;
  dispose(): void;
}

export function createHud(parent: HTMLElement): Hud {
  const layout = createLayout(parent);
  const { slots, env } = layout;

  // within a slot, instruments stack in the order they are created here
  const toasts = createToasts(slots, env);
  const instruments: Instrument[] = [
    createReticle(slots, env),
    createLockBox(slots, env),
    createStatus(slots, env),
    createFlight(slots, env),
    createWeapons(slots, env),
    createMission(slots, env),
    createHints(slots, env),
    createKeyStrip(slots, env),
    createTimeControl(slots, env),
    toasts,
    createCards(slots, env),
    createTouch(slots, env),
  ];
  // the dev lane's parts mount on the HUD root itself, above the instruments
  const devParts: HudPart[] = [createTuningPanel(parent), createTelemetry(parent)];

  const faults = new Map<string, number>();
  const fault = (name: string, what: string, err: unknown) => {
    const n = (faults.get(name) ?? 0) + 1;
    faults.set(name, n);
    if (n <= 2) console.error(`[hud:${name}] ${what} failed`, err);
  };

  let shown = true;
  let epoch = -1;
  let lastTime = 0;
  let flushed = false;
  const flush = () => {
    for (const p of instruments) {
      try { p.reset?.(); } catch (e) { fault(p.name, "reset", e); }
    }
  };

  return {
    event(ev, w, T) {
      // the clock ran backwards: this is a new world (restart). Flush BEFORE its
      // first events arrive, so the opening banner and hint are not wiped with the old state.
      if (w.time < lastTime) { flush(); flushed = true; }
      lastTime = w.time;
      for (const p of instruments) {
        if (!p.event) continue;
        try { p.event(ev, w, T); } catch (e) { fault(p.name, `event ${ev.kind}`, e); }
      }
      for (let i = 0; i < devParts.length; i++) {
        const p = devParts[i];
        if (!p.event) continue;
        try { p.event(ev, w, T); } catch (e) { fault(`dev ${i}`, `event ${ev.kind}`, e); }
      }
    },

    frame(view, engine) {
      const on = view.settings.hud;
      if (on !== shown) {
        shown = on;
        // the whole overlay goes dark, dev parts included — and the instruments leave
        // the layout altogether, so no rule of theirs can make a piece visible again
        parent.style.visibility = on ? "" : "hidden";
        layout.root.style.display = on ? "" : "none";
      }
      if (view.epoch !== epoch) {
        epoch = view.epoch;
        if (!flushed) flush();
      }
      flushed = false;
      lastTime = view.w.time;

      if (on) {
        const mode = view.w.mission.mode;
        layout.update(mode === "sortie" || mode === "endless", view.meta.device, view.T.hudScale);
        for (const p of instruments) {
          try { p.frame(view, engine); } catch (e) { fault(p.name, "frame", e); }
        }
      }
      for (let i = 0; i < devParts.length; i++) {
        try { devParts[i].frame(view, engine); } catch (e) { fault(`dev ${i}`, "frame", e); }
      }
    },

    toast(title, lines, tone) {
      toasts.push(title, lines, tone);
    },

    dispose() {
      for (const p of instruments) {
        try { p.dispose(); } catch (e) { fault(p.name, "dispose", e); }
      }
      for (let i = 0; i < devParts.length; i++) {
        try { devParts[i].dispose(); } catch (e) { fault(`dev ${i}`, "dispose", e); }
      }
      layout.dispose();
      parent.style.visibility = "";
    },
  };
}
