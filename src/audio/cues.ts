// ─────────────────────────────────────────────────────────────────────────────
// cues.ts — what happened → what you hear.
//
// The sim says WHAT (world.ts: GameEvent). This is the cue sheet that answers:
// which sound, where in the stereo field, how loud. It is one long switch on
// purpose: to find out what a moment sounds like, you look it up here.
//
// A few cues have no event of their own and are read off the world instead:
// the lock ticking faster as it closes, the shield alarm repeating (sparingly),
// the frigate's shutters, the pause. Those live in frame(), and sync() lets them
// catch up silently after a new world or a stretch of frames nobody heard.
//
// Nothing here ever plays late: an event is either answered on the frame it
// arrives, or (the caller's decision) not at all.
// ─────────────────────────────────────────────────────────────────────────────
import type { FrameView } from "../loop.ts";
import type { GameEvent, EnemyKind } from "../world.ts";
import type { Mixer } from "./mixer.ts";
import type { Voices, Shot } from "./voices.ts";
import type { Gatling } from "./loop-gatling.ts";
import type { SoundName } from "./sounds.ts";

/** How far the lock has to have closed for each tick: the gaps shrink, so the ticking quickens. */
const LOCK_TICKS = [0, 0.34, 0.6, 0.8, 0.94];
const KILL_STAGGER = 0.035; // seconds between the kills of one frame: a blast taking five drones is a ripple, not one click
const KILL_QUIETS_LOCK = 0.15; // seconds after a kill in which "lock lost" goes unsaid: the kill said it
const WARN_EVERY = 2.2; // sim-seconds between shield reminders…
const WARN_TIMES = 3; // …and how many you get before the alarm trusts you to have noticed
const ESCAPE_WINDUP = 1.15; // seconds of drive wind-up in the escape sound before its crack
const RANKS = "SABC";
const STING_WAIT = 0.1; // sim seconds a phase sting waits to hear whether a fanfare owns the moment
const FANFARE_ROOM = 0.4; // …and how long a fanfare (launch, klaxon, debrief) keeps the sting off the air

const KILL: Record<EnemyKind, SoundName | null> = {
  dart: "killSmall", striker: "killMedium", mine: "killMine", gunship: "killLarge", turret: "killMedium", core: "killLarge", hull: null,
};
const KILL_PITCH: Record<EnemyKind, number> = { dart: 1, striker: 1, mine: 1, gunship: 1, turret: 0.84, core: 0.7, hull: 1 };

export interface Cues {
  /** One sim event, on a frame that is being heard. */
  event(ev: GameEvent, view: FrameView): void;
  /** Once per heard frame, after its events. */
  frame(view: FrameView): void;
  /** Catch up with the world without a sound. */
  sync(view: FrameView): void;
  /** True between the frigate's warning and its arrival (the score goes quiet for it; the world does not record it). */
  readonly warned: boolean;
}

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

