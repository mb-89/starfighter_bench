// hud.ts — heads-up display: composition root (PLACEHOLDER flight readout; the
// dev parts — tuning panel, telemetry — are mounted from ./dev).
import "./theme.ts";
import type { GameEvent, World } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";
import type { Engine, ScreenPoint } from "../render/scene.ts";
import type { HudPart } from "./part.ts";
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
  const el = document.createElement("pre");
  el.style.cssText = "position:absolute;left:12px;top:10px;margin:0;font:12px var(--mono);white-space:pre";
  const ret = document.createElement("div");
  ret.style.cssText = "position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;border:1.5px solid var(--primary);border-radius:50%";
  const toastEl = document.createElement("pre");
  toastEl.style.cssText = "position:absolute;right:12px;bottom:10px;margin:0;color:var(--warn);font:12px var(--mono);text-align:right";
  parent.append(el, ret, toastEl);
  const parts: HudPart[] = [createTuningPanel(parent), createTelemetry(parent)];
  const pt: ScreenPoint = { x: 0, y: 0, visible: false };
  let toastT = 0;
  return {
    event(ev, w, T) { for (const p of parts) p.event?.(ev, w, T); },
    frame(view, engine) {
      const { w, T } = view;
      parent.style.visibility = view.settings.hud ? "visible" : "hidden";
      toastT -= view.frameDt;
      if (toastT <= 0) toastEl.textContent = "";
      if (engine) {
        const d = T.reticleFarDist;
        engine.project(w.ship.pos.x + Math.tan(w.ship.aim.x) * d, w.ship.pos.y + Math.tan(w.ship.aim.y) * d, d, pt);
        ret.style.left = pt.x + "px"; ret.style.top = pt.y + "px";
      }
      const g = w.weapons;
      el.textContent =
        `${w.mission.mode.toUpperCase()} ${w.mission.phase}  t=${w.mission.t.toFixed(1)}  score ${w.score}  x${w.combo.mult}\n` +
        `SPD ${w.speed.toFixed(0)}  ENERGY ${(w.ship.energy * 100).toFixed(0)}%  SHIELD ${w.ship.shield.toFixed(0)}/${T.shieldMax}\n` +
        `HEAT ${(g.heat * 100).toFixed(0)}%${g.overheated ? " OVERHEAT" : ""}  ARTY ${g.artilleryReload.toFixed(1)}s  ROCKETS ${g.rockets}  LOCK ${w.lock.locked ? "LOCKED" : (w.lock.progress * 100).toFixed(0) + "%"}\n` +
        `${view.time.paused ? "PAUSED" : view.time.scale + "x"}  ${view.autopilot ? "AUTOPILOT" : view.meta.device}  fps ${view.clock.fps.toFixed(0)}  steps ${view.clock.stepsThisFrame}  enemies ${w.enemies.length}`;
      for (const p of parts) p.frame(view, engine);
    },
    toast(title, lines) {
      toastEl.textContent = [title, ...(lines ?? [])].join("\n");
      toastT = 4;
    },
    dispose() {
      for (const p of parts) p.dispose();
      el.remove(); ret.remove(); toastEl.remove();
    },
  };
}
