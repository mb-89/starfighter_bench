// ─────────────────────────────────────────────────────────────────────────────
// rules.ts — the promises the rig makes, each one put to the test.
//
//   TIME        the whole soundscape follows the time scale: pitch and pace drop
//               at 0.25×, tighten at 2×, the kill-cam sounds like slow motion,
//               and a pause is a tape stopping into a hush — then starting again
//   THE MIX     the score sits under the guns — judged as the ear would, not by
//               RMS — and ducks for the big hits; the desk is read back as a table
//   SETTINGS    mute silences everything; the music toggle silences only the score
//   NO BACKLOG  frames nobody heard (a mute, a fast-forward) never come back
//               later as a wall of noise; a new world silences the old one's
//               tails; stepping a paused sim makes no sound
//
// Most of them play on the same stage: a firefight — music at full intensity,
// the engine running, the gatling hammering.
// ─────────────────────────────────────────────────────────────────────────────
import type { Tuning } from "../../tuning.ts";
import { decibels, loudest, loudness, measure, tone, type Take, type Verdict } from "./scope.ts";
import { flagged, once, sceneJob, verdict, type Bench, type Job, type Scene, type Stage } from "./stage.ts";

const SILENCE = 0.0001; // −80 dB: below this a stretch counts as silent

const dB = (ratio: number) => `${decibels(ratio).toFixed(1)} dB`;
const signed = (db: number) => `${db >= 0 ? "+" : ""}${db.toFixed(1)}`;
const near = (value: number, target: number, tolerance: number) => Math.abs(value - target) <= tolerance;
const within = (ratio: number, db: number) => Math.abs(decibels(ratio)) <= db;

/** The stage most rules play on: an interceptor fight in full swing, with a gun that will not overheat. */
function firefight(bench: Bench, over: Partial<Tuning> = {}) {
  const stage = bench.range({ heatUpTime: 600, ...over });
  stage.w.mission.phase = "INTERCEPTORS";
  for (let i = 0; i < 12; i++) {
    // parked beyond the lock's reach and off the line of fire: they are here for the score to count
    bench.sim.spawnEnemy(stage.w, "dart", i % 2 ? 60 : -60, 40, 280, stage.T).brain = "static";
  }
  stage.w.events.length = 0;
  return stage;
}

/** Sounds started so far, the interface's own aside. */
function worldSounds(stage: Stage): number {
  let n = 0;
  for (const name in stage.played) if (name !== "pauseBlip") n += stage.played[name];
  return n;
}

// ── TIME ────────────────────────────────────────────────────────────────────
interface Rung { from: number; label: string; scale: number; paused?: boolean; killcam?: boolean }

/** Walk the scene's time control down a ladder of rungs, flagging each. */
function climb(ladder: Rung[]) {
  let on = -1;
  return (t: number, stage: Stage) => {
    let now = 0;
    while (now + 1 < ladder.length && t >= ladder[now + 1].from) now++;
    const rung = ladder[now];
    if (now !== on) stage.mark(rung.label);
    on = now;
    stage.view.time.scale = rung.scale;
    stage.view.time.paused = rung.paused ?? false;
    stage.w.slowmo = rung.killcam ? 0.05 : 0; // held just above zero: loop.ts and the mixer both read it as "kill-cam"
  };
}

