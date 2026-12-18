// The frigate, held to its promises — stepped headlessly at the real 120 Hz.
//
// The fight is driven the way the brief asks: a scripted pilot on the stick, and
// direct damage calls where the test is not about gunnery. The pilot reads only
// what a player can see — the lance's telegraph, through lanceCut() — and its
// whole plan fits in three lines:
//   • do nothing until the aim locks (while it follows you there is nothing to dodge)
//   • rake / pillar: step off the committed line
//   • hound: run laps of the box and do not stop
// Standing still is the control: it must always be punished.
import { describe, it, expect } from "vitest";
import { emptyWorld, tuning, input, target, DT, HZ } from "./helpers.ts";
import { step } from "../src/systems/step.ts";
import { spawnBoss, updateBoss, lanceCut, type LanceCut } from "../src/systems/boss.ts";
import { hurtEnemy } from "../src/systems/damage.ts";
import { beginSortie } from "../src/systems/mission.ts";
import { findEnemy, type World, type Enemy, type GameEvent, type BossBeat, type BossSweep } from "../src/world.ts";
import { FRIGATE } from "../src/frigate-layout.ts";
import { HARDPOINTS } from "../src/hardpoints.ts";
import type { Tuning } from "../src/tuning.ts";
import type { Input } from "../src/input.ts";

// ── flying ──────────────────────────────────────────────────────────────────

type Pilot = (w: World, T: Tuning) => Input;
const idle: Pilot = () => input();

/** One 120 Hz step; its events move to `log`, the way the real loop drains them. */
function tick(w: World, T: Tuning, pilot: Pilot, log: GameEvent[]) {
  step(w, pilot(w, T), DT, T);
  for (const ev of w.events) log.push(ev);
  w.events.length = 0;
}

function flyFor(w: World, T: Tuning, pilot: Pilot, seconds: number, log: GameEvent[] = []): GameEvent[] {
  for (let i = Math.round(seconds * HZ); i > 0; i--) tick(w, T, pilot, log);
  return log;
}

function flyUntil(w: World, T: Tuning, pilot: Pilot, done: (w: World) => boolean, log: GameEvent[] = []): GameEvent[] {
  for (let i = 0; i < 120 * HZ; i++) {
    if (done(w)) return log;
    tick(w, T, pilot, log);
  }
  throw new Error("flyUntil: the moment never came");
}

/** A stick that flies toward (x, y). A real stick: never more than full deflection. */
function steer(w: World, x: number, y: number): Input {
  let mx = (x - w.ship.pos.x) / 2, my = (y - w.ship.pos.y) / 2;
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  return input({ moveX: mx, moveY: -my }); // stick up is negative
}

const line: LanceCut = { x0: 0, y0: 0, x1: 0, y1: 0 };

/** Rake / pillar: off the committed line, to the nearer side — or the other one if a wall is in the way. */
function stepOff(w: World, T: Tuning): Input {
  const s = w.ship.pos;
  const len = Math.hypot(line.x1 - line.x0, line.y1 - line.y0) || 1;
  const nx = -(line.y1 - line.y0) / len, ny = (line.x1 - line.x0) / len; // across the cut
  const off = (s.x - line.x0) * nx + (s.y - line.y0) * ny; // how far the ship is from the line, signed
  const clear = T.bossBeamRadius + T.shipRadius + 2.5;
  if (Math.abs(off) >= clear) return input();
  const fx = s.x - off * nx, fy = s.y - off * ny; // the point of the line the ship is nearest to
  const near = off >= 0 ? clear : -clear;
  // how far outside the box a step to that side would end
  const wall = (k: number) => Math.max(0, Math.abs(fx + k * nx) - (T.boxHalfWidth - 1), Math.abs(fy + k * ny) - (T.boxHalfHeight - 1));
  const k = wall(near) <= wall(-near) ? near : -near;
  return steer(w, fx + k * nx, fy + k * ny);
}

/** Hound: laps of the box, a few units inside its walls. */
function laps(w: World, T: Tuning): Input {
  const a = T.boxHalfWidth - 4, b = T.boxHalfHeight - 4;
  const ahead = Math.atan2(w.ship.pos.y / b, w.ship.pos.x / a) + 0.55; // a point further round the track
  const cx = Math.cos(ahead), cy = Math.sin(ahead);
  const square = 1 / Math.pow(cx ** 4 + cy ** 4, 0.25); // a rounded rectangle rather than an ellipse: use the corners
  return steer(w, cx * square * a, cy * square * b);
}

/** The pilot who reads the telegraph. `reaction`: seconds it sits on its hands after every lock. */
function dodger(reaction = 0): Pilot {
  let committedAt = -1;
  return (w, T) => {
    const b = w.boss;
    const threat = !!b && lanceCut(b, line) && (b.beamLocked || (b.sweep === "hound" && b.beamOn));
    if (!b || !threat) { committedAt = -1; return input(); }
    if (committedAt < 0) committedAt = w.time;
    if (w.time - committedAt < reaction) return input();
    return b.sweep === "hound" ? laps(w, T) : stepOff(w, T);
  };
}

// ── staging ─────────────────────────────────────────────────────────────────

const kinds = (log: GameEvent[], ...of: GameEvent["kind"][]) => log.filter((e) => of.includes(e.kind)).map((e) => (e.kind === "bossPhase" ? `bossPhase:${e.state}` : e.kind));
const beamHits = (log: GameEvent[]) => log.filter((e) => e.kind === "playerHit" && e.source === "beam").length;
const clone = (w: World): World => JSON.parse(JSON.stringify(w));
const parts = (w: World, of?: Enemy["kind"]) => w.enemies.filter((e) => e.parentId === w.boss!.id && (!of || e.kind === of));
const core = (w: World) => findEnemy(w, w.boss!.coreId)!;
const exposed = (w: World, T: Tuning) => w.boss!.state === "core" && w.boss!.shutter >= T.bossShutterOpen;
const reachOf = (T: Tuning) => T.bossBeamRadius + T.shipRadius;
const lanceGap = (w: World) => Math.hypot(w.ship.pos.x - w.boss!.beamX, w.ship.pos.y - w.boss!.beamY);

function place(w: World, x: number, y: number) {
  const s = w.ship;
  s.pos.x = s.prevPos.x = x;
  s.pos.y = s.prevPos.y = y;
  s.vel.x = s.vel.y = 0;
}

/** A frigate brought in and flown (stick neutral) to the tick its turrets go live. */
function atTurrets(seed: number, T: Tuning): World {
  const w = emptyWorld(seed);
  spawnBoss(w, T);
  flyUntil(w, T, idle, () => w.boss!.state === "turrets");
  return w;
}

/** … and with its turrets shot away at once: the first tick of the core phase. `cycle` picks the sweep that comes first. */
function atCore(seed: number, T: Tuning, cycle = 0): World {
  const w = atTurrets(seed, T);
  for (const t of parts(w, "turret")) hurtEnemy(w, t, 999, "gatling", T);
  flyUntil(w, T, idle, () => w.boss!.state === "core");
  w.boss!.cycle = cycle;
  w.events.length = 0;
  return w;
}

const T = tuning();
const COLD = tuning({ enemyFireRateScale: 0 }); // guns cold: the lance (and nothing else) is under test
const PATIENT = tuning({ enemyFireRateScale: 0, bossTimeout: 1e9 });

// ── arrival ─────────────────────────────────────────────────────────────────

