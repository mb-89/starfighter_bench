// ─────────────────────────────────────────────────────────────────────────────
// tuning.ts — EVERY FEEL NUMBER LIVES HERE.
//
// This is the file you edit constantly. It is pure data (no state), so editing
// it is the safest possible hot reload: loop.ts accepts this module and rebinds
// the live TUNING object on the next frame with zero disruption to game state.
//
// Tweak, save, watch the ship change *while flying*. That is the whole point.
// ─────────────────────────────────────────────────────────────────────────────

export const TUNING = {
  // ── Forward motion (the rig auto-advances; the world scrolls toward you) ──
  cruiseSpeed: 60, // world units / second at neutral throttle
  boostSpeed: 110, // speed when RT held
  brakeSpeed: 32, // speed when LT held
  throttleAccel: 140, // how fast current speed chases the target speed (u/s^2-ish)

  // ── Lateral flight (ship moves inside a screen-space box) ──
  lateralAccel: 190, // stick -> acceleration
  lateralMaxSpeed: 46, // clamp on lateral velocity
  lateralDamping: 6.0, // higher = snappier stop when stick released
  boxHalfWidth: 24, // half-width of the movement box (world units)
  boxHalfHeight: 14, // half-height
  edgeSoftness: 0.12, // stiffer wall so you can't drift off-screen

  // ── Banking (visual roll from lateral input; sells the turn) ──
  bankMaxRoll: 0.85, // radians at full lateral speed
  bankResponse: 7.0, // lerp toward target bank
  pitchFromInput: 0.32, // radians of nose pitch from vertical input

  // ── Barrel roll (LB/RB): a quick evasive spin that deflects enemy fire ──
  rollDuration: 0.42, // seconds for a full 2π spin
  rollCooldown: 0.15,
  deflectRadius: 5.0, // bullets this close during a roll are batted back
  deflectSpeed: 260,
  deflectDamage: 2,

  // ── Camera ──
  camDistance: 15, // behind the ship
  camHeight: 4.2, // above the ship
  camLerp: 8.0, // follow snappiness
  fovBase: 68,
  fovBoostKick: 12, // added FOV at full boost (sells speed)
  fovResponse: 5.0,
  camLateralLead: 0.45, // how much the camera lags the ship sideways (0 = locked behind, 1 = stays centred)
  camVerticalFollow: 0.75, // how much the camera follows the ship up/down
  shakeOnHit: 0.55, // trauma added when you take damage (0..1)
  shakeOnBigBoom: 0.35,

  // ── GATLING (primary, held): short spool-up, then meaty high fire rate ──
  gatlingSpoolTime: 0.22,
  gatlingFireRate: 26,
  gatlingSpread: 0.012,
  gatlingTracerSpeed: 440,
  gatlingTracerLife: 0.9,
  gatlingDamage: 1,
  gatlingConverge: 0.85,
  heatUpTime: 5.0,
  coolTime: 5.0,

  // ── ARTILLERY (press): one heavy dunk out, one heavy AOE impact ──
  artilleryReloadTime: 7.0,
  artilleryEjectDelay: 0.45,
  artilleryShellSpeed: 175,
  artilleryShellLife: 1.7,
  artilleryDirectDamage: 4,
  artilleryAoeRadius: 22,
  artilleryAoeDamage: 6,

  // ── ROCKETS (press, only when locked): homing, AOE, scarce ──
  rocketMax: 2,
  rocketRegenTime: 30,
  rocketSpeed: 250,
  rocketLife: 2.6,
  rocketHomingRate: 6.0,
  rocketAoeRadius: 16,
  rocketAoeDamage: 5,

  // ── Lock-on ──
  lockConeDeg: 12,
  lockRange: 260,
  lockAcquireTime: 0.35,

  // ── Player survivability ──
  shieldMax: 100,
  invulnTime: 0.8, // seconds of i-frames after taking a hit
  bulletDamage: 8,
  ramDamage: 14, // flying into an enemy
  obstacleDamage: 18, // clipping a spire / beam
  mineDamage: 16,
  beamDamage: 22,
  repairAmount: 30,
  lowShield: 30, // below this the HUD + audio warn you

  // ── Enemies ──
  enemyBulletSpeed: 72, // relative closing speed of enemy shots
  enemyFireScale: 1.0, // global multiplier on enemy fire rates (difficulty)
  enemyDriftAmp: 8,
  enemyDriftFreq: 1.3,

  // ── Scoring ──
  comboWindow: 2.4, // seconds a combo survives without another kill
  comboStep: 4, // kills per +1 multiplier
  comboMaxMult: 8,

  // ── Boss ──
  bossNodeHp: 28,
  bossCoreHp: 110,
  bossHoldZ: 115,

  // ── Feel debug ──
  showSpeedLines: true,

  // Render interpolation between 120 Hz sim steps. ON = smoothest motion on any
  // display refresh (144/165 Hz especially). OFF = render the latest state for
  // minimum input-to-photon latency (can micro-stutter if refresh != 60/120).
  interpolate: true,
} as const;

export type Tuning = typeof TUNING;
