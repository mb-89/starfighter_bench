// ─────────────────────────────────────────────────────────────────────────────
// audio.ts — every sound and every note of music is synthesized here with the
// Web Audio API. No samples, no files. It consumes GameEvents (so the sim never
// knows sound exists) plus a few continuous controls from loop.ts:
//
//   play(ev)            one-shot SFX for an event
//   setMusic(track)     switches the procedural score (changes land on the bar)
//   setEngine(level)    continuous engine roar that follows the throttle
//   setLowShield(on)    the shield alarm
//
// A browser won't start audio without a user gesture: start() is called on the
// first key/click/confirm (main.ts + loop.ts wire this).
// ─────────────────────────────────────────────────────────────────────────────

import type { GameEvent } from "./world.ts";

export type Track = "title" | "mission" | "boss" | "victory" | "gameover" | "none";

let ctx: AudioContext | null = null;
let master: GainNode;
let sfx: GainNode;
let music: GainNode;
let reverb: ConvolverNode;
let reverbSend: GainNode;
let delay: DelayNode;
let delaySend: GainNode;
let noiseBuf: AudioBuffer;

// ── boot ────────────────────────────────────────────────────────────────────
export function start() {
  if (ctx) { if (ctx.state === "suspended") void ctx.resume(); return; }
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
  comp.attack.value = 0.004; comp.release.value = 0.2;
  master = ctx.createGain(); master.gain.value = 0.8;
  master.connect(comp); comp.connect(ctx.destination);

  sfx = ctx.createGain(); sfx.gain.value = 0.75; sfx.connect(master);
  music = ctx.createGain(); music.gain.value = 0.42; music.connect(master);

  // white noise, reused everywhere
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // generated impulse response: a 2.4 s icy hall
  reverb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.4;
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const ch = ir.getChannelData(c);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  reverb.buffer = ir;
  reverbSend = ctx.createGain(); reverbSend.gain.value = 0.35;
  reverbSend.connect(reverb); reverb.connect(master);

  // tempo-free ping-pong-ish delay for plucks and lead
  delay = ctx.createDelay(1.0); delay.delayTime.value = 0.34;
  const fb = ctx.createGain(); fb.gain.value = 0.38;
  const dlp = ctx.createBiquadFilter(); dlp.type = "lowpass"; dlp.frequency.value = 2600;
  delaySend = ctx.createGain(); delaySend.gain.value = 0.3;
  delaySend.connect(delay); delay.connect(dlp); dlp.connect(fb); fb.connect(delay); dlp.connect(music);

  startEngineHum();
  startScheduler();
}

const now = () => ctx!.currentTime;