function timeEngine(bench: Bench): Scene {
  const { w, T } = bench.range();
  const direct = climb([
    { from: 0, label: "1×", scale: 1 }, { from: 1.5, label: "0.25×", scale: 0.25 }, { from: 3.5, label: "2×", scale: 2 },
    { from: 5.5, label: "1×", scale: 1 }, { from: 6.5, label: "kill-cam", scale: 1, killcam: true }, { from: 8, label: "1×", scale: 1 },
    { from: 9, label: "paused", scale: 1, paused: true }, { from: 11, label: "resumed", scale: 1 },
  ]);
  return {
    name: "rule-time-engine", group: "rule",
    about: "the engine alone through the time ladder: 1×, 0.25×, 2×, the kill-cam, a pause, and back",
    seconds: 12.5, w, T, music: false, pilot: () => ({}), direct,
    judge(take) {
      const found: Verdict[] = [];
      const depth = T.audioTapeDepth;
      const cruise = tone(take, 0.5, 1.4, 60, 90).hz;
      const slow = tone(take, 2.3, 3.4, 24, 44).hz, fast = tone(take, 4.3, 5.4, 95, 130).hz, cam = tone(take, 7.0, 7.9, 24, 44).hz;
      const wantSlow = Math.pow(0.25, depth), wantFast = Math.pow(2, depth), wantCam = Math.pow(T.killcamScale, depth);
      found.push(verdict(
        "pitch follows the time scale: down at 0.25×, up at 2×",
        near(slow / cruise, wantSlow, wantSlow * 0.04) && near(fast / cruise, wantFast, wantFast * 0.04),
        `the drone: ${cruise.toFixed(1)} Hz, ${slow.toFixed(1)} Hz at 0.25× (×${(slow / cruise).toFixed(3)}, the tape asks ×${wantSlow.toFixed(3)}), ${fast.toFixed(1)} Hz at 2× (×${(fast / cruise).toFixed(3)}, asks ×${wantFast.toFixed(3)})`,
      ));
      found.push(verdict(
        "the kill-cam sounds like the slow motion it is",
        near(cam / cruise, wantCam, wantCam * 0.04),
        `${cam.toFixed(1)} Hz (×${(cam / cruise).toFixed(3)}, the tape asks ×${wantCam.toFixed(3)})`,
      ));
      const loud = measure(take, 0.5, 1.4), stopping = measure(take, 9.03, 9.15), hush = measure(take, 10, 11), back = measure(take, 11.6, 12.4);
      found.push(verdict(
        "a pause is a tape stopping: a slide down into a muffled hush, not a cut and not silence",
        stopping.rms > hush.rms * 3 && hush.rms < loud.rms * 0.05 && hush.peak > SILENCE && hush.centroid < 400,
        `a tenth of a second in it is at ${dB(stopping.rms / loud.rms)}, then ${dB(hush.rms / loud.rms)} against cruise, centred on ${hush.centroid.toFixed(0)} Hz`,
      ));
      const again = tone(take, 11.6, 12.4, 60, 90).hz;
      found.push(verdict(
        "…and it starts again where it stopped",
        within(back.rms / loud.rms, 2) && near(again, cruise, cruise * 0.02) && take.heard.pauseBlip === 2,
        `${dB(back.rms / loud.rms)} against before, the drone back at ${again.toFixed(1)} Hz, pause blips ×${take.heard.pauseBlip ?? 0}`,
      ));
      return found;
    },
  };
}

function timeMix(bench: Bench): Scene {
  const { w, T } = firefight(bench);
  const direct = climb([
    { from: 0, label: "1×", scale: 1 }, { from: 3, label: "0.25×", scale: 0.25 }, { from: 6, label: "2×", scale: 2 }, { from: 8.5, label: "1×", scale: 1 },
  ]);
  // the settled middle of each rung; the grains started inside each are counted at its edges
  // (the score's drums are in this take, so the cracks cannot be told apart by ear: weapons.ts does that, gun alone)
  const RUNGS = [[1, 2.9], [3.6, 5.9], [6.5, 8.4]];
  const edges = RUNGS.flat().map(once);
  const grains: number[] = [];
  return {
    name: "rule-time-mix", group: "rule",
    about: "a firefight through the time ladder: gun, engine and score slow down and speed up together",
    seconds: 10, w, T, music: true, pilot: (_w, t) => ({ gatlingHeld: t >= 0.3 }), direct,
    settle(t, stage) {
      edges.forEach((reached, i) => { if (reached(t)) grains[i] = stage.played.gatling ?? 0; });
    },
    judge(take) {
      const rate = RUNGS.map(([from, to], i) => (grains[2 * i + 1] - grains[2 * i]) / (to - from));
      const centre = RUNGS.map(([from, to]) => measure(take, from, to).centroid);
      return [
        verdict(
          "the gun fires in sim time: a quarter of the rate at 0.25×, twice at 2×",
          near(rate[0], T.gatlingFireRate, 1.5) && near(rate[1] / rate[0], 0.25, 0.03) && near(rate[2] / rate[0], 2, 0.15),
          `${rate[0].toFixed(1)} rounds a second, ${rate[1].toFixed(1)} at 0.25×, ${rate[2].toFixed(1)} at 2×`,
        ),
        verdict(
          "everything sinks and tightens together",
          centre[1] < centre[0] * 0.7 && centre[2] > centre[0] * 1.15,
          `the mix is centred on ${centre[0].toFixed(0)} Hz, ${centre[1].toFixed(0)} Hz at 0.25×, ${centre[2].toFixed(0)} Hz at 2×`,
        ),
      ];
    },
  };
}

