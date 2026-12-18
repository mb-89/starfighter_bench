// ─────────────────────────────────────────────────────────────────────────────
// bench.ts — the rig on a test bench.
//
// The game's audio is built on a BaseAudioContext so that this can exist: the
// very same Session (mixer, voices, cue sheet, loops, score) rendered through an
// OfflineAudioContext, with a staged world in front of it instead of a player.
// The bench presents frames exactly as a display would — it stops the offline
// clock every sixtieth of a second (or at the rate a scene asks for), steps the
// real sim, hands the session that frame's view and events, and lets the clock
// run on.
//
// What comes out is a Take: the samples, flags at the moments things were asked
// to happen, and the verdicts of the rules the scene was held against. The
// scenes are written in the files beside this one (stage.ts says what a scene
// is); the measuring and the drawing are scope.ts and print.ts.
//
// Not part of the game — nothing in the game imports this; tools/audio-check.mjs
// does, and hands in the sim.
// ─────────────────────────────────────────────────────────────────────────────
import type { FrameView } from "../../loop.ts";
import type { Tuning } from "../../tuning.ts";
import type { Input, InputMeta } from "../../input.ts";
import { createWorld, type GameEvent, type World } from "../../world.ts";
import { createBank, type Bank } from "../bank.ts";
import { createSession } from "../session.ts";
import { createMixer } from "../mixer.ts";
import { createVoices } from "../voices.ts";
import { RENDER_RATE, SOUNDS, SOUND_NAMES, type SoundName } from "../sounds.ts";
import { snaps, type Mark, type Take, type Verdict } from "./scope.ts";
import { verdict, type Bench, type Job, type Scene, type Sim, type Stage } from "./stage.ts";
import { weaponJobs } from "./weapons.ts";
import { loopJobs } from "./loops.ts";
import { scoreJobs } from "./score.ts";
import { ruleJobs } from "./rules.ts";
import { reelJobs } from "./reel.ts";

/** Frames a second the bench presents unless a scene asks otherwise: what most displays do. */
export const FPS = 60;
const LEAD_IN = 0.02; // seconds of silence before a one-shot, so its picture shows the attack
const RING_OUT = 0.25; // …and after it, for whatever the mixer adds
const SILENT_BELOW = 0.001; // a bank rendering quieter than this was never a sound
const LOOSE_END = 0.002; // a rendering must end this close to zero, or stopping it clicks

const neutral = (): Input => ({
  moveX: 0, moveY: 0, boost: 0, brake: 0, gatlingHeld: false,
  artilleryPressed: false, rocketPressed: false, rollLeft: false, rollRight: false,
});

const NOBODY: InputMeta = {
  device: "keyboard", gamepadConnected: false, gamepadName: "", gamepadBlocked: false,
  held: {
    up: false, down: false, left: false, right: false, boost: false, brake: false,
    gatling: false, artillery: false, rocket: false, rollL: false, rollR: false, pause: false,
  },
  stickX: 0, stickY: 0, anyPressed: false, pausePressed: false, confirmPressed: false, idle: 0, focused: true,
};

/** One turn of the event loop: whatever was already waiting in line gets to run first. */
const line = new MessageChannel();
const turn = () => (globalThis as unknown as { __turn?: () => Promise<void> }).__turn ? (globalThis as unknown as { __turn: () => Promise<void> }).__turn() : plainTurn(); /*DEBUG*/
const plainTurn = () => new Promise<void>((resolve) => {
  line.port1.onmessage = () => resolve();
  line.port2.postMessage(0);
});

function viewOf(w: World, T: Tuning, music: boolean, hz: number, fps = FPS): FrameView {
  return {
    w, T, alpha: 1, simTime: w.time, fxDt: 0, frameDt: 1 / fps,
    time: { scale: 1, paused: false, pendingSteps: 0 },
    clock: { acc: 0, alpha: 1, stepsThisFrame: 0, frames: 0, fps, frameMs: 1000 / fps, lastSimTime: w.time },
    settings: { muted: false, music, autopilot: false, help: false, telemetry: false, panel: false, hud: true },
    input: neutral(), meta: NOBODY, autopilot: false, epoch: 1, reloads: 0, tuningDoc: [], fileTuning: T, draw: true, simHz: hz,
    tape: { tick: 0, begin: 0, end: 0, inPast: false, loop: false, loopStart: 0, loopEnd: 0 },
  };
}

