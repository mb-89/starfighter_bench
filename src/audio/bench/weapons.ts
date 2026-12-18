// ─────────────────────────────────────────────────────────────────────────────
// weapons.ts — the three weapons on the bench.
//
// Each scene is a pilot doing one thing on an empty range, and a list of what a
// listener must be able to tell with their eyes shut — written as measurements:
//
//   gatling    keeps time at the rate of fire — at 30, 60 and 144 frames a
//              second, in slow motion and at double speed: the rhythm is the
//              sim's, never the display's; strains as it heats; goes DEAD on
//              overheat; says when clear
//   artillery  one heavy thud, energy down low — and a beat later the casing
//              ping: one pure note, in key, ringing for seconds. Then the boom,
//              far off; a dry click while it reloads; the breech when it is ready
//   rockets    a lock that ticks faster as it closes and lands on a solid tone;
//              the whoosh from alternate wings; two ways of saying "no"
//
// The engine is switched off in these scenes (T.engineVolume 0) so the pictures
// show the weapon and nothing else.
// ─────────────────────────────────────────────────────────────────────────────
import type { Enemy } from "../../world.ts";
import { band, decibels, loudest, loudness, measure, pulse, spacing, strikes, tone, type Take, type Verdict } from "./scope.ts";
import { excerpt, flagged, once, sceneJob, verdict, type Bench, type Job, type Scene } from "./stage.ts";

const PING_HZ = 2349.32; // D7: the casing's note (sounds-weapons.ts)
const LOCK_HZ = 1174.66; // D6: the root of the lock tone
const WHOLE_TONE = Math.pow(2, 1 / 6);
const CRACK_ABOVE = 1500; // Hz: where a gatling round's crack and a lock tick live, clear of the motor
const LEAD = 0.05; // seconds before a strike at which weighing it begins: the analysis frames fade in, and the crack must not be in the fade
const STRIKE = 0.3; // seconds of a strike that are searched for its loudest moment

const ms = (seconds: number) => `${(seconds * 1000).toFixed(1)} ms`;
const dB = (ratio: number) => `${decibels(ratio).toFixed(1)} dB`;
const near = (value: number, target: number, tolerance: number) => Math.abs(value - target) <= tolerance;

/** The stereo balance of a stretch: −1 = all left, +1 = all right. */
function lean(take: Take, from: number, to: number): number {
  let left = 0, right = 0;
  for (let i = Math.round(from * take.rate); i < Math.min(take.left.length, Math.round(to * take.rate)); i++) {
    left += take.left[i] * take.left[i];
    right += take.right[i] * take.right[i];
  }
  return left + right > 0 ? (right - left) / (right + left) : 0;
}

