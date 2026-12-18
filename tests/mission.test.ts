// The range as a place: what the director sends and when (the sortie script, the
// frigate hand-over, the debrief, the attract loop, the endless mode), and the one
// promise the debris field makes — it never builds a wall. Stepped headlessly at
// the real 120 Hz. Balance numbers are read from the tuning and the script table,
// not repeated here: retune freely, these only fail when a promise breaks.
import { describe, it, expect, vi } from "vitest";
import { emptyWorld, tuning, input, target, DT, HZ } from "./helpers.ts";
import { createWorld, WORLD_VERSION, type World, type GameEvent, type Enemy, type Asteroid } from "../src/world.ts";
import type { Tuning } from "../src/tuning.ts";
import type { Input } from "../src/input.ts";
import { step } from "../src/systems/step.ts";
import { beginSortie, gradePoints, rankOf, SORTIE, ATTRACT, type Beat } from "../src/systems/mission.ts";
import { laneAt, spawnRock } from "../src/systems/hazards.ts";
import { hurtAsteroid } from "../src/systems/damage.ts";
import { STRIKER, GUNSHIP, DART } from "../src/systems/enemies.ts";

// boss.ts is flown for real; the wrapper only counts the director's calls and can
// stand in for the placeholder that leaves world.boss null.
const frigate = vi.hoisted(() => ({ calls: 0, absent: false }));
vi.mock("../src/systems/boss.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/systems/boss.ts")>();
  return {
    ...real,
    spawnBoss(w: World, T: Tuning) {
      frigate.calls += 1;
      if (!frigate.absent) real.spawnBoss(w, T);
    },
  };
});

const T = tuning();
const idle = input();
type Pilot = (w: World, i: number) => Input;
const handsOff: Pilot = () => idle;

/** One event, with where the sortie stood when it happened. */
interface Logged { t: number; clock: number; phase: string; tick: number; ev: GameEvent }
type Of<K extends GameEvent["kind"]> = Extract<GameEvent, { kind: K }>;

function sortie(seed: number, tune: Tuning = T): World {
  const w = createWorld(1);
  beginSortie(w, tune, seed);
  return w;
}

/** Fly `seconds` (or until `stop`), logging every event. */
function fly(w: World, tune: Tuning, seconds: number, pilot: Pilot = handsOff, log: Logged[] = [], stop?: (w: World) => boolean): Logged[] {
  const n = Math.round(seconds * HZ);
  for (let i = 0; i < n; i++) {
    step(w, pilot(w, i), DT, tune);
    for (const ev of w.events) log.push({ t: w.time, clock: w.mission.clock, phase: w.mission.phase, tick: w.tick, ev });
    w.events.length = 0;
    if (stop?.(w)) break;
  }
  return log;
}

/** Fly until an event of this kind (that passes `match`) comes up; the world is left on that very tick. */
function flyTo<K extends GameEvent["kind"]>(w: World, tune: Tuning, kind: K, match: (ev: Of<K>) => boolean = () => true, pilot: Pilot = handsOff, limit = 150): Of<K> {
  for (let i = 0; i < limit * HZ; i++) {
    step(w, pilot(w, i), DT, tune);
    let found: Of<K> | null = null;
    for (const ev of w.events) if (ev.kind === kind && match(ev as Of<K>)) { found = ev as Of<K>; break; }
    w.events.length = 0;
    if (found) return found;
  }
  throw new Error(`no ${kind} within ${limit} s`);
}

function of<K extends GameEvent["kind"]>(log: Logged[], kind: K): (Logged & { ev: Of<K> })[] {
  return log.filter((l) => l.ev.kind === kind) as (Logged & { ev: Of<K> })[];
}

/** Spawn events gathered into arrivals: everything of one kind that came in on the same tick. */
interface Arrival { t: number; clock: number; phase: string; kind: string; n: number; at: Of<"enemySpawn">[] }
function arrivals(log: Logged[]): Arrival[] {
  const out: Arrival[] = [];
  for (const l of of(log, "enemySpawn")) {
    const last = out[out.length - 1];
    if (last && last.t === l.t && last.kind === l.ev.enemy) { last.n += 1; last.at.push(l.ev); }
    else out.push({ t: l.t, clock: l.clock, phase: l.phase, kind: l.ev.enemy, n: 1, at: [l.ev] });
  }
  return out;
}

const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const clampUnit = (v: number) => Math.max(-1, Math.min(1, v));
const lanePoint = { x: 0, y: 0 };

/** Holds the centre line of the debris lane, looking a quarter of a second ahead; `also` adds throttle and triggers. */
function onTheLane(tune: Tuning, also: (w: World, i: number) => Partial<Input> = () => ({})): Pilot {
  return (w, i) => {
    laneAt(w, tune, w.speed * 0.25, lanePoint);
    const s = w.ship;
    return input({
      moveX: clampUnit((lanePoint.x - s.pos.x) * 0.5 - s.vel.x * 0.06),
      moveY: -clampUnit((lanePoint.y - s.pos.y) * 0.5 - s.vel.y * 0.06),
      ...also(w, i),
    });
  };
}

/** A pilot with every control in use, and every input a function of the tick and the world alone. */
const busy: Pilot = (w, i) => input({
  moveX: Math.sin(i / 67),
  moveY: Math.cos(i / 91) * 0.8,
  gatlingHeld: i % 420 < 300,
  artilleryPressed: i % 700 === 30,
  rocketPressed: w.lock.locked && i % 60 === 0,
  rollLeft: i % 500 === 250,
  rollRight: i % 500 === 499,
  boost: i % 1300 < 200 ? 1 : 0,
  brake: i % 1300 > 1150 ? 1 : 0,
});

// ── one sortie with nobody at the stick, flown once and shared ──────────────
const SEED = 7;
interface Flight { log: Logged[]; end: World; saved: Map<number, string> }
let flown: Flight | null = null;
/** Seed 7, hands off, to a second past the debrief — with save states along the way. */
function idleSortie(): Flight {
  if (flown) return flown;
  const w = sortie(SEED);
  const log: Logged[] = [{ t: 0, clock: 0, phase: "", tick: 0, ev: w.events[0] }];
  w.events.length = 0;
  const saved = new Map<number, string>();
  let last = 0;
  for (const at of [35, 45.5, 65.5]) {
    fly(w, T, at - last, handsOff, log);
    saved.set(at, JSON.stringify(w));
    last = at;
  }
  fly(w, T, 150, handsOff, log, (w) => w.mission.mode === "results");
  fly(w, T, 1, handsOff, log);
  return (flown = { log, end: w, saved });
}
function resume(at: number): World {
  return JSON.parse(idleSortie().saved.get(at)!) as World;
}

const banners = SORTIE.filter((b): b is Beat & { phase: string; sub: string } => "phase" in b);
const scripted = SORTIE.filter((b) => "darts" in b || "mines" in b || "strikers" in b || "gunship" in b);
const frigateBeat = (which: "warning" | "arrives") => SORTIE.find((b) => "frigate" in b && b.frigate === which)!;
/** The banner a beat plays under. */
function lessonOf(beat: Beat): string {
  let name = "";
  for (const b of SORTIE) {
    if (b === beat) break;
    if ("phase" in b) name = b.phase;
  }
  return name;
}