describe("the frigate arrives", () => {
  it("is one hull carrying a core, four turrets and its plating — announced once", () => {
    const w = emptyWorld(3);
    spawnBoss(w, T);
    const boss = w.boss!;
    expect(w.events).toEqual([{ kind: "bossArrive" }]); // its parts are not contacts of their own
    expect(boss.state).toBe("arriving");

    const laid = [...FRIGATE.plates, ...FRIGATE.shutterPlates]; // the fixed plating, then the plates that ride the lids
    const mounted = parts(w);
    expect(mounted.length).toBe(1 + FRIGATE.turrets.length + laid.length);
    for (const e of mounted) {
      expect(e.brain).toBe("mount");
      expect(e.armored).toBe(true);
      expect(e.lockable).toBe(false);
      expect(e.pos).toEqual({ x: boss.pos.x + e.anchor.x, y: boss.pos.y + e.anchor.y, z: boss.pos.z + e.anchor.z });
    }
    const c = core(w);
    expect([c.kind, c.radius, c.hp, c.maxHp]).toEqual(["core", FRIGATE.coreRadius, T.bossCoreHp, T.bossCoreHp]);
    expect(c.anchor).toEqual(FRIGATE.core);
    expect(boss.turretIds.length).toBe(FRIGATE.turrets.length);
    boss.turretIds.forEach((id, i) => {
      const t = findEnemy(w, id)!;
      expect([t.kind, t.radius, t.hp]).toEqual(["turret", FRIGATE.turretRadius, T.bossTurretHp]);
      expect(t.anchor).toEqual(FRIGATE.turrets[i]);
    });
    const plating = parts(w, "hull");
    expect(plating.length).toBe(laid.length);
    plating.forEach((p, i) => {
      expect(p.radius).toBe(laid[i].r);
      expect(p.anchor).toEqual({ x: laid[i].x, y: laid[i].y, z: laid[i].z });
      expect(p.score).toBe(0);
    });

    spawnBoss(w, T); // the range only has the one
    expect(w.boss).toBe(boss);
    expect(parts(w).length).toBe(mounted.length);
    expect(w.events.length).toBe(1);
  });

  it("brakes in from its jump point, armoured and silent, and its parts ride with it", () => {
    const w = emptyWorld(3);
    spawnBoss(w, T);
    const boss = w.boss!;
    expect(boss.pos.z).toBeGreaterThanOrEqual(T.bossJumpZ);
    const log: GameEvent[] = [];
    let lastZ = Infinity, ticks = 0;
    while (boss.state === "arriving") {
      tick(w, T, idle, log);
      ticks++;
      expect(boss.pos.z).toBeLessThanOrEqual(lastZ); // always closing, never overshooting
      lastZ = boss.pos.z;
      for (const e of parts(w)) {
        expect(e.pos.z).toBe(boss.pos.z + e.anchor.z);
        expect(e.pos.x).toBe(boss.pos.x + e.anchor.x);
        if (boss.state === "arriving") expect(e.armored).toBe(true);
      }
    }
    expect(ticks * DT).toBeCloseTo(T.bossArriveTime, 1);
    expect(lastZ).toBe(T.bossHoldZ);
    expect(kinds(log, "bossPhase", "enemyFire")).toEqual(["bossPhase:turrets"]); // not a shot fired on the way in
    expect(boss.fightT).toBeLessThanOrEqual(DT); // the arrival is not on the clock
  });

  it("shots at the arriving hull only spark", () => {
    const w = emptyWorld(3);
    spawnBoss(w, T);
    flyFor(w, T, idle, 1);
    for (const e of parts(w)) {
      const hp = e.hp;
      expect(hurtEnemy(w, e, 50, "rocket", T)).toBe(false);
      expect(e.hp).toBe(hp);
    }
    expect(w.events.every((e) => e.kind === "hit" && e.armored)).toBe(true);
  });
});

// ── turrets ─────────────────────────────────────────────────────────────────

/** Split a run's turret fire into volleys: a quiet half-second ends one. */
function volleysOf(w: World, T2: Tuning, pilot: Pilot, seconds: number): { x: number; y: number }[][] {
  const out: { x: number; y: number }[][] = [];
  let quiet = Infinity;
  const log: GameEvent[] = [];
  for (let i = Math.round(seconds * HZ); i > 0; i--) {
    log.length = 0;
    tick(w, T2, pilot, log);
    quiet += DT;
    for (const ev of log) {
      if (ev.kind !== "enemyFire" || ev.enemy !== "turret") continue;
      if (quiet > 0.5) out.push([]);
      out[out.length - 1].push({ x: ev.x, y: ev.y });
      quiet = 0;
    }
  }
  if (quiet <= 0.5) out.pop(); // cut off in mid-volley
  return out;
}

describe("the turrets", () => {
  it("become the fight: they can be hurt and locked, the core and the plating cannot", () => {
    const w = atTurrets(4, T);
    for (const t of parts(w, "turret")) expect([t.armored, t.lockable]).toEqual([false, true]);
    for (const p of parts(w, "hull")) expect([p.armored, p.lockable]).toEqual([true, false]);
    expect([core(w).armored, core(w).lockable]).toEqual([true, false]);
  });

  it("fire in pairs — upper, lower, upper — never all four at once", () => {
    const w = atTurrets(4, T);
    const volleys = volleysOf(w, T, idle, 9);
    expect(volleys.length).toBeGreaterThanOrEqual(5);
    volleys.forEach((v, i) => {
      expect(v.length).toBe(2 * T.bossVolleyBurst);
      const upper = i % 2 === 0;
      for (const shot of v) expect(shot.y > 0).toBe(upper); // the upper pair sits above the rail, the lower pair below
      for (let k = 1; k < v.length; k++) expect(Math.sign(v[k].x)).toBe(-Math.sign(v[k - 1].x)); // port, starboard, port …
    });
  });

  it("the pair that is left takes every volley", () => {
    const w = atTurrets(4, T);
    const [upperLeft, upperRight] = w.boss!.turretIds;
    hurtEnemy(w, findEnemy(w, upperLeft)!, 999, "gatling", T);
    hurtEnemy(w, findEnemy(w, upperRight)!, 999, "gatling", T);
    const volleys = volleysOf(w, T, idle, 7);
    expect(volleys.length).toBeGreaterThanOrEqual(4);
    for (const v of volleys) {
      expect(v.length).toBe(2 * T.bossVolleyBurst);
      for (const shot of v) expect(shot.y).toBeLessThan(0);
    }
  });

  it("obey the global fire-rate dial: faster when it is turned up, cold at zero", () => {
    const usual = volleysOf(atTurrets(4, T), T, idle, 9).length;
    const hot = tuning({ enemyFireRateScale: 2 });
    expect(volleysOf(atTurrets(4, hot), hot, idle, 9).length).toBeGreaterThan(usual);
    expect(volleysOf(atTurrets(4, COLD), COLD, idle, 9).length).toBe(0);
  });

  it("punish a parked ship and miss one that keeps turning", () => {
    for (const seed of [1, 2, 3]) {
      const parked = flyFor(atTurrets(seed, T), T, idle, 8);
      expect(parked.filter((e) => e.kind === "playerHit").length).toBeGreaterThanOrEqual(3);
      let i = 0;
      const turning: Pilot = () => input({ moveX: Math.cos(i / 60), moveY: Math.sin(i++ / 60) });
      const flown = flyFor(atTurrets(seed, T), T, turning, 8);
      expect(flown.filter((e) => e.kind === "enemyFire").length).toBeGreaterThan(20);
      expect(flown.filter((e) => e.kind === "playerHit").length).toBe(0);
    }
  });

  it("hold their fire while the pilot is down", () => {
    const w = atTurrets(4, T);
    w.ship.alive = false;
    w.ship.respawnT = 3;
    expect(flyFor(w, T, idle, 2.5).filter((e) => e.kind === "enemyFire").length).toBe(0);
    expect(flyFor(w, T, idle, 3).filter((e) => e.kind === "enemyFire").length).toBeGreaterThan(0);
  });

  it("when the last one dies the core cycle begins", () => {
    const w = atTurrets(4, T);
    const log: GameEvent[] = [];
    const turrets = parts(w, "turret");
    turrets.forEach((t, i) => {
      flyFor(w, T, idle, 0.25, log);
      expect(hurtEnemy(w, t, T.bossTurretHp, "gatling", T)).toBe(true);
      log.push(...w.events.splice(0));
      expect(w.boss!.state).toBe("turrets"); // even after the last one: the hull notices on its next tick
    });
    tick(w, T, idle, log);
    expect(w.boss!.state).toBe("core");
    expect(w.boss!.beat).toBe("sealed");
    expect(kinds(log, "bossPhase")).toEqual(["bossPhase:core"]);
    expect(log.filter((e) => e.kind === "kill" && e.enemy === "turret").length).toBe(4);
    expect(w.score).toBeGreaterThanOrEqual(4 * T.turretScore);
  });
});