// ── the gatling ─────────────────────────────────────────────────────────────
function gatling(bench: Bench): Scene {
  const { w, T } = bench.range({ engineVolume: 0 });
  const TRIGGER = 0.4, RELEASE = 7.2;
  const pulled = once(TRIGGER), released = once(RELEASE);
  let rounds = 0;
  return {
    name: "weapon-gatling", group: "weapon",
    about: "trigger held from cold until it overheats, kept down on the dead gun, then left to cool",
    seconds: 11.6, w, T, music: false,
    pilot: (_w, t) => ({ gatlingHeld: t >= TRIGGER && t < RELEASE }),
    direct(t, stage) {
      if (pulled(t)) stage.mark("trigger");
      if (released(t)) stage.mark("release");
    },
    settle(_t, stage) {
      for (const ev of stage.events) if (ev.kind === "gatlingFire") rounds++;
    },
    flags: { overheat: "overheat", gatlingReady: "clear" },
    judge(take) {
      const found: Verdict[] = [];
      const hot = flagged(take, "overheat");
      const interval = 1 / T.gatlingFireRate;
      // the rhythm is read where the gun is warm but not yet screaming: the strain would hide the cracks
      const from = TRIGGER + 0.6, to = TRIGGER + 3.0;
      const beats = spacing(strikes(take, from, to, CRACK_ABOVE, interval * 0.6));
      const rates: number[] = [];
      for (let hz = 3; hz <= 40; hz += 0.25) rates.push(hz);
      const lines = pulse(take, from, to, CRACK_ABOVE, rates);
      let beat = 0, rival = 0;
      rates.forEach((hz, i) => {
        if (Math.abs(hz - T.gatlingFireRate) <= 1.5 && lines[i] > lines[beat]) beat = i;
        if (hz <= T.gatlingFireRate * 0.8 && lines[i] > lines[rival]) rival = i;
      });
      found.push(verdict(
        `keeps time: ${T.gatlingFireRate} rounds a second`,
        near(beats.mean, interval, interval * 0.03) && near(rates[beat], T.gatlingFireRate, 0.5),
        `${beats.count + 1} cracks, ${ms(beats.mean)} apart on average (the sim fires every ${ms(interval)}); the level pulses at ${rates[beat]} Hz`,
      ));
      found.push(verdict(
        "a hand-built gun: no two gaps alike, yet never a stutter",
        beats.scatter > interval * 0.01 && beats.scatter < interval * 0.09 && lines[rival] < lines[beat] * 0.3,
        `gaps scatter by ${ms(beats.scatter)} (${((beats.scatter / interval) * 100).toFixed(1)} % of the interval); the strongest slower pulse is ${rates[rival]} Hz at ${((lines[rival] / lines[beat]) * 100).toFixed(0)} % of the firing rate's`,
      ));
      found.push(verdict(
        "every round the sim fires is heard",
        rounds > 0 && (take.heard.gatling ?? 0) >= rounds * 0.98,
        `${take.heard.gatling ?? 0} grains for ${rounds} rounds`,
      ));
      const first = strikes(take, TRIGGER, TRIGGER + 0.3, CRACK_ABOVE, interval * 0.6)[0] ?? Number.NaN;
      found.push(verdict("the first round leaves with the trigger", first - TRIGGER < 0.03, `${ms(first - TRIGGER)} after the trigger`));
      const cool = band(take, TRIGGER + 0.6, TRIGGER + 1.6, 3000, 8000), strained = band(take, hot - 1.0, hot - 0.1, 3000, 8000);
      found.push(verdict("heat strains it: the scream comes in as the gun runs hot", strained > cool * 1.4, `3–8 kHz is ${dB(strained / cool)} up in its last second`));
      const firing = measure(take, from, to).rms, dead = measure(take, hot + 1.2, RELEASE).rms;
      found.push(verdict(
        "overheat: one clank, then a dead gun that only clicks",
        take.heard.overheat === 1 && (take.heard.gatlingDry ?? 0) >= Math.floor((RELEASE - hot) / 0.24) - 1 && dead < firing * 0.4,
        `overheat ×${take.heard.overheat ?? 0}, dry clicks ×${take.heard.gatlingDry ?? 0}, level ${dB(dead / firing)} against firing`,
      ));
      found.push(verdict(
        "it ticks as it cools, and says so when it is clear",
        (take.heard.coolTick ?? 0) >= 6 && take.heard.gatlingReady === 1,
        `cooling ticks ×${take.heard.coolTick ?? 0}, clear ×${take.heard.gatlingReady ?? 0} at ${flagged(take, "clear").toFixed(2)} s`,
      ));
      bench.levels.gatling = loudness(take, from, to);
      return found;
    },
  };
}

/** The same gun, close up: one short burst, so the picture shows the single rounds. */
function gatlingBurst(bench: Bench): Scene {
  const { w, T } = bench.range({ engineVolume: 0 });
  const TRIGGER = 0.15, RELEASE = 1.0;
  const pulled = once(TRIGGER), released = once(RELEASE);
  let rounds = 0, lastRound = 0, spinDown = -1;
  return {
    name: "weapon-gatling-burst", group: "weapon",
    about: "one short burst, close up: the spool-up, the single rounds, the spin-down",
    seconds: 1.8, w, T, music: false,
    pilot: (_w, t) => ({ gatlingHeld: t >= TRIGGER && t < RELEASE }),
    direct(t, stage) {
      if (pulled(t)) stage.mark("trigger");
      if (released(t)) stage.mark("release");
    },
    settle(t, stage) {
      for (const ev of stage.events) {
        if (ev.kind !== "gatlingFire") continue;
        rounds++;
        lastRound = t;
      }
      if (spinDown < 0 && stage.played.gatlingTail) spinDown = t;
    },
    judge(take) {
      const interval = 1 / T.gatlingFireRate;
      const cracks = strikes(take, TRIGGER, RELEASE + 0.05, CRACK_ABOVE, interval * 0.6);
      const gaps = cracks.slice(1).map((at, i) => at - cracks[i]);
      const settled = gaps.slice(4);
      const steady = settled.reduce((sum, g) => sum + g, 0) / Math.max(1, settled.length);
      return [
        verdict(
          "it winds up: brr-r-rrt, the first gaps long, then the full rate",
          gaps.length >= 8 && gaps[0] > interval * 1.8 && gaps[1] > interval * 1.1 && near(steady, interval, interval * 0.06),
          `gaps ${gaps.slice(0, 5).map(ms).join(", ")} … then ${ms(steady)}`,
        ),
        verdict("every round the sim fires is heard", (take.heard.gatling ?? 0) === rounds, `${take.heard.gatling ?? 0} grains for ${rounds} rounds`),
        verdict(
          "letting go earns the spin-down, with no hole before it",
          take.heard.gatlingTail === 1 && spinDown - lastRound <= 2 * interval,
          `tail ×${take.heard.gatlingTail ?? 0}, called for ${ms(spinDown - lastRound)} after the last round was reported`,
        ),
      ];
    },
  };
}

