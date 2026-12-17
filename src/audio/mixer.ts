// ─────────────────────────────────────────────────────────────────────────────
// mixer.ts — the master chain, and TIME.
//
//   world sounds ─► sfx ─► hush ─► stun ─┐
//   the score ───► music ─► duck ────────┼─► gate ─► muffle ─┐
//                                        │                   ├─► limiter ─► clip ─► master ─► out
//   interface ───► ui ───────────────────┼───────────────────┤
//   pause bed ───────────────────────────┴───────────────────┘
//
// TIME IS PART OF THE FEEL. One control signal — the TAPE, a pitch offset in
// cents — is wired into the detune of every source on the sfx and music buses.
// The mixer sets it from the sim's speed, so the whole soundscape drops and
// stretches in slow motion, tightens at 2×, and tape-stops into a muffled hush
// when you pause, without any sound having to know about it. Schedulers (the
// score, the gatling) read `rate` and stretch their clocks to match.
//
// Built on a BaseAudioContext, so the identical chain renders offline for the
// checker (tools/audio-check.mjs).
// ─────────────────────────────────────────────────────────────────────────────
import type { FrameView } from "../loop.ts";

const PAUSE_DIVE = -3000; // cents the tape falls to when paused (two and a half octaves down)
const DEATH_DROOP = -500; // cents everything sags while the ship is down
const PAUSE_BED = 0.03; // level of the hush you are left with while paused
const LIMITER_TRIM = 0.62; // undoes the make-up gain browsers build into their compressor
const NOISE_SECONDS = 2.5;

/**
 * A parameter you steer once per frame. It only talks to the audio thread when
 * the destination actually changed, so sixty identical requests a second cost
 * nothing and leave no automation behind.
 */
export class Dial {
  private target = Number.NaN;
  private readonly param: AudioParam;
  private readonly ctx: BaseAudioContext;

  constructor(param: AudioParam, ctx: BaseAudioContext) {
    this.param = param;
    this.ctx = ctx;
  }

  /** Head for `value`, getting there in about 3 × `seconds`. `slack` ignores relative changes smaller than that. */
  to(value: number, seconds: number, slack = 0): void {
    if (Math.abs(value - this.target) <= slack * Math.abs(this.target)) return;
    const now = this.ctx.currentTime;
    if (Number.isNaN(this.target) || seconds <= 0) this.param.setValueAtTime(value, now);
    else this.param.setTargetAtTime(value, now, seconds);
    this.target = value;
  }
}

export interface Mixer {
  readonly ctx: BaseAudioContext;
  /** World sounds: on the tape, hushed under the autopilot, dulled by a hit, silenced by pause. */
  readonly sfx: AudioNode;
  /** The score: on the tape, ducked under the big hits. */
  readonly music: AudioNode;
  /** The interface: never slowed, never muffled. */
  readonly ui: AudioNode;
  /** The final node before the speakers (meters tap it). */
  readonly output: AudioNode;
  /** How fast the tape is running: a playback-rate factor, 0 while paused. */
  readonly rate: number;
  /** Sim-seconds per real second right now (time scale × kill-cam; 0 while paused). */
  readonly speed: number;
  /** Wire a source's detune parameter to the tape. Undo it with offTape when the source ends. */
  onTape(detune: AudioParam): void;
  offTape(detune: AudioParam): void;
  /** A looping, already-running noise source (white, stereo); each caller gets its own stretch of it. */
  noise(): AudioBufferSourceNode;
  /** Push the score down for a moment. `depth` 0..1; scaled by T.audioDuck. */
  duck(depth: number): void;
  /** The ship took a blow: the world goes dull for a moment. `strength` 0..1. */
  stun(strength: number): void;
  frame(view: FrameView): void;
  dispose(): void;
}

function softClip() {
  // The shaper sees the signal at half level, so the curve covers ±2: straight up
  // to 0.7, then bending over and never quite reaching 1.
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = ((i / (curve.length - 1)) * 2 - 1) * 2;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a <= 0.7 ? a : 0.7 + 0.29 * Math.tanh((a - 0.7) / 0.29));
  }
  return curve;
}