describe("beginSortie", () => {
  it("wipes the world in place and starts the sortie the tuning asks for", () => {
    const w = createWorld(5);
    const before = w;
    w.score = 999;
    w.mission.mode = "results";
    w.mission.rank = "B";
    w.ship.shield = 3;
    target(w, 0, 0, 100);
    beginSortie(w, tuning({ shieldMax: 80, rocketMax: 3, cruiseSpeed: 50 }), 77);
    expect(w).toBe(before); // the store holds on to this very object
    expect(w.version).toBe(WORLD_VERSION);
    expect(w.mission).toMatchObject({ mode: "sortie", seed: 77, t: 0, clock: 0, cursor: 0, hints: 0, phase: "", loop: 0, complete: false, rank: "" });
    expect([w.score, w.time, w.tick, w.enemies.length, w.asteroids.length, w.boss]).toEqual([0, 0, 0, 0, 0, null]);
    expect([w.ship.shield, w.weapons.rockets, w.speed]).toEqual([80, 3, 50]);
    expect(w.events).toEqual([{ kind: "sortieStart" }]);

    beginSortie(w, tuning({ missionMode: "endless" }), 3);
    expect(w.mission.mode).toBe("endless");
  });

  it("draws a new range every time when no seed is given", () => {
    const w = createWorld(9);
    const seeds = new Set<number>();
    for (let i = 0; i < 6; i++) {
      beginSortie(w, T); // restart, restart, restart: nothing flown in between
      seeds.add(w.mission.seed);
    }
    expect(seeds.size).toBe(6);
  });
});

