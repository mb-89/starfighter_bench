// ─────────────────────────────────────────────────────────────────────────────
// reel.ts — the cue sheet, read out loud; and one real sortie, start to finish.
//
// THE REEL sends every event the sim can raise through the cue sheet, one after
// the other, and writes down which sounds each one started. It answers "does
// everything that happens make a sound — and the things that should not, none?"
// A kind of event the table below does not know yet is caught by the sortie: the
// first time the sim raises one there, the checker says so.
//
// THE SORTIE is the whole game as the player hears it: the real mission script,
// the autopilot at the stick, every sound and the score together. It is where
// the mix is judged — nothing clips with everything going at once — and where
// the score is seen following the mission from phase to phase.
// ─────────────────────────────────────────────────────────────────────────────
import { createWorld, type GameEvent, type GameEventKind } from "../../world.ts";
import type { Tuning } from "../../tuning.ts";
import { measure, type Take, type Verdict } from "./scope.ts";
import { excerpt, flagged, verdict, type Bench, type Job, type Scene } from "./stage.ts";

const SLOT = 0.5; // seconds each event gets on the reel
const AHEAD = { x: 6, y: 2, z: 90 }; // where things happen, when they happen somewhere

/** One of every event, with a plausible payload. (All optional, so a new kind of event elsewhere never stops this file compiling.) */
const REEL: { [K in GameEventKind]?: Extract<GameEvent, { kind: K }> } = {
  sortieStart: { kind: "sortieStart" },
  phase: { kind: "phase", name: "FIRST CONTACT", sub: "" },
  hint: { kind: "hint", id: "gatling" },
  enemySpawn: { kind: "enemySpawn", id: 1, enemy: "dart", ...AHEAD },
  gatlingFire: { kind: "gatlingFire", x: 0, y: 0, z: 2, heat: 0.3 },
  hit: { kind: "hit", ...AHEAD, by: "gatling", enemy: "dart", armored: false },
  kill: { kind: "kill", ...AHEAD, by: "gatling", enemy: "dart", radius: 2, score: 100 },
  combo: { kind: "combo", mult: 2 },
  comboLost: { kind: "comboLost" },
  overheat: { kind: "overheat" },
  gatlingReady: { kind: "gatlingReady" },
  artyLaunch: { kind: "artyLaunch", x: 0, y: 1, z: 2 },
  shellEject: { kind: "shellEject", x: 1, y: 1, z: 0 },
  artyImpact: { kind: "artyImpact", ...AHEAD, radius: 22 },
  artyDenied: { kind: "artyDenied" },
  artyReady: { kind: "artyReady" },
  lockStart: { kind: "lockStart", id: 1 },
  lockAcquired: { kind: "lockAcquired", id: 1 },
  lockLost: { kind: "lockLost" },
  rocketLaunch: { kind: "rocketLaunch", x: 2, y: 0, z: 1, side: 1 },
  rocketImpact: { kind: "rocketImpact", ...AHEAD, radius: 16 },
  rocketDenied: { kind: "rocketDenied", reason: "nolock" },
  rocketRegen: { kind: "rocketRegen", rockets: 1 },
  asteroidHit: { kind: "asteroidHit", ...AHEAD },
  asteroidBreak: { kind: "asteroidBreak", ...AHEAD, radius: 6 },
  blast: { kind: "blast", ...AHEAD, radius: 17 },
  enemyFire: { kind: "enemyFire", ...AHEAD, enemy: "striker", bolt: "bolt" },
  nearMiss: { kind: "nearMiss", x: 3, y: 0, z: 0 },
  deflect: { kind: "deflect", x: 1, y: 0, z: 3 },
  playerHit: { kind: "playerHit", x: 0, y: 0, damage: 14, source: "bolt" },
  shieldLow: { kind: "shieldLow" },
  playerDeath: { kind: "playerDeath", x: 0, y: 0 },
  playerRespawn: { kind: "playerRespawn" },
  rollStart: { kind: "rollStart", dir: 1 },
  rollEnd: { kind: "rollEnd" },
  boostStart: { kind: "boostStart" },
  boostEnd: { kind: "boostEnd" },
  brakeStart: { kind: "brakeStart" },
  brakeEnd: { kind: "brakeEnd" },
  energyEmpty: { kind: "energyEmpty" },
  bossWarning: { kind: "bossWarning" },
  bossArrive: { kind: "bossArrive" },
  bossCharge: { kind: "bossCharge" },
  bossBeam: { kind: "bossBeam" },
  bossBeamEnd: { kind: "bossBeamEnd" },
  bossPhase: { kind: "bossPhase", state: "dying" },
  bossDeath: { kind: "bossDeath", x: 0, y: 0, z: 150 },
  bossEscape: { kind: "bossEscape" },
  sortieComplete: { kind: "sortieComplete", rank: "A", score: 42000 },
};