export function createMixer(ctx: BaseAudioContext): Mixer {
  const gain = (value: number) => {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  };
  const lowpass = (hz: number) => {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = hz;
    f.Q.value = 0.5;
    return f;
  };

  // ── the chain, back to front ──
  const master = gain(0);
  master.connect(ctx.destination);
  const clip = ctx.createWaveShaper();
  clip.curve = softClip();
  clip.connect(master);
  const trim = gain(LIMITER_TRIM * 0.5);
  trim.connect(clip);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -16;
  limiter.knee.value = 12;
  limiter.ratio.value = 5;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  limiter.connect(trim);

  const muffle = lowpass(20000);
  muffle.connect(limiter);
  const gate = gain(1);
  gate.connect(muffle);

  const stunTone = lowpass(20000);
  stunTone.connect(gate);
  const hushTone = lowpass(20000);
  hushTone.connect(stunTone);
  const sfx = gain(1);
  sfx.connect(hushTone);

  const duckGain = gain(1);
  duckGain.connect(gate);
  const music = gain(0);
  music.connect(duckGain);

  const ui = gain(1);
  ui.connect(limiter);

  // ── the tape ──
  const tape = ctx.createConstantSource();
  tape.offset.value = 0;
  tape.start();

  // ── shared noise ──
  const noiseBuffer = ctx.createBuffer(2, Math.round(NOISE_SECONDS * ctx.sampleRate), ctx.sampleRate);
  let seed = 0x2545f491;
  for (let c = 0; c < 2; c++) {
    const data = noiseBuffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      data[i] = seed / 2147483648;
    }
  }
  const noiseSources: AudioBufferSourceNode[] = [];
  const noise = () => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    src.start(0, (noiseSources.length * 0.37) % NOISE_SECONDS);
    noiseSources.push(src);
    return src;
  };

  // ── the pause bed: what is left when the tape has stopped ──
  const bed = gain(0);
  bed.connect(limiter);
  const bedTone = lowpass(260);
  bedTone.connect(bed);
  noise().connect(bedTone);

  const dials = {
    master: new Dial(master.gain, ctx),
    sfx: new Dial(sfx.gain, ctx),
    hush: new Dial(hushTone.frequency, ctx),
    music: new Dial(music.gain, ctx),
    tape: new Dial(tape.offset, ctx),
    gate: new Dial(gate.gain, ctx),
    muffle: new Dial(muffle.frequency, ctx),
    bed: new Dial(bed.gain, ctx),
  };

  let rate = 1, speed = 1;
  let wasPaused = false;
  let duckAmount = 0.45, duckFloor = 1, duckUntil = 0;

  return {
    ctx, sfx, music, ui, output: master,
    get rate() { return rate; },
    get speed() { return speed; },
    onTape(detune) { tape.connect(detune); },
    offTape(detune) {
      try { tape.disconnect(detune); } catch { /* already gone with its node */ }
    },
    noise,
    duck(depth) {
      const floor = 1 - Math.min(0.9, depth * duckAmount);
      const now = ctx.currentTime;
      if (floor >= duckFloor && now < duckUntil) return; // something bigger is already holding it down
      const g = duckGain.gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(floor, now, 0.012);
      g.setTargetAtTime(1, now + 0.12 + 0.25 * depth, 0.25 + 0.3 * depth);
      duckFloor = floor;
      duckUntil = now + 0.3 + 0.5 * depth;
    },
    stun(strength) {
      const now = ctx.currentTime, f = stunTone.frequency;
      f.cancelScheduledValues(now);
      f.setTargetAtTime(3800 - 3000 * Math.min(1, strength), now, 0.008);
      f.setTargetAtTime(20000, now + 0.1 + 0.2 * strength, 0.2);
    },
    frame(view) {
      const { T, w, settings, time } = view;
      duckAmount = T.audioDuck;
      dials.master.to(settings.muted ? 0 : T.masterVolume, 0.02);
      const hush = view.autopilot ? T.autopilotHush : 1;
      dials.sfx.to(T.sfxVolume * hush, 0.2);
      dials.hush.to(1800 + 18200 * hush * hush, 0.2);
      dials.music.to(settings.music ? T.musicVolume : 0, 0.1);

      const paused = time.paused;
      speed = paused ? 0 : time.scale * (w.slowmo > 0 ? T.killcamScale : 1);
      rate = paused ? 0 : Math.pow(Math.min(8, Math.max(0.02, speed)), T.audioTapeDepth);
      const stop = Math.max(0.03, T.audioPauseStop);
      const settle = paused ? stop / 3 : wasPaused ? stop / 4 : 0.06;
      const down = !w.ship.alive;
      dials.tape.to(paused ? PAUSE_DIVE : 1200 * Math.log2(rate) + (down ? DEATH_DROOP : 0), down && !paused ? 0.35 : settle);
      dials.gate.to(paused ? 0 : 1, paused ? stop / 2.2 : stop / 6);
      dials.muffle.to(paused ? 240 : down ? 1300 : 20000, paused ? stop / 3 : 0.15);
      dials.bed.to(paused ? PAUSE_BED : 0, 0.25);
      wasPaused = paused;
    },
    dispose() {
      tape.stop();
      tape.disconnect();
      for (const src of noiseSources) { src.stop(); src.disconnect(); }
      master.disconnect();
    },
  };
}
