// ─────────────────────────────────────────────────────────────────────────────
// score.ts — the band that plays score-book.ts.
//
// A sixteenth-note clock on AudioContext time. Every frame it schedules the
// steps that fall due within the next tenth of a second, so the timing belongs
// to the audio thread, not to the frame rate. The clock runs at the speed of the
// tape (mixer.rate): in slow motion the music slows AND sinks, together, and a
// pause stops it mid-bar.
//
// WHAT TO PLAY comes from the world alone — the mission's mode and phase, the
// frigate's state, the rank — so a rebuilt rig, a rewind or a loaded state all
// find the right music by themselves. HOW HARD comes from the fight: drones
// alive and the combo raise an intensity, and lanes join as it climbs.
//
// The players are five small voices built once (pad, bass, arp, lead, drone)
// and the four drum sounds from the bank. It is mixed to sit UNDER the guns.
// ─────────────────────────────────────────────────────────────────────────────
import type { FrameView } from "../loop.ts";
import type { World } from "../world.ts";
import type { Mixer } from "./mixer.ts";
import type { Voices, Shot } from "./voices.ts";
import { createPatch } from "./patch.ts";
import { BOOK, type Chord, type Lane, type Mood, type MoodName } from "./score-book.ts";

const D3 = 146.83;
const LOOKAHEAD = 0.12; // seconds of music kept scheduled ahead of now
const LATE = 0.25; // fallen this far behind (a stall, a hidden tab): rejoin at now rather than catch up
const ECHO_STEPS = 3; // the arp's echo returns a dotted eighth later, left, then right
const SOFT_HIT = 0.45; // an "o" against an "x"

// the desk
const PAD_LEVEL = 0.05;
const BASS_LEVEL = 0.26;
const ARP_LEVEL = 0.11;
const LEAD_LEVEL = 0.12;
const DRONE_LEVEL = 0.028;

// what the lane characters are, as char codes
const REST = 46, HOLD = 45, HIT = 120, SOFT = 111, ZERO = 48;

export interface Score {
  /** Play on. `warned`: the frigate's klaxon is sounding (cues.ts knows that; the world does not record it). */
  frame(view: FrameView, warned: boolean): void;
  readonly mood: MoodName;
  /** Steps played since the rig was built. */
  readonly step: number;
  dispose(): void;
}

function moodOf(w: World, warned: boolean): MoodName {
  const m = w.mission;
  if (m.mode === "title") return "title";
  if (m.mode === "results") return m.rank === "S" ? "debriefS" : m.rank === "A" ? "debriefA" : m.rank === "B" ? "debriefB" : "debriefC";
  const boss = w.boss;
  if (boss) return boss.state === "dying" ? "hush" : boss.state === "turrets" || boss.state === "core" ? "frigate" : "arrival";
  if (warned || m.phase.includes("FRIGATE")) return "hush"; // the klaxon; and the quiet after it is gone
  if (m.phase.includes("INTERCEPT")) return "interceptors";
  if (m.phase.includes("DEBRIS")) return "debris";
  return "contact";
}

/** How many semitones above the chord's root a bass character is; NaN for "not a note". */
function bassStep(code: number): number {
  switch (code) {
    case 49: return 0; // 1
    case 50: return 1; // 2
    case 53: return 7; // 5
    case 55: return 10; // 7
    case 56: return 12; // 8
    default: return Number.NaN;
  }
}

const hzOf = (semitones: number) => D3 * Math.pow(2, semitones / 12);
const codeAt = (lane: readonly string[], bar: number, s: number) => (lane.length ? lane[bar % lane.length].charCodeAt(s) : REST);

