// ─────────────────────────────────────────────────────────────────────────────
// enemies.ts — the drone roster: what each kind IS (spawnEnemy), how it flies and
// when it shoots (updateEnemies), and the groups it arrives in.
//
//   dart     formation fodder for the gatling. Holds its slot in a formation law
//            (its `brain`), splits around the ship at the last moment, and is gone.
//            Late in a sortie some carry one bolt, and some dive.
//   striker  slides in, parks off the nose, strafes, fires aimed bursts,
//            repositions, and peels away if ignored. The reason rockets exist.
//   mine     drifts with the debris in slowly turning clusters. Proximity-fused;
//            damage.ts turns its death into a blast that ripples through the cluster.
//   gunship  slow and heavy. Parks at mid range and lobs fans of orbs.
//   turret / core / hull   parts of the frigate: born here, driven by boss.ts.
//
// HOW A BRAIN KEEPS ITS STATE. An Enemy carries a few plain-number scratch fields
// (the world must stay JSON); what they mean depends on the kind:
//
//   dart     brain   "weave" | "pincer" | "corkscrew" | "thread" — the formation law
//            anchor  formation centre (x, y) and the drone's own z
//            slot    its place in the formation → once it breaks away, the way it peels
//            phase   weave / spin phase         burst  ROLE: +1 carries a bolt, −1 will dive
//            state   DART.formed | breaking | diving
//   striker  anchor  the station it holds       phase  strafe phase
//            fireCd  seconds to the next bolt   burst  bolts left in the burst in progress
//            state   STRIKER.arriving | holding | shifting | leaving
//            (holding, burst 0 and fireCd under ~0.4 s: it is about to open up — worth a tell)
//   mine     anchor  cluster centre (x, y) and its own z      slot  its place in the cluster
//            phase   how far the cluster has turned           fuse  > 0 = armed
//   gunship  anchor  the station it holds       phase  drift phase
//            fireCd  seconds to the next fan    burst  fans fired so far (picks the pattern)
//            state   GUNSHIP.arriving | holding | leaving
//            (fireCd restarts at T.gunshipFireEvery as each fan leaves: running out, it is the
//            charge worth a tell; with burst > 0, what is gone of it is the time since the flash)
//
// A striker or gunship that is leaving has its guns cold: burst 0, fireCd held full.
//
// Brains "mount" (frigate parts) and "static" (practice targets) are never moved
// or fired from here: only age, hit flash and fuse tick.
// Every drone's `vel` is its true rail-space velocity each tick — the gatling's
// aim assist leads with it and the renderer banks along it.
// ─────────────────────────────────────────────────────────────────────────────
import type { World, Enemy, EnemyKind, Vec2 } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { FRIGATE } from "../frigate-layout.ts";
import { rand, clamp } from "./rng.ts";
import { killEnemy } from "./damage.ts";
import { fireAtShip } from "./bolts.ts";
import { laneAt } from "./hazards.ts";

export const DART = { formed: 0, breaking: 1, diving: 2 } as const;
export const STRIKER = { arriving: 0, holding: 1, shifting: 2, leaving: 3 } as const;
export const GUNSHIP = { arriving: 0, holding: 1, leaving: 2 } as const;
/** e.burst of a dart: what it will do late in its run. */
export const ROLE = { none: 0, shooter: 1, diver: -1 } as const;

export type Formation = "vee" | "line" | "column" | "pincer" | "corkscrew" | "thread";

const TAU = Math.PI * 2;
const GOLDEN = 0.618034;