/** Events the cue sheet answers with nothing, on purpose: a loop or the score tells them, or an earlier cue already did. */
const UNSAID: GameEventKind[] = ["enemySpawn", "rollEnd", "brakeEnd", "bossEscape"];
/** Answered a beat later: a phase sting waits to hear whether a fanfare (launch, klaxon, debrief) owns the moment. */
const LATE: { [K in GameEventKind]?: string } = { phase: "phaseSting" };

function reel(bench: Bench, lines: string[]): Scene {
  const { w, T } = bench.range({ engineVolume: 0 });
  // the frigate's events are placed on the frigate: park one, sealed and silent, for them to point at
  bench.sim.spawnBoss(w, T);
  if (w.boss) w.boss.state = "leaving";
  const kinds = Object.keys(REEL) as GameEventKind[];
  const tally: Record<string, number> = {};
  const silent: GameEventKind[] = [], loud: GameEventKind[] = [];
  let next = 0;
  let owed: { kind: GameEventKind; sound: string; had: number } | null = null;
  const settleOwed = (played: Record<string, number>) => {
    if (!owed) return;
    const heard = (played[owed.sound] ?? 0) > owed.had;
    lines.push(`  ${owed.kind.padEnd(15)} → ${heard ? `${owed.sound} (a beat later)` : "—"}`);
    if (!heard) silent.push(owed.kind);
    owed = null;
  };
  return {
    name: "reel", group: "reel",
    about: `all ${kinds.length} kinds of event the sim can raise, one every ${SLOT} s, through the cue sheet`,
    seconds: kinds.length * SLOT + 4, w, T, music: false, pilot: null,
    direct(t, stage) {
      for (const name in stage.played) tally[name] = stage.played[name];
      if (next < kinds.length && t >= 0.1 + next * SLOT) {
        settleOwed(stage.played);
        const ev = REEL[kinds[next]];
        if (ev) stage.events.push(ev);
        stage.mark(kinds[next]);
        next++;
      }
    },
    settle(_t, stage) {
      if (!stage.events.length) return;
      const kind = stage.events[0].kind;
      const late = LATE[kind];
      if (late) { owed = { kind, sound: late, had: stage.played[late] ?? 0 }; return; }
      const started = Object.keys(stage.played).filter((name) => stage.played[name] > (tally[name] ?? 0));
      lines.push(`  ${kind.padEnd(15)} → ${started.join(" + ") || "—"}`);
      const expected = !UNSAID.includes(kind);
      if (expected && !started.length) silent.push(kind);
      if (!expected && started.length) loud.push(kind);
    },
    judge(): Verdict[] {
      settleOwed(tally);
      return [
        verdict("everything that happens makes a sound", silent.length === 0, silent.length ? `silent: ${silent.join(", ")}` : `${kinds.length - UNSAID.length} events, each answered`),
        verdict("…and what is left to the loops and the score stays unsaid", loud.length === 0, loud.length ? `unexpected: ${loud.join(", ")}` : UNSAID.join(", ")),
      ];
    },
  };
}

// ── the whole sortie ────────────────────────────────────────────────────────
const SORTIE_SECONDS = 128; // the script, the frigate's full timeout, and the debrief
const SETTLED = 1.5; // seconds after a banner by which the score must have followed it
const PHASES: [banner: string, mood: string][] = [
  ["FIRST CONTACT", "contact"], ["DEBRIS FIELD", "debris"], ["INTERCEPTORS", "interceptors"], ["THE FRIGATE", "hush"],
];

