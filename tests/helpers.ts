// Shared helpers for the headless sim tests: a world, a neutral stick, and a way
// to run exact 120 Hz steps while collecting the GameEvents each step emitted.
import { createWorld, type World, type GameEvent, type Enemy, type EnemyKind } from "../src/world.ts";
import { neutralInput, type Input } from "../src/input.ts";
import { TUNING, type Tuning } from "../src/tuning.ts";
import { step } from "../src/systems/step.ts";

export const HZ = 120;
export const DT = 1 / HZ;

export function tuning(over: Partial<Tuning> = {}): Tuning {
  return { ...TUNING, ...over };
}

/** A sortie-mode world with nothing in it (no director spawns unless `mode` says so). */
export function emptyWorld(seed = 1234): World {
  const w = createWorld(seed);
  w.mission.mode = "results"; // inert mode: the director spawns nothing, the ship still flies
  w.mission.complete = true;
  return w;
}

export function input(over: Partial<Input> = {}): Input {
  return { ...neutralInput(), ...over };
}

/**
 * Run `seconds` of sim. `inp` may be a fixed input or a function of the tick index.
 * Edge inputs given as a fixed object are applied on the FIRST step only (like the real loop).
 */
export function run(w: World, T: Tuning, seconds: number, inp: Input | ((i: number, w: World) => Input) = input()): GameEvent[] {
  const events: GameEvent[] = [];
  const n = Math.round(seconds * HZ);
  for (let i = 0; i < n; i++) {
    let cur: Input;
    if (typeof inp === "function") cur = inp(i, w);
    else if (i === 0) cur = inp;
    else cur = { ...inp, artilleryPressed: false, rocketPressed: false, rollLeft: false, rollRight: false };
    step(w, cur, DT, T);
    for (const ev of w.events) events.push(ev);
    w.events.length = 0;
  }
  return events;
}

export function count(events: GameEvent[], kind: GameEvent["kind"]): number {
  let n = 0;
  for (const e of events) if (e.kind === kind) n++;
  return n;
}

/** Drop a motionless practice target into the world (brain "static": the AI leaves it alone). */
export function target(w: World, x: number, y: number, z: number, hp = 2, kind: EnemyKind = "dart", radius = 2.6): Enemy {
  const e: Enemy = {
    id: w.nextId++, kind,
    pos: { x, y, z }, prev: { x, y, z }, vel: { x: 0, y: 0, z: 0 },
    hp, maxHp: hp, radius, alive: true, age: 0,
    brain: "static", state: 0, stateT: 0, phase: 0, seed: 0.5,
    anchor: { x, y, z }, slot: { x: 0, y: 0 }, fireCd: 1e9, burst: 0, fuse: 0,
    armored: false, lockable: true, parentId: null, score: 100, hitFlash: 0,
  };
  w.enemies.push(e);
  return e;
}