describe("the sortie script", () => {
  it("teaches one thing at a time: banners and hints arrive in order, each exactly once", () => {
    const { log } = idleSortie();
    const phases = of(log, "phase");
    expect(phases.map((p) => p.ev.name)).toEqual(["LAUNCH", "FIRST CONTACT", "DEBRIS FIELD", "INTERCEPTORS", "THE FRIGATE", "DEBRIEF"]);
    expect(phases.slice(0, -1).map((p) => p.ev.name)).toEqual(banners.map((b) => b.phase)); // the table is what flies
    phases.slice(0, -1).forEach((p, i) => {
      expect(p.ev.sub).toBe(banners[i].sub);
      expect(p.clock - banners[i].at).toBeGreaterThanOrEqual(0);
      expect(p.clock - banners[i].at).toBeLessThan(0.02);
    });
    for (const p of phases) {
      expect(p.phase).toBe(p.ev.name); // mission.phase is current the moment the banner goes up
      expect(p.ev.sub.length).toBeGreaterThan(8);
      expect(p.ev.sub.length).toBeLessThan(48); // one short line
    }
    // the shape the sortie was asked to have, at cruise speed: a breath, then about 21 s, 22 s and 20 s of lessons
    const at = phases.map((p) => p.t);
    expect(at[0]).toBeLessThan(0.05);
    expect(at[1]).toBeGreaterThan(2.5); expect(at[1]).toBeLessThan(4);
    expect(at[2]).toBeGreaterThan(22); expect(at[2]).toBeLessThan(26);
    expect(at[3]).toBeGreaterThan(44); expect(at[3]).toBeLessThan(48);
    expect(at[4]).toBeGreaterThan(64); expect(at[4]).toBeLessThan(68);

    const hints = of(log, "hint");
    expect(hints.map((h) => h.ev.id)).toEqual(["gatling", "boost", "artillery", "brake", "rocket", "roll"]);
    expect(hints.map((h) => h.phase)).toEqual(["FIRST CONTACT", "FIRST CONTACT", "DEBRIS FIELD", "DEBRIS FIELD", "INTERCEPTORS", "INTERCEPTORS"]);
    expect(of(log, "sortieStart").length).toBe(1);
    expect(log[0].ev.kind).toBe("sortieStart");
  });

  it("every hint comes up at its moment", () => {
    const { log } = idleSortie();
    const waves = arrivals(log);
    const hint = (id: string) => of(log, "hint").find((h) => h.ev.id === id)!;
    const reach = T.enemySpawnZ / (T.cruiseSpeed + T.dartSpeed); // seconds a formation takes to reach the ship

    // gatling: the first formation is in sight and on its way in
    const first = waves[0];
    expect(first.kind).toBe("dart");
    expect(hint("gatling").t).toBeGreaterThan(first.t);
    expect(hint("gatling").t).toBeLessThan(first.t + reach * 0.5);

    // boost: in a lull — nothing new arrives for a good three seconds
    const next = waves.find((a) => a.t > hint("boost").t)!;
    expect(next.t - hint("boost").t).toBeGreaterThan(3);

    // artillery: the first mine cluster is in view, still far off
    const mines = waves.find((a) => a.kind === "mine")!;
    expect(hint("artillery").t).toBeGreaterThan(mines.t);
    expect(hint("artillery").t - mines.t).toBeLessThan(1.5);

    // brake: with a cluster closing — a mine that arms on a braking ship bursts ahead of it
    expect(hint("brake").phase).toBe("DEBRIS FIELD");
    expect(waves.filter((a) => a.kind === "mine" && a.t < hint("brake").t).length).toBeGreaterThanOrEqual(2);
  });

  it("the rocket hint waits for a striker to park off the nose; the roll hint for bolts in the air — and for its turn", () => {
    const w = resume(45.5);
    flyTo(w, T, "hint", (h) => h.id === "rocket");
    const parked = w.enemies.filter((e) => e.kind === "striker" && e.state === STRIKER.holding);
    expect(parked.length).toBeGreaterThanOrEqual(1);
    expect(Math.min(...parked.map((e) => e.stateT))).toBeLessThan(DT * 2.5); // …this very moment
    expect(w.weapons.rockets).toBe(T.rocketMax); // nothing before it could be locked: both rockets are on the rails
    const asked = w.time;

    flyTo(w, T, "hint", (h) => h.id === "roll");
    expect(w.bolts.some((b) => !b.deflected && b.vel.z < 0)).toBe(true);
    expect(w.time - asked).toBeGreaterThanOrEqual(T.hintSpacing - DT); // "lock it" had the screen to itself first
    expect(w.time - asked).toBeLessThan(T.hintSpacing + T.strikerFireEvery * 1.3);

    // with no spacing asked for, the roll hint rides on the very first bolt
    const eager = tuning({ hintSpacing: 0 });
    const w2 = resume(45.5);
    flyTo(w2, eager, "hint", (h) => h.id === "rocket");
    const fired = fly(w2, eager, 6, handsOff, [], (w) => w.bolts.length > 0);
    expect(of(fired, "hint").length).toBe(0);
    const rolled = fly(w2, eager, DT * 2);
    expect(of(rolled, "hint").map((h) => h.ev.id)).toEqual(["roll"]);
  });

  it("what arrives is the script, beat for beat", () => {
    const { log } = idleSortie();
    const waves = arrivals(log).filter((a) => a.clock < frigateBeat("arrives").at);
    expect(waves.length).toBe(scripted.length);
    scripted.forEach((beat, i) => {
      const a = waves[i];
      expect(a.clock - beat.at, `beat at ${beat.at}`).toBeGreaterThanOrEqual(0);
      expect(a.clock - beat.at).toBeLessThan(0.02);
      expect(a.phase).toBe(lessonOf(beat));
      if ("darts" in beat) expect([a.kind, a.n]).toEqual(["dart", beat.n]);
      else if ("mines" in beat) expect([a.kind, a.n]).toEqual(["mine", beat.mines]);
      else if ("strikers" in beat) expect([a.kind, a.n]).toEqual(["striker", beat.strikers]);
      else expect([a.kind, a.n]).toEqual(["gunship", 1]);
      for (const s of a.at) expect(s.z).toBeGreaterThan(T.enemySpawnZ - T.mineSpacing); // far ahead, never out of thin air
    });
  });

  it("each lesson has its own cast: darts, then rock and mines, then interceptors — and the frigate last", () => {
    const cast = (lesson: string) => scripted.filter((b) => lessonOf(b) === lesson);
    const darts = (beats: Beat[]) => beats.filter((b): b is Beat & { darts: string; n: number; late?: boolean } => "darts" in b);
    expect(cast("LAUNCH")).toEqual([]); // a breath of empty space

    // FIRST CONTACT: nothing but darts, in every formation there is, growing denser
    const contact = cast("FIRST CONTACT");
    expect(contact.length).toBeGreaterThanOrEqual(6);
    expect(contact.every((b) => "darts" in b && !b.late)).toBe(true);
    for (const shape of ["vee", "line", "column", "pincer", "corkscrew"]) expect(darts(contact).some((b) => b.darts === shape), shape).toBe(true);
    const sizes = darts(contact).map((b) => b.n);
    expect(sizes.slice(-3).reduce((a, b) => a + b)).toBeGreaterThan(sizes.slice(0, 3).reduce((a, b) => a + b));

    // DEBRIS FIELD: mine clusters, and darts that thread the lane — nothing that shoots
    const debris = cast("DEBRIS FIELD");
    expect(debris.filter((b) => "mines" in b).length).toBeGreaterThanOrEqual(3);
    expect(darts(debris).filter((b) => b.darts === "thread").length).toBeGreaterThanOrEqual(2);
    expect(debris.some((b) => "strikers" in b || "gunship" in b || ("darts" in b && b.late))).toBe(false);
    expect(SORTIE.some((b) => "field" in b && b.at < banners[2].at)).toBe(true); // the rocks are already on their way when the banner goes up

    // INTERCEPTORS: strikers in pairs, then a gunship with an escort; from here on the darts bite
    const interceptors = cast("INTERCEPTORS");
    const strikers = interceptors.filter((b): b is Beat & { strikers: number } => "strikers" in b);
    expect(strikers.map((b) => b.strikers)).toEqual([2, 2]);
    const gunship = interceptors.find((b) => "gunship" in b)!;
    expect(gunship.at).toBeGreaterThan(strikers[1].at);
    expect(darts(interceptors).some((b) => b.at === gunship.at)).toBe(true);
    expect(darts(interceptors).every((b) => b.late)).toBe(true);
    expect(interceptors.some((b) => "mines" in b)).toBe(false);

    // THE FRIGATE: the last two beats, and nothing scripted after them
    expect(cast("THE FRIGATE")).toEqual([]);
    expect(SORTIE.slice(-2)).toEqual([frigateBeat("warning"), frigateBeat("arrives")]);
    for (let i = 1; i < SORTIE.length; i++) expect(SORTIE[i].at).toBeGreaterThanOrEqual(SORTIE[i - 1].at);
  });

  it("the same seed flies the same sortie, event for event", () => {
    const a = sortie(31), b = sortie(31);
    const done = (w: World) => w.mission.mode === "results";
    const la = fly(a, T, 150, busy, [], done);
    const lb = fly(b, T, 150, busy, [], done);
    expect(a.mission.mode).toBe("results");
    expect(la.length).toBeGreaterThan(2000);
    expect(JSON.stringify(lb)).toBe(JSON.stringify(la));
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    // and it was a real sortie: things were shot, the pilot was shot at
    expect(of(la, "kill").length).toBeGreaterThan(20);
    expect(of(la, "enemyFire").length).toBeGreaterThan(20);
  });

  it("another seed lays the range out differently — same lessons, different places and formations", () => {
    const first = (seed: number) => {
      const w = sortie(seed);
      const log = fly(w, T, 16);
      const rocks = sortie(seed);
      fly(rocks, T, 22);
      return { waves: arrivals(log), phases: of(log, "phase").map((p) => p.ev.name), rocks: rocks.asteroids.map((a) => [a.pos.x, a.pos.y, a.radius]) };
    };
    const a = first(7), b = first(8);
    expect(b.phases).toEqual(a.phases);
    expect(b.waves.map((x) => [x.kind, x.n, x.clock])).toEqual(a.waves.map((x) => [x.kind, x.n, x.clock]));
    expect(b.waves.map((x) => x.at.map((s) => [s.x, s.y]))).not.toEqual(a.waves.map((x) => x.at.map((s) => [s.x, s.y])));
    expect(a.rocks.length).toBeGreaterThan(20);
    expect(b.rocks).not.toEqual(a.rocks);

    // the beats that say "any" really do roll: over a handful of seeds most formation laws turn up
    const any = SORTIE.find((b) => "darts" in b && b.darts === "any")!;
    const shapes = new Set<string>();
    for (let seed = 1; seed <= 16; seed++) {
      const w = sortie(seed);
      fly(w, T, 150, handsOff, [], (w) => w.mission.clock >= any.at);
      const born = w.enemies.filter((e) => e.age < DT * 1.5);
      expect(born.length).toBe("darts" in any ? any.n : 0);
      shapes.add(shapeOf(born));
    }
    expect(shapes.size).toBeGreaterThanOrEqual(4);
  });

  it("the range is a place: its layout does not depend on how it is flown", () => {
    // a silent pilot and one who hoses the gatling the whole way (every round draws from the world's dice)
    const quiet = fly(sortie(11), T, 60);
    const loud = fly(sortie(11), T, 60, () => input({ gatlingHeld: true, moveX: 0.4 }));
    const places = (log: Logged[]) => of(log, "enemySpawn").map((l) => [l.t, l.ev.enemy, l.ev.x, l.ev.y, l.ev.z]);
    expect(of(loud, "gatlingFire").length).toBeGreaterThan(500);
    expect(places(quiet).length).toBeGreaterThan(80);
    expect(places(loud)).toEqual(places(quiet));
  });

  it("runs with the throttle: boost brings the next wave sooner, brake buys time — the banner hangs at the same spot on the range", () => {
    const debris = banners[2];
    const reach = (pilot: Pilot, tune: Tuning = T) => {
      const w = sortie(SEED, tune);
      flyTo(w, tune, "phase", (p) => p.name === debris.phase, pilot);
      return { t: w.time, distance: w.distance };
    };
    const cruise = reach(handsOff);
    const boost = reach(() => input({ boost: 1 }));
    const brake = reach(() => input({ brake: 1 }));
    expect(cruise.t).toBeCloseTo(debris.at, 1);
    expect(boost.t).toBeLessThan(cruise.t - 1.5);
    expect(brake.t).toBeGreaterThan(cruise.t + 1.5);
    for (const r of [cruise, boost, brake]) expect(Math.abs(r.distance - debris.at * T.cruiseSpeed)).toBeLessThan(2);

    expect(reach(handsOff, tuning({ sortiePace: 2 })).t).toBeCloseTo(debris.at / 2, 1);
    const stalled = sortie(SEED, tuning({ sortiePace: 0 }));
    const log = fly(stalled, tuning({ sortiePace: 0 }), 20);
    expect(of(log, "phase").map((p) => p.ev.name)).toEqual(["LAUNCH"]);
    expect(of(log, "enemySpawn").length).toBe(0);
  });

  it("waveSize scales every formation, within reason", () => {
    const firstWave = (waveSize: number) => {
      const tune = tuning({ waveSize });
      const w = sortie(SEED, tune);
      flyTo(w, tune, "enemySpawn");
      return w.enemies.length;
    };
    const n = (scripted[0] as Beat & { n: number }).n;
    expect(firstWave(1)).toBe(n);
    expect(firstWave(2)).toBe(n * 2);
    expect(firstWave(0.01)).toBe(1); // never nothing
    expect(firstWave(50)).toBeLessThanOrEqual(12); // never a wall of them
  });

  it("survives a save state: a world put through JSON flies on exactly as the original", () => {
    for (const at of [35, 65.5]) {
      const a = resume(at);
      const b = copy(a);
      const la = fly(a, T, 12, busy), lb = fly(b, T, 12, busy);
      expect(la.length).toBeGreaterThan(100);
      expect(JSON.stringify(lb)).toBe(JSON.stringify(la));
      expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    }
  });

  it("a script that shrank under a hot reload does not strand the director", () => {
    const w = resume(35);
    w.mission.cursor = SORTIE.length + 40;
    const log = fly(w, T, 150, handsOff, [], (w) => w.mission.mode === "results");
    expect(w.mission.cursor).toBe(SORTIE.length);
    expect(of(log, "enemySpawn").length).toBe(0);
    expect(of(log, "sortieComplete").length).toBe(1); // the script simply ran out
  });
});

