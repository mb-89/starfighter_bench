// music — everything synthesized with Web Audio, no samples. In play: percussion that
// gives a beat without pulling attention (taiko-like toms, a soft kick, shakers), over a
// low, slightly dissonant drone; calm stretches drop to toms and shakers; the boss gets
// its own theme (faster, a tritone pulse). The warp and the title are dry and silent.
// Each overload has its own quiet voice; the ship's events get short dry sounds.
//
// Interface: createMusic() → update(state) once a frame. Starts on the first key press
// (browsers allow sound only after one). ?mute silences it.

export interface MusicState {
  /** "off" (title, warp), "calm", "pressure", "boss", "end" */
  mode: string;
  over: [boolean, boolean, boolean];
  ev: Record<string, number> | null;
}
export interface Music { update(s: MusicState): void }

const STEPS = 16;
// patterns, one character per 16th: x hit, o soft
const PAT: Record<string, Record<string, string>> = {
  pressure: {
    kick: "x...x...x...x...", tomL: "x..x......x.....", tomH: "......x.x.....o.",
    snare: "....o.......o..o", hat: "..x...x...x...x.", shk: "oxooxoooxooxoxoo",
  },
  calm: { kick: "x...............", tomL: "x.....x.........", tomH: "..........o.....", snare: "................", hat: "................", shk: "o..o..o..o..o..." },
  boss: {
    kick: "x..x..x.x..x..x.", tomL: "x.x...x.x.x...x.", tomH: "...x.....x..x.xx",
    snare: "....x.......x...", hat: "xoxoxoxoxoxoxoxo", shk: "oooooooooooooooo",
  },
};
const BPM: Record<string, number> = { pressure: 132, calm: 132, boss: 146, end: 132 };

