// hud.ts — heads-up display (STUB: a text readout; replaced by the full HUD).
import type { GameEvent, World } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";
import type { Engine, ScreenPoint } from "../render/scene.ts";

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
  el.style.cssText = "position:absolute;left:12px;top:10px;margin:0;color:#9fe7ff;font:12px ui-monospace,monospace;pointer-events:none;white-space:pre";
  const ret = document.createElement("div");
  ret.style.cssText = "position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;border:1.5px solid #9fe7ff;border-radius:50%";
  const toastEl = document.createElement("pre");
  toastEl.style.cssText = "position:absolute;right:12px;bottom:10px;margin:0;color:#ffd24a;font:12px ui-monospace,monospace;text-align:right";
  parent.append(el, ret, toastEl);
  const pt: ScreenPoint = { x: 0, y: 0, visible: false };
  let toastT = 0;
  return {
    event() {},
    frame(view, engine) {
      const { w, T } = view;
      toastT -= view.frameDt;
      if (toastT <= 0) toastEl.textContent = "";
      if (engine) {
        const d = 110;
        engine.project(w.ship.pos.x + Math.tan(w.ship.aim.x) * d, w.ship.pos.y + Math.tan(w.ship.aim.y) * d, d, pt);
        ret.style.left = pt.x + "px"; ret.style.top = pt.y + "px";
      }
      const g = w.weapons;
      el.textContent =
        `${w.mission.mode.toUpperCase()}  t=${w.mission.t.toFixed(1)}  score ${w.score}  x${w.combo.mult}\n` +
        `SPD ${w.speed.toFixed(0)}  ENERGY ${(w.ship.energy * 100).toFixed(0)}%  SHIELD ${w.ship.shield.toFixed(0)}/${T.shieldMax}\n` +
        `HEAT ${(g.heat * 100).toFixed(0)}%${g.overheated ? " OVERHEAT" : ""}  ARTY ${g.artilleryReload.toFixed(1)}s  ROCKETS ${g.rockets}  LOCK ${w.lock.locked ? "LOCKED" : (w.lock.progress * 100).toFixed(0) + "%"}\n` +
        `${view.time.paused ? "PAUSED" : view.time.scale + "x"}  ${view.autopilot ? "AUTOPILOT" : view.meta.device}  fps ${view.clock.fps.toFixed(0)}  steps ${view.clock.stepsThisFrame}  enemies ${w.enemies.length}`;
    },
    toast(title, lines) {
      toastEl.textContent = [title, ...(lines ?? [])].join("\n");
      toastT = 4;
    },
    dispose() { el.remove(); ret.remove(); toastEl.remove(); },
  };
}