// ── darts ──
const DART_GONE_Z = -25; // this far past the ship a dart is gone (no score)
const DART_LEAD = 0.5; // a dart's single bolt half-leads the ship
const BREAK_RUSH = 1.15; // breaking away, a dart speeds up
const DIVE_RUSH = 1.2; // so does a diver
const DIVE_STEER = 5; // how quickly a diver takes up a new correction (1/s)
const DIVE_COMMIT_Z = 14; // this close it stops correcting: a late sidestep still works
const CORKSCREW_SPIN = 1.9; // a corkscrew turns this much faster than a formation weaves
const CORKSCREW_RADIUS = 1.5; // in formation spacings
const PINCER_WIDTH = 36; // how far out on the flanks a pincer starts
const PINCER_TIME = 1.9; // seconds its wings take to close in

// ── strikers ──
const STRIKER_ENTRY = 150; // speed it arrives with
const STRIKER_AGILITY = 2.4; // how briskly it takes up a station (1/s)
const STRIKER_SETTLE = 8; // this close to its station it counts as parked
const STRIKER_EXIT = 1.0; // how gently it pulls away

// ── gunships ──
const GUNSHIP_ENTRY = 60;
const GUNSHIP_AGILITY = 1.3;
const GUNSHIP_SETTLE = 12;
const GUNSHIP_DRIFT = 0.35; // drift tempo (rad/s)
const FAN_LEAD = 0.3;
const FAN_TILTS = [0, 0.45, 0, -0.45]; // fans alternate: level, tilted one way, level, tilted the other

// ── mines ──
const MINE_SPIN = 0.22; // how fast a cluster turns (rad/s)
const MINE_GONE_Z = -30;

/** Endless loops stop adding pressure after this many. */
const PRESSURE_LOOPS = 8;

interface Spec { radius: number; lockable: boolean; armored: boolean; brain: string; }

// Darts and mines are deliberately not lockable: the lock box is reserved for
// real threats, so the two rockets are still on the rails when the first
// striker parks off the nose.
const ROSTER: Record<EnemyKind, Spec> = {
  dart: { radius: 2.6, lockable: false, armored: false, brain: "weave" },
  striker: { radius: 3.2, lockable: true, armored: false, brain: "strafe" },
  mine: { radius: 2.4, lockable: false, armored: false, brain: "drift" },
  gunship: { radius: 6.5, lockable: true, armored: false, brain: "barrage" },
  turret: { radius: FRIGATE.turretRadius, lockable: true, armored: false, brain: "mount" },
  core: { radius: FRIGATE.coreRadius, lockable: true, armored: true, brain: "mount" },
  hull: { radius: 12, lockable: false, armored: true, brain: "mount" },
};

const _p: Vec2 = { x: 0, y: 0 };

// ── the roster ──────────────────────────────────────────────────────────────

/**
 * Put one drone into the world with its kind's defaults. A drone spawned on its
 * own (dev tools, tests, the frigate's parts) is complete: a dart weaves down the
 * line it was dropped on, a striker or gunship takes up a station off the nose.
 */
export function spawnEnemy(w: World, kind: EnemyKind, x: number, y: number, z: number, T: Tuning): Enemy {
  const e = create(w, kind, x, y, z, T);
  e.phase = rand(w) * TAU;
  e.seed = rand(w);
  if (kind === "dart") {
    // start exactly where it was put: shift the line it weaves about instead
    formationPoint(w, e, T, _p);
    e.anchor.x -= _p.x - x;
    e.anchor.y -= _p.y - y;
  } else if (kind === "striker") {
    station(e, x, y, T.strikerHoldZ, T);
    e.fireCd = T.strikerFireEvery * (0.4 + 0.4 * e.seed);
    if (z > T.strikerHoldZ + 60) e.vel.z = -STRIKER_ENTRY;
  } else if (kind === "gunship") {
    station(e, x, y, T.gunshipHoldZ, T);
    e.fireCd = T.gunshipFireEvery * 0.6;
    if (z > T.gunshipHoldZ + 60) e.vel.z = -GUNSHIP_ENTRY;
  }
  return enlist(w, e);
}

/**
 * A formation of darts centred on (x, y) at range z. `roll` (0..1, from the
 * director's dice) sets the weave phase and the per-drone variety, so a layout
 * never depends on rand(w). The leaders carry the bolts; the rearmost dive.
 */
