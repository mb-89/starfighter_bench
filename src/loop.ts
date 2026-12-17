// ─────────────────────────────────────────────────────────────────────────────
// loop.ts — the per-frame step. main.ts holds a reference to makeTick()'s result
// and swaps it whenever THIS module (or anything it imports: tuning, systems)
// changes. Game state lives in store.world and is untouched by the swap, so the
// reload is bumpless — the new logic simply takes over on the next frame.
//
// This is the ONLY module that imports the tuning values and the systems.
// Renderer, HUD and audio get `T` handed to them each frame; that is what keeps
// a tuning edit from ever touching the scene graph.
// ─────────────────────────────────────────────────────────────────────────────

import { store, type TimeControl, type Clock, type Settings } from "./store.ts";
import { TUNING, type Tuning } from "./tuning.ts";
import { pollInput, consumeEdges, neutralInput, type Input, type InputMeta } from "./input.ts";
import type { World, GameEvent } from "./world.ts";
import { step } from "./systems/step.ts";
import { botInput } from "./systems/bot.ts";
import { beginSortie } from "./systems/mission.ts";
import { spawnEnemy } from "./systems/enemies.ts";
import { spawnBoss } from "./systems/boss.ts";
import tuningSource from "./tuning.ts?raw";

export { TUNING };

/** Sim entry points for dev tools and the screenshot harness (window.__sf.loop().dev). */
export const dev = { step, spawnEnemy, spawnBoss, beginSortie, botInput };

// ── Simulation rate: the single source of truth. The sim always advances in
// discrete SIM_HZ steps; the renderer interpolates between them. Bump to 240 here
// if you ever want to test a higher-rate sim — nothing else needs to change.
export const SIM_HZ = 120;
export const FIXED = 1 / SIM_HZ;
const MAX_FRAME = 0.05; // clamp huge frame gaps (tab refocus) so we never spiral

// ── tuning.ts, as documentation ─────────────────────────────────────────────
// The live tuning panel (T) is generated from the file itself: section headers
// and the trailing comment of every number are read out of the source text, so
// the panel can never drift from the file you edit.
export interface TuningDocEntry { key: string; comment: string; }
export interface TuningDocSection { title: string; entries: TuningDocEntry[]; }

export function parseTuningDoc(src: string): TuningDocSection[] {
  const sections: TuningDocSection[] = [];
  let cur: TuningDocSection | null = null;
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    const head = /^\/\/\s*──\s*(.+?)\s*──/.exec(line);
    if (head) {
      cur = { title: head[1].replace(/\s*\(.*$/, "").replace(/:.*$/, "").trim(), entries: [] };
      sections.push(cur);
      continue;
    }
    const kv = /^([A-Za-z_]\w*)\s*:\s*[^/]*?,\s*(?:\/\/\s*(.*))?$/.exec(line);
    if (kv && cur && kv[1] in TUNING) cur.entries.push({ key: kv[1], comment: kv[2] ?? "" });
  }
  return sections.filter((s) => s.entries.length > 0);
}
export const tuningDoc: TuningDocSection[] = parseTuningDoc(tuningSource);

/** Time-scale ladder for [ and ]. */
export const TIME_SCALES = [0.1, 0.25, 0.5, 1, 2, 4];

/** Everything a perceptual layer may look at for one rendered frame. Read-only. */
export interface FrameView {
  w: World;
  T: Tuning;
  /** 0..1 — how far between the previous sim state (alpha 0) and the current one (alpha 1) to draw. */
  alpha: number;
  /** Interpolated sim clock in seconds. Freezes when paused, crawls in slow-mo. Drive ALL FX from this. */
  simTime: number;
  /** Sim-seconds the perceptual layers should advance this frame (0 while paused). */
  fxDt: number;
  /** Real seconds since the previous frame (UI animation only). */
  frameDt: number;
  time: TimeControl;
  clock: Clock;
  settings: Settings;
  /** The input the sim actually consumed this frame (the autopilot's, when it is flying). */
  input: Input;
  meta: InputMeta;
  autopilot: boolean;
  /** Bumped whenever the world was replaced (restart, save-state load): flush pools and trails. */
  epoch: number;
  /** Hot reloads survived so far. */
  reloads: number;
  /** tuning.ts as sections + per-number comments (drives the live tuning panel). */
  tuningDoc: TuningDocSection[];
  /** The numbers as written in tuning.ts, before any live-slider override. */
  fileTuning: Tuning;
  /** false = advance your state but skip the GPU work (fast-forward warm-up). */
  draw: boolean;
  /** The fixed simulation rate (steps per simulated second). */
  simHz: number;
}

