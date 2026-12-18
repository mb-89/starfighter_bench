// ─────────────────────────────────────────────────────────────────────────────
// session.ts — everything that needs an audio context, wired together.
//
// One Session is one context's worth of sound: the mixer, the voices that play
// the bank, the cue sheet, the three continuous loops and the score. It is built
// on a BaseAudioContext, so the game (audio.ts, a live AudioContext) and the
// checker (tools/audio-check.mjs, an OfflineAudioContext) run the same code.
//
// frame() is the whole contract: hand it the frame's view and the events that
// arrived with it. `heard` false means "follow the world but make no new sound"
// — a muted frame, a fast-forward, the first frame after the context was away.
// ─────────────────────────────────────────────────────────────────────────────
import type { FrameView } from "../loop.ts";
import type { GameEvent } from "../world.ts";
import type { Bank } from "./bank.ts";
import { createMixer } from "./mixer.ts";
import { createVoices } from "./voices.ts";
import { createCues } from "./cues.ts";
import { createEngine } from "./loop-engine.ts";
import { createGatling } from "./loop-gatling.ts";
import { createFrigateLoop } from "./loop-frigate.ts";
import { createScore } from "./score.ts";

/** What a test or a curious developer can ask a running session. */
export interface SessionStats {
  time: number; // the context's clock
  active: number; // one-shot voices sounding now
  started: number; // …started so far
  skipped: number; // …refused so far (voice gaps, frame allowance, not rendered yet)
  mood: string; // what the score is playing
  step: number; // sixteenths played so far
  peak: number; // loudest output sample of the last few milliseconds
}

export interface Session {
  frame(view: FrameView, events: readonly GameEvent[], heard: boolean): void;
  stats(): SessionStats;
  dispose(): void;
}

export function createSession(ctx: BaseAudioContext, bank: Bank): Session {
  const mixer = createMixer(ctx);
  const voices = createVoices(mixer, bank);
  const gatling = createGatling(mixer, voices);
  const cues = createCues(mixer, voices, gatling);
  const engine = createEngine(mixer);
  const frigate = createFrigateLoop(mixer);
  const score = createScore(mixer, voices);

  let epoch = -1;
  let meter: AnalyserNode | null = null;
  const scope = new Float32Array(2048); // what stats() listens through

  return {
    frame(view, events, heard) {
      mixer.frame(view);
      voices.listen(view.w.ship.pos.x, view.T);

      // a different world (restart, rewind, loaded state): what was ringing belongs to the old one.
      // (The score is left alone: it reads the world every frame and changes tune only if the world did.)
      // This frame's events are the new world's own (a sortie's opening fanfare arrives with its epoch).
      if (view.epoch !== epoch) {
        epoch = view.epoch;
        voices.hush();
        cues.sync(view);
        gatling.sync(view);
      }

      if (heard) {
        // On a stopped tape nothing new can be heard, so nothing new is started: what the . key
        // steps through is watched in silence (and can never come back as a pile on resume).
        if (!view.time.paused) for (let i = 0; i < events.length; i++) cues.event(events[i], view);
        cues.frame(view);
        gatling.frame(view);
        score.frame(view, cues.warned);
      } else {
        cues.sync(view);
        gatling.sync(view);
      }
      engine.frame(view);
      frigate.frame(view);
    },

    stats() {
      if (!meter) {
        meter = ctx.createAnalyser();
        meter.fftSize = scope.length;
        mixer.output.connect(meter);
      }
      let peak = 0;
      meter.getFloatTimeDomainData(scope);
      for (let i = 0; i < scope.length; i++) peak = Math.max(peak, Math.abs(scope[i]));
      const count = voices.count();
      return { time: ctx.currentTime, ...count, mood: score.mood, step: score.step, peak };
    },

    dispose() {
      score.dispose();
      frigate.dispose();
      engine.dispose();
      gatling.dispose();
      voices.dispose();
      mixer.dispose();
      meter?.disconnect();
    },
  };
}
