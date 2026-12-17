// ─────────────────────────────────────────────────────────────────────────────
// hazards.ts — the debris field: where the rocks are, how they drift, how the big
// ones crack — and the one promise the field makes: it never builds a wall.
//
// THE RANGE IS A PLACE. A rock is a pure function of (mission.seed, how far down
// the range it sits): it comes from `dice`, not from the stream the gatling's
// spread also draws on. The same seed lays out the same field however you fly
// it, so a staged screenshot or a balance run stays comparable while the pilot
// changes.
//
// THE LANE. One smooth corridor wanders through the movement box (laneAt). Rocks
// are seeded all around it — most of them scenery beyond the box — but a rock
// that would reach into it is pushed out to the lane's edge and pinned there (no
// drift), so the corridor is open at every throttle setting. Darts thread it,
// the autopilot may follow it, and a pilot who just looks for the gap finds one.
//
// RUBBLE PILES. A big rock carries a few fragments inside it. Explosives
// vaporise the lot; gunfire only cracks the shell, and the fragments fly apart
// (never into the lane) to be chewed through or dodged.
// ─────────────────────────────────────────────────────────────────────────────
import type { World, Asteroid, Vec2, Vec3 } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { clamp } from "./rng.ts";

const TAU = Math.PI * 2;

/** Rocks appear this far beyond T.enemySpawnZ, so none materialises on top of an arriving formation. */
const SEED_AHEAD = 28;
/** Radius distribution: mostly gravel, the odd boulder. */
const RADIUS_SKEW = 2.4;
/** How many fragments ride inside a big rock, how big they are next to it, how far from its centre. */
const FRAGMENTS = 3;
const FRAGMENT_SIZE = 0.44;
const FRAGMENT_REACH = 0.42;
/** Rocks this far behind the ship are gone. */
const BEHIND = 30;

// The lane's wander, as wavelengths in metres: long enough that a boosting ship
// follows it with half its stick.
const LANE_X1 = TAU / 720;
const LANE_X2 = TAU / 330;
const LANE_Y1 = TAU / 600;
const LANE_Y2 = TAU / 270;

const _lane: Vec2 = { x: 0, y: 0 };
const _dir: Vec3 = { x: 0, y: 0, z: 0 };

/**
 * Stateless dice: a number in [0, 1) fixed by (seed, a, b). Everything that lays
 * out the range draws from this, so the layout never depends on who fired when.
 */