export function createCues(mixer: Mixer, voices: Voices, gatling: Gatling): Cues {
  const ctx = mixer.ctx;
  const shot: Shot = {};

  /** The scratch shot, blank: a sound inside the cockpit. */
  function inside(gain = 1, rate = 1): Shot {
    shot.x = shot.z = shot.pan = shot.panTo = shot.travel = shot.when = shot.variant = undefined;
    shot.gain = gain;
    shot.rate = rate;
    return shot;
  }
  /** The scratch shot, out in the world at (x, z). */
  function out(x: number, z: number, gain = 1, rate = 1): Shot {
    inside(gain, rate);
    shot.x = x;
    shot.z = z;
    return shot;
  }
  /** The scratch shot, sliding across the stereo field. */
  function sweep(from: number, to: number, seconds: number, gain = 1): Shot {
    inside(gain);
    shot.pan = from;
    shot.panTo = to;
    shot.travel = seconds;
    return shot;
  }

  let lockTicks = 0; // ticks sounded for the lock in progress
  let lastKill = -1; // audio time of the newest kill
  let killsThisFrame = 0;
  let warnsLeft = 0, warnAt = 0;
  let stingAt = -1; // sim time a waiting phase sting may sound (-1: none waiting)
  let fanfareAt = -1e9; // sim time of the newest fanfare
  let wasPaused = false;
  let shutter = 0; // the frigate's shutters, as last seen
  let escaping = false; // the escape wind-up has been started
  let warned = false;

  function watch(view: FrameView, aloud: boolean) {
    const { w, T } = view;
    const lock = w.lock, ship = w.ship, boss = w.boss;
    const paused = view.time.paused;
    const live = aloud && !paused; // the world's own cues: a stopped tape is followed, not played

    // the lock closing: tick, tick, tick-tick-tick
    if (lock.targetId === null || lock.locked) lockTicks = lock.locked ? LOCK_TICKS.length : 0;
    else {
      while (lockTicks < LOCK_TICKS.length && lock.progress >= LOCK_TICKS[lockTicks]) {
        if (live) voices.play("lockTick", inside(w.weapons.rockets > 0 ? 1 : 0.4, 1 + 0.07 * lockTicks));
        lockTicks++;
      }
    }

    // the shield: one alarm when it goes low (an event), then a few quiet reminders
    const low = ship.alive && ship.shield <= T.shieldMax * 0.3;
    if (!low) warnsLeft = 0;
    else if (warnsLeft > 0 && view.simTime >= warnAt) {
      if (live) voices.play("shieldWarn", inside());
      warnsLeft--;
      warnAt = view.simTime + WARN_EVERY;
    }

    // a phase sting that waited: it sounds only when no fanfare took the moment
    if (stingAt >= 0 && (view.simTime >= stingAt || view.simTime < stingAt - STING_WAIT)) {
      if (live && Math.abs(view.simTime - fanfareAt) > FANFARE_ROOM) voices.play("phaseSting", inside());
      stingAt = -1;
    }

    // pause and resume, on the interface bus: the one sound the stopped tape does not swallow
    if (paused !== wasPaused && aloud) {
      const s = inside();
      s.variant = paused ? 0 : 1; // falling for pause, rising for resume
      voices.play("pauseBlip", s);
    }
    wasPaused = paused;

    // the frigate's shutters: the moment the core can be hurt, and the moment it cannot
    if (boss) {
      const open = T.bossShutterOpen;
      if (live && boss.state === "core" && shutter < open && boss.shutter >= open) voices.play("coreExposed", inside());
      if (live && shutter > 0 && boss.shutter <= 0) voices.play("shutterShut", out(boss.pos.x, boss.pos.z));
      shutter = boss.shutter;
      // it is running: start the drive early, so its crack lands as the ship vanishes
      const leaving = boss.state === "leaving";
      if (leaving && !escaping && boss.stateT >= T.bossLeaveTime - ESCAPE_WINDUP) {
        if (live) voices.play("frigateEscape", out(boss.pos.x, boss.pos.z));
        escaping = true;
      }
      if (!leaving) escaping = false;
      warned = false;
    } else {
      shutter = 0;
      escaping = false;
    }
    if (w.mission.mode !== "sortie" && w.mission.mode !== "endless") warned = false;
    killsThisFrame = 0;
  }

  return {
    get warned() { return warned; },

    event(ev, view) {
      const w = view.w, ship = w.ship;
      switch (ev.kind) {
        // ── the gatling ──
        case "gatlingFire": gatling.shot(ev.heat); break;
        case "overheat": voices.play("overheat", inside()); break;
        case "gatlingReady": voices.play("gatlingReady", inside()); break;

        // ── the artillery: thud… ping ──
        case "artyLaunch": voices.play("artyLaunch", inside()); break;
        case "shellEject": {
          const side = clamp((ev.x - ship.pos.x) * 0.5, -0.5, 0.5);
          voices.play("ping", sweep(side, side * 1.7, 1.4)); // the casing tumbles away to the side it left by
          break;
        }
        case "artyImpact": voices.play("artyImpact", out(ev.x, ev.z)); break;
        case "artyReady": voices.play("artyReady", inside()); break;
        case "artyDenied": voices.play("artyDenied", inside()); break;

        // ── the rockets ──
        case "lockStart":
          lockTicks = 1;
          voices.play("lockTick", inside(w.weapons.rockets > 0 ? 1 : 0.4));
          break;
        case "lockAcquired": voices.play("lockAcquired", inside(w.weapons.rockets > 0 ? 1 : 0.4)); break;
        case "lockLost":
          if (ctx.currentTime - lastKill > KILL_QUIETS_LOCK) voices.play("lockLost", inside());
          break;
        case "rocketLaunch": voices.play("rocketLaunch", sweep(0.55 * ev.side, 0.12 * ev.side, 0.5)); break;
        case "rocketImpact": voices.play("rocketImpact", out(ev.x, ev.z)); break;
        case "rocketRegen": voices.play("rocketRegen", inside(1, Math.pow(2, (ev.rockets - 1) / 6))); break; // a whole tone up per rocket on the rail
        case "rocketDenied": voices.play(ev.reason === "empty" ? "deniedEmpty" : "deniedNoLock", inside()); break;

        // ── what your shots did ──
        case "hit":
          if (ev.armored) voices.play("ricochet", out(ev.x, ev.z, ev.by === "gatling" ? 1 : 1.4));
          else if (ev.by === "gatling" || ev.by === "deflect" || ev.by === "ram") voices.play("hitTick", out(ev.x, ev.z));
          break;
        case "kill": {
          const name = KILL[ev.enemy];
          if (!name) break;
          const s = out(ev.x, ev.z, 1, KILL_PITCH[ev.enemy]);
          s.when = ctx.currentTime + killsThisFrame * KILL_STAGGER;
          if (voices.play(name, s)) killsThisFrame++;
          lastKill = ctx.currentTime;
          break;
        }
        case "blast": voices.play("blast", out(ev.x, ev.z, clamp(ev.radius / 12, 0.5, 1.3))); break;
        case "asteroidHit": voices.play("rockHit", out(ev.x, ev.z)); break;
        case "asteroidBreak":
          voices.play("rockBreak", out(ev.x, ev.z, clamp(0.5 + ev.radius * 0.08, 0.5, 1.2), clamp(1.3 - ev.radius * 0.07, 0.7, 1.3)));
          break;

        // ── what is coming at you ──
        case "enemyFire": voices.play(ev.bolt === "orb" ? "orbThrum" : "boltZap", out(ev.x, ev.z)); break;
        case "nearMiss": {
          const side = ev.x < ship.pos.x ? -1 : 1;
          voices.play("nearMiss", sweep(0.3 * side, 0.95 * side, 0.16));
          break;
        }
        case "deflect": voices.play("deflect", out(ev.x, ev.z)); break;
        case "playerHit":
          voices.play("shieldHit", inside(clamp(0.5 + ev.damage / 40, 0.5, 1.2)));
          mixer.stun(clamp(ev.damage / 30, 0.2, 1));
          break;
        case "shieldLow":
          voices.play("shieldLow", inside());
          warnsLeft = WARN_TIMES;
          warnAt = view.simTime + WARN_EVERY;
          break;
        case "playerDeath": voices.play("playerDeath", inside()); break;
        case "playerRespawn": voices.play("respawn", inside()); break;

        // ── flying ──
        case "rollStart": voices.play("roll", sweep(-0.7 * ev.dir, 0.7 * ev.dir, 0.4)); break;
        case "boostStart": voices.play("boostKick", inside()); break;
        case "boostEnd": voices.play("boostOff", inside()); break;
        case "brakeStart": voices.play("retroBurst", inside()); break;
        case "energyEmpty": voices.play("energyEmpty", inside()); break;

        // ── the sortie ──
        case "sortieStart":
          voices.play("sortieStart", inside());
          fanfareAt = view.simTime;
          break;
        // a new phase gets its sting unless the launch, the klaxon or the debrief is already saying so
        case "phase": stingAt = view.simTime + STING_WAIT; break;
        case "hint": voices.play("hint", inside()); break;
        case "combo": {
          const s = inside();
          s.variant = clamp(Math.round(ev.mult) - 2, 0, 6); // ×2 … ×8: each step a rung higher
          voices.play("combo", s);
          break;
        }
        case "comboLost": voices.play("comboLost", inside()); break;
        case "sortieComplete": {
          const s = inside();
          s.variant = Math.max(0, RANKS.indexOf(ev.rank));
          voices.play("debrief", s);
          fanfareAt = view.simTime;
          break;
        }

        // ── the frigate ──
        case "bossWarning":
          voices.play("klaxon", inside());
          fanfareAt = view.simTime;
          warned = true;
          break;
        case "bossArrive": voices.play("frigateArrive", inside()); break;
        case "bossPhase":
          if (ev.state === "dying" && w.boss) voices.play("frigateBreakup", out(w.boss.pos.x, w.boss.pos.z));
          break;
        case "bossCharge":
          if (w.boss) voices.play("lanceCharge", out(w.boss.pos.x, w.boss.pos.z));
          break;
        case "bossBeam":
          if (w.boss) voices.play("lanceFire", out(w.boss.beamX, 30));
          break;
        case "bossBeamEnd":
          if (w.boss) {
            voices.play("lanceEnd", out(w.boss.beamX, 30));
            voices.play("vent", out(w.boss.pos.x, w.boss.pos.z));
          }
          break;
        case "bossDeath": voices.play("frigateDeath", out(ev.x, ev.z * 0.5)); break;

        default: break; // the rest (spawns, the ends of rolls and brakes, the escape) are told by the loops and the score
      }
    },

    frame(view) {
      watch(view, true);
    },

    sync(view) {
      watch(view, false);
      warnsLeft = 0;
    },
  };
}