// ── primitive voices ────────────────────────────────────────────────────────
function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}
interface FilterSpec { type: BiquadFilterType; freq: number; q?: number; to?: number }
function noise(t: number, dur: number, peak: number, filter?: FilterSpec, out: AudioNode = sfx, attack = 0.004) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noiseBuf; src.loop = true;
  src.playbackRate.value = 0.9 + Math.random() * 0.2;
  const g = c.createGain();
  env(g, t, peak, attack, dur);
  let node: AudioNode = src;
  if (filter) {
    const f = c.createBiquadFilter();
    f.type = filter.type; f.frequency.setValueAtTime(filter.freq, t);
    if (filter.to) f.frequency.exponentialRampToValueAtTime(filter.to, t + dur);
    if (filter.q) f.Q.value = filter.q;
    src.connect(f); node = f;
  }
  node.connect(g); g.connect(out);
  src.start(t, Math.random()); src.stop(t + attack + dur + 0.05);
  return g;
}
function tone(t: number, f0: number, f1: number, dur: number, peak: number, type: OscillatorType = "sine", out: AudioNode = sfx, attack = 0.004) {
  const c = ctx!;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + attack + dur);
  const g = c.createGain();
  env(g, t, peak, attack, dur);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + attack + dur + 0.05);
  return g;
}
function send(node: AudioNode, rev = 0, dly = 0) {
  if (rev > 0) { const g = ctx!.createGain(); g.gain.value = rev; node.connect(g); g.connect(reverbSend); }
  if (dly > 0) { const g = ctx!.createGain(); g.gain.value = dly; node.connect(g); g.connect(delaySend); }
}
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ── SFX ─────────────────────────────────────────────────────────────────────
let lastHitT = 0;
export function play(ev: GameEvent) {
  if (!ctx) return;
  const t = now();
  switch (ev.kind) {
    case "gatling": {
      // per round: tight low thump + bright click. At 26/s it's a brrrt.
      tone(t, 160 + Math.random() * 20, 70, 0.045, 0.32, "square");
      noise(t, 0.025, 0.22, { type: "highpass", freq: 2200 });
      break;
    }
    case "artyLaunch": {
      tone(t, 95, 36, 0.26, 0.9, "sine");
      noise(t, 0.14, 0.6, { type: "lowpass", freq: 500 });
      send(tone(t, 60, 30, 0.4, 0.4, "triangle"), 0.4);
      break;
    }
    case "artyImpact": boom(t, 1.0, 900); break;
    case "shellEject": {
      // the casing ping — bright metallic ring with partials
      send(tone(t, 2300, 2150, 0.5, 0.22, "triangle"), 0.4, 0.2);
      tone(t, 3150, 2950, 0.45, 0.12, "sine");
      noise(t, 0.04, 0.12, { type: "bandpass", freq: 4000, q: 3 });
      break;
    }
    case "rocketLaunch": {
      noise(t, 0.45, 0.5, { type: "bandpass", freq: 700, to: 2400, q: 1.2 });
      tone(t, 200, 620, 0.35, 0.18, "sawtooth");
      break;
    }
    case "rocketImpact": boom(t, 0.85, 1400); break;
    case "overheat": {
      tone(t, 520, 160, 0.32, 0.35, "sawtooth");
      noise(t, 0.6, 0.25, { type: "highpass", freq: 3000, to: 800 }); // steam hiss
      break;
    }
    case "hit": {
      if (t - lastHitT < 0.035) break; // tracers land in clumps; don't machine-gun the mix
      lastHitT = t;
      tone(t, 1800 + Math.random() * 600, 900, 0.035, 0.12, "square");
      break;
    }
    case "shieldHit": {
      if (t - lastHitT < 0.05) break;
      lastHitT = t;
      send(tone(t, 900, 880, 0.12, 0.1, "triangle"), 0.3);
      break;
    }
    case "kill": shatter(t, ev.s ?? 2.5, ev.tag); break;
    case "multikill": {
      const n = Math.min(6, ev.n ?? 3);
      for (let i = 0; i < n; i++) send(tone(t + i * 0.06, mtof(74 + [0, 4, 7, 12, 16, 19][i]), mtof(74 + [0, 4, 7, 12, 16, 19][i]), 0.25, 0.18, "triangle"), 0.4, 0.3);
      break;
    }
    case "mineBlast": boom(t, 0.8, 1200); break;
    case "playerHit": {
      noise(t, 0.28, 0.9, { type: "lowpass", freq: 3000, to: 300 });
      tone(t, 140, 40, 0.3, 0.8, "sawtooth");
      tone(t, 70, 35, 0.35, 0.6, "sine");
      send(tone(t, 1200, 300, 0.25, 0.15, "square"), 0.3);
      break;
    }
    case "playerDeath": {
      boom(t, 1.4, 700);
      boom(t + 0.25, 1.0, 500);
      send(tone(t, 400, 40, 2.0, 0.4, "sawtooth"), 0.6);
      break;
    }
    case "deflect": {
      send(tone(t, 1400, 3200, 0.12, 0.3, "triangle"), 0.3, 0.3);
      noise(t, 0.05, 0.2, { type: "highpass", freq: 5000 });
      break;
    }
    case "scrape": {
      noise(t, 0.45, 0.7, { type: "bandpass", freq: 1800, q: 4, to: 500 });
      tone(t, 90, 50, 0.35, 0.6, "sawtooth");
      break;
    }
    case "enemyFire": {
      if (ev.tag === "needle") tone(t, 2400, 900, 0.08, 0.08, "sawtooth");
      else tone(t, 620, 260, 0.16, 0.1, "sine");
      break;
    }
    case "pickup": {
      const base = ev.tag === "rocket" ? 69 : 74;
      [0, 4, 7, 12].forEach((s, i) => send(tone(t + i * 0.055, mtof(base + s), mtof(base + s), 0.18, 0.22, "triangle"), 0.4, 0.25));
      break;
    }
    case "lockOn": {
      tone(t, 1760, 1760, 0.05, 0.16, "square");
      tone(t + 0.07, 2350, 2350, 0.07, 0.16, "square");
      break;
    }
    case "comms": {
      noise(t, 0.08, 0.18, { type: "bandpass", freq: 2500, q: 6 });
      tone(t + 0.02, 1300, 1300, 0.05, 0.08, "square");
      break;
    }
    case "sector": {
      noise(t, 1.2, 0.3, { type: "bandpass", freq: 400, to: 3000, q: 2 }, sfx, 0.5);
      send(tone(t + 0.4, mtof(81), mtof(81), 1.2, 0.12, "triangle"), 0.6, 0.4);
      break;
    }
    case "warning": {
      for (let i = 0; i < 3; i++) {
        tone(t + i * 0.42, 880, 880, 0.17, 0.18, "square");
        tone(t + i * 0.42 + 0.2, 660, 660, 0.17, 0.18, "square");
      }
      break;
    }
    case "bossAppear": {
      send(noise(t, 4.0, 0.5, { type: "lowpass", freq: 120, to: 600 }, sfx, 2.5), 0.5);
      send(tone(t, 36, 55, 4.0, 0.7, "sawtooth", sfx, 2.0), 0.5);
      break;
    }
    case "bossPhase": {
      shatter(t, 10, "bossCore");
      send(tone(t, 55, 30, 1.5, 0.8, "sine"), 0.5);
      break;
    }
    case "beamCharge": {
      send(tone(t, 180, 1400, 1.1, 0.22, "sawtooth", sfx, 0.9), 0.3);
      noise(t, 1.1, 0.2, { type: "bandpass", freq: 600, to: 5000, q: 5 }, sfx, 0.9);
      break;
    }
    case "beamFire": {
      const g = tone(t, 70, 62, 1.6, 0.55, "sawtooth", sfx, 0.02);
      send(g, 0.4);
      noise(t, 1.6, 0.4, { type: "bandpass", freq: 900, q: 1.5 }, sfx, 0.02);
      tone(t, 140, 124, 1.6, 0.25, "square", sfx, 0.02);
      break;
    }
    case "bossBlast": boom(t, 0.6 + Math.random() * 0.3, 800 + Math.random() * 800); break;
    case "bossDeath": {
      boom(t, 1.6, 500);
      shatter(t + 0.05, 14, "bossCore");
      send(noise(t, 3.5, 0.6, { type: "lowpass", freq: 900, to: 80 }), 0.8);
      break;
    }
    case "missionStart": {
      noise(t, 0.9, 0.5, { type: "bandpass", freq: 300, to: 3000, q: 1 }, sfx, 0.15);
      send(tone(t, mtof(62), mtof(74), 0.4, 0.2, "triangle"), 0.4, 0.3);
      break;
    }
    default:
      break;
  }
}