export function dice(seed: number, a: number, b = 0): number {
  let h = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Centre of the safe corridor `z` metres ahead of the ship (0 = where the ship is now). */
export function laneAt(w: World, T: Tuning, z: number, out: Vec2): Vec2 {
  const seed = w.mission.seed;
  const d = w.distance + z;
  const reachX = Math.max(0, T.boxHalfWidth - T.fieldLaneRadius - 3);
  const reachY = Math.max(0, T.boxHalfHeight - T.fieldLaneRadius - 2);
  out.x = reachX * (0.66 * Math.sin(d * LANE_X1 + TAU * dice(seed, 101)) + 0.34 * Math.sin(d * LANE_X2 + TAU * dice(seed, 102)));
  out.y = reachY * (0.7 * Math.sin(d * LANE_Y1 + TAU * dice(seed, 103)) + 0.3 * Math.sin(d * LANE_Y2 + TAU * dice(seed, 104)));
  return out;
}

export function updateHazards(w: World, dt: number, T: Tuning) {
  const m = w.mission;

  // ── release, drift, and the scroll ──
  const rocks = w.asteroids;
  for (let i = 0; i < rocks.length; i++) {
    const a = rocks[i];
    if (!a.alive) continue;
    if (a.parentId != null && !shellIntact(rocks, i, a.parentId)) release(w, T, a);
    a.pos.x += a.vel.x * dt;
    a.pos.y += a.vel.y * dt;
    a.pos.z += (a.vel.z - w.speed) * dt;
    if (a.pos.z < -(a.radius + BEHIND)) a.alive = false;
  }

  // ── seeding: rock k sits k × asteroidEveryMeters down the range, whatever the throttle did ──
  // fieldCarry marks how far the range has been seeded (−1 while the field is closed).
  if (m.t < m.fieldUntil) {
    const every = Math.max(1, T.asteroidEveryMeters);
    if (m.fieldCarry < 0 || w.distance - m.fieldCarry > every * 8) m.fieldCarry = Math.floor(w.distance / every) * every;
    while (w.distance - m.fieldCarry >= every) {
      m.fieldCarry += every;
      seedRock(w, T, Math.round(m.fieldCarry / every), m.fieldCarry - w.distance, every);
    }
  } else {
    m.fieldCarry = -1;
  }
}

/**
 * Put one rock into the world, holding still (fragments included, if it is big
 * enough to carry them). The field seeds through the same code; tests and stage
 * scripts may call this.
 */
export function spawnRock(w: World, x: number, y: number, z: number, radius: number, T: Tuning, seed = dice(w.mission.seed, w.nextId, 9)): Asteroid {
  return pile(w, x, y, z, radius, 0, 0, seed, T);
}

/**
 * Lift rocks out of a sphere without a trace. The director uses it to make room
 * for a mine cluster while that part of the range is still a speck in the distance.
 */
export function clearRocks(w: World, x: number, y: number, z: number, radius: number) {
  for (const a of w.asteroids) {
    if (a.alive && Math.hypot(a.pos.x - x, a.pos.y - y, a.pos.z - z) < radius + a.radius) a.alive = false;
  }
}

// ── seeding ─────────────────────────────────────────────────────────────────
/** Rock number `k` of this range. `overshoot` (≤ 0) = how far the ship is already past its seeding point. */
function seedRock(w: World, T: Tuning, k: number, overshoot: number, every: number) {
  const seed = w.mission.seed;
  const radius = T.asteroidMinRadius + (T.asteroidMaxRadius - T.asteroidMinRadius) * Math.pow(dice(seed, k, 0), RADIUS_SKEW);
  const z = T.enemySpawnZ + SEED_AHEAD + radius + overshoot + dice(seed, k, 1) * every;
  let x = (dice(seed, k, 2) * 2 - 1) * T.boxHalfWidth * T.fieldSpread;
  let y = (dice(seed, k, 3) * 2 - 1) * T.boxHalfHeight * T.fieldSpread;
  const heading = dice(seed, k, 4) * TAU;
  const drift = T.asteroidDrift * (0.3 + 0.7 * dice(seed, k, 5));
  let vx = Math.cos(heading) * drift;
  let vy = Math.sin(heading) * drift;

  // The lane. Nothing may reach into it before the ship has passed — however
  // slowly the ship flies, so the drift is checked over the longest possible wait.
  laneAt(w, T, z, _lane);
  const need = radius * 1.25 + T.shipRadius + T.fieldLaneRadius;
  const slowest = Math.max(10, Math.min(T.brakeSpeed, T.cruiseSpeed));
  const wait = (z + radius + BEHIND) / slowest;
  if (closestApproach(x - _lane.x, y - _lane.y, vx * wait, vy * wait) < need) {
    // pinned: it holds still, and if it sat inside the lane it moves out to the edge
    vx = 0;
    vy = 0;
    let dx = x - _lane.x, dy = y - _lane.y;
    const d = Math.hypot(dx, dy);
    if (d < need) {
      if (d < 1e-3) { dx = Math.cos(heading); dy = Math.sin(heading); } else { dx /= d; dy /= d; }
      x = _lane.x + dx * need;
      y = _lane.y + dy * need;
    }
  }
  pile(w, x, y, z, radius, vx, vy, dice(seed, k, 6), T);
}

/** One rock drifting at (vx, vy) — and, inside a big one, the fragments that ride along with it. */
function pile(w: World, x: number, y: number, z: number, radius: number, vx: number, vy: number, seed: number, T: Tuning): Asteroid {
  const shell = addRock(w, x, y, z, radius, vx, vy, seed, null, T);
  if (radius >= T.asteroidSplitRadius) {
    for (let i = 0; i < FRAGMENTS; i++) {
      // evenly around the shell's centre, each along the direction it will fly once released
      const fragSeed = (seed * 3.7 + i / FRAGMENTS) % 1;
      fragmentDir(fragSeed, _dir);
      const r = radius * (FRAGMENT_SIZE + 0.12 * ((seed * 13.1 + i * 0.618) % 1));
      const reach = radius * FRAGMENT_REACH;
      addRock(w, x + _dir.x * reach, y + _dir.y * reach, z + _dir.z * reach, r, vx, vy, fragSeed, shell.id, T);
    }
  }
  return shell;
}

function addRock(w: World, x: number, y: number, z: number, radius: number, vx: number, vy: number, seed: number, parentId: number | null, T: Tuning): Asteroid {
  const a: Asteroid = {
    id: w.nextId++,
    pos: { x, y, z }, prev: { x, y, z }, vel: { x: vx, y: vy, z: 0 },
    radius, hp: radius * T.asteroidHpPerRadius, alive: true, seed, parentId,
  };
  w.asteroids.push(a);
  return a;
}

/** Closest the point p comes to the origin while it travels along s. */
function closestApproach(px: number, py: number, sx: number, sy: number): number {
  const ss = sx * sx + sy * sy;
  const t = ss > 1e-9 ? clamp(-(px * sx + py * sy) / ss, 0, 1) : 0;
  return Math.hypot(px + sx * t, py + sy * t);
}

// ── rubble piles ────────────────────────────────────────────────────────────
/** A shell is always stored ahead of its fragments, so the search runs backwards and ends early. */
function shellIntact(rocks: Asteroid[], from: number, id: number): boolean {
  for (let j = from - 1; j >= 0; j--) if (rocks[j].id === id) return rocks[j].alive;
  return false;
}

/** Where a fragment sits inside its shell — and the way it goes when the shell cracks. */
function fragmentDir(seed: number, out: Vec3): Vec3 {
  const a = seed * TAU;
  out.x = Math.cos(a);
  out.y = Math.sin(a);
  out.z = ((seed * 7.31) % 1) * 0.8 - 0.4;
  return out;
}

/** The shell is gone: the fragment flies free — and never into the corridor. */
function release(w: World, T: Tuning, a: Asteroid) {
  a.parentId = null;
  fragmentDir(a.seed, _dir);
  laneAt(w, T, a.pos.z, _lane);
  if (_dir.x * (_lane.x - a.pos.x) + _dir.y * (_lane.y - a.pos.y) > 0) { _dir.x = -_dir.x; _dir.y = -_dir.y; }
  a.vel.x += _dir.x * T.asteroidSplitSpeed;
  a.vel.y += _dir.y * T.asteroidSplitSpeed;
  a.vel.z += _dir.z * T.asteroidSplitSpeed;
}