/** The perceptual side, as the loop sees it. main.ts fans this out to renderer, HUD, audio, rumble. */
export interface Presenter {
  event(ev: GameEvent, w: World, T: Tuning): void;
  frame(view: FrameView): void;
}

// ── Tuning = tuning.ts + the live-slider overrides (T panel) ────────────────
let merged: Tuning = TUNING;
let mergedRev = -1;
export function liveTuning(): Tuning {
  if (mergedRev === store.overrideRev) return merged;
  mergedRev = store.overrideRev;
  const o = store.overrides;
  let any = false;
  for (const k in o) {
    if (k in TUNING) { any = true; break; }
  }
  if (!any) return (merged = TUNING);
  const out = { ...TUNING } as Record<string, unknown>;
  for (const k in o) if (k in TUNING && typeof o[k] === typeof out[k]) out[k] = o[k];
  return (merged = out as Tuning);
}

// One reusable view (no per-frame garbage).
const view: FrameView = {
  w: store.world, T: TUNING, alpha: 1, simTime: 0, fxDt: 0, frameDt: 0,
  time: store.time, clock: store.clock, settings: store.settings,
  input: neutralInput(), meta: null as unknown as InputMeta,
  autopilot: false, epoch: 0, reloads: 0, tuningDoc, fileTuning: TUNING, draw: true, simHz: SIM_HZ,
};
const applied: Input = neutralInput();

function copyInput(dst: Input, src: Input) {
  dst.moveX = src.moveX; dst.moveY = src.moveY; dst.boost = src.boost; dst.brake = src.brake;
  dst.gatlingHeld = src.gatlingHeld; dst.artilleryPressed = src.artilleryPressed;
  dst.rocketPressed = src.rocketPressed; dst.rollLeft = src.rollLeft; dst.rollRight = src.rollRight;
}

function present(p: Presenter | null, w: World, T: Tuning, alpha: number, frameDt: number, meta: InputMeta, auto: boolean, draw: boolean) {
  const clock = store.clock;
  // drain the authoritative event log -> sound + visual FX + HUD + rumble, then clear it
  if (p) for (let i = 0; i < w.events.length; i++) p.event(w.events[i], w, T);
  w.events.length = 0;

  const a = T.interpolate ? alpha : 1; // 1 = show the latest sim state exactly
  const simTime = w.time - (1 - a) * FIXED;
  let fxDt = simTime - clock.lastSimTime;
  if (fxDt < 0 || fxDt > 0.5) fxDt = 0; // world replaced or a long stall: don't lurch
  clock.lastSimTime = simTime;
  clock.alpha = a;

  view.w = w; view.T = T; view.alpha = a; view.simTime = simTime; view.fxDt = fxDt; view.frameDt = frameDt;
  view.time = store.time; view.clock = clock; view.settings = store.settings;
  view.input = applied; view.meta = meta; view.autopilot = auto;
  view.epoch = store.epoch; view.reloads = store.reloads; view.draw = draw;
  if (p) p.frame(view);
}

/** Start (or restart) the sortie. Bumps the epoch so the perceptual layers flush. */
export function startSortie(seed?: number) {
  beginSortie(store.world, liveTuning(), seed);
  store.epoch += 1;
  store.clock.acc = 0;
  store.clock.lastSimTime = 0;
  store.time.paused = false;
  store.botMem = {};
  consumeEdges();
}

