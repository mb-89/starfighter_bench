// ─────────────────────────────────────────────────────────────────────────────
// main.ts — entry point + HMR orchestration.
//
// Persistence strategy for bumpless reloads:
//   • world state         → store.ts (never edited; also anchored on globalThis) → always survives
//   • tuning + systems    → main accepts loop.ts and swaps the tick              → state intact
//   • renderer            → main accepts render/scene.ts and rebuilds it         → world intact
//   • HUD / audio / rumble→ each accepted and rebuilt on its own                  → world intact
//   • main.ts itself      → self-accepting; hands its live objects to the next   → world + WebGL intact
//   • anything else (dev) → full page reload, world restored from sessionStorage → world intact
//
// Net effect: edit a number in tuning.ts, hit save, and the ship changes mid-flight
// without losing position, velocity, enemies, or the WebGL context. The HUD
// shows a toast with exactly which numbers changed.
// ─────────────────────────────────────────────────────────────────────────────

import { store, applySnapshot, takeSnapshot, saveSession, loadSession } from "./store.ts";
import { WORLD_VERSION, type World } from "./world.ts";
import { initInput, loadKeyboardLayout } from "./input.ts";
import * as loopMod from "./loop.ts";
import * as sceneMod from "./render/scene.ts";
import * as hudMod from "./hud/hud.ts";
import * as audioMod from "./audio.ts";
import * as hapticsMod from "./haptics.ts";
import type { Presenter } from "./loop.ts";
import type { Engine } from "./render/scene.ts";
import type { Hud } from "./hud/hud.ts";
import type { AudioRig } from "./audio.ts";
import type { Haptics } from "./haptics.ts";
import { installDebug } from "./dev/debug.ts";

type LoopModule = typeof import("./loop.ts");

/** Everything that outlives a hot reload of this file. */
interface Live {
  loop: LoopModule;
  tick: ReturnType<LoopModule["makeTick"]>;
  engine: Engine | null;
  hud: Hud | null;
  audio: AudioRig | null;
  haptics: Haptics | null;
  raf: number;
  frozen: boolean; // capture mode: the harness drives time, not requestAnimationFrame
  audioUnlocked: boolean;
  tuning: Record<string, unknown>; // last tuning values seen (for the reload diff toast)
}

interface HotData { live?: Live; }
const carried: HotData = (import.meta.hot?.data as HotData) ?? {};
const firstBoot = !carried.live;

const app = document.getElementById("app")!;
const hudRoot = document.getElementById("hud")!;

// ── fault isolation: a crash in one perceptual layer must not stop the sim ──
const faults: Record<string, number> = {};
function fault(where: string, err: unknown) {
  const n = (faults[where] = (faults[where] ?? 0) + 1);
  if (n <= 3) console.error(`[starfighter] ${where} failed`, err);
  if (n === 1 && where !== "hud") {
    try { live.hud?.toast(`${where} error`, [String((err as Error)?.message ?? err).slice(0, 90)], "warn"); } catch { /* hud is down too */ }
  }
}

function build<T>(what: string, make: () => T): T | null {
  try { return make(); } catch (err) { fault(what, err); return null; }
}

const live: Live = carried.live ?? {
  loop: loopMod,
  tick: loopMod.makeTick(),
  engine: null,
  hud: null,
  audio: null,
  haptics: null,
  raf: 0,
  frozen: false,
  audioUnlocked: false,
  tuning: { ...loopMod.TUNING },
};
if (!firstBoot) {
  // This file — or something below it that nobody else accepts (world.ts, input.ts) —
  // was just reloaded, and the loop module came along: take the fresh one.
  live.loop = loopMod;
  live.tick = loopMod.makeTick();
  live.tuning = { ...loopMod.TUNING };
}