export function spawnFormation(
  w: World, shape: Formation, count: number,
  x: number, y: number, z: number, T: Tuning,
  roll = 0, shooters = 0, divers = 0,
) {
  const gap = T.dartSpacing;
  const phase = roll * TAU;
  for (let i = 0; i < count; i++) {
    const e = create(w, "dart", x, y, z, T);
    const rank = Math.ceil(i / 2); // 0 for the leader, then 1, 1, 2, 2, …
    const side = i % 2 === 1 ? -1 : 1;
    e.seed = (roll * 9.13 + i * GOLDEN) % 1;
    e.phase = phase;
    switch (shape) {
      case "vee": // leader in front, wingmen stepped back and out
        e.slot.x = side * rank * gap;
        e.slot.y = rank * gap * 0.22;
        e.anchor.z += rank * gap * 1.1;
        break;
      case "line": // line abreast
        e.slot.x = (i - (count - 1) / 2) * gap * 1.15;
        break;
      case "column": // nose to tail; the weave runs down the column like a whip
        e.anchor.z += i * gap * 1.9;
        e.phase -= i * 0.42;
        break;
      case "pincer": // two wings in echelon, one from each flank
        e.brain = "pincer";
        e.slot.x = side * gap * (0.9 + 0.9 * Math.floor(i / 2));
        e.slot.y = Math.floor(i / 2) * gap * 0.25;
        e.anchor.z += Math.floor(i / 2) * gap * 1.3;
        break;
      case "corkscrew": // a helix drilling down the rail
        e.brain = "corkscrew";
        e.slot.x = gap * CORKSCREW_RADIUS;
        e.phase += (i / count) * TAU;
        e.anchor.z += i * gap * 1.1;
        break;
      case "thread": // single file down the safe lane of the debris field
        e.brain = "thread";
        e.slot.x = side * gap * 0.22;
        e.slot.y = -side * gap * 0.12;
        e.anchor.z += i * gap * 2.1;
        break;
    }
    if (i < shooters) {
      e.burst = ROLE.shooter;
      e.fireCd = 0.3 + 1.2 * e.seed;
    } else if (i >= count - divers) {
      e.burst = ROLE.diver;
    }
    formationPoint(w, e, T, _p);
    e.pos.x = e.prev.x = _p.x;
    e.pos.y = e.prev.y = _p.y;
    e.pos.z = e.prev.z = e.anchor.z;
    enlist(w, e);
  }
}

/** A tight cluster of mines around (x, y, z): one in the middle, a ring around it, staggered in depth. */
export function spawnMineCluster(w: World, count: number, x: number, y: number, z: number, T: Tuning, roll = 0) {
  for (let i = 0; i < count; i++) {
    const e = create(w, "mine", x, y, z, T);
    e.seed = (roll * 5.7 + i * GOLDEN) % 1;
    e.phase = 0;
    if (i > 0) {
      const a = roll * TAU + (i / Math.max(1, count - 1)) * TAU;
      e.slot.x = Math.cos(a) * T.mineSpacing;
      e.slot.y = Math.sin(a) * T.mineSpacing * 0.85;
      e.anchor.z += ((i % 3) - 1) * T.mineSpacing * 0.6;
    }
    e.pos.x = e.prev.x = x + e.slot.x;
    e.pos.y = e.prev.y = y + e.slot.y;
    e.pos.z = e.prev.z = e.anchor.z;
    enlist(w, e);
  }
}

