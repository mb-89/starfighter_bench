// ─────────────────────────────────────────────────────────────────────────────
// world.ts — the game STATE, as plain data. No Three.js here on purpose.
//
// Systems mutate this; the renderer only reads it. Because it's engine-free,
// the whole simulation can be run headless in Node (see scripts/sim-test.ts),
// rendered by text, or ported elsewhere — the causal/perceptual split.
//
// Coordinate frame: the ship sits at z = 0. Everything else stores z as
// "distance ahead of the ship"; the renderer draws it at -z. The world scrolls
// toward the ship at w.speed, so anything anchored to the ground loses z.
// ─────────────────────────────────────────────────────────────────────────────

export interface Vec2 { x: number; y: number; }
export interface Vec3 { x: number; y: number; z: number; }

/** Height of the ice sheet below the flight box (render + collision agree on it). */
export const GROUND_Y = -22;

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
  // ── survivability ──
  shield: number;
  invuln: number; // seconds of post-hit invulnerability remaining
  alive: boolean;
}

export type ProjectileKind = "gatling" | "artillery" | "rocket" | "deflect";

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3;
  life: number;
  homingId: number | null; // rockets steer toward this enemy
  aoeRadius: number; // 0 for tracers
  damage: number;
  detonated: boolean;
}

export type EnemyKind = "drone" | "lancer" | "gunship" | "mine" | "bossCore" | "bossNode";

export interface Enemy {
  id: number;
  kind: EnemyKind;
  pattern: string; // movement script name (see systems/enemies.ts)
  pos: Vec3;
  prev: Vec3;
  vel: Vec3; // pattern-specific scratch velocity
  baseX: number;
  baseY: number;
  phase: number;
  amp: number;
  holdZ: number;
  side: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  invuln: boolean; // shielded (boss core while nodes live)
  radius: number;
  score: number;
  t: number; // age in seconds
  state: number; // pattern-specific state machine
  stateT: number;
  fireCd: number;
  burst: number;
  hitFlash: number;
  spin: number; // cosmetic, but deterministic so it can live here
}

/** Enemy fire. Same frame as everything else; vel is relative to the ship. */
export interface Bullet {
  id: number;
  kind: "orb" | "needle";
  pos: Vec3;
  prev: Vec3;
  vel: Vec3;
  life: number;
  radius: number;
  damage: number;
}

/** Static terrain hazards, anchored to the ground (they scroll). */
export interface Obstacle {
  id: number;
  kind: "spire" | "beam";
  // spire: column at (x, z) rising from GROUND_Y up to `top`, radius r
  // beam : horizontal bar at height y, centred at x with half-length `half`, thickness r
  x: number;
  y: number;
  z: number;
  prevZ: number;
  r: number;
  top: number;
  half: number;
  scraped: boolean; // already hurt the player once
  seed: number;
}

export interface Pickup {
  id: number;
  kind: "repair" | "rocket";
  pos: Vec3;
  prev: Vec3;
  t: number;
}

export interface Weapons {
  gatlingSpool: number;
  gatlingCd: number;
  heat: number;
  overheated: boolean;
  artilleryReload: number;
  artilleryEject: number;
  rockets: number;
  rocketRegen: number;
}

export type GameEventKind =
  | "gatling" | "artyLaunch" | "artyImpact" | "shellEject"
  | "rocketLaunch" | "rocketImpact" | "overheat"
  | "hit" | "shieldHit" | "kill" | "multikill" | "mineBlast"
  | "playerHit" | "playerDeath" | "deflect" | "scrape"
  | "enemyFire" | "pickup" | "lockOn"
  | "comms" | "sector" | "warning"
  | "bossAppear" | "bossPhase" | "beamCharge" | "beamFire" | "bossBlast" | "bossDeath"
  | "missionStart" | "victory" | "lowShield";

export interface GameEvent {
  kind: GameEventKind;
  x?: number; y?: number; z?: number;
  n?: number; // points / count / amount
  s?: number; // size hint for FX
  tag?: string; // enemy kind, pickup kind, ...
  text?: string;
  who?: string;
}