// The perceptual side as the loop sees it: renderer, HUD, audio, rumble.
const presenter: Presenter = {
  event(ev, w, T) {
    try { live.audio?.event(ev, w, T); } catch (e) { fault("audio", e); }
    try { live.engine?.event(ev, w, T); } catch (e) { fault("renderer", e); }
    try { live.hud?.event(ev, w, T); } catch (e) { fault("hud", e); }
    try { live.haptics?.event(ev, w, T); } catch (e) { fault("rumble", e); }
  },
  frame(view) {
    try { live.engine?.frame(view); } catch (e) { fault("renderer", e); }
    try { live.hud?.frame(view, live.engine); } catch (e) { fault("hud", e); }
    try { live.audio?.frame(view); } catch (e) { fault("audio", e); }
    try { live.haptics?.frame(view); } catch (e) { fault("rumble", e); }
  },
};

function toast(title: string, lines?: string[], tone?: "info" | "good" | "warn") {
  try { live.hud?.toast(title, lines, tone); } catch (e) { fault("hud", e); }
}

// ── dev / time-control keys (right hand; the left hand never leaves the game) ──
function cycleScale(dir: number) {
  const t = store.time;
  const scales = live.loop.TIME_SCALES;
  t.paused = false;
  // snap to the nearest known scale, then step
  let idx = 0;
  let bestD = Infinity;
  for (let i = 0; i < scales.length; i++) {
    const d = Math.abs(scales[i] - t.scale);
    if (d < bestD) { bestD = d; idx = i; }
  }
  idx = Math.max(0, Math.min(scales.length - 1, idx + dir));
  t.scale = scales[idx];
}

function toggleFullscreen() {
  const doc = document as Document & { fullscreenElement: Element | null };
  const kb = (navigator as Navigator & { keyboard?: { lock?: (keys?: string[]) => Promise<void>; unlock?: () => void } }).keyboard;
  if (doc.fullscreenElement) {
    kb?.unlock?.();
    void document.exitFullscreen?.().catch(() => {});
  } else {
    // with the keyboard locked, Ctrl+W and friends reach the game instead of the browser
    void document.documentElement.requestFullscreen?.()
      .then(() => kb?.lock?.().catch(() => {}))
      .catch(() => toast("fullscreen refused", ["click the game once, then press F again"], "warn"));
  }
}

function quickSave() {
  store.saveSlot = JSON.stringify(store.world);
  toast("state saved", [`sortie t=${store.world.mission.t.toFixed(1)}s · 0 restores it`], "good");
}

function quickLoad() {
  if (!store.saveSlot) { toast("no saved state", ["9 saves one"], "warn"); return; }
  const world = JSON.parse(store.saveSlot) as World;
  const ok = applySnapshot({ v: WORLD_VERSION, world, time: store.time, overrides: store.overrides, settings: store.settings }, { worldOnly: true });
  toast(ok ? "state restored" : "saved state is from an older build", undefined, ok ? "good" : "warn");
}

function onDevKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
  if (e.metaKey || e.altKey) return; // (Ctrl is the brake: stepping with a held brake must work)
  // holding , or . scrubs through time (key repeat ≈ 30 Hz × 4 ticks ≈ real time); everything else is one press
  const scrub = e.code === "Period" || e.code === "Comma";
  if (e.repeat && !scrub) return;
  const t = store.time;
  const s = store.settings;
  switch (e.code) {
    case "Period": t.paused = true; t.pendingSteps += e.repeat ? 4 : 1; break; // step forward (auto-pauses)
    case "Comma": live.loop.rewind(e.repeat ? 4 : 1); break; // step BACK: the flight tape re-flies the past exactly
    case "Slash": toast(live.loop.toggleReplay()); break; // instant-replay loop of your last seconds of stick
    case "BracketRight": cycleScale(+1); break; // faster
    case "BracketLeft": cycleScale(-1); break; // slower
    case "Digit1": t.scale = 1; t.paused = false; break; // back to realtime
    case "KeyT": s.panel = !s.panel; break; // live tuning sliders
    case "KeyG": s.telemetry = !s.telemetry; break; // feel graphs
    case "KeyH": case "F1": s.help = !s.help; break; // controls card
    case "KeyM": s.muted = !s.muted; toast(s.muted ? "sound off" : "sound on"); break;
    case "KeyN": s.music = !s.music; toast(s.music ? "music on" : "music off"); break;
    case "KeyO": s.autopilot = !s.autopilot; toast(s.autopilot ? "autopilot engaged" : "autopilot off — you have the stick"); break;
    case "KeyU": s.hud = !s.hud; break; // clean screen
    case "KeyF": toggleFullscreen(); break;
    case "Digit9": quickSave(); break;
    case "Digit0": quickLoad(); break;
    case "Backspace": if (store.world.mission.mode !== "title") { live.loop.startSortie(); toast("sortie restarted"); } break;
    default: return;
  }
  e.preventDefault();
}

