// ─────────────────────────────────────────────────────────────────────────────
// world.ts — the game STATE, as plain data. No Three.js, no DOM, no audio here.
//
// Systems mutate this; the renderer, HUD and audio only read it. Everything in
// here survives JSON.stringify/parse, which is what buys us:
//   • bumpless hot reload   (the object outlives every code swap)
//   • headless runs in Node (tests, the text renderer in tools/headless.ts)
//   • save states           (quick-save / quick-load while tuning)
//
// RAIL SPACE — the one coordinate frame every system shares:
//   x = right, y = up, z = distance AHEAD of the ship. The ship sits at z = 0 and
//   only moves in x/y; the world scrolls toward it at `world.speed`.
//   (The renderer maps this to three.js as (x, y, -z).)
// ─────────────────────────────────────────────────────────────────────────────

/** Bump when the shape of World changes; a persisted world of another version is discarded. */
export const WORLD_VERSION = 7;

export interface Vec2 { x: number; y: number; }
export interface Vec3 { x: number; y: number; z: number; }

// ── Player ship ─────────────────────────────────────────────────────────────
export interface Ship {
  pos: Vec2; // position inside the movement box
  prevPos: Vec2; // one sim tick ago (render interpolation)
  vel: Vec2; // lateral velocity (units/s)

  /** Where the nose points: x = yaw (+right), y = pitch (+up), radians. Shots follow the nose. */
  aim: Vec2;
  prevAim: Vec2;

  /** Rotation about the forward axis, applied as three.js rotation.z: + = left wing down. */
  roll: number; // = bank + barrel-roll spin
  prevRoll: number;
  bank: number; // lean from lateral motion alone (keeps tracking underneath a barrel roll)
  rolling: boolean; // barrel roll in progress
  rollT: number; // 0..1 progress through the current barrel roll
  rollDir: number; // -1 = left, +1 = right
  rollCd: number; // cooldown timer (s)

  // thrusters: boost and brake drain one shared gauge
  energy: number; // 0..1
  energyDelay: number; // seconds until recharge resumes
  energyLocked: boolean; // ran dry: locked until the gauge reaches T.energyRelockAt
  thrust: number; // -1 (full brake) .. +1 (full boost) actually applied this tick

  // survivability
  shield: number; // 0..T.shieldMax
  shieldDelay: number; // seconds until regeneration resumes
  invuln: number; // seconds of post-hit invulnerability left
  alive: boolean;
  respawnT: number; // >0 while waiting to respawn
}

// ── Player weapons ──────────────────────────────────────────────────────────
export interface Weapons {
  // gatling
  gatlingSpool: number; // 0..1 current RPM ramp
  gatlingCd: number; // time until the next round (carries the remainder → exact average rate)
  heat: number; // 0..1
  overheated: boolean; // true = hard-locked until fully cool
  gatlingShots: number; // rounds fired, total (barrel index / spin for the renderer)
  // artillery
  artilleryReload: number; // seconds remaining (0 = ready)
  artilleryEject: number; // >0 = counting down to the casing-eject ping; 0 = idle
  // rockets
  rockets: number; // rounds in reserve
  rocketRegen: number; // seconds accumulated toward the next rocket
  rocketSide: number; // -1 / +1, alternates per launch (which wing pod fires)
}

export type ProjectileKind = "gatling" | "artillery" | "rocket";

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3; // in the ship's rail frame (the world scroll is NOT subtracted from this)
  life: number; // seconds left; AOE kinds airburst at 0
  age: number;
  homingId: number | null; // rockets steer toward this enemy
  aoeRadius: number; // 0 for gatling rounds
  damage: number;
  heat: number; // gatling: barrel heat when fired (tracer colour); else 0
  detonated: boolean;
}

// ── Enemies ─────────────────────────────────────────────────────────────────
// dart    : light formation drone, 2 hp — gatling fodder
// striker : holds off your nose, strafes and fires aimed bursts — rocket bait
// mine    : drifts with the debris, proximity-fused, chain-detonates — artillery bait
// gunship : slow heavy with a spread cannon
// turret  : hard point on the frigate's hull
// core    : the frigate's reactor; only vulnerable while its shutters are open
// hull    : invisible armour plate of the frigate (collision only: shots spark off it;
//           the frigate renderer draws the real hull, the enemy renderer skips this kind)
export type EnemyKind = "dart" | "striker" | "mine" | "gunship" | "turret" | "core" | "hull";