/** Which formation law a freshly spawned group of darts flies, read off their brains and slots. */
function shapeOf(darts: Enemy[]): string {
  const brain = darts[0].brain;
  if (brain !== "weave") return brain;
  const abreast = darts.every((e) => e.anchor.z === darts[0].anchor.z);
  const inFile = darts.every((e) => e.slot.x === 0);
  return abreast ? "line" : inFile ? "column" : "vee";
}

describe("the frigate", () => {
  it("is announced about three seconds ahead, the stage is cleared for it, and it is brought in exactly once", () => {
    frigate.calls = 0;
    const w = resume(65.5);
    expect(w.enemies.some((e) => e.kind === "striker" || e.kind === "gunship")).toBe(true);
    flyTo(w, T, "bossWarning");
    const warned = { t: w.time, clock: w.mission.clock };
    expect(warned.clock).toBeCloseTo(frigateBeat("warning").at, 1);
    expect(w.mission.phase).toBe("THE FRIGATE");
    expect(w.boss).toBe(null);
    for (const e of w.enemies) {
      if (e.kind === "striker") expect(e.state).toBe(STRIKER.leaving);
      if (e.kind === "gunship") expect(e.state).toBe(GUNSHIP.leaving);
    }
    expect(frigate.calls).toBe(0);

    const before = fly(w, T, 10, handsOff, [], (w) => w.boss !== null);
    expect(w.time - warned.t).toBeGreaterThan(2.5);
    expect(w.time - warned.t).toBeLessThan(3.5);
    expect(of(before, "bossArrive").length).toBe(1);
    expect(of(before, "enemyFire").filter((f) => f.ev.enemy !== "dart").length).toBe(0); // the heavies left with their guns cold
    expect(frigate.calls).toBe(1);

    // boss.ts owns the fight from here: the director waits, however long it takes
    const fight = fly(w, T, 150, handsOff, [], (w) => w.boss === null);
    expect(frigate.calls).toBe(1);
    expect(of(fight, "bossWarning").length + of(fight, "bossArrive").length + of(fight, "phase").length).toBe(0);
    expect(w.mission.clock).toBeCloseTo(frigateBeat("arrives").at, 1); // the script clock stood still
    expect(w.mission.mode).toBe("sortie");
  });

  it("the alarm is a countdown, not a place: flat out or on the brakes, the frigate is the same seconds behind it", () => {
    const countdown = frigateBeat("arrives").at - frigateBeat("warning").at;
    for (const throttle of [{ boost: 1 }, { brake: 1 }]) {
      const pilot: Pilot = () => input(throttle);
      const w = resume(65.5);
      flyTo(w, T, "bossWarning", undefined, pilot);
      const warned = w.time;
      expect(Math.abs(w.speed - T.cruiseSpeed)).toBeGreaterThan(10); // really off cruise speed
      fly(w, T, 10, pilot, [], (w) => w.boss !== null);
      expect(w.boss).not.toBe(null);
      expect(w.time - warned).toBeCloseTo(countdown, 1);
    }
  });

  it("only light adds arrive while it fights: a few darts off its bow quarters, bossAddsEvery apart", () => {
    const { log } = idleSortie();
    const arrive = of(log, "bossArrive")[0].t, gone = of(log, "bossEscape")[0].t;
    const adds = arrivals(log).filter((a) => a.t > arrive);
    expect(adds.length).toBeGreaterThanOrEqual(2);
    expect(adds.length).toBeLessThanOrEqual(Math.ceil(T.bossTimeout / T.bossAddsEvery));
    for (const a of adds) {
      expect(a.t).toBeLessThan(gone);
      expect(a.kind).toBe("dart");
      expect(a.n).toBeLessThanOrEqual(4);
      for (const s of a.at) expect(Math.abs(s.x)).toBeGreaterThan(T.boxHalfWidth); // in from the flanks, not out of the hull
    }
    expect(adds[0].t - arrive).toBeGreaterThan(T.bossArriveTime + T.bossAddsEvery - 0.1); // none while it is still arriving
    for (let i = 1; i < adds.length; i++) expect(adds[i].t - adds[i - 1].t).toBeCloseTo(T.bossAddsEvery, 1);

    const alone = tuning({ bossAddsEvery: 0 });
    const w = resume(65.5);
    fly(w, alone, 10, handsOff, [], (w) => w.boss !== null);
    const fight = fly(w, alone, 150, handsOff, [], (w) => w.boss === null);
    expect(of(fight, "enemySpawn").length).toBe(0);
  });
});

