// ─────────────────────────────────────────────────────────────────────────────
// boss.ts — the frigate: the range's picket ship, and the sortie's final exam.
//
// It is the one fight in the game with a shape, and it is built to be READ:
//
//   arriving  brakes in from its jump point — armoured, guns cold
//   turrets   four hard points fire in pairs: upper, lower, upper … never all at once
//   core      the reactor cycle, a loop of clear beats:
//               SEALED    orb fans keep you moving
//               CHARGING  the shutters open and the lance takes aim (the telegraph)
//               FIRING    the lance sweeps the movement box
//               VENTING   shutters open, nothing firing — the window to punish
//               closing   … and round again, with the next sweep
//   dying     secondary explosions ripple along the hull, then it goes
//   leaving   out of time: it seals up and pulls away
//
// The risk/reward at its heart: the core can only be hurt while the shutters are
// open, and they only open because the lance is about to fire.
//
// The hull itself is not an enemy. Its turrets, its core and its armour plates
// are (brain "mount"): every tick this module puts them at boss.pos + their
// frigate-layout offset and decides which of them can be hurt. Shots, locks,
// score and kills then run through the same code as for any other enemy.
// The plates that cover the two shutters slide apart with them, so a sealed eye
// sparks where its lids are and an open one has to be shot through.
//
// FAIRNESS — the promises tests/boss.test.ts holds this file to:
//   • the telegraph rides the ship while the aim hunts; when the aim locks
//     (boss.beamLocked) it leaves the ship, drawing back along the cut to come
//   • a cut is aimed at where the ship WAS when the aim locked, and the lock
//     always comes a readable beat before the cut: step off the line and it
//     misses; stand still and it does not
//   • between cuts the lance parks outside the movement box, where it can reach nobody
//   • the hound hunts slower than the ship flies
//   • orb fans are timed to land before the lance locks, never together with a cut
// ─────────────────────────────────────────────────────────────────────────────
import type { World, Boss, BossState, BossSweep, Enemy, EnemyKind, Vec3 } from "../world.ts";
import { findEnemy } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { FRIGATE } from "../frigate-layout.ts";
import { rand, randRange, randSigned, clamp } from "./rng.ts";
import { spawnEnemy } from "./enemies.ts";
import { fireAtShip } from "./bolts.ts";
import { hurtShip } from "./damage.ts";

const TAU = Math.PI * 2;

// ── shape constants (the dials worth turning live are in tuning.ts, "The frigate") ──
const ARRIVE_DROP = FRIGATE.arriveDrop; // it comes in this far above the rail and settles onto it
const SWAY_EASE_IN = 2.5; // seconds for the sway to build once it has parked
const SWAY_Y_RATIO = 1.37; // the vertical drift runs this much faster than the sideways one (never quite repeats)
const FIRST_VOLLEY = 0.9; // seconds between "turrets live" and the first bolt
const BOLT_SCATTER = 1.0; // aim error on each turret bolt (world units at the ship)
const FIRST_FAN = 0.15; // seconds into a sealed beat before the first orb fan
const ORB_PORT_X = FRIGATE.coreRadius + FRIGATE.shutterTravel; // orb ports flank the aperture, clear of the shutters
const TRACK_RATE = 9; // how tightly the lance's aim follows the ship until it locks (1/s)
const PARK_CLEAR = 1.5; // the lance parks this far beyond the reach of a ship pressed against the box edge
const DEATH_SINK = 7; // the wreck falls out of formation (u/s², downward)…
const DEATH_DRIFT = 10; // …and slides back down the rail (u/s²)
const BOOM_SLOW = 0.24; // seconds between secondary explosions when the dying starts…
const BOOM_FAST = 0.07; // …and at the very end (the ripple accelerates into the finale)
const LEAVE_CLIMB = 0.12; // it noses up a little as it pulls away

/** The order the sweeps come in: the plain one first, the one that hunts you last. */
const SWEEPS: BossSweep[] = ["rake", "pillar", "hound"];

