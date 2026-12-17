// ─────────────────────────────────────────────────────────────────────────────
// voices.ts — playing one-shots: who gets a voice, and where in space it sits.
//
// Each group of sounds (sounds.ts: SEATS) owns a fixed row of channel strips —
// gain → low-pass → pan — built once. A shot is then a single buffer source
// plugged into a free strip; when the row is full the oldest voice is cut. That
// is the voice limit, and it is also why a burst of events can never pile up
// into a wall of noise: there is nowhere for the pile to play.
//
// Placement comes from rail space: x (against the ship's own x) pans, z fades
// and dulls. The ship is the listener.
// ─────────────────────────────────────────────────────────────────────────────
import type { Tuning } from "../tuning.ts";
import type { Bank } from "./bank.ts";
import type { Mixer } from "./mixer.ts";
import { SOUNDS, SEATS, type Group, type SoundName } from "./sounds.ts";

/** How one play of a sound differs from the next. Everything is optional. */
export interface Shot {
  /** Where it happened, in rail space. Leave both out for a sound inside the cockpit. */
  x?: number;
  z?: number;
  /** Explicit placement, -1 (left) … +1 (right); overrides x. */
  pan?: number;
  /** Glide to this placement over `travel` seconds (a rocket leaving, a roll going over). */
  panTo?: number;
  travel?: number;
  gain?: number;
  /** Playback-rate factor on top of the sound's own random spread. */
  rate?: number;
  /** AudioContext time to start at; default now. */
  when?: number;
  /** A specific variant, for sounds whose variants mean something (combo steps, debrief ranks). */
  variant?: number;
}

export interface Voices {
  /** Once per frame: where the listener is, the group trims, and a fresh allowance of new voices. */
  listen(shipX: number, T: Tuning): void;
  /** Returns false when the sound was skipped (not rendered yet, too soon after the last one, frame allowance spent). */
  play(name: SoundName, shot?: Shot): boolean;
  /** Fade every playing voice out (world replaced, rig torn down). */
  hush(): void;
  /** Voices sounding right now / started so far / skipped so far. */
  count(): { active: number; started: number; skipped: number };
  dispose(): void;
}

interface Strip {
  gain: GainNode;
  tone: BiquadFilterNode;
  pan: StereoPannerNode;
  src: AudioBufferSourceNode | null;
  born: number;
}

const PER_FRAME = 10; // new voices allowed in one rendered frame
const STEAL = 0.004; // seconds to fade a voice that loses its seat
const NO_SHOT: Shot = {};

/** Which tuning trim scales each group. */
function trimOf(group: Group, T: Tuning): number {
  switch (group) {
    case "gatling": case "weapon": return T.weaponVolume;
    case "ping": return T.pingVolume;
    case "blast": case "kill": case "hit": return T.blastVolume;
    case "hostile": case "frigate": return T.threatVolume;
    case "ship": return T.engineVolume;
    case "cockpit": case "ui": return T.cockpitVolume;
    case "drums": return 1;
  }
}