/** Strikers, in from alternating flanks to mirrored stations; wingmen strafe opposite ways and take turns firing. */
export function spawnStrikers(w: World, count: number, T: Tuning, roll = 0) {
  const first = roll < 0.5 ? -1 : 1;
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? first : -first;
    const rank = Math.floor(i / 2);
    const e = create(w, "striker", side * T.boxHalfWidth * 2.4, T.boxHalfHeight * (0.9 + 0.5 * rank), T.enemySpawnZ + rank * 20, T);
    e.seed = (roll * 7.9 + i * GOLDEN) % 1;
    e.anchor.x = side * T.boxHalfWidth * (0.3 + 0.22 * e.seed + 0.18 * rank);
    e.anchor.y = T.boxHalfHeight * (0.1 + 0.3 * ((e.seed * 5.3) % 1)) + rank * 3;
    e.anchor.z = T.strikerHoldZ + rank * 12 + (i % 2) * 7;
    e.phase = i % 2 === 0 ? 0 : Math.PI;
    e.fireCd = T.strikerFireEvery * (0.45 + 0.5 * (i % 2));
    e.vel.z = -STRIKER_ENTRY;
    enlist(w, e);
  }
}

/** One gunship, descending from high on a flank to park at mid range. */
export function spawnGunship(w: World, T: Tuning, roll = 0): Enemy {
  const side = roll < 0.5 ? -1 : 1;
  const e = create(w, "gunship", side * T.boxHalfWidth * 1.6, T.boxHalfHeight * 2.2, T.enemySpawnZ + 40, T);
  e.seed = roll;
  e.anchor.x = side * T.boxHalfWidth * 0.2;
  e.anchor.y = T.boxHalfHeight * 0.3;
  e.anchor.z = T.gunshipHoldZ;
  e.fireCd = T.gunshipFireEvery * 0.6;
  e.vel.z = -GUNSHIP_ENTRY;
  return enlist(w, e);
}

/** Send every striker and gunship home (the director clears the stage before the frigate drops in). */
export function recallHeavies(w: World) {
  for (const e of w.enemies) {
    if (!e.alive) continue;
    if (e.kind === "striker" && e.state !== STRIKER.leaving) enter(e, STRIKER.leaving);
    else if (e.kind === "gunship" && e.state !== GUNSHIP.leaving) enter(e, GUNSHIP.leaving);
  }
}

/** 1 in a sortie; grows with every loop of an endless run (bigger formations, quicker triggers). */
export function pressure(w: World, T: Tuning): number {
  return w.mission.mode === "endless" ? 1 + T.endlessRamp * Math.min(w.mission.loop, PRESSURE_LOOPS) : 1;
}

function create(w: World, kind: EnemyKind, x: number, y: number, z: number, T: Tuning): Enemy {
  const spec = ROSTER[kind];
  const hp = hitPoints(kind, T);
  return {
    id: w.nextId++, kind,
    pos: { x, y, z }, prev: { x, y, z }, vel: { x: 0, y: 0, z: 0 },
    hp, maxHp: hp, radius: spec.radius, alive: true, age: 0,
    brain: spec.brain, state: 0, stateT: 0, phase: 0, seed: 0,
    anchor: { x, y, z }, slot: { x: 0, y: 0 }, fireCd: 0, burst: 0, fuse: 0,
    armored: spec.armored, lockable: spec.lockable, parentId: null, score: points(kind, T), hitFlash: 0,
  };
}

function enlist(w: World, e: Enemy): Enemy {
  w.enemies.push(e);
  w.events.push({ kind: "enemySpawn", id: e.id, enemy: e.kind, x: e.pos.x, y: e.pos.y, z: e.pos.z });
  return e;
}

function hitPoints(kind: EnemyKind, T: Tuning): number {
  switch (kind) {
    case "dart": return T.dartHp;
    case "striker": return T.strikerHp;
    case "mine": return T.mineHp;
    case "gunship": return T.gunshipHp;
    case "turret": return T.bossTurretHp;
    case "core": return T.bossCoreHp;
    case "hull": return 1e9; // armour: it never gives
  }
}

function points(kind: EnemyKind, T: Tuning): number {
  switch (kind) {
    case "dart": return T.dartScore;
    case "striker": return T.strikerScore;
    case "mine": return T.mineScore;
    case "gunship": return T.gunshipScore;
    case "turret": return T.turretScore;
    case "core": return T.coreScore;
    case "hull": return 0;
  }
}