function unlockAudio() {
  live.audioUnlocked = true;
  try { live.audio?.unlock(); } catch (e) { fault("audio", e); }
}

window.addEventListener("keydown", onDevKey);
window.addEventListener("keydown", unlockAudio);
window.addEventListener("pointerdown", unlockAudio);

// ── frame loop ──────────────────────────────────────────────────────────────
let last = performance.now();
function frame(now: number) {
  live.raf = requestAnimationFrame(frame);
  const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
  last = now;
  try { live.tick(presenter, dt); } catch (e) { fault("sim", e); }
}
function startLoop() {
  cancelAnimationFrame(live.raf);
  if (live.frozen) return;
  last = performance.now();
  live.raf = requestAnimationFrame(frame);
}

// ── boot ────────────────────────────────────────────────────────────────────
function boot(restored: unknown) {
  initInput();
  void loadKeyboardLayout();

  const q = new URLSearchParams(location.search);
  let resumed = false;
  // the artifact host hands back the last snapshot after it reloads the page
  if (restored && typeof restored === "object" && (restored as { v?: number }).v === WORLD_VERSION) {
    resumed = applySnapshot(restored as Parameters<typeof applySnapshot>[0]);
  }
  if (!resumed && import.meta.env.DEV && !q.has("fresh")) resumed = loadSession();

  if (q.has("mute")) store.settings.muted = true;
  if (q.has("nohud")) store.settings.hud = false;

  live.engine = build("renderer", () => sceneMod.createEngine(app));
  live.hud = build("hud", () => hudMod.createHud(hudRoot));
  live.audio = build("audio", () => audioMod.createAudio());
  live.haptics = build("rumble", () => hapticsMod.createHaptics());

  // harness / deep-link parameters: ?demo&seed=7&ff=35&pause&capture (&title = stay on the title card)
  if (q.has("demo") || q.has("ff") || q.has("capture")) {
    const seed = q.has("seed") ? Number(q.get("seed")) >>> 0 : undefined;
    if (!q.has("title")) live.loop.startSortie(seed);
    store.settings.autopilot = true;
    const ff = Number(q.get("ff") ?? 0);
    if (ff > 0) {
      const warm = Math.min(ff, 2);
      live.loop.runScripted(null, ff - warm);
      live.loop.runScripted(presenter, warm, { draw: "none" });
    }
    if (q.has("pause")) store.time.paused = true;
    if (q.has("capture")) live.frozen = true;
  }

  if (resumed) toast("session resumed", ["picked up where the reload left off"], "good");
  startLoop();
}

if (firstBoot) {
  // Hosted as an artifact, the page may be reloaded under the player when a new
  // version is published: hand the host a plain-JSON snapshot so the next load
  // resumes mid-flight. (The world being plain data is what makes this trivial.)
  const host = (window as unknown as { claude?: { hot?: { snapshot?: (f: () => unknown) => void; ready?: (f: (d: unknown) => void) => void; data?: unknown } } }).claude?.hot;
  try { host?.snapshot?.(() => JSON.parse(JSON.stringify(takeSnapshot()))); } catch { /* not hosted */ }
  let booted = false;
  const once = (d: unknown) => { if (!booted) { booted = true; boot(d); } };
  if (host?.ready) {
    try { host.ready(once); } catch { once(host?.data ?? {}); }
    setTimeout(() => once(host?.data ?? {}), 1500); // never hang on the host
  } else {
    once(host?.data ?? {});
  }
  if (import.meta.env.DEV) window.addEventListener("pagehide", saveSession);
} else {
  // hot reload of main.ts (or of a file only it accepts): same engine, same world, fresh wiring
  store.reloads += 1;
  toast("re-wired", ["same world, same canvas"], "good");
  startLoop();
}

