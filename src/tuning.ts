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
  camLookAhead: 45, // the lens points at the nose line this far ahead (more = ship sits lower in the frame)
  fovBase: 68,
  fovBoostKick: 12, // added FOV at full boost (sells speed)
  fovBrakePinch: 5, // removed FOV at full brake
  fovResponse: 5.0,
  camBoostDolly: 2.6, // the camera falls back this far at full boost
  camBrakeDolly: 1.6, // and creeps in this far at full brake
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
  dartHp: 2, // fodder: a couple of gatling rounds
  dartSpeed: 34, // closing speed on top of the world scroll
  dartSpacing: 6.5, // gap between neighbours in a formation
  enemyDriftAmp: 8, // how much darts weave
  enemyDriftFreq: 1.3, // weave tempo (rad/s)
  dartBreakTime: 0.5, // seconds before it would reach you that a formation splits around you instead of ramming
  dartBreakAccel: 100, // how hard they peel off (u/s²)
  dartDiveZ: 170, // late-sortie divers leave the formation here and come straight for you
  dartDiveTurn: 22, // sideways speed a diver can correct with (u/s): shoot it, or outrun it
  dartFireZ: 180, // late-sortie shooters loose their single bolt inside this range
  strikerHp: 4, // one rocket's worth
  strikerHoldZ: 105, // where strikers park off your nose
  strikerStrafe: 9, // half-width of the side-to-side strafe
  strikerStrafeFreq: 1.5, // strafe tempo (rad/s)
  strikerBurst: 3, // bolts per burst
  strikerBurstGap: 0.13, // seconds between the bolts of one burst
  strikerFireEvery: 2.3, // seconds between bursts
  strikerLead: 0.85, // 0 = aims at where you are … 1 = at where you will be
  strikerShiftEvery: 5.5, // seconds on one station before it repositions
  strikerStay: 16, // seconds before an ignored striker peels away
  mineHp: 2, // shoot one from range and the whole cluster goes up, paid in full
  mineSpacing: 9, // gap between the mines of a cluster (inside mineBlastRadius: one sets off the next)
  mineTriggerRadius: 13, // proximity fuse
  mineFuseTime: 0.5, // seconds from arming to detonation (brake, and it goes off ahead of you)
  mineBlastRadius: 17, // reach of the blast: other mines, rocks — and you
  mineBlastDamage: 4, // to other enemies (chain reactions)
  mineBlastPlayerDamage: 24, // to your shields, if you are inside it
  gunshipHp: 16, // the heavy: most of a second of gatling on target
  gunshipHoldZ: 150, // where a gunship parks
  gunshipFireEvery: 2.6, // seconds between fans
  gunshipFan: 5, // orbs per fan
  gunshipFanSpread: 8, // gap between neighbouring orbs when the fan reaches you
  gunshipStay: 24, // seconds before an ignored gunship withdraws
  boltSpeed: 120, // enemy fire closing speed
  orbSpeed: 70, // orbs are slow: you fly around them
  enemyFireRateScale: 1.0, // global multiplier on how often enemies shoot
  enemyFireMinZ: 45, // nobody fires from closer than this, or from behind you
  enemyBoltCap: 14, // drones hold fire rather than put more shots than this in the air at once

  // ── Debris field ──
  asteroidEveryMeters: 6, // one rock per this much travel while the field is active
  asteroidMinRadius: 2.2, // gravel…
  asteroidMaxRadius: 9, // …to boulders (most rocks are small)
  asteroidHpPerRadius: 1.6, // hp = radius × this; shells and rockets shatter any rock
  asteroidDrift: 1.2, // slow sideways drift (u/s); rocks beside the safe lane hold still
  asteroidSplitRadius: 5.5, // rocks at least this big crack into fragments under gunfire
  asteroidSplitSpeed: 7, // how fast the fragments fly apart (u/s)
  fieldSpread: 2.2, // the field is this many movement boxes wide and tall (most rocks are scenery)
  fieldLaneRadius: 6, // half-width of the corridor the field always leaves open

  // ── The frigate (sortie finale) ──
  bossHoldZ: 150, // where it parks
  bossJumpZ: 620, // where it drops out of its jump, far up the rail
  bossArriveTime: 3.2, // seconds to brake from the jump point to the hold (armoured, guns cold)
  bossSwayX: 6, // how far the hull drifts side to side while it fights…
  bossSwayY: 2.5, // …and up and down
  bossSwayPeriod: 9, // seconds per side-to-side drift
  bossTurretHp: 8, // hit points of each turret (a gatling round takes gatlingDamage)
  bossVolleyEvery: 1.2, // quiet seconds between turret volleys (upper pair, lower pair, upper…)
  bossVolleyBurst: 3, // bolts per turret in a volley
  bossVolleyGap: 0.12, // seconds between one turret's bolts
  bossCoreHp: 260, // about two heat bars of gatling on target: even a clean pilot sits through a lance cycle, most need three
  bossShutterTime: 0.9, // seconds the shutters take to slide open or shut
  bossShutterOpen: 0.5, // how far open (0..1) before shots reach the core
  bossSealedTime: 2.2, // core cycle: seconds sealed between lance attacks (orb fans)
  bossOrbEvery: 0.75, // seconds between orb fans while sealed (the last one always lands before the lance locks)
  bossOrbCount: 5, // orbs per fan
  bossOrbSpread: 8, // gap between neighbouring orbs when the fan reaches you
  bossBeamCharge: 1.6, // seconds of telegraph
  bossBeamLock: 0.6, // share of the telegraph after which the aim stops following you
  bossBeamTime: 2.2, // seconds the lance sweeps
  bossBeamRadius: 3.2, // how thick the lance is: it touches a ship whose centre is within this + shipRadius
  bossBeamChase: 20, // how fast the lance hunts you in the hound sweep (the ship tops out near 31)
  bossVentTime: 2.6, // seconds the shutters stay open after the lance: the window to punish
  bossTimeout: 48, // seconds before it jumps out if you can't crack it (the autopilot needs about 26)
  bossLeaveTime: 2.6, // seconds it takes to pull away once it gives up
  bossDeathTime: 2.0, // sim-seconds of secondary explosions before the hull goes
  bossTimeScore: 150, // kill bonus per second left on the timeout clock

  // ── Mission / scoring ──
  missionMode: "sortie" as "sortie" | "endless" | "sandbox", // "endless" = waves loop forever, no debrief; "sandbox" = an empty range
  sortiePace: 1.0, // script speed (it also runs with your throttle: boost through a lull, brake to buy time)
  waveSize: 1.0, // multiplier on the drones in every formation
  lateShooters: 2, // darts per late-sortie formation that loose a bolt
  lateDivers: 1, // darts per late-sortie formation that dive at you
  bossAddsEvery: 11, // seconds between light dart adds while the frigate is in play (0 = none)
  debriefDelay: 2.5, // seconds from the frigate leaving to the debrief card
  hintSpacing: 4, // seconds a control hint has to itself before the rocket or roll hint may replace it
  endlessRamp: 0.15, // endless: pressure added by every loop (bigger formations, faster fire)
  dartScore: 100,
  strikerScore: 400,
  mineScore: 150, // shot down — a mine you trip yourself pays nothing
  gunshipScore: 1500,
  turretScore: 600,
  coreScore: 5000,
  rankParScore: 60000, // the score that earns full marks
  rankParTime: 100, // the sortie time (s) that earns full marks; boosting gets you there
  rankS: 88, // grade points (0–100) each rank asks for
  rankA: 70,
  rankB: 48,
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
  bloomRadius: 0.6, // 0 = a tight halo around the light, 1 = a wide haze
  bloomThreshold: 1.0, // only light brighter than this blooms (lit hulls stay under it; glows sit far above)
  exposure: 1.0,
  sunLight: 1.0, // the warm hard light from ahead-left: rims and glints (much over 1 and a banked white wing glints past the bloom line)
  keyLight: 2.5, // the cool light from over the camera's shoulder: what the player sees of a hull
  fillLight: 0.8, // sky above and nebula below: colour in the shadows (a white hull must stay under 1.0)
  vignette: 0.3, // how far the corners of the frame fall off (0 = none)
  filmGrain: 1.0, // fine animated grain (0 = clean; it also keeps the dark sky from banding)
  lensFringe: 1.0, // colour split at the frame edge: faint at rest, rises with boost and on a hit (0 = off)
  speedBlur: 1.0, // radial smear at the frame edge at full boost (0 = off)
  hazeStart: 0.5, // distance haze begins at this fraction of enemySpawnZ and is total just past it
  skyDrift: 1.0, // how far the sky wheels about the sun over a sortie (1 = about 13 degrees in 100 s, 0 = fixed)
  dynamicResolution: true, // render fewer pixels when frames run long, give them back when there is headroom
  showSpeedLines: true, // dust streaks that sell the speed

  // ── Effects (particles, trails, impact feedback) ──
  fxDensity: 1.0, // particle count multiplier (0.4 = lean … 1 = full)
  fxScreenFlash: 1.0, // strength of full-screen flashes (0 = none)
  fxImpactShake: 1.0, // camera shake and recoil from weapons and impacts (on top of camShake / camRecoil)
  tracerLength: 15, // gatling streak length (world units)
  tracerWidth: 0.5, // gatling streak thickness
  exhaustLength: 1.0, // engine trail length multiplier

  // ── Models (how the fighter, the drones and the frigate move and light up) ──
  surfaceThrow: 1.0, // how far the fighter's elevons, flaps and rudders swing with the stick (0 = rigid)
  flameLength: 1.0, // length of the fighter's engine flames (boost still stretches them about fourfold)
  shieldFlash: 1.0, // brightness of the shell that lights around the hull when you are hit (0 = none)
  mercyBlink: 11, // blinks per second while the ship cannot be hurt: after a hit, after a respawn (0 = steady)
  droneGlow: 1.0, // brightness of the drones' eyes, cannons and hearts
  droneTell: 0.9, // seconds before a burst that a striker's cannons start to glow (a gunship a fifth longer, a dart's eye half)
  frigateGlare: 1.0, // strength of the engine glare the frigate's bow is silhouetted against

  // ── HUD ──
  reticleNearDist: 45, // the two aiming rings sit this far down the nose line…
  reticleFarDist: 130, // …line them up on a target and the shot is true
  hudScale: 1.0, // size of the flight instruments (1 = as designed)
  hudHeatCaution: 0.7, // gatling heat at which its gauge turns amber
  hudBannerTime: 3.2, // seconds a phase banner stays on screen
  hudHintTime: 6.0, // seconds a control hint waits for you to try it
  hudToastTime: 4.5, // seconds a notice stays up (each extra line adds a little)
  hudKeyStrip: true, // the row of key icons along the bottom edge
  hudSimStats: true, // the fps / frame time / sim rate line

  // ── Audio ──
  masterVolume: 0.8,
  sfxVolume: 1.0,
  musicVolume: 0.29,
  weaponVolume: 1.0, // your guns: gatling, artillery launch, rockets
  pingVolume: 1.0, // the artillery casing ping — the signature sound
  blastVolume: 1.0, // explosions, kills, hits
  threatVolume: 1.0, // enemy fire, near misses, the frigate
  engineVolume: 1.0, // engine, boost roar, wind, retros, barrel roll
  cockpitVolume: 1.0, // lock tones, alarms, chimes, interface
  audioTapeDepth: 0.6, // how far pitch follows the time scale (1 = true tape speed, 0 = not at all)
  audioPauseStop: 0.35, // seconds the tape takes to stop when you pause
  audioDuck: 0.45, // how far the score dips under the big hits (0 = never)
  audioStereoWidth: 1.0, // how wide off-axis sounds sit (0 = mono)
  audioDistance: 1.0, // how fast far-off sounds fade and dull (0 = everything is close)
  autopilotHush: 0.4, // sound-effect level while the autopilot flies (title card, tabbed away)
  musicTempo: 112, // beats per minute of the score
  musicReact: 1.0, // how hard the score follows the fight (0 = it stays calm)

  // ── Feel debug ──
  stickDeadzone: 0.12,
  stickCurve: 1.35, // >1 = finer control near the centre of the stick
  rumble: 1.0, // gamepad vibration strength (0 = off)
  replaySeconds: 5, // length of the instant-replay loop (the / key)

  // Render interpolation between 120 Hz sim steps. ON = smoothest motion on any
  // display refresh (144/165 Hz especially). OFF = render the latest state for
  // minimum input-to-photon latency (can micro-stutter if refresh != 60/120).
  // Toggle it while flying and feel the difference — this is a taste call.
  interpolate: true,

  // ── Telemetry (G: the feel graphs) ──
  telemetrySeconds: 5, // sim-seconds across each strip chart (shorter = zoom in on a response)
};

export type Tuning = typeof TUNING;