export interface Enemy {
  id: number;
  kind: EnemyKind;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3; // rail-frame velocity (derived by the AI each tick; the renderer orients along it)
  hp: number;
  maxHp: number;
  radius: number; // collision radius
  alive: boolean;
  age: number; // seconds since spawn

  // behaviour scratch — meaning depends on `brain`; plain numbers so it serialises
  brain: string; // which movement script drives it ("weave", "swoop", "strafe", …)
  state: number; // small FSM state
  stateT: number; // seconds in the current state
  phase: number; // generic phase accumulator (weaving)
  seed: number; // per-enemy random constant 0..1
  anchor: Vec3; // formation anchor / base position
  slot: Vec2; // offset inside the formation (frigate lid plates: y = +1 / -1, the lid they ride)
  fireCd: number; // seconds until the next shot
  burst: number; // shots left in the current burst
  fuse: number; // >0 = armed, counting down to self-detonation (mines); 0 = unarmed

  armored: boolean; // true = shots spark off harmlessly (shuttered core)
  lockable: boolean; // may the lock-on system pick it?
  parentId: number | null; // turret/core → rides the boss hull
  score: number; // points awarded on kill
  hitFlash: number; // seconds of white-hot flash left
}

/** Enemy fire. Travels toward the ship; a barrel roll bats it back. */
export interface Bolt {
  id: number;
  kind: "bolt" | "orb"; // bolt = fast aimed shot, orb = slow fat spread shot
  pos: Vec3;
  prev: Vec3;
  vel: Vec3; // rail frame
  life: number;
  damage: number;
  radius: number;
  deflected: boolean; // batted back by a barrel roll: now hurts enemies instead
}

/** Debris-field rock. Scrolls with the world; big ones only yield to artillery and rockets. */
export interface Asteroid {
  id: number;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3; // slow drift, added on top of the world scroll
  radius: number;
  hp: number;
  alive: boolean;
  seed: number; // 0..1 → shape variant + spin for the renderer
  parentId: number | null; // a fragment riding inside a bigger rock until gunfire cracks that rock open (null = free)
}

// ── The frigate (sortie finale) ─────────────────────────────────────────────
export type BossState = "arriving" | "turrets" | "core" | "dying" | "leaving";

/** The beats of one core cycle (state "core"). The shutters only open because the lance is about to fire. */
export type BossBeat = "sealed" | "charging" | "firing" | "venting" | "closing";

// How the lance moves once it fires (systems/boss.ts):
// rake   : horizontal cuts across the whole box, each at the altitude you held when its aim locked
// pillar : vertical chops through the box, each down the column you held when its aim locked
// hound  : strikes the spot you were on, then hunts you — slower than the ship flies
export type BossSweep = "rake" | "pillar" | "hound";

export interface Boss {
  id: number; // the hull's own id: the parentId of every part that rides it
  pos: Vec3; // hull origin in rail space
  prev: Vec3;
  state: BossState;
  stateT: number; // seconds in the current state
  fightT: number; // seconds of fight so far (the arrival does not count): T.bossTimeout runs on this
  shutter: number; // 0 = core sealed … 1 = core fully exposed
  prevShutter: number;
  beat: BossBeat; // where the core cycle stands (state "core" only)
  beatT: number; // seconds in the current beat
  cycle: number; // attack-cycle counter
  sweep: BossSweep; // the lance pattern of this cycle
  stroke: number; // firing: which leg of the pattern (even = cutting, odd = parked outside the box, re-aiming)
  beamCharge: number; // 0..1 telegraph before the lance fires
  beamOn: boolean; // the lance is live
  beamLocked: boolean; // the aim has stopped following the ship: the next cut is committed
  beamX: number; // where the lance meets the plane of the movement box (telegraph while charging)
  beamY: number;
  prevBeamX: number;
  prevBeamY: number;
  beamFromX: number; // where the current leg of the sweep began
  beamFromY: number;
  beamToX: number; // where it is headed: the far end of this cut, the start of the next, or (hound) the spot it hunts
  beamToY: number;
  fireCd: number; // seconds until the hull's next shot (turret volley, orb fan; dying: next secondary explosion)
  volley: number; // volleys and fans fired so far (picks the turret pair and the pattern)
  burst: number; // shots left in the volley in progress
  coreId: number;
  turretIds: number[];
}

// ── Mission flow ────────────────────────────────────────────────────────────
// title   : attract mode — the autopilot flies behind the title card
// sortie  : the scripted ~90 s mission
// results : debrief card; the sim keeps flying underneath
// endless : waves loop forever with rising pressure (T.missionMode = "endless")
export type MissionMode = "title" | "sortie" | "results" | "endless";

