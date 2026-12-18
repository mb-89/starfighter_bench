// ─────────────────────────────────────────────────────────────────────────────
// loops.ts — the continuous sounds on the bench: the engine, and the frigate.
//
// A loop has no beginning to listen to, so these scenes take it through its
// states and hold each one against what it is meant to tell the pilot:
//
//   engine    a drone on D that climbs a fifth under boost and sinks a major
//             third under the brake — the throttle as harmony — and never stops
//   frigate   the whole fight in half a minute: klaxon, arrival, turrets, one
//             turn of the core cycle (charge whine rising, the lance, the vent,
//             the shutters), the kill in slow motion, the hull going
//   escape    the fight nobody won: the drive winds up and its crack lands as
//             the ship vanishes
// ─────────────────────────────────────────────────────────────────────────────
import { band, decibels, envelope, loudness, measure, tone, type Take, type Verdict } from "./scope.ts";
import { flagged, once, sceneJob, verdict, type Bench, type Job, type Scene } from "./stage.ts";

const DRONE_HZ = 73.42; // D2 (loop-engine.ts)
const FIFTH = Math.pow(2, 7 / 12);
const MAJOR_THIRD_DOWN = Math.pow(2, -4 / 12);

const dB = (ratio: number) => `${decibels(ratio).toFixed(1)} dB`;
const near = (value: number, target: number, tolerance: number) => Math.abs(value - target) <= tolerance;

/** How high a sound sits between `lowHz` and `highHz`: the centre of its energy there, whichever partial happens to be strongest. */
function heightOf(take: Take, from: number, to: number, lowHz: number, highHz: number): number {
  let weighted = 0, all = 0;
  for (let hz = lowHz; hz < highHz; hz *= 1.06) {
    const level = band(take, from, to, hz, hz * 1.06);
    weighted += level * level * hz * 1.03;
    all += level * level;
  }
  return all > 0 ? weighted / all : 0;
}

/**
 * The sharpest onset in a stretch: the moment the level jumps the most within a few
 * milliseconds. Heard above 2 kHz, where a bass note's own swing cannot pass for a jump.
 */
function sharpest(take: Take, from: number, to: number): number {
  const hop = 0.002;
  const level = envelope(take, hop, from, to, 2000);
  let at = 3;
  for (let i = 3; i < level.length; i++) if (level[i] - level[i - 3] > level[at] - level[at - 3]) at = i;
  return from + at * hop;
}

