// ─────────────────────────────────────────────────────────────────────────────
// audio.ts — procedural sound (Web Audio). Consumes GameEvents; owns no state
// the game depends on. Everything is synthesized: the gatling brrrt, the
// artillery dunk → boom → ping, rocket whooshes, the engine, alarms, the boss
// beam — plus a live-sequenced soundtrack (music.ts).
//
// A browser won't start audio without a user gesture, so call start() from the
// first keypress/click (main.ts wires this).
// ─────────────────────────────────────────────────────────────────────────────

import type { GameEvent, World } from "../world.ts";
import { ENEMY_KINDS } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { Music, type Section } from "./music.ts";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfx: GainNode | null = null;
let verb: ConvolverNode | null = null;
let verbIn: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let music: Music | null = null;
let muted = false;
let timer = 0;
let wantSection: Section = "none";

// continuous voices
let engN: BiquadFilterNode | null = null, engG: GainNode | null = null, engO: OscillatorNode | null = null, engOG: GainNode | null = null;
let beamG: GainNode | null = null;
let alarmAt = 0;
const lastAt: Record<string, number> = {};

export function start() {
  if (ctx) { if (ctx.state === "suspended") void ctx.resume(); return; }
  try {
    ctx = new AudioContext();
  } catch { return; }
  const c = ctx;
  master = c.createGain();
  master.gain.value = muted ? 0 : 0.7;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
  master.connect(comp); comp.connect(c.destination);
  sfx = c.createGain();
  sfx.gain.value = 0.8;
  sfx.connect(master);

  // one second of white noise, reused everywhere
  noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // a synthetic hall: decaying noise as the impulse response
  const len = Math.floor(c.sampleRate * 2.4);
  const ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const b = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  verb = c.createConvolver();
  verb.buffer = ir;
  verbIn = c.createGain();
  verbIn.gain.value = 0.3;
  verbIn.connect(verb); verb.connect(master);

  const mg = c.createGain();
  mg.gain.value = 0.62;
  mg.connect(master);
  music = new Music(c, mg, verbIn, noiseBuf);
  music.setSection(wantSection);
  timer = window.setInterval(() => { if (ctx && ctx.state === "running") music?.tick(); }, 25);

  // engine: band-passed noise + a low saw, both riding the throttle
  const ns = c.createBufferSource();
  ns.buffer = noiseBuf; ns.loop = true;
  engN = c.createBiquadFilter(); engN.type = "bandpass"; engN.frequency.value = 220; engN.Q.value = 0.9;
  engG = c.createGain(); engG.gain.value = 0;
  ns.connect(engN); engN.connect(engG); engG.connect(sfx);
  ns.start();
  engO = c.createOscillator(); engO.type = "sawtooth"; engO.frequency.value = 52;
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 190;
  engOG = c.createGain(); engOG.gain.value = 0;
  engO.connect(lp); lp.connect(engOG); engOG.connect(sfx);
  engO.start();
}

export function setMuted(m: boolean) {
  muted = m;
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.05);
}
export function isMuted() { return muted; }

export function setMusic(s: Section) {
  wantSection = s;
  music?.setSection(s);
}

/** Pause/resume everything with the game. */
export function setSuspended(s: boolean) {
  if (!ctx) return;
  if (s && ctx.state === "running") void ctx.suspend();
  else if (!s && ctx.state === "suspended") void ctx.resume();
}

