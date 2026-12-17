// ─────────────────────────────────────────────────────────────────────────────
// patch.ts — the bench the continuous sounds are built on.
//
// The engine, the gatling's motor, the lance and the score are not one-shots:
// they are small synthesisers that run for as long as the rig lives and are
// steered from the world once a frame. A Patch hands out their parts and keeps
// the receipts: everything it makes rides the tape (mixer.ts) from birth, so it
// slows and tape-stops with the rest of the soundscape, and one dispose() stops
// and unplugs the lot — which is all hot reload asks of them.
// ─────────────────────────────────────────────────────────────────────────────
import { Dial, type Mixer } from "./mixer.ts";

export interface Patch {
  readonly ctx: BaseAudioContext;
  /** A running oscillator, `cents` off pitch. Also the way to make an LFO: it slows with the tape, as it should. */
  osc(type: OscillatorType, hz: number, cents?: number): OscillatorNode;
  /** A running loop of white noise. */
  noise(): AudioBufferSourceNode;
  gain(value: number): GainNode;
  filter(type: BiquadFilterType, hz: number, q?: number): BiquadFilterNode;
  pan(value: number): StereoPannerNode;
  delay(seconds: number, longest?: number): DelayNode;
  /** Soft saturation: 1 is nearly clean, 4 is a growl. */
  drive(amount: number): WaveShaperNode;
  /** Steer a parameter once a frame (see Dial). */
  dial(param: AudioParam): Dial;
  dispose(): void;
}

export function createPatch(mixer: Mixer): Patch {
  const ctx = mixer.ctx;
  const nodes: AudioNode[] = [];
  const oscillators: OscillatorNode[] = [];
  const keep = <N extends AudioNode>(node: N): N => {
    nodes.push(node);
    return node;
  };

  return {
    ctx,
    osc(type, hz, cents = 0) {
      const o = keep(ctx.createOscillator());
      o.type = type;
      o.frequency.value = hz;
      o.detune.value = cents;
      mixer.onTape(o.detune);
      o.start();
      oscillators.push(o);
      return o;
    },
    noise() {
      const n = keep(mixer.noise());
      mixer.onTape(n.detune);
      return n;
    },
    gain(value) {
      const g = keep(ctx.createGain());
      g.gain.value = value;
      return g;
    },
    filter(type, hz, q = 0.707) {
      const f = keep(ctx.createBiquadFilter());
      f.type = type;
      f.frequency.value = hz;
      f.Q.value = q;
      mixer.onTape(f.detune); // a slowed tape is darker as well as lower
      return f;
    },
    pan(value) {
      const p = keep(ctx.createStereoPanner());
      p.pan.value = value;
      return p;
    },
    delay(seconds, longest = 2) {
      const d = keep(ctx.createDelay(longest));
      d.delayTime.value = seconds;
      return d;
    },
    drive(amount) {
      const s = keep(ctx.createWaveShaper());
      const curve = new Float32Array(1025);
      const norm = Math.tanh(amount);
      for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(amount * ((i / (curve.length - 1)) * 2 - 1)) / norm;
      s.curve = curve;
      return s;
    },
    dial(param) {
      return new Dial(param, ctx);
    },
    dispose() {
      for (const o of oscillators) o.stop();
      for (const n of nodes) n.disconnect();
    },
  };
}