installDebug({
  store,
  presenter,
  loop: () => live.loop,
  freeze: (on: boolean) => { live.frozen = on; startLoop(); },
  engine: () => live.engine,
  tick: (frameDt: number) => { try { live.tick(presenter, frameDt); } catch (e) { fault("sim", e); } },
});

// ── hot reload wiring ───────────────────────────────────────────────────────
function diffTuning(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  const lines: string[] = [];
  for (const k of Object.keys(after)) {
    if (before[k] !== after[k]) lines.push(`${k}  ${String(before[k])} → ${String(after[k])}`);
  }
  return lines;
}

// NOTE: Vite finds accepted modules by scanning the source for the literal text
// `import.meta.hot.accept(` — an alias (`const hot = import.meta.hot; hot.accept(…)`)
// is invisible to it and every save would fall back to a full page reload.
if (import.meta.hot) {
  // tuning.ts or any system changed: grab the new tick. The world is untouched.
  import.meta.hot.accept("./loop.ts", (mod) => {
    if (!mod) return;
    const m = mod as unknown as LoopModule;
    const changed = diffTuning(live.tuning, m.TUNING as unknown as Record<string, unknown>);
    live.loop = m;
    live.tick = m.makeTick();
    live.tuning = { ...m.TUNING };
    store.reloads += 1;
    if (changed.length) toast("tuning.ts — live", changed.slice(0, 6).concat(changed.length > 6 ? [`…and ${changed.length - 6} more`] : []), "good");
    else toast("systems reloaded", ["new logic, same world"], "good");
  });
  // the renderer changed: rebuild the scene graph (heavier — visual reset only).
  import.meta.hot.accept("./render/scene.ts", (mod) => {
    if (!mod) return;
    try { live.engine?.dispose(); } catch (e) { fault("renderer", e); }
    faults.renderer = 0;
    live.engine = build("renderer", () => (mod as unknown as typeof sceneMod).createEngine(app));
    store.reloads += 1;
    toast("renderer rebuilt", ["new look, same world"], "good");
  });
  import.meta.hot.accept("./hud/hud.ts", (mod) => {
    if (!mod) return;
    try { live.hud?.dispose(); } catch (e) { fault("hud", e); }
    faults.hud = 0;
    live.hud = build("hud", () => (mod as unknown as typeof hudMod).createHud(hudRoot));
    store.reloads += 1;
    toast("HUD rebuilt", undefined, "good");
  });
  import.meta.hot.accept("./audio.ts", (mod) => {
    if (!mod) return;
    try { live.audio?.dispose(); } catch (e) { fault("audio", e); }
    faults.audio = 0;
    live.audio = build("audio", () => (mod as unknown as typeof audioMod).createAudio());
    if (live.audioUnlocked) unlockAudio();
    store.reloads += 1;
    toast("audio rebuilt", undefined, "good");
  });
  import.meta.hot.accept("./haptics.ts", (mod) => {
    if (!mod) return;
    live.haptics = build("rumble", () => (mod as unknown as typeof hapticsMod).createHaptics());
    store.reloads += 1;
  });
  // main.ts itself (and anything only it imports): re-run with the same live objects.
  import.meta.hot.accept();
  import.meta.hot.dispose((d: HotData) => {
    cancelAnimationFrame(live.raf);
    window.removeEventListener("keydown", onDevKey);
    window.removeEventListener("keydown", unlockAudio);
    window.removeEventListener("pointerdown", unlockAudio);
    d.live = live;
  });
}
