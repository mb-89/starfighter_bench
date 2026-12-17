// debug.ts — a small handle on window.__sf for the screenshot/video harness and
// for poking at the game from the browser console. Nothing in the game reads it.
import type { Store } from "../store.ts";
import type { Presenter, ScriptOptions } from "../loop.ts";

type LoopModule = typeof import("../loop.ts");

export interface DebugHooks {
  store: Store;
  presenter: Presenter;
  loop: () => LoopModule; // always the current (hot-swapped) loop module
  freeze: (on: boolean) => void; // stop / resume requestAnimationFrame
}

export function installDebug(h: DebugHooks) {
  const api = {
    store: h.store,
    get world() { return h.store.world; },
    get tuning() { return h.loop().liveTuning(); },
    /** Layer live overrides over tuning.ts: __sf.set({ lateralAccel: 260 }) */
    set(overrides: Record<string, number | boolean | string>) {
      Object.assign(h.store.overrides, overrides);
      h.store.overrideRev += 1;
    },
    startSortie(seed?: number) { h.loop().startSortie(seed); },
    /** Fast-forward `seconds` of sim (autopilot flying); the last `warm` seconds feed the FX. */
    ff(seconds: number, warm = 2) {
      const w = Math.min(seconds, warm);
      h.loop().runScripted(null, seconds - w);
      h.loop().runScripted(h.presenter, w, { draw: "none" });
    },
    /** Capture mode: advance exactly `dt` seconds and draw one frame. */
    frame(dt = 1 / 60, pilot: ScriptOptions["pilot"] = "bot") {
      h.loop().runScripted(h.presenter, dt, { fps: Math.round(1 / dt), draw: "all", pilot });
    },
    /**
     * Stage a moment: fly `seconds` with your own pilot — "bot", "idle", or a function
     * (world, tuning) => partial Input, e.g. __sf.run(0.5, () => ({ gatlingHeld: true, moveX: 1 })).
     * FX and audio see every event; the last frame is drawn.
     */
    run(seconds: number, pilot: ScriptOptions["pilot"] = "bot") {
      h.loop().runScripted(h.presenter, seconds, { draw: "none", pilot });
      h.loop().runScripted(h.presenter, 1 / 120, { fps: 120, draw: "all", pilot: "idle" });
    },
    freeze: h.freeze,
    ready: true,
  };
  (window as unknown as { __sf: typeof api }).__sf = api;
}
