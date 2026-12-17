// debug.ts — a small handle on window.__sf for the screenshot/video harness and
// for poking at the game from the browser console. Nothing in the game reads it.
import type { Store } from "../store.ts";
import type { Presenter, ScriptOptions } from "../loop.ts";
import type { GameEvent } from "../world.ts";
import type { Engine } from "../render/scene.ts";

type LoopModule = typeof import("../loop.ts");

export interface DebugHooks {
  store: Store;
  presenter: Presenter;
  loop: () => LoopModule; // always the current (hot-swapped) loop module
  freeze: (on: boolean) => void; // stop / resume requestAnimationFrame
  engine: () => Engine | null; // the current renderer
  tick: (frameDt: number) => void; // one frame through the normal path: poll input → sim → present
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
    /** Sim entry points: __sf.dev.spawnEnemy(__sf.world, "striker", 0, 2, 80, __sf.tuning), spawnBoss, step, … */
    get dev() { return h.loop().dev; },
    /** The renderer: __sf.engine.debugCamera({x:14,y:6,z:-8}, {x:0,y:0,z:0}, 35) for a look-dev angle (null = chase cam). */
    get engine() { return h.engine(); },
    /** Hand one GameEvent straight to the perceptual layers (FX / HUD / audio work without staging a fight). */
    emit(ev: GameEvent) { h.presenter.event(ev, h.store.world, h.loop().liveTuning()); },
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
    /**
     * With the page frozen (?capture or __sf.freeze(true)): play `seconds` through the
     * NORMAL frame path — real keyboard / gamepad / touch input, not a scripted pilot.
     * This is how the input checks fly the ship without depending on the frame rate.
     */
    live(seconds: number, fps = 60) {
      const n = Math.max(1, Math.round(seconds * fps));
      for (let i = 0; i < n; i++) h.tick(1 / fps);
    },
    freeze: h.freeze,
    ready: true,
  };
  (window as unknown as { __sf: typeof api }).__sf = api;
}