/** Give a striker or gunship a point off the nose to hold, kept inside the reach of the ship's guns. */
function station(e: Enemy, x: number, y: number, z: number, T: Tuning) {
  e.anchor.x = clamp(x, -T.boxHalfWidth * 0.7, T.boxHalfWidth * 0.7);
  e.anchor.y = clamp(y, -T.boxHalfHeight * 0.7, T.boxHalfHeight * 0.7);
  e.anchor.z = z;
}

// ── per-tick ────────────────────────────────────────────────────────────────

export function updateEnemies(w: World, dt: number, T: Tuning) {
  for (const e of w.enemies) {
    if (!e.alive) continue;
    e.age += dt;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.fuse > 0) {
      e.fuse -= dt;
      if (e.fuse <= 0) { killEnemy(w, e, "blast", T); continue; }
    }
    if (e.brain === "mount" || e.brain === "static") continue;
    switch (e.kind) {
      case "dart": dart(w, e, dt, T); break;
      case "striker": striker(w, e, dt, T); break;
      case "mine": mine(w, e, dt, T); break;
      case "gunship": gunship(w, e, dt, T); break;
    }
  }
}

function enter(e: Enemy, state: number) {
  e.state = state;
  e.stateT = 0;
}

/** Where the formation law puts this dart right now (x, y); its z is e.anchor.z. */
function formationPoint(w: World, e: Enemy, T: Tuning, out: Vec2) {
  switch (e.brain) {
    case "corkscrew":
      out.x = e.anchor.x + Math.cos(e.phase) * e.slot.x;
      out.y = e.anchor.y + Math.sin(e.phase) * e.slot.x * 0.8;
      return;
    case "pincer": {
      // each wing starts far out on its flank and slides in to bracket the nose
      const open = 1 - smooth(e.age / PINCER_TIME);
      out.x = e.anchor.x + e.slot.x + Math.sign(e.slot.x) * PINCER_WIDTH * open;
      out.y = e.anchor.y + e.slot.y + Math.sin(e.phase) * T.enemyDriftAmp * 0.3;
      return;
    }
    case "thread":
      laneAt(w, T, e.anchor.z, out);
      out.x += e.slot.x;
      out.y += e.slot.y;
      return;
    default: // "weave": the whole formation sways as one
      out.x = e.anchor.x + e.slot.x + Math.sin(e.phase) * T.enemyDriftAmp;
      out.y = e.anchor.y + e.slot.y + Math.cos(e.phase * 0.7) * T.enemyDriftAmp * 0.5;
  }
}