function sortie(bench: Bench, seed: number, moods: [number, string][], raised: Set<string>): Scene {
  const T: Tuning = bench.sim.tuning;
  const w = createWorld(seed);
  bench.sim.beginSortie(w, T, seed);
  return {
    name: "sortie", group: "sortie",
    about: `the real sortie (seed ${seed}) with the autopilot flying: every sound and the score together`,
    seconds: SORTIE_SECONDS, w, T, music: true, pilot: "bot",
    settle(t, stage) {
      for (const ev of stage.events) raised.add(ev.kind);
      const mood = stage.stats().mood;
      if (!moods.length || moods[moods.length - 1][1] !== mood) moods.push([t, mood]);
    },
    flags: {
      phase: (ev) => (ev.kind === "phase" ? ev.name : ""), bossArrive: "frigate arrives", bossDeath: "frigate destroyed", bossEscape: "frigate escapes",
      playerDeath: "ship lost", sortieComplete: (ev) => (ev.kind === "sortieComplete" ? `rank ${ev.rank}` : ""),
    },
  };
}

function sortieJob(bench: Bench, seed: number): Job {
  return {
    name: "sortie", group: "sortie",
    async run() {
      const moods: [number, string][] = [];
      const raised = new Set<string>();
      const whole = await bench.perform(sortie(bench, seed, moods, raised));
      const verdicts: Verdict[] = [];
      const takes: Take[] = [];
      const moodAt = (t: number) => moods.reduce((now, [at, mood]) => (at <= t ? mood : now), "");

      // one picture per phase of the mission
      const cuts = PHASES.map(([banner]) => flagged(whole, banner));
      const debrief = flagged(whole, "DEBRIEF"), end = whole.left.length / whole.rate;
      const followed: string[] = [];
      let follows = true;
      PHASES.forEach(([banner, mood], i) => {
        const from = i === 0 ? 0 : cuts[i], to = cuts[i + 1] ?? (Number.isFinite(debrief) ? debrief : end);
        if (!Number.isFinite(cuts[i])) return;
        takes.push(excerpt(whole, from, to, `sortie-${mood === "hush" ? "frigate" : mood}`, `${banner}, as flown`));
        const playing = moodAt(cuts[i] + SETTLED); // a new mood waits for the next beat
        followed.push(`${banner} → ${playing}`);
        if (playing !== mood) follows = false;
      });
      if (Number.isFinite(debrief)) {
        takes.push(excerpt(whole, debrief, end, "sortie-debrief", "the debrief card"));
        const playing = moodAt(Math.min(end, debrief + SETTLED));
        followed.push(`DEBRIEF → ${playing}`);
        if (!playing.startsWith("debrief")) follows = false;
      }
      verdicts.push(verdict("the score follows the mission, phase by phase", follows && followed.length >= PHASES.length, followed.join(", ")));
      verdicts.push(verdict(
        "the frigate gets its own music: the held note as it brakes in, then its tune",
        moods.some(([, mood]) => mood === "arrival") && moods.some(([, mood]) => mood === "frigate"),
        moods.map(([at, mood]) => `${mood} @${at.toFixed(0)}s`).join(" → "),
      ));
      const all = measure(whole);
      verdicts.push(verdict(
        "with everything going at once the mix keeps its headroom",
        all.clipped === 0 && all.peak < 0.99,
        `peak ${(20 * Math.log10(all.peak)).toFixed(1)} dB, rms ${(20 * Math.log10(all.rms)).toFixed(1)} dB over ${end.toFixed(0)} s`,
      ));
      const unknown = [...raised].filter((kind) => !(kind in REEL));
      verdicts.push(verdict(
        "every kind of event the sortie raised is on the reel",
        unknown.length === 0,
        unknown.length ? `not on the reel (add them to REEL in bench/reel.ts): ${unknown.join(", ")}` : `${raised.size} kinds raised, all known`,
      ));
      const heard = Object.entries(whole.heard).sort((a, b) => b[1] - a[1]);
      const notes = [
        `the sortie, seed ${seed}: ${heard.reduce((n, [, count]) => n + count, 0)} sounds started — ${heard.slice(0, 12).map(([name, count]) => `${name} ×${count}`).join(", ")} …`,
        `  flags: ${whole.marks.map((m) => `${m.label} @${m.at.toFixed(1)}s`).join(", ")}`,
      ];
      return { takes, notes, verdicts };
    },
  };
}

export function reelJobs(bench: Bench, seed = 7): Job[] {
  return [
    {
      name: "reel", group: "reel",
      async run() {
        const lines: string[] = ["the cue sheet, event → sounds started:"];
        const take = await bench.perform(reel(bench, lines));
        return { takes: [take], notes: lines, verdicts: [] };
      },
    },
    sortieJob(bench, seed),
  ];
}
