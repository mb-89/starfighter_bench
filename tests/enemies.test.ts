// The drone roster's promises, one kind at a time: what each drone is, how it
// flies and when it shoots — stepped headlessly at the real 120 Hz. The director
// is switched off here (the inert debrief mode of tests/helpers.ts), so every
// drone in these skies was put there by the test.
import { describe, it, expect } from "vitest";
import { emptyWorld, tuning, input, run, count, target, DT, HZ } from "./helpers.ts";
import type { World, EnemyKind, GameEvent, Vec2 } from "../src/world.ts";
import type { Tuning } from "../src/tuning.ts";
import type { Input } from "../src/input.ts";
import { step } from "../src/systems/step.ts";
import { laneAt } from "../src/systems/hazards.ts";
import {
  spawnEnemy, spawnFormation, spawnMineCluster, spawnStrikers, spawnGunship, recallHeavies,
  DART, STRIKER, GUNSHIP, ROLE, type Formation,
} from "../src/systems/enemies.ts";

const T = tuning();
/** The pilot is only here to be shot at: nothing can hurt the ship, so nobody ever stops firing at a wreck. */
const CALM = tuning({ boltDamage: 0, orbDamage: 0 });
const idle = input();
const SHAPES: Formation[] = ["vee", "line", "column", "pincer", "corkscrew", "thread"];

/** Step tick by tick, handing each tick's events to `each` (helpers.run only returns them at the end). */
function watch(w: World, tune: Tuning, seconds: number, each: (events: GameEvent[]) => void, fly: (w: World) => Input = () => idle) {
  const n = Math.round(seconds * HZ);
  for (let i = 0; i < n; i++) {
    step(w, fly(w), DT, tune);
    each(w.events);
    w.events.length = 0;
  }
}

/** Where a bolt will cross the ship's plane, from where it left the muzzle. */
function landing(b: World["bolts"][number]): Vec2 {
  const t = b.prev.z / -b.vel.z;
  return { x: b.prev.x + b.vel.x * t, y: b.prev.y + b.vel.y * t };
}

/** Split a list of times into bursts wherever more than `gap` seconds pass. */
function bursts(times: number[], gap: number): number[][] {
  const out: number[][] = [];
  for (const t of times) {
    const last = out[out.length - 1];
    if (last && t - last[last.length - 1] <= gap) last.push(t);
    else out.push([t]);
  }
  return out;
}

describe("the roster", () => {
  it("every kind leaves spawnEnemy with its tuning and its role", () => {
    const w = emptyWorld();
    const make = (kind: EnemyKind) => spawnEnemy(w, kind, 3, -2, 200, T);
    const dart = make("dart"), striker = make("striker"), mine = make("mine"), gunship = make("gunship");
    const turret = make("turret"), core = make("core"), hull = make("hull");
    const all = [dart, striker, mine, gunship, turret, core, hull];

    expect([dart, striker, mine, gunship, turret, core].map((e) => e.hp))
      .toEqual([T.dartHp, T.strikerHp, T.mineHp, T.gunshipHp, T.bossTurretHp, T.bossCoreHp]);
    expect(all.map((e) => e.score))
      .toEqual([T.dartScore, T.strikerScore, T.mineScore, T.gunshipScore, T.turretScore, T.coreScore, 0]);
    for (const e of all) {
      expect(e.maxHp).toBe(e.hp);
      expect(e.alive).toBe(true);
      expect(e.pos).toEqual({ x: 3, y: -2, z: 200 }); // exactly where it was put
      expect(e.radius).toBeGreaterThan(1);
    }
    // the lock box is kept for real threats; the gatling and the artillery deal with the rest
    expect(all.filter((e) => e.lockable).map((e) => e.kind)).toEqual(["striker", "gunship", "turret", "core"]);
    expect(all.filter((e) => e.armored).map((e) => e.kind)).toEqual(["core", "hull"]);
    expect([turret.brain, core.brain, hull.brain]).toEqual(["mount", "mount", "mount"]);
    expect(count(w.events, "enemySpawn")).toBe(all.length);
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
  });

  it("armour plate shrugs off everything and is worth nothing", () => {
    const w = emptyWorld();
    const hull = spawnEnemy(w, "hull", 0, 0, 120, T);
    const ev = run(w, T, 1.5, input({ gatlingHeld: true, artilleryPressed: true }));
    expect(hull.alive).toBe(true);
    expect(hull.hp).toBe(hull.maxHp);
    expect(ev.some((e) => e.kind === "hit" && e.armored)).toBe(true); // shots spark off it
    expect(count(ev, "kill")).toBe(0);
    expect(w.score).toBe(0);
  });

  it("frigate parts and practice targets are never flown or fired from here: only age, hit flash and fuse tick", () => {
    const w = emptyWorld();
    const turret = spawnEnemy(w, "turret", 30, 5, 150, T); // brain "mount": boss.ts drives it
    const dummy = target(w, -30, 0, 150, 5, "striker", 3.2); // brain "static"
    dummy.fireCd = 0; // a real striker would open fire at once
    turret.hitFlash = dummy.hitFlash = 0.1;
    const ev = run(w, T, 2);
    for (const e of [turret, dummy]) {
      expect(e.pos.z).toBe(150);
      expect(e.vel).toEqual({ x: 0, y: 0, z: 0 });
      expect(e.age).toBeCloseTo(2, 6);
      expect(e.hitFlash).toBe(0);
    }
    expect(count(ev, "enemyFire")).toBe(0);

    // a lit fuse on anything runs down and goes off as a blast
    dummy.fuse = 0.25;
    expect(count(run(w, T, 0.2), "kill")).toBe(0);
    const boom = run(w, T, 0.1);
    expect(dummy.alive).toBe(false);
    expect(boom.some((e) => e.kind === "kill" && e.by === "blast")).toBe(true);
  });
});