// ── THE MIX ─────────────────────────────────────────────────────────────────
function underTheGuns(bench: Bench, duck: number, music: boolean): Scene {
  const { w, T } = firefight(bench, { engineVolume: 0, audioDuck: duck });
  const fire = once(8.6);
  return {
    name: "rule-under-the-guns", group: "rule",
    about: "the score at full intensity, alone; then under the gatling; then one artillery shell and its far boom",
    seconds: 14, w, T, music,
    pilot: (_w, t) => ({ gatlingHeld: t >= 4 && t < 8, artilleryPressed: fire(t) }),
    flags: { artyLaunch: "thud", shellEject: "ping", artyImpact: "boom" },
  };
}

/** The level of what two takes do NOT have in common, over a stretch. */
function difference(a: Take, b: Take, from: number, to: number): number {
  let sum = 0, n = 0;
  for (let i = Math.round(from * a.rate); i < Math.min(a.left.length, b.left.length, Math.round(to * a.rate)); i++, n++) {
    const d = a.left[i] - b.left[i];
    sum += d * d;
  }
  return Math.sqrt(sum / Math.max(1, n));
}

/**
 * The same firefight rendered three times: as the game plays it, with no ducking,
 * and with the band sent home. The third is the guns by themselves, to weigh the
 * score against; what differs between the first two is exactly what the duck did.
 */
function underTheGunsJob(bench: Bench): Job {
  return {
    name: "rule-under-the-guns", group: "rule",
    async run() {
      const duck = bench.sim.tuning.audioDuck;
      const fullBand = 240 / bench.sim.tuning.musicTempo + 0.15; // the lanes of the score join on its second bar
      const take = await bench.perform(underTheGuns(bench, duck, true));
      const plain = await bench.perform(underTheGuns(bench, 0, true));
      const guns = await bench.perform(underTheGuns(bench, duck, false));
      const thud = flagged(take, "thud"), boom = flagged(take, "boom");

      const score = loudness(take, fullBand, 3.9), together = loudness(take, 4.6, 7.9);
      const gatling = loudness(guns, 4.6, 7.9), shell = loudest(guns, thud, thud + 0.3);
      take.verdicts.push(verdict(
        "the score sits under the guns",
        decibels(gatling / score) >= 5 && decibels(shell / score) >= 5,
        `to the ear the score at full intensity is at ${dB(score)}; the gatling alone is ${dB(gatling / score)} over it, the artillery's thud ${dB(shell / score)} over it`,
      ));
      take.verdicts.push(verdict(
        "…and never fights them: with the band playing the gun sounds as loud as it does alone",
        within(together / gatling, 2),
        `gun and score together are ${dB(together / gatling)} from the gun alone`,
      ));

      const alone = measure(take, fullBand, 3.9).rms;
      const before = difference(take, plain, 1, 3.9), dip = difference(take, plain, thud + 0.05, thud + 0.35);
      const landing = difference(take, plain, boom - 0.35, boom - 0.05), after = difference(take, plain, boom + 3, boom + 3.5);
      take.verdicts.push(verdict(
        "it ducks for the big hits, then comes back",
        before < dip * 0.1 && dip > alone * 0.1 && landing < dip * 0.4 && after < dip * 0.15, // (the fight goes on: later kills dip it again, a little)
        `against the same take with no ducking: the same before the shot (they differ by ${dB(before)}); ${dB(dip / alone)} of the score taken out under the thud; ${dB(landing / dip)} of that is left as the shell lands, ${dB(after / dip)} three seconds after its boom`,
      ));
      bench.levels.score = score;
      return { takes: [take], notes: [], verdicts: [] };
    },
  };
}