// ── the core cycle ──────────────────────────────────────────────────────────

describe("the core cycle", () => {
  it("runs sealed → charging → firing → venting → closing, and a new sweep every time round", () => {
    const w = atCore(5, PATIENT);
    const boss = w.boss!;
    const beats: { beat: BossBeat; seconds: number; cycle: number }[] = [{ beat: boss.beat, seconds: 0, cycle: boss.cycle }];
    const sweeps: BossSweep[] = [];
    const log: GameEvent[] = [];
    while (boss.cycle < 4) {
      const before = boss.beat;
      tick(w, PATIENT, idle, log);
      if (boss.beat !== before) {
        beats.push({ beat: boss.beat, seconds: 0, cycle: boss.cycle });
        if (boss.beat === "charging") sweeps.push(boss.sweep);
      }
      beats[beats.length - 1].seconds += DT;

      // the shutters and the lance belong to their beats
      if (boss.beat === "sealed") expect(boss.shutter).toBe(0);
      if (boss.beat === "firing" || boss.beat === "venting") expect(boss.shutter).toBeGreaterThan(0.99);
      expect(boss.beamOn).toBe(boss.beat === "firing");
      if (boss.beat === "firing") expect(boss.beamCharge).toBe(1);
      else if (boss.beat !== "charging") expect(boss.beamCharge).toBe(0);
    }
    const order: BossBeat[] = ["sealed", "charging", "firing", "venting", "closing"];
    const length = [PATIENT.bossSealedTime, PATIENT.bossBeamCharge, PATIENT.bossBeamTime, PATIENT.bossVentTime, PATIENT.bossShutterTime];
    beats.slice(0, 20).forEach((b, i) => {
      expect(b.beat).toBe(order[i % 5]);
      expect(b.cycle).toBe(Math.floor(i / 5)); // the cycle counts up exactly when the shutters have closed
      expect(Math.abs(b.seconds - length[i % 5])).toBeLessThan(0.03);
    });
    expect(sweeps).toEqual(["rake", "pillar", "hound", "rake"]);
    expect(kinds(log, "bossCharge", "bossBeam", "bossBeamEnd", "bossPhase")).toEqual(
      Array.from({ length: 4 }, () => ["bossCharge", "bossBeam", "bossBeamEnd"]).flat(),
    );
  });

  it("the core can be hurt exactly while the shutters are open — and only then be locked", () => {
    const w = atCore(5, PATIENT);
    const boss = w.boss!;
    const c = core(w);
    let sealedTicks = 0, openTicks = 0;
    while (boss.cycle < 2) {
      tick(w, PATIENT, idle, []);
      const open = boss.shutter >= PATIENT.bossShutterOpen;
      expect(c.armored).toBe(!open);
      expect(c.lockable).toBe(open);
      for (const p of parts(w, "hull")) expect(p.armored).toBe(true);
      if (open) openTicks++; else sealedTicks++;

      // a pin-prick every tenth of a second, whatever the shutters are doing
      if (w.tick % 12 !== 0) continue;
      const hp = c.hp;
      hurtEnemy(w, c, 0.25, "rocket", PATIENT);
      expect(c.hp).toBe(open ? hp - 0.25 : hp);
      const spark = w.events[w.events.length - 1];
      expect(spark.kind === "hit" && spark.armored).toBe(!open);
      w.events.length = 0;
    }
    expect(sealedTicks).toBeGreaterThan(HZ * 2);
    expect(openTicks).toBeGreaterThan(HZ * 5); // open from mid-charge to mid-close: the risk is the price of the window
  });

  it("the lock box only takes the core while it is exposed", () => {
    const w = atCore(5, tuning({ enemyFireRateScale: 0, beamDamage: 0 }));
    const boss = w.boss!;
    const T2 = tuning({ enemyFireRateScale: 0, beamDamage: 0 });
    place(w, boss.pos.x, boss.pos.y); // nose on the core from the first tick
    const log = flyUntil(w, T2, idle, () => boss.beat === "charging");
    expect(kinds(log, "lockStart", "lockAcquired")).toEqual([]);
    flyUntil(w, T2, idle, () => boss.beat === "venting", log);
    expect(log.some((e) => e.kind === "lockAcquired" && e.id === boss.coreId)).toBe(true);
    flyUntil(w, T2, idle, () => boss.beat === "sealed", log);
    expect(w.lock.targetId).toBe(null);
  });

  it("orb fans come while it is sealed — a flat bar, then an upright one — and have all landed before the lance locks", () => {
    const w = atCore(6, tuning({ bossTimeout: 1e9 }));
    const T2 = tuning({ bossTimeout: 1e9 });
    const boss = w.boss!;
    const fans: { x: number; y: number }[][] = [];
    let locks = 0, wasLocked = false;
    while (boss.cycle < 2) {
      const flying = w.bolts.length;
      tick(w, T2, idle, []);
      if (w.bolts.length > flying && boss.beat === "sealed") {
        // where each orb of the new fan will cross the ship's plane
        fans.push(w.bolts.slice(flying).map((o) => ({ x: o.pos.x - (o.vel.x * o.pos.z) / o.vel.z, y: o.pos.y - (o.vel.y * o.pos.z) / o.vel.z })));
      }
      if (boss.beamLocked && !wasLocked && boss.beat === "charging") {
        locks++;
        expect(w.bolts.filter((o) => o.kind === "orb" && o.pos.z > 0).length).toBe(0);
      }
      wasLocked = boss.beamLocked;
    }
    expect(locks).toBe(2);
    expect(fans.length).toBeGreaterThanOrEqual(4); // at least two per sealed beat
    fans.forEach((fan, i) => {
      expect(fan.length).toBe(T2.bossOrbCount);
      const wide = Math.max(...fan.map((o) => o.x)) - Math.min(...fan.map((o) => o.x));
      const tall = Math.max(...fan.map((o) => o.y)) - Math.min(...fan.map((o) => o.y));
      const span = (T2.bossOrbCount - 1) * T2.bossOrbSpread;
      if (i % 2 === 0) { expect(wide).toBeCloseTo(span, 3); expect(tall).toBeCloseTo(0, 3); }
      else { expect(tall).toBeCloseTo(span, 3); expect(wide).toBeCloseTo(0, 3); }
    });
  });
});

// ── the lance ───────────────────────────────────────────────────────────────

