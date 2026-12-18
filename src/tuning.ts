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
  boostSpeed: 110, // speed while boosting
  brakeSpeed: 32, // speed while braking
  throttleAccel: 140, // how fast current speed chases the target speed
  warpSpeed: 420, // speed inside a slipgate jump

  // ── Boost energy (boost is a resource now, not a free hold) ──
  boostDrain: 0.3, // energy / second while boosting (energy is 0..1)
  energyRegen: 0.22, // energy / second while resting
  energyRegenDelay: 0.7, // seconds after releasing boost before regen starts
  boostMinEnergy: 0.12, // need this much to (re)ignite the burner

  // ── Lateral flight (ship moves inside a screen-space box) ──
  lateralAccel: 190, // stick -> acceleration
  lateralMaxSpeed: 46, // clamp on lateral velocity
  lateralDamping: 6.0, // higher = snappier stop when stick released
  boxHalfWidth: 24, // half-width of the movement box (world units)
  boxHalfHeight: 14, // half-height
  edgeSoftness: 0.12, // stiffer wall so you can't drift off-screen

  // ── Nose aim (the stick also swings the nose; shots follow the nose) ──
  aimMaxYaw: 0.2, // radians of nose yaw at full stick
  aimMaxPitch: 0.15, // radians of nose pitch at full stick
  aimResponse: 7.5, // how fast the nose chases the stick
  aimReturn: 4.5, // how fast it recentres when the stick is released
  assistConeDeg: 4.2, // gatling rounds snap to a target this close to the nose

  // ── Banking (visual roll from lateral input; sells the turn) ──
  bankMaxRoll: 0.85, // radians at full lateral speed
  bankResponse: 7.0, // lerp toward target bank
  pitchFromInput: 0.32, // radians of nose pitch from vertical input

  // ── Barrel roll (Q/E, LB/RB, double-tap): a dodge that deflects bolts ──
  rollDuration: 0.42, // seconds for a full 2π spin
  rollCooldown: 0.28,
  rollDash: 30, // lateral velocity impulse in the roll direction
  rollDeflectRadius: 4.6, // bolts this close during a roll get batted back

  // ── Camera ──
  camDistance: 15, // behind the ship
  camHeight: 3.4, // above the ship
  camLerp: 8.0, // follow snappiness
  camFollowX: 0.62, // 0 = fixed rail camera, 1 = glued to the ship
  camFollowY: 0.68,
  camRollFromBank: 0.14, // camera leans a little with the ship
  fovBase: 68,
  fovBoostKick: 12, // added FOV at full boost (sells speed)
  fovWarpKick: 34, // added FOV inside a slipgate
  fovResponse: 5.0,
  shakeDecay: 2.6, // trauma units / second
  shakeAmount: 1.5, // world units at trauma = 1

  // ── Hull + shields ──
  hullMax: 100,
  shieldMax: 60,
  shieldRegenDelay: 3.2, // seconds without a hit before the shield recharges
  shieldRegenRate: 16, // points / second
  hitInvuln: 0.18, // brief grace after any hit so one volley can't delete you

  // ── GATLING (primary, held): short spool-up, then meaty high fire rate ──
  gatlingSpoolTime: 0.22, // seconds from cold to full RPM
  gatlingFireRate: 26, // rounds/second at full spool
  gatlingSpread: 0.012, // random cone (radians) for a chunky, alive feel
  gatlingTracerSpeed: 440,
  gatlingTracerLife: 0.9,
  gatlingDamage: 1,
  heatUpTime: 5.0, // seconds of continuous fire to overheat
  coolTime: 5.0, // seconds to cool fully after a HARD overheat (locked out)
  coolTimeSoft: 2.8, // seconds to cool fully if you let go before overheating

  // ── ARTILLERY (press): one heavy dunk out, one heavy AOE impact ──
  artilleryReloadTime: 5.0, // seconds
  artilleryEjectDelay: 0.45, // when the casing ejects (the *ping*) after firing
  artilleryShellSpeed: 190,
  artilleryShellLife: 1.7,
  artilleryDirectDamage: 9,
  artilleryAoeRadius: 22,
  artilleryAoeDamage: 9,

  // ── ROCKETS (press): one homing rocket per locked target, up to 4 ──
  rocketMax: 4,
  rocketRegenTime: 6.5, // seconds to regenerate one rocket
  rocketSpeed: 210,
  rocketLife: 3.2,
  rocketHomingRate: 5.0, // steering strength toward the locked target
  rocketKick: 46, // sideways launch kick so the swarm fans out, then curls in
  rocketAoeRadius: 13,
  rocketAoeDamage: 7,
  rocketSalvoGap: 0.07, // seconds between rockets in a salvo

  // ── Lock-on (sweep the nose over targets to paint them) ──
  lockConeDeg: 11, // half-angle of the acquisition cone
  lockKeepConeDeg: 26, // a painted target stays painted inside this cone
  lockRange: 300,
  lockAcquireTime: 0.3, // seconds inside the cone to lock one target

  // ── Scoring ──
  comboWindow: 3.6, // seconds before the chain drops
  comboPerMult: 4, // kills per multiplier step
  multMax: 8,

  // ── Enemy fire ──
  boltSpeed: 92, // closing speed of an enemy bolt
  boltDamage: 11,
  maxBolts: 90,
  missileSpeed: 78,
  missileTurn: 1.5,
  missileDamage: 18,
  mineTrigger: 11, // proximity that arms a mine
  mineFuse: 0.38,
  mineBlastRadius: 13,
  mineDamage: 30,

  // ── Slipgate jump ──
  warpDuration: 3.4,

  // ── Feel debug ──
  showSpeedLines: true,

  // Render interpolation between 120 Hz sim steps. ON = smoothest motion on any
  // display refresh (144/165 Hz especially). OFF = render the latest state for
  // minimum input-to-photon latency (can micro-stutter if refresh != 60/120).
  interpolate: true,
} as const;

export type Tuning = typeof TUNING;