/** What the mix table lists: a level some scene measured, and what to call it. */
const DESK: [string, string][] = [
  ["gatling", "the gatling, warm"], ["thud", "the artillery's thud"], ["ping", "…its casing ping"], ["boom", "…its boom, far off"],
  ["engine", "the engine at cruise"], ["boost", "…under boost"], ["brake", "…under the brake"],
  ["charge", "the frigate's lance, charging"], ["lance", "…and cutting"],
  ["score-title", "the score behind the title card"], ["score-contact-busy", "…FIRST CONTACT, in a fight"], ["score-debris-busy", "…DEBRIS FIELD, in a fight"],
  ["score-interceptors-busy", "…INTERCEPTORS, in a fight"], ["score-frigate", "…THE FRIGATE"], ["score-debriefS", "…the debrief, rank S"],
];
const IN_A_FIGHT = ["score", "score-contact-busy", "score-debris-busy", "score-interceptors-busy", "score-frigate"];

/**
 * The desk, read back: how loud every voice of the game sounds next to the
 * gatling — each measured alone, through the whole chain, by the scenes before
 * this one — and the balance the mix is built on.
 */
function mixJob(bench: Bench): Job {
  return {
    name: "rule-the-mix", group: "rule",
    async run() {
      const level = bench.levels;
      const missing = [...DESK.map(([key]) => key), ...IN_A_FIGHT].filter((key) => !(level[key] > 0));
      if (missing.length) return { takes: [], notes: [`the mix table needs the whole check: this run did not measure ${[...new Set(missing)].join(", ")}`], verdicts: [] };
      const over = (key: string) => decibels(level[key] / level.gatling);
      const notes = [
        "THE MIX, to the ear: each voice alone through the whole chain (A-weighted dB, then dB against the gatling)",
        "  steady voices by their average, single strikes (thud, ping, boom) by their loudest moment",
      ];
      for (const [key, label] of DESK) notes.push(`  ${label.padEnd(36)}${decibels(level[key]).toFixed(1).padStart(8)}${signed(over(key)).padStart(8)}`);
      const loudest = IN_A_FIGHT.reduce((a, b) => (level[a] > level[b] ? a : b));
      return {
        takes: [], notes,
        verdicts: [
          verdict("the heavy gun is not out-shouted by the light one", over("thud") >= 0, `the artillery's thud is ${signed(over("thud"))} dB against a gatling burst`),
          verdict("the signature carries", over("ping") >= 0, `the casing ping is ${signed(over("ping"))} dB against the gatling`),
          verdict(
            "the engine is a bed at cruise and a roar under boost",
            over("engine") <= -6 && over("boost") >= over("engine") + 6,
            `cruise ${signed(over("engine"))} dB, boost ${signed(over("boost"))} dB against the gatling`,
          ),
          verdict("the score stays under the guns in every phase", over(loudest) <= -4, `its loudest fighting music (${loudest}) is ${signed(over(loudest))} dB against the gatling`),
        ],
      };
    },
  };
}

