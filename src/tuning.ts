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

  // ── Barrel roll (LB/RB): a quick evasive spin ──
  rollDuration: 0.42, // seconds for a full 2π spin
  rollCooldown: 0.15,

  // ── Camera ──
  camDistance: 15, // behind the ship
  camHeight: 4.2, // above the ship
  camLerp: 8.0, // follow snappiness
  fovBase: 68,
  fovBoostKick: 12, // added FOV at full boost (sells speed)
  fovResponse: 5.0,
  camLateralLead: 0.35, // camera drifts opposite to ship offset (parallax)

  // ── GATLING (primary, held): short spool-up, then meaty high fire rate ──
  gatlingSpoolTime: 0.22, // seconds from cold to full RPM
  gatlingFireRate: 26, // rounds/second at full spool
  gatlingSpread: 0.012, // random cone (radians) for a chunky, alive feel
  gatlingTracerSpeed: 440,
  gatlingTracerLife: 0.9,
  gatlingDamage: 1,
  gatlingConverge: 0.85, // aim convergence toward center
  heatUpTime: 5.0, // seconds of continuous fire to overheat
  coolTime: 5.0, // seconds to cool fully (hard overheat = full cooldown)

  // ── ARTILLERY (press): one heavy dunk out, one heavy AOE impact ──
  artilleryReloadTime: 7.0, // seconds
  artilleryEjectDelay: 0.45, // when the casing ejects (Garand *ping*) after firing
  artilleryShellSpeed: 175,
  artilleryShellLife: 1.7,
  artilleryDirectDamage: 4,
  artilleryAoeRadius: 22,
  artilleryAoeDamage: 6,

  // ── ROCKETS (press, only when locked): homing, AOE, scarce ──
  rocketMax: 2,
  rocketRegenTime: 30, // seconds to regenerate one rocket
  rocketSpeed: 250,
  rocketLife: 2.6,
  rocketHomingRate: 6.0, // rad/s steering toward the locked target
  rocketAoeRadius: 16,
  rocketAoeDamage: 5,

  // ── Lock-on (auto-acquires the enemy nearest your aim, within a cone) ──
  lockConeDeg: 12, // half-angle of the acquisition cone
  lockRange: 260,
  lockAcquireTime: 0.35, // seconds inside the cone to lock

  // ── Enemies (placeholder targets so there's something to shoot) ──
  enemySpeedJitter: 0.25,
  enemyHp: 2,
  spawnEveryMeters: 34, // distance-based spawn cadence
  enemyDriftAmp: 8, // how much enemies weave
  enemyDriftFreq: 1.3,

  // ── Feel debug ──
  showSpeedLines: true,

  // Render interpolation between 120 Hz sim steps. ON = smoothest motion on any
  // display refresh (144/165 Hz especially). OFF = render the latest state for
  // minimum input-to-photon latency (can micro-stutter if refresh != 60/120).
  // Toggle it while flying and feel the difference — this is a taste call.
  interpolate: true,
} as const;

export type Tuning = typeof TUNING;