/** The same gun under another display, or another speed of time: the rhythm has to be the sim's all the same. */
function gatlingAt(bench: Bench, label: string, about: string, fps: number, scale: number): Scene {
  const { w, T } = bench.range({ engineVolume: 0, heatUpTime: 600 });
  const TRIGGER = 0.2, seconds = 1.2 + 1.6 / scale;
  let rounds = 0;
  return {
    name: `weapon-gatling-${label}`, group: "weapon", about,
    seconds, w, T, music: false, fps,
    pilot: (_w, t) => ({ gatlingHeld: t >= TRIGGER }),
    direct(_t, stage) {
      stage.view.time.scale = scale;
    },
    settle(_t, stage) {
      for (const ev of stage.events) if (ev.kind === "gatlingFire") rounds++;
    },
    judge(take) {
      const interval = 1 / (T.gatlingFireRate * scale);
      const tape = Math.pow(scale, T.audioTapeDepth); // the cracks stretch and sink with the tape: listen at its speed
      const beats = spacing(strikes(take, TRIGGER + 0.5 / scale, seconds - 0.1, CRACK_ABOVE, interval * 0.6, tape));
      return [
        verdict(
          "the rhythm is the sim's",
          // (sped up, the cracks sit 19 ms apart and run into each other: there the detector's own
          // jitter and the frame grid show in the scatter, so only the mean is held to the tight limit)
          near(beats.mean, interval, interval * 0.03) && beats.scatter < interval * (scale > 1 ? 0.25 : 0.09),
          `${beats.count + 1} cracks, ${ms(beats.mean)} apart (the sim fires every ${ms(interval)} of wall clock), scattered by ${ms(beats.scatter)} (${((beats.scatter / interval) * 100).toFixed(1)} %)`,
        ),
        verdict("every round the sim fires is heard", rounds > 0 && (take.heard.gatling ?? 0) >= rounds * 0.98, `${take.heard.gatling ?? 0} grains for ${rounds} rounds`),
      ];
    },
  };
}