describe("the debrief", () => {
  it("an idle pilot still reaches it: a C, with the time on the clock, and the card comes up once", () => {
    const { log, end } = idleSortie();
    const done = of(log, "sortieComplete");
    expect(done.length).toBe(1);
    const m = end.mission;
    expect([m.mode, m.complete, m.rank]).toEqual(["results", true, "C"]);
    expect(done[0].ev).toEqual({ kind: "sortieComplete", rank: "C", score: end.score });
    expect(m.stats.time).toBeCloseTo(done[0].t, 6);
    expect(m.stats.bossKilled).toBe(false);
    expect(m.t).toBeCloseTo(1, 2); // counting again from the moment the card came up
    expect(m.phase).toBe("DEBRIEF");
    expect(of(log, "phase").pop()!.t).toBe(done[0].t);

    // about 95–110 s at cruise speed: the frigate drops in near 69 s, and even a pilot who lets it run out its clock is home inside 112
    const arrive = of(log, "bossArrive")[0];
    expect(arrive.t).toBeGreaterThan(66);
    expect(arrive.t).toBeLessThan(72);
    const gone = of(log, "bossEscape")[0].t;
    expect(gone - arrive.t).toBeCloseTo(T.bossArriveTime + T.bossTimeout + T.bossLeaveTime, 0);
    expect(done[0].t - gone).toBeCloseTo(T.debriefDelay, 1);
    expect(m.stats.time).toBeGreaterThan(95);
    expect(m.stats.time).toBeLessThan(arrive.t + T.bossArriveTime + T.bossTimeout + T.bossLeaveTime + T.debriefDelay + 1);
  });

  it("follows debriefDelay after the frigate is gone — destroyed, escaped, or never there at all", () => {
    // destroyed: boss.ts marks the kill and clears world.boss; the director takes it from there —
    // on the clock, not on the range: the card is the same seconds away at any throttle
    for (const pilot of [handsOff, () => input({ boost: 1 }), () => input({ brake: 1 })] as Pilot[]) {
      const w = resume(65.5);
      fly(w, T, 10, pilot, [], (w) => w.boss !== null);
      fly(w, T, 4, pilot);
      w.enemies = w.enemies.filter((e) => e.parentId === null);
      w.boss = null;
      w.mission.stats.bossKilled = true;
      const gone = w.time;
      const log = fly(w, T, 10, pilot, [], (w) => w.mission.mode === "results");
      expect(w.time - gone).toBeCloseTo(T.debriefDelay, 1);
      expect(of(log, "phase").map((p) => [p.ev.name, p.ev.sub])).toEqual([["DEBRIEF", "Frigate destroyed. Range is cold."]]);
      expect(w.mission.stats.time).toBeCloseTo(w.time, 6);
      expect(w.mission.t).toBe(0);
      expect(w.mission.rank).toBe(rankOf(w, T));
    }

    // never there: a spawnBoss that leaves world.boss null (the placeholder did) is a frigate that already left
    frigate.absent = true;
    frigate.calls = 0;
    try {
      const w2 = resume(65.5);
      const log2 = fly(w2, T, 20, handsOff, [], (w) => w.mission.mode === "results");
      expect(frigate.calls).toBe(1);
      expect(w2.boss).toBe(null);
      expect(of(log2, "bossWarning").length).toBe(1);
      expect(of(log2, "sortieComplete").length).toBe(1);
      expect(w2.mission.stats.time).toBeCloseTo(frigateBeat("arrives").at + T.debriefDelay, 1);
    } finally {
      frigate.absent = false;
    }
  });

  it("grades the six things a test pilot is judged on; an S is hard, and it is there to be had", () => {
    const record = (over: Partial<World["mission"]["stats"]> = {}, score = T.rankParScore): World => {
      const w = emptyWorld();
      w.score = score;
      Object.assign(w.mission.stats, { shots: 1000, shotsHit: 600, bossKilled: true, damageTaken: 0, deaths: 0, time: T.rankParTime }, over);
      return w;
    };
    const flawless = gradePoints(record(), T);
    expect(flawless).toBeCloseTo(100, 6);
    expect(rankOf(record(), T)).toBe("S");
    expect(T.rankS).toBeGreaterThan(T.rankA);
    expect(T.rankA).toBeGreaterThan(T.rankB);
    expect(T.rankS).toBeLessThan(100);

    // every one of the six costs something
    const worse = [
      record({}, T.rankParScore * 0.5), // score
      record({ shotsHit: 200 }), // accuracy
      record({ damageTaken: T.shieldMax }), // damage taken
      record({ deaths: 1 }), // deaths
      record({ bossKilled: false }), // the frigate
      record({ time: T.rankParTime * 1.15 }), // time
    ];
    for (const w of worse) expect(gradePoints(w, T)).toBeLessThan(flawless - 4);
    expect(gradePoints(record({}, T.rankParScore * 3), T)).toBeCloseTo(flawless, 6); // par is full marks: no farming past it
    expect(gradePoints(record({ time: T.rankParTime * 0.5 }), T)).toBeCloseTo(flawless, 6);

    // hard: no S without the frigate, none with a death, none on half the score — however clean the rest
    expect(rankOf(record({ bossKilled: false }), T)).not.toBe("S");
    expect(rankOf(record({ deaths: 1 }), T)).not.toBe("S");
    expect(rankOf(record({}, T.rankParScore * 0.5), T)).not.toBe("S");
    // …reachable: a strong, human run — most of par, a few hits taken, half the rounds on target, home on time
    expect(rankOf(record({ shotsHit: 500, damageTaken: T.shieldMax * 0.3 }, T.rankParScore * 0.92), T)).toBe("S");
    // and the ladder below it: the same sortie flown worse and worse on every count
    const flown = (k: number) => record({ shotsHit: 600 * k, damageTaken: T.shieldMax * 2 * (1 - k), time: T.rankParTime * (1.2 - 0.2 * k), bossKilled: k > 0.3 }, T.rankParScore * k);
    expect([1, 0.75, 0.55, 0.2].map((k) => rankOf(flown(k), T))).toEqual(["S", "A", "B", "C"]);
    expect(rankOf(record({ shots: 0, shotsHit: 0, damageTaken: T.shieldMax * 4, deaths: 3, bossKilled: false, time: T.rankParTime * 1.2 }, 0), T)).toBe("C");
  });
});

describe("mode: results", () => {
  it("is inert: the sim flies on under the card and nothing new ever arrives", () => {
    const w = copy(idleSortie().end);
    const enemies = w.enemies.length, rocks = w.asteroids.length;
    const log = fly(w, T, 25, busy);
    expect(w.mission.mode).toBe("results");
    expect(w.mission.t).toBeCloseTo(26, 1);
    for (const kind of ["enemySpawn", "phase", "hint", "bossWarning", "bossArrive", "sortieComplete", "sortieStart"] as const) expect(of(log, kind).length, kind).toBe(0);
    expect(w.enemies.length).toBeLessThanOrEqual(enemies);
    expect(w.asteroids.length).toBeLessThanOrEqual(rocks);
    expect(w.boss).toBe(null);
    expect(of(log, "gatlingFire").length).toBeGreaterThan(100); // the ship is still yours

    // the empty sky the other test files rely on stays empty
    const sky = emptyWorld();
    const quiet = fly(sky, T, 30);
    expect(quiet.length).toBe(0);
    expect([sky.enemies.length, sky.asteroids.length, sky.bolts.length]).toEqual([0, 0, 0]);
  });
});

