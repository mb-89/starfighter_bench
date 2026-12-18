// ─────────────────────────────────────────────────────────────────────────────
// score.ts — the score on the bench, one mood at a time.
//
// The score chooses its music from the world alone, so a mood can be summoned by
// posing a world: a title card, a phase banner, a frigate in a given state, a
// rank. Nothing flies in these scenes and the engine is off — eight bars of the
// band by itself, with drones "appearing" halfway through the fighting moods so
// the intensity lanes can be heard coming in.
//
// Held against: the mood the score says it is playing; the tempo; the key (the
// bass sits on D, the note the engine drones on); the fight bringing the band
// in; the debriefs telling the four ranks apart — and the HUSH, which must be
// exactly that: the score's silence is written, not an accident.
// ─────────────────────────────────────────────────────────────────────────────
import { createWorld, type World } from "../../world.ts";
import type { Tuning } from "../../tuning.ts";
import type { MoodName } from "../score-book.ts";
import { band, decibels, loudness, measure, pulse, tone, type Verdict } from "./scope.ts";
import { once, verdict, type Bench, type Job, type Scene, type Stage } from "./stage.ts";

const BARS = 8;
const D2 = 73.42;
const FOES_AT_HEIGHT = 12; // drones on the range when the fight is at its busiest
const RANKS = ["S", "A", "B", "C"] as const;

interface Pose {
  mood: MoodName;
  about: string;
  /** Put the world into the state that calls for this mood. */
  pose(w: World, T: Tuning, bench: Bench): void;
  /** Drones arrive halfway through, and the band should answer: by at least this many dB to the ear. */
  lift?: number;
  /** The mood has a beat to keep. */
  pulse?: boolean;
  silent?: boolean;
}

const phase = (name: string) => (w: World) => { w.mission.phase = name; };
const rank = (letter: string) => (w: World) => {
  w.mission.mode = "results";
  w.mission.rank = letter;
};

const POSES: Pose[] = [
  { mood: "title", about: "behind the title card: a low pulse, a pad that breathes", pose: (w) => { Object.assign(w, createWorld(7)); } },
  { mood: "contact", about: "FIRST CONTACT: lean and driving; hat, rim and arp are earned", pose: phase("FIRST CONTACT"), lift: 2, pulse: true },
  { mood: "debris", about: "DEBRIS FIELD: sparse, tense, a second that will not resolve", pose: phase("DEBRIS FIELD"), lift: 0.5 },
  { mood: "interceptors", about: "INTERCEPTORS: a gallop in the bass, sixteenths on top", pose: phase("INTERCEPTORS"), lift: 2, pulse: true },
  { mood: "arrival", about: "the frigate brakes in: one held note under everything", pose: (w, T, bench) => bench.sim.spawnBoss(w, T) },
  {
    mood: "frigate", about: "THE FRIGATE: heavy, half-time, with its own tune",
    pose(w, T, bench) {
      bench.sim.spawnBoss(w, T);
      if (w.boss) w.boss.state = "core";
    },
  },
  { mood: "hush", about: "under the klaxon and while the hull comes apart: silence, on purpose", pose: phase("THE FRIGATE"), silent: true },
  ...RANKS.map((letter): Pose => ({ mood: `debrief${letter}`, about: `the debrief, rank ${letter}`, pose: rank(letter) })),
];

const dB = (ratio: number) => `${decibels(ratio).toFixed(1)} dB`;
/** Drum hits the score has called for so far. */
const drums = (stage: Stage) => (stage.played.kick ?? 0) + (stage.played.hat ?? 0) + (stage.played.rim ?? 0) + (stage.played.tom ?? 0);