function boom(t: number, size: number, cutoff: number) {
  tone(t, 85 * (1.2 - size * 0.2), 28, 0.45 * size, 0.95, "sine");
  const n = noise(t, 0.5 * size, 0.85, { type: "lowpass", freq: cutoff, to: 120, q: 0.7 });
  send(n, 0.35);
  noise(t, 0.06, 0.4, { type: "highpass", freq: 2500 });
}

/** Crystal enemies don't explode, they *shatter*: glassy partials + a thump. */
function shatter(t: number, size: number, tag?: string) {
  const big = Math.min(1.6, size / 4);
  noise(t, 0.18 + big * 0.2, 0.55, { type: "highpass", freq: 3500 - big * 1200 });
  tone(t, 120, 40, 0.15 + big * 0.25, 0.7 * Math.max(0.5, big), "sine");
  const base = tag === "bossCore" ? 1100 : tag === "gunship" ? 1600 : 2400;
  for (let i = 0; i < 4; i++) {
    const f = base * (1 + Math.random() * 1.5);
    send(tone(t + Math.random() * 0.05, f, f * 0.97, 0.12 + Math.random() * 0.25, 0.06, "sine"), 0.5);
  }
  if (big > 0.9) boom(t, Math.min(1.2, big * 0.7), 900);
}