function engine(bench: Bench): Scene {
  const { w, T } = bench.range();
  const roll = once(8.3);
  return {
    name: "loop-engine", group: "loop",
    about: "cruise, two seconds of boost, cruise, two seconds of brake, cruise, a barrel roll",
    seconds: 9.6, w, T, music: false,
    pilot: (_w, t) => ({ boost: t >= 1.5 && t < 3.5 ? 1 : 0, brake: t >= 5.5 && t < 7.5 ? 1 : 0, rollRight: roll(t) }),
    flags: { boostStart: "boost", boostEnd: "cruise", brakeStart: "brake", brakeEnd: "cruise", rollStart: "roll" },
    judge(take) {
      const found: Verdict[] = [];
      const cruise = tone(take, 0.5, 1.4, 60, 90).hz, boost = tone(take, 2.5, 3.4, 90, 130).hz, brake = tone(take, 6.5, 7.4, 48, 68).hz;
      found.push(verdict("at cruise it drones on D", near(cruise, DRONE_HZ, DRONE_HZ * 0.02), `${cruise.toFixed(1)} Hz (D2 is ${DRONE_HZ})`));
      found.push(verdict(
        "boost carries it up a fifth, the brake drops it a major third",
        near(boost / cruise, FIFTH, 0.03) && near(brake / cruise, MAJOR_THIRD_DOWN, 0.02),
        `boost ${boost.toFixed(1)} Hz (×${(boost / cruise).toFixed(3)}, a fifth is ${FIFTH.toFixed(3)}); brake ${brake.toFixed(1)} Hz (×${(brake / cruise).toFixed(3)}, a third down is ${MAJOR_THIRD_DOWN.toFixed(3)})`,
      ));
      const calm = measure(take, 0.5, 1.4), open = measure(take, 2.5, 3.4);
      const cruising = loudness(take, 0.5, 1.4), roaring = loudness(take, 2.5, 3.4), braking = loudness(take, 6.5, 7.4);
      found.push(verdict(
        "boost opens it up: a roar, louder and brighter",
        roaring > cruising * 2 && open.centroid > calm.centroid * 1.3,
        `${dB(roaring / cruising)} louder to the ear, centre ${calm.centroid.toFixed(0)} → ${open.centroid.toFixed(0)} Hz`,
      ));
      const retros = band(take, 6.5, 7.4, 2000, 3400), quiet = band(take, 0.5, 1.4, 2000, 3400);
      const choked = band(take, 6.5, 7.4, 20, 500), body = band(take, 0.5, 1.4, 20, 500);
      found.push(verdict(
        "the brake chokes it and lights the retros",
        retros > quiet * 3 && choked < body * 0.8,
        `the body drops ${dB(choked / body)}; 2–3.4 kHz, where the retros sputter, is ${dB(retros / quiet)} up`,
      ));
      const level = envelope(take, 0.05, 0.4);
      let least = Infinity;
      for (let i = 0; i < level.length; i++) least = Math.min(least, level[i]);
      found.push(verdict("it never stops", least > 0.004, `the quietest twentieth of a second is at ${dB(least)}`));
      found.push(verdict("a roll is heard going over", take.heard.roll === 1, `roll ×${take.heard.roll ?? 0}`));
      bench.levels.engine = cruising;
      bench.levels.boost = roaring;
      bench.levels.brake = braking;
      return found;
    },
  };
}

function frigate(bench: Bench): Scene {
  const { w, T } = bench.range({ engineVolume: 0 });
  const cues = { klaxon: once(0.3), arrive: once(3.3), turrets: once(9.0), core: once(19.2) };
  return {
    name: "loop-frigate", group: "loop",
    about: "the frigate, start to finish: klaxon, arrival, turrets, one turn of the core cycle, the kill in slow motion",
    seconds: 28, w, T, music: false,
    pilot: () => ({}),
    direct(t, stage) {
      w.ship.invuln = 1; // the pilot is a spectator here
      if (cues.klaxon(t)) {
        stage.events.push({ kind: "bossWarning" });
        stage.mark("klaxon");
      }
      if (cues.arrive(t)) bench.sim.spawnBoss(w, T);
      const boss = w.boss;
      if (boss && cues.turrets(t)) {
        for (const e of w.enemies) if (e.kind === "turret") e.alive = false;
        stage.mark("turrets down");
      }
      if (boss && cues.core(t)) {
        for (const e of w.enemies) if (e.id === boss.coreId) e.alive = false;
        stage.mark("core gone");
      }
    },
    flags: {
      bossArrive: "arrives", bossCharge: "charging", bossBeam: "LANCE", bossBeamEnd: "vent", bossDeath: "hull goes",
      bossPhase: (ev) => (ev.kind === "bossPhase" ? ev.state : ""),
    },
    judge(take) {
      const found: Verdict[] = [];
      const moments = ["klaxon", "frigateArrive", "lanceCharge", "lanceFire", "lanceEnd", "vent", "coreExposed", "shutterShut", "frigateBreakup", "frigateDeath"];
      const counts = moments.map((name) => `${name} ×${take.heard[name] ?? 0}`);
      found.push(verdict("every moment of the fight is told exactly once", moments.every((name) => take.heard[name] === 1), counts.join(", ")));
      const charge = flagged(take, "charging"), lance = flagged(take, "LANCE"), vent = flagged(take, "vent");
      // the whine is on the move, so it is caught in short stretches; above 250 Hz, clear of the reactor
      const whine = (share: number) => {
        const at = charge + share * (lance - charge);
        return heightOf(take, at - 0.04, at + 0.04, 250, 8000);
      };
      const early = whine(0.5), late = whine(0.95);
      const before = band(take, charge - 0.6, charge - 0.1, 250, 5000), rising = band(take, lance - 0.5, lance - 0.05, 250, 5000);
      found.push(verdict(
        "the charge is a whine that climbs: the telegraph you can hear",
        late > early * 2 && rising > before * 3 && near(lance - charge, T.bossBeamCharge, 0.05),
        `centred on ${early.toFixed(0)} Hz halfway, ${late.toFixed(0)} Hz as it fires; ${dB(rising / before)} over the sealed core above 250 Hz; ${(lance - charge).toFixed(2)} s of warning`,
      ));
      const sealed = loudness(take, charge - 1.5, charge - 0.2), cutting = loudness(take, lance + 0.1, vent - 0.1);
      found.push(verdict("the lance is the loudest thing the frigate does", cutting > sealed * 2, `${dB(cutting / sealed)} louder to the ear than the sealed core`));
      bench.levels.lance = cutting;
      bench.levels.charge = loudness(take, lance - 0.5, lance - 0.05);
      const reactor = band(take, charge - 1.5, charge - 0.2, 30, 120), nothing = band(take, 2.6, 3.2, 30, 120);
      found.push(verdict("its reactor throbs under the fight", reactor > nothing * 4 && reactor > 0.004, `30–120 Hz at ${dB(reactor)}`));
      const dying = flagged(take, "dying"), gone = flagged(take, "hull goes");
      const wall = T.killcamTime / T.killcamScale + (T.bossDeathTime - T.killcamTime);
      found.push(verdict(
        "the kill is stretched by the kill-cam",
        near(gone - dying, wall, 0.1),
        `${(gone - dying).toFixed(2)} s from the core going to the hull going (${T.bossDeathTime} sim-seconds, ${T.killcamTime} of them at ${T.killcamScale}×)`,
      ));
      return found;
    },
  };
}