// ── helpers ──
function now() { return ctx!.currentTime; }
function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}
interface Opt { pan?: number; verb?: number; attack?: number; }
function route(g: GainNode, o: Opt) {
  let node: AudioNode = g;
  if (o.pan) {
    const p = ctx!.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, o.pan));
    g.connect(p); node = p;
  }
  node.connect(sfx!);
  if (o.verb) { const s = ctx!.createGain(); s.gain.value = o.verb; node.connect(s); s.connect(verbIn!); }
}
function noise(t: number, dur: number, peak: number, filter: { type: BiquadFilterType; freq: number; to?: number; q?: number }, o: Opt = {}) {
  const src = ctx!.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const g = ctx!.createGain();
  env(g, t, peak, o.attack ?? 0.004, dur);
  const f = ctx!.createBiquadFilter();
  f.type = filter.type; f.frequency.setValueAtTime(filter.freq, t);
  if (filter.to) f.frequency.exponentialRampToValueAtTime(filter.to, t + dur);
  if (filter.q) f.Q.value = filter.q;
  src.connect(f); f.connect(g);
  route(g, o);
  src.start(t, Math.random() * 0.8); src.stop(t + dur + (o.attack ?? 0) + 0.05);
}
function tone(t: number, f0: number, f1: number, dur: number, peak: number, type: OscillatorType = "sine", o: Opt = {}) {
  const osc = ctx!.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ctx!.createGain();
  env(g, t, peak, o.attack ?? 0.004, dur);
  osc.connect(g);
  route(g, o);
  osc.start(t); osc.stop(t + dur + (o.attack ?? 0) + 0.05);
}
/** true if this sound hasn't played in the last `gap` seconds */
function limit(key: string, gap: number): boolean {
  const t = now();
  if ((lastAt[key] ?? -9) + gap > t) return false;
  lastAt[key] = t;
  return true;
}
const panOf = (x?: number) => (x ?? 0) / 32;
const near = (z?: number) => 1 / (1 + Math.max(0, z ?? 0) * 0.007);

