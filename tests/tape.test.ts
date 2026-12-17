// The flight tape's promises: stepping backward lands on the EXACT earlier world
// (not an approximation), stepping forward through the past re-flies what
// happened, taking the stick in the past cuts the old future off, and the replay
// loop re-flies the same inputs — under whatever tuning is live right now.
import { describe, it, expect, beforeEach } from "vitest";
import { makeTick, startSortie, rewind, seek, toggleReplay, SIM_HZ, type Presenter } from "../src/loop.ts";
import { store, resetWorld, applySnapshot, takeSnapshot } from "../src/store.ts";
import { consumeEdges, touchStick, touchHold, touchTap } from "../src/input.ts";
import { KEY_EVERY, TAPE_SECONDS } from "../src/tape.ts";
import type { World } from "../src/world.ts";

const presenter: Presenter = { event: () => {}, frame: () => {} };
const DT = 1 / SIM_HZ;
let firing = false;

/** The world as comparable text (the event list is perceptual plumbing, not state). */
function print(w: World): string {
  return JSON.stringify({ ...w, events: [] });
}

function fresh() {
  resetWorld(42);
  store.tape = null;
  store.time.scale = 1; store.time.paused = false; store.time.pendingSteps = 0;
  store.settings.autopilot = false;
  store.overrides = { autopilotIdleSeconds: 0, autopilotOnBlur: false, replaySeconds: 2 }; // a human is "flying"
  store.overrideRev += 1;
  touchStick(0, 0); touchHold("gatling", false); touchHold("boost", false); touchHold("brake", false);
  firing = false;
  consumeEdges();
  startSortie(42);
  store.world.mission.mode = "results"; // inert director: an empty sky
  store.world.mission.complete = true;
  store.world.events.length = 0;
}

function handsOff() {
  touchStick(0, 0); touchHold("gatling", false); touchHold("boost", false);
  firing = false;
}

/** Fly `ticks` sim steps with a busy, varied stick. Returns the world's text at every tick on the way. */
function fly(tick: ReturnType<typeof makeTick>, ticks: number, log?: Map<number, string>) {
  for (let i = 0; i < ticks; i++) {
    const t = store.world.tick;
    touchStick(Math.sin(t * 0.031), Math.cos(t * 0.017) * 0.8);
    // (the trigger stays down from the first tick: on the debrief card — the inert
    // mode these tests fly in — a fresh press of "fire" means "fly again")
    if (i === 0 && !firing) { touchHold("gatling", true); firing = true; }
    touchHold("boost", t % 400 > 300);
    if (t % 190 === 7) touchTap("rollL");
    if (t % 260 === 11) touchTap("artillery");
    log?.set(t, print(store.world));
    const before = store.world.tick;
    while (store.world.tick === before) tick(presenter, DT); // exactly one sim step
  }
  log?.set(store.world.tick, print(store.world));
}