/**
 * A cutting sweep, as shares of T.bossBeamTime: `cuts` strokes across the box of
 * `cut` each; between two of them the parked lance spends `slide` following the
 * ship to its new line, then `hold` dead still on it — the tell, about half a
 * second at the default beam time. (cuts·cut + (cuts − 1)·(slide + hold) = 1.)
 */
interface CutShape { cuts: number; cut: number; slide: number; hold: number; }
const CUTS: { rake: CutShape; pillar: CutShape } = {
  rake: { cuts: 2, cut: 0.32, slide: 0.12, hold: 0.24 }, // two long scythes across the width
  pillar: { cuts: 3, cut: 0.1, slide: 0.09, hold: 0.26 }, // three quick chops down the height
};
const HOUND_BITE = 0.12; // share of the beam time the hound burns the spot it locked before it moves
const HOUND_RAMP = 0.14; // share of the beam time it takes to reach T.bossBeamChase
const HOUND_LAG = 5; // how tightly its quarry point follows the ship (1/s): a hard juke shakes it for a moment

// ── spawning ────────────────────────────────────────────────────────────────

/** Bring the frigate in (called once by the mission director at the finale). */
export function spawnBoss(w: World, T: Tuning) {
  if (w.boss) return; // the range only has the one
  const z = Math.max(T.bossHoldZ, T.bossJumpZ);
  const boss: Boss = {
    id: w.nextId++,
    pos: { x: 0, y: ARRIVE_DROP, z },
    prev: { x: 0, y: ARRIVE_DROP, z },
    state: "arriving",
    stateT: 0,
    fightT: 0,
    shutter: 0,
    prevShutter: 0,
    beat: "sealed",
    beatT: 0,
    cycle: 0,
    sweep: "rake",
    stroke: 0,
    beamCharge: 0,
    beamOn: false,
    beamLocked: false,
    beamX: 0, beamY: 0, prevBeamX: 0, prevBeamY: 0,
    beamFromX: 0, beamFromY: 0, beamToX: 0, beamToY: 0,
    fireCd: 0,
    volley: 0,
    burst: 0,
    coreId: 0,
    turretIds: [],
  };
  w.boss = boss;

  // Parts go in as: core, turrets, plates. When a shell's fuse brushes two of them
  // on the same tick the earlier one takes the direct hit — the part, not the plating.
  const F = FRIGATE;
  const quiet = w.events.length;
  boss.coreId = mount(w, boss, "core", F.core, F.coreRadius, T).id;
  for (const t of F.turrets) boss.turretIds.push(mount(w, boss, "turret", t, F.turretRadius, T).id);
  for (const p of F.plates) mount(w, boss, "hull", p, p.r, T);
  for (const p of F.shutterPlates) mount(w, boss, "hull", p, p.r, T, p.y >= 0 ? 1 : -1);
  w.events.length = quiet; // the parts are not contacts of their own: the frigate announces itself, once
  w.events.push({ kind: "bossArrive" });
}

/**
 * One part of the frigate: an enemy that rides the hull at a fixed offset and never
 * acts on its own. What the kind is worth and how much it takes is the roster's
 * business (enemies.ts); where it sits and how big it is comes from the layout.
 * `lid`: +1 / −1 for a plate that rides the upper / lower shutter (kept in slot.y).
 */
function mount(w: World, boss: Boss, kind: EnemyKind, at: Vec3, radius: number, T: Tuning, lid = 0): Enemy {
  const e = spawnEnemy(w, kind, boss.pos.x + at.x, boss.pos.y + at.y, boss.pos.z + at.z, T);
  e.brain = "mount";
  e.anchor.x = at.x; e.anchor.y = at.y; e.anchor.z = at.z;
  e.slot.x = 0; e.slot.y = lid;
  e.radius = radius;
  e.parentId = boss.id;
  e.armored = true; // nothing can be hurt until the arrival is over
  e.lockable = false;
  e.fireCd = 1e9; // the hull does the shooting (boss.fireCd)
  e.burst = 0;
  e.fuse = 0;
  return e;
}

// ── the tick ────────────────────────────────────────────────────────────────

