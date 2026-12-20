// ─────────────────────────────────────────────────────────────────────────────
// world.ts — the game STATE, as plain data. No Three.js here on purpose.
//
// Systems mutate this; the renderer only reads it. Because it's engine-free,
// the whole simulation can later be run headless in Node for logic tests, or
// rendered by text, or ported into Godot — exactly the causal/perceptual split.
// ─────────────────────────────────────────────────────────────────────────────

export interface Vec2 { x: number; y: number; }

export interface Ship {
  pos: Vec2; // position inside the movement box (world units)
  prevPos: Vec2; // position one sim tick ago (for render interpolation)
  vel: Vec2; // lateral velocity
  roll: number; // current visual bank (radians)
  prevRoll: number;
  pitch: number; // current visual pitch (radians)
  prevPitch: number;
  rolling: boolean; // barrel roll in progress
  rollT: number; // 0..1 progress through the current barrel roll
  rollDir: number; // -1 / +1
  rollCd: number; // cooldown timer
}

export type ProjectileKind = "gatling" | "artillery" | "rocket";

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  pos: { x: number; y: number; z: number }; // z is distance ahead of the ship
  prev: { x: number; y: number; z: number };
  vel: { x: number; y: number; z: number };
  life: number;
  homingId: number | null; // rockets steer toward this enemy
  aoeRadius: number; // 0 for gatling tracers
  damage: number;
  detonated: boolean;
}

export interface Enemy {
  id: number;
  pos: { x: number; y: number; z: number }; // z = distance ahead (decreases as you fly)
  prev: { x: number; y: number; z: number };
  baseX: number;
  baseY: number;
  hp: number;
  alive: boolean;
  phase: number; // for weaving
  hitFlash: number;
}

export interface Weapons {
  // gatling
  gatlingSpool: number; // 0..1 current RPM ramp
  gatlingCd: number; // time until next round
  heat: number; // 0..1
  overheated: boolean; // true = locked out until fully cooled
  // artillery
  artilleryReload: number; // seconds remaining (0 = ready)
  artilleryEject: number; // >0 = counting down to the casing-eject ping; <=0 idle
  // rockets
  rockets: number; // rounds in reserve
  rocketRegen: number; // seconds accumulated toward the next rocket
}

// ── Authoritative event log ──
// Systems push events; the audio + FX layer drains them each frame. This is the
// causal/perceptual split from the design doc: logic emits *what happened*, and
// the perceptual layer decides how it sounds/looks.
export type GameEventKind =
  | "gatling" | "artyLaunch" | "artyImpact" | "shellEject"
  | "rocketLaunch" | "rocketImpact" | "overheat";
export interface GameEvent {
  kind: GameEventKind;
  x?: number; y?: number; z?: number;
}

export interface LockState {
  targetId: number | null;
  progress: number; // 0..1 acquisition
  locked: boolean;
}

export interface World {
  time: number; // seconds elapsed (sim)
  distance: number; // total forward distance travelled
  speed: number; // current forward speed (chases target)
  ship: Ship;
  weapons: Weapons;
  lock: LockState;
  projectiles: Projectile[];
  enemies: Enemy[];
  events: GameEvent[]; // drained by the audio/FX layer each frame
  nextId: number;
  lastSpawnDistance: number;
  score: number;
}

export function createWorld(): World {
  return {
    time: 0,
    distance: 0,
    speed: 60,
    ship: {
      pos: { x: 0, y: 0 },
      prevPos: { x: 0, y: 0 },
      vel: { x: 0, y: 0 },
      roll: 0,
      prevRoll: 0,
      pitch: 0,
      prevPitch: 0,
      rolling: false,
      rollT: 0,
      rollDir: 1,
      rollCd: 0,
    },
    weapons: {
      gatlingSpool: 0,
      gatlingCd: 0,
      heat: 0,
      overheated: false,
      artilleryReload: 0,
      artilleryEject: 0,
      rockets: 2,
      rocketRegen: 0,
    },
    lock: { targetId: null, progress: 0, locked: false },
    projectiles: [],
    enemies: [],
    events: [],
    nextId: 1,
    lastSpawnDistance: 0,
    score: 0,
  };
}