function dart(w: World, e: Enemy, dt: number, T: Tuning) {
  const ship = w.ship;
  const closing = w.speed + T.dartSpeed;

  if (e.state === DART.formed) {
    e.anchor.z -= closing * dt;
    e.phase += T.enemyDriftFreq * (e.brain === "corkscrew" ? CORKSCREW_SPIN : 1) * dt;
    formationPoint(w, e, T, _p);
    e.pos.x = _p.x;
    e.pos.y = _p.y;
    e.pos.z = e.anchor.z;
    e.vel.x = (e.pos.x - e.prev.x) / dt;
    e.vel.y = (e.pos.y - e.prev.y) / dt;
    e.vel.z = (e.pos.z - e.prev.z) / dt;

    if (e.burst === ROLE.shooter) looseBolt(w, e, dt, T);
    if (e.burst === ROLE.diver && e.pos.z < T.dartDiveZ && ship.alive) {
      enter(e, DART.diving);
    } else if (e.pos.z < closing * T.dartBreakTime) {
      // Split around the ship: outward from where the two would pass each other if
      // both held their course (up and aside if that is dead centre).
      const pass = e.pos.z / closing;
      let dx = e.pos.x - ship.pos.x + (e.vel.x - ship.vel.x) * pass;
      let dy = e.pos.y - ship.pos.y + (e.vel.y - ship.vel.y) * pass;
      const d = Math.hypot(dx, dy);
      if (d < 0.5) { dx = e.seed < 0.5 ? -0.6 : 0.6; dy = 0.8; } else { dx /= d; dy /= d; }
      e.slot.x = dx;
      e.slot.y = dy;
      enter(e, DART.breaking);
    }
  } else {
    e.stateT += dt;
    let rush = BREAK_RUSH;
    if (e.state === DART.breaking) {
      e.vel.x += e.slot.x * T.dartBreakAccel * dt;
      e.vel.y += e.slot.y * T.dartBreakAccel * dt;
    } else {
      rush = DIVE_RUSH;
      if (e.pos.z > DIVE_COMMIT_Z && ship.alive) {
        // steer for where the ship is, with a capped sideways speed
        const eta = Math.max(0.2, e.pos.z / (closing * DIVE_RUSH));
        let wx = (ship.pos.x - e.pos.x) / eta, wy = (ship.pos.y - e.pos.y) / eta;
        const sp = Math.hypot(wx, wy);
        if (sp > T.dartDiveTurn) { wx *= T.dartDiveTurn / sp; wy *= T.dartDiveTurn / sp; }
        const k = 1 - Math.exp(-DIVE_STEER * dt);
        e.vel.x += (wx - e.vel.x) * k;
        e.vel.y += (wy - e.vel.y) * k;
      }
    }
    e.vel.z += (-closing * rush - e.vel.z) * (1 - Math.exp(-6 * dt));
    e.pos.x += e.vel.x * dt;
    e.pos.y += e.vel.y * dt;
    e.pos.z += e.vel.z * dt;
  }

  if (e.pos.z < DART_GONE_Z) e.alive = false;
}

/** A late-sortie dart's one shot, from mid range. */
function looseBolt(w: World, e: Enemy, dt: number, T: Tuning) {
  e.fireCd -= dt * fireRate(w, T);
  if (e.fireCd > 0 || e.pos.z > T.dartFireZ || !clearToFire(w, e, T, 1)) return;
  fireAtShip(w, "bolt", e.pos.x, e.pos.y, e.pos.z - e.radius, T, "dart", DART_LEAD);
  e.burst = ROLE.none;
}

function striker(w: World, e: Enemy, dt: number, T: Tuning) {
  e.stateT += dt;
  let tx = e.anchor.x, ty = e.anchor.y, tz = e.anchor.z;
  let agility = STRIKER_AGILITY;

  switch (e.state) {
    case STRIKER.arriving:
    case STRIKER.shifting:
      if (onStation(e, STRIKER_SETTLE) || e.stateT > 4) enter(e, STRIKER.holding);
      break;
    case STRIKER.holding:
      e.phase += T.strikerStrafeFreq * dt;
      // the glide trails a moving point by a known amount: ask for that much more, and the strafe comes out T.strikerStrafe wide
      tx += Math.sin(e.phase) * T.strikerStrafe * (1 + (T.strikerStrafeFreq / STRIKER_AGILITY) ** 2);
      ty += Math.sin(e.phase * 1.7 + e.seed * TAU) * T.strikerStrafe * 0.3;
      strikerFire(w, e, dt, T);
      if (e.burst === 0) {
        if (e.age > T.strikerStay) {
          enter(e, STRIKER.leaving);
        } else if (e.stateT > T.strikerShiftEvery) {
          // across the nose to the other side, a little nearer or farther
          const side = e.anchor.x >= 0 ? -1 : 1;
          e.anchor.x = side * T.boxHalfWidth * (0.2 + 0.5 * rand(w));
          e.anchor.y = T.boxHalfHeight * (rand(w) * 1.1 - 0.4);
          e.anchor.z = T.strikerHoldZ + (rand(w) - 0.5) * 30;
          enter(e, STRIKER.shifting);
        }
      }
      break;
    case STRIKER.leaving:
      // guns cold: bank out, climb, and fall back up the range until it is a speck
      e.burst = 0;
      e.fireCd = T.strikerFireEvery;
      tx += (e.anchor.x >= 0 ? 1 : -1) * 120;
      ty += 50;
      tz += 500;
      agility = STRIKER_EXIT;
      if (e.pos.z > T.enemySpawnZ + 120 || e.stateT > 5) e.alive = false;
      break;
  }
  glide(e, tx, ty, tz, agility, dt);
}