export function updateBoss(w: World, dt: number, T: Tuning) {
  const boss = w.boss;
  if (!boss) return;
  const x0 = boss.pos.x, y0 = boss.pos.y, z0 = boss.pos.z;
  boss.stateT += dt;

  // 1 — where the hull is this tick
  switch (boss.state) {
    case "arriving": glideIn(boss, T); break;
    case "turrets":
    case "core": boss.fightT += dt; holdStation(boss, T); break;
    case "dying": fallAway(boss, dt); break;
    case "leaving": pullAway(boss, dt, T); break;
  }

  // 2 — its parts ride along
  const perSecond = dt > 0 ? 1 / dt : 0;
  const turrets = rideHull(w, boss, (boss.pos.x - x0) * perSecond, (boss.pos.y - y0) * perSecond, (boss.pos.z - z0) * perSecond);

  // 3 — what it does about you
  switch (boss.state) {
    case "arriving":
      if (boss.stateT >= T.bossArriveTime) {
        enter(w, boss, "turrets");
        boss.fireCd = FIRST_VOLLEY;
      }
      break;
    case "turrets":
      if (turrets === 0) {
        enter(w, boss, "core");
        boss.beat = "sealed"; boss.beatT = 0; boss.cycle = 0;
        boss.fireCd = FIRST_FAN; boss.volley = 0; boss.burst = 0;
      } else if (boss.fightT >= T.bossTimeout) giveUp(w, boss);
      else volleys(w, boss, dt, T);
      break;
    case "core":
      if (!findEnemy(w, boss.coreId)) startDying(w, boss, T);
      else if (boss.fightT >= T.bossTimeout) giveUp(w, boss);
      else coreCycle(w, boss, dt, T);
      break;
    case "dying":
      boss.fireCd -= dt;
      if (boss.fireCd <= 0) {
        secondary(w, boss);
        boss.fireCd += mix(BOOM_SLOW, BOOM_FAST, clamp(boss.stateT / Math.max(0.1, T.bossDeathTime), 0, 1));
      }
      if (boss.stateT >= T.bossDeathTime) die(w, boss, T);
      break;
    case "leaving":
      slideShutter(boss, false, dt, T);
      if (boss.stateT >= T.bossLeaveTime) {
        w.events.push({ kind: "bossEscape" });
        retire(w, boss);
      }
      break;
  }

  // 4 — the shutters have moved: their plates go with them, and who can be hurt is settled
  if (w.boss) {
    seatLids(w, boss);
    armour(w, boss, T);
  }
}

function enter(w: World, boss: Boss, state: BossState) {
  boss.state = state;
  boss.stateT = 0;
  w.events.push({ kind: "bossPhase", state });
}

// ── hull motion ─────────────────────────────────────────────────────────────

/** Arrival: drops out of its jump far up the rail, brakes hard, settles soft. */
function glideIn(boss: Boss, T: Tuning) {
  const u = clamp(boss.stateT / Math.max(0.1, T.bossArriveTime), 0, 1);
  const left = (1 - u) * (1 - u) * (1 - u);
  boss.pos.x = 0;
  boss.pos.y = ARRIVE_DROP * left;
  boss.pos.z = T.bossHoldZ + Math.max(0, T.bossJumpZ - T.bossHoldZ) * left;
}

/** The fight: it holds its distance and drifts, slow and heavy, so its parts are never a sitting target. */
function holdStation(boss: Boss, T: Tuning) {
  const build = smooth(boss.fightT / SWAY_EASE_IN);
  const a = (TAU * boss.fightT) / Math.max(1, T.bossSwayPeriod);
  boss.pos.x = T.bossSwayX * build * Math.sin(a);
  boss.pos.y = T.bossSwayY * build * Math.sin(a * SWAY_Y_RATIO);
  boss.pos.z = T.bossHoldZ;
}

/** Dying: the wreck falls out of formation, faster and faster. */
function fallAway(boss: Boss, dt: number) {
  boss.pos.y -= DEATH_SINK * boss.stateT * dt;
  boss.pos.z += DEATH_DRIFT * boss.stateT * dt;
}

