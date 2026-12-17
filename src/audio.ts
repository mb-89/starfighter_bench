// ─────────────────────────────────────────────────────────────────────────────
// audio.ts — the sound of the thing. Every sample is synthesised in code.
//
// The rig is the part main.ts holds: it owns the browser's AudioContext and
// decides WHEN there is sound at all. The sound itself lives in src/audio/:
//
//   dsp.ts, parts.ts, sounds-*.ts   the one-shots, as arithmetic (no Web Audio)
//   sounds.ts                       the table of them: the cue list and the mix
//   bank.ts, bank-worker.ts         renders that table, off the main thread
//   mixer.ts                        buses, limiter, ducking — and TIME: the tape
//   voices.ts                       plays one-shots: voice limits, stereo, distance
//   cues.ts                         what happened → what you hear
//   loop-engine / -gatling / -frigate   the continuous sounds, steered by the world
//   score.ts, score-book.ts         the generative score
//   session.ts                      all of the above on one context
//
// THE RULES THE RIG KEEPS
//   • Browsers will not start audio before a user gesture. Until unlock() the
//     rig is silent and harmless — but the bank is already rendering, so the
//     first key press has sounds to play.
//   • Events are held until the frame they arrive with, because only frame()
//     knows whether that frame is drawn, muted, or part of a fast-forward. A
//     frame nobody hears drops its events: nothing ever comes back later as a
//     wall of noise.
//   • Muted, or the tab hidden: the context is put to sleep, not just turned down.
//   • dispose() closes the context, and every node, source and worker goes with
//     it. A rebuilt rig reads the world on its next frame and carries on.
// ─────────────────────────────────────────────────────────────────────────────
import type { GameEvent, World } from "./world.ts";
import type { Tuning } from "./tuning.ts";
import type { FrameView } from "./loop.ts";
import { createBank } from "./audio/bank.ts";
import { createSession, type Session, type SessionStats } from "./audio/session.ts";

export interface AudioRig {
  /** Call from a user gesture: browsers won't start audio otherwise. Safe to call repeatedly. */
  unlock(): void;
  event(ev: GameEvent, w: World, T: Tuning): void;
  frame(view: FrameView): void;
  dispose(): void;
}

/** What `__sfAudio()` answers in the console: the rig's own account of itself. */
export interface AudioReport extends Partial<SessionStats> {
  state: "locked" | AudioContextState;
  sampleRate: number;
  rendered: number; // sounds in the bank so far…
  sounds: number; // …out of this many
  renderer: string; // where they are being rendered: worker | main | idle
}

const RENDER_SLICE_MS = 3; // per-frame budget for rendering sounds here when no worker could start
const MUTE_GRACE = 0.5; // seconds of mute before the context sleeps (room for the fade-out)
const START_GRACE = 0.5; // seconds a brand-new context may take to start while we already schedule against it

type Probe = { __sfAudio?: () => AudioReport };

export function createAudio(): AudioRig {
  const able = typeof AudioContext !== "undefined" && typeof document !== "undefined";
  const bank = createBank();
  const events: GameEvent[] = [];
  let ctx: AudioContext | null = null;
  let session: Session | null = null;
  let ran = false; // the context has been heard running at least once
  let starting = 0; // seconds spent waiting for a new context to start
  let mutedFor = 0;
  let away = false; // the last frame went unplayed (asleep): the next one catches up before it makes a sound

  function wake() {
    if (ctx && ctx.state !== "running" && ctx.state !== "closed" && !document.hidden) void ctx.resume().catch(() => {});
  }
  function sleep() {
    if (ctx && ctx.state === "running") void ctx.suspend().catch(() => {});
  }
  const onVisibility = () => (document.hidden ? sleep() : wake());
  if (able) document.addEventListener("visibilitychange", onVisibility);

  const report = (): AudioReport => ({
    state: ctx ? ctx.state : "locked",
    sampleRate: ctx ? ctx.sampleRate : 0,
    rendered: bank.ready,
    sounds: bank.total,
    renderer: bank.mode,
    ...(session && ctx && ctx.state === "running" ? session.stats() : null),
  });
  const probe = globalThis as Probe;
  probe.__sfAudio = report;

  return {
    unlock() {
      if (!able) return;
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: "interactive" });
        session = createSession(ctx, bank);
        away = false; // the very next frame is heard: it may carry the fanfare of the sortie this key press starts
      }
      wake(); // also the way back from a mute: the key that unmutes is a gesture
    },

    event(ev) {
      if (session) events.push(ev);
    },

    frame(view) {
      if (!able) return;
      bank.work(RENDER_SLICE_MS);
      if (!ctx || !session) return;
      try {
        const muted = view.settings.muted;
        mutedFor = muted ? mutedFor + view.frameDt : 0;
        if (muted && mutedFor > MUTE_GRACE) sleep();
        else if (!muted && ran) wake();

        // A new context takes a moment to start. Schedule against it anyway — its clock
        // stands at zero until it does — so the key press that unlocked the sound is not lost.
        if (ctx.state === "running") ran = true;
        else if (!ran) starting += view.frameDt;
        if (ctx.state !== "running" && (ran || starting > START_GRACE)) {
          away = true;
          return;
        }
        session.frame(view, events, view.draw && !muted && !away);
        away = false;
      } finally {
        events.length = 0;
      }
    },

    dispose() {
      if (able) document.removeEventListener("visibilitychange", onVisibility);
      session?.dispose();
      session = null;
      bank.dispose();
      if (ctx) void ctx.close().catch(() => {});
      ctx = null;
      events.length = 0;
      if (probe.__sfAudio === report) delete probe.__sfAudio;
    },
  };
}