describe("the lance", () => {
  it("hurts only while it is lit, and only inside its radius", () => {
    const reach = reachOf(COLD);
    // The hound ignites on the spot it locked and burns it for a moment before it moves:
    // a fixed target to measure against. Park the ship a hair inside, then a hair outside.
    for (const [gap, burnt] of [[-0.05, true], [0.05, false]] as const) {
      const w = atCore(7, COLD, 2);
      const boss = w.boss!;
      place(w, 6, -3);
      const log = flyUntil(w, COLD, idle, () => boss.beamLocked);
      expect([boss.beamX, boss.beamY]).toEqual([6, -3]); // the telegraph sits on the ship …
      place(w, boss.beamX + reach + gap, boss.beamY);
      flyUntil(w, COLD, idle, () => boss.beat === "firing", log);
      expect(kinds(log, "playerHit")).toEqual(burnt ? ["playerHit"] : []); // … and costs nothing until the lance ignites
      expect(log[log.length - 1].kind === "playerHit").toBe(burnt); // on the very tick it does
      flyFor(w, COLD, idle, 0.2, log);
      expect(beamHits(log)).toBe(burnt ? 1 : 0);
      if (burnt) expect(w.ship.shield).toBe(COLD.shieldMax - COLD.beamDamage);
    }
  });

  it("every touch happens inside the beam, and nobody stands in the beam untouched", () => {
    const w = atCore(8, PATIENT);
    const boss = w.boss!;
    const reach = reachOf(PATIENT);
    const log: GameEvent[] = [];
    let touches = 0;
    while (boss.cycle < 3) {
      const open = w.ship.alive && w.ship.invuln <= DT; // no mercy frames left when the lance is evaluated
      log.length = 0;
      tick(w, PATIENT, idle, log);
      const touched = beamHits(log) > 0;
      const inside = boss.beamOn && lanceGap(w) <= reach;
      if (touched) { touches++; expect(inside).toBe(true); }
      if (inside && open && w.ship.alive) expect(touched).toBe(true);
      if (!boss.beamOn) expect(touched).toBe(false);
    }
    expect(touches).toBeGreaterThanOrEqual(3); // the parked pilot is found by every sweep
  });

  it("goes dark the moment the sweep is over", () => {
    const w = atCore(8, COLD, 2);
    const boss = w.boss!;
    const log = flyUntil(w, COLD, dodger(), () => boss.beat === "venting");
    expect(kinds(log, "bossCharge", "bossBeam", "bossBeamEnd")).toEqual(["bossCharge", "bossBeam", "bossBeamEnd"]);
    place(w, boss.beamX, boss.beamY); // sit exactly where it last burned
    w.ship.invuln = 0;
    expect(beamHits(flyFor(w, COLD, idle, 1))).toBe(0);
  });
});

// ── fairness: every sweep can be dodged by reading the telegraph ─────────────

const SWEEPS: BossSweep[] = ["rake", "pillar", "hound"];
const STARTS: [number, number][] = [];
for (const x of [-24, -12, 0, 12, 24]) for (const y of [-14, 0, 14]) STARTS.push([x, y]);

/** One staged sweep: the fight a tenth of a second before the lance takes aim. */
function beforeTheCharge(seed: number, sweep: BossSweep): World {
  const w = atCore(seed, PATIENT, SWEEPS.indexOf(sweep));
  flyUntil(w, PATIENT, idle, () => w.boss!.beatT >= PATIENT.bossSealedTime - 0.1);
  return w;
}

/** Fly one whole sweep from (x, y). Returns the lance touches and how close it came while lit. */
function flySweep(base: World, x: number, y: number, pilot: Pilot): { touches: number; closest: number; sweep: BossSweep; side: number } {
  const w = clone(base);
  const boss = w.boss!;
  place(w, x, y);
  const log: GameEvent[] = [];
  let closest = Infinity, side = 0;
  while (boss.beat !== "venting") {
    tick(w, PATIENT, pilot, log);
    if (boss.beat === "charging" && side === 0) side = Math.sign(boss.sweep === "pillar" ? boss.beamToY : boss.beamToX); // the edge it will ignite on
    if (boss.beamOn) closest = Math.min(closest, lanceGap(w));
  }
  return { touches: beamHits(log), closest, sweep: boss.sweep, side };
}

describe("every sweep can be read and dodged", () => {
  for (const sweep of SWEEPS) {
    it(`${sweep}: the scripted dodge is never touched, from anywhere in the box; standing still always is`, () => {
      const sides = new Set<number>();
      for (const seed of [1, 2, 6, 8]) {
        const base = beforeTheCharge(seed, sweep);
        for (const [x, y] of STARTS) {
          const flown = flySweep(base, x, y, dodger());
          expect(flown.sweep).toBe(sweep);
          expect(flown.touches, `${sweep} seed ${seed} from (${x}, ${y})`).toBe(0);
          expect(flown.closest).toBeGreaterThan(reachOf(PATIENT) + 0.5); // not by a whisker
          sides.add(flown.side);
          expect(flySweep(base, x, y, idle).touches, `parked at (${x}, ${y})`).toBeGreaterThanOrEqual(1);
        }
      }
      if (sweep !== "hound") expect(sides.size).toBe(2); // the first cut came from both edges across these seeds
    });

    it(`${sweep}: … even by a pilot who reacts a fifth of a second late`, () => {
      const base = beforeTheCharge(2, sweep);
      for (const [x, y] of STARTS) expect(flySweep(base, x, y, dodger(0.2)).touches, `from (${x}, ${y})`).toBe(0);
    });
  }

  it("the telegraph rides the ship while the aim hunts; locked, it draws back along the cut to come, to where the lance ignites", () => {
    const reach = reachOf(PATIENT);
    for (const [sweep, seed] of [["rake", 3], ["rake", 6], ["pillar", 3], ["pillar", 6]] as const) { // seed 3 cuts from one edge first, seed 6 from the other
      const w = beforeTheCharge(seed, sweep);
      const boss = w.boss!;
      place(w, -10, 5);
      // flat out across the box while the aim hunts, hands off the stick the moment it locks
      const pilot: Pilot = (w2) => (w2.boss!.beamLocked ? input() : input({ moveX: 1, moveY: 0.5 }));
      const log = flyUntil(w, PATIENT, pilot, () => boss.beat === "charging");
      const across = () => (sweep === "rake" ? boss.beamY : boss.beamX); // where the telegraph is across the cut …
      const along = () => (sweep === "rake" ? boss.beamX : boss.beamY); // … and along it

      // hunting: the ring is on the ship, wherever it flies
      let hunted = 0;
      while (!boss.beamLocked) {
        expect(lanceGap(w)).toBeLessThan(reach);
        hunted += DT;
        tick(w, PATIENT, pilot, log);
      }
      expect(hunted).toBeGreaterThan(0.5);

      // locked: it leaves the ship along the line the cut will take, and only ever moves away
      expect(lanceGap(w)).toBeLessThan(reach);
      lanceCut(boss, line);
      const committed = sweep === "rake" ? line.y0 : line.x0;
      const mark = along();
      let drawn = 0, before = mark;
      for (;;) {
        before = along();
        tick(w, PATIENT, pilot, log);
        if (boss.beat !== "charging") break;
        expect(across()).toBe(committed);
        expect(Math.abs(along() - mark)).toBeGreaterThanOrEqual(drawn);
        drawn = Math.abs(along() - mark);
      }

      // the lance ignites where the telegraph had drawn back to: beyond the edge of the box, out of everybody's reach
      expect(boss.beamOn).toBe(true);
      expect(across()).toBe(committed);
      expect(Math.abs(along() - before)).toBeLessThan(0.1);
      const edge = (sweep === "rake" ? PATIENT.boxHalfWidth : PATIENT.boxHalfHeight) * (1 + PATIENT.edgeSoftness * 0.5);
      expect(Math.abs(along()) - edge).toBeGreaterThan(reach);
      expect(beamHits(log)).toBe(0); // the telegraph itself costs nothing, ring on the ship or not

      // … and its first cut comes straight back along that line, through the mark
      const from = Math.sign(along() - mark);
      let through = false;
      for (;;) {
        tick(w, PATIENT, pilot, log);
        if (!boss.beamOn || boss.stroke !== 0) break;
        expect(across()).toBe(committed);
        if (Math.sign(along() - mark) === -from) through = true;
      }
      expect(through).toBe(true);
    }
  });

  it("a cut is committed to where the ship was when the aim locked, a readable beat before it arrives", () => {
    for (const sweep of ["rake", "pillar"] as const) {
      const w = beforeTheCharge(3, sweep);
      const boss = w.boss!;
      place(w, 9, -6);
      const T2 = PATIENT;
      const hardX = T2.boxHalfWidth * (1 + T2.edgeSoftness * 0.5), hardY = T2.boxHalfHeight * (1 + T2.edgeSoftness * 0.5);
      const reach = reachOf(T2);
      // can the lance touch anything inside the box right now?
      const inPlay = () => boss.beamOn && (sweep === "rake" ? Math.abs(boss.beamX) < hardX + reach : Math.abs(boss.beamY) < hardY + reach);
      let lockedAt = -1, cuts = 0, wasInPlay = false;
      const aim = { x: 0, y: 0 };
      const pilot = dodger();
      while (boss.beat !== "venting") {
        const wasLocked = boss.beamLocked;
        const shipX = w.ship.pos.x, shipY = w.ship.pos.y;
        tick(w, T2, pilot, []);
        if (boss.beat === "sealed") continue;
        if (boss.beamLocked && !wasLocked) {
          lockedAt = w.time;
          lanceCut(boss, line);
          aim.x = line.x0; aim.y = line.y0;
          // the committed line runs through the ship as it was at that instant
          if (sweep === "rake") expect(Math.abs(line.y0 - shipY)).toBeLessThan(1);
          else expect(Math.abs(line.x0 - shipX)).toBeLessThan(1);
        }
        if (boss.beamLocked) {
          lanceCut(boss, line); // … and it does not move again
          if (sweep === "rake") expect(line.y0).toBe(aim.y); else expect(line.x0).toBe(aim.x);
        }
        if (inPlay() && !wasInPlay) {
          cuts++;
          expect(boss.beamOn && boss.beamLocked).toBe(true);
          expect(w.time - lockedAt).toBeGreaterThan(0.45); // time enough to see it stop and move
        }
        if (boss.beamOn && boss.stroke % 2 === 1) expect(inPlay()).toBe(false); // parked between cuts: out of everybody's reach
        wasInPlay = inPlay();
      }
      expect(cuts).toBe(sweep === "rake" ? 2 : 3);
    }
  });

  it("the hound is slower than the ship", () => {
    const sprint = emptyWorld();
    flyFor(sprint, PATIENT, () => input({ moveX: 1 }), 0.6);
    const shipSpeed = sprint.ship.vel.x;

    const w = beforeTheCharge(3, "hound");
    const boss = w.boss!;
    place(w, -20, 10);
    let fastest = 0;
    const pilot = dodger();
    while (boss.beat !== "venting") {
      const x = boss.beamX, y = boss.beamY, lit = boss.beamOn;
      tick(w, PATIENT, pilot, []);
      if (lit && boss.beamOn) fastest = Math.max(fastest, Math.hypot(boss.beamX - x, boss.beamY - y) / DT);
    }
    expect(fastest).toBeGreaterThan(PATIENT.bossBeamChase * 0.9); // it does come after you
    expect(fastest).toBeLessThanOrEqual(PATIENT.bossBeamChase + 1e-6);
    expect(fastest).toBeLessThan(shipSpeed * 0.8);
  });
});