/** Leaving: constant thrust back up the rail — slow off the mark, gone by the end. */
function pullAway(boss: Boss, dt: number, T: Tuning) {
  const time = Math.max(0.1, T.bossLeaveTime);
  const v = (2 * Math.max(0, T.bossJumpZ - T.bossHoldZ) * boss.stateT) / (time * time);
  boss.pos.z += v * dt;
  boss.pos.y += v * dt * LEAVE_CLIMB;
}

/** Put every living part at its offset on the hull, moving with it. Returns how many turrets still stand. */
function rideHull(w: World, boss: Boss, vx: number, vy: number, vz: number): number {
  let turrets = 0;
  for (const e of w.enemies) {
    if (e.parentId !== boss.id || !e.alive) continue;
    e.pos.x = boss.pos.x + e.anchor.x;
    e.pos.y = boss.pos.y + e.anchor.y;
    e.pos.z = boss.pos.z + e.anchor.z;
    e.vel.x = vx; e.vel.y = vy; e.vel.z = vz;
    if (e.kind === "turret") turrets += 1;
  }
  return turrets;
}

/** The plates on the two lids of the eye slide apart with them: exactly as far as the shutters are open. */
function seatLids(w: World, boss: Boss) {
  const lift = boss.shutter * FRIGATE.shutterTravel;
  for (const e of w.enemies) {
    if (e.parentId === boss.id && e.slot.y !== 0) e.pos.y = boss.pos.y + e.anchor.y + e.slot.y * lift;
  }
}

/**
 * Who can be hurt right now. Turrets: while they are the fight. The core: exactly
 * while the shutters are open far enough to shoot through. Plates: never.
 * A part that cannot be hurt cannot be locked either.
 */
function armour(w: World, boss: Boss, T: Tuning) {
  const turretsOpen = boss.state === "turrets";
  const coreOpen = boss.state === "core" && boss.shutter >= T.bossShutterOpen;
  for (const e of w.enemies) {
    if (e.parentId !== boss.id) continue;
    const open = e.kind === "turret" ? turretsOpen : e.id === boss.coreId ? coreOpen : false;
    e.armored = !open;
    e.lockable = open;
  }
}

function slideShutter(boss: Boss, open: boolean, dt: number, T: Tuning) {
  const d = dt / Math.max(0.05, T.bossShutterTime);
  boss.shutter = open ? Math.min(1, boss.shutter + d) : Math.max(0, boss.shutter - d);
}

// ── turrets ─────────────────────────────────────────────────────────────────
// One pair per volley, the two turrets firing turn about: bolts arrive as a
// stitched line from both bow quarters. Even volleys aim straight at the ship
// (keep moving and they miss); odd ones walk their bolts along the course it
// is flying (change course and they miss). When a pair is gone the other one
// takes every volley, so the pressure holds until the last turret dies.

function volleys(w: World, boss: Boss, dt: number, T: Tuning) {
  if (T.enemyFireRateScale <= 0 || !w.ship.alive) return; // guns cold — and nobody fires at a wreck
  boss.fireCd -= dt;
  if (boss.fireCd > 0) return;

  const perTurret = Math.max(1, Math.round(T.bossVolleyBurst));
  if (boss.burst <= 0) boss.burst = perTurret * 2;
  const shot = Math.max(0, perTurret * 2 - boss.burst);
  const ids = boss.turretIds;
  let pair = (boss.volley % 2) * 2; // 0 = the upper pair, 2 = the lower
  if (!findEnemy(w, ids[pair]) && !findEnemy(w, ids[pair + 1])) pair = 2 - pair;
  const gun = findEnemy(w, ids[pair + (shot % 2)]);
  if (gun) turretShot(w, gun, Math.floor(shot / 2), perTurret, boss.volley % 2 === 1, T);

  boss.burst -= 1;
  if (boss.burst > 0) {
    boss.fireCd += Math.max(0.02, T.bossVolleyGap * 0.5);
  } else {
    boss.volley += 1;
    boss.fireCd += Math.max(0.1, T.bossVolleyEvery / T.enemyFireRateScale);
  }
}

