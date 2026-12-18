// music.ts — the score, synthesized live. A 16-step sequencer drives a kick,
// snare, hats, a filtered bass, a detuned pad, an echoing arp and brass-ish
// stabs. Each part of the game has its own tempo, chords and groove, and the
// mix opens up with `intensity` (how much is going on right now).
//
// No samples, no files: oscillators, noise and envelopes only.

export type Section = "none" | "title" | "s1" | "s2" | "boss" | "win" | "dead";

interface Def {
  bpm: number;
  chords: number[][]; // per bar: [bass root, ...chord tones] as MIDI notes
  kick: string; snare: string; hat: string; // 16 steps: x = hit, o = soft/open, . = rest
  bass: string; // 0 = root, + = octave up, . = rest
  arp: string; // digits index into the chord tones, . = rest
  stab: string;
  pad: number; // pad level
  arpOct: number;
  bassCut: number;
}

// chord tones around middle C; first entry is the bass root
const Dm = [38, 62, 65, 69, 74], Bb = [34, 58, 62, 65, 70], C = [36, 60, 64, 67, 72], F = [41, 60, 65, 69, 72];
const Gm = [43, 58, 62, 67, 70], A = [33, 57, 61, 64, 69], Eb = [39, 58, 63, 67, 70], Am = [33, 57, 60, 64, 69];