export interface LockState {
  targetId: number | null;
  progress: number;
  locked: boolean;
}

export type Mode = "title" | "playing" | "dead" | "victory" | "results";

export interface BossBeam {
  state: 0 | 1 | 2; // 0 idle, 1 telegraph, 2 firing
  t: number;
  dur: number;
  vertical: boolean; // vertical beam sweeps in x; horizontal beam sweeps in y
  from: number; // sweep start (x or y)
  to: number; // sweep end
  fixed: number; // the other axis (y for a horizontal sweep... see boss.ts)
  // resolved endpoint near the ship plane, for collision + render
  ex: number; ey: number;
}

export interface Boss {
  phase: number; // 0 entering, 1 nodes, 2 core, 3 enraged, 4 dying, 5 dead
  t: number;
  phaseT: number;
  x: number; y: number; z: number;
  prevX: number; prevY: number; prevZ: number;
  coreId: number;
  nodeIds: number[];
  spin: number;
  attackT: number;
  attackIdx: number;
  spiral: number;
  beam: BossBeam;
}

export interface Stats {
  shots: number;
  hits: number;
  kills: number;
  spawned: number;
  damageTaken: number;
  time: number;
  bestCombo: number;
  deflects: number;
}

export interface World {
  time: number;
  distance: number; // total forward distance travelled (drives terrain scroll)
  speed: number;
  ship: Ship;
  weapons: Weapons;
  lock: LockState;
  projectiles: Projectile[];
  enemies: Enemy[];
  bullets: Bullet[];
  obstacles: Obstacle[];
  pickups: Pickup[];
  events: GameEvent[];
  nextId: number;
  score: number;

  // ── mission flow ──
  mode: Mode;
  modeT: number; // seconds in the current mode
  missionDist: number; // distance since the sortie started (drives the script)
  scriptIdx: number;
  sector: number; // 0 title, 1 sea, 2 spires, 3 boss
  sectorBlend: number; // 0..1 eased toward the sector's canyon width
  boss: Boss | null;
  combo: number;
  comboT: number;
  stats: Stats;
  success: boolean;
  slowmo: number; // real seconds of dramatic slow-mo remaining (loop reads it)
  lowShieldWarned: boolean;
  rng: number; // deterministic PRNG state
}

export function createWorld(mode: Mode = "title"): World {
  return {
    time: 0,
    distance: 0,
    speed: 60,
    ship: {
      pos: { x: 0, y: 0 },
      prevPos: { x: 0, y: 0 },
      vel: { x: 0, y: 0 },
      roll: 0, prevRoll: 0, pitch: 0, prevPitch: 0,
      rolling: false, rollT: 0, rollDir: 1, rollCd: 0,
      shield: 100, invuln: 0, alive: true,
    },
    weapons: {
      gatlingSpool: 0, gatlingCd: 0, heat: 0, overheated: false,
      artilleryReload: 0, artilleryEject: 0,
      rockets: 2, rocketRegen: 0,
    },
    lock: { targetId: null, progress: 0, locked: false },
    projectiles: [],
    enemies: [],
    bullets: [],
    obstacles: [],
    pickups: [],
    events: [],
    nextId: 1,
    score: 0,
    mode,
    modeT: 0,
    missionDist: 0,
    scriptIdx: 0,
    sector: 0,
    sectorBlend: 0,
    boss: null,
    combo: 0,
    comboT: 0,
    stats: { shots: 0, hits: 0, kills: 0, spawned: 0, damageTaken: 0, time: 0, bestCombo: 0, deflects: 0 },
    success: false,
    slowmo: 0,
    lowShieldWarned: false,
    rng: 0x9e3779b9,
  };
}

/** Deterministic random in [0, 1) — keeps headless runs reproducible. */
export function rand(w: World): number {
  // mulberry32
  let t = (w.rng = (w.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function randRange(w: World, a: number, b: number) { return a + (b - a) * rand(w); }
