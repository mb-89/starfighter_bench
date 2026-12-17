// The README's promises about the three weapons, the flight model and the lock —
// stepped headlessly at the real 120 Hz. No browser, no renderer, no audio.
import { describe, it, expect } from "vitest";
import { emptyWorld, tuning, input, run, count, target, DT } from "./helpers.ts";

const T = tuning();

describe("flight", () => {
  it("moves with the stick, stays inside the box, banks into the turn", () => {
    const w = emptyWorld();
    run(w, T, 0.5, input({ moveX: 1 }));
    expect(w.ship.pos.x).toBeGreaterThan(4);
    expect(w.ship.roll).toBeLessThan(-0.3); // right wing down
    expect(w.ship.aim.x).toBeGreaterThan(0.2); // nose leads the turn
    run(w, T, 4, input({ moveX: 1 }));
    expect(w.ship.pos.x).toBeLessThanOrEqual(T.boxHalfWidth * (1 + T.edgeSoftness * 0.5) + 1e-6);
    run(w, T, 1.5);
    expect(Math.abs(w.ship.vel.x)).toBeLessThan(0.5); // damped to a stop
    expect(Math.abs(w.ship.aim.x)).toBeLessThan(0.01); // nose re-centred
    expect(w.ship.pos.x).toBeLessThanOrEqual(T.boxHalfWidth + 0.01); // eased back inside
  });

  it("stick up climbs (and invertY flips it)", () => {
    const w = emptyWorld();
    run(w, T, 0.4, input({ moveY: -1 }));
    expect(w.ship.pos.y).toBeGreaterThan(1);
    const w2 = emptyWorld();
    run(w2, tuning({ invertY: true }), 0.4, input({ moveY: -1 }));
    expect(w2.ship.pos.y).toBeLessThan(-1);
  });

  it("throttle ramps to boost and brake speed", () => {
    const w = emptyWorld();
    run(w, T, 1, input({ boost: 1 }));
    expect(w.speed).toBeCloseTo(T.boostSpeed, 3);
    run(w, T, 1.5);
    expect(w.speed).toBeCloseTo(T.cruiseSpeed, 3);
    run(w, T, 1, input({ brake: 1 }));
    expect(w.speed).toBeCloseTo(T.brakeSpeed, 3);
  });

  it("the thruster gauge runs dry, locks, and recovers", () => {
    const w = emptyWorld();
    const ev = run(w, T, T.energyDrainTime + 0.5, input({ boost: 1 }));
    expect(count(ev, "energyEmpty")).toBe(1);
    expect(w.ship.energyLocked).toBe(true);
    run(w, T, 0.8, input({ boost: 1 })); // still held: no thrust while locked
    expect(w.speed).toBeLessThan(T.boostSpeed - 5);
    run(w, T, T.energyRechargeTime + T.energyRechargeDelay + 0.2);
    expect(w.ship.energy).toBeCloseTo(1, 5);
    expect(w.ship.energyLocked).toBe(false);
  });

  it("barrel roll: one press, one full turn, ends level, deflect window open meanwhile", () => {
    const w = emptyWorld();
    const ev = run(w, T, 0.2, input({ rollLeft: true }));
    expect(count(ev, "rollStart")).toBe(1);
    expect(w.ship.rolling).toBe(true);
    expect(w.ship.roll).toBeGreaterThan(1); // left roll = positive spin
    const ev2 = run(w, T, T.rollDuration);
    expect(count(ev2, "rollEnd")).toBe(1);
    expect(w.ship.rolling).toBe(false);
    expect(Math.abs(w.ship.roll - w.ship.bank)).toBeLessThan(1e-9);
    expect(Math.abs(w.ship.roll - w.ship.prevRoll)).toBeLessThan(0.3); // interpolation stays continuous across the wrap
  });
});

describe("gatling", () => {
  it("spools up, reaches its fire rate, and overheats after ~heatUpTime of continuous fire", () => {
    const w = emptyWorld();
    const first = run(w, T, DT, input({ gatlingHeld: true }));
    expect(count(first, "gatlingFire")).toBe(1); // the first round leaves at once
    const ev = run(w, T, 2, input({ gatlingHeld: true }));
    const perSecond = count(ev, "gatlingFire") / 2;
    expect(perSecond).toBeGreaterThan(T.gatlingFireRate * 0.9);
    expect(perSecond).toBeLessThanOrEqual(T.gatlingFireRate + 0.5);
    const rest = run(w, T, T.heatUpTime - 2 - DT + 0.05, input({ gatlingHeld: true }));
    expect(count(rest, "overheat")).toBe(1);
    expect(w.weapons.overheated).toBe(true);
    expect(Math.abs(w.time - T.heatUpTime)).toBeLessThan(0.1);
  });

  it("an overheat hard-locks the gun until it has fully cooled", () => {
    const w = emptyWorld();
    run(w, T, T.heatUpTime + 0.1, input({ gatlingHeld: true }));
    expect(w.weapons.overheated).toBe(true);
    const locked = run(w, T, T.coolTime - 0.3, input({ gatlingHeld: true }));
    expect(count(locked, "gatlingFire")).toBe(0); // trigger held, nothing leaves
    expect(w.weapons.overheated).toBe(true);
    const ev = run(w, T, 0.5, input({ gatlingHeld: false }));
    expect(count(ev, "gatlingReady")).toBe(1);
    expect(w.weapons.overheated).toBe(false);
    expect(count(run(w, T, 0.2, input({ gatlingHeld: true })), "gatlingFire")).toBeGreaterThan(0);
  });

  it("kills what it is pointed at", () => {
    const w = emptyWorld();
    const e = target(w, 0, 0, 120, 2);
    const ev = run(w, T, 1, input({ gatlingHeld: true }));
    expect(e.alive).toBe(false);
    expect(count(ev, "kill")).toBe(1);
    expect(w.score).toBeGreaterThan(0);
    expect(w.mission.stats.shotsHit).toBeGreaterThanOrEqual(2);
  });
});