// ── the whole fight ─────────────────────────────────────────────────────────

/**
 * A complete fight: the dodger on the stick (turning circles whenever the lance
 * leaves it alone), one turret shot away every second, and a heavy hit on the core
 * every half second while it vents (an eighth of its hit points each, so the scripted
 * fight stays two lance cycles long however tough the core is tuned).
 */
function fight(seed: number, T2: Tuning, coreHit = T2.bossCoreHp / 8) {
  const w = emptyWorld(seed);
  const log: GameEvent[] = [];
  const dodge = dodger();
  const pilot: Pilot = (w2, T3) => {
    const stick = dodge(w2, T3);
    const b = w2.boss;
    const lanceBusy = !!b && b.state === "core" && (b.beat === "charging" || b.beat === "firing");
    return lanceBusy ? stick : input({ moveX: Math.cos(w2.time * 2), moveY: Math.sin(w2.time * 2) });
  };
  const sweeps: BossSweep[] = [];
  let fightT = 0, scoreBefore = 0, bonus = -1, slowmoAtDeath = -1;
  spawnBoss(w, T2);
  log.push(...w.events.splice(0));
  while (w.boss) {
    const boss = w.boss;
    const beat = boss.beat;
    fightT = boss.fightT;
    scoreBefore = w.score;
    tick(w, T2, pilot, log);
    if (!w.boss) { bonus = w.score - scoreBefore; break; }
    if (boss.state === "dying" && slowmoAtDeath < 0) slowmoAtDeath = w.slowmo;
    if (boss.beat === "charging" && beat !== "charging") sweeps.push(boss.sweep);
    if (boss.state === "turrets" && w.tick % HZ === 0) {
      const t = parts(w, "turret")[0];
      if (t) hurtEnemy(w, t, 999, "gatling", T2);
    }
    if (boss.state === "core" && boss.beat === "venting" && w.tick % (HZ / 2) === 0) hurtEnemy(w, core(w), coreHit, "rocket", T2);
    log.push(...w.events.splice(0));
  }
  return { w, log, sweeps, fightT, bonus, slowmoAtDeath };
}