// ── SETTINGS ────────────────────────────────────────────────────────────────
function muted(bench: Bench): Scene {
  const { w, T } = firefight(bench);
  return {
    name: "rule-muted", group: "rule",
    about: "a firefight, muted from 3 s to 5 s",
    seconds: 8, w, T, music: true, pilot: (_w, t) => ({ gatlingHeld: t >= 0.3 }),
    direct(t, stage) {
      const mute = t >= 3 && t < 5;
      if (mute !== stage.view.settings.muted) stage.mark(mute ? "muted" : "unmuted");
      stage.view.settings.muted = mute;
    },
    judge(take) {
      const before = measure(take, 1, 3), quiet = measure(take, 3.3, 5), wake = measure(take, 5, 5.3), after = measure(take, 5.5, 7.9);
      return [
        verdict("mute silences everything", quiet.peak < SILENCE, `peak ${dB(quiet.peak)} while muted`),
        verdict(
          "…and what happened meanwhile does not come back as a wall of noise",
          wake.peak < before.peak * 1.2 && within(after.rms / before.rms, 3),
          `the first 0.3 s back peak at ${dB(wake.peak / before.peak)} against before; the level settles ${dB(after.rms / before.rms)} from where it was`,
        ),
      ];
    },
  };
}

function musicOff(bench: Bench): Scene {
  const { w, T } = firefight(bench, { engineVolume: 0 });
  const breech = once(6);
  return {
    name: "rule-music-off", group: "rule",
    about: "the score alone, switched off from 4 s to 8 s — with one sound effect in the gap",
    seconds: 13, w, T, music: true, pilot: null,
    direct(t, stage) {
      const on = !(t >= 4 && t < 8);
      if (on !== stage.view.settings.music) stage.mark(on ? "music on" : "music off");
      stage.view.settings.music = on;
      if (breech(t)) {
        stage.events.push({ kind: "artyReady" });
        stage.mark("breech");
      }
    },
    judge(take) {
      const before = measure(take, 0.5, 3.9), gap = measure(take, 5.2, 5.95), effect = measure(take, 6, 6.4), after = measure(take, 9.5, 12.9);
      return [
        verdict("the music toggle silences the score", gap.peak < SILENCE, `peak ${dB(gap.peak)} a second after switching it off`),
        verdict("…and only the score: sound effects still play", effect.peak > 0.02 && take.heard.artyReady === 1, `the breech peaks at ${dB(effect.peak)} in the gap`),
        verdict("…and it comes back", within(after.rms / before.rms, 3), `${dB(after.rms / before.rms)} against before`),
      ];
    },
  };
}

// ── NO BACKLOG ──────────────────────────────────────────────────────────────
function unheard(bench: Bench): Scene {
  const { w, T } = firefight(bench);
  const fire = once(3);
  let entering = -1, leaving = -1, final = 0;
  return {
    name: "rule-unheard", group: "rule",
    about: "a firefight in which two seconds of frames go unheard (a fast-forward): an artillery shot is fired inside them",
    seconds: 7, w, T, music: true,
    pilot: (_w, t) => ({ gatlingHeld: t >= 0.3, artilleryPressed: fire(t) }),
    direct(t, stage) {
      stage.heard = !(t >= 2 && t < 4);
      if (!stage.heard && entering < 0) {
        entering = worldSounds(stage);
        stage.mark("unheard");
      }
      if (stage.heard && entering >= 0 && leaving < 0) {
        leaving = worldSounds(stage);
        stage.mark("heard again");
      }
    },
    settle(_t, stage) {
      final = worldSounds(stage);
    },
    flags: { artyLaunch: "thud (unheard)", artyImpact: "boom" },
    judge(take) {
      const before = measure(take, 0.8, 2), wake = measure(take, 4, 4.3);
      return [
        verdict(
          "frames nobody heard start no sounds — then, or later",
          leaving === entering && !take.heard.artyLaunch && !take.heard.ping,
          `${leaving - entering} sounds started in the unheard frames; the shot fired inside them: thud ×${take.heard.artyLaunch ?? 0}, ping ×${take.heard.ping ?? 0}`,
        ),
        verdict(
          "the world is picked up where it is: the gun is still firing, and the shell still lands",
          final > leaving && take.heard.artyImpact === 1 && wake.peak < before.peak * 1.2,
          `${final - leaving} sounds after; boom ×${take.heard.artyImpact ?? 0}; the first 0.3 s back peak at ${dB(wake.peak / before.peak)} against before`,
        ),
      ];
    },
  };
}

