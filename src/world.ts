// ─────────────────────────────────────────────────────────────────────────────
// world.ts — the game STATE, as plain data. No Three.js here on purpose.
//
// Systems mutate this; the renderer only reads it. Because it's engine-free,
// the whole simulation runs headless in Node (see scripts/sim-test.ts), which is
// how the mission is balance-tested without a browser.
//
// Coordinates are RAIL-RELATIVE: the ship sits at z = 0 and moves in x/y inside
// a box; +z is "ahead". Anything fixed in space simply has vel.z = -speed.
// ─────────────────────────────────────────────────────────────────────────────

export interface Vec2 { x: number; y: number; }
export interface Vec3 { x: number; y: number; z: number; }

/** attract = the title-screen demo (bot flies, nobody dies). */
export type Mode = "attract" | "playing" | "dying" | "dead" | "victory";

export interface Ship {
  pos: Vec2; // position inside the movement box (world units)
  prevPos: Vec2; // position one sim tick ago (for render interpolation)
  vel: Vec2; // lateral velocity
  roll: number; // current visual bank (radians)
  prevRoll: number;
  pitch: number; // current visual pitch (radians)
  prevPitch: number;
  aimYaw: number; // where the nose points; shots follow this
  aimPitch: number;
  prevAimYaw: number;
  prevAimPitch: number;
  rolling: boolean; // barrel roll in progress
  rollT: number; // 0..1 progress through the current barrel roll
  rollDir: number; // -1 / +1
  rollCd: number; // cooldown timer
}

export interface Player {
  hull: number;
  shield: number;
  shieldDelay: number; // seconds until the shield starts recharging
  shieldDown: boolean; // true from break until it recharges a little
  energy: number; // 0..1 boost reserve
  energyDelay: number;
  boosting: boolean;
  invuln: number; // seconds of post-hit grace
  alive: boolean;
  deadT: number; // seconds since death (drives the wreck spin + fade)
  hitT: number; // seconds since the last hit (HUD flash)
}

export type ProjectileKind = "gatling" | "artillery" | "rocket" | "deflect";

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3;
  life: number;
  age: number;
  homingId: number; // rockets steer toward this enemy (0 = none)
  aoeRadius: number; // 0 for gatling tracers
  damage: number;
  detonated: boolean;
}

/** Enemy fire. Not shootable — dodge it, or roll to bat it back. */
export interface Bolt {
  id: number;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3;
  life: number;
  damage: number;
  radius: number;
  hue: number; // 0 = standard, 1 = heavy (boss)
}

export type EnemyKind =
  | "drone" | "interceptor" | "gunship" | "mine" | "asteroid" | "missile"
  | "bossPod" | "boss";

export const ENEMY_KINDS: EnemyKind[] = [
  "drone", "interceptor", "gunship", "mine", "asteroid", "missile", "bossPod", "boss",
];

export interface Enemy {
  id: number;
  kind: EnemyKind;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3; // rail-frame velocity, derived each tick (used for lead + facing)
  hp: number;
  maxHp: number;
  radius: number;
  alive: boolean;
  hitFlash: number;
  age: number;
  state: number; // behaviour state machine (see systems/enemies.ts)
  stateT: number;
  // flight path: quadratic bezier from -> ctrl -> hold, then exit
  from: Vec3;
  ctrl: Vec3;
  hold: Vec3;
  exit: Vec3;
  enterDur: number;
  holdDur: number;
  loops: number; // interceptors come around this many more times
  phase: number;
  fireCd: number;
  burst: number;
  face: number; // +1 nose toward the player, -1 away (smoothed)
  spin: number; // free-running angle (tumble, ring angle, corkscrew)
  parent: number; // boss pods point at their core
  slot: number;
  wave: boolean; // counts toward "wave cleared"
  shielded: boolean; // takes no damage (boss core while pods live)
  fuse: number; // >0 = counting down to a chain detonation
  size: number; // asteroid size class 1..3
  variant: number; // model variant
}

export type PickupKind = "repair" | "rocket" | "ring";

export interface Pickup {
  id: number;
  kind: PickupKind;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3;
  life: number;
  chain: number; // ring index within its run
}

export interface Weapons {
  // gatling
  gatlingSpool: number; // 0..1 current RPM ramp
  gatlingCd: number; // time until next round
  heat: number; // 0..1
  overheated: boolean; // true = locked out until fully cooled
  // artillery
  artilleryReload: number; // seconds remaining (0 = ready)
  artilleryEject: number; // >0 = counting down to the casing-eject ping
  // rockets
  rockets: number; // rounds in reserve
  rocketRegen: number; // seconds accumulated toward the next rocket
  salvo: number[]; // target ids queued for launch
  salvoCd: number;
  salvoSide: number;
}

// ── Authoritative event log ──
// Systems push events; the audio + FX + HUD layers drain them each frame.
// Logic emits *what happened*; the perceptual layer decides how it looks/sounds.
export type GameEventKind =
  | "gatling" | "artyLaunch" | "artyImpact" | "shellEject"
  | "rocketLaunch" | "rocketImpact" | "overheat" | "cooled" | "denied"
  | "enemyHit" | "enemyDie" | "enemyFire" | "shieldPing"
  | "playerHit" | "shieldBreak" | "shieldUp" | "playerDie"
  | "roll" | "deflect" | "boostOn" | "boostOff"
  | "lock" | "pickup" | "ringPass" | "ringMiss" | "ringPerfect"
  | "score" | "comboUp" | "comboLost"
  | "say" | "sector" | "gateSpawn" | "warpStart" | "warpMid" | "warpEnd"
  | "mineArm" | "missileLaunch"
  | "bossSpawn" | "bossPhase" | "bossCharge" | "bossBeam" | "bossBeamEnd"
  | "bossDying" | "bossBoom" | "bossDie" | "victory";