describe("the whole fight", () => {
  it("plays out from arrival to destruction", () => {
    const { w, log, sweeps, fightT, bonus, slowmoAtDeath } = fight(21, T);
    expect(kinds(log, "bossArrive", "bossPhase", "bossCharge", "bossBeam", "bossBeamEnd", "bossDeath", "bossEscape")).toEqual([
      "bossArrive",
      "bossPhase:turrets",
      "bossPhase:core",
      "bossCharge", "bossBeam", "bossBeamEnd", // cycle 0: the rake
      "bossCharge", "bossBeam", "bossBeamEnd", // cycle 1: the pillar — it dies venting
      "bossPhase:dying",
      "bossDeath",
    ]);
    expect(sweeps).toEqual(["rake", "pillar"]);
    expect(beamHits(log)).toBe(0); // the pilot read both sweeps
    expect(log.filter((e) => e.kind === "playerDeath").length).toBe(0);

    expect(w.boss).toBe(null);
    expect(w.enemies.length).toBe(0); // every part went with it
    expect(w.mission.stats.bossKilled).toBe(true);
    expect(slowmoAtDeath).toBeCloseTo(T.killcamTime, 1); // the kill-cam starts with the dying

    // score: four turrets and the core through the usual kill chain, then the bonus for time left on the clock
    expect(log.filter((e) => e.kind === "kill").map((e) => e.kind === "kill" && e.enemy)).toEqual(["turret", "turret", "turret", "turret", "core"]);
    expect(bonus).toBe(Math.round((T.bossTimeout - fightT) * T.bossTimeScore));
    expect(bonus).toBeGreaterThan(0);
    const kills = log.reduce((sum, e) => sum + (e.kind === "kill" ? e.score : 0), 0);
    expect(w.score).toBe(kills + bonus);
  });

  it("dies in a ripple of harmless secondary explosions, then goes — once", () => {
    const w = atCore(9, COLD);
    const boss = w.boss!;
    flyUntil(w, COLD, dodger(), () => boss.beat === "firing" && boss.beatT > 0.3);
    const bystander = target(w, 0, 0, boss.pos.z - 12, 2); // a drone right under the bow
    place(w, 0, 0);
    hurtEnemy(w, core(w), 999, "artillery", COLD); // killed mid-sweep
    w.events.length = 0;

    const log: GameEvent[] = [];
    tick(w, COLD, idle, log);
    expect(kinds(log, "bossPhase", "bossBeamEnd")).toEqual(["bossPhase:dying", "bossBeamEnd"]); // the lance dies with the reactor
    expect(w.slowmo).toBeCloseTo(COLD.killcamTime, 1);
    expect(boss.beamOn).toBe(false);

    const blastTicks = new Set<number>();
    let ticks = 1;
    while (w.boss) {
      const before = log.length;
      tick(w, COLD, idle, log);
      ticks++;
      for (const ev of log.slice(before)) {
        if (ev.kind !== "blast") continue;
        expect(blastTicks.has(w.tick)).toBe(false); // staggered: never two at once
        blastTicks.add(w.tick);
        expect(Math.abs(ev.x - boss.pos.x)).toBeLessThanOrEqual(FRIGATE.halfWidth); // on the hull, not in empty space
        expect(ev.z).toBeGreaterThanOrEqual(boss.pos.z);
      }
      if (w.boss) for (const p of parts(w)) expect([p.armored, p.lockable]).toEqual([true, false]);
    }
    expect(ticks * DT).toBeCloseTo(COLD.bossDeathTime, 1);
    expect(blastTicks.size).toBeGreaterThanOrEqual(8);
    expect(kinds(log, "playerHit", "enemyFire", "hit", "kill")).toEqual([]); // nothing is fired, nothing is hurt
    expect(bystander.hp).toBe(2);
    expect(w.ship.shield).toBe(COLD.shieldMax);

    const last = log[log.length - 1];
    expect(last.kind).toBe("bossDeath");
    expect(kinds(log, "bossDeath").length).toBe(1);
    expect(w.boss).toBe(null);
    expect(w.enemies).toEqual([bystander]);

    flyFor(w, COLD, idle, 3, log); // … and that was the end of it
    expect(kinds(log, "bossDeath", "bossEscape", "bossPhase").length).toBe(2);
    updateBoss(w, DT, COLD);
    expect(w.events.length).toBe(0);
  });

  it("gives up after bossTimeout seconds of fight and pulls away: no kill, no score", () => {
    const w = emptyWorld(10);
    spawnBoss(w, T);
    const log: GameEvent[] = [];
    flyUntil(w, T, idle, () => w.boss!.state === "leaving", log);
    expect(w.time).toBeCloseTo(T.bossArriveTime + T.bossTimeout, 1); // the arrival was not on the clock
    const boss = w.boss!;
    const z = boss.pos.z;
    for (const p of parts(w)) expect([p.armored, p.lockable]).toEqual([true, false]); // sealed up: nothing left to shoot at
    const fired = log.filter((e) => e.kind === "enemyFire").length;

    flyUntil(w, T, idle, () => w.boss === null, log);
    expect(w.time).toBeCloseTo(T.bossArriveTime + T.bossTimeout + T.bossLeaveTime, 1);
    expect(boss.pos.z).toBeGreaterThan(z + 200); // gone back up the rail
    expect(log.filter((e) => e.kind === "enemyFire").length).toBe(fired); // it left without another shot
    expect(kinds(log, "bossPhase", "bossEscape", "bossDeath")).toEqual(["bossPhase:turrets", "bossPhase:leaving", "bossEscape"]);
    expect(w.enemies.length).toBe(0);
    expect(w.mission.stats.bossKilled).toBe(false);
    expect(w.score).toBe(0);
    expect(log.filter((e) => e.kind === "kill").length).toBe(0);
  });

  it("the timeout also ends the core phase — and quenches a lance in mid-sweep", () => {
    // sealed 2.2 + charge 1.6 puts the lance half a second into its sweep when a 4.3 s clock runs out
    const T2 = tuning({ enemyFireRateScale: 0, bossTimeout: T.bossSealedTime + T.bossBeamCharge + 0.5 });
    const w = atCore(10, T2);
    const log = flyUntil(w, T2, dodger(), () => w.boss === null);
    expect(kinds(log, "bossCharge", "bossBeam", "bossBeamEnd", "bossPhase", "bossEscape", "bossDeath")).toEqual([
      "bossCharge", "bossBeam", "bossPhase:leaving", "bossBeamEnd", "bossEscape",
    ]);
    expect(beamHits(log)).toBe(0);
  });

  it("a pilot going down mid-fight resets nothing", () => {
    const w = atTurrets(11, T);
    const boss = w.boss!;
    hurtEnemy(w, parts(w, "turret")[0], 999, "gatling", T);
    const log: GameEvent[] = [];
    let fightT = boss.fightT, turrets = 3, deaths = 0, respawns = 0;
    while (w.boss && boss.state === "turrets") {
      const before = log.length;
      tick(w, T, idle, log); // parked under the guns: it will be shot down
      for (const ev of log.slice(before)) {
        if (ev.kind === "playerDeath") deaths++;
        if (ev.kind === "playerRespawn") respawns++;
      }
      expect(boss.fightT).toBeGreaterThan(fightT); // the clock never stops, never rewinds
      fightT = boss.fightT;
      expect(parts(w, "turret").length).toBe(turrets); // what was shot away stays shot away
      if (respawns === 1 && turrets === 3) { hurtEnemy(w, parts(w, "turret")[0], 999, "gatling", T); turrets = 2; }
    }
    expect(deaths).toBeGreaterThanOrEqual(1);
    expect(respawns).toBeGreaterThanOrEqual(1);
    expect(boss.state).toBe("leaving"); // and the timeout came when it was due
    expect(fightT).toBeCloseTo(T.bossTimeout, 1);
  });

  it("same seed, same fight — and the world stays plain data throughout", () => {
    const a = fight(33, T), b = fight(33, T);
    expect(JSON.stringify(a.log)).toBe(JSON.stringify(b.log));
    expect(JSON.stringify(a.w)).toBe(JSON.stringify(b.w));
    expect(JSON.stringify(fight(34, T).log)).not.toBe(JSON.stringify(a.log));

    // a save state taken in mid-sweep plays on exactly like the original
    const w = atCore(33, T);
    flyUntil(w, T, idle, () => w.boss!.beat === "firing" && w.boss!.beatT > 0.4);
    const copy = clone(w);
    expect(JSON.stringify(flyFor(copy, T, idle, 6))).toBe(JSON.stringify(flyFor(w, T, idle, 6)));
    expect(JSON.stringify(copy)).toBe(JSON.stringify(w));
  });

  it("in a sortie the director brings it in once, and holds the debrief until it is gone", () => {
    const T2 = tuning({ sortiePace: 40 }); // the script at forty times the pace: straight to the finale
    const w = emptyWorld(12);
    beginSortie(w, T2, 12);
    const log: GameEvent[] = [];
    flyUntil(w, T2, idle, () => w.boss !== null, log);
    flyUntil(w, T2, idle, () => w.boss!.state === "turrets", log);
    for (const t of parts(w, "turret")) hurtEnemy(w, t, 999, "gatling", T2);
    flyUntil(w, T2, idle, () => exposed(w, T2), log);
    hurtEnemy(w, core(w), 999, "rocket", T2);
    flyUntil(w, T2, idle, () => w.mission.mode === "results", log);
    expect(kinds(log, "bossWarning", "bossArrive", "bossDeath", "bossEscape", "sortieComplete")).toEqual(["bossWarning", "bossArrive", "bossDeath", "sortieComplete"]);
    expect(w.mission.stats.bossKilled).toBe(true);
    expect(w.boss).toBe(null);
  });
});

// ── the plating does not swallow shots meant for the parts ───────────────────

