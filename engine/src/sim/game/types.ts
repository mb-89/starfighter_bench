// sim/game/types.ts — the state of a level in play, as plain JSON (it lives in the World,
// so the recorder clones it and replays it exactly).
//
// Coordinates: x right, y up, `a` = distance along the level's track (ahead = larger).
// The ship is at (ship.x, ship.y, a = g.d). On screen / in the renderer, a thing at `a`
// is at z = g.d − a (ahead is −z), the same frame the ship is drawn in.

import type { Energy, Split } from "../energy/index.ts";

export interface Foe {
  id: number;
  t: string; // kind: rock, fighter, dart, gunboat, polar, turret, wall, boss, part
  x: number; y: number; a: number;
  vx: number; vy: number; va: number; // va: along the track, world frame (the ship moves at w.speed)
  hp: number; max: number; r: number;
  age: number; // ticks alive
  cd: number; // ticks to the next shot
  st: number; // hold distance ahead / state
  ph: number; // phase (weave, seed)
  pol: number; // charged shots: 1 blue, 2 violet
  ax: number; ay: number; // anchor
  pts: number; // score when destroyed
  host: number; // boss part: the boss's id
  hist: number[]; // last positions, x y a triples (for the ping's trails)
  hit: number; // ticks since the last hit taken (for a flash)
}

export interface Shot { x: number; y: number; a: number; vx: number; vy: number; va: number; dmg: number; life: number; k: number }
export interface Missile { x: number; y: number; a: number; vx: number; vy: number; va: number; tgt: number; life: number; trail: number[] }
export interface Drone { x: number; y: number; a: number; tx: number; ty: number; ta: number; back: boolean; split: Split }
export interface Fx { k: string; x: number; y: number; a: number; t: number; s: number; x2?: number; y2?: number; a2?: number }

export interface Game {
  r: number; // rng state
  seed: number;
  tick: number; // ticks in the level
  d: number; pd: number; // where the ship is along the track (and last tick)
  e: Energy;
  hull: number; // 0…100
  score: number;
  foes: Foe[];
  shots: Shot[]; // the ship's rounds
  eb: Shot[]; // enemy rounds; k = kind (energy SMALL / BLUE / VIOLET / HEAVY)
  mis: Missile[];
  drones: Drone[];
  fx: Fx[];
  nid: number;
  // level cursor
  wave: number;
  field: number[]; // next a per rock field
  turret: number[]; // next a per turret row
  boss: number; // the boss's id once it is there, −1 after it is destroyed
  bossMax: number;
  bossT: number; // ticks since the boss arrived
  won: boolean;
  lost: boolean;
  endT: number; // ticks since the level ended
  // weapons
  btn: number; // last tick's buttons (to find presses and releases)
  gunCd: number;
  gunSide: number;
  pol: number; // shield polarity, 1 blue / 2 violet
  shHold: number; // ticks the shield button has been held
  rail: number; // railgun charge, relative to the shield bar
  misN: number; // rockets ready (0…6)
  misT: number; // ticks to the next rocket
  locks: number[]; // foe ids locked
  lockT: number; // ticks the locks stay
  ping: number; // ticks the missile button has been held (0 = up)
  pingFade: number; // ticks the trails stay after the ping
  misFired: boolean; // this press fired; it does not ping
  // counters for sound and the result (never read by the sim's rules)
  ev: { shots: number; kills: number; hits: number; rail: number; locks: number; launch: number; flak: number; overheat: number; drone: number; wall: number };
  deaths: number;
}