/** Aimed bursts: exactly T.strikerBurst bolts on a fixed rhythm, then a pause. */
function strikerFire(w: World, e: Enemy, dt: number, T: Tuning) {
  if (e.burst > 0) {
    if (!w.ship.alive) { e.burst = 0; e.fireCd = T.strikerFireEvery; return; } // nothing left to shoot at
    e.fireCd -= dt;
    if (e.fireCd > 0) return;
    fireAtShip(w, "bolt", e.pos.x, e.pos.y, e.pos.z - e.radius, T, "striker", T.strikerLead);
    e.burst -= 1;
    e.fireCd = e.burst > 0 ? T.strikerBurstGap : T.strikerFireEvery * (0.9 + 0.2 * rand(w));
    return;
  }
  e.fireCd -= dt * fireRate(w, T);
  const bolts = Math.max(1, Math.round(T.strikerBurst));
  if (e.fireCd <= 0 && clearToFire(w, e, T, bolts)) {
    e.burst = bolts;
    e.fireCd = 0;
  }
}

function gunship(w: World, e: Enemy, dt: number, T: Tuning) {
  e.stateT += dt;
  let tx = e.anchor.x, ty = e.anchor.y, tz = e.anchor.z;

  switch (e.state) {
    case GUNSHIP.arriving:
      if (onStation(e, GUNSHIP_SETTLE) || e.stateT > 6) enter(e, GUNSHIP.holding);
      break;
    case GUNSHIP.holding:
      e.phase += GUNSHIP_DRIFT * dt;
      tx += Math.sin(e.phase) * T.boxHalfWidth * 0.4;
      ty += Math.sin(e.phase * 1.3 + 1) * T.boxHalfHeight * 0.25;
      e.fireCd -= dt * fireRate(w, T);
      if (e.fireCd <= 0 && clearToFire(w, e, T, fanSize(T))) fan(w, e, T);
      if (e.age > T.gunshipStay) enter(e, GUNSHIP.leaving);
      break;
    case GUNSHIP.leaving:
      // guns cold: it climbs away the way it came
      e.burst = 0;
      e.fireCd = T.gunshipFireEvery;
      ty += 90;
      tz += 320;
      if (e.pos.z > T.enemySpawnZ + 120 || e.stateT > 7) e.alive = false;
      break;
  }
  glide(e, tx, ty, tz, GUNSHIP_AGILITY, dt);
}

/**
 * One fan of slow orbs. Every other fan is shifted half a gap, so the answer
 * alternates: move for the one aimed at you, hold still for the one that brackets you.
 */
function fan(w: World, e: Enemy, T: Tuning) {
  const n = fanSize(T);
  const tilt = FAN_TILTS[e.burst % FAN_TILTS.length];
  const shift = e.burst % 2 === 0 ? 0 : 0.5;
  for (let i = 0; i < n; i++) {
    const k = (i - (n - 1) / 2 + shift) * T.gunshipFanSpread;
    fireAtShip(w, "orb", e.pos.x, e.pos.y, e.pos.z - e.radius, T, "gunship", FAN_LEAD, k * Math.cos(tilt), k * Math.sin(tilt));
  }
  e.burst += 1;
  e.fireCd = T.gunshipFireEvery;
}