/** The bank, with a tally of what was asked of it: every buffer handed out is one sound started. */
function tallying(bank: Bank): { bank: Bank; played: Record<string, number> } {
  const played: Record<string, number> = {};
  return {
    played,
    bank: {
      buffer(name, variant) {
        const b = bank.buffer(name, variant);
        if (b) played[name] = (played[name] ?? 0) + 1;
        return b;
      },
      samples: (name, variant) => bank.samples(name, variant),
      want: (name) => bank.want(name),
      work: (budget) => bank.work(budget),
      get ready() { return bank.ready; },
      total: bank.total,
      get mode() { return bank.mode; },
      dispose() {},
    },
  };
}

function takeOf(scene: Pick<Scene, "name" | "group" | "about" | "silent">, rendered: AudioBuffer, marks: Mark[], played: Record<string, number>): Take {
  return {
    name: scene.name, group: scene.group, about: scene.about, rate: rendered.sampleRate,
    left: rendered.getChannelData(0), right: rendered.getChannelData(1),
    marks, silent: scene.silent ?? false, heard: { ...played }, verdicts: [],
  };
}

/** Fill a bank, and line up every job the checker can run. `seed` picks the range the whole-sortie job flies. */
export async function createBench(sim: Sim, seed = 7): Promise<{ jobs: Job[] }> {
  const bank = createBank();
  const began = performance.now();
  while (!bank.work(40)) await new Promise((r) => setTimeout(r, 20));
  const bankReport = `${bank.total} renderings in ${((performance.now() - began) / 1000).toFixed(2)} s, ${bank.mode === "main" ? "on the main thread (no worker could start)" : "in the worker"}`;
  const step = 1 / sim.hz;
  const levels: Record<string, number> = {};

  async function perform(scene: Scene): Promise<Take> {
    const { w, T } = scene;
    const ctx = new OfflineAudioContext(2, Math.ceil(scene.seconds * RENDER_RATE), RENDER_RATE);
    const tally = tallying(bank);
    const session = createSession(ctx, tally.bank);
    const fps = scene.fps ?? FPS;
    const view = viewOf(w, T, scene.music, sim.hz, fps);
    const marks: Mark[] = [];
    const events: GameEvent[] = [];
    const memory: Record<string, number> = {};
    let now = 0;
    const stage: Stage = {
      w, view, events, heard: true, played: tally.played,
      mark: (label) => marks.push({ at: now, label }),
      stats: () => session.stats(),
    };

    const stepOnce = () => {
      const input = scene.pilot === "bot" ? sim.botInput(w, T, memory) : { ...neutral(), ...(scene.pilot ? scene.pilot(w, now) : null) };
      view.input = input;
      sim.step(w, input, step, T);
      for (const ev of w.events) {
        events.push(ev);
        const flag = scene.flags?.[ev.kind];
        if (flag) marks.push({ at: now, label: typeof flag === "string" ? flag : flag(ev) });
      }
      w.events.length = 0;
    };

    // the frame loop of loop.ts, with the offline clock standing in for the wall clock
    let owed = 0, lastSimTime = w.time;
    let failure: unknown = null;
    const frame = (index: number) => {
      now = index / fps;
      events.length = 0;
      stage.heard = true;
      scene.direct?.(now, stage);
      const time = view.time;
      if (scene.pilot === null) {
        if (!time.paused) w.time += time.scale / fps; // a posed world still has a clock
        view.simTime = w.time;
      } else if (time.paused) {
        owed = 0;
        for (let n = time.pendingSteps; n > 0; n--) stepOnce(); // the . key: exact single steps on a stopped clock
        time.pendingSteps = 0;
        view.simTime = w.time;
      } else {
        owed += (time.scale * (w.slowmo > 0 ? T.killcamScale : 1)) / fps;
        while (owed >= step - 1e-9) {
          stepOnce();
          owed -= step;
        }
        view.simTime = w.time - (1 - Math.max(0, owed) / step) * step;
      }
      view.fxDt = Math.max(0, Math.min(0.5, view.simTime - lastSimTime));
      lastSimTime = view.simTime;
      session.frame(view, events, stage.heard && !view.settings.muted);
      scene.settle?.(now, stage);
    };
    const guarded = (index: number) => {
      try { if (!failure) frame(index); } catch (err) { failure = err; }
    };

    // A voice that ran out hands its seat back in an "ended" event. Let those land before each frame, as they
    // have in a live context: otherwise which voice is cut next hangs on a race between two threads, and two
    // renders of one scene are not the same render.
    const frames = Math.floor(scene.seconds * fps);
    for (let f = 1; f < frames; f++) void ctx.suspend(f / fps).then(turn).then(() => { guarded(f); return ctx.resume(); });
    guarded(0);
    const rendered = await ctx.startRendering();
    session.dispose();
    if (failure) throw failure;

    const take = takeOf(scene, rendered, marks.sort((a, b) => a.at - b.at), tally.played);
    take.verdicts = scene.judge?.(take) ?? [];
    return take;
  }

  const bench: Bench = {
    sim, bank, levels, perform,
    range(over = {}) {
      const T: Tuning = { ...sim.tuning, missionMode: "sandbox", ...over };
      const w = createWorld(7);
      sim.beginSortie(w, T, 7);
      w.events.length = 0; // the fanfare belongs to a real sortie
      return { w, T };
    },
  };

  /** Every rendering in the bank, by the numbers: nothing missing, nothing silent, nothing that would click. */
  const bankJob: Job = {
    name: "bank", group: "bank",
    async run() {
      let renderings = 0, seconds = 0;
      const wrong: string[] = [];
      for (const name of SOUND_NAMES) {
        for (let v = 0; v < SOUNDS[name].variants; v++) {
          const buffer = bank.buffer(name, v);
          if (!buffer) { wrong.push(`${name}/${v} was never rendered`); continue; }
          renderings++;
          seconds += buffer.duration;
          let peak = 0, end = 0, broken = 0;
          for (let c = 0; c < buffer.numberOfChannels; c++) {
            const data = buffer.getChannelData(c);
            for (let i = 0; i < data.length; i++) {
              const a = Math.abs(data[i]);
              if (!(a <= 8)) broken++;
              else if (a > peak) peak = a;
            }
            end = Math.max(end, Math.abs(data[data.length - 1]));
            const snap = snaps(data, buffer.sampleRate);
            if (snap.length) wrong.push(`${name}/${v} snaps ${snap[0].toFixed(3)} s in: a part of it is cut off mid-swing`);
          }
          if (broken) wrong.push(`${name}/${v} holds ${broken} samples that are not numbers`);
          else if (peak < SILENT_BELOW) wrong.push(`${name}/${v} is silent`);
          else if (peak > 1) wrong.push(`${name}/${v} peaks at ${peak.toFixed(2)}: over full scale`);
          if (end > LOOSE_END) wrong.push(`${name}/${v} ends at ${end.toFixed(4)}, not at zero: it would click`);
        }
      }
      const found: Verdict = verdict(
        "every variant of every sound is in the bank: finite, audible, within full scale, free of clicks, ending at zero",
        wrong.length === 0, wrong.slice(0, 6).join("; ") || `${renderings} renderings, ${seconds.toFixed(1)} s of audio`,
      );
      return { takes: [], notes: [`the bank: ${bankReport}`], verdicts: [found] };
    },
  };

  /** One sound, alone, through the mixer at the level the game plays it. */
  const shotJob = (name: SoundName): Job => ({
    name, group: "shot",
    async run() {
      const buffer = bank.buffer(name, 0);
      if (!buffer) throw new Error(`${name} is not in the bank`);
      const ctx = new OfflineAudioContext(2, Math.ceil((LEAD_IN + buffer.duration + RING_OUT) * RENDER_RATE), RENDER_RATE);
      const mixer = createMixer(ctx);
      const voices = createVoices(mixer, bank);
      const view = viewOf(createWorld(1), sim.tuning, true, sim.hz);
      mixer.frame(view);
      voices.listen(0, view.T);
      voices.play(name, { variant: 0, when: LEAD_IN });
      const rendered = await ctx.startRendering();
      voices.dispose();
      mixer.dispose();
      const def = SOUNDS[name];
      const about = `${def.group} · gain ${def.gain}${def.variants > 1 ? ` · ${def.variants} variants` : ""}${def.duck ? ` · ducks the score ${def.duck}` : ""}`;
      return { takes: [takeOf({ name, group: "shot", about }, rendered, [], { [name]: 1 })], notes: [], verdicts: [] };
    },
  });

  return {
    jobs: [
      bankJob,
      ...SOUND_NAMES.map(shotJob),
      ...weaponJobs(bench),
      ...loopJobs(bench),
      ...scoreJobs(bench),
      ...ruleJobs(bench),
      ...reelJobs(bench, seed),
    ],
  };
}