// ── continuous: engine + alarm ──────────────────────────────────────────────
let engGain: GainNode | null = null;
let engFilter: BiquadFilterNode | null = null;
let engOsc: OscillatorNode | null = null;
function startEngineHum() {
  const c = ctx!;
  const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  engFilter = c.createBiquadFilter(); engFilter.type = "bandpass"; engFilter.frequency.value = 300; engFilter.Q.value = 0.8;
  engGain = c.createGain(); engGain.gain.value = 0;
  engOsc = c.createOscillator(); engOsc.type = "sawtooth"; engOsc.frequency.value = 55;
  const oscG = c.createGain(); oscG.gain.value = 0.05;
  const oscLp = c.createBiquadFilter(); oscLp.type = "lowpass"; oscLp.frequency.value = 220;
  src.connect(engFilter); engFilter.connect(engGain);
  engOsc.connect(oscLp); oscLp.connect(oscG); oscG.connect(engGain);
  engGain.connect(sfx);
  src.start(); engOsc.start();
}
export function setEngine(level: number, on: boolean) {
  if (!ctx || !engGain || !engFilter || !engOsc) return;
  const l = Math.max(0, Math.min(1.4, level));
  const t = now();
  engGain.gain.setTargetAtTime(on ? 0.06 + l * 0.12 : 0, t, 0.12);
  engFilter.frequency.setTargetAtTime(220 + l * 900, t, 0.15);
  engOsc.frequency.setTargetAtTime(48 + l * 30, t, 0.2);
}

let alarmOn = false;
let nextAlarm = 0;
export function setLowShield(on: boolean) {
  if (!ctx) return;
  alarmOn = on;
  const t = now();
  if (alarmOn && t >= nextAlarm) {
    nextAlarm = t + 0.9;
    tone(t, 1046, 1046, 0.09, 0.1, "square");
    tone(t + 0.12, 784, 784, 0.12, 0.1, "square");
  }
}

// ── MUSIC ───────────────────────────────────────────────────────────────────
// A tiny step sequencer. Each track is a function that schedules one 16th-note
// step. Changes requested mid-bar land on the next downbeat so it stays musical.

let current: Track = "none";
let pending: Track | null = null;
let step = 0;
let loopN = 0;
let nextT = 0;
let bpm = 120;
let timer: number | null = null;
let musicBus: GainNode | null = null;

export function setMusic(track: Track) {
  if (!ctx) return;
  if (track === current && pending === null) return;
  if (track === pending) return;
  // stingers cut in immediately; everything else waits for the bar line
  if (track === "victory" || track === "gameover") { switchTo(track); return; }
  if (current === "none" || current === "title") { switchTo(track); return; }
  pending = track;
}

function switchTo(track: Track) {
  const c = ctx!;
  if (musicBus) {
    const old = musicBus;
    old.gain.setTargetAtTime(0, c.currentTime, 0.15);
    setTimeout(() => old.disconnect(), 1500);
  }
  musicBus = c.createGain();
  musicBus.gain.value = 1;
  musicBus.connect(music);
  current = track;
  pending = null;
  step = 0;
  loopN = 0;
  nextT = Math.max(nextT, c.currentTime + 0.05);
  bpm = BPM[track];
}

const BPM: Record<Track, number> = { title: 84, mission: 134, boss: 152, victory: 104, gameover: 70, none: 120 };

function startScheduler() {
  if (timer !== null) return;
  timer = window.setInterval(() => {
    if (!ctx || !musicBus) return;
    while (nextT < ctx.currentTime + 0.14) {
      if (pending && step % 16 === 0) switchTo(pending);
      scheduleStep(current, step, nextT);
      nextT += 60 / bpm / 4;
      step += 1;
    }
  }, 25);
}

