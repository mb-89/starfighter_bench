// ─────────────────────────────────────────────────────────────────────────────
// main.ts — entry point + HMR orchestration.
//
// Persistence strategy for bumpless reloads:
//   • world + flow state  → store.ts (never edited)                 → always survives
//   • the WebGL engine    → import.meta.hot.data (below)            → survives main reload
//   • tuning + systems    → invalidate up to loop.ts, main swaps tick → survives (state intact)
//
// Net effect: edit a number in tuning.ts, hit save, and the ship changes
// mid-flight without losing position, velocity, enemies, or the WebGL context.
// ─────────────────────────────────────────────────────────────────────────────

import { createEngine, type Engine } from "./render/engine.ts";
import { makeTick } from "./loop.ts";
import { initInput, initTouch } from "./input.ts";
import { store, type Request } from "./store.ts";
import { initUi } from "./ui.ts";
import * as audio from "./audio/audio.ts";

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
// Handlers only post a request into the store; ui.ts acts on it next frame.
if (!data.wired) {
  initInput();
  initTouch(document.getElementById("touch")!);

  // browsers require a user gesture before audio can start
  const startAudio = () => audio.start();
  window.addEventListener("keydown", startAudio);
  window.addEventListener("pointerdown", startAudio);

  const click = (id: string, req: Request) => {
    const el = document.getElementById(id);
    el?.addEventListener("click", () => {
      audio.start();
      store.request = req;
      (el as HTMLElement).blur(); // keep Space/Enter for the game, not the button
    });
  };
  click("startBtn", "start");
  click("resumeBtn", "resume");
  click("retryBtn", "retry");
  click("againBtn", "title");
  click("tpause", "pause");
  click("mute", "mute");

  // a tab you can't see shouldn't be getting you killed
  const autoPause = () => { if (store.screen === "play") store.request = "pause"; };
  window.addEventListener("blur", autoPause);
  document.addEventListener("visibilitychange", () => { if (document.hidden) autoPause(); });

  // first touch switches the on-screen controls on
  window.addEventListener("touchstart", () => document.body.classList.add("touch"), { once: true, passive: true });

  data.wired = true;
}

// Reuse the engine across a main.ts reload; only build it once per page load.
const engine: Engine = data.engine ?? createEngine(parent);
initUi();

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

// a small handle for poking at the game from the console (and for the
// screenshot script): __sf.store.world, __sf.store.time.scale = 0.25, …
(window as unknown as { __sf: unknown }).__sf = { store, engine };

if (hot) {
  // when loop.ts (or tuning/systems/ui it imports) changes, grab the new tick.
  hot.accept("./loop.ts", (mod) => {
    if (mod) tick = (mod as unknown as typeof import("./loop.ts")).makeTick();
  });
  // when the renderer changes, rebuild the engine (heavier — visual reset only).
  hot.accept("./render/engine.ts", (mod) => {
    if (!mod) return;
    const acc = engine.acc;
    engine.dispose();
    const fresh = (mod as unknown as typeof import("./render/engine.ts")).createEngine(parent);
    Object.assign(engine, fresh); // keep the same reference the loop closes over
    engine.acc = acc;
  });
  hot.dispose((d: HotData) => {
    d.engine = engine;
    d.raf = raf;
    d.wired = true;
  });
}