function fanSize(T: Tuning): number {
  return Math.max(1, Math.round(T.gunshipFan));
}

function mine(w: World, e: Enemy, dt: number, T: Tuning) {
  // world-anchored: it scrolls with the debris while its cluster slowly turns
  e.anchor.z -= w.speed * dt;
  e.phase += MINE_SPIN * dt;
  const c = Math.cos(e.phase), s = Math.sin(e.phase);
  e.pos.x = e.anchor.x + e.slot.x * c - e.slot.y * s;
  e.pos.y = e.anchor.y + e.slot.x * s + e.slot.y * c;
  e.pos.z = e.anchor.z;
  e.vel.x = (e.pos.x - e.prev.x) / dt;
  e.vel.y = (e.pos.y - e.prev.y) / dt;
  e.vel.z = (e.pos.z - e.prev.z) / dt;

  const ship = w.ship;
  if (e.fuse <= 0 && ship.alive && e.pos.z > 0) {
    // Proximity fuse, with lead: it arms when the ship is about to come inside the
    // trigger radius, so it goes off as you reach it — brake hard and it bursts ahead of you.
    const ahead = Math.max(0, e.pos.z + e.vel.z * T.mineFuseTime);
    if (Math.hypot(e.pos.x - ship.pos.x, e.pos.y - ship.pos.y, ahead) < T.mineTriggerRadius) {
      e.fuse = Math.max(T.mineFuseTime, 1e-3);
      e.score = 0;
      disown(w, T);
    }
  }
  if (e.pos.z < MINE_GONE_Z) e.alive = false;
}

/** A mine the pilot trips pays nothing — and neither does the chain it is about to set off. */
function disown(w: World, T: Tuning) {
  for (let spreading = true; spreading; ) {
    spreading = false;
    for (const a of w.enemies) {
      if (!a.alive || a.kind !== "mine" || a.score === 0) continue;
      for (const b of w.enemies) {
        if (!b.alive || b.kind !== "mine" || b.score !== 0) continue;
        if (Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y, a.pos.z - b.pos.z) - a.radius <= T.mineBlastRadius) {
          a.score = 0;
          spreading = true;
          break;
        }
      }
    }
  }
}

// ── shared ──────────────────────────────────────────────────────────────────

/**
 * Fire discipline, for everyone: not at a wreck, not from point-blank or from
 * behind, and never so that more than T.enemyBoltCap shots would be in the air
 * (counting the bolts still to come from bursts already under way).
 */
function clearToFire(w: World, e: Enemy, T: Tuning, shots: number): boolean {
  if (!w.ship.alive || e.pos.z <= T.enemyFireMinZ) return false;
  let sky = w.bolts.length + shots;
  for (const other of w.enemies) {
    if (other.alive && other.kind === "striker" && other.burst > 0) sky += other.burst;
  }
  return sky <= T.enemyBoltCap;
}

/** How fast everyone's trigger timers run. */
function fireRate(w: World, T: Tuning): number {
  return T.enemyFireRateScale * pressure(w, T);
}

function onStation(e: Enemy, within: number): boolean {
  return Math.hypot(e.pos.x - e.anchor.x, e.pos.y - e.anchor.y, e.pos.z - e.anchor.z) < within;
}

/** Critically damped pursuit of a point: closes fast, settles without overshoot, and leaves e.vel as the true velocity. */
function glide(e: Enemy, tx: number, ty: number, tz: number, rate: number, dt: number) {
  const k = rate * rate, c = 2 * rate;
  e.vel.x += ((tx - e.pos.x) * k - e.vel.x * c) * dt;
  e.vel.y += ((ty - e.pos.y) * k - e.vel.y * c) * dt;
  e.vel.z += ((tz - e.pos.z) * k - e.vel.z * c) * dt;
  e.pos.x += e.vel.x * dt;
  e.pos.y += e.vel.y * dt;
  e.pos.z += e.vel.z * dt;
}

function smooth(t: number): number {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}