export function createVoices(mixer: Mixer, bank: Bank): Voices {
  const ctx = mixer.ctx;
  const rows = {} as Record<Group, Strip[]>;
  const trims = {} as Record<Group, number>;
  const groups = Object.keys(SEATS) as Group[];
  for (const group of groups) {
    const bus = group === "ui" ? mixer.ui : group === "drums" ? mixer.music : mixer.sfx;
    trims[group] = 1;
    rows[group] = [];
    for (let i = 0; i < SEATS[group]; i++) {
      const gain = ctx.createGain();
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.Q.value = 0.5;
      const pan = ctx.createStereoPanner();
      gain.connect(tone).connect(pan).connect(bus);
      rows[group].push({ gain, tone, pan, src: null, born: 0 });
    }
  }

  const lastPlayed = new Map<SoundName, number>();
  const turn = new Map<SoundName, number>();
  let earX = 0, width = 1, distance = 1;
  let allowance = PER_FRAME;
  let started = 0, skipped = 0;
  let dice = 0x9e3779b9;
  const chance = () => {
    dice = (Math.imul(dice, 1664525) + 1013904223) | 0;
    return (dice >>> 8) / 16777216;
  };

  function release(strip: Strip, src: AudioBufferSourceNode) {
    if (strip.src === src) strip.src = null;
    mixer.offTape(src.detune);
    src.disconnect();
  }

  return {
    listen(shipX, T) {
      earX = shipX;
      width = T.audioStereoWidth;
      distance = T.audioDistance;
      allowance = PER_FRAME;
      for (const group of groups) trims[group] = trimOf(group, T);
    },

    play(name, shot = NO_SHOT) {
      const def = SOUNDS[name];
      const now = ctx.currentTime;
      let when = Math.max(now, shot.when ?? now);
      const timed = def.group === "drums"; // the score's percussion is on a clock: a firefight must not cost it a beat
      if ((allowance <= 0 && !timed) || when - (lastPlayed.get(name) ?? -1) < def.gap) { skipped++; return false; }

      // alternate the variants, now and then skipping one so the pattern never settles
      let variant = shot.variant;
      if (variant === undefined) {
        variant = ((turn.get(name) ?? -1) + 1 + (chance() < 0.3 ? 1 : 0)) % def.variants;
        turn.set(name, variant);
      }
      const buffer = bank.buffer(name, variant) ?? (shot.variant === undefined ? bank.buffer(name, 0) : null);
      if (!buffer) { bank.want(name); skipped++; return false; }

      // a seat: a free strip, or the oldest voice's
      const row = rows[def.group];
      let strip = row[0];
      for (const s of row) {
        if (!s.src) { strip = s; break; }
        if (s.born < strip.born) strip = s;
      }
      if (strip.src) {
        strip.gain.gain.cancelScheduledValues(when);
        strip.gain.gain.setTargetAtTime(0, when, STEAL / 3);
        strip.src.stop(when + STEAL);
        when += STEAL;
      }

      // level, placement, distance
      let level = def.gain * (shot.gain ?? 1) * trims[def.group];
      let pan = shot.pan ?? 0, cutoff = 20000;
      if (shot.z !== undefined) {
        const far = (Math.max(0, shot.z) * distance) / def.reach;
        if (shot.pan === undefined) pan = (((shot.x ?? earX) - earX) / (14 + 0.12 * shot.z)) * width;
        level /= 1 + Math.pow(far / 160, 1.5);
        cutoff = Math.max(700, 20000 / (1 + (far / 110) * (far / 110)));
      }
      pan = pan < -0.95 ? -0.95 : pan > 0.95 ? 0.95 : pan;
      strip.gain.gain.cancelScheduledValues(when);
      strip.gain.gain.setValueAtTime(level, when);
      strip.tone.frequency.setValueAtTime(cutoff, when);
      strip.pan.pan.cancelScheduledValues(when);
      strip.pan.pan.setValueAtTime(pan, when);
      if (shot.panTo !== undefined) strip.pan.pan.linearRampToValueAtTime(shot.panTo, when + (shot.travel ?? 0.5));

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = (shot.rate ?? 1) * Math.pow(2, ((chance() * 2 - 1) * def.spread) / 1200);
      if (def.group !== "ui") mixer.onTape(src.detune);
      src.connect(strip.gain);
      src.onended = () => release(strip, src);
      src.start(when);
      strip.src = src;
      strip.born = when;

      if (def.duck > 0) mixer.duck(def.duck * Math.min(1, level / def.gain));
      lastPlayed.set(name, when);
      if (!timed) allowance--;
      started++;
      return true;
    },

    hush() {
      const now = ctx.currentTime;
      for (const group of groups) {
        for (const strip of rows[group]) {
          if (!strip.src) continue;
          strip.gain.gain.cancelScheduledValues(now);
          strip.gain.gain.setTargetAtTime(0, now, 0.02);
          strip.src.stop(now + 0.1);
        }
      }
      lastPlayed.clear();
    },

    count() {
      let active = 0;
      for (const group of groups) for (const strip of rows[group]) if (strip.src) active++;
      return { active, started, skipped };
    },

    dispose() {
      for (const group of groups) {
        for (const strip of rows[group]) {
          if (strip.src) { strip.src.onended = null; strip.src.stop(); strip.src.disconnect(); strip.src = null; }
          strip.pan.disconnect();
        }
      }
    },
  };
}