// ── the artillery ───────────────────────────────────────────────────────────
function artillery(bench: Bench): Scene {
  const { w, T } = bench.range({ engineVolume: 0 });
  const fire = once(0.4), again = once(3.2);
  return {
    name: "weapon-artillery", group: "weapon",
    about: "one shell: the thud, the casing ping, the far boom — a press while it reloads — the breech locking",
    seconds: 8.6, w, T, music: false,
    pilot: (_w, t) => ({ artilleryPressed: fire(t) || again(t) }),
    flags: { artyLaunch: "thud", shellEject: "ping", artyImpact: "boom", artyDenied: "denied", artyReady: "breech" },
    judge(take) {
      const found: Verdict[] = [];
      const thud = flagged(take, "thud"), ping = flagged(take, "ping"), boom = flagged(take, "boom");
      const launch = measure(take, thud - LEAD, thud + 0.25);
      found.push(verdict(
        "the thud is heavy: its energy sits down low",
        launch.low > 0.6 && launch.centroid < 500,
        `${(launch.low * 100).toFixed(0)} % of it under 250 Hz, centre ${launch.centroid.toFixed(0)} Hz, peak ${dB(launch.peak)}; to the ear its loudest moment is at ${dB(loudest(take, thud, thud + STRIKE))}`,
      ));
      found.push(verdict(
        "…then the ping, a beat later",
        near(ping - thud, T.artilleryEjectDelay, 0.02),
        `${ms(ping - thud)} after the thud (the casing ejects after ${ms(T.artilleryEjectDelay)})`,
      ));
      const note = tone(take, ping + 0.08, ping + 0.9, 1500, 4000);
      found.push(verdict(
        "the ping is one pure note, in key",
        near(note.hz, PING_HZ, PING_HZ * 0.006) && note.share > 0.7,
        `${note.hz.toFixed(1)} Hz (D7 is ${PING_HZ}), holding ${(note.share * 100).toFixed(0)} % of the energy between 1.5 and 4 kHz`,
      ));
      const struck = band(take, ping + 0.05, ping + 0.25, 2250, 2450), later = band(take, ping + 0.95, ping + 1.15, 2250, 2450);
      const before = band(take, thud - 0.3, thud - 0.05, 2250, 2450);
      found.push(verdict(
        "…and it rings on",
        later > struck * 0.04 && later > 0.0015 && later > before * 30,
        `a second later it is still at ${dB(later)}, ${dB(later / struck)} against its strike`,
      ));
      // a strike is weighed from just before it lands, so its crack counts in full
      const far = measure(take, boom - LEAD, boom + 0.5), farAir = band(take, boom - LEAD, boom + 0.5, 2000, 12000), closeAir = band(take, thud - LEAD, thud + 0.5, 2000, 12000);
      const heavy = loudest(take, thud, thud + STRIKE), distant = loudest(take, boom, boom + STRIKE);
      found.push(verdict(
        "the boom arrives when the shell does, heavy, and further off than the gun",
        near(boom - thud, T.artilleryShellLife, 0.03) && far.low > 0.5 && distant < heavy && farAir < closeAir * 0.5,
        `${(boom - thud).toFixed(2)} s after the launch, ${(far.low * 100).toFixed(0)} % under 250 Hz; against the launch it is ${dB(distant / heavy)} to the ear and ${dB(farAir / closeAir)} above 2 kHz, where distance takes the most`,
      ));
      found.push(verdict(
        "a press while it reloads is a dry click, not a shot",
        take.heard.artyDenied === 1 && take.heard.artyLaunch === 1,
        `denied ×${take.heard.artyDenied ?? 0}, launches ×${take.heard.artyLaunch ?? 0}`,
      ));
      found.push(verdict(
        "the breech locks when the next shell is up",
        take.heard.artyReady === 1 && near(flagged(take, "breech") - thud, T.artilleryReloadTime, 0.03),
        `${(flagged(take, "breech") - thud).toFixed(2)} s after the launch`,
      ));
      bench.levels.thud = heavy;
      bench.levels.ping = loudest(take, ping, ping + STRIKE);
      bench.levels.boom = distant;
      return found;
    },
  };
}