export interface MissionStats {
  shots: number; // gatling rounds fired
  shotsHit: number; // gatling rounds that connected
  shells: number;
  rocketsFired: number;
  kills: number;
  damageTaken: number;
  deaths: number;
  deflects: number;
  bestCombo: number;
  bossKilled: boolean;
  time: number; // sortie duration when it completed (s)
}

export interface Mission {
  mode: MissionMode;
  t: number; // seconds since the current mode began
  clock: number; // script position in seconds AT CRUISE SPEED: the range is a place, so boost runs it faster and brake slower
  seed: number; // fixed per sortie: every layout choice (formations, mine clusters, the debris lane) derives from it
  hints: number; // bit set of the hints this sortie has already shown
  hintT: number; // mission.t when the latest hint went up (a hint that waits for its moment also waits its turn)
  cursor: number; // next entry of the sortie script
  phase: string; // current phase label ("FIRST CONTACT", "DEBRIS FIELD", …)
  loop: number; // how many times the script has wrapped (endless, and the attract loop behind the title)
  fieldUntil: number; // mission time until which the debris field keeps seeding (while t < fieldUntil, rocks are on their way)
  fieldCarry: number; // how far down the range the debris field has been seeded (−1 while it is closed)
  complete: boolean;
  rank: string; // "", or "S" | "A" | "B" | "C" once debriefed
  stats: MissionStats;
}

export interface Combo {
  count: number; // kills in the current chain
  mult: number; // score multiplier (1..T.comboMaxMult)
  timer: number; // seconds until the chain drops
}

// ── Authoritative event log ─────────────────────────────────────────────────
// Systems push events; audio, FX, HUD and rumble drain them once per rendered
// frame. This is the causal/perceptual split: logic says *what happened*, the
// perceptual layers decide how it looks, sounds and feels in the hand.
export type DamageSource = ProjectileKind | "deflect" | "blast" | "ram";

export type GameEvent =
  // weapons
  | { kind: "gatlingFire"; x: number; y: number; z: number; heat: number }
  | { kind: "overheat" }
  | { kind: "gatlingReady" }
  | { kind: "artyLaunch"; x: number; y: number; z: number }
  | { kind: "shellEject"; x: number; y: number; z: number }
  | { kind: "artyReady" }
  | { kind: "artyDenied" }
  | { kind: "artyImpact"; x: number; y: number; z: number; radius: number }
  | { kind: "rocketLaunch"; x: number; y: number; z: number; side: number }
  | { kind: "rocketImpact"; x: number; y: number; z: number; radius: number }
  | { kind: "rocketRegen"; rockets: number }
  | { kind: "rocketDenied"; reason: "nolock" | "empty" }
  // lock-on
  | { kind: "lockStart"; id: number }
  | { kind: "lockAcquired"; id: number }
  | { kind: "lockLost" }
  // combat results
  | { kind: "hit"; x: number; y: number; z: number; by: DamageSource; enemy: EnemyKind; armored: boolean }
  | { kind: "kill"; x: number; y: number; z: number; by: DamageSource; enemy: EnemyKind; radius: number; score: number }
  | { kind: "blast"; x: number; y: number; z: number; radius: number } // mine / secondary explosion
  | { kind: "asteroidHit"; x: number; y: number; z: number }
  | { kind: "asteroidBreak"; x: number; y: number; z: number; radius: number }
  // enemies
  | { kind: "enemySpawn"; id: number; enemy: EnemyKind; x: number; y: number; z: number }
  | { kind: "enemyFire"; x: number; y: number; z: number; enemy: EnemyKind; bolt: "bolt" | "orb" }
  // player
  | { kind: "playerHit"; x: number; y: number; damage: number; source: "bolt" | "ram" | "asteroid" | "blast" | "beam" }
  | { kind: "shieldLow" }
  | { kind: "playerDeath"; x: number; y: number }
  | { kind: "playerRespawn" }
  | { kind: "deflect"; x: number; y: number; z: number }
  | { kind: "nearMiss"; x: number; y: number; z: number }
  | { kind: "rollStart"; dir: number }
  | { kind: "rollEnd" }
  | { kind: "boostStart" }
  | { kind: "boostEnd" }
  | { kind: "brakeStart" }
  | { kind: "brakeEnd" }
  | { kind: "energyEmpty" }
  // mission flow
  | { kind: "sortieStart" }
  | { kind: "phase"; name: string; sub: string }
  | { kind: "hint"; id: "gatling" | "artillery" | "rocket" | "roll" | "boost" | "brake" }
  | { kind: "combo"; mult: number }
  | { kind: "comboLost" }
  | { kind: "bossWarning" }
  | { kind: "bossArrive" }
  | { kind: "bossPhase"; state: BossState }
  | { kind: "bossCharge" }
  | { kind: "bossBeam" }
  | { kind: "bossBeamEnd" }
  | { kind: "bossDeath"; x: number; y: number; z: number }
  | { kind: "bossEscape" }
  | { kind: "sortieComplete"; rank: string; score: number };