function newWorld(bench: Bench): Scene {
  const { w, T } = bench.range({ engineVolume: 0 });
  const boom = once(0.5), replaced = once(1.5), restarted = once(3);
  return {
    name: "rule-new-world", group: "rule",
    about: "a long explosion, cut short by a new world (restart, rewind, loaded state); then a restart that brings its own fanfare",
    seconds: 5, w, T, music: false, pilot: null,
    direct(t, stage) {
      if (boom(t)) {
        stage.events.push({ kind: "artyImpact", x: 0, y: 0, z: 30, radius: 22 });
        stage.mark("boom");
      }
      if (replaced(t)) {
        stage.view.epoch += 1;
        stage.mark("new world");
      }
      if (restarted(t)) {
        stage.view.epoch += 1;
        stage.events.push({ kind: "sortieStart" });
        stage.mark("restart");
      }
    },
    judge(take) {
      const ringing = measure(take, 1.2, 1.5), cut = measure(take, 1.7, 2.9), fanfare = measure(take, 3, 3.5);
      return [
        verdict(
          "a new world silences what the old one left ringing",
          ringing.rms > 0.01 && cut.peak < 0.001,
          `the explosion is at ${dB(ringing.rms)} when the world changes; a fifth of a second later the peak is ${dB(cut.peak)}`,
        ),
        verdict(
          "…but the new world's own first sounds are heard",
          take.heard.sortieStart === 1 && fanfare.peak > 0.02,
          `the fanfare that arrives with the restart: ×${take.heard.sortieStart ?? 0}, peak ${dB(fanfare.peak)}`,
        ),
      ];
    },
  };
}

function pausedSteps(bench: Bench): Scene {
  const { w, T } = bench.range({ engineVolume: 0, heatUpTime: 600 });
  let pausing = -1, resuming = -1, final = 0;
  return {
    name: "rule-paused-steps", group: "rule",
    about: "trigger held; paused at 1.5 s; the sim single-stepped (the . key) from 2 s; resumed at 3.5 s",
    seconds: 5, w, T, music: false, pilot: (_w, t) => ({ gatlingHeld: t >= 0.3 }),
    direct(t, stage) {
      const paused = t >= 1.5 && t < 3.5;
      if (paused && pausing < 0) {
        pausing = worldSounds(stage);
        stage.mark("paused");
      }
      if (!paused && pausing >= 0 && resuming < 0) {
        resuming = worldSounds(stage);
        stage.mark("resumed");
      }
      stage.view.time.paused = paused;
      stage.view.time.pendingSteps = paused && t >= 2 ? 2 : 0;
    },
    settle(_t, stage) {
      final = worldSounds(stage);
    },
    judge(take) {
      const before = measure(take, 0.8, 1.4), wake = measure(take, 3.5, 3.8), after = measure(take, 4, 4.9);
      return [
        verdict(
          "stepping a paused sim starts no sounds: the tape is stopped",
          resuming === pausing,
          `${resuming - pausing} world sounds started while paused (180 steps were taken with the trigger down)`,
        ),
        verdict(
          "…and resuming is clean: no pile of half-played rounds winding back up",
          final > resuming && wake.peak < before.peak * 1.2 && within(after.rms / before.rms, 2),
          `the first 0.3 s back peak at ${dB(wake.peak / before.peak)} against before; firing settles ${dB(after.rms / before.rms)} from where it was`,
        ),
      ];
    },
  };
}

export function ruleJobs(bench: Bench): Job[] {
  return [
    sceneJob(bench, () => timeEngine(bench)),
    sceneJob(bench, () => timeMix(bench)),
    underTheGunsJob(bench),
    sceneJob(bench, () => muted(bench)),
    sceneJob(bench, () => musicOff(bench)),
    sceneJob(bench, () => unheard(bench)),
    sceneJob(bench, () => newWorld(bench)),
    sceneJob(bench, () => pausedSteps(bench)),
    mixJob(bench),
  ];
}