describe("mode: title", () => {
  it("runs a gentle stream for the autopilot, lap after lap: no banners, no hints, no frigate, no end", () => {
    const w = createWorld(3);
    expect(w.mission.mode).toBe("title");
    const calm = tuning({ boltDamage: 0, ramDamage: 0, mineBlastPlayerDamage: 0 }); // nobody is flying: keep the target alive
    let mostDrones = 0, mostBolts = 0, parked = 0;
    const log: Logged[] = [];
    for (let s = 0; s < 100; s++) {
      fly(w, calm, 1, handsOff, log);
      mostDrones = Math.max(mostDrones, w.enemies.length);
      mostBolts = Math.max(mostBolts, w.bolts.length);
      if (w.enemies.some((e) => e.kind === "striker" && e.state === STRIKER.holding)) parked++;
    }
    expect(w.mission).toMatchObject({ mode: "title", phase: "", complete: false, rank: "", hints: 0 });
    expect(w.mission.loop).toBeGreaterThanOrEqual(3);
    for (const kind of ["phase", "hint", "bossWarning", "bossArrive", "sortieComplete", "sortieStart"] as const) expect(of(log, kind).length, kind).toBe(0);
    // …although the moments the two watching hints wait for did come: a striker parked, and fired
    expect(parked).toBeGreaterThan(5);
    expect(of(log, "enemyFire").length).toBeGreaterThan(10);
    expect(of(log, "enemyFire").every((f) => f.ev.enemy === "striker")).toBe(true); // darts never bite behind the title card, on any lap
    expect(w.asteroids.length).toBe(0);
    expect(w.boss).toBe(null);

    // gentle, and it never dries up
    expect(mostDrones).toBeLessThanOrEqual(14);
    expect(mostBolts).toBeLessThanOrEqual(T.strikerBurst * 2);
    const waves = arrivals(log);
    expect(new Set(waves.map((a) => a.kind))).toEqual(new Set(["dart", "mine", "striker"]));
    let gap = waves[0].t;
    for (let i = 1; i < waves.length; i++) gap = Math.max(gap, waves[i].t - waves[i - 1].t);
    expect(gap).toBeLessThan(8);
    const perLap = waves.length / (w.mission.loop + w.mission.cursor / ATTRACT.length);
    expect(perLap).toBeCloseTo(ATTRACT.length, 0);
  });

  it("every lap of the attract loop rolls fresh dice", () => {
    const w = createWorld(3);
    const log = fly(w, T, 62);
    const waves = arrivals(log);
    const lap = waves.length / 2 | 0;
    expect(w.mission.loop).toBe(2);
    expect(waves.slice(0, 3).map((a) => a.kind)).toEqual(waves.slice(lap, lap + 3).map((a) => a.kind));
    expect(waves.slice(0, 3).map((a) => a.at[0].x)).not.toEqual(waves.slice(lap, lap + 3).map((a) => a.at[0].x));
  });
});

describe("mode: endless", () => {
  it("loops the script with rising pressure and never debriefs", () => {
    const endless = tuning({ missionMode: "endless", boltDamage: 0, orbDamage: 0, ramDamage: 0, beamDamage: 0, mineBlastPlayerDamage: 0, asteroidDamage: 0 });
    const w = sortie(SEED, endless);
    expect(w.mission.mode).toBe("endless");
    const log = fly(w, endless, 260);
    const m = w.mission;
    expect([m.mode, m.complete, m.rank]).toEqual(["endless", false, ""]);
    expect(m.loop).toBeGreaterThanOrEqual(2);
    expect(of(log, "sortieComplete").length).toBe(0);
    const phases = of(log, "phase").map((p) => p.ev.name);
    expect(phases).not.toContain("DEBRIEF");
    expect(phases.filter((p) => p === "LAUNCH").length).toBe(1); // it launches once…
    expect(phases).toContain("LOOP 2"); // …then counts the loops
    expect(phases).toContain("LOOP 3");
    expect(phases.filter((p) => p === "THE FRIGATE").length).toBe(2);
    expect(of(log, "bossArrive").length).toBe(2); // the frigate is back every lap
    expect(new Set(of(log, "hint").map((h) => h.ev.id)).size).toBe(of(log, "hint").length); // a hint is still said only once

    // pressure: each lap fields more drones than the one before, and from the second on every formation bites
    const laps = of(log, "phase").filter((p) => p.ev.name === "LAUNCH" || p.ev.name.startsWith("LOOP")).map((p) => p.t);
    const inLap = (i: number, kind: string) => arrivals(log).filter((a) => a.kind === kind && a.t >= laps[i] && a.t < (laps[i + 1] ?? Infinity));
    const darts = (i: number) => inLap(i, "dart").filter((a) => a.n > 4 || a.phase !== "THE FRIGATE").reduce((n, a) => n + a.n, 0);
    expect(darts(1)).toBeGreaterThan(darts(0) * 1.08);
    expect(laps[2] - laps[1]).toBeLessThan(laps[1] - laps[0]); // and the script itself picks up the pace
    const bites = (i: number) => log.filter((l) => l.ev.kind === "enemyFire" && l.ev.enemy === "dart" && l.phase === "FIRST CONTACT" && l.t >= laps[i] && l.t < (laps[i + 1] ?? Infinity)).length;
    expect(bites(0)).toBe(0);
    expect(bites(1)).toBeGreaterThan(3);
  });

  it("the sandbox is an empty range", () => {
    const sandbox = tuning({ missionMode: "sandbox" });
    const w = sortie(SEED, sandbox);
    w.events.length = 0;
    const log = fly(w, sandbox, 40);
    expect(log.length).toBe(0);
    expect([w.enemies.length, w.asteroids.length, w.mission.clock]).toEqual([0, 0, 0]);
    expect(w.mission.mode).toBe("sortie"); // …and it stays one: the pilot can still restart, pause, rewind
  });
});

// ── the debris field ────────────────────────────────────────────────────────

/** Nothing but the field: the director is off (the inert mode of tests/helpers.ts) and the rocks keep coming. */
function fieldWorld(seed: number): World {
  const w = emptyWorld(seed);
  w.mission.fieldUntil = 1e9;
  return w;
}
const shells = (w: World) => w.asteroids.filter((a) => a.parentId === null);

