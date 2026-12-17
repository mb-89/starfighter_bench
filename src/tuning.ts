// ─────────────────────────────────────────────────────────────────────────────
// tuning.ts — EVERY FEEL NUMBER LIVES HERE.
//
// This is the file you edit constantly. It is pure data (no state), so editing
// it is the safest possible hot reload: loop.ts is the only module that imports
// the values, main.ts accepts loop.ts, and the new numbers apply on the very
// next frame with the world untouched. The HUD shows a toast listing exactly
// which numbers changed.
//
// Tweak, save, watch the ship change *while flying*. That is the whole point.
// (No dev server? Press T in the game for live sliders over the same numbers.)
// ─────────────────────────────────────────────────────────────────────────────

export const TUNING = {
  // ── Forward motion (the rig auto-advances; the world scrolls toward you) ──
  cruiseSpeed: 60, // world units / second at neutral throttle
  boostSpeed: 110, // speed when RT / Shift is held
  brakeSpeed: 32, // speed when LT / Ctrl is held
  throttleAccel: 140, // how fast current speed chases the target speed (u/s²)

  // ── Thruster gauge (boost and brake drain one shared tank) ──
  energyDrainTime: 3.6, // seconds of continuous boost/brake to run it dry (0 = unlimited)
  energyRechargeTime: 2.4, // seconds from empty to full
  energyRechargeDelay: 0.45, // pause after letting go before it refills
  energyRelockAt: 0.3, // ran dry? locked out until the gauge is back to this

  // ── Lateral flight (ship moves inside a screen-space box) ──
  lateralAccel: 190, // stick -> acceleration
  lateralMaxSpeed: 46, // clamp on lateral velocity
  lateralDamping: 6.0, // higher = snappier stop when the stick is released
  boxHalfWidth: 24, // half-width of the movement box (world units)
  boxHalfHeight: 14, // half-height
  edgeSoftness: 0.12, // 0 = hard wall; higher = springier edge
  invertY: false, // true = pull back to climb

  // ── Aim (the nose leads the stick; every shot follows the nose) ──
  aimYawMax: 0.3, // radians of nose yaw at full stick
  aimPitchMax: 0.22, // radians of nose pitch at full stick
  aimResponse: 11.0, // how fast the nose chases the stick
  aimReturn: 7.0, // how fast it re-centres when you let go
  aimAssistDeg: 2.6, // gatling rounds bend toward a target this close to the nose line…
  aimAssistStrength: 0.7, // …by this much (0 = off, 1 = full lead-corrected snap)

  // ── Banking (visual roll from lateral motion; sells the turn) ──
  bankMaxRoll: 0.85, // radians at full lateral speed
  bankResponse: 7.0, // lerp toward target bank

  // ── Barrel roll (LB/RB · Q/E): a quick evasive spin ──
  rollDuration: 0.42, // seconds for a full 2π spin
  rollCooldown: 0.15,
  rollDashSpeed: 30, // sideways kick in the roll direction (0 = pure spin)
  rollDeflects: true, // a rolling ship bats enemy bolts back

  // ── Shields ──
  shieldMax: 100,
  shieldRegenDelay: 3.5, // seconds without damage before regen starts
  shieldRegenRate: 14, // points / second
  hitInvuln: 0.7, // seconds of mercy after a hit
  respawnTime: 2.4, // seconds between going down and coming back
  boltDamage: 14,
  orbDamage: 20,
  ramDamage: 30, // flying into an enemy
  asteroidDamage: 26, // flying into a rock
  beamDamage: 34, // the frigate's lance, per touch
  shipRadius: 1.7, // collision radius of the player ship

  // ── Camera ──
  camDistance: 15, // behind the ship
  camHeight: 4.2, // above the ship
  camLerp: 8.0, // follow snappiness
  fovBase: 68,
  fovBoostKick: 12, // added FOV at full boost (sells speed)
  fovBrakePinch: 5, // removed FOV at full brake
  fovResponse: 5.0,
  camLateralLead: 0.35, // camera drifts opposite to ship offset (parallax)
  camAimLook: 0.35, // how much the camera looks toward where the nose points
  camRollFollow: 0.12, // fraction of the ship's bank the horizon leans with
  camShake: 1.0, // global multiplier on screen shake (0 = off)
  camRecoil: 1.0, // artillery kick on the camera

  // ── GATLING (primary, held): short spool-up, then meaty high fire rate ──
  gatlingSpoolTime: 0.22, // seconds from cold to full RPM
  gatlingFireRate: 26, // rounds/second at full spool
  gatlingSpread: 0.012, // random cone (radians) for a chunky, alive feel
  gatlingTracerSpeed: 440,
  gatlingTracerLife: 0.9,
  gatlingDamage: 1,
  heatUpTime: 5.0, // seconds of continuous fire to overheat
  coolTime: 5.0, // seconds to cool fully (hard overheat = full cooldown)

  // ── ARTILLERY (press): one heavy dunk out, one heavy AOE impact ──
  artilleryReloadTime: 7.0, // seconds
  artilleryEjectDelay: 0.45, // when the casing ejects (the *ping*) after firing
  artilleryShellSpeed: 175,
  artilleryShellLife: 1.7, // airbursts when this runs out
  artilleryFuseRadius: 6, // proximity that triggers the detonation
  artilleryDirectDamage: 4, // extra, to whatever tripped the fuse
  artilleryAoeRadius: 22,
  artilleryAoeDamage: 6,
  aoeFalloff: 0.5, // damage multiplier at the very edge of a blast (1 = flat)

  // ── ROCKETS (press, only when locked): homing, AOE, scarce ──
  rocketMax: 2,
  rocketRegenTime: 30, // seconds to regenerate one rocket
  rocketSpeed: 250,
  rocketLaunchSpeed: 90, // speed off the rail, before the motor catches
  rocketAccel: 520, // u/s² up to rocketSpeed
  rocketKick: 26, // sideways shove off the wing pod
  rocketArmTime: 0.14, // seconds before it starts to steer
  rocketLife: 2.6,
  rocketHomingRate: 6.0, // steering toward the locked target (1/s)
  rocketFuseRadius: 5,
  rocketAoeRadius: 16,
  rocketAoeDamage: 5,

  // ── Lock-on (auto-acquires the enemy nearest your aim, within a cone) ──
  lockConeDeg: 12, // half-angle of the acquisition cone
  lockStickDeg: 5, // extra cone a held target may drift into before the lock drops
  lockRange: 260,
  lockAcquireTime: 0.35, // seconds inside the cone to lock

  // ── Enemies ──
  enemySpawnZ: 300, // how far ahead formations appear
  dartHp: 2,
  dartSpeed: 34, // closing speed on top of the world scroll
  enemyDriftAmp: 8, // how much darts weave
  enemyDriftFreq: 1.3,
  strikerHp: 5,
  strikerHoldZ: 105, // where strikers park off your nose
  strikerBurst: 3, // bolts per burst
  strikerFireEvery: 2.3, // seconds between bursts
  mineHp: 2,
  mineTriggerRadius: 13, // proximity fuse
  mineBlastRadius: 17,
  mineBlastDamage: 4, // to other enemies (chain reactions)
  mineBlastPlayerDamage: 24,
  gunshipHp: 16,
  gunshipFireEvery: 2.6,
  boltSpeed: 120, // enemy fire closing speed
  orbSpeed: 70,
  enemyFireRateScale: 1.0, // global multiplier on how often enemies shoot
  spawnEveryMeters: 34, // endless/attract trickle cadence (distance-based)

  // ── Debris field ──
  asteroidEveryMeters: 16, // one rock per this much travel while the field is active
  asteroidMinRadius: 2.2,
  asteroidMaxRadius: 9,
  asteroidHpPerRadius: 1.6, // hp = radius × this; shells and rockets shatter any rock

  // ── The frigate (sortie finale) ──
  bossHoldZ: 150, // where it parks
  bossTurretHp: 8,
  bossCoreHp: 46,
  bossBeamCharge: 1.6, // seconds of telegraph
  bossBeamTime: 2.2, // seconds the lance sweeps
  bossBeamRadius: 3.2,
  bossTimeout: 34, // seconds before it jumps out if you can't crack it

  // ── Mission / scoring ──
  missionMode: "sortie" as "sortie" | "endless", // "endless" = waves loop forever, no debrief
  comboWindow: 2.6, // seconds between kills to keep a chain alive
  comboStep: 3, // kills per multiplier step
  comboMaxMult: 8,
  killcamScale: 0.25, // time scale while the frigate comes apart
  killcamTime: 0.9, // sim-seconds of it (≈3.6 s on the wall clock at 0.25×)

  // ── Autopilot ──
  autopilotIdleSeconds: 6, // hands off this long (window unfocused, or on the title card) and the autopilot flies
  autopilotOnBlur: true, // tab away to your editor → the autopilot keeps the ship alive while you tweak

  // ── Look (renderer) ──
  bloomStrength: 0.85, // how hard the hot stuff glows
  bloomRadius: 0.6,
  bloomThreshold: 1.0, // only light brighter than this blooms (lit hulls stay under it; glows sit far above)
  exposure: 1.0,
  showSpeedLines: true, // dust streaks that sell the speed

  // ── HUD ──
  reticleNearDist: 45, // the two aiming rings sit this far down the nose line…
  reticleFarDist: 130, // …line them up on a target and the shot is true

  // ── Audio ──
  masterVolume: 0.8,
  sfxVolume: 1.0,
  musicVolume: 0.55,

  // ── Feel debug ──
  stickDeadzone: 0.12,
  stickCurve: 1.35, // >1 = finer control near the centre of the stick
  rumble: 1.0, // gamepad vibration strength (0 = off)

  // Render interpolation between 120 Hz sim steps. ON = smoothest motion on any
  // display refresh (144/165 Hz especially). OFF = render the latest state for
  // minimum input-to-photon latency (can micro-stutter if refresh != 60/120).
  // Toggle it while flying and feel the difference — this is a taste call.
  interpolate: true,
};

export type Tuning = typeof TUNING;
