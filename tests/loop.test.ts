// The loop's promises: a fixed 120 Hz sim that is independent of the display's
// refresh rate, and edge inputs that fire exactly once per press no matter how
// many sim steps a rendered frame happens to contain (0 at 240 Hz, 2 at 60 Hz).
import { describe, it, expect, beforeEach } from "vitest";
import { makeTick, startSortie, SIM_HZ, parseTuningDoc, tuningDoc, TUNING, type Presenter } from "../src/loop.ts";
import { store, resetWorld } from "../src/store.ts";
import { latchPress, consumeEdges } from "../src/input.ts";
import type { GameEvent } from "../src/world.ts";

function harness() {
  const events: GameEvent[] = [];
  const presenter: Presenter = { event: (ev) => { events.push(ev); }, frame: () => {} };
  return { events, presenter, tick: makeTick() };
}

function fresh() {
  resetWorld(42);
  store.time.scale = 1; store.time.paused = false; store.time.pendingSteps = 0;
  store.settings.autopilot = false;
  store.overrides = { autopilotIdleSeconds: 0, autopilotOnBlur: false }; // a human is "flying"
  store.overrideRev += 1;
  consumeEdges();
  startSortie(42);
  store.world.mission.mode = "results"; // inert director: an empty sky
  store.world.mission.complete = true;
  store.world.events.length = 0;
}

describe("fixed timestep", () => {
  beforeEach(fresh);

  for (const hz of [30, 60, 120, 144, 165, 240]) {
    it(`advances ${SIM_HZ} steps per second on a ${hz} Hz display`, () => {
      const { tick, presenter } = harness();
      const start = store.world.tick;
      for (let i = 0; i < hz * 2; i++) tick(presenter, 1 / hz);
      const steps = store.world.tick - start;
      expect(Math.abs(steps - SIM_HZ * 2)).toBeLessThanOrEqual(1);
    });

    it(`one artillery press = one shell on a ${hz} Hz display`, () => {
      const { tick, presenter, events } = harness();
      for (let i = 0; i < 5; i++) tick(presenter, 1 / hz);
      latchPress("artillery");
      for (let i = 0; i < hz; i++) tick(presenter, 1 / hz);
      expect(events.filter((e) => e.kind === "artyLaunch").length).toBe(1);
      expect(events.filter((e) => e.kind === "artyDenied").length).toBe(0);
    });
  }

  it("a press made on a frame with zero sim steps is not lost", () => {
    const { tick, presenter, events } = harness();
    store.clock.acc = 0;
    latchPress("rollL");
    const before = store.world.tick;
    tick(presenter, 0.001); // far less than one 120 Hz step
    expect(store.world.tick).toBe(before); // nothing simulated on that frame…
    for (let i = 0; i < 4; i++) tick(presenter, 0.004);
    expect(events.filter((e) => e.kind === "rollStart").length).toBe(1); // …and the press still landed
  });

  it("clamps a huge frame gap instead of spiralling", () => {
    const { tick, presenter } = harness();
    const start = store.world.tick;
    tick(presenter, 5); // the tab was in the background
    expect(store.world.tick - start).toBeLessThanOrEqual(SIM_HZ * 0.05 + 1);
  });
});

describe("time control", () => {
  beforeEach(fresh);

  it("pause freezes the sim; each pending step advances exactly one tick", () => {
    const { tick, presenter } = harness();
    store.time.paused = true;
    const start = store.world.tick;
    for (let i = 0; i < 30; i++) tick(presenter, 1 / 60);
    expect(store.world.tick).toBe(start);
    store.time.pendingSteps = 1;
    tick(presenter, 1 / 60);
    expect(store.world.tick).toBe(start + 1);
    store.time.pendingSteps = 3;
    tick(presenter, 1 / 60);
    expect(store.world.tick).toBe(start + 4);
  });

  for (const scale of [0.1, 0.25, 0.5, 2, 4]) {
    it(`${scale}× runs ${scale}× as many identical steps`, () => {
      const { tick, presenter } = harness();
      store.time.scale = scale;
      const start = store.world.tick;
      for (let i = 0; i < 120; i++) tick(presenter, 1 / 60);
      expect(Math.abs(store.world.tick - start - SIM_HZ * 2 * scale)).toBeLessThanOrEqual(1);
    });
  }
});

describe("tuning.ts as documentation", () => {
  it("every number in the file shows up in exactly one section of the live panel", () => {
    const keys = tuningDoc.flatMap((s) => s.entries.map((e) => e.key));
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of Object.keys(TUNING)) expect(keys, `tuning key ${k} missing from the panel`).toContain(k);
    expect(tuningDoc.length).toBeGreaterThan(8);
  });

  it("reads section titles and comments", () => {
    const doc = parseTuningDoc("  // ── Forward motion (the rig) ──\n  cruiseSpeed: 60, // world units / second\n");
    expect(doc[0].title).toBe("Forward motion");
    expect(doc[0].entries[0]).toEqual({ key: "cruiseSpeed", comment: "world units / second" });
  });
});