export function createMusic(): Music {
  const mute = new URLSearchParams(location.search).has("mute");
  let ac: AudioContext | null = null;
  let master: GainNode, bus: GainNode, sfx: GainNode, noise: AudioBuffer;
  let drone: { gain: GainNode; o: OscillatorNode[]; f: BiquadFilterNode } | null = null;
  const voices: { g: GainNode }[] = [];
  let next = 0, stepN = 0, mode = "off";
  let prevEv: Record<string, number> | null = null;

  function start() {
    if (ac || mute) return;
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    ac = new AC() as AudioContext;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    master = ac.createGain(); master.gain.value = 0.9;
    master.connect(comp).connect(ac.destination);
    bus = ac.createGain(); bus.gain.value = 0; bus.connect(master);
    sfx = ac.createGain(); sfx.gain.value = 0.55; sfx.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const ch = noise.getChannelData(0);
    let s = 1;
    for (let i = 0; i < ch.length; i++) { s = (s * 16807) % 2147483647; ch[i] = (s / 2147483647) * 2 - 1; }
    // the drone: two saws a semitone and a bit apart, low-passed, breathing
    const g = ac.createGain(); g.gain.value = 0;
    const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 260; f.Q.value = 6;
    const o = [55, 58.6, 82.4].map((hz) => { const x = ac!.createOscillator(); x.type = "sawtooth"; x.frequency.value = hz; x.connect(f); x.start(); return x; });
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.07; const lg = ac.createGain(); lg.gain.value = 140; lfo.connect(lg).connect(f.frequency); lfo.start();
    f.connect(g).connect(bus);
    drone = { gain: g, o, f };
    // overload voices: drives (airy noise), shields (beating hum), weapons (gritty buzz)
    const mk = (src: AudioNode, type: BiquadFilterType, hz: number) => {
      const vg = ac!.createGain(); vg.gain.value = 0;
      const vf = ac!.createBiquadFilter(); vf.type = type; vf.frequency.value = hz; vf.Q.value = 3;
      src.connect(vf).connect(vg).connect(master);
      voices.push({ g: vg });
    };
    const ns = ac.createBufferSource(); ns.buffer = noise; ns.loop = true; ns.start(); mk(ns, "bandpass", 900);
    const sh = ac.createOscillator(); sh.frequency.value = 220; const sh2 = ac.createOscillator(); sh2.frequency.value = 223.5;
    const shm = ac.createGain(); shm.gain.value = 0.5; sh.connect(shm); sh2.connect(shm); sh.start(); sh2.start(); mk(shm, "lowpass", 600);
    const wb = ac.createOscillator(); wb.type = "square"; wb.frequency.value = 73.4; wb.start(); mk(wb, "lowpass", 380);
    next = ac.currentTime + 0.1;
  }
  addEventListener("keydown", start);
  addEventListener("pointerdown", start);

  const env = (g: GainNode, t: number, peak: number, decay: number) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  };
  function tone(t: number, f0: number, f1: number, decay: number, peak: number, type: OscillatorType = "sine", out: AudioNode = bus) {
    const o = ac!.createOscillator(), g = ac!.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + decay * 0.8);
    env(g, t, peak, decay);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + decay + 0.05);
  }
  function hiss(t: number, type: BiquadFilterType, hz: number, decay: number, peak: number, out: AudioNode = bus, q = 1) {
    const s = ac!.createBufferSource(), f = ac!.createBiquadFilter(), g = ac!.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = hz; f.Q.value = q;
    env(g, t, peak, decay);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + decay + 0.05);
  }
  const DRUM: Record<string, (t: number, v: number) => void> = {
    kick: (t, v) => tone(t, 140, 42, 0.32, 0.9 * v),
    tomL: (t, v) => { tone(t, 105, 70, 0.38, 0.7 * v, "triangle"); hiss(t, "lowpass", 400, 0.08, 0.2 * v); },
    tomH: (t, v) => tone(t, 175, 120, 0.22, 0.5 * v, "triangle"),
    snare: (t, v) => { hiss(t, "bandpass", 1900, 0.14, 0.45 * v, bus, 0.8); tone(t, 210, 160, 0.08, 0.25 * v); },
    hat: (t, v) => hiss(t, "highpass", 8200, 0.035, 0.22 * v),
    shk: (t, v) => hiss(t, "bandpass", 6000, 0.05, 0.11 * v, bus, 2),
  };

  function schedule() {
    if (!ac) return;
    const pat = PAT[mode] ?? PAT.calm;
    const spb = 60 / (BPM[mode] ?? 132) / 4;
    while (next < ac.currentTime + 0.12) {
      const st = stepN % STEPS;
      const swing = st % 2 ? spb * 0.12 : 0; // a little swing in the 16ths
      for (const [k, p] of Object.entries(pat)) {
        const c = p[st];
        if (c === "x") DRUM[k](next + swing, 1);
        else if (c === "o") DRUM[k](next + swing, 0.45);
      }
      // the boss's theme: a tritone pulse on the off-beats
      if (mode === "boss" && st % 4 === 2) tone(next, st % 8 === 2 ? 110 : 155.6, st % 8 === 2 ? 108 : 152, 0.18, 0.22, "sawtooth");
      next += spb;
      stepN++;
    }
  }

  function events(ev: Record<string, number>) {
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    const p = prevEv ?? ev;
    const d = (k: string) => (ev[k] ?? 0) - (p[k] ?? 0);
    if (d("shots") > 0) hiss(t, "highpass", 3200, 0.05, 0.12, sfx);
    if (d("kills") > 0) { hiss(t, "lowpass", 900, 0.55, 0.5, sfx); tone(t, 80, 35, 0.4, 0.5, "sine", sfx); }
    if (d("hits") > 0) { tone(t, 90, 50, 0.25, 0.6, "square", sfx); hiss(t, "bandpass", 2500, 0.2, 0.3, sfx); }
    if (d("rail") > 0) tone(t, 1600, 70, 0.45, 0.4, "sawtooth", sfx);
    if (d("locks") > 0) tone(t, 1480, 1480, 0.07, 0.15, "sine", sfx);
    if (d("launch") > 0) hiss(t, "bandpass", 1200, 0.5, 0.25, sfx, 2);
    if (d("overheat") > 0) hiss(t, "highpass", 5000, 0.8, 0.2, sfx);
    if (d("drone") > 0) tone(t, 880, 1320, 0.06, 0.06, "sine", sfx);
    if (d("flak") > 0) hiss(t + 0.05, "lowpass", 600, 0.3, 0.2, sfx);
    if (d("wall") > 0) { hiss(t, "lowpass", 2500, 1.2, 0.8, sfx); tone(t, 60, 25, 1, 0.7, "sine", sfx); }
    prevEv = { ...ev };
  }

  return {
    update(s) {
      if (!ac) return;
      if (ac.state === "suspended") ac.resume().catch(() => {});
      const playing = s.mode !== "off";
      const t = ac.currentTime;
      if (s.mode !== "end" && s.mode !== "off") mode = s.mode;
      bus.gain.setTargetAtTime(playing ? (s.mode === "end" ? 0.25 : 0.55) : 0, t, playing ? 0.3 : 0.08);
      if (drone) {
        drone.gain.gain.setTargetAtTime(playing ? (mode === "boss" ? 0.16 : 0.1) : 0, t, 0.5);
        drone.o[2].frequency.setTargetAtTime(mode === "boss" ? 77.8 : 82.4, t, 0.5); // the boss's tritone
      }
      voices.forEach((v, i) => v.g.gain.setTargetAtTime(playing && s.over[i] ? [0.05, 0.05, 0.035][i] : 0, t, 0.15));
      if (playing) schedule(); else next = t + 0.05;
      if (s.ev) events(s.ev); else prevEv = null;
    },
  };
}