export function play(ev: GameEvent, w: World) {
  if (!ctx || !master || ctx.state !== "running") return;
  const t = now();
  const attract = w.mode === "attract";
  // the title demo is quiet: big moments only
  if (attract && ev.kind !== "enemyDie" && ev.kind !== "artyImpact" && ev.kind !== "rocketImpact") return;
  const q = attract ? 0.25 : 1;

  switch (ev.kind) {
    // ── your weapons ──
    case "gatling": {
      // per-round: a tight low thump + a bright click transient -> at 26/s = brrrt
      const d = 1 + (Math.random() - 0.5) * 0.08;
      tone(t, 150 * d, 70, 0.05, 0.36, "square", { pan: panOf(ev.x) });
      noise(t, 0.03, 0.26, { type: "highpass", freq: 1800 }, { pan: panOf(ev.x) });
      break;
    }
    case "artyLaunch":
      // the heavy "dunk" as it leaves the barrel
      tone(t, 90, 38, 0.22, 1.0, "sine");
      noise(t, 0.12, 0.7, { type: "lowpass", freq: 400 });
      noise(t, 0.3, 0.25, { type: "bandpass", freq: 900, to: 200, q: 1 }, { verb: 0.5 });
      break;
    case "artyImpact":
      // heavy low boom shortly after
      tone(t, 70, 30, 0.5, 1.0 * near(ev.z) * q, "sine", { pan: panOf(ev.x) });
      noise(t, 0.5, 0.85 * near(ev.z) * q, { type: "lowpass", freq: 1100, to: 200, q: 0.7 }, { pan: panOf(ev.x), verb: 0.7 });
      break;
    case "shellEject":
      // the *PING* — bright metallic ring with a couple of partials
      tone(t, 2300, 2100, 0.5, 0.3, "triangle", { verb: 0.6 });
      tone(t, 3150, 2950, 0.45, 0.19, "sine", { verb: 0.6 });
      noise(t, 0.05, 0.18, { type: "bandpass", freq: 4000, q: 3 });
      break;
    case "rocketLaunch":
      // whoosh: rising band-passed noise + a little pitch sweep
      noise(t, 0.45, 0.5, { type: "bandpass", freq: 700, to: 2600, q: 1.2 }, { pan: panOf(ev.x) * 4 });
      tone(t, 220, 560, 0.35, 0.22, "sawtooth", { pan: panOf(ev.x) * 4 });
      break;
    case "rocketImpact":
      // tighter, higher boom than artillery
      tone(t, 110, 45, 0.3, 0.8 * near(ev.z) * q, "sine", { pan: panOf(ev.x) });
      noise(t, 0.32, 0.65 * near(ev.z) * q, { type: "lowpass", freq: 1600, to: 300 }, { pan: panOf(ev.x), verb: 0.5 });
      break;
    case "overheat":
      // descending alarm blip + a hiss of steam — you dumped it dry
      tone(t, 520, 180, 0.28, 0.4, "sawtooth");
      noise(t, 0.7, 0.3, { type: "highpass", freq: 3500 });
      break;
    case "cooled":
      tone(t, 660, 990, 0.09, 0.16, "sine");
      break;
    case "denied":
      if (limit("denied", 0.15)) { tone(t, 130, 120, 0.07, 0.22, "square"); tone(t + 0.09, 130, 120, 0.07, 0.22, "square"); }
      break;
    case "lock":
      tone(t, 1250 + (ev.a ?? 1) * 190, 1250 + (ev.a ?? 1) * 190, 0.06, 0.2, "square");
      tone(t + 0.07, 1650 + (ev.a ?? 1) * 190, 1650 + (ev.a ?? 1) * 190, 0.07, 0.2, "square");
      break;

    // ── things blowing up ──
    case "enemyHit":
      if (limit("hit", 0.035)) {
        if (ev.a) tone(t, 2400, 1800, 0.05, 0.1, "triangle", { pan: panOf(ev.x) });
        else noise(t, 0.035, 0.16, { type: "bandpass", freq: 2600, q: 2 }, { pan: panOf(ev.x) });
      }
      break;
    case "shieldPing":
      if (limit("ping", 0.12)) tone(t, 1900, 1500, 0.2, 0.14, "triangle", { verb: 0.6, pan: panOf(ev.x) });
      break;
    case "enemyDie": {
      if (!limit("die", 0.03)) break;
      const size = ev.a ?? 1;
      const rocky = ENEMY_KINDS[ev.b ?? 0] === "asteroid";
      const g = near(ev.z) * q * Math.min(1, 0.45 + size * 0.25);
      const pan = panOf(ev.x);
      if (rocky) {
        noise(t, 0.22 + size * 0.06, 0.5 * g, { type: "bandpass", freq: 500, to: 150, q: 0.8 }, { pan });
        tone(t, 95, 50, 0.16, 0.4 * g, "triangle", { pan });
      } else {
        tone(t, 150 / Math.sqrt(size), 36, 0.22 + size * 0.14, 0.95 * g, "sine", { pan });
        noise(t, 0.22 + size * 0.16, 0.75 * g, { type: "lowpass", freq: 2400, to: 260 }, { pan, verb: 0.3 + size * 0.15 });
        noise(t, 0.05, 0.4 * g, { type: "highpass", freq: 3000 }, { pan });
      }
      break;
    }

    // ── their weapons ──
    case "enemyFire":
      if (limit("pew" + (ev.a ?? 0), 0.06)) {
        if (ev.a) tone(t, 520, 150, 0.16, 0.14 * near(ev.z) + 0.05, "sawtooth", { pan: panOf(ev.x) });
        else tone(t, 980, 320, 0.1, 0.1 * near(ev.z) + 0.04, "square", { pan: panOf(ev.x) });
      }
      break;
    case "missileLaunch":
      noise(t, 0.5, 0.22, { type: "bandpass", freq: 500, to: 2200, q: 2 }, { pan: panOf(ev.x) });
      break;
    case "mineArm":
      for (let i = 0; i < 4; i++) tone(t + i * 0.085, 1900, 1900, 0.04, 0.2, "square", { pan: panOf(ev.x) });
      break;

    // ── you ──
    case "playerHit":
      if (ev.b) {
        tone(t, 950, 220, 0.14, 0.4, "sawtooth");
        noise(t, 0.12, 0.35, { type: "bandpass", freq: 3200, q: 1.5 });
      } else {
        noise(t, 0.28, 0.8, { type: "lowpass", freq: 900, to: 200 });
        tone(t, 95, 42, 0.25, 0.8, "triangle");
        tone(t, 310, 290, 0.2, 0.14, "square");
      }
      break;
    case "shieldBreak":
      tone(t, 1700, 180, 0.45, 0.4, "sine", { verb: 0.5 });
      noise(t, 0.35, 0.35, { type: "highpass", freq: 4200 }, { verb: 0.5 });
      break;
    case "shieldUp":
      tone(t, 320, 960, 0.32, 0.2, "sine", { verb: 0.3 });
      break;
    case "playerDie":
      tone(t, 130, 26, 1.1, 1.0, "sine");
      noise(t, 1.3, 0.9, { type: "lowpass", freq: 2600, to: 120 }, { verb: 0.9 });
      tone(t, 600, 60, 0.9, 0.25, "sawtooth");
      break;
    case "roll":
      noise(t, 0.36, 0.3, { type: "bandpass", freq: 500, to: 2000, q: 1.4 }, { pan: (ev.a ?? 0) * 0.6 });
      break;
    case "deflect":
      tone(t, 1850, 1700, 0.25, 0.3, "triangle", { verb: 0.7 });
      tone(t, 2780, 2600, 0.2, 0.18, "sine", { verb: 0.7 });
      break;
    case "boostOn":
      noise(t, 0.5, 0.45, { type: "bandpass", freq: 300, to: 1800, q: 0.9 });
      tone(t, 60, 120, 0.3, 0.5, "sine");
      break;
    case "boostOff":
      noise(t, 0.35, 0.2, { type: "bandpass", freq: 1200, to: 300, q: 0.9 });
      break;
    case "pickup":
      for (let i = 0; i < 3; i++) tone(t + i * 0.06, (ev.a ? 520 : 660) * Math.pow(1.26, i), (ev.a ? 520 : 660) * Math.pow(1.26, i), 0.14, 0.2, "triangle", { verb: 0.4 });
      break;
    case "ringPass": {
      const scale = [0, 2, 4, 7, 9, 12, 14, 16];
      const f = 587 * Math.pow(2, scale[Math.min(scale.length - 1, (ev.a ?? 1) - 1)] / 12);
      tone(t, f, f, 0.4, 0.26, "triangle", { verb: 0.7 });
      tone(t, f * 2, f * 2, 0.3, 0.1, "sine", { verb: 0.7 });
      noise(t, 0.25, 0.2, { type: "bandpass", freq: 1200, to: 3000, q: 1 });
      break;
    }
    case "ringPerfect":
      for (const [i, n] of [0, 4, 7, 12, 16].entries()) tone(t + i * 0.07, 587 * Math.pow(2, n / 12), 587 * Math.pow(2, n / 12), 0.7, 0.2, "triangle", { verb: 0.8 });
      break;
    case "ringMiss":
      tone(t, 200, 140, 0.18, 0.18, "square");
      break;
    case "comboUp":
      tone(t, 880 * Math.pow(1.06, ev.a ?? 2), 1320 * Math.pow(1.06, ev.a ?? 2), 0.12, 0.14, "sine", { verb: 0.4 });
      break;
    case "say":
      tone(t, 1400, 1400, 0.035, 0.1, "square");
      tone(t + 0.06, 1050, 1050, 0.05, 0.1, "square");
      noise(t, 0.12, 0.05, { type: "highpass", freq: 5000 });
      break;

    // ── set pieces ──
    case "gateSpawn":
      tone(t, 110, 220, 1.6, 0.18, "sine", { verb: 0.9, attack: 0.6 });
      break;
    case "warpStart":
      noise(t, 1.7, 0.55, { type: "bandpass", freq: 160, to: 4200, q: 1.1 }, { attack: 0.3, verb: 0.4 });
      tone(t, 55, 440, 1.7, 0.3, "sawtooth", { attack: 0.2 });
      tone(t, 60, 28, 0.6, 0.9, "sine");
      break;
    case "warpMid":
      noise(t, 1.6, 0.4, { type: "bandpass", freq: 4200, to: 260, q: 1.1 }, { verb: 0.4 });
      break;
    case "warpEnd":
      tone(t, 80, 26, 0.9, 1.0, "sine");
      noise(t, 0.9, 0.7, { type: "lowpass", freq: 3000, to: 150 }, { verb: 0.9 });
      break;
    case "bossSpawn":
      // klaxon over a sub rumble
      for (let i = 0; i < 4; i++) {
        tone(t + i * 0.62, 233, 233, 0.26, 0.26, "sawtooth", { verb: 0.5 });
        tone(t + i * 0.62 + 0.3, 175, 175, 0.26, 0.26, "sawtooth", { verb: 0.5 });
      }
      tone(t, 40, 34, 3.5, 0.6, "sine", { attack: 1.2 });
      noise(t, 3.5, 0.25, { type: "lowpass", freq: 180 }, { attack: 1.5, verb: 0.6 });
      break;
    case "bossPhase":
      tone(t, 200, 30, 1.2, 0.9, "sawtooth", { verb: 0.8 });
      noise(t, 1.0, 0.8, { type: "lowpass", freq: 3000, to: 150 }, { verb: 0.9 });
      break;
    case "bossCharge": {
      const d = ev.a ?? 1.5;
      tone(t, 90, 900, d, 0.28, "sawtooth", { attack: d * 0.7 });
      tone(t, 135, 1350, d, 0.16, "square", { attack: d * 0.8 });
      break;
    }
    case "bossBeam": {
      const d = ev.a ?? 1.9;
      const c = ctx;
      beamG = c.createGain();
      beamG.gain.setValueAtTime(0.0001, t);
      beamG.gain.exponentialRampToValueAtTime(0.5, t + 0.04);
      beamG.gain.setValueAtTime(0.5, t + d);
      beamG.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.3);
      const trem = c.createOscillator(), tg = c.createGain();
      trem.frequency.value = 31; tg.gain.value = 0.18;
      trem.connect(tg); tg.connect(beamG.gain);
      trem.start(t); trem.stop(t + d + 0.4);
      for (const [f, ty] of [[55, "sawtooth"], [110.7, "sawtooth"], [219, "square"]] as const) {
        const o = c.createOscillator();
        o.type = ty; o.frequency.value = f;
        o.connect(beamG); o.start(t); o.stop(t + d + 0.4);
      }
      const ns = c.createBufferSource();
      ns.buffer = noiseBuf; ns.loop = true;
      const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 0.6;
      ns.connect(f); f.connect(beamG); ns.start(t); ns.stop(t + d + 0.4);
      beamG.connect(sfx!); beamG.connect(verbIn!);
      tone(t, 70, 30, 0.5, 1.0, "sine");
      break;
    }
    case "bossBeamEnd":
      if (beamG) { beamG.gain.cancelScheduledValues(t); beamG.gain.setTargetAtTime(0.0001, t, 0.05); beamG = null; }
      break;
    case "bossDying":
      noise(t, 3.6, 0.7, { type: "lowpass", freq: 300, to: 2400 }, { attack: 2.6, verb: 0.8 });
      tone(t, 300, 40, 3.4, 0.4, "sawtooth", { verb: 0.6 });
      break;
    case "bossBoom":
      if (limit("bboom", 0.08)) {
        tone(t, 120, 36, 0.4, 0.8, "sine", { pan: panOf(ev.x) });
        noise(t, 0.4, 0.6, { type: "lowpass", freq: 2000, to: 240 }, { pan: panOf(ev.x), verb: 0.6 });
      }
      break;
    case "bossDie":
      tone(t, 90, 20, 3.0, 1.2, "sine");
      tone(t, 44, 22, 3.5, 0.9, "triangle");
      noise(t, 3.2, 1.0, { type: "lowpass", freq: 5000, to: 90 }, { verb: 1 });
      noise(t, 0.2, 0.8, { type: "highpass", freq: 2000 });
      break;
  }
}