function turretShot(w: World, gun: Enemy, bolt: number, perTurret: number, leading: boolean, T: Tuning) {
  const s = w.ship;
  const z = gun.pos.z - gun.radius; // the muzzle: the front of the dome
  let offX = randSigned(w) * BOLT_SCATTER;
  let offY = randSigned(w) * BOLT_SCATTER;
  if (leading) {
    // walk the burst along the ship's course: the last bolt lands where it will be
    const eta = (z / Math.max(1, T.boltSpeed)) * ((bolt + 1) / perTurret);
    offX += clamp(s.pos.x + s.vel.x * eta, -T.boxHalfWidth, T.boxHalfWidth) - s.pos.x;
    offY += clamp(s.pos.y + s.vel.y * eta, -T.boxHalfHeight, T.boxHalfHeight) - s.pos.y;
  }
  fireAtShip(w, "bolt", gun.pos.x, gun.pos.y, z, T, "turret", 0, offX, offY);
}

// ── the core cycle ──────────────────────────────────────────────────────────

function coreCycle(w: World, boss: Boss, dt: number, T: Tuning) {
  boss.beatT += dt;
  switch (boss.beat) {
    case "sealed":
      orbFans(w, boss, dt, T);
      if (boss.beatT >= T.bossSealedTime) takeAim(w, boss, T);
      break;
    case "charging": {
      const charge = Math.max(0.1, T.bossBeamCharge);
      const lockAt = charge * clamp(T.bossBeamLock, 0.05, 0.95);
      slideShutter(boss, true, dt, T);
      boss.beamCharge = Math.min(1, boss.beatT / charge);
      if (!boss.beamLocked) {
        if (boss.beatT >= lockAt) boss.beamLocked = true;
        else mark(w, boss, dt);
      }
      // the telegraph sits on the mark while the aim hunts; locked, it draws back to where the lance will ignite
      const drawn = boss.beamLocked ? smooth((boss.beatT - lockAt) / (charge - lockAt)) : 0;
      boss.beamX = mix(boss.beamFromX, boss.beamToX, drawn);
      boss.beamY = mix(boss.beamFromY, boss.beamToY, drawn);
      if (boss.beatT >= charge) openFire(w, boss);
      break;
    }
    case "firing":
      slideShutter(boss, true, dt, T);
      if (sweepLance(w, boss, dt, T)) {
        boss.beat = "venting";
        boss.beatT = 0;
        quench(w, boss);
      }
      break;
    case "venting":
      slideShutter(boss, true, dt, T);
      if (boss.beatT >= T.bossVentTime) {
        boss.beat = "closing";
        boss.beatT = 0;
      }
      break;
    case "closing":
      slideShutter(boss, false, dt, T);
      if (boss.shutter <= 0) {
        boss.beat = "sealed";
        boss.beatT = 0;
        boss.cycle += 1;
        boss.fireCd = FIRST_FAN;
      }
      break;
  }
  if (boss.beamOn) burn(w, boss, T);
}

/**
 * Sealed: slow orb fans from the ports beside the aperture — a flat bar, then an
 * upright one — so nobody sits on the core's axis waiting for the shutters.
 * A fan is only fired if it will land before the lance locks: the two never
 * have to be dodged together.
 */
function orbFans(w: World, boss: Boss, dt: number, T: Tuning) {
  if (T.enemyFireRateScale <= 0 || !w.ship.alive) return;
  boss.fireCd -= dt;
  if (boss.fireCd > 0) return;
  boss.fireCd += Math.max(0.1, T.bossOrbEvery / T.enemyFireRateScale);

  const lands = boss.beatT + boss.pos.z / Math.max(1, T.orbSpeed);
  const locks = T.bossSealedTime + T.bossBeamCharge * clamp(T.bossBeamLock, 0.05, 0.95);
  if (lands > locks) return;

  const count = Math.max(1, Math.round(T.bossOrbCount));
  const flat = boss.volley % 2 === 0;
  const x = boss.pos.x + (flat ? -ORB_PORT_X : ORB_PORT_X);
  for (let i = 0; i < count; i++) {
    const off = (i - (count - 1) / 2) * T.bossOrbSpread;
    fireAtShip(w, "orb", x, boss.pos.y, boss.pos.z, T, "hull", 0, flat ? off : 0, flat ? 0 : off);
  }
  boss.volley += 1;
}