const DEFS: Record<Exclude<Section, "none">, Def> = {
  title: {
    bpm: 92, chords: [Dm, Dm, Bb, Bb, Gm, Gm, C, C],
    kick: "................", snare: "................", hat: "................",
    bass: "0...............", arp: "0..1..2..3..2.1.", stab: "................",
    pad: 1, arpOct: 0, bassCut: 0.2,
  },
  s1: {
    bpm: 126, chords: [Dm, Dm, Bb, C, Dm, Dm, Bb, Am],
    kick: "x...x...x...x...", snare: "....x.......x...", hat: "..o...o...o...oo",
    bass: "0.0+0.0.0+0.0.0+", arp: "0123012301230321", stab: "................",
    pad: 0.8, arpOct: 0, bassCut: 0.5,
  },
  s2: {
    bpm: 118, chords: [Dm, F, Gm, A, Dm, Bb, Gm, A],
    kick: "x.....x...x.....", snare: "........x.......", hat: "x.x.x.x.x.x.x.xo",
    bass: "0..0..0...0.+...", arp: "3...2...1...2.3.", stab: "x.....x.........",
    pad: 1, arpOct: 12, bassCut: 0.3,
  },
  boss: {
    bpm: 150, chords: [Dm, Dm, Eb, Eb, Dm, Dm, C, A],
    kick: "x...x...x...x.x.", snare: "....x.......x..x", hat: "x.xxx.xxx.xxx.xx",
    bass: "00+00+00+00+0+0+", arp: "0213021302130213", stab: "x..x..x...x.x...",
    pad: 0.7, arpOct: 12, bassCut: 0.8,
  },
  win: {
    bpm: 104, chords: [F, C, Bb, F, F, C, Bb, C],
    kick: "x.......x.......", snare: "................", hat: "..o...o...o...o.",
    bass: "0.......0...+...", arp: "0123321001233210", stab: "x...............",
    pad: 1, arpOct: 12, bassCut: 0.4,
  },
  dead: {
    bpm: 70, chords: [Dm, Dm, Bb, Bb],
    kick: "................", snare: "................", hat: "................",
    bass: "0...............", arp: "................", stab: "................",
    pad: 0.9, arpOct: 0, bassCut: 0.1,
  },
};

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  private ctx: BaseAudioContext;
  private out: GainNode;
  private duck: GainNode; // sidechain: the kick pushes pad + bass down
  private verb: AudioNode;
  private echo: DelayNode;
  private noise: AudioBuffer;
  private section: Section = "none";
  private pending: Section | null = null;
  private step = 0;
  private bar = 0;
  private next = 0;
  intensity = 0.5;

  constructor(ctx: BaseAudioContext, dest: AudioNode, verb: AudioNode, noise: AudioBuffer) {
    this.ctx = ctx; this.verb = verb; this.noise = noise;
    this.out = ctx.createGain();
    this.out.gain.value = 0.0001;
    this.out.connect(dest);
    this.duck = ctx.createGain();
    this.duck.connect(this.out);
    this.echo = ctx.createDelay(1.5);
    const fb = ctx.createGain();
    fb.gain.value = 0.36;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass"; tone.frequency.value = 2600;
    this.echo.connect(tone); tone.connect(fb); fb.connect(this.echo);
    tone.connect(this.out);
  }

  setSection(s: Section) {
    if (s === this.section || s === this.pending) return;
    this.pending = s;
  }

  /** Call often (every ~25 ms). Schedules any steps due in the next 150 ms. */
  tick() {
    const now = this.ctx.currentTime;
    if (this.next < now - 0.25) this.next = now + 0.06; // tab was asleep: don't burst
    while (this.next < now + 0.15) {
      if (this.pending !== null && (this.step === 0 || this.section === "none" || this.pending === "dead" || this.pending === "boss" || this.pending === "win")) {
        this.section = this.pending;
        this.pending = null;
        this.step = 0; this.bar = 0;
        const g = this.out.gain;
        g.cancelScheduledValues(this.next);
        g.setTargetAtTime(this.section === "none" ? 0.0001 : 1, this.next, this.section === "none" ? 0.3 : 0.06);
      }
      if (this.section === "none") { this.next += 0.1; continue; }
      const d = DEFS[this.section];
      const dur = 60 / d.bpm / 4;
      this.schedule(d, this.step, this.bar, this.next, dur);
      this.next += dur;
      this.step++;
      if (this.step >= 16) { this.step = 0; this.bar = (this.bar + 1) % d.chords.length; }
    }
  }

  private schedule(d: Def, s: number, bar: number, t: number, dur: number) {
    const chord = d.chords[bar];
    const I = this.intensity;
    this.echo.delayTime.setValueAtTime(dur * 3, t);

    if (d.kick[s] === "x") this.kick(t);
    if (d.snare[s] === "x") this.snare(t);
    const h = d.hat[s];
    if (h === "x") this.hat(t, false, 0.5 + I * 0.5);
    else if (h === "o") this.hat(t, true, 0.6 + I * 0.4);
    // ghost 16ths only when it's busy
    else if (I > 0.6 && d.hat !== "................" && s % 2 === 1) this.hat(t, false, (I - 0.6) * 0.9);

    const b = d.bass[s];
    if (b !== ".") this.bass(t, chord[0] + (b === "+" ? 12 : 0), dur * (this.section === "title" || this.section === "dead" ? 15 : 0.9), d.bassCut * (0.6 + I * 0.6));

    const a = d.arp[s];
    if (a !== ".") {
      const idx = 1 + (parseInt(a) % (chord.length - 1));
      this.arp(t, chord[idx] + d.arpOct, 0.5 + I * 0.5);
    }
    if (d.stab[s] === "x") this.stab(t, chord, dur * 2.2, this.section === "boss" ? 1 : 0.55);
    if (s === 0 && d.pad > 0) this.pad(t, chord, dur * 16, d.pad);
  }

  // ── instruments ──
  private env(g: GainNode, t: number, peak: number, a: number, d: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  private kick(t: number) {
    const c = this.ctx;
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    this.env(g, t, 0.85, 0.003, 0.26);
    o.connect(g); g.connect(this.out);
    o.start(t); o.stop(t + 0.32);
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setValueAtTime(0.42, t);
    this.duck.gain.linearRampToValueAtTime(1, t + 0.24);
  }

  private noiseHit(t: number, type: BiquadFilterType, freq: number, q: number, peak: number, dur: number, dest: AudioNode) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    this.env(g, t, peak, 0.002, dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.05);
    return g;
  }

  private snare(t: number) {
    const g = this.noiseHit(t, "bandpass", 1900, 0.7, 0.42, 0.17, this.out);
    g.connect(this.verb);
    const c = this.ctx;
    const o = c.createOscillator(), og = c.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    this.env(og, t, 0.28, 0.002, 0.1);
    o.connect(og); og.connect(this.out);
    o.start(t); o.stop(t + 0.15);
  }

  private hat(t: number, open: boolean, vel: number) {
    this.noiseHit(t, "highpass", 8200, 0.5, 0.11 * vel, open ? 0.16 : 0.035, this.out);
  }

  private bass(t: number, midi: number, dur: number, cut: number) {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = "lowpass"; f.Q.value = 7;
    const base = 150;
    f.frequency.setValueAtTime(base, t);
    f.frequency.exponentialRampToValueAtTime(base + 2200 * cut, t + 0.012);
    f.frequency.exponentialRampToValueAtTime(base + 120, t + Math.min(dur, 0.22));
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.006);
    g.gain.setValueAtTime(0.3, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [type, det, oct] of [["sawtooth", 0, 0], ["square", 6, -12]] as const) {
      const o = c.createOscillator();
      o.type = type; o.frequency.value = hz(midi + oct); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    }
    f.connect(g); g.connect(this.duck);
  }

  private pad(t: number, chord: number[], dur: number, level: number) {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = "lowpass"; f.Q.value = 0.8;
    f.frequency.setValueAtTime(500 + this.intensity * 900, t);
    f.frequency.linearRampToValueAtTime(900 + this.intensity * 1400, t + dur * 0.5);
    f.frequency.linearRampToValueAtTime(500 + this.intensity * 900, t + dur);
    const g = c.createGain();
    const peak = 0.05 * level;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + dur * 0.25);
    g.gain.setValueAtTime(peak, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.15);
    for (let i = 1; i < 4; i++) {
      for (const det of [-9, 8]) {
        const o = c.createOscillator();
        o.type = "sawtooth"; o.frequency.value = hz(chord[i] - 12); o.detune.value = det + i * 2;
        o.connect(f); o.start(t); o.stop(t + dur * 1.2);
      }
    }
    f.connect(g); g.connect(this.duck); g.connect(this.verb);
  }

  private arp(t: number, midi: number, vel: number) {
    const c = this.ctx;
    const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = "square"; o.frequency.value = hz(midi);
    f.type = "lowpass"; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.16);
    this.env(g, t, 0.055 * vel, 0.003, 0.17);
    o.connect(f); f.connect(g); g.connect(this.out); g.connect(this.echo);
    o.start(t); o.stop(t + 0.22);
  }

  private stab(t: number, chord: number[], dur: number, level: number) {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = "lowpass"; f.Q.value = 2;
    f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g = c.createGain();
    this.env(g, t, 0.075 * level, 0.006, dur);
    for (let i = 1; i < 4; i++) {
      const o = c.createOscillator();
      o.type = "sawtooth"; o.frequency.value = hz(chord[i]); o.detune.value = (i - 2) * 7;
      o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    }
    f.connect(g); g.connect(this.out); g.connect(this.verb);
  }
}