// ── instruments (all route into the current musicBus) ──
function kick(t: number, v = 1) {
  const o = ctx!.createOscillator(); o.type = "sine";
  o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
  const g = ctx!.createGain(); env(g, t, 0.95 * v, 0.002, 0.32);
  o.connect(g); g.connect(musicBus!); o.start(t); o.stop(t + 0.4);
}
function snare(t: number, v = 1) {
  const n = noise(t, 0.16, 0.5 * v, { type: "bandpass", freq: 1900, q: 0.9 }, musicBus!);
  send(n, 0.5);
  tone(t, 220, 160, 0.08, 0.3 * v, "triangle", musicBus!);
}
function hat(t: number, open = false, v = 1) {
  noise(t, open ? 0.16 : 0.03, (open ? 0.16 : 0.12) * v, { type: "highpass", freq: 7500 }, musicBus!);
}
function bass(t: number, m: number, len: number, v = 1) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(m);
  const s = c.createOscillator(); s.type = "square"; s.frequency.value = mtof(m - 12);
  const f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 6;
  f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(180, t + len);
  const g = c.createGain(); env(g, t, 0.32 * v, 0.004, len);
  const sg = c.createGain(); sg.gain.value = 0.5;
  o.connect(f); s.connect(sg); sg.connect(f); f.connect(g); g.connect(musicBus!);
  o.start(t); s.start(t); o.stop(t + len + 0.05); s.stop(t + len + 0.05);
}
function pluck(t: number, m: number, v = 1, dly = 0.5) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = "square"; o.frequency.value = mtof(m);
  const f = c.createBiquadFilter(); f.type = "lowpass";
  f.frequency.setValueAtTime(3800, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.18);
  const g = c.createGain(); env(g, t, 0.09 * v, 0.003, 0.2);
  o.connect(f); f.connect(g); g.connect(musicBus!); send(g, 0.15, dly);
  o.start(t); o.stop(t + 0.3);
}
function lead(t: number, m: number, len: number, v = 1) {
  const c = ctx!;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.11 * v, t + 0.02);
  g.gain.setTargetAtTime(0.07 * v, t + 0.05, 0.1);
  g.gain.setTargetAtTime(0.0001, t + len, 0.08);
  const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 3200; f.Q.value = 2;
  const vib = c.createOscillator(); vib.frequency.value = 5.5;
  const vibG = c.createGain(); vibG.gain.value = 0; vibG.gain.setTargetAtTime(mtof(m) * 0.008, t + 0.15, 0.1);
  vib.connect(vibG);
  for (const det of [-7, 7]) {
    const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(m); o.detune.value = det;
    vibG.connect(o.frequency);
    o.connect(f); o.start(t); o.stop(t + len + 0.6);
  }
  vib.start(t); vib.stop(t + len + 0.6);
  f.connect(g); g.connect(musicBus!); send(g, 0.4, 0.35);
}
function pad(t: number, notes: number[], len: number, v = 1, bright = 1400) {
  const c = ctx!;
  const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = bright; f.Q.value = 0.5;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05 * v, t + Math.min(0.6, len * 0.4));
  g.gain.setTargetAtTime(0.0001, t + len * 0.92, 0.35);
  for (const m of notes) for (const det of [-9, 4]) {
    const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(m); o.detune.value = det;
    o.connect(f); o.start(t); o.stop(t + len + 1.6);
  }
  f.connect(g); g.connect(musicBus!); send(g, 0.6);
}

// chord tables (MIDI roots + triads), all original progressions
const D = 50; // D3
const MISSION_CHORDS = [
  [D, [62, 65, 69]], // Dm
  [D - 4, [58, 62, 65]], // Bb
  [D + 3, [65, 69, 72]], // F
  [D - 2, [60, 64, 67]], // C
  [D, [62, 65, 69]], // Dm
  [D - 4, [58, 62, 65]], // Bb
  [D - 7 + 12, [55, 58, 62]], // Gm
  [D - 5 + 12, [57, 61, 64]], // A
] as const;

// lead line for the mission theme: [16th step within the 8-bar phrase, midi, length in 16ths]
const MISSION_LEAD: Array<[number, number, number]> = [
  [0, 69, 4], [4, 74, 2], [6, 72, 2], [8, 69, 4], [12, 65, 4],
  [16, 74, 6], [22, 77, 2], [24, 76, 4], [28, 74, 4],
  [32, 72, 4], [36, 69, 2], [38, 72, 2], [40, 77, 8],
  [48, 76, 4], [52, 79, 4], [56, 76, 4], [60, 72, 4],
  [64, 81, 6], [70, 79, 2], [72, 77, 4], [76, 74, 4],
  [80, 77, 4], [84, 74, 2], [86, 77, 2], [88, 82, 8],
  [96, 81, 4], [100, 79, 4], [104, 77, 4], [108, 74, 4],
  [112, 73, 4], [116, 76, 4], [120, 81, 8],
];

const E = 40; // E2
const BOSS_CHORDS = [
  [E, [64, 67, 71]], // Em
  [E + 1, [65, 69, 72]], // F
  [E, [64, 67, 71]], // Em
  [E + 1, [65, 69, 72]], // F
  [E - 4, [60, 64, 67]], // C
  [E - 2, [62, 66, 69]], // D
  [E - 5, [59, 63, 66]], // B
  [E - 5, [59, 63, 66]], // B
] as const;
// stabbing boss motif, relative to the chord root, per bar
const BOSS_MOTIF: Array<[number, number, number]> = [[0, 0, 3], [3, 0, 3], [6, 3, 2], [8, 1, 4], [12, 0, 2], [14, -2, 2]];

const TITLE_CHORDS = [
  [62, 65, 69, 76], // Dm9-ish
  [58, 62, 65, 69], // Bbmaj7
  [55, 58, 62, 69], // Gm9-ish
  [57, 62, 64, 69], // Asus
];