// ── the lance ───────────────────────────────────────────────────────────────
// boss.beamX / beamY is where the lance meets the plane of the movement box:
// the telegraph while it charges, the burning spot once it fires.
//
// The telegraph is a wind-up. While the aim hunts it rides the ship; when the
// aim locks, the spot the ship was on becomes the mark and the telegraph stops
// following. For a cutting sweep (rake, pillar) it then draws back from the
// mark along the cut to come — sideways for a rake, up or down for a pillar —
// out past the edge of the box, where the lance ignites and scythes straight
// back across, through the mark, to the far edge. There it parks, re-aims — it
// slides to your new position and stops — and cuts back. The hound has no
// wind-up: it stays on the mark, ignites there and comes after you.

/** SEALED → CHARGING: pick this cycle's sweep and put the mark on the ship. */
function takeAim(w: World, boss: Boss, T: Tuning) {
  boss.beat = "charging";
  boss.beatT = 0;
  boss.sweep = SWEEPS[boss.cycle % SWEEPS.length];
  boss.stroke = 0;
  boss.beamCharge = 0;
  boss.beamLocked = false;
  const side = rand(w) < 0.5 ? -1 : 1; // which edge of the box the first cut comes from
  const s = w.ship.pos;
  // from = the mark, to = where the lance will ignite (for the hound they are one point)
  boss.beamX = boss.beamFromX = s.x;
  boss.beamY = boss.beamFromY = s.y;
  boss.beamToX = boss.sweep === "rake" ? side * parkX(T) : s.x;
  boss.beamToY = boss.sweep === "pillar" ? side * parkY(T) : s.y;
  w.events.push({ kind: "bossCharge" });
}

/** Charging, not yet locked: the mark rides the ship (a little behind a fast one), and the cut to come moves with it. */
function mark(w: World, boss: Boss, dt: number) {
  const k = 1 - Math.exp(-TRACK_RATE * dt);
  const s = w.ship.pos;
  boss.beamFromX += (s.x - boss.beamFromX) * k;
  boss.beamFromY += (s.y - boss.beamFromY) * k;
  if (boss.sweep !== "rake") boss.beamToX = boss.beamFromX;
  if (boss.sweep !== "pillar") boss.beamToY = boss.beamFromY;
}

/** Parked between cuts, the aim follows the ship along whatever the sweep leaves free: a rake its altitude, a pillar its column. */
function follow(w: World, boss: Boss, dt: number) {
  const k = 1 - Math.exp(-TRACK_RATE * dt);
  const s = w.ship.pos;
  if (boss.sweep !== "rake") boss.beamToX += (s.x - boss.beamToX) * k;
  if (boss.sweep !== "pillar") boss.beamToY += (s.y - boss.beamToY) * k;
}

/** CHARGING → FIRING: the lance ignites where the telegraph has been pointing. */
function openFire(w: World, boss: Boss) {
  boss.beat = "firing";
  boss.beatT = 0;
  boss.stroke = 0;
  boss.beamOn = true;
  boss.beamCharge = 1;
  boss.beamLocked = true;
  boss.beamFromX = boss.beamX;
  boss.beamFromY = boss.beamY;
  aimAcross(boss);
  w.events.push({ kind: "bossBeam" });
}

/** A cut ends straight across the box from where it began. */
function aimAcross(boss: Boss) {
  if (boss.sweep === "rake") boss.beamToX = -boss.beamFromX;
  else if (boss.sweep === "pillar") boss.beamToY = -boss.beamFromY;
}