// ── the rockets ─────────────────────────────────────────────────────────────
function rockets(bench: Bench): Scene {
  const { w, T } = bench.range({ engineVolume: 0 });
  /** A practice target parked dead ahead: it neither moves nor shoots. */
  const target = (x: number): Enemy => {
    const e = bench.sim.spawnEnemy(w, "striker", x, 0, 110, T);
    e.brain = "static";
    return e;
  };
  const cues = { a: once(0.5), b: once(3.9), c: once(6.3), first: once(7.8), second: once(8.5), gone: once(9.1) };
  const press = [once(1.5), once(3.2), once(4.9), once(7.2)];
  let last: Enemy | null = null;
  return {
    name: "weapon-rockets", group: "weapon",
    about: "lock and launch, a press with no lock, a second launch, a press on an empty rack, two rockets back, the lock lost",
    seconds: 9.7, w, T, music: false,
    pilot: (_w, t) => ({ rocketPressed: press.some((p) => p(t)) }),
    direct(t, stage) {
      if (cues.a(t)) target(0);
      if (cues.b(t)) target(5);
      if (cues.c(t)) last = target(-4);
      if (cues.first(t) || cues.second(t)) w.weapons.rocketRegen = T.rocketRegenTime; // thirty seconds pass in a blink
      if (cues.gone(t) && last) {
        last.alive = false;
        stage.mark("target gone");
      }
    },
    flags: {
      lockStart: "seek", lockAcquired: "LOCK", rocketLaunch: "whoosh", rocketImpact: "hit",
      rocketDenied: (ev) => (ev.kind === "rocketDenied" ? ev.reason : ""), rocketRegen: "regen", lockLost: "lost",
    },
    judge(take) {
      const found: Verdict[] = [];
      const seek = flagged(take, "seek"), lock = flagged(take, "LOCK");
      const ticks = strikes(take, seek - 0.005, lock - 0.004, CRACK_ABOVE, 0.02);
      const gaps = ticks.slice(1).map((at, i) => at - ticks[i]);
      found.push(verdict(
        "the lock ticks faster as it closes",
        ticks.length === 5 && gaps.every((g, i) => i === 0 || g < gaps[i - 1] + 0.002) && gaps[3] < gaps[0] * 0.6 && take.heard.lockTick === 15,
        `${ticks.length} ticks, gaps ${gaps.map(ms).join(", ")}`,
      ));
      const solid = tone(take, lock, lock + 0.17, 1000, 1400);
      found.push(verdict(
        "…and lands on a solid tone",
        near(solid.hz, LOCK_HZ, LOCK_HZ * 0.01) && take.heard.lockAcquired === 3 && near(lock - seek, T.lockAcquireTime, 0.03),
        `${solid.hz.toFixed(0)} Hz (D6 is ${LOCK_HZ}), ${ms(lock - seek)} after the first tick`,
      ));
      const armed = measure(take, lock, lock + 0.2).peak, empty = measure(take, flagged(take, "LOCK", 2), flagged(take, "LOCK", 2) + 0.2).peak;
      found.push(verdict("a lock with nothing on the rail is told quietly", empty < armed * 0.6, `${dB(empty / armed)} against a lock with rockets`));
      const whoosh = [flagged(take, "whoosh", 0), flagged(take, "whoosh", 1)], hit = flagged(take, "hit");
      const sides = whoosh.map((at) => lean(take, at, at + 0.2));
      found.push(verdict(
        "the whoosh leaves from alternate wings, and the hit follows it home",
        take.heard.rocketLaunch === 2 && take.heard.rocketImpact === 2 && sides[0] * sides[1] < 0 && Math.abs(sides[0]) > 0.1 && hit - whoosh[0] > 0.2 && hit - whoosh[0] < 1.2,
        `balance ${sides.map((s) => s.toFixed(2)).join(" then ")} (−1 left … +1 right); the hit lands ${(hit - whoosh[0]).toFixed(2)} s after the launch`,
      ));
      found.push(verdict(
        "two ways of saying no: no lock, and nothing left",
        take.heard.deniedNoLock === 1 && take.heard.deniedEmpty === 1,
        `no-lock buzz ×${take.heard.deniedNoLock ?? 0} at ${flagged(take, "nolock").toFixed(2)} s, empty clunk ×${take.heard.deniedEmpty ?? 0} at ${flagged(take, "empty").toFixed(2)} s`,
      ));
      const chime = [0, 1].map((n) => tone(take, flagged(take, "regen", n) + 0.045, flagged(take, "regen", n) + 0.14, 1000, 1500).hz);
      found.push(verdict(
        "a rocket back on the rail chimes — a whole tone higher for the second",
        take.heard.rocketRegen === 2 && near(chime[1] / chime[0], WHOLE_TONE, 0.012),
        `${chime[0].toFixed(0)} Hz then ${chime[1].toFixed(0)} Hz: a ratio of ${(chime[1] / chime[0]).toFixed(3)} (a whole tone is ${WHOLE_TONE.toFixed(3)})`,
      ));
      found.push(verdict("losing a lock that was not a kill says so, once", take.heard.lockLost === 1, `lock-lost ×${take.heard.lockLost ?? 0}`));
      return found;
    },
  };
}

export function weaponJobs(bench: Bench): Job[] {
  const whole = sceneJob(bench, () => gatling(bench));
  return [
    {
      ...whole,
      // the long take, and the second around the overheat as a picture of its own
      async run() {
        const result = await whole.run();
        const take = result.takes[0], hot = flagged(take, "overheat");
        if (Number.isFinite(hot)) result.takes.push(excerpt(take, hot - 0.5, hot + 2.5, "weapon-gatling-overheat", "the last hot rounds, the clank, the steam, and the dry clicks of a dead gun"));
        return result;
      },
    },
    sceneJob(bench, () => gatlingBurst(bench)),
    sceneJob(bench, () => gatlingAt(bench, "30fps", "the gatling on a 30 Hz display: every frame brings a round, some bring two", 30, 1)),
    sceneJob(bench, () => gatlingAt(bench, "144fps", "the gatling on a 144 Hz display: most frames bring nothing", 144, 1)),
    sceneJob(bench, () => gatlingAt(bench, "slow", "the gatling at a quarter speed: the same gun, slower and lower", 60, 0.25)),
    sceneJob(bench, () => gatlingAt(bench, "fast", "the gatling at double speed", 60, 2)),
    sceneJob(bench, () => artillery(bench)),
    sceneJob(bench, () => rockets(bench)),
  ];
}