function moodScene(bench: Bench, pose: Pose): Scene {
  const { w, T } = bench.range({ engineVolume: 0, threatVolume: 0 });
  pose.pose(w, T, bench);
  const bar = 240 / T.musicTempo;
  const foes = pose.lift !== undefined ? Array.from({ length: FOES_AT_HEIGHT }, () => bench.sim.spawnEnemy(w, "dart", 0, 60, 280, T)) : [];
  for (const foe of foes) foe.alive = false;
  const debriefed = once(0.1);
  // the calm stretch is bars 2–4, the busy one the last two and a half: drum hits are counted at their edges
  const edges = [bar, 4 * bar, 5.5 * bar].map(once);
  const hits = [0, 0, 0, 0];
  let playing = "";
  return {
    name: `score-${pose.mood}`, group: "score", about: pose.about,
    seconds: BARS * bar + 0.4, w, T, music: true, pilot: null, silent: pose.silent,
    direct(t, stage) {
      const arrived = Math.round(FOES_AT_HEIGHT * Math.min(1, Math.max(0, (t - 4 * bar) / bar)));
      foes.forEach((foe, i) => { foe.alive = i < arrived; });
      if (w.mission.mode === "results" && debriefed(t)) stage.events.push({ kind: "sortieComplete", rank: w.mission.rank, score: 0 });
    },
    settle(t, stage) {
      playing = stage.stats().mood;
      edges.forEach((reached, i) => { if (reached(t)) hits[i] = drums(stage); });
      hits[3] = drums(stage);
    },
    judge(take) {
      const found: Verdict[] = [verdict(`the world calls for "${pose.mood}" and gets it`, playing === pose.mood, `the score reports "${playing}"`)];
      if (pose.silent) return found;
      const whole = measure(take);
      bench.levels[`score-${pose.mood}`] = whole.loud;
      bench.levels[`score-${pose.mood}-centre`] = whole.centroid;
      if (pose.pulse) {
        const beat = T.musicTempo / 60, rates: number[] = [];
        for (let hz = 1; hz <= 4; hz += 0.02) rates.push(hz);
        const lines = pulse(take, 0.2, 4 * bar, 0, rates);
        let top = 0;
        lines.forEach((level, i) => { if (level > lines[top]) top = i; });
        found.push(verdict(
          `it keeps the tempo: ${T.musicTempo} beats a minute`,
          Math.abs(rates[top] - beat) < 0.06 || Math.abs(rates[top] - beat * 2) < 0.1,
          `the level pulses at ${rates[top].toFixed(2)} Hz (the beat is ${beat.toFixed(2)} Hz)`,
        ));
        const root = tone(take, 0.2, 4 * bar, 60, 90);
        found.push(verdict("the bass sits on D, where the engine drones", Math.abs(root.hz - D2) < D2 * 0.015, `${root.hz.toFixed(1)} Hz (D2 is ${D2})`));
      }
      if (pose.lift !== undefined) {
        const calm = loudness(take, bar, 4 * bar), busy = loudness(take, 5.5 * bar, 8 * bar);
        const top = band(take, 5.5 * bar, 8 * bar, 2000, 16000) / Math.max(1e-9, band(take, bar, 4 * bar, 2000, 16000));
        const before = (hits[1] - hits[0]) / 3, after = (hits[3] - hits[2]) / 2.5;
        found.push(verdict(
          "the fight brings the band in",
          decibels(busy / calm) >= pose.lift && after > before,
          `with ${FOES_AT_HEIGHT} drones on the range it is ${dB(busy / calm)} louder to the ear (${dB(top)} above 2 kHz), and the drums go from ${before.toFixed(1)} to ${after.toFixed(1)} hits a bar`,
        ));
        bench.levels[`score-${pose.mood}-busy`] = busy;
      }
      const centres = RANKS.map((letter) => bench.levels[`score-debrief${letter}-centre`] ?? 0);
      if (pose.mood === "debriefC" && centres.every((c) => c > 0)) { // the last of the four: all of them have been heard
        found.push(verdict(
          "the debrief tells the ranks apart: the better the rank, the brighter it ends",
          centres.every((c, i) => i === 0 || c < centres[i - 1]),
          RANKS.map((letter, i) => `${letter} ${centres[i].toFixed(0)} Hz`).join(" > "),
        ));
      }
      return found;
    },
  };
}

export function scoreJobs(bench: Bench): Job[] {
  return POSES.map((pose) => ({
    name: `score-${pose.mood}`, group: "score",
    run: async () => ({ takes: [await bench.perform(moodScene(bench, pose))], notes: [], verdicts: [] }),
  }));
}