export function createScore(mixer: Mixer, voices: Voices): Score {
  const p = createPatch(mixer);
  const ctx = p.ctx;
  const music = mixer.music;

  // ── pad: three notes, two saws each, spread across the field, breathing slowly ──
  const padTone = p.filter("lowpass", 700, 0.8);
  const padLevel = p.gain(0);
  padTone.connect(padLevel).connect(music);
  const padOsc: OscillatorNode[] = [];
  for (let note = 0; note < 3; note++) {
    const side = p.pan((note - 1) * 0.6);
    side.connect(padTone);
    for (const cents of [-7, 7]) {
      const o = p.osc("sawtooth", D3, cents);
      o.connect(side);
      padOsc.push(o);
    }
  }
  const breath = p.gain(90);
  p.osc("sine", 0.11).connect(breath).connect(padTone.frequency);

  // ── bass: saw and square through a filter that snaps shut on every note ──
  const bassSaw = p.osc("sawtooth", D3 / 2);
  const bassSquare = p.osc("square", D3 / 2);
  const bassTone = p.filter("lowpass", 300, 3);
  const bassAmp = p.gain(0);
  const bassOut = p.gain(BASS_LEVEL);
  bassSaw.connect(bassTone);
  bassSquare.connect(p.gain(0.5)).connect(bassTone);
  bassTone.connect(bassAmp).connect(p.drive(2)).connect(bassOut).connect(music);

  // ── the echo the arp and the lead share: left, then right, then gone ──
  const echoL = p.delay(0.4), echoR = p.delay(0.4);
  const echoOut = p.gain(0.7);
  echoL.connect(p.pan(-0.7)).connect(echoOut);
  echoR.connect(p.pan(0.7)).connect(echoOut);
  echoL.connect(p.gain(0.45)).connect(echoR);
  echoR.connect(p.gain(0.45)).connect(echoL);
  echoOut.connect(music);

  // ── arp: a plucked square ──
  const arpOsc = p.osc("square", D3 * 2);
  const arpAmp = p.gain(0);
  const arpOut = p.gain(ARP_LEVEL);
  arpOsc.connect(p.filter("lowpass", 2600, 1)).connect(arpAmp).connect(arpOut);
  arpOut.connect(music);
  arpOut.connect(echoL);

  // ── lead: two saws with a filter that opens on the attack, like brass ──
  const leadA = p.osc("sawtooth", D3, -9), leadB = p.osc("sawtooth", D3, 9);
  const leadTone = p.filter("lowpass", 900, 2);
  const leadAmp = p.gain(0);
  const leadOut = p.gain(LEAD_LEVEL);
  leadA.connect(leadTone);
  leadB.connect(leadTone);
  leadTone.connect(leadAmp).connect(leadOut);
  leadOut.connect(music);
  leadOut.connect(p.gain(0.3)).connect(echoL);

  // ── drone: A and B flat, high up, a semitone apart and never settling ──
  const tremble = p.gain(0.6);
  const droneLevel = p.gain(0);
  p.osc("sine", 0.7).connect(p.gain(0.35)).connect(tremble.gain);
  p.osc("sine", 880).connect(tremble);
  p.osc("sine", 932.33).connect(tremble);
  tremble.connect(droneLevel).connect(music);

  const d = {
    pad: p.dial(padLevel.gain), bright: p.dial(padTone.frequency), drone: p.dial(droneLevel.gain),
    echoL: p.dial(echoL.delayTime), echoR: p.dial(echoR.delayTime),
  };

  let name: MoodName = "hush";
  let playing: Mood = BOOK.hush;
  let waiting: MoodName | null = null;
  let local = 0; // steps since this mood began
  let total = 0;
  let nextTime = 0; // audio time of the next step
  let drive = 0; // the fight, 0..1, smoothed
  const on: Record<Lane, boolean> = { kick: false, hat: false, rim: false, tom: false, bass: false, arp: false, lead: false };
  const lanes = Object.keys(on) as Lane[];
  const hit: Shot = {};

  function gate(fresh: boolean) {
    for (const lane of lanes) on[lane] = drive >= playing.joins[lane] - (on[lane] && !fresh ? 0.08 : 0); // once in, a lane stays through a dip
  }

  function enter(mood: MoodName) {
    name = mood;
    playing = BOOK[mood];
    waiting = null;
    local = 0;
    gate(true);
  }

  function setChord(chord: Chord, t: number) {
    for (let note = 0; note < 3; note++) {
      const hz = hzOf(chord.pad[note]);
      padOsc[note * 2].frequency.setTargetAtTime(hz, t, 0.025);
      padOsc[note * 2 + 1].frequency.setTargetAtTime(hz, t, 0.025);
    }
  }

  function drum(sound: "kick" | "hat" | "rim" | "tom", code: number, t: number) {
    if (code !== HIT && code !== SOFT) return;
    hit.when = t;
    hit.gain = code === HIT ? 1 : SOFT_HIT;
    voices.play(sound, hit);
  }

  function bassNote(t: number, hz: number, seconds: number) {
    bassSaw.frequency.setValueAtTime(hz, t);
    bassSquare.frequency.setValueAtTime(hz, t);
    bassTone.frequency.setValueAtTime(Math.min(2400, hz * 12), t);
    bassTone.frequency.setTargetAtTime(hz * 3.2, t, 0.07);
    bassAmp.gain.setTargetAtTime(1, t, 0.004);
    bassAmp.gain.setTargetAtTime(0, t + seconds * 0.82, 0.025);
  }

  function arpNote(t: number, hz: number) {
    arpOsc.frequency.setValueAtTime(hz, t);
    arpAmp.gain.setTargetAtTime(1, t, 0.002);
    arpAmp.gain.setTargetAtTime(0, t + 0.012, 0.08);
  }

  function leadNote(t: number, hz: number, seconds: number) {
    leadA.frequency.setTargetAtTime(hz, t, 0.012);
    leadB.frequency.setTargetAtTime(hz, t, 0.012);
    leadTone.frequency.setTargetAtTime(2400, t, 0.04);
    leadTone.frequency.setTargetAtTime(1000, t + 0.16, 0.25);
    leadAmp.gain.setTargetAtTime(1, t, 0.025);
    leadAmp.gain.setTargetAtTime(0, t + seconds * 0.9, 0.07);
  }

  function playStep(t: number, seconds: number) {
    if (waiting !== null && (BOOK[waiting].abrupt || local % 4 === 0)) enter(waiting);
    const m = playing;
    const bar = Math.floor(local / 16), s = local % 16;
    const chord = m.chords[bar % m.chords.length];
    if (s === 0) {
      setChord(chord, t);
      gate(false);
    }

    if (on.kick) drum("kick", codeAt(m.kick, bar, s), t);
    if (on.hat) drum("hat", codeAt(m.hat, bar, s), t);
    if (on.rim) drum("rim", codeAt(m.rim, bar, s), t);
    if (on.tom) drum("tom", codeAt(m.tom, bar, s), t);

    if (on.bass && m.bass.length) {
      const line = m.bass[bar % m.bass.length];
      const up = bassStep(line.charCodeAt(s));
      if (!Number.isNaN(up)) {
        let held = 1;
        while (s + held < 16 && line.charCodeAt(s + held) === HOLD) held++;
        bassNote(t, hzOf(chord.root + up - 12 - 12 * m.bassDrop), held * seconds);
      }
    }

    if (on.arp) {
      const tone = codeAt(m.arp, bar, s) - ZERO;
      if (tone >= 0 && tone <= 6) arpNote(t, hzOf(chord.pad[tone % 3] + 12 * Math.floor(tone / 3) + 12));
    }

    if (on.lead && m.lead.length) {
      const cycle = m.chords.length * 16;
      if (!m.leadOnce || local < cycle) {
        const here = local % cycle;
        for (let i = 0; i < m.lead.length; i++) {
          const note = m.lead[i];
          if (note[0] === here) leadNote(t, hzOf(note[1]), note[2] * seconds);
        }
      }
    }

    local++;
    total++;
  }

  return {
    get mood() { return name; },
    get step() { return total; },

    frame(view, warned) {
      const { w, T } = view;
      if (!view.settings.music) {
        d.pad.to(0, 0.1);
        d.drone.to(0, 0.1);
        return;
      }
      const want = moodOf(w, warned);
      waiting = want === name ? null : want;

      // the fight: drones on the range and the combo; the core phase of the frigate is a fight by itself
      let foes = 0;
      for (let i = 0; i < w.enemies.length; i++) if (w.enemies[i].alive && w.enemies[i].parentId === null) foes++;
      let heat = foes * 0.07 + (w.combo.mult - 1) * 0.1;
      if (w.boss && w.boss.state === "core") heat = Math.max(heat, 0.6);
      heat = Math.min(1, Math.max(0, heat * T.musicReact));
      drive += (heat - drive) * (1 - Math.exp(-view.fxDt / (heat > drive ? 0.6 : 2.5)));

      // the clock
      const rate = mixer.rate;
      if (rate > 0) {
        const now = ctx.currentTime;
        const seconds = 15 / (Math.max(30, T.musicTempo) * rate);
        if (nextTime < now - LATE) nextTime = now + 0.03;
        while (nextTime < now + LOOKAHEAD) {
          playStep(Math.max(now, nextTime), seconds);
          nextTime += seconds;
        }
        d.echoL.to(ECHO_STEPS * seconds, 0.05, 0.01);
        d.echoR.to(ECHO_STEPS * seconds, 0.05, 0.01);
      }

      // the sustained layers follow the mood that is actually playing
      const m = playing;
      d.pad.to(PAD_LEVEL * m.pad, m.pad > 0 ? 0.5 : 0.06);
      d.bright.to(m.bright[0] + (m.bright[1] - m.bright[0]) * drive, 0.3, 0.02);
      d.drone.to(DRONE_LEVEL * m.drone, m.drone > 0 ? 0.8 : 0.06);
    },

    dispose() {
      p.dispose();
    },
  };
}