/** Guns with no help and no scatter: a round goes exactly where the nose points. */
const STRAIGHT = tuning({ aimAssistStrength: 0, gatlingSpread: 0, enemyFireRateScale: 0, beamDamage: 0, bossTimeout: 1e9 });
/** … at a frigate that does not sway: a round can be put on a chosen spot of the bow. */
const STILL = tuning({ aimAssistStrength: 0, gatlingSpread: 0, enemyFireRateScale: 0, beamDamage: 0, bossTimeout: 1e9, bossSwayX: 0, bossSwayY: 0 });

/** Park the ship where its gatling points straight at the spot (x, y) of the bow, and hold the trigger. */
function gunAt(x: number, y: number): Pilot {
  return (w) => {
    place(w, w.boss!.pos.x + x - HARDPOINTS.gatling.x, w.boss!.pos.y + y - HARDPOINTS.gatling.y);
    return input({ gatlingHeld: true });
  };
}

describe("straight shots land on what they were aimed at", () => {
  it("gatling: each turret, from dead ahead of it", () => {
    for (let i = 0; i < FRIGATE.turrets.length; i++) {
      const w = atTurrets(13, STILL);
      const t = findEnemy(w, w.boss!.turretIds[i])!;
      place(w, t.pos.x, t.pos.y);
      const log = flyFor(w, STILL, () => input({ gatlingHeld: true }), 1.5);
      const landed = log.filter((e) => e.kind === "hit" || e.kind === "kill");
      const killedAt = landed.findIndex((e) => e.kind === "kill");
      expect(killedAt, `turret ${i}`).toBe(STILL.bossTurretHp - 1); // every round up to the kill went into the turret …
      for (const e of landed.slice(0, killedAt + 1)) expect(e.enemy).toBe("turret");
      const after = landed.slice(killedAt + 1); // … and the rest sparked off the stump it left, right where the head had been
      expect(after.length, `turret ${i}`).toBeGreaterThan(5);
      for (const e of after) {
        expect(e.kind === "hit" && e.enemy === "hull" && e.armored).toBe(true);
        expect(Math.abs(e.z - t.pos.z), `turret ${i}`).toBeLessThan(FRIGATE.turretRadius);
      }
    }
  });

  it("gatling: the core — sparks while it is sealed, damage while it is exposed, never the plating", () => {
    const w = atCore(13, STRAIGHT);
    const boss = w.boss!;
    const fire: Pilot = (w2) => { place(w2, boss.pos.x, boss.pos.y); return input({ gatlingHeld: true }); }; // dead ahead of the aperture, whatever the hull does
    const sealed = flyFor(w, STRAIGHT, fire, 1.5).filter((e) => e.kind === "hit");
    expect(sealed.length).toBeGreaterThan(20);
    expect(sealed.every((e) => e.kind === "hit" && e.enemy === "core" && e.armored)).toBe(true);
    expect(core(w).hp).toBe(STRAIGHT.bossCoreHp);

    flyUntil(w, STRAIGHT, idle, () => boss.beat === "venting" && w.projectiles.length === 0 && w.weapons.heat === 0);
    const open = flyFor(w, STRAIGHT, fire, 1.5).filter((e) => e.kind === "hit");
    expect(open.length).toBeGreaterThan(20);
    expect(open.every((e) => e.kind === "hit" && e.enemy === "core" && !e.armored)).toBe(true);
    expect(core(w).hp).toBe(STRAIGHT.bossCoreHp - open.length);
  });

  it("artillery: the shell's fuse trips on the part, and the part takes the punch", () => {
    // a turret: direct hit plus the blast is more than it has
    const w = atTurrets(14, STRAIGHT);
    const t = findEnemy(w, w.boss!.turretIds[2])!;
    place(w, t.pos.x, t.pos.y);
    const log = flyFor(w, STRAIGHT, (w2) => input({ artilleryPressed: w2.weapons.artilleryReload <= 0 }), 1.5);
    expect(kinds(log, "artyImpact").length).toBe(1);
    expect(log.some((e) => e.kind === "kill" && e.enemy === "turret" && e.by === "artillery")).toBe(true);

    // the exposed core: it must take the direct damage, which only goes to whatever tripped the fuse
    const w2 = atCore(14, STRAIGHT);
    const boss = w2.boss!;
    flyUntil(w2, STRAIGHT, idle, () => boss.beat === "venting");
    place(w2, boss.pos.x, boss.pos.y);
    const log2 = flyFor(w2, STRAIGHT, (w3) => input({ artilleryPressed: w3.weapons.artilleryReload <= 0 }), 1.5);
    expect(kinds(log2, "artyImpact").length).toBe(1);
    const lost = STRAIGHT.bossCoreHp - core(w2).hp;
    expect(lost).toBeGreaterThan(STRAIGHT.artilleryDirectDamage + STRAIGHT.artilleryAoeDamage * STRAIGHT.aoeFalloff);
    expect(lost).toBeLessThanOrEqual(STRAIGHT.artilleryDirectDamage + STRAIGHT.artilleryAoeDamage);
  });

  it("a rocket locked on the exposed core flies home", () => {
    const w = atCore(15, STRAIGHT);
    const boss = w.boss!;
    flyUntil(w, STRAIGHT, idle, () => boss.beat === "venting");
    place(w, boss.pos.x + 8, boss.pos.y - 5); // off to one side: the rocket has to steer
    const nose: Pilot = (w2, T2) => input({
      moveX: Math.atan2(boss.pos.x - w2.ship.pos.x, boss.pos.z) / T2.aimYawMax,
      moveY: -Math.atan2(boss.pos.y - w2.ship.pos.y, boss.pos.z) / T2.aimPitchMax,
      rocketPressed: w2.lock.locked && w2.projectiles.length === 0 && w2.weapons.rockets === T2.rocketMax,
    });
    const log = flyFor(w, STRAIGHT, nose, 2);
    expect(kinds(log, "rocketLaunch", "rocketImpact")).toEqual(["rocketLaunch", "rocketImpact"]);
    expect(log.some((e) => e.kind === "hit" && e.enemy === "core" && e.by === "rocket" && !e.armored)).toBe(true);
    expect(core(w).hp).toBeLessThan(STRAIGHT.bossCoreHp);
  });

  it("the lids of the eye are plating too: sealed they stop a round, open they have slid out of its way", () => {
    const w = atCore(13, STILL);
    const boss = w.boss!;
    // inside the aperture but beside the reactor's own sphere: only a lid can be in the way here
    const x = 5, y = 4.5;
    expect(Math.hypot(x, y)).toBeGreaterThan(FRIGATE.coreRadius + 1);
    const lids = parts(w, "hull").slice(FRIGATE.plates.length);
    expect(lids.length).toBe(FRIGATE.shutterPlates.length);

    const sealed = flyFor(w, STILL, gunAt(x, y), 1.5).filter((e) => e.kind === "hit");
    expect(sealed.length).toBeGreaterThan(20);
    for (const e of sealed) {
      expect(e.enemy === "hull" && e.armored).toBe(true);
      expect(Math.abs(e.z - boss.pos.z)).toBeLessThan(2); // on the lids, which close just behind the face of the keep
    }

    // they slide apart with the shutters, the upper lid's up and the lower lid's down …
    flyUntil(w, STILL, idle, () => boss.beat === "charging" && boss.shutter > 0.5 && w.projectiles.length === 0);
    lids.forEach((p, i) => {
      const at = FRIGATE.shutterPlates[i];
      expect(p.pos.y - boss.pos.y).toBeCloseTo(at.y + Math.sign(at.y) * boss.shutter * FRIGATE.shutterTravel, 9);
      expect([p.armored, p.lockable]).toEqual([true, false]);
    });

    // … and with the eye open the same rounds fly in past the reactor and strike the floor of its socket
    flyUntil(w, STILL, idle, () => boss.beat === "venting" && w.weapons.heat === 0);
    const open = flyFor(w, STILL, gunAt(x, y), 1.5).filter((e) => e.kind === "hit");
    expect(open.length).toBeGreaterThan(20);
    for (const e of open) {
      expect(e.enemy === "hull" && e.armored).toBe(true);
      expect(e.z - boss.pos.z).toBeGreaterThan(FRIGATE.core.z + 4);
    }
    expect(core(w).hp).toBe(STILL.bossCoreHp);

    // closed again, they are back where they started
    flyUntil(w, STILL, idle, () => boss.beat === "sealed");
    lids.forEach((p, i) => expect(p.pos.y - boss.pos.y).toBe(FRIGATE.shutterPlates[i].y));
  });

  it("rounds and shells that miss the parts burst on the plating you can see, not deep inside the hull", () => {
    // spots on the bow (frigate-layout x, y) and how deep the model's plating is there
    const spots: [string, number, number, number][] = [
      ["the brow of the keep", 0, 11, -2.2],
      ["its chin", -8, -11, -2.2],
      ["the cheek beside the eye", 10, 0, -2.2],
      ["a shoulder", 20, 0, 1.8],
      ["the horn under a turret", -18, -6, -1.7],
    ];
    for (const [name, x, y, depth] of spots) {
      const w = atTurrets(16, STILL);
      const boss = w.boss!;
      const gun = gunAt(x, y);
      const log = flyFor(w, STILL, (w2, T2) => ({ ...gun(w2, T2), artilleryPressed: w2.weapons.artilleryReload <= 0 }), 1.5);
      const sparks = log.filter((e) => e.kind === "hit").filter((e) => e.by === "gatling");
      expect(sparks.length, name).toBeGreaterThan(20);
      for (const e of sparks) {
        expect(e.enemy === "hull" && e.armored, name).toBe(true);
        expect(Math.abs(e.z - boss.pos.z - depth), name).toBeLessThan(2);
      }
      const burst = log.find((e) => e.kind === "artyImpact");
      expect(burst, name).toBeDefined();
      expect(burst!.z - boss.pos.z, name).toBeLessThan(depth + 1); // the shell goes off in front of the plating …
      expect(burst!.z - boss.pos.z, name).toBeGreaterThan(depth - 2 * STILL.artilleryFuseRadius); // … close in front of it
      expect(w.mission.stats.shotsHit, name).toBe(0); // sparks off armour are not hits on the scoreboard
    }
  });
});