function escape(bench: Bench): Scene {
  const { w, T } = bench.range({ engineVolume: 0 });
  const cues = { arrive: once(0.2), giveUp: once(0.6) };
  return {
    name: "loop-frigate-escape", group: "loop",
    about: "out of time: the frigate seals up, its drive winds up, and it is gone",
    seconds: 5.6, w, T, music: false,
    pilot: () => ({}),
    direct(t) {
      w.ship.invuln = 1;
      if (cues.arrive(t)) {
        bench.sim.spawnBoss(w, T);
        if (w.boss) w.boss.stateT = T.bossArriveTime; // skip the arrival…
        w.events.length = 0; // …and its bass drop, which would bury what this scene listens for
      }
      if (cues.giveUp(t) && w.boss) w.boss.fightT = T.bossTimeout;
    },
    flags: { bossEscape: "gone", bossPhase: (ev) => (ev.kind === "bossPhase" ? ev.state : "") },
    judge(take) {
      const gone = flagged(take, "gone"), leaving = flagged(take, "leaving");
      const crack = sharpest(take, leaving + 0.3, take.left.length / take.rate); // the wind-up swells; only the crack jumps
      const windUp = band(take, gone - 0.6, gone - 0.1, 300, 4000), idle = band(take, leaving - 0.3, leaving - 0.05, 300, 4000);
      return [verdict(
        "its drive winds up, and the crack lands as the ship vanishes",
        take.heard.frigateEscape === 1 && near(crack, gone, 0.03) && windUp > idle * 3 && near(gone - leaving, T.bossLeaveTime, 0.05),
        `the crack is at ${crack.toFixed(2)} s; it vanishes at ${gone.toFixed(2)} s, ${(gone - leaving).toFixed(2)} s after it gave up; the wind-up before it is ${dB(windUp / idle)} over the idle drive`,
      )];
    },
  };
}

export function loopJobs(bench: Bench): Job[] {
  return [sceneJob(bench, () => engine(bench)), sceneJob(bench, () => frigate(bench)), sceneJob(bench, () => escape(bench))];
}