describe("flight tape", () => {
  beforeEach(fresh);

  it("steps backward one tick at a time onto the exact earlier world, across keyframes", () => {
    const tick = makeTick();
    const log = new Map<number, string>();
    fly(tick, KEY_EVERY * 3 + 17, log);
    const present = store.world.tick;
    for (let back = 1; back <= KEY_EVERY * 2 + 5; back++) {
      rewind(1);
      tick(presenter, DT);
      expect(store.world.tick).toBe(present - back);
      expect(print(store.world)).toBe(log.get(present - back));
    }
    expect(store.time.paused).toBe(true); // going back auto-pauses, like the single step forward
  });

  it("stepping forward through the past re-flies the tape and lands on the same present", () => {
    const tick = makeTick();
    const log = new Map<number, string>();
    fly(tick, 300, log);
    const present = store.world.tick;
    rewind(200);
    tick(presenter, DT);
    expect(store.world.tick).toBe(present - 200);
    handsOff(); // hands off: the TAPE flies
    for (let i = 0; i < 200; i++) {
      store.time.pendingSteps = 1;
      tick(presenter, DT);
      expect(print(store.world)).toBe(log.get(store.world.tick));
    }
    expect(store.world.tick).toBe(present);
    expect(store.tape!.end).toBe(present); // nothing was cut
  });

  it("a rewind never leaves the tape, however far it is asked to go", () => {
    const tick = makeTick();
    fly(tick, 100);
    const begin = store.tape!.begin;
    rewind(100000);
    tick(presenter, DT);
    expect(store.world.tick).toBe(begin);
  });

  it("taking the stick in the past cuts the old future off", () => {
    const tick = makeTick();
    const log = new Map<number, string>();
    fly(tick, 300, log);
    const present = store.world.tick;
    rewind(120);
    tick(presenter, DT);
    store.time.paused = false; // resume: the pilot flies from here
    handsOff();
    touchStick(-1, 0);
    for (let i = 0; i < 60; i++) tick(presenter, DT);
    expect(store.tape!.end).toBe(store.world.tick);
    expect(store.world.tick).toBeLessThan(present);
    expect(print(store.world)).not.toBe(log.get(store.world.tick)); // a different flight this time
  });

  it("the replay loop re-flies the last seconds of stick and starts over", () => {
    const tick = makeTick();
    const log = new Map<number, string>();
    fly(tick, 400, log);
    const present = store.world.tick;
    handsOff();
    const said = toggleReplay();
    expect(said).toMatch(/replaying/);
    const tape = store.tape!;
    expect(tape.loop).toBe(true);
    expect(tape.loopEnd).toBe(present);
    expect(tape.loopStart).toBe(present - 2 * SIM_HZ); // replaySeconds: 2
    expect(store.world.tick).toBe(tape.loopStart);
    expect(print(store.world)).toBe(log.get(tape.loopStart));
    // one full lap: same inputs, same tuning → the same flight, tick for tick
    let laps = 0, last = store.world.tick, guard = 0;
    while (laps < 2 && guard++ < 5000) {
      tick(presenter, DT);
      const now = store.world.tick;
      if (now > last) expect(print(store.world)).toBe(log.get(now));
      if (now < last) laps++;
      expect(now).toBeLessThanOrEqual(present);
      last = now;
    }
    expect(laps).toBe(2);
    // leaving the loop hands the stick back wherever the replay is
    expect(toggleReplay()).toMatch(/you have the stick/);
    const at = store.world.tick;
    for (let i = 0; i < 10; i++) tick(presenter, DT);
    expect(store.tape!.end).toBe(store.world.tick);
    expect(store.world.tick).toBeGreaterThan(at);
  });

  it("the same stick under edited tuning is a different flight — the point of the loop", () => {
    const tick = makeTick();
    const log = new Map<number, string>();
    fly(tick, 400, log);
    const present = store.world.tick;
    handsOff();
    toggleReplay();
    store.overrides = { ...store.overrides, lateralAccel: 40 }; // someone saved tuning.ts
    store.overrideRev += 1;
    let guard = 0;
    while (store.world.tick < present && guard++ < 5000) tick(presenter, DT);
    expect(store.world.tick).toBe(present);
    const then = JSON.parse(log.get(present)!) as World;
    expect(Math.abs(store.world.ship.pos.x - then.ship.pos.x)).toBeGreaterThan(0.5);
  });

  it("keeps the last TAPE_SECONDS and forgets what is older", () => {
    const tick = makeTick();
    fly(tick, (TAPE_SECONDS + 3) * SIM_HZ);
    const tape = store.tape!;
    const present = store.world.tick;
    expect(tape.end).toBe(present);
    expect(present - tape.begin).toBeLessThanOrEqual(TAPE_SECONDS * SIM_HZ);
    expect(present - tape.begin).toBeGreaterThan((TAPE_SECONDS - 1) * SIM_HZ);
    expect(seek(tape.begin)).toBe(true);
    expect(store.world.tick).toBe(tape.begin);
  });

  it("a restart or a loaded state starts a fresh tape", () => {
    const tick = makeTick();
    fly(tick, 200);
    const snap = JSON.stringify(takeSnapshot());
    fly(tick, 100);
    expect(applySnapshot(snap, { worldOnly: true })).toBe(true);
    tick(presenter, DT);
    const tape = store.tape!;
    expect(tape.end - tape.begin).toBeLessThanOrEqual(2); // only what was flown since the load
    startSortie(7);
    store.world.mission.mode = "results";
    tick(presenter, DT);
    expect(store.tape!.begin).toBe(store.tape!.end - (store.world.tick - store.tape!.begin));
    expect(store.tape!.end - store.tape!.begin).toBeLessThanOrEqual(2);
    expect(toggleReplay()).toMatch(/nothing recorded/);
  });
});