// ── the plating is where the model is ────────────────────────────────────────
// frigate-layout.ts promises that what you see is what your shots collide with.
// The plates are spheres and the bow is not, so the promise is held to a
// tolerance — against the triangles of the model itself, looked at the way a
// round meets them: straight down the rail.

const TRACER = 0.7; // collision.ts: how fat a gatling round is
const GRID = { x0: -52, y0: -24, cols: 105, rows: 49 }; // one sample per world unit across the bow

/** Depth of the first hull surface under each grid point (Infinity: nothing there). Turret heads off, lids where `shutter` puts them. */
async function bowOfTheModel(shutter: number): Promise<Float32Array> {
  const { buildFrigate, PART } = await import("../src/render/models/frigate.ts");
  const hull = buildFrigate().hull;
  const at = hull.getAttribute("position").array as ArrayLike<number>; // triangle soup, model space: (x, y, −z of the layout)
  const part = hull.getAttribute("skinIndex").array as ArrayLike<number>;
  const lift = shutter * FRIGATE.shutterTravel;
  const depth = new Float32Array(GRID.cols * GRID.rows).fill(Infinity);
  for (let t = 0; t < at.length / 9; t++) {
    const p = part[t * 12];
    if (p >= PART.turret) continue;
    const up = p === PART.lidUp ? lift : p === PART.lidDown ? -lift : 0;
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => (k % 3 === 1 ? at[t * 9 + k] + up : k % 3 === 2 ? -at[t * 9 + k] : at[t * 9 + k]));
    if (Math.min(az, bz, cz) > 60) continue; // the neck and the stern, far behind the bow
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(det) < 1e-9) continue; // edge-on
    for (let j = Math.max(0, Math.ceil(Math.min(ay, by, cy) - GRID.y0)); j <= Math.min(GRID.rows - 1, Math.floor(Math.max(ay, by, cy) - GRID.y0)); j++) {
      for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - GRID.x0)); i <= Math.min(GRID.cols - 1, Math.floor(Math.max(ax, bx, cx) - GRID.x0)); i++) {
        const x = GRID.x0 + i, y = GRID.y0 + j;
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
        const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const d = u * az + v * bz + (1 - u - v) * cz;
        if (d < depth[j * GRID.cols + i]) depth[j * GRID.cols + i] = d;
      }
    }
  }
  return depth;
}

/** Where a straight gatling round at (x, y) meets a sphere of the layout, or Infinity. */
function frontOf(p: { x: number; y: number; z: number }, r: number, x: number, y: number): number {
  const d2 = (x - p.x) ** 2 + (y - p.y) ** 2, reach = r + TRACER;
  return d2 < reach * reach ? p.z - Math.sqrt(reach * reach - d2) : Infinity;
}

describe("the plating is where the model is", () => {
  for (const [state, shutter] of [["sealed", 0], ["bared", 1]] as const) {
    it(`eye ${state}: a round sparks on the hull it appears to strike, and never on plating in front of a part`, async () => {
      const depth = await bowOfTheModel(shutter);
      const lift = shutter * FRIGATE.shutterTravel;
      const plates = [...FRIGATE.plates, ...FRIGATE.shutterPlates.map((p) => ({ ...p, y: p.y + Math.sign(p.y) * lift }))];
      const targets = [...FRIGATE.turrets.map((t) => ({ at: t, r: FRIGATE.turretRadius })), ...(shutter ? [{ at: FRIGATE.core, r: FRIGATE.coreRadius }] : [])];
      let plated = 0, onIt = 0, stolen = 0, inClearAir = 0;
      for (let j = 3; j < GRID.rows - 3; j++) for (let i = 3; i < GRID.cols - 3; i++) {
        const x = GRID.x0 + i, y = GRID.y0 + j;
        const hullWithin = (n: number) => {
          let cells = 0;
          for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) if (depth[(j + dj) * GRID.cols + i + di] !== Infinity) cells++;
          return cells;
        };
        let spark = Infinity, target = Infinity;
        for (const p of plates) spark = Math.min(spark, frontOf(p, p.r, x, y));
        // a part owns the rounds aimed at its middle (one that grazes a turret's rim really does meet its pedestal first)
        for (const p of targets) if (Math.hypot(x - p.at.x, y - p.at.y) <= p.r * 0.85) target = Math.min(target, frontOf(p.at, p.r, x, y));
        if (target !== Infinity) { if (spark < target) stolen++; continue; }
        if (spark !== Infinity && hullWithin(3) === 0) inClearAir++; // an invisible wall
        const socket = Math.abs(x) <= 7.7 && Math.abs(y) <= 7.4 && depth[j * GRID.cols + i] > 0.3; // looking into the eye
        if (socket || hullWithin(1) < 9) continue; // … or at a mast, a blade, an edge: too thin to judge
        plated++;
        if (Math.abs(spark - depth[j * GRID.cols + i]) <= 3) onIt++;
      }
      const refit = "the plates in src/frigate-layout.ts no longer follow the bow of render/models/frigate.ts";
      expect(plated, refit).toBeGreaterThan(1000);
      expect(onIt / plated, refit).toBeGreaterThan(0.88);
      expect(inClearAir, refit).toBe(0);
      expect(stolen, "a plate stands in front of a turret or the open core").toBe(0);
    });
  }
});