/** One tick of the live lance. Returns true when the sweep is over. */
function sweepLance(w: World, boss: Boss, dt: number, T: Tuning): boolean {
  const time = Math.max(0.1, T.bossBeamTime);
  const p = boss.beatT / time;
  if (p >= 1) return true;
  if (boss.sweep === "hound") hunt(w, boss, time, dt, T);
  else cut(w, boss, CUTS[boss.sweep], p, dt);
  return false;
}

/** Rake / pillar: cut, park, re-aim, cut back. `p` is 0..1 through the sweep. */
function cut(w: World, boss: Boss, shape: CutShape, p: number, dt: number) {
  const period = shape.cut + shape.slide + shape.hold;
  const k = Math.min(shape.cuts - 1, Math.floor(p / period));
  const local = p - k * period;
  const cutting = k === shape.cuts - 1 || local < shape.cut;
  const leg = cutting ? k * 2 : k * 2 + 1;

  while (boss.stroke < leg) {
    boss.stroke += 1;
    boss.beamFromX = boss.beamToX;
    boss.beamFromY = boss.beamToY;
    if (boss.stroke % 2 === 1) {
      // parked on the far edge: start lining up the way back, on the ship as it is now
      boss.beamLocked = false;
      if (boss.sweep === "rake") boss.beamToY = w.ship.pos.y;
      else boss.beamToX = w.ship.pos.x;
    } else {
      boss.beamLocked = true;
      aimAcross(boss);
    }
  }

  let u: number;
  if (cutting) {
    u = smooth(local / shape.cut);
  } else {
    const r = (local - shape.cut) / shape.slide;
    if (r < 1) follow(w, boss, dt);
    else boss.beamLocked = true;
    u = smooth(r);
  }
  boss.beamX = mix(boss.beamFromX, boss.beamToX, u);
  boss.beamY = mix(boss.beamFromY, boss.beamToY, u);
}

/** Hound: burn the locked spot for a moment, then go after the ship — with inertia, and never as fast as it can fly. */
function hunt(w: World, boss: Boss, time: number, dt: number, T: Tuning) {
  // the quarry point trails the ship a little: the lance commits to where you were heading
  const k = 1 - Math.exp(-HOUND_LAG * dt);
  const s = w.ship.pos;
  boss.beamToX += (s.x - boss.beamToX) * k;
  boss.beamToY += (s.y - boss.beamToY) * k;

  const loose = boss.beatT - HOUND_BITE * time;
  if (loose <= 0) return;
  boss.beamLocked = false;
  const reach = T.bossBeamChase * smooth(loose / (HOUND_RAMP * time)) * dt;
  const dx = boss.beamToX - boss.beamX, dy = boss.beamToY - boss.beamY;
  const d = Math.hypot(dx, dy);
  if (d <= reach) {
    boss.beamX = boss.beamToX;
    boss.beamY = boss.beamToY;
  } else {
    boss.beamX += (dx / d) * reach;
    boss.beamY += (dy / d) * reach;
  }
}

/** The lance costs shield while the ship is inside it (hurtShip's mercy frames space the touches out). */
function burn(w: World, boss: Boss, T: Tuning) {
  const s = w.ship.pos;
  if (Math.hypot(s.x - boss.beamX, s.y - boss.beamY) <= T.bossBeamRadius + T.shipRadius) {
    hurtShip(w, T.beamDamage, "beam", T);
  }
}

/** The lance goes dark, whatever stopped it. */
function quench(w: World, boss: Boss) {
  if (boss.beamOn) w.events.push({ kind: "bossBeamEnd" });
  boss.beamOn = false;
  boss.beamCharge = 0;
  boss.beamLocked = false;
}

/** How far out along x the lance parks between cuts: beyond a ship pressed against the soft edge, plus its own reach. */
function parkX(T: Tuning): number {
  return T.boxHalfWidth * (1 + Math.max(0, T.edgeSoftness) * 0.5) + T.bossBeamRadius + T.shipRadius + PARK_CLEAR;
}

function parkY(T: Tuning): number {
  return T.boxHalfHeight * (1 + Math.max(0, T.edgeSoftness) * 0.5) + T.bossBeamRadius + T.shipRadius + PARK_CLEAR;
}