export function makeTick() {
  return function tick(p: Presenter, frameDt: number) {
    const T = liveTuning();
    const tc = store.time;
    const clock = store.clock;
    const settings = store.settings;
    const { input, meta } = pollInput(frameDt, T.stickDeadzone, T.stickCurve);
    let w = store.world;

    // ── flow: title → sortie → debrief → sortie … ──
    const mode = w.mission.mode;
    if (mode === "title") {
      tc.paused = false;
      if (meta.anyPressed) startSortie();
    } else {
      if (meta.pausePressed) tc.paused = !tc.paused;
      if (mode === "results" && meta.confirmPressed && w.mission.t > 1.0 && !tc.paused) startSortie();
    }
    w = store.world;

    // ── who is flying? ──
    // The autopilot takes the stick on the title card, when asked (O), and when
    // you look away — tab to your editor and it keeps the ship alive while you
    // tweak. Touch any control and it is yours again that same frame.
    const handsOff = T.autopilotIdleSeconds > 0 && meta.idle > T.autopilotIdleSeconds;
    const lookedAway = T.autopilotOnBlur && !meta.focused && meta.idle > 1.0;
    const forced = settings.autopilot || w.mission.mode === "title";
    const auto = forced || handsOff || lookedAway;
    if (forced) consumeEdges(); // presses made while the autopilot is locked in don't queue up

    let steps = 0;
    const runStep = () => {
      if (auto) {
        copyInput(applied, botInput(w, T, store.botMem));
      } else {
        copyInput(applied, input);
        if (steps > 0) applied.artilleryPressed = applied.rocketPressed = applied.rollLeft = applied.rollRight = false;
      }
      step(w, applied, FIXED, T);
      // a latched press is consumed by exactly one sim step, however many steps this frame holds
      if (!auto && steps === 0) consumeEdges();
      steps++;
    };

    if (tc.paused) {
      // frozen sim: advance only the exact number of requested single steps
      clock.acc = 0;
      let n = tc.pendingSteps;
      tc.pendingSteps = 0;
      while (n-- > 0) runStep();
    } else {
      // realtime, scaled: 0.5x slow-mo, 2x fast, etc. (plus the kill-cam's own dip)
      const cinematic = w.slowmo > 0 ? T.killcamScale : 1;
      clock.acc += Math.min(frameDt, MAX_FRAME) * tc.scale * cinematic;
      let guard = 0;
      while (clock.acc >= FIXED && guard++ < 96) {
        runStep();
        clock.acc -= FIXED;
      }
      if (guard >= 96) clock.acc = 0;
    }
    if (steps === 0) {
      // nothing simulated this frame: show the live stick anyway (edges stay latched for the next step)
      if (!auto) { copyInput(applied, input); applied.artilleryPressed = applied.rocketPressed = applied.rollLeft = applied.rollRight = false; }
    }

    clock.stepsThisFrame = steps;
    clock.frames += 1;
    clock.frameMs += (frameDt * 1000 - clock.frameMs) * 0.08;
    clock.fps = 1000 / Math.max(0.001, clock.frameMs);

    // alpha = how far we are between the last sim step and the next one.
    // When paused/stepping there's no "between", so snap to the current state.
    const alpha = tc.paused ? 1 : clock.acc / FIXED;

    // render always runs at the display's rate
    present(p, w, T, alpha, frameDt, meta, auto, true);
  };
}

// ── Scripted time (dev tools, the screenshot/video harness, tests) ──────────
export interface ScriptOptions {
  /** Virtual frames per second while presenting (default 60 → 2 sim steps per frame). */
  fps?: number;
  /** "none" = advance perceptual state but skip GPU work; "all" = draw every virtual frame. */
  draw?: "none" | "all";
  /** Who flies: the autopilot (default), a neutral stick, or your own function of the world. */
  pilot?: "bot" | "idle" | ((w: World, T: Tuning) => Partial<Input>);
}

const idleInput = neutralInput();
const scriptMeta: InputMeta = {
  device: "keyboard", gamepadConnected: false, gamepadName: "", gamepadBlocked: false,
  held: {
    up: false, down: false, left: false, right: false, boost: false, brake: false,
    gatling: false, artillery: false, rocket: false, rollL: false, rollR: false, pause: false,
  },
  stickX: 0, stickY: 0, anyPressed: false, pausePressed: false, confirmPressed: false, idle: 99, focused: true,
};

/**
 * Advance the sim by exact, wall-clock-free time. With no presenter this is a
 * pure fast-forward (events dropped). With one, events and frames are delivered
 * as if the game ran at `fps` — deterministic warm-up for screenshots, and
 * frame-exact capture for video.
 */
export function runScripted(p: Presenter | null, seconds: number, opts: ScriptOptions = {}) {
  const T = liveTuning();
  const w = store.world;
  const fps = opts.fps ?? 60;
  const stepsPerFrame = Math.max(1, Math.round(SIM_HZ / fps));
  const total = Math.round(seconds * SIM_HZ);
  const pilot = opts.pilot ?? "bot";
  const bot = pilot === "bot";
  let done = 0;
  while (done < total) {
    const n = Math.min(stepsPerFrame, total - done);
    for (let i = 0; i < n; i++) {
      if (typeof pilot === "function") copyInput(applied, { ...idleInput, ...pilot(w, T) });
      else copyInput(applied, bot ? botInput(w, T, store.botMem) : idleInput);
      step(w, applied, FIXED, T);
    }
    done += n;
    if (p) present(p, w, T, 1, n * FIXED, scriptMeta, bot, opts.draw === "all");
    else w.events.length = 0;
  }
  store.clock.acc = 0;
  store.clock.lastSimTime = w.time;
}