describe("the debris field", () => {
  it("seeds one rock per asteroidEveryMeters of travel, far ahead, mostly gravel — whatever the throttle", () => {
    for (const throttle of [{}, { boost: 1 }, { brake: 1 }]) {
      const w = fieldWorld(21);
      const seen = new Map<number, Asteroid>();
      let fragments = 0;
      for (let i = 0; i < 12 * HZ; i++) {
        step(w, input(throttle), DT, T);
        w.events.length = 0;
        for (const a of w.asteroids) {
          if (seen.has(a.id)) continue;
          seen.set(a.id, a);
          if (a.parentId !== null) { fragments++; continue; }
          expect(a.pos.z).toBeGreaterThan(T.enemySpawnZ); // beyond where formations appear
          expect(a.pos.z).toBeLessThan(T.enemySpawnZ + 60);
          expect(a.radius).toBeGreaterThanOrEqual(T.asteroidMinRadius);
          expect(a.radius).toBeLessThanOrEqual(T.asteroidMaxRadius);
          expect(a.hp).toBeCloseTo(a.radius * T.asteroidHpPerRadius, 9);
          expect(Math.hypot(a.vel.x, a.vel.y)).toBeLessThanOrEqual(T.asteroidDrift + 1e-9); // a slow drift
          expect(a.vel.z).toBe(0);
        }
      }
      const rocks = [...seen.values()].filter((a) => a.parentId === null);
      expect(Math.abs(rocks.length - w.distance / T.asteroidEveryMeters)).toBeLessThanOrEqual(1);
      const radii = rocks.map((a) => a.radius).sort((a, b) => a - b);
      const middle = (T.asteroidMinRadius + T.asteroidMaxRadius) / 2;
      expect(radii[radii.length >> 1]).toBeLessThan(middle * 0.75); // skewed small…
      expect(radii[radii.length - 1]).toBeGreaterThan(middle * 1.3); // …with the odd boulder
      const boulders = rocks.filter((a) => a.radius >= T.asteroidSplitRadius).length;
      expect(boulders).toBeGreaterThan(3);
      expect(fragments).toBe(boulders * 3); // each boulder is a rubble pile
      expect(rocks.some((a) => Math.hypot(a.vel.x, a.vel.y) > T.asteroidDrift * 0.5)).toBe(true);
    }
  });

  it("is anchored to the range: rocks close at exactly the speed you fly, and the same seed lays out the same field at any throttle", () => {
    const survey = (throttle: Partial<Input>) => {
      const w = fieldWorld(33);
      const born = new Map<number, number[]>();
      let tracked: Asteroid | undefined, z0 = 0, d0 = 0, x0 = 0, t0 = 0, checked = false;
      while (w.distance < 900) {
        step(w, input(throttle), DT, T);
        w.events.length = 0;
        for (const a of w.asteroids) {
          if (!born.has(a.id)) born.set(a.id, [a.pos.x, a.pos.y, w.distance + a.pos.z, a.radius, a.vel.x, a.vel.y]);
        }
        if (!tracked) {
          tracked = w.asteroids.find((a) => a.parentId === null && Math.hypot(a.vel.x, a.vel.y) > 0.3);
          if (tracked) { z0 = tracked.pos.z; d0 = w.distance; x0 = tracked.pos.x; t0 = w.time; }
        } else if (!checked && w.time - t0 >= 2) {
          checked = true;
          expect(tracked.alive).toBe(true);
          expect(z0 - tracked.pos.z).toBeCloseTo(w.distance - d0, 6); // the scroll, and nothing else
          expect(tracked.pos.x - x0).toBeCloseTo(tracked.vel.x * (w.time - t0), 6); // plus its own slow drift
        }
      }
      expect(checked).toBe(true);
      return born;
    };
    const cruise = survey({}), boost = survey({ boost: 1 }), brake = survey({ brake: 1 });
    expect(cruise.size).toBeGreaterThan(100);
    for (const other of [boost, brake]) {
      let shared = 0;
      for (const [id, rock] of cruise) {
        const same = other.get(id);
        if (!same) continue;
        shared++;
        for (let k = 0; k < rock.length; k++) expect(same[k]).toBeCloseTo(rock[k], 6);
      }
      expect(shared).toBeGreaterThan(100);
    }
  });

  it("never builds a wall: over many seeds, at every throttle, no rock comes within a ship and a lane's width of the corridor's centre line", () => {
    const clear = T.shipRadius + T.fieldLaneRadius;
    const throttles: ((w: World, i: number) => Partial<Input>)[] = [
      () => ({}),
      () => ({ boost: 1 }),
      () => ({ brake: 1 }),
      (_w, i) => (i % 1080 < 360 ? { boost: 1 } : i % 1080 > 720 ? { brake: 1 } : {}),
    ];
    const lane = { x: 0, y: 0 };
    let tightest = Infinity, hits = 0, widest = 0, throughTheBox = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const w = fieldWorld(seed);
      const pilot = onTheLane(T, throttles[seed % throttles.length]);
      const crack = seed % 2 === 0; // on every other range, gunfire opens each boulder on its way in
      const past = new Set<number>();
      let inTheBox = 0;
      for (let i = 0; i < 22 * HZ; i++) {
        step(w, pilot(w, i), DT, T);
        for (const ev of w.events) if (ev.kind === "playerHit") hits++;
        w.events.length = 0;
        for (const a of w.asteroids) {
          if (crack && a.parentId === null && a.radius >= T.asteroidSplitRadius && a.pos.z < 170) hurtAsteroid(w, a, 1e9, a.pos.x, a.pos.y, a.pos.z);
          if (!a.alive) continue;
          laneAt(w, T, a.pos.z, lane);
          tightest = Math.min(tightest, Math.hypot(a.pos.x - lane.x, a.pos.y - lane.y) - a.radius);
          if (a.pos.z < 0 && !past.has(a.id)) {
            past.add(a.id);
            if (Math.abs(a.pos.x) < T.boxHalfWidth && Math.abs(a.pos.y) < T.boxHalfHeight) inTheBox++;
          }
        }
        if (i > 3 * HZ) {
          laneAt(w, T, 0, lane);
          widest = Math.max(widest, Math.hypot(w.ship.pos.x - lane.x, w.ship.pos.y - lane.y));
          // the corridor is inside the movement box, all of it
          expect(Math.abs(lane.x) + T.fieldLaneRadius).toBeLessThanOrEqual(T.boxHalfWidth);
          expect(Math.abs(lane.y) + T.fieldLaneRadius).toBeLessThanOrEqual(T.boxHalfHeight);
        }
      }
      expect(past.size, `seed ${seed}`).toBeGreaterThan(100); // a real field went by…
      expect(inTheBox, `seed ${seed}`).toBeGreaterThan(5); // …through the box, not just around it
      throughTheBox += inTheBox;
    }
    expect(throughTheBox).toBeGreaterThan(24 * 25);
    expect(tightest).toBeGreaterThanOrEqual(clear);
    expect(tightest).toBeLessThan(clear + 1.5); // and the lane is hemmed in: rock sits right at its edge
    expect(hits).toBe(0); // the pilot who keeps to it is never touched
    expect(widest).toBeLessThan(T.fieldLaneRadius * 0.5); // (and keeping to it takes no heroics, even flat out)
  });

  it("the lane is flyable: a boosting ship follows it with about half its stick, and it is the debris that marks it out", () => {
    const lane = { x: 0, y: 0 }, next = { x: 0, y: 0 };
    let steepest = 0, reach = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = fieldWorld(seed);
      for (let z = 0; z < 4000; z += 4) {
        laneAt(w, T, z, lane);
        laneAt(w, T, z + 4, next);
        steepest = Math.max(steepest, Math.hypot(next.x - lane.x, next.y - lane.y) / 4);
        reach = Math.max(reach, Math.abs(lane.x));
      }
    }
    expect(steepest * T.boostSpeed).toBeLessThan(T.lateralMaxSpeed * 0.6);
    expect(reach).toBeGreaterThan(T.boxHalfWidth * 0.3); // it wanders: the gap is something to find, not a tunnel down the middle

    // a pilot who never steers is not so lucky: on a fair share of ranges the field bites
    let bitten = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = fieldWorld(seed);
      if (of(fly(w, T, 22), "playerHit").some((h) => h.ev.source === "asteroid")) bitten++;
    }
    expect(bitten).toBeGreaterThanOrEqual(3);
  });

  it("a boulder is a rubble pile: gunfire cracks the shell and the fragments fly apart; a small rock just breaks", () => {
    const w = emptyWorld();
    const shell = spawnRock(w, 0, 0, 150, 8, T);
    expect(w.asteroids.length).toBe(4);
    const inside = w.asteroids.filter((a) => a.parentId === shell.id);
    expect(inside.length).toBe(3);
    for (const f of inside) {
      expect(f.radius).toBeLessThan(shell.radius * 0.6);
      expect(Math.hypot(f.pos.x - shell.pos.x, f.pos.y - shell.pos.y, f.pos.z - shell.pos.z) + f.radius).toBeLessThan(shell.radius * 1.02); // hidden inside it
    }
    const d0 = w.distance;
    fly(w, T, 0.5);
    for (const f of inside) expect(f.parentId).toBe(shell.id); // riding along, rigidly
    expect(150 - shell.pos.z).toBeCloseTo(w.distance - d0, 6);

    const shots = fly(w, T, 3, () => input({ gatlingHeld: true }), [], (w) => !shell.alive);
    expect(shell.alive).toBe(false);
    expect(of(shots, "asteroidHit").length).toBeGreaterThanOrEqual(Math.floor(shell.radius * T.asteroidHpPerRadius / T.gatlingDamage) - 1); // it took the whole shell's worth
    expect(of(shots, "asteroidBreak").map((b) => b.ev.radius)).toEqual([shell.radius]);
    fly(w, T, DT * 2);
    expect(inside.every((f) => f.alive && f.parentId === null)).toBe(true); // released
    for (const f of inside) expect(Math.hypot(f.vel.x, f.vel.y)).toBeCloseTo(T.asteroidSplitSpeed, 6);
    const pairs = [[0, 1], [1, 2], [0, 2]].map(([i, j]) => [inside[i], inside[j]]);
    for (const [a, b] of pairs) expect(Math.hypot(a.vel.x - b.vel.x, a.vel.y - b.vel.y)).toBeGreaterThan(T.asteroidSplitSpeed * 0.9); // each its own way
    fly(w, T, 1.5);
    for (const [a, b] of pairs) expect(Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y)).toBeGreaterThan(shell.radius); // the pile has come apart

    const w2 = emptyWorld();
    const pebble = spawnRock(w2, 0, 0, 150, T.asteroidSplitRadius - 0.5, T);
    expect(w2.asteroids.length).toBe(1);
    const ev = fly(w2, T, 3, () => input({ gatlingHeld: true }), [], () => !pebble.alive);
    expect(of(ev, "asteroidBreak").length).toBe(1);
    fly(w2, T, 0.2);
    expect(w2.asteroids.length).toBe(0);
  });

  it("explosives vaporise a rubble pile whole, and pay for it", () => {
    const w = emptyWorld();
    spawnRock(w, 0, 0, 160, 8, T);
    const log = fly(w, T, 1.5, (_w, i) => input({ artilleryPressed: i === 0 }));
    expect(of(log, "artyImpact").length).toBe(1);
    expect(of(log, "asteroidBreak").length).toBe(4);
    expect(w.asteroids.length).toBe(0);
    expect(w.score).toBeGreaterThan(0);
  });

  it("closes when its time is up: seeding stops, the last rocks drift out behind, and it can open again", () => {
    const w = emptyWorld(5);
    w.mission.fieldUntil = w.mission.t + 4;
    fly(w, T, 4.5);
    const seeded = shells(w).length;
    expect(Math.abs(seeded - (4 * T.cruiseSpeed) / T.asteroidEveryMeters)).toBeLessThanOrEqual(2);
    expect(w.mission.fieldCarry).toBe(-1);
    const top = Math.max(...w.asteroids.map((a) => a.id));
    fly(w, T, 1.5);
    expect(Math.max(...w.asteroids.map((a) => a.id))).toBe(top); // nothing new
    fly(w, T, (T.enemySpawnZ + 120) / T.cruiseSpeed);
    expect(w.asteroids.length).toBe(0); // all of it behind, and gone

    w.mission.fieldUntil = w.mission.t + 2;
    fly(w, T, 2.5);
    expect(Math.abs(shells(w).length - (2 * T.cruiseSpeed) / T.asteroidEveryMeters)).toBeLessThanOrEqual(2); // no burst of catching up
    for (const a of w.asteroids) expect(a.pos.z).toBeGreaterThan(T.enemySpawnZ - 2.5 * T.cruiseSpeed - 1);
  });

  it("in the sortie the rocks gather while the last formations come through, and are gone before the frigate", () => {
    const { log } = idleSortie();
    const debris = of(log, "phase").find((p) => p.ev.name === "DEBRIS FIELD")!.t;
    const w = sortie(SEED);
    fly(w, T, debris - 6);
    expect(w.asteroids.length).toBe(0); // open space until shortly before the banner
    fly(w, T, 6);
    expect(w.asteroids.length).toBeGreaterThan(40);
    const nearest = Math.min(...w.asteroids.map((a) => a.pos.z));
    expect(nearest).toBeLessThan(80); // the first rocks reach the ship as the banner goes up
    expect(nearest).toBeGreaterThan(-20);
    expect(w.enemies.some((e) => e.kind === "dart")).toBe(true);

    const late = resume(65.5);
    expect(late.asteroids.length).toBe(0);
    expect(late.enemies.some((e) => e.kind === "mine")).toBe(false);
  });
});