describe("darts", () => {
  for (const shape of ["vee", "line"] as Formation[]) {
    it(`a ${shape} holds together: every drone keeps its place while the formation weaves and closes`, () => {
      const w = emptyWorld();
      spawnFormation(w, shape, 5, 4, 2, T.enemySpawnZ, T, 0.37);
      const darts = w.enemies.slice();
      expect(darts.length).toBe(5);
      const start = darts.map((e) => ({ ...e.pos }));
      let swayed = 0;
      watch(w, T, 1.5, () => { swayed = Math.max(swayed, Math.abs(darts[0].pos.x - start[0].x)); });
      for (let i = 1; i < darts.length; i++) {
        expect(darts[i].pos.x - darts[0].pos.x).toBeCloseTo(start[i].x - start[0].x, 9);
        expect(darts[i].pos.y - darts[0].pos.y).toBeCloseTo(start[i].y - start[0].y, 9);
        expect(darts[i].pos.z - darts[0].pos.z).toBeCloseTo(start[i].z - start[0].z, 9);
      }
      expect(swayed).toBeGreaterThan(2); // …as a unit
      expect(start[0].z - darts[0].pos.z).toBeCloseTo((w.speed + T.dartSpeed) * 1.5, 6); // dartSpeed on top of the scroll
      for (const e of darts) expect(e.state).toBe(DART.formed);
    });
  }

  it("a vee leads with its point; a line flies abreast, dartSpacing apart", () => {
    const w = emptyWorld();
    spawnFormation(w, "vee", 5, 0, 0, 300, T, 0.2);
    const vee = w.enemies.slice();
    for (const wing of vee.slice(1)) expect(wing.pos.z).toBeGreaterThan(vee[0].pos.z);
    expect(vee[1].pos.x - vee[0].pos.x).toBeCloseTo(-(vee[2].pos.x - vee[0].pos.x), 9); // wingmen mirror each other

    const w2 = emptyWorld();
    spawnFormation(w2, "line", 5, 0, 0, 300, T, 0.2);
    const xs = w2.enemies.map((e) => e.pos.x).sort((a, b) => a - b);
    for (const e of w2.enemies) expect(e.pos.z).toBe(300);
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(T.dartSpacing);
      expect(xs[i] - xs[i - 1]).toBeLessThan(T.dartSpacing * 1.5);
    }
  });

  it("a column flies nose to tail, the weave running down it like a whip", () => {
    const w = emptyWorld();
    spawnFormation(w, "column", 6, 0, 0, 300, T, 0.5);
    const darts = w.enemies.slice();
    const gap = darts[1].pos.z - darts[0].pos.z;
    expect(gap).toBeGreaterThan(T.dartSpacing);
    let bend = 0;
    watch(w, T, 2, () => {
      for (let i = 1; i < darts.length; i++) expect(darts[i].pos.z - darts[i - 1].pos.z).toBeCloseTo(gap, 9);
      bend = Math.max(bend, Math.abs(darts[5].pos.x - darts[0].pos.x));
    });
    expect(bend).toBeGreaterThan(T.enemyDriftAmp * 0.5); // head and tail are at different points of the weave
  });

  it("a pincer starts far out on both flanks and closes to bracket the nose", () => {
    const w = emptyWorld();
    spawnFormation(w, "pincer", 6, 0, 0, 300, T, 0.1);
    const left = w.enemies.filter((e) => e.pos.x < 0), right = w.enemies.filter((e) => e.pos.x > 0);
    expect([left.length, right.length]).toEqual([3, 3]);
    for (const e of w.enemies) expect(Math.abs(e.pos.x)).toBeGreaterThan(T.boxHalfWidth);
    run(w, T, 2.2);
    for (const e of left) expect(e.pos.x).toBeLessThan(0);
    for (const e of right) expect(e.pos.x).toBeGreaterThan(0);
    expect(Math.min(...w.enemies.map((e) => Math.abs(e.pos.x)))).toBeLessThan(T.dartSpacing * 1.5);
    expect(Math.max(...w.enemies.map((e) => Math.abs(e.pos.x)))).toBeLessThan(T.boxHalfWidth);
  });

  it("a corkscrew turns about its axis as one evenly spaced helix", () => {
    const w = emptyWorld();
    const axis = { x: 3, y: -1 };
    spawnFormation(w, "corkscrew", 6, axis.x, axis.y, 400, T, 0.2); // far enough out for a full turn before it breaks
    const darts = w.enemies.slice();
    const quadrants = darts.map(() => new Set<number>());
    const reach = darts.map(() => 0);
    watch(w, T, 3, () => {
      let cx = 0, cy = 0;
      darts.forEach((e, i) => {
        cx += e.pos.x / darts.length;
        cy += e.pos.y / darts.length;
        quadrants[i].add((e.pos.x > axis.x ? 1 : 0) + (e.pos.y > axis.y ? 2 : 0));
        reach[i] = Math.max(reach[i], Math.hypot(e.pos.x - axis.x, e.pos.y - axis.y));
      });
      expect(Math.hypot(cx - axis.x, cy - axis.y)).toBeLessThan(1e-9); // evenly spaced around the axis, always
    });
    for (const q of quadrants) expect(q.size).toBe(4); // each drone goes all the way round
    for (const r of reach) expect(r).toBeCloseTo(reach[0], 3); // on the same circle
    expect(reach[0]).toBeGreaterThan(T.dartSpacing);
  });

  it("a thread flies single file down the safe lane of the debris field", () => {
    const w = emptyWorld(77);
    spawnFormation(w, "thread", 5, 0, 0, 300, T, 0.6);
    const lane = { x: 0, y: 0 };
    let checked = 0;
    watch(w, T, 2.5, () => {
      for (const e of w.enemies) {
        if (e.state !== DART.formed) continue;
        laneAt(w, T, e.pos.z, lane);
        expect(Math.hypot(e.pos.x - lane.x, e.pos.y - lane.y)).toBeLessThan(T.fieldLaneRadius * 0.5);
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(1000);
  });

  it("splits around the ship instead of ramming it, passes, and is gone with no score", () => {
    for (const shape of SHAPES) {
      for (let k = 0; k < 8; k++) {
        const w = emptyWorld(100 + k);
        spawnFormation(w, shape, 6, 0, 0, 200, T, k / 8); // straight down the ship's throat
        let hits = 0, kills = 0, broke = false;
        watch(w, T, 3.6, (ev) => {
          hits += count(ev, "playerHit");
          kills += count(ev, "kill");
          broke ||= w.enemies.some((e) => e.state === DART.breaking);
        });
        expect(hits, `${shape} ${k}`).toBe(0);
        expect(kills).toBe(0);
        expect(broke, `${shape} ${k}`).toBe(true);
        expect(w.enemies.length, `${shape} ${k}`).toBe(0);
        expect(w.score).toBe(0);
      }
    }
  });

  it("a diver leaves the formation at dartDiveZ and comes for the ship: sit still and it rams, step aside late and it misses", () => {
    const sortie = (fly: (w: World) => Input) => {
      const w = emptyWorld();
      spawnFormation(w, "line", 3, 6, 3, 240, T, 0.3, 0, 1);
      const diver = w.enemies.find((e) => e.burst === ROLE.diver)!;
      let diveZ = -1, rams = 0;
      watch(w, T, 3.2, (ev) => {
        if (diveZ < 0 && diver.state === DART.diving) diveZ = diver.pos.z;
        for (const e of ev) if (e.kind === "playerHit" && e.source === "ram") rams++;
      }, fly);
      return { diveZ, rams, others: w.enemies.length };
    };

    const still = sortie(() => idle);
    expect(still.diveZ).toBeLessThanOrEqual(T.dartDiveZ);
    expect(still.diveZ).toBeGreaterThan(T.dartDiveZ - 2);
    expect(still.rams).toBe(1);
    expect(still.others).toBe(0); // its wingmen flew on and left

    const sidestep = sortie((w) => (w.enemies.some((e) => e.state === DART.diving && e.pos.z < 50) ? input({ moveX: -1 }) : idle));
    expect(sidestep.diveZ).toBeGreaterThan(0);
    expect(sidestep.rams).toBe(0);
  });

  it("a late-sortie shooter looses exactly one bolt, from mid range", () => {
    const w = emptyWorld();
    spawnFormation(w, "vee", 5, 3, 2, T.enemySpawnZ, CALM, 0.6, 2, 0);
    expect(w.enemies.filter((e) => e.burst === ROLE.shooter).length).toBe(2);
    const shots: Extract<GameEvent, { kind: "enemyFire" }>[] = [];
    watch(w, CALM, 4.5, (ev) => { for (const e of ev) if (e.kind === "enemyFire") shots.push(e); });
    expect(shots.length).toBe(2);
    for (const s of shots) {
      expect(s.enemy).toBe("dart");
      expect(s.bolt).toBe("bolt");
      expect(s.z).toBeLessThanOrEqual(T.dartFireZ);
      expect(s.z).toBeGreaterThan(T.enemyFireMinZ);
    }
  });
});

describe("strikers", () => {
  const PATIENT = tuning({ boltDamage: 0, strikerShiftEvery: 60, strikerStay: 60 }); // one station, for as long as the test needs

  it("slides in from a flank, parks off the nose near strikerHoldZ, and strafes strikerStrafe either way", () => {
    const w = emptyWorld();
    spawnStrikers(w, 1, PATIENT, 0.2);
    const s = w.enemies[0];
    expect(Math.abs(s.pos.x)).toBeGreaterThan(T.boxHalfWidth);
    expect(s.pos.z).toBeGreaterThanOrEqual(T.enemySpawnZ);
    expect(s.state).toBe(STRIKER.arriving);

    run(w, PATIENT, 5);
    expect(s.state).toBe(STRIKER.holding);
    expect(Math.abs(s.pos.z - T.strikerHoldZ)).toBeLessThan(12);
    expect(Math.abs(s.pos.x)).toBeLessThan(T.boxHalfWidth);
    expect(Math.abs(s.pos.y)).toBeLessThan(T.boxHalfHeight);

    let lo = Infinity, hi = -Infinity;
    watch(w, PATIENT, (Math.PI * 2) / T.strikerStrafeFreq, () => { lo = Math.min(lo, s.pos.x); hi = Math.max(hi, s.pos.x); });
    expect((hi - lo) / 2).toBeGreaterThan(T.strikerStrafe * 0.9);
    expect((hi - lo) / 2).toBeLessThan(T.strikerStrafe * 1.1);
  });

  it("fires aimed bursts of exactly strikerBurst bolts, strikerFireEvery apart", () => {
    const w = emptyWorld();
    spawnStrikers(w, 1, PATIENT, 0.2);
    const times: number[] = [];
    watch(w, PATIENT, 14, (ev) => {
      for (const e of ev) {
        if (e.kind !== "enemyFire") continue;
        expect(e.enemy).toBe("striker");
        expect(w.enemies[0].state).toBe(STRIKER.holding); // never on the way in
        times.push(w.time);
      }
    });
    const volleys = bursts(times, 0.5);
    expect(volleys.length).toBeGreaterThanOrEqual(4);
    for (const v of volleys) {
      expect(v.length).toBe(T.strikerBurst);
      for (let i = 1; i < v.length; i++) expect(v[i] - v[i - 1]).toBeCloseTo(T.strikerBurstGap, 1);
    }
    for (let i = 1; i < volleys.length; i++) {
      const quiet = volleys[i][0] - volleys[i - 1][T.strikerBurst - 1];
      expect(quiet).toBeGreaterThan(T.strikerFireEvery * 0.85);
      expect(quiet).toBeLessThan(T.strikerFireEvery * 1.15);
    }
  });

  it("leads the ship by strikerLead: every bolt is aimed at where a pilot holding course will be", () => {
    const w = emptyWorld();
    spawnStrikers(w, 2, PATIENT, 0.8);
    let seen = w.nextId - 1, checked = 0;
    watch(w, PATIENT, 12, () => {
      for (const b of w.bolts) {
        if (b.id <= seen) continue;
        const eta = b.prev.z / T.boltSpeed;
        const at = landing(b);
        expect(at.x).toBeCloseTo(w.ship.pos.x + w.ship.vel.x * eta * T.strikerLead, 6);
        expect(at.y).toBeCloseTo(w.ship.pos.y + w.ship.vel.y * eta * T.strikerLead, 6);
        checked++;
      }
      seen = w.nextId - 1;
    }, (w) => input({ moveX: Math.sin(w.time * 1.3), moveY: Math.cos(w.time * 0.9) }));
    expect(checked).toBeGreaterThan(12);

    // and it lands: a pilot who sits still is hit
    const w2 = emptyWorld();
    spawnStrikers(w2, 1, T, 0.2);
    const ev = run(w2, T, 7);
    expect(ev.some((e) => e.kind === "playerHit" && e.source === "bolt")).toBe(true);
  });

  it("repositions across the nose every strikerShiftEvery", () => {
    const w = emptyWorld();
    spawnStrikers(w, 1, CALM, 0.2);
    const s = w.enemies[0];
    run(w, CALM, 3);
    expect(s.state).toBe(STRIKER.holding);
    const side = Math.sign(s.anchor.x);
    let shifted = false;
    watch(w, CALM, T.strikerShiftEvery + 1.5, () => { shifted ||= s.state === STRIKER.shifting; });
    expect(shifted).toBe(true);
    expect(Math.sign(s.anchor.x)).toBe(-side);
    run(w, CALM, 3);
    expect(s.state).toBe(STRIKER.holding);
    expect(Math.sign(s.pos.x)).toBe(-side);
  });

  it("peels away unpaid if it is ignored for strikerStay", () => {
    const w = emptyWorld();
    spawnStrikers(w, 2, CALM, 0.7);
    const ev = run(w, CALM, T.strikerStay + 12);
    expect(w.enemies.length).toBe(0);
    expect(count(ev, "kill")).toBe(0);
    expect(w.score).toBe(0);
  });

  it("one rocket is one striker", () => {
    const w = emptyWorld();
    spawnStrikers(w, 1, CALM, 0.2);
    run(w, CALM, 3.5);
    expect(w.lock.locked).toBe(true);
    const ev = run(w, CALM, 2, input({ rocketPressed: true }));
    expect(ev.some((e) => e.kind === "kill" && e.enemy === "striker" && e.by === "rocket")).toBe(true);
    expect(w.score).toBe(T.strikerScore);
  });

  it("recallHeavies sends strikers and gunships home at once, guns cold", () => {
    const w = emptyWorld();
    spawnStrikers(w, 2, CALM, 0.3);
    spawnGunship(w, CALM, 0.3);
    run(w, CALM, 6);
    recallHeavies(w);
    for (const e of w.enemies) expect(e.state).toBe(e.kind === "striker" ? STRIKER.leaving : GUNSHIP.leaving);
    const ev = run(w, CALM, 0.5);
    // cold where a pilot can see it: no burst in progress, and no charge building toward one
    expect(w.enemies.length).toBe(3);
    for (const e of w.enemies) {
      expect(e.burst).toBe(0);
      expect(e.fireCd).toBe(e.kind === "striker" ? T.strikerFireEvery : T.gunshipFireEvery);
    }
    ev.push(...run(w, CALM, 7.5));
    expect(count(ev, "enemyFire")).toBe(0);
    expect(count(ev, "kill")).toBe(0);
    expect(w.enemies.length).toBe(0);
  });
});

describe("mines", () => {
  it("are anchored to the range: they close at exactly the speed you fly, while the cluster slowly turns", () => {
    const w = emptyWorld();
    spawnMineCluster(w, 5, 40, 6, 260, T, 0.25); // well off the flight path
    const mines = w.enemies.slice();
    expect(mines.length).toBe(5);
    const gap = (i: number, j: number) => Math.hypot(mines[i].pos.x - mines[j].pos.x, mines[i].pos.y - mines[j].pos.y, mines[i].pos.z - mines[j].pos.z);
    const gaps = [gap(0, 1), gap(1, 2), gap(2, 3), gap(3, 4), gap(0, 4)];
    for (const g of gaps) expect(g).toBeLessThan(T.mineBlastRadius); // tight: one will set off the next
    const bearing = () => Math.atan2(mines[1].pos.y - mines[0].pos.y, mines[1].pos.x - mines[0].pos.x);
    const z0 = mines[0].pos.z, d0 = w.distance, a0 = bearing();

    run(w, T, 1.5, input({ boost: 1 }));
    expect(z0 - mines[0].pos.z).toBeCloseTo(w.distance - d0, 6);
    expect(mines[0].vel.z).toBeCloseTo(-w.speed, 6);
    expect([gap(0, 1), gap(1, 2), gap(2, 3), gap(3, 4), gap(0, 4)].map((g, i) => g - gaps[i]).every((d) => Math.abs(d) < 1e-9)).toBe(true);
    expect(Math.abs(bearing() - a0)).toBeGreaterThan(0.1);
    for (const m of mines) expect(m.fuse).toBe(0);
  });

  it("arms as the ship comes inside its trigger radius and goes off mineFuseTime later, as a blast that pays nothing", () => {
    const w = emptyWorld();
    const mine = spawnEnemy(w, "mine", 0, 0, 140, T);
    const all: GameEvent[] = [];
    let armedAt = -1, blewAt = -1;
    watch(w, T, 3, (ev) => {
      if (armedAt < 0 && mine.fuse > 0) armedAt = w.time;
      for (const e of ev) {
        all.push(e);
        if (e.kind !== "kill") continue;
        expect(e.enemy).toBe("mine");
        expect(e.by).toBe("blast");
        blewAt = w.time;
      }
    });
    expect(armedAt).toBeGreaterThan(0);
    expect(blewAt - armedAt).toBeCloseTo(T.mineFuseTime, 1);
    expect(count(all, "blast")).toBe(1);
    const hit = all.find((e) => e.kind === "playerHit");
    expect(hit).toMatchObject({ source: "blast", damage: T.mineBlastPlayerDamage });
    expect(w.score).toBe(0);
  });

  it("leaves alone a ship that passes outside the trigger radius", () => {
    const w = emptyWorld();
    spawnEnemy(w, "mine", T.mineTriggerRadius + 3, 0, 140, T);
    const ev = run(w, T, 3.5);
    expect(count(ev, "blast")).toBe(0);
    expect(count(ev, "kill")).toBe(0);
    expect(w.enemies.length).toBe(0); // drifted past and gone
  });

  it("bursts ahead of a pilot who brakes the moment it arms", () => {
    const w = emptyWorld();
    spawnEnemy(w, "mine", 0, 0, 140, T);
    const all: GameEvent[] = [];
    watch(w, T, 3.5, (ev) => { all.push(...ev); }, (w) => (w.enemies.some((m) => m.fuse > 0) ? input({ brake: 1 }) : idle));
    expect(count(all, "blast")).toBe(1);
    expect(count(all, "playerHit")).toBe(0);
  });

  it("one sets off the next: a cluster shot from range goes up as a ripple, and pays", () => {
    const w = emptyWorld();
    spawnMineCluster(w, 6, 0, 0, 200, T, 0.4);
    const kills: { t: number; by: string }[] = [];
    let hits = 0;
    watch(w, T, 1.5, (ev) => {
      hits += count(ev, "playerHit");
      for (const e of ev) if (e.kind === "kill") kills.push({ t: w.time, by: e.by });
    }, (w) => input({ gatlingHeld: w.enemies.length === 6 })); // one mine is all the gun needs
    expect(kills.length).toBe(6);
    expect(kills[0].by).toBe("gatling");
    expect(kills.filter((k) => k.by === "blast").length).toBeGreaterThanOrEqual(4);
    expect(kills[5].t - kills[0].t).toBeGreaterThan(DT * 3); // a ripple, not one frame…
    expect(kills[5].t - kills[0].t).toBeLessThan(0.6); // …but quick
    expect(w.score).toBeGreaterThanOrEqual(6 * T.mineScore);
    expect(hits).toBe(0); // it went up far ahead
  });

  it("a cluster the pilot trips pays nothing, all the way down the chain", () => {
    const w = emptyWorld();
    spawnMineCluster(w, 6, 0, 0, 160, T, 0.4);
    const ev = run(w, T, 4);
    expect(count(ev, "kill")).toBe(6);
    for (const e of ev) if (e.kind === "kill") expect(e.score).toBe(0);
    expect(w.score).toBe(0);
    expect(count(ev, "playerHit")).toBeGreaterThanOrEqual(1);
  });

  it("darts and mines are never offered to the lock; a striker is", () => {
    const w = emptyWorld();
    spawnEnemy(w, "mine", 4, 2, 150, T);
    spawnFormation(w, "vee", 3, -3, 0, 220, T, 0.2);
    const ev = run(w, T, 1);
    expect(count(ev, "lockStart")).toBe(0);
    expect(w.lock.targetId).toBe(null);
    const striker = spawnEnemy(w, "striker", 0, 0, 150, CALM);
    run(w, CALM, T.lockAcquireTime + 0.2);
    expect(w.lock.targetId).toBe(striker.id);
    expect(w.lock.locked).toBe(true);
  });
});

describe("gunship", () => {
  it("parks at mid range, drifts, and lobs fans of gunshipFan slow orbs, gunshipFanSpread apart where they land", () => {
    const TT = tuning({ orbDamage: 0, gunshipStay: 60 });
    const w = emptyWorld();
    const g = spawnGunship(w, TT, 0.3);
    expect(g.hp).toBe(T.gunshipHp);
    expect(g.score).toBe(T.gunshipScore);
    expect(g.score).toBeGreaterThan(T.strikerScore * 2); // the big prize short of the frigate
    expect(g.state).toBe(GUNSHIP.arriving);

    run(w, TT, 7);
    expect(g.state).toBe(GUNSHIP.holding);
    expect(Math.abs(g.pos.z - T.gunshipHoldZ)).toBeLessThan(15);

    const fans: { t: number; lands: Vec2[] }[] = [];
    let seen = w.nextId - 1, lo = Infinity, hi = -Infinity, charge = g.fireCd;
    const before = g.burst;
    watch(w, TT, 11, () => {
      const fresh = w.bolts.filter((b) => b.id > seen);
      seen = w.nextId - 1;
      lo = Math.min(lo, g.pos.x);
      hi = Math.max(hi, g.pos.x);
      // what its lights are drawn from: fireCd runs out ahead of every fan and starts over as it leaves; burst counts the fans
      const was = charge;
      charge = g.fireCd;
      expect(g.burst).toBe(before + fans.length + (fresh.length > 0 ? 1 : 0));
      if (fresh.length === 0) {
        expect(charge).toBeLessThan(was);
        return;
      }
      expect(was).toBeLessThan(0.05);
      expect(charge).toBe(T.gunshipFireEvery);
      for (const b of fresh) {
        expect(b.kind).toBe("orb");
        expect(Math.hypot(b.vel.x, b.vel.y, b.vel.z)).toBeCloseTo(T.orbSpeed, 6);
        expect(T.orbSpeed).toBeLessThan(T.boltSpeed);
      }
      fans.push({ t: w.time, lands: fresh.map(landing) });
    });
    expect(fans.length).toBeGreaterThanOrEqual(4);
    for (const f of fans) {
      expect(f.lands.length).toBe(T.gunshipFan);
      for (let i = 1; i < f.lands.length; i++) {
        expect(Math.hypot(f.lands[i].x - f.lands[i - 1].x, f.lands[i].y - f.lands[i - 1].y)).toBeCloseTo(T.gunshipFanSpread, 6);
      }
    }
    for (let i = 1; i < fans.length; i++) expect(fans[i].t - fans[i - 1].t).toBeCloseTo(T.gunshipFireEvery, 1);
    expect(hi - lo).toBeGreaterThan(3); // it drifts on station

    // the fans alternate: one has an orb for a pilot who sits still, the next brackets him
    const nearest = (f: { lands: Vec2[] }) => Math.min(...f.lands.map((p) => Math.hypot(p.x - w.ship.pos.x, p.y - w.ship.pos.y)));
    const aimed = fans.filter((f) => nearest(f) < 0.5).length;
    const bracketing = fans.filter((f) => nearest(f) > T.shipRadius + 1.5).length;
    expect(aimed).toBeGreaterThanOrEqual(2);
    expect(bracketing).toBeGreaterThanOrEqual(2);
  });

  it("withdraws unpaid if it is ignored for gunshipStay", () => {
    const TT = tuning({ orbDamage: 0 });
    const w = emptyWorld();
    spawnGunship(w, TT, 0.6);
    const ev = run(w, TT, T.gunshipStay + 9);
    expect(w.enemies.length).toBe(0);
    expect(count(ev, "kill")).toBe(0);
    expect(w.score).toBe(0);
  });
});

describe("fire discipline", () => {
  it("nobody fires from point-blank", () => {
    const close = tuning({ boltDamage: 0, orbDamage: 0, strikerHoldZ: T.enemyFireMinZ - 10, gunshipHoldZ: T.enemyFireMinZ - 5 });
    const w = emptyWorld();
    spawnEnemy(w, "striker", 6, 3, 80, close);
    spawnEnemy(w, "gunship", -8, 4, 80, close);
    expect(count(run(w, close, 10), "enemyFire")).toBe(0);

    // the same pair at their usual range does shoot
    const w2 = emptyWorld();
    spawnEnemy(w2, "striker", 6, 3, 140, CALM);
    spawnEnemy(w2, "gunship", -8, 4, 190, CALM);
    expect(count(run(w2, CALM, 10), "enemyFire")).toBeGreaterThan(8);
  });

  it("nobody fires at a wreck", () => {
    const w = emptyWorld();
    spawnStrikers(w, 2, T, 0.2);
    spawnGunship(w, T, 0.7);
    run(w, T, 6);
    w.ship.alive = false;
    w.ship.respawnT = 60;
    run(w, T, 0.5); // a burst in progress is cut short
    expect(count(run(w, T, 8), "enemyFire")).toBe(0);
  });

  it("enemyFireRateScale 0 silences every drone; 2 doubles the cadence", () => {
    const shots = (scale: number) => {
      const TT = tuning({ boltDamage: 0, orbDamage: 0, enemyFireRateScale: scale, strikerShiftEvery: 60, strikerStay: 60, enemyBoltCap: 999 });
      const w = emptyWorld();
      spawnStrikers(w, 1, TT, 0.2);
      spawnGunship(w, TT, 0.4);
      spawnFormation(w, "line", 4, 0, 0, T.enemySpawnZ, TT, 0.5, 2, 0);
      return count(run(w, TT, 16), "enemyFire");
    };
    expect(shots(0)).toBe(0);
    const usual = shots(1);
    expect(usual).toBeGreaterThan(10);
    expect(shots(2)).toBeGreaterThan(usual * 1.5);
  });

  it("never puts more than enemyBoltCap shots in the air", () => {
    const TT = tuning({ boltDamage: 0, orbDamage: 0, enemyBoltCap: 6, strikerStay: 60 });
    const w = emptyWorld();
    spawnStrikers(w, 4, TT, 0.6);
    spawnGunship(w, TT, 0.1);
    let most = 0, fired = 0;
    watch(w, TT, 20, (ev) => {
      most = Math.max(most, w.bolts.length);
      fired += count(ev, "enemyFire");
    });
    expect(most).toBeLessThanOrEqual(6);
    expect(most).toBeGreaterThanOrEqual(5); // and it uses the room it has
    expect(fired).toBeGreaterThan(20);
  });
});

describe("every drone", () => {
  it("reports its true rail-space velocity on every tick, whatever it is doing", () => {
    const TT = tuning({ boltDamage: 0, orbDamage: 0, ramDamage: 0, mineBlastPlayerDamage: 0 });
    const w = emptyWorld();
    spawnFormation(w, "vee", 5, 0, 0, 300, TT, 0.1, 1, 1);
    spawnFormation(w, "pincer", 4, 0, 2, 320, TT, 0.3);
    spawnFormation(w, "corkscrew", 5, -6, 0, 340, TT, 0.7);
    spawnFormation(w, "thread", 3, 0, 0, 360, TT, 0.9);
    spawnMineCluster(w, 4, 4, 0, 280, TT, 0.2);
    spawnStrikers(w, 2, TT, 0.4);
    spawnGunship(w, TT, 0.8);
    spawnEnemy(w, "dart", 5, 5, 250, TT);
    const kinds = new Set<string>(), states = new Set<string>();
    let worst = 0, checked = 0;
    watch(w, TT, 9, () => {
      for (const e of w.enemies) {
        worst = Math.max(
          worst,
          Math.abs(e.vel.x - (e.pos.x - e.prev.x) / DT),
          Math.abs(e.vel.y - (e.pos.y - e.prev.y) / DT),
          Math.abs(e.vel.z - (e.pos.z - e.prev.z) / DT),
        );
        kinds.add(e.kind);
        states.add(`${e.kind}${e.state}`);
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(5000);
    expect(worst).toBeLessThan(1e-6);
    expect([...kinds].sort()).toEqual(["dart", "gunship", "mine", "striker"]);
    for (const seen of [`dart${DART.breaking}`, `dart${DART.diving}`, `striker${STRIKER.holding}`, `striker${STRIKER.shifting}`, `gunship${GUNSHIP.holding}`]) {
      expect(states.has(seen), seen).toBe(true);
    }
  });
});