/** A stretch of the movement-box plane the lance is cutting, or will cut the moment it fires. */
export interface LanceCut { x0: number; y0: number; x1: number; y1: number; }

/**
 * Where must the ship not be? Fills `out` with the cut the lance is making or
 * lining up — for the hound, from the burning spot to the point it is chasing —
 * and returns true; returns false while the lance is cold. Until boss.beamLocked
 * the line still follows the ship. (For pilots: the autopilot, the tests.)
 */
export function lanceCut(boss: Boss, out: LanceCut): boolean {
  if (boss.state !== "core" || (boss.beat !== "charging" && boss.beat !== "firing")) return false;
  const cutting = boss.beamOn && boss.stroke % 2 === 0;
  out.x0 = cutting || boss.sweep === "hound" ? boss.beamX : boss.beamToX;
  out.y0 = cutting || boss.sweep === "hound" ? boss.beamY : boss.beamToY;
  out.x1 = boss.sweep === "rake" && !cutting ? -boss.beamToX : boss.beamToX;
  out.y1 = boss.sweep === "pillar" && !cutting ? -boss.beamToY : boss.beamToY;
  return true;
}

/**
 * How long until the line lanceCut reports starts to burn: the rest of the
 * telegraph while the lance charges, the rest of the park between two cuts,
 * 0 while it is cutting or hunting — and Infinity while it is cold. (For pilots.)
 */
export function lanceEta(boss: Boss, T: Tuning): number {
  if (boss.state !== "core") return Infinity;
  if (boss.beat === "charging") return Math.max(0, Math.max(0.1, T.bossBeamCharge) - boss.beatT);
  if (boss.beat !== "firing") return Infinity;
  if (boss.sweep === "hound") return 0;
  const shape = CUTS[boss.sweep];
  const period = shape.cut + shape.slide + shape.hold;
  const p = boss.beatT / Math.max(0.1, T.bossBeamTime);
  const k = Math.min(shape.cuts - 1, Math.floor(p / period));
  const cutting = k === shape.cuts - 1 || p - k * period < shape.cut;
  return cutting ? 0 : ((k + 1) * period - p) * Math.max(0.1, T.bossBeamTime);
}

// ── endings ─────────────────────────────────────────────────────────────────

function startDying(w: World, boss: Boss, T: Tuning) {
  enter(w, boss, "dying");
  quench(w, boss);
  w.slowmo = T.killcamTime;
  boss.fireCd = 0;
}

/** One of the explosions that walk the hull while it dies. For the show only: nothing is hurt. */
function secondary(w: World, boss: Boss) {
  const F = FRIGATE;
  w.events.push({
    kind: "blast",
    x: boss.pos.x + randSigned(w) * F.halfWidth * 0.8,
    y: boss.pos.y + randSigned(w) * F.halfHeight * 0.8,
    z: boss.pos.z + rand(w) * rand(w) * F.length * 0.45, // mostly on the bow, where you can see them
    radius: randRange(w, 8, 18),
  });
}

function die(w: World, boss: Boss, T: Tuning) {
  const F = FRIGATE;
  w.events.push({ kind: "bossDeath", x: boss.pos.x + F.core.x, y: boss.pos.y + F.core.y, z: boss.pos.z + F.core.z });
  w.score += Math.round(Math.max(0, T.bossTimeout - boss.fightT) * T.bossTimeScore); // the faster the kill, the bigger the bonus
  w.mission.stats.bossKilled = true;
  retire(w, boss);
}

function giveUp(w: World, boss: Boss) {
  enter(w, boss, "leaving");
  quench(w, boss);
}

/** Take the frigate and everything still riding it out of play (no score). */
function retire(w: World, boss: Boss) {
  for (const e of w.enemies) if (e.parentId === boss.id) e.alive = false;
  w.boss = null;
}

// ── tiny math ───────────────────────────────────────────────────────────────

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Smoothstep of t clamped to 0..1: eases in and out. */
function smooth(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}
