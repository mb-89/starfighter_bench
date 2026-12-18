// ─────────────────────────────────────────────────────────────────────────────
// main.ts — entry point + HMR orchestration.
//
// Persistence strategy for bumpless reloads:
//   • world state         → store.ts (never edited)                → always survives
//   • the WebGL engine    → import.meta.hot.data (below)           → survives main reload
//   • tuning + systems    → invalidate up to loop.ts, main swaps tick → survives (state intact)
//
// Net effect: edit a number in tuning.ts, hit save, and the ship changes mid-flight
// without losing position, velocity, enemies, or the WebGL context.
// ─────────────────────────────────────────────────────────────────────────────

import { createEngine, type Engine } from "./render/scene.ts";
import { makeTick } from "./loop.ts";
import { initInput } from "./input.ts";
import { store } from "./store.ts";
import * as audio from "./audio.ts";

const SCALES = [0.1, 0.25, 0.5, 1, 2, 4];

function cycleScale(dir: number) {
  const t = store.time;
  t.paused = false;
  // snap to nearest known scale, then step
  let idx = SCALES.indexOf(t.scale);
  if (idx < 0) {
    idx = 0;
    let bestD = Infinity;
    for (let i = 0; i < SCALES.length; i++) {
      const d = Math.abs(SCALES[i] - t.scale);
      if (d < bestD) { bestD = d; idx = i; }
    }
  }
  idx = Math.max(0, Math.min(SCALES.length - 1, idx + dir));
  t.scale = SCALES[idx];
}

function wireTimeControls() {
  window.addEventListener("keydown", (e) => {
    const t = store.time;
    switch (e.code) {
      case "Backquote": store.dev = !store.dev; break; // dev overlay
      case "KeyF": if (store.dev) t.paused = !t.paused; break; // dev freeze-frame
      case "Period": if (store.dev) { t.paused = true; t.pendingSteps += 1; } break; // frame-step
      case "BracketRight": if (store.dev) cycleScale(+1); break; // faster
      case "BracketLeft": if (store.dev) cycleScale(-1); break; // slower
      case "Digit1": if (store.dev) { t.scale = 1; t.paused = store.userPaused; } break; // reset to realtime
    }
  });
}

interface HotData {
  engine?: Engine;
  raf?: number;
  wired?: boolean;
}
const hot = import.meta.hot;
const data: HotData = (hot?.data as HotData) ?? {};

const parent = document.getElementById("app")!;

// One-time wiring: window listeners must attach exactly once for the page
// lifetime, not on every HMR of main.ts (that would stack duplicate handlers).
if (!data.wired) {
  initInput();
  wireTimeControls();
  // browsers require a user gesture before audio can start
  const startAudio = () => audio.start();
  window.addEventListener("keydown", startAudio, { once: true });
  window.addEventListener("pointerdown", startAudio, { once: true });
  window.addEventListener("gamepadconnected", startAudio, { once: true });
  // Ctrl is the brake, and Ctrl+W closes the tab — something no web page can
  // block. Mid-sortie, ask before leaving instead of losing the run.
  window.addEventListener("beforeunload", (e) => {
    if (store.world.mode === "playing" && !store.userPaused) { e.preventDefault(); e.returnValue = ""; }
  });
  data.wired = true;
}

// Reuse the engine across a main.ts reload; only build it once per page load.
const engine: Engine = data.engine ?? createEngine(parent);

let tick = makeTick();
let last = performance.now();
let raf = 0;

function frame(now: number) {
  const dt = (now - last) / 1000;
  last = now;
  tick(engine, dt);
  raf = requestAnimationFrame(frame);
}

// cancel any loop left running by the previous module instance, then start ours
if (data.raf) cancelAnimationFrame(data.raf);
raf = requestAnimationFrame(frame);

// Dev-only test hook (stripped from production builds): lets scripts warp the
// sim forward and screenshot any moment of the sortie.
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__glasswake = { store };
}

if (hot) {
  // when loop.ts (or tuning/systems it imports) changes, grab the new tick.
  hot.accept("./loop.ts", (mod) => {
    if (mod) tick = (mod as unknown as typeof import("./loop.ts")).makeTick();
  });
  // when the renderer changes, rebuild the engine (heavier — visual reset only).
  hot.accept("./render/scene.ts", (mod) => {
    if (!mod) return;
    engine.dispose();
    const fresh = (mod as unknown as typeof import("./render/scene.ts")).createEngine(parent);
    Object.assign(engine, fresh); // keep the same reference the loop closes over
  });
  hot.dispose((d: HotData) => {
    d.engine = engine;
    d.raf = raf;
    d.wired = true;
  });
}