export interface GameEvent {
  kind: GameEventKind;
  x?: number; y?: number; z?: number;
  a?: number; // event-specific scalar (size, amount, index…)
  b?: number; // second scalar
  s?: string; // text payload
  s2?: string;
}

export interface LockEntry { id: number; p: number; locked: boolean; }

export interface LockState {
  aimId: number; // enemy nearest the nose (gatling assist + reticle range)
  locks: LockEntry[]; // rocket locks, painted by sweeping the nose
}

export interface Pending { at: number; e: Enemy; }

export interface Director {
  script: number; // 0 = mission, 1 = attract loop
  step: number;
  wait: number; // seconds left on a wait/clear step
  started: boolean; // current step has run its one-shot setup
  sector: number;
  astSpacing: number; // metres between asteroid spawns (0 = off)
  astAcc: number;
  mineSpacing: number; // metres between mine clusters (0 = off)
  mineAcc: number;
  pending: Pending[];
  gateZ: number; // >0 = a slipgate is approaching at this z
  warpT: number; // >=0 while jumping (seconds into the jump), -1 otherwise
  cruiseMul: number;
  ringRun: number; // id of the current ring run
  ringHits: number;
  ringTotal: number;
  endT: number; // counts up after the boss dies
}

export interface Boss {
  id: number; // core enemy id, 0 = no boss
  phase: number; // 1 pods, 2 core exposed, 3 enraged, 4 dying
  t: number;
  attack: number; // index into the phase's attack cycle
  attackT: number; // time inside the current attack
  cycle: number;
  beam: number; // 0 off, 1 charging, 2 firing
  beamT: number;
  beamX: number;
  beamY: number;
  open: number; // 0..1 armour petals
  dyingT: number;
}

export interface Stats {
  score: number;
  combo: number;
  comboT: number;
  mult: number;
  maxCombo: number;
  kills: number;
  shots: number;
  hits: number;
  damage: number;
}

export interface World {
  mode: Mode;
  seed: number; // rng state
  time: number; // seconds elapsed (sim)
  distance: number; // total forward distance travelled
  speed: number; // current forward speed (chases target)
  ship: Ship;
  player: Player;
  weapons: Weapons;
  lock: LockState;
  projectiles: Projectile[];
  bolts: Bolt[];
  enemies: Enemy[];
  pickups: Pickup[];
  director: Director;
  boss: Boss;
  stats: Stats;
  events: GameEvent[]; // drained by the audio/FX layer each frame
  nextId: number;
  // time dilation requested by the sim, consumed by loop.ts in REAL time
  hitstop: number; // seconds of freeze (the crunch on a big kill)
  slowmo: number; // seconds of slow motion left
}

export interface WorldOpts {
  mode?: Mode;
  sector?: number;
  score?: number;
  seed?: number;
}

export function v3(x = 0, y = 0, z = 0): Vec3 { return { x, y, z }; }

export function createWorld(o: WorldOpts = {}): World {
  const mode = o.mode ?? "attract";
  return {
    mode,
    seed: (o.seed ?? 0x5eed1234) >>> 0,
    time: 0,
    distance: 0,
    speed: 60,
    ship: {
      pos: { x: 0, y: 0 },
      prevPos: { x: 0, y: 0 },
      vel: { x: 0, y: 0 },
      roll: 0, prevRoll: 0,
      pitch: 0, prevPitch: 0,
      aimYaw: 0, aimPitch: 0, prevAimYaw: 0, prevAimPitch: 0,
      rolling: false, rollT: 0, rollDir: 1, rollCd: 0,
    },
    player: {
      hull: 100, shield: 60, shieldDelay: 0, shieldDown: false,
      energy: 1, energyDelay: 0, boosting: false,
      invuln: 0, alive: true, deadT: 0, hitT: 9,
    },
    weapons: {
      gatlingSpool: 0, gatlingCd: 0, heat: 0, overheated: false,
      artilleryReload: 0, artilleryEject: 0,
      rockets: 4, rocketRegen: 0, salvo: [], salvoCd: 0, salvoSide: 1,
    },
    lock: { aimId: 0, locks: [] },
    projectiles: [],
    bolts: [],
    enemies: [],
    pickups: [],
    director: {
      script: mode === "attract" ? 1 : 0,
      step: 0, wait: 0, started: false,
      sector: o.sector ?? 0,
      astSpacing: 0, astAcc: 0, mineSpacing: 0, mineAcc: 0,
      pending: [], gateZ: 0, warpT: -1, cruiseMul: 1,
      ringRun: 0, ringHits: 0, ringTotal: 0, endT: 0,
    },
    boss: {
      id: 0, phase: 0, t: 0, attack: 0, attackT: 0, cycle: 0,
      beam: 0, beamT: 0, beamX: 0, beamY: 0, open: 0, dyingT: 0,
    },
    stats: {
      score: o.score ?? 0, combo: 0, comboT: 0, mult: 1, maxCombo: 0,
      kills: 0, shots: 0, hits: 0, damage: 0,
    },
    events: [],
    nextId: 1,
    hitstop: 0,
    slowmo: 0,
  };
}

// ── tiny deterministic RNG (mulberry32) with its state inside the world, so a
// headless run with the same seed + inputs replays identically ──
export function rnd(w: World): number {
  let t = (w.seed = (w.seed + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** uniform in [-1, 1) */
export function rnds(w: World): number { return rnd(w) * 2 - 1; }
export function rndRange(w: World, a: number, b: number): number { return a + (b - a) * rnd(w); }

export function findEnemy(w: World, id: number): Enemy | undefined {
  if (!id) return undefined;
  for (const e of w.enemies) if (e.id === id) return e;
  return undefined;
}