/** Per-frame: the continuous voices (engine, low-hull alarm) + music mix. */
export function update(w: World, T: Tuning, paused: boolean) {
  if (!ctx || !engG || !engN || !engO || !engOG || ctx.state !== "running") return;
  const t = ctx.currentTime;
  const on = !paused && w.player.alive && w.mode !== "attract" ? 1 : 0;
  const sp = Math.min(1.6, w.speed / T.boostSpeed);
  const warp = w.director.warpT >= 0 ? 1 : 0;
  engG.gain.setTargetAtTime(on * (0.035 + sp * sp * 0.11 + warp * 0.1), t, 0.08);
  engN.frequency.setTargetAtTime(160 + sp * 520 + warp * 900, t, 0.1);
  engOG.gain.setTargetAtTime(on * (0.05 + sp * 0.07), t, 0.08);
  engO.frequency.setTargetAtTime(40 + sp * 34 + Math.abs(w.ship.vel.x) * 0.12, t, 0.1);

  // hull alarm
  if (on && w.mode === "playing" && w.player.hull < T.hullMax * 0.3 && t > alarmAt) {
    alarmAt = t + 0.62;
    tone(t, 880, 880, 0.09, 0.14, "square");
    tone(t + 0.12, 660, 660, 0.09, 0.14, "square");
  }

  if (music) {
    let busy = 0;
    for (const e of w.enemies) if (e.wave || e.kind === "missile") busy++;
    const target = Math.min(1, 0.25 + busy / 9 + w.stats.mult / 10 + (w.boss.phase === 3 ? 0.4 : 0));
    music.intensity += (target - music.intensity) * 0.02;
  }
}

export function dispose() {
  if (timer) window.clearInterval(timer);
}