function scheduleStep(track: Track, s: number, t: number) {
  const sixteenth = 60 / bpm / 4;
  switch (track) {
    case "title": {
      const bar = Math.floor(s / 16) % 4;
      const i = s % 16;
      if (i === 0) {
        pad(t, TITLE_CHORDS[bar], sixteenth * 16, 1.1, 1000);
        bass(t, TITLE_CHORDS[bar][0] - 24, sixteenth * 14, 0.5);
      }
      if (i % 3 === 0) {
        const ch = TITLE_CHORDS[bar];
        pluck(t, ch[(i / 3) % ch.length] + 12, 0.55, 0.7);
      }
      if (i === 8 && bar % 2 === 1) hat(t, true, 0.5);
      break;
    }
    case "mission": {
      const bar = Math.floor(s / 16) % 8;
      const i = s % 16;
      if (s > 0 && s % 128 === 0) loopN += 1;
      const intro = loopN === 0 && Math.floor(s / 16) < 4; // first 4 bars: filtered build
      const [root, triad] = MISSION_CHORDS[bar];
      // drums
      if (i % 4 === 0) kick(t, intro ? 0.7 : 1);
      if (!intro && (i === 4 || i === 12)) snare(t);
      if (i % 2 === 1) hat(t, false, i % 4 === 3 ? 1 : 0.6);
      if (!intro && (i === 6 || i === 14) && bar % 2 === 1) hat(t, true, 0.7);
      if (!intro && i === 15 && bar === 7) snare(t, 0.6);
      // bass: driving 8ths with an octave pop
      if (i % 2 === 0) bass(t, root + (i === 6 || i === 14 ? 12 : 0), sixteenth * 1.8, 0.9);
      // arp
      const arpSeq = [0, 1, 2, 1, 2, 0, 1, 2];
      pluck(t, triad[arpSeq[i % 8]] + (i >= 8 ? 12 : 0), intro ? 0.5 : 0.8);
      if (i === 0) pad(t, [...triad], sixteenth * 16, 0.7);
      // lead on every other pass through the phrase
      if (loopN % 2 === 1) {
        const p = s % 128;
        for (const [st, m, len] of MISSION_LEAD) if (st === p) lead(t, m, len * sixteenth * 0.95);
      }
      break;
    }
    case "boss": {
      const bar = Math.floor(s / 16) % 8;
      const i = s % 16;
      if (s > 0 && s % 128 === 0) loopN += 1;
      const [root, triad] = BOSS_CHORDS[bar];
      if (i % 4 === 0 || i === 10 || (i === 15 && bar % 2 === 1)) kick(t);
      if (i === 4 || i === 12) snare(t, 1.1);
      hat(t, false, i % 2 === 0 ? 0.9 : 0.5);
      bass(t, root + (i % 4 === 2 ? 12 : 0), sixteenth * 0.9, 1);
      if (i % 2 === 0) pluck(t, triad[(i / 2) % 3] + 12, 0.6, 0.3);
      if (i === 0) pad(t, [...triad, triad[0] + 12], sixteenth * 16, 0.9, 2200);
      if (loopN >= 1 || bar >= 4) {
        for (const [st, rel, len] of BOSS_MOTIF) if (st === i) lead(t, root + 36 + rel, len * sixteenth * 0.9, 0.9);
      }
      break;
    }
    case "victory": {
      // fanfare once, then a warm major pad loop
      if (s === 0) {
        [62, 66, 69, 74].forEach((m, k) => lead(t + k * sixteenth * 2, m + 12, sixteenth * (k === 3 ? 10 : 2)));
        kick(t); snare(t + sixteenth * 6);
      }
      if (s >= 16 && s % 32 === 16) {
        const ch = [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 69]][Math.floor((s - 16) / 32) % 4];
        pad(t, ch, sixteenth * 32, 1.2, 1600);
        bass(t, ch[0] - 24, sixteenth * 28, 0.4);
      }
      if (s >= 16 && s % 4 === 0) pluck(t, [74, 78, 81, 85][(s / 4) % 4], 0.45, 0.8);
      break;
    }
    case "gameover": {
      if (s === 0) {
        [69, 65, 62, 57].forEach((m, k) => lead(t + k * sixteenth * 3, m, sixteenth * (k === 3 ? 12 : 3), 0.8));
        pad(t, [50, 53, 57], sixteenth * 32, 1, 700);
      }
      if (s >= 32 && s % 32 === 0) pad(t, [50, 53, 57, 60], sixteenth * 32, 0.6, 600);
      break;
    }
    case "none":
      break;
  }
}
