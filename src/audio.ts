// ─────────────────────────────────────────────────────────────────────────────
// audio.ts — procedural weapon sound (Web Audio). "Programmer audio" whose job is
// to nail the *timing and weight* you asked for so you can feel it now; swap for
// real samples later by replacing the play() bodies. Consumes GameEvents.
//
// A browser won't start audio without a user gesture, so call start() from the
// first keypress/click (main.ts wires this).
// ─────────────────────────────────────────────────────────────────────────────

import type { GameEvent } from "./world.ts";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

export function start() {
  if (ctx) { if (ctx.state === "suspended") void ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.6;
  master.connect(ctx.destination);
  // one second of white noise, reused everywhere
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function play(ev: GameEvent) {
  if (!ctx || !master) return;
  switch (ev.kind) {
    case "gatling": gatling(); break;
    case "artyLaunch": artyLaunch(); break;
    case "artyImpact": artyImpact(); break;
    case "shellEject": shellEject(); break;
    case "rocketLaunch": rocketLaunch(); break;
    case "rocketImpact": rocketImpact(); break;
    case "overheat": overheat(); break;
  }
}

// ── helpers ──
function now() { return ctx!.currentTime; }
function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}
function noise(t: number, dur: number, peak: number, filter?: { type: BiquadFilterType; freq: number; q?: number }, out: AudioNode = master!) {
  const src = ctx!.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const g = ctx!.createGain();
  env(g, t, peak, 0.004, dur);
  let node: AudioNode = src;
  if (filter) {
    const f = ctx!.createBiquadFilter();
    f.type = filter.type; f.frequency.value = filter.freq; if (filter.q) f.Q.value = filter.q;
    src.connect(f); node = f;
  }
  node.connect(g); g.connect(out);
  src.start(t); src.stop(t + dur + 0.05);
}
function tone(t: number, f0: number, f1: number, dur: number, peak: number, type: OscillatorType = "sine", out: AudioNode = master!) {
  const o = ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ctx!.createGain();
  env(g, t, peak, 0.004, dur);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + dur + 0.05);
}

// ── weapons ──
function gatling() {
  // per-round: a tight low thump + a bright click transient -> at 26/s = brrrt
  const t = now();
  tone(t, 150, 70, 0.05, 0.5, "square");
  noise(t, 0.03, 0.35, { type: "highpass", freq: 1800 });
}
function artyLaunch() {
  // the heavy "dunk" as it leaves the barrel
  const t = now();
  tone(t, 90, 38, 0.22, 1.0, "sine");
  noise(t, 0.12, 0.7, { type: "lowpass", freq: 400 });
}
function artyImpact() {
  // heavy low boom shortly after
  const t = now();
  tone(t, 70, 30, 0.4, 1.0, "sine");
  noise(t, 0.35, 0.8, { type: "lowpass", freq: 900, q: 0.7 });
}
function shellEject() {
  // the M1 Garand *PING* — bright metallic ring with a couple of partials
  const t = now();
  tone(t, 2300, 2100, 0.5, 0.35, "triangle");
  tone(t, 3150, 2950, 0.45, 0.22, "sine");
  noise(t, 0.05, 0.2, { type: "bandpass", freq: 4000, q: 3 });
}
function rocketLaunch() {
  // whoosh: rising band-passed noise + a little pitch sweep
  const t = now();
  noise(t, 0.4, 0.6, { type: "bandpass", freq: 900, q: 1.2 });
  tone(t, 220, 520, 0.35, 0.3, "sawtooth");
}
function rocketImpact() {
  // tighter, higher boom than artillery
  const t = now();
  tone(t, 110, 45, 0.3, 0.9, "sine");
  noise(t, 0.28, 0.7, { type: "lowpass", freq: 1400 });
}
function overheat() {
  // descending alarm blip — you dumped it dry
  const t = now();
  tone(t, 520, 180, 0.28, 0.4, "sawtooth");
}