describe("artillery", () => {
  it("one shell, a casing ping a beat later, then a ~7 s reload", () => {
    const w = emptyWorld();
    const ev = run(w, T, T.artilleryEjectDelay + 0.05, input({ artilleryPressed: true }));
    expect(count(ev, "artyLaunch")).toBe(1);
    expect(count(ev, "shellEject")).toBe(1);
    const denied = run(w, T, 1, input({ artilleryPressed: true }));
    expect(count(denied, "artyLaunch")).toBe(0);
    expect(count(denied, "artyDenied")).toBe(1);
    const wait = run(w, T, T.artilleryReloadTime - 1 - T.artilleryEjectDelay);
    expect(count(wait, "artyReady")).toBe(1);
    expect(count(run(w, T, 0.1, input({ artilleryPressed: true })), "artyLaunch")).toBe(1);
  });

  it("splash damage takes a whole cluster", () => {
    const w = emptyWorld();
    const a = target(w, 0, 0, 150, 3);
    const b = target(w, 9, 4, 156, 3);
    const c = target(w, -10, -3, 146, 3);
    const far = target(w, 60, 0, 150, 3);
    const ev = run(w, T, 1.2, input({ artilleryPressed: true }));
    expect(count(ev, "artyImpact")).toBe(1);
    expect(a.alive || b.alive || c.alive).toBe(false);
    expect(far.alive).toBe(true);
  });

  it("airbursts at the end of its fuse when nothing is in the way", () => {
    const w = emptyWorld();
    const ev = run(w, T, T.artilleryShellLife + 0.1, input({ artilleryPressed: true }));
    expect(count(ev, "artyImpact")).toBe(1);
  });
});

describe("lock-on and rockets", () => {
  it("acquires a target inside the cone after lockAcquireTime, and not outside it", () => {
    const w = emptyWorld();
    const e = target(w, 6, 2, 160, 50);
    const ev = run(w, T, T.lockAcquireTime + 0.05);
    expect(w.lock.locked).toBe(true);
    expect(w.lock.targetId).toBe(e.id);
    expect(count(ev, "lockAcquired")).toBe(1);

    const w2 = emptyWorld();
    target(w2, 90, 0, 160, 50); // ~29° off the nose
    run(w2, T, 1);
    expect(w2.lock.targetId).toBe(null);
  });

  it("a rocket needs a lock, homes, splashes, and is scarce", () => {
    const w = emptyWorld();
    const none = run(w, T, 0.1, input({ rocketPressed: true }));
    expect(count(none, "rocketLaunch")).toBe(0);
    expect(count(none, "rocketDenied")).toBe(1);

    const e = target(w, 14, 6, 170, 4);
    run(w, T, T.lockAcquireTime + 0.05);
    const ev = run(w, T, 2.5, input({ rocketPressed: true }));
    expect(count(ev, "rocketLaunch")).toBe(1);
    expect(count(ev, "rocketImpact")).toBe(1);
    expect(e.alive).toBe(false);
    expect(w.weapons.rockets).toBe(T.rocketMax - 1);
  });

  it("holds two, and regenerates one every rocketRegenTime", () => {
    const w = emptyWorld();
    target(w, 0, 0, 200, 1e6, "gunship", 6);
    run(w, T, 0.5);
    run(w, T, 0.2, input({ rocketPressed: true }));
    run(w, T, 0.2, input({ rocketPressed: true }));
    expect(w.weapons.rockets).toBe(0);
    const empty = run(w, T, 0.1, input({ rocketPressed: true }));
    expect(count(empty, "rocketDenied")).toBe(1);
    const ev = run(w, T, T.rocketRegenTime);
    expect(count(ev, "rocketRegen")).toBe(1);
    expect(w.weapons.rockets).toBe(1);
  });
});

describe("determinism", () => {
  it("same seed + same inputs = the same world, bit for bit", () => {
    const fly = (i: number) => input({ moveX: Math.sin(i / 37), moveY: Math.cos(i / 53), gatlingHeld: i % 300 < 200, boost: i % 500 < 100 ? 1 : 0, artilleryPressed: i % 900 === 5 });
    const a = emptyWorld(99); a.mission.mode = "endless"; a.mission.complete = false;
    const b = emptyWorld(99); b.mission.mode = "endless"; b.mission.complete = false;
    run(a, T, 20, fly);
    run(b, T, 20, fly);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