export type GameEventKind = GameEvent["kind"];

export interface LockState {
  targetId: number | null;
  progress: number; // 0..1 acquisition
  locked: boolean;
}

// ── The world ───────────────────────────────────────────────────────────────
export interface World {
  version: number;
  time: number; // seconds elapsed (sim)
  tick: number; // fixed steps elapsed
  rng: number; // deterministic RNG state (see systems/rng.ts) — never use Math.random in a system
  distance: number; // total forward distance travelled
  speed: number; // current forward speed (chases the throttle target)
  slowmo: number; // seconds of cinematic slow-motion left (loop.ts scales time by T.killcamScale)

  ship: Ship;
  weapons: Weapons;
  lock: LockState;
  projectiles: Projectile[];
  enemies: Enemy[];
  bolts: Bolt[];
  asteroids: Asteroid[];
  boss: Boss | null;

  mission: Mission;
  score: number;
  combo: Combo;

  events: GameEvent[]; // drained by the perceptual layers each frame
  nextId: number;
  lastSpawnDistance: number;
}

export function createStats(): MissionStats {
  return {
    shots: 0, shotsHit: 0, shells: 0, rocketsFired: 0, kills: 0, damageTaken: 0,
    deaths: 0, deflects: 0, bestCombo: 0, bossKilled: false, time: 0,
  };
}

export function createShip(shieldMax = 100): Ship {
  return {
    pos: { x: 0, y: 0 },
    prevPos: { x: 0, y: 0 },
    vel: { x: 0, y: 0 },
    aim: { x: 0, y: 0 },
    prevAim: { x: 0, y: 0 },
    roll: 0,
    prevRoll: 0,
    bank: 0,
    rolling: false,
    rollT: 0,
    rollDir: 1,
    rollCd: 0,
    energy: 1,
    energyDelay: 0,
    energyLocked: false,
    thrust: 0,
    shield: shieldMax,
    shieldDelay: 0,
    invuln: 0,
    alive: true,
    respawnT: 0,
  };
}

export function createWeapons(rockets = 2): Weapons {
  return {
    gatlingSpool: 0,
    gatlingCd: 0,
    heat: 0,
    overheated: false,
    gatlingShots: 0,
    artilleryReload: 0,
    artilleryEject: 0,
    rockets,
    rocketRegen: 0,
    rocketSide: 1,
  };
}

export function createWorld(seed = 0x5f3759df): World {
  return {
    version: WORLD_VERSION,
    time: 0,
    tick: 0,
    rng: seed >>> 0 || 1,
    distance: 0,
    speed: 60,
    slowmo: 0,
    ship: createShip(),
    weapons: createWeapons(),
    lock: { targetId: null, progress: 0, locked: false },
    projectiles: [],
    enemies: [],
    bolts: [],
    asteroids: [],
    boss: null,
    mission: {
      mode: "title",
      t: 0,
      clock: 0,
      seed: seed >>> 0 || 1,
      hints: 0,
      hintT: 0,
      cursor: 0,
      phase: "",
      loop: 0,
      fieldUntil: 0,
      fieldCarry: 0,
      complete: false,
      rank: "",
      stats: createStats(),
    },
    score: 0,
    combo: { count: 0, mult: 1, timer: 0 },
    events: [],
    nextId: 1,
    lastSpawnDistance: 0,
  };
}

// ── tiny shared helpers (pure, engine-free) ─────────────────────────────────

/** Unit vector along the ship's nose in rail space. */
export function aimDir(aim: Vec2, out: Vec3): Vec3 {
  const cp = Math.cos(aim.y);
  out.x = Math.sin(aim.x) * cp;
  out.y = Math.sin(aim.y);
  out.z = Math.cos(aim.x) * cp;
  return out;
}

export function findEnemy(w: World, id: number | null): Enemy | null {
  if (id === null) return null;
  for (const e of w.enemies) if (e.id === id) return e.alive ? e : null;
  return null;
}