describe("mine clusters in the field", () => {
  it("the first sits square on the lane; the others leave its centre line clear of every fuse, at any throttle", () => {
    const lane = { x: 0, y: 0 };
    const throttles: ((w: World, i: number) => Partial<Input>)[] = [() => ({}), () => ({ boost: 1 }), () => ({ brake: 1 })];
    for (let seed = 1; seed <= 9; seed++) {
      const w = sortie(seed);
      const pilot = onTheLane(T, throttles[seed % throttles.length]);
      const clusterOf = new Map<number, number>();
      const armed = new Set<number>();
      let clusters = 0, rocksHit = 0;
      for (let i = 0; i < 70 * HZ && w.mission.phase !== "INTERCEPTORS"; i++) {
        step(w, pilot(w, i), DT, T);
        const born = w.events.filter((ev): ev is Of<"enemySpawn"> => ev.kind === "enemySpawn" && ev.enemy === "mine");
        for (const ev of w.events) if (ev.kind === "playerHit" && ev.source === "asteroid") rocksHit++;
        w.events.length = 0;
        if (born.length > 0) {
          clusters++;
          for (const ev of born) clusterOf.set(ev.id, clusters);
          const centre = w.enemies.find((e) => e.id === born[0].id)!.pos; // the mine in the middle
          laneAt(w, T, centre.z, lane);
          const off = Math.hypot(centre.x - lane.x, centre.y - lane.y);
          if (clusters === 1) expect(off).toBeLessThan(1e-6); // square on it: shoot it, shell it, or brake and let it burst
          else expect(off).toBeGreaterThan(T.mineTriggerRadius + T.mineSpacing); // beside it
          for (const a of w.asteroids) {
            // room was made for it among the rocks
            expect(Math.hypot(a.pos.x - centre.x, a.pos.y - centre.y, a.pos.z - centre.z)).toBeGreaterThanOrEqual(a.radius + T.mineSpacing * 1.6 - 1e-6);
          }
        }
        for (const e of w.enemies) if (e.kind === "mine" && e.fuse > 0) armed.add(clusterOf.get(e.id)!);
      }
      expect(clusters, `seed ${seed}`).toBe(3);
      expect([...armed], `seed ${seed}`).toEqual([1]);
      expect(rocksHit, `seed ${seed}`).toBe(0);
    }
  });

  it("a thread of darts down the lane splits around a pilot who is flying it", () => {
    const w = sortie(SEED);
    const pilot = onTheLane(T);
    let rams = 0, broke = 0, threads = 0;
    for (let i = 0; i < 70 * HZ && w.mission.phase !== "INTERCEPTORS"; i++) {
      step(w, pilot(w, i), DT, T);
      for (const ev of w.events) {
        if (ev.kind === "playerHit" && ev.source === "ram") rams++;
        if (ev.kind === "enemySpawn" && ev.enemy === "dart" && w.mission.phase === "DEBRIS FIELD") threads++;
      }
      w.events.length = 0;
      for (const e of w.enemies) if (e.brain === "thread" && e.state === DART.breaking && e.stateT <= DT * 1.5) broke++;
    }
    expect(threads).toBeGreaterThan(8);
    expect(broke).toBeGreaterThan(8);
    expect(rams).toBe(0);
  });
});
