// ─────────────────────────────────────────────────────────────────────────────
// bot.ts — the autopilot.
//
// One function with three jobs: the attract mode behind the title card, the
// stand-in that keeps the ship alive while you are in your editor, and the
// yardstick the balance numbers are set against (tools/headless.ts). All three
// want the same pilot — a GOOD HUMAN, not a robot:
//
//   • it reads only what a player can see, and a moment late (REACTION);
//   • its thumb is a low-pass with a top speed: the stick it returns never jumps;
//   • it does one thing at a time and you can tell which: it works a target
//     until that target is as good as dead or something worse turns up.
//
// HOW IT FLIES. The nose chases the stick and every shot leaves along the nose
// (flight.ts), so to point at something the pilot holds the stick toward it —
// which also slides the ship toward it. Every step it
//   1. picks a target: what threatens first, then what is nearest the nose;
//   2. solves for the stick that puts the nose line through the target's lead point;
//   3. flies the ship's own flight model ahead under that stick, against
//      everything on its way to the ship — bolts, orbs, rocks, drones, mines,
//      the lance. If that ends badly it takes the stick nearest to the one it
//      wanted that does not;
//   4. decides the buttons: trigger, shell, rocket, roll, throttle;
//   5. moves its thumb part of the way there.
//
// IT IS A PURE FUNCTION of (world, tuning, memory): it never writes to the world
// and never draws from the world's dice. What it has to remember between steps
// lives in `mem` — plain numbers owned by the caller, so the store keeps them
// across hot reloads and a test can copy them:
//   tick, time          the step this memory last flew (a gap = someone else had the stick: start over)
//   sx, sy              the stick as it last left the hand (x right, y up)
//   target, held        the enemy being worked, and for how long
//   lockId, lockT       what the lock box is solid on, and for how long
//   dodge, dx, dy       1 while an evasive stick is committed, and that stick
//   lance               seconds the lance's committed line has been in view
//   trigger, triggerT   the gatling trigger, and how long it has been where it is
//   rest                1 while the barrel is being rested back under the heat line
//   rollWait, shellWait, rocketWait   seconds before that button may be pressed again
//   boost, brake, throttleT           the throttle hand, and how long it has been there
// ─────────────────────────────────────────────────────────────────────────────
import type { World, Enemy, Vec2, Vec3 } from "../world.ts";
import { aimDir, findEnemy } from "../world.ts";
import type { Input } from "../input.ts";
import type { Tuning } from "../tuning.ts";
import { HARDPOINTS } from "../hardpoints.ts";
import { clamp } from "./rng.ts";
import { laneAt } from "./hazards.ts";
import { lanceCut, lanceEta, type LanceCut } from "./boss.ts";
import { DART, STRIKER, GUNSHIP, ROLE } from "./enemies.ts";

/** Scratch memory for the autopilot. Plain numbers, owned by the caller (store / test). */
export type BotMemory = Record<string, number>;

const DEG = Math.PI / 180;
const STEP = 1 / 120; // assumed length of the very first step (after that the world's clock says)

// ── the pilot's character ───────────────────────────────────────────────────
const REACTION = 0.16; // seconds before a new contact or a snapped lance lock means anything
const HAND_TIME = 0.055; // time constant of the thumb (s): most of a stick change takes this long
const HAND_SLEW = 9; // …and its top speed, stick units per second (centre to the gate in about a ninth of a second)
const NOSE_LAG = 0.11; // the nose trails the hand: aim this far into the target's future
const COMMIT = 12; // how much better a rival must score before the target in hand is dropped
const EYES_TIME = 0.2; // seconds the eyes take to find a new target that is not already near the nose…
const EYES_FREE = 0.07; // …"near" being this many radians: a neighbour in the same formation needs no search
const TRIGGER_MIN = 0.1; // seconds the trigger stays where it is (a finger does not flutter)
const OPEN_FIRE = 240; // gatling range for small targets; big ones are worth the long shot
const OPEN_FIRE_BIG = 290;

// ── targets ──
const NEAR_Z = 24; // closer than this it is already past the guns
const FAR_Z = 330; // further than this it is not a contact yet
const RANGE_COST = 0.07; // appeal lost per unit of range
const SWING_COST = 55; // appeal lost per radian the nose would have to swing
const SPARE_ROUNDS = 1; // rounds in the air beyond what the kill needs before the trigger moves on

// ── heat ──
const HEAT_LINE = 0.84; // above this the barrel is rested…
const HEAT_RESTED = 0.5; // …until it is back down here
const HEAT_FINISH = 0.95; // a kill that is one burst away may ride this far
const HEAT_CORE = 0.965; // and the frigate's open core is worth the whole bar
const HEAT_SPARE = 0.3; // while the core is shuttered, the barrel is kept this cool for it

// ── defence ──
const LOOK_AHEAD = 1.7; // seconds of flight the pilot thinks about
const WORRY = 0.75; // peril (shield points) that makes it leave the stick it wanted
const STRAY = 1.2; // what straying from that stick costs, per stick unit squared
const KEEP = 1.5; // what the evasive stick already held is worth (no dithering between two ways round)
const ROLL_LEAD = 0.085; // seconds before a bolt connects that the roll goes in (late enough to bat it, not just miss it)
const ROLL_AGAIN = 0.12; // seconds after one roll before the next is thought about
const ROLL_REACH = 2.4; // a bolt due to pass this close (beyond touching) is one the roll is planned for
const BOLT_SHRUG = 0.04; // share of a bolt's peril that still counts while a roll is planned for it
const ROCK_ROOM = 2.2; // comfort margins, world units beyond touching
const BODY_ROOM = 2.5;
const MINE_ROOM = 2.5;
const SHOT_ROOM = 1.6;
const LANCE_ROOM = 2.6;

// ── artillery / rockets ──
const SHELL_WORTH = 2.6; // what a burst must be worth before the shell goes (a dart is 1)
const SHELL_MIN_Z = 34; // never burst one closer than this
const PRESS_AGAIN = 0.5; // seconds between two presses of the same button
const ROCKET_CONFIRM = 0.4; // seconds the box has to be solid red before the thumb goes to the rocket (there are only two)

// ── throttle ──
const BOOST_FROM = 0.55; // thruster gauge needed to open the throttle…
const BOOST_UNTIL = 0.12; // …and where it shuts again, with something left for the brakes
const BRAKE_FROM = 0.2;
const THROTTLE_MIN = 0.35; // seconds the throttle hand stays put

const out: Input = {
  moveX: 0, moveY: 0, boost: 0, brake: 0, gatlingHeld: false,
  artilleryPressed: false, rocketPressed: false, rollLeft: false, rollRight: false,
};

const _nose: Vec3 = { x: 0, y: 0, z: 1 };
const _lead: Vec3 = { x: 0, y: 0, z: 0 };
const _lane: Vec2 = { x: 0, y: 0 };
const _cut: LanceCut = { x0: 0, y0: 0, x1: 0, y1: 0 };
/** What aimAt found: the stick for it, how far off the nose is right now (rad), and the range. */
const aim = { ux: 0, uy: 0, err: 0, dist: 0 };

/** Pure function of the world (plus its own memory): what would a good pilot press right now? */
export function botInput(w: World, T: Tuning, mem: BotMemory): Input {
  const ship = w.ship;
  const fresh = mem.tick !== w.tick - 1;
  const dt = fresh ? STEP : clamp(w.time - mem.time, 0, 0.05);
  if (fresh) wake(w, T, mem);
  mem.tick = w.tick;
  mem.time = w.time;

  out.boost = out.brake = 0;
  out.gatlingHeld = out.artilleryPressed = out.rocketPressed = out.rollLeft = out.rollRight = false;

  mem.rollWait = Math.max(0, mem.rollWait - dt);
  mem.shellWait = Math.max(0, mem.shellWait - dt);
  mem.rocketWait = Math.max(0, mem.rocketWait - dt);
  mem.triggerT += dt;
  mem.throttleT += dt;
  const boxed = w.lock.locked && w.lock.targetId !== null ? w.lock.targetId : -1;
  mem.lockT = boxed >= 0 && boxed === mem.lockId ? mem.lockT + dt : 0;
  mem.lockId = boxed;

  if (!ship.alive) {
    // hands off while the wreck burns
    mem.target = -1; mem.dodge = 0; mem.trigger = 0; mem.boost = 0; mem.brake = 0; mem.lance = 0;
    return hand(T, mem, 0, 0, dt);
  }

  // 1 — what to work on
  const target = chooseTarget(w, T, mem, dt);

  // 2 — the stick that would do it
  let ux = 0, uy = 0;
  if (target) {
    aimAt(w, T, target, target.kind === "mine" ? T.artilleryShellSpeed : T.gatlingTracerSpeed, NOSE_LAG);
    ux = aim.ux; uy = aim.uy;
    // a new target well off the nose has to be found first: the thumb stays where it is for a moment
    if (mem.held < EYES_TIME && aim.err > EYES_FREE) { ux = mem.sx; uy = mem.sy; }
  } else {
    patrol(w, T);
    ux = aim.ux; uy = aim.uy;
  }
  const fieldOn = keepToLane(w, T, target);
  ux += aim.ux; uy += aim.uy;
  const m = Math.hypot(ux, uy);
  if (m > 1) { ux /= m; uy /= m; }

  // 3 — is that stick survivable? if not, the nearest one that is
  survey(w, T, mem, dt);
  const wanted = peril(ux, uy, BOLT_SHRUG);
  let risk = wanted;
  if (wanted > (mem.dodge ? WORRY * 0.5 : WORRY)) {
    risk = evade(mem, ux, uy, wanted);
    ux = evadeX; uy = evadeY;
  } else {
    mem.dodge = 0;
  }

  // 4 — buttons
  roll(w, T, mem, ux, uy);
  trigger(w, T, mem, target);
  shell(w, T, mem, wanted);
  rocket(w, T, mem);
  throttle(w, T, mem, risk, fieldOn);

  // 5 — the hand
  return hand(T, mem, ux, uy, dt);
}

/** Somebody else flew until now (or nobody has yet): pick the stick up where the nose says it is. */
function wake(w: World, T: Tuning, mem: BotMemory) {
  let sx = w.ship.aim.x / Math.max(1e-3, T.aimYawMax), sy = w.ship.aim.y / Math.max(1e-3, T.aimPitchMax);
  const m = Math.hypot(sx, sy);
  if (m > 1) { sx /= m; sy /= m; }
  mem.sx = sx; mem.sy = sy;
  mem.target = -1; mem.held = 0;
  mem.lockId = -1; mem.lockT = 0;
  mem.dodge = 0; mem.dx = 0; mem.dy = 0;
  mem.lance = 0;
  mem.trigger = 0; mem.triggerT = 1; mem.rest = 0;
  mem.rollWait = 0; mem.shellWait = 0; mem.rocketWait = 0;
  mem.boost = 0; mem.brake = 0; mem.throttleT = 1;
}

/** Move the thumb toward (ux, uy) — x right, y up — and hand back the Input. */
function hand(T: Tuning, mem: BotMemory, ux: number, uy: number, dt: number): Input {
  const k = 1 - Math.exp(-dt / HAND_TIME);
  let dx = (ux - mem.sx) * k, dy = (uy - mem.sy) * k;
  const d = Math.hypot(dx, dy), most = HAND_SLEW * dt;
  if (d > most) { dx *= most / d; dy *= most / d; }
  mem.sx += dx;
  mem.sy += dy;
  out.moveX = mem.sx;
  out.moveY = T.invertY ? mem.sy : -mem.sy; // the stick's own y runs the other way (pull back to dive)
  return out;
}

// ── 1 · targets ─────────────────────────────────────────────────────────────

/**
 * What to point the nose at. A striker in mid-burst or a gunship outranks a
 * formation; the frigate's open core outranks everything; a mine cluster is
 * only worth the swing while there is a shell to put into it.
 */
function chooseTarget(w: World, T: Tuning, mem: BotMemory, dt: number): Enemy | null {
  aimDir(w.ship.aim, _nose);
  let best: Enemy | null = null;
  let bestScore = -Infinity;
  for (const e of w.enemies) {
    const s = appeal(w, T, e, mem);
    if (s > bestScore) { bestScore = s; best = e; }
  }
  const heart = w.weapons.artilleryReload <= 0.6 ? clusterHeart(w, T) : null;
  if (heart) {
    const s = 62 - heart.pos.z * RANGE_COST * 0.5 + (heart.id === mem.target ? COMMIT : 0);
    if (s > bestScore) { bestScore = s; best = heart; }
  }
  if (best && best.id === mem.target) mem.held += dt;
  else { mem.target = best ? best.id : -1; mem.held = 0; }
  return best;
}

/** How much the pilot wants its nose on this enemy right now (−Infinity = not at all). */
function appeal(w: World, T: Tuning, e: Enemy, mem: BotMemory): number {
  if (!e.alive || e.kind === "hull" || e.kind === "mine") return -Infinity;
  if (e.pos.z < NEAR_Z || e.pos.z > FAR_Z || e.age < REACTION) return -Infinity;
  let base = 0;
  switch (e.kind) {
    case "dart":
      if (e.state === DART.breaking) return -Infinity; // already peeling away
      base = e.state === DART.diving ? 72 : e.burst === ROLE.shooter ? 46 : 40;
      break;
    case "striker":
      if (e.state === STRIKER.leaving) base = 18;
      else if (e.state === STRIKER.arriving) base = 30; // still streaking in: finish what is in hand first
      else base = 58 + (e.burst > 0 || (e.state === STRIKER.holding && e.fireCd < 0.6) ? 22 : 0);
      break;
    case "gunship":
      base = e.state === GUNSHIP.leaving ? 16 : e.state === GUNSHIP.arriving ? 34 : 56; // guns cold on the way in
      break;
    case "turret":
      base = e.armored ? 6 : 52;
      break;
    case "core":
      base = e.armored ? 4 : 100;
      break;
  }
  if (!e.armored && inbound(w, T, e) >= e.hp) return -Infinity; // as good as dead: move on
  const s = w.ship.pos;
  const dx = e.pos.x - s.x, dy = e.pos.y - s.y, dz = e.pos.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  const swing = Math.acos(clamp((_nose.x * dx + _nose.y * dy + _nose.z * dz) / len, -1, 1));
  return base - e.pos.z * RANGE_COST - swing * SWING_COST + (e.id === mem.target ? COMMIT : 0);
}

/**
 * Damage already on its way to this enemy: gatling rounds whose path runs
 * through it, a rocket homing on it. (A good pilot fires a burst and moves on;
 * this is how the autopilot knows the burst was enough.)
 */
function inbound(w: World, T: Tuning, e: Enemy): number {
  let sum = 0;
  for (const p of w.projectiles) {
    if (p.detonated) continue;
    if (p.kind === "rocket") {
      if (p.homingId === e.id) sum += p.damage * 0.84; // what its blast delivers at fuse range
      continue;
    }
    if (p.kind !== "gatling") continue;
    const rx = p.pos.x - e.pos.x, ry = p.pos.y - e.pos.y, rz = p.pos.z - e.pos.z;
    const vx = p.vel.x - e.vel.x, vy = p.vel.y - e.vel.y, vz = p.vel.z - e.vel.z;
    const vv = vx * vx + vy * vy + vz * vz;
    if (vv < 1) continue;
    const t = -(rx * vx + ry * vy + rz * vz) / vv; // closest approach
    if (t < 0 || t > p.life) continue;
    if (Math.hypot(rx + vx * t, ry + vy * t, rz + vz * t) <= e.radius + 0.5) sum += p.damage;
  }
  return sum;
}

/** The mine with the most mines around it — where one shell does the most — if any cluster is worth one. */
function clusterHeart(w: World, T: Tuning): Enemy | null {
  let best: Enemy | null = null;
  let bestN = 2; // a heart needs at least two neighbours
  const reach = T.artilleryAoeRadius * 0.85;
  for (const a of w.enemies) {
    if (!a.alive || a.kind !== "mine" || a.fuse > 0 || a.pos.z < 70 || a.pos.z > 300 || a.age < REACTION) continue;
    let n = 0;
    for (const b of w.enemies) {
      if (b === a || !b.alive || b.kind !== "mine") continue;
      if (Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y, a.pos.z - b.pos.z) <= reach) n++;
    }
    if (n > bestN || (n === bestN && best !== null && a.pos.z < best.pos.z)) { bestN = n; best = a; }
  }
  return best;
}

// ── 2 · the stick that points the nose ──────────────────────────────────────

/**
 * Solve the aim for `e`: the stick (aim.ux, aim.uy) that puts the nose line
 * through the point where a round of speed `v` meets it, with the target's
 * motion run `ahead` seconds further for the lag between hand and nose.
 * aim.err is how far off the nose is from the true lead direction right now.
 */
function aimAt(w: World, T: Tuning, e: Enemy, v: number, ahead: number) {
  const s = w.ship;
  const mount = e.kind === "mine" ? HARDPOINTS.artillery : HARDPOINTS.gatling;
  const ox = s.pos.x + mount.x, oy = s.pos.y + mount.y, oz = mount.z;

  // where the nose is off by, against the lead as the gun would see it this instant
  lead(e, ox, oy, oz, v, 0);
  let dx = _lead.x - ox, dy = _lead.y - oy, dz = _lead.z - oz;
  let len = Math.hypot(dx, dy, dz) || 1;
  aimDir(s.aim, _nose);
  aim.err = Math.acos(clamp((_nose.x * dx + _nose.y * dy + _nose.z * dz) / len, -1, 1));
  aim.dist = len;

  // where to ask the nose to be: the same lead, a little into the future, from where the ship will be by then
  lead(e, ox + s.vel.x * ahead, oy + s.vel.y * ahead, oz, v, ahead);
  dx = _lead.x - (ox + s.vel.x * ahead); dy = _lead.y - (oy + s.vel.y * ahead); dz = _lead.z - oz;
  len = Math.hypot(dx, dz) || 1;
  let ux = Math.atan2(dx, dz) / Math.max(1e-3, T.aimYawMax);
  let uy = Math.atan2(dy, len) / Math.max(1e-3, T.aimPitchMax);
  const m = Math.hypot(ux, uy);
  if (m > 1) { ux /= m; uy /= m; }
  aim.ux = ux; aim.uy = uy;
}

/** Where a round of speed `v` from (ox, oy, oz) meets `e`, its motion run `ahead` seconds further. → _lead */
function lead(e: Enemy, ox: number, oy: number, oz: number, v: number, ahead: number) {
  let t = Math.hypot(e.pos.x - ox, e.pos.y - oy, e.pos.z - oz) / v;
  for (let i = 0; i < 3; i++) {
    const s = t + ahead;
    _lead.x = e.pos.x + e.vel.x * s; _lead.y = e.pos.y + e.vel.y * s; _lead.z = e.pos.z + e.vel.z * s;
    t = Math.hypot(_lead.x - ox, _lead.y - oy, _lead.z - oz) / v;
  }
}

/** Nothing to shoot: ease back to the middle of the box, a little above the rail. → aim.ux / aim.uy */
function patrol(w: World, T: Tuning) {
  const s = w.ship;
  aim.ux = clamp((0 - s.pos.x) * 0.035, -0.6, 0.6);
  aim.uy = clamp((T.boxHalfHeight * 0.1 - s.pos.y) * 0.035, -0.6, 0.6);
  aim.err = Math.PI;
  aim.dist = Infinity;
}

/**
 * In the debris field the corridor comes first: the further the ship strays
 * from its centre line, the harder the stick is pulled back. Threading it early
 * beats dodging late. → aim.ux / aim.uy (a correction to ADD); returns whether the field is on.
 */
function keepToLane(w: World, T: Tuning, target: Enemy | null): boolean {
  aim.ux = aim.uy = 0;
  let near = false;
  for (const a of w.asteroids) {
    if (a.alive && a.pos.z > 0 && a.pos.z < 240) { near = true; break; }
  }
  if (!near) return false;
  const s = w.ship;
  laneAt(w, T, w.speed * 0.45, _lane);
  const ex = _lane.x + s.vel.x * -0.12 - s.pos.x, ey = _lane.y + s.vel.y * -0.12 - s.pos.y;
  const off = Math.hypot(ex, ey);
  const slack = target ? T.fieldLaneRadius * 0.55 : 0.5; // with nothing to shoot, sit on the line
  if (off <= slack) return true;
  const pull = Math.min(1.6, (off - slack) * (target ? 0.16 : 0.1));
  aim.ux = (ex / off) * pull;
  aim.uy = (ey / off) * pull;
  return true;
}

// ── 3 · defence: fly the stick ahead and see what it meets ──────────────────
// A threat is a disc in the ship's plane at a moment in time (a bolt crossing),
// or a few such moments (a rock passing through). survey() writes them down
// once per step; peril() then prices any stick against them.

const CAP = 512;
const sT = new Float64Array(CAP); // seconds from now
const sX = new Float64Array(CAP); // where the threat is then
const sY = new Float64Array(CAP);
const sR = new Float64Array(CAP); // touching distance (ship included)
const sM = new Float64Array(CAP); // comfort margin beyond it
const sW = new Float64Array(CAP); // what a touch costs (shield points)
const sE = new Float64Array(CAP); // the flight model's decay over that time, cached
const sG = new Int16Array(CAP); // which threat this moment belongs to (a threat is paid for once)
const sB = new Uint8Array(CAP); // 1 = a bolt a roll could bat away, 2 = one a roll already in progress will
let sN = 0;
let groups = 0;

// the lance: a segment of the box plane, or (hound) a spot that comes after the ship
const LANCE_STEPS = 15;
const LANCE_DT = 0.1;
const lE = new Float64Array(LANCE_STEPS + 1);
let lanceKind = 0; // 0 cold, 1 a committed cut, 2 the hound
let lanceFrom = 0; // seconds until it burns
let lanceUntil = 0; // seconds until it is over
let lanceReach = 0;
let lanceDamage = 0;
let lanceChase = 0;

// the ship's flight model, set up once per step (setShip) and shared by every candidate stick
let fA = 190, fD = 6, fLag = HAND_TIME;
let fX = 0, fY = 0, fVx = 0, fVy = 0; // now
let fOx = 0, fOy = 0; // terminal velocity under the stick the hand holds now
let fLx = 0, fLy = 0, fLvx = 0, fLvy = 0; // where it is once the hand has moved
let fHw = 24, fHh = 14;
let pX = 0, pY = 0; // shipAt's answer

function add(group: number, t: number, x: number, y: number, r: number, margin: number, cost: number, bolt: number) {
  if (sN >= CAP || t < 0) return;
  sT[sN] = t; sX[sN] = x; sY[sN] = y; sR[sN] = r; sM[sN] = margin; sW[sN] = cost; sG[sN] = group; sB[sN] = bolt;
  sE[sN] = Math.exp(-fD * (t < fLag ? t : t - fLag));
  sN++;
}

/** Something passes through the ship's plane between t0 and t1, drifting sideways: a few moments of it. */
function addPassage(t0: number, t1: number, x: number, y: number, vx: number, vy: number, r: number, margin: number, cost: number) {
  if (t1 < 0 || t0 > LOOK_AHEAD) return;
  const a = Math.max(0, t0), b = Math.min(t1, LOOK_AHEAD + 0.4);
  const n = Math.min(5, 1 + Math.ceil((b - a) / 0.12));
  const g = groups++;
  // far-off trouble counts for less: there is time to think again
  const fade = a < 0.9 ? 1 : Math.max(0.45, 1 - (a - 0.9) * 0.7);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? a : a + ((b - a) * i) / (n - 1);
    add(g, t, x + vx * t, y + vy * t, r, margin, cost * fade, 0);
  }
}

/** Write down everything that is on its way to the ship (and set the flight model up for this step). */
function survey(w: World, T: Tuning, mem: BotMemory, dt: number) {
  const ship = w.ship;
  sN = 0;
  groups = 0;
  fA = T.lateralAccel;
  fD = Math.max(0.5, T.lateralDamping);
  fHw = T.boxHalfWidth;
  fHh = T.boxHalfHeight;
  setShip(w, T, mem, 0);
  const mercy = ship.invuln - 0.05; // nothing lands before this: no need to dodge it
  const reachX = fHw + 2, reachY = fHh + 2;

  // ── enemy fire ──
  // Bolts are for the barrel roll: one spin, timed on the first bolt that is going
  // to connect, bats back everything that arrives while it lasts. Whatever comes
  // before a roll can start, or after that one is over, has to be flown around —
  // and so do orbs, which are slow enough to step past.
  const spinning = ship.rolling ? (1 - ship.rollT) * T.rollDuration : 0;
  const nextRoll = ship.rolling ? spinning + T.rollCooldown : Math.max(ship.rollCd, mem.rollWait);
  let rollFrom = Infinity; // when the roll that is planned would start…
  let rollUntil = -1; // …and when it would be over
  if (T.rollDeflects) {
    let first = Infinity;
    for (const b of w.bolts) {
      if (b.deflected || b.life <= 0 || b.kind === "orb" || b.vel.z >= -1 || b.pos.z < 0) continue;
      const t = b.pos.z / -b.vel.z;
      if (t > 1.2 || t < mercy || t < nextRoll + 0.03 || t >= first) continue;
      shipAt(t, Math.exp(-fD * (t < fLag ? t : t - fLag)), mem.sx, mem.sy);
      if (Math.hypot(b.pos.x + b.vel.x * t - pX, b.pos.y + b.vel.y * t - pY) < T.shipRadius + b.radius + ROLL_REACH) first = t;
    }
    if (first < Infinity) {
      rollFrom = Math.max(nextRoll, first - ROLL_LEAD);
      rollUntil = rollFrom + T.rollDuration - 0.03;
    }
  }
  for (const b of w.bolts) {
    if (b.deflected || b.life <= 0 || b.vel.z >= -1 || b.pos.z < 0) continue;
    const t = b.pos.z / -b.vel.z;
    const orb = b.kind === "orb";
    if (t > (orb ? LOOK_AHEAD : 1.2) || t < mercy) continue;
    const x = b.pos.x + b.vel.x * t, y = b.pos.y + b.vel.y * t;
    if (Math.abs(x) > reachX + 4 || Math.abs(y) > reachY + 4) continue;
    let flag = 0;
    if (T.rollDeflects) {
      if (ship.rolling && spinning >= t) flag = 2;
      else if (!orb && t >= rollFrom && t <= rollUntil) flag = 1;
    }
    add(groups++, t, x, y, T.shipRadius + b.radius, SHOT_ROOM, b.damage, flag);
  }

  // ── rocks ──
  for (const a of w.asteroids) {
    if (!a.alive || a.parentId !== null) continue; // a fragment still inside its shell is the shell's business
    const closing = w.speed - a.vel.z;
    if (closing < 1) continue;
    const half = a.radius * 0.8 + 1.2;
    const t0 = (a.pos.z - half) / closing, t1 = (a.pos.z + half) / closing;
    if (t1 < mercy || t0 > LOOK_AHEAD) continue;
    const r = a.radius * 0.85 + T.shipRadius;
    const tm = Math.max(0, t0);
    if (Math.abs(a.pos.x + a.vel.x * tm) > reachX + r || Math.abs(a.pos.y + a.vel.y * tm) > reachY + r) continue;
    addPassage(t0, t1, a.pos.x, a.pos.y, a.vel.x, a.vel.y, r, ROCK_ROOM, T.asteroidDamage);
  }

  // ── drones and mines ──
  for (const e of w.enemies) {
    if (!e.alive || e.parentId !== null) continue;
    const closing = -e.vel.z;
    if (e.kind === "mine") {
      mineThreat(w, T, e, mercy);
      continue;
    }
    if (closing < 1 || e.pos.z < -e.radius) continue;
    const half = e.radius + 1.2;
    const t0 = (e.pos.z - half) / closing, t1 = (e.pos.z + half) / closing;
    if (t1 < mercy || t0 > 1.1) continue; // drones turn: further out is anyone's guess
    addPassage(t0, t1, e.pos.x, e.pos.y, e.vel.x, e.vel.y, e.radius * 0.85 + T.shipRadius, BODY_ROOM, T.ramDamage);
  }

  // ── the lance ──
  // The first lock of a sweep takes a moment to register. The cuts that follow
  // are expected — the pilot has watched the lance park and re-aim — so those
  // are stepped off the moment the aim stops.
  lanceKind = 0;
  const boss = w.boss;
  const committed = !!boss && lanceCut(boss, _cut) && (boss.beamLocked || (boss.sweep === "hound" && boss.beamOn));
  mem.lance = committed ? mem.lance + dt : 0;
  if (boss && committed && (boss.beamOn || mem.lance >= REACTION)) {
    lanceKind = boss.sweep === "hound" ? 2 : 1;
    lanceFrom = lanceEta(boss, T);
    lanceUntil = lanceKind === 2 ? lanceFrom + T.bossBeamTime - (boss.beamOn ? boss.beatT : 0) : LANCE_STEPS * LANCE_DT;
    lanceReach = T.bossBeamRadius + T.shipRadius;
    lanceDamage = T.beamDamage;
    lanceChase = T.bossBeamChase;
    for (let i = 0; i <= LANCE_STEPS; i++) {
      const t = i * LANCE_DT;
      lE[i] = Math.exp(-fD * (t < fLag ? t : t - fLag));
    }
  }
}

/**
 * A mine. Unarmed, the thing to stay out of is its trigger radius while it
 * drifts past; armed, it is the blast, at the moment the fuse runs out.
 */
function mineThreat(w: World, T: Tuning, e: Enemy, mercy: number) {
  const closing = Math.max(1, -e.vel.z);
  if (e.fuse > 0) {
    const z = e.pos.z - closing * e.fuse;
    const reach = T.mineBlastRadius + T.shipRadius;
    if (Math.abs(z) >= reach || e.fuse < mercy) return;
    add(groups++, e.fuse, e.pos.x + e.vel.x * e.fuse, e.pos.y + e.vel.y * e.fuse, Math.sqrt(reach * reach - z * z), MINE_ROOM, T.mineBlastPlayerDamage, 0);
    return;
  }
  if (e.pos.z <= 0) return;
  const t0 = (e.pos.z - closing * T.mineFuseTime - T.mineTriggerRadius) / closing, t1 = e.pos.z / closing;
  if (t1 < mercy) return;
  addPassage(t0, t1, e.pos.x, e.pos.y, e.vel.x, e.vel.y, T.mineTriggerRadius, MINE_ROOM, T.mineBlastPlayerDamage);
}

/** Set up the flight model for this step. `dash` = a barrel-roll kick about to be added (±T.rollDashSpeed), or 0. */
function setShip(w: World, T: Tuning, mem: BotMemory, dash: number) {
  const s = w.ship;
  fLag = HAND_TIME;
  fX = s.pos.x; fY = s.pos.y;
  fVx = s.vel.x + dash; fVy = s.vel.y;
  fOx = (mem.sx * fA) / fD; fOy = (mem.sy * fA) / fD;
  const E = Math.exp(-fD * fLag);
  fLx = fX + fOx * fLag + ((fVx - fOx) * (1 - E)) / fD;
  fLy = fY + fOy * fLag + ((fVy - fOy) * (1 - E)) / fD;
  fLvx = fOx + (fVx - fOx) * E;
  fLvy = fOy + (fVy - fOy) * E;
}

/**
 * Where the ship is `t` seconds from now if the hand goes to (ux, uy) now:
 * flight.ts's own lateral model, solved exactly (`E` is its decay over that
 * time, cached by the caller). → pX, pY
 */
function shipAt(t: number, E: number, ux: number, uy: number) {
  if (t < fLag) {
    pX = fX + fOx * t + ((fVx - fOx) * (1 - E)) / fD;
    pY = fY + fOy * t + ((fVy - fOy) * (1 - E)) / fD;
  } else {
    const tau = t - fLag, nx = (ux * fA) / fD, ny = (uy * fA) / fD;
    pX = fLx + nx * tau + ((fLvx - nx) * (1 - E)) / fD;
    pY = fLy + ny * tau + ((fLvy - ny) * (1 - E)) / fD;
  }
  pX = clamp(pX, -fHw, fHw);
  pY = clamp(pY, -fHh, fHh);
}

/** What one moment of a threat costs with the ship `d` away from it. */
function price(d: number, r: number, margin: number, cost: number): number {
  if (d < r) return cost * (1 + (r - d) / r);
  if (d < r + margin) { const k = 1 - (d - r) / margin; return cost * 0.22 * k * k; }
  return 0;
}

/**
 * The price of holding the stick at (ux, uy), in shield points: every threat
 * the ship would touch, and a little for every one it would shave.
 * `bolts` scales what a bolt a roll could bat away counts for.
 */
function peril(ux: number, uy: number, bolts: number): number {
  let total = 0, worst = 0, g = -1;
  for (let i = 0; i < sN; i++) {
    if (sG[i] !== g) { total += worst; worst = 0; g = sG[i]; }
    if (sB[i] === 2) continue;
    shipAt(sT[i], sE[i], ux, uy);
    const c = price(Math.hypot(pX - sX[i], pY - sY[i]), sR[i], sM[i], sW[i]) * (sB[i] === 1 ? bolts : 1);
    if (c > worst) worst = c;
  }
  total += worst;
  if (lanceKind !== 0) total += lancePeril(ux, uy);
  return total;
}

function lancePeril(ux: number, uy: number): number {
  let worst = 0;
  let bx = _cut.x0, by = _cut.y0;
  const sx = _cut.x1 - _cut.x0, sy = _cut.y1 - _cut.y0;
  const ss = sx * sx + sy * sy;
  for (let i = 0; i <= LANCE_STEPS; i++) {
    const t = i * LANCE_DT;
    if (t > lanceUntil) break;
    shipAt(t, lE[i], ux, uy);
    if (t >= lanceFrom - 0.06) {
      let d: number;
      if (lanceKind === 2) {
        d = Math.hypot(pX - bx, pY - by);
      } else {
        const k = ss > 1e-6 ? clamp(((pX - _cut.x0) * sx + (pY - _cut.y0) * sy) / ss, 0, 1) : 0;
        d = Math.hypot(pX - (_cut.x0 + sx * k), pY - (_cut.y0 + sy * k));
      }
      const c = price(d, lanceReach, LANCE_ROOM, lanceDamage * 1.5);
      if (c > worst) worst = c;
    }
    if (lanceKind === 2 && t >= lanceFrom) {
      // the hound comes after the ship, slower than the ship flies
      const dx = pX - bx, dy = pY - by, d = Math.hypot(dx, dy), go = lanceChase * LANCE_DT;
      if (d <= go) { bx = pX; by = pY; } else { bx += (dx / d) * go; by += (dy / d) * go; }
    }
  }
  return worst;
}

// candidate sticks: hands off, the gate all the way round, and half deflection
const RING: number[] = [0, 0];
for (let i = 0; i < 16; i++) RING.push(Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8));
for (let i = 0; i < 8; i++) RING.push(0.55 * Math.cos((i * Math.PI) / 4), 0.55 * Math.sin((i * Math.PI) / 4));
let evadeX = 0, evadeY = 0;

/**
 * The wanted stick ends badly: find the one nearest to it that does not.
 * → evadeX, evadeY; returns the peril that is left.
 */
function evade(mem: BotMemory, ux: number, uy: number, wanted: number): number {
  let bestCost = wanted, bestPeril = wanted;
  evadeX = ux; evadeY = uy;
  const consider = (cx: number, cy: number, bonus: number) => {
    const p = peril(cx, cy, BOLT_SHRUG);
    const c = p + STRAY * ((cx - ux) * (cx - ux) + (cy - uy) * (cy - uy)) - bonus;
    if (c < bestCost) { bestCost = c; bestPeril = p; evadeX = cx; evadeY = cy; }
  };
  if (mem.dodge) consider(mem.dx, mem.dy, KEEP);
  consider(ux * 0.5, uy * 0.5, 0);
  for (let i = 0; i < RING.length; i += 2) consider(RING[i], RING[i + 1], 0);
  mem.dodge = evadeX === ux && evadeY === uy ? 0 : 1;
  mem.dx = evadeX; mem.dy = evadeY;
  return bestPeril;
}

/**
 * The barrel roll. It goes in a beat before a bolt connects — the spin bats the
 * whole burst back — and as a last resort when the stick alone cannot get the
 * ship clear of something that cannot be batted.
 */
function roll(w: World, T: Tuning, mem: BotMemory, ux: number, uy: number) {
  const ship = w.ship;
  if (!T.rollDeflects || ship.rolling || ship.rollCd > 0 || mem.rollWait > 0) return;
  let bolt = false, lastResort = false;
  for (let i = 0; i < sN; i++) {
    if (sT[i] > ROLL_LEAD || sM[i] !== SHOT_ROOM) continue; // shots only, and only the ones about to arrive
    shipAt(sT[i], sE[i], ux, uy);
    if (Math.hypot(pX - sX[i], pY - sY[i]) >= sR[i] + 0.6) continue;
    if (sB[i] === 1) bolt = true;
    else if (sT[i] < 0.06) lastResort = true; // an orb, or a bolt no roll was planned for: better batted than taken
  }
  if (!bolt && !lastResort) return;

  // which way? not into something worse; then INTO the burst — the side on which
  // more of it gets batted back; then away from the wall; then with the turn
  setShip(w, T, mem, -T.rollDashSpeed);
  const left = peril(ux, uy, 0), leftBats = batted(T, ux, uy);
  setShip(w, T, mem, T.rollDashSpeed);
  const right = peril(ux, uy, 0), rightBats = batted(T, ux, uy);
  setShip(w, T, mem, 0);
  let dir: number;
  if (Math.abs(left - right) > 0.5) dir = left < right ? -1 : 1;
  else if (leftBats !== rightBats) dir = leftBats > rightBats ? -1 : 1;
  else if (Math.abs(ship.pos.x) > T.boxHalfWidth * 0.55) dir = ship.pos.x > 0 ? -1 : 1;
  else dir = ship.vel.x + mem.sx * 8 >= 0 ? 1 : -1;
  if (dir < 0) out.rollLeft = true; else out.rollRight = true;
  mem.rollWait = T.rollDuration + ROLL_AGAIN;
}

/** How many shots a spin started now would bat back (the flight model is set to the dash being tried). */
function batted(T: Tuning, ux: number, uy: number): number {
  let n = 0;
  for (let i = 0; i < sN; i++) {
    if (sM[i] !== SHOT_ROOM || sT[i] > T.rollDuration) continue;
    shipAt(sT[i], sE[i], ux, uy);
    if (Math.hypot(pX - sX[i], pY - sY[i]) < sR[i]) n++;
  }
  return n;
}

// ── 4 · weapons ─────────────────────────────────────────────────────────────

/** How far the nose may be off a target's lead for a gatling round still to land (rad). */
function onTarget(T: Tuning, e: Enemy, dist: number): number {
  const body = Math.atan2(e.radius * 0.75, dist);
  const assist = T.aimAssistStrength > 0 ? T.aimAssistDeg * DEG * Math.min(1, T.aimAssistStrength) * 0.85 : 0;
  return body + assist;
}

/**
 * The gatling fires while the nose is on something that still needs rounds,
 * and is feathered to stay under the overheat line — which it may ride to
 * finish a kill, or all the way for the frigate's open core.
 */
function trigger(w: World, T: Tuning, mem: BotMemory, target: Enemy | null) {
  const g = w.weapons;
  if (g.heat >= HEAT_LINE) mem.rest = 1;
  else if (g.heat <= HEAT_RESTED) mem.rest = 0;

  // what is under the nose? (not only the chosen target: a stream walks across a formation)
  let hot = false, finishing = false, core = false;
  const saveForRocket = w.weapons.rockets > 0;
  for (const e of w.enemies) {
    if (!e.alive || e.armored || e.kind === "hull" || e.kind === "mine" || e.pos.z < NEAR_Z * 0.6 || e.age < REACTION) continue;
    // a striker with the lock box on it is the rocket's: that is what the rockets are for
    if (e.kind === "striker" && saveForRocket && w.lock.targetId === e.id && e.burst === 0) continue;
    const big = e.kind !== "dart";
    if (e.pos.z > (big ? OPEN_FIRE_BIG : OPEN_FIRE)) continue;
    aimAt(w, T, e, T.gatlingTracerSpeed, 0);
    if (aim.err > onTarget(T, e, aim.dist)) continue;
    const need = e.hp - inbound(w, T, e);
    if (need <= -SPARE_ROUNDS * T.gatlingDamage) continue; // enough is already on its way
    hot = true;
    if (need <= 3 * T.gatlingDamage) finishing = true;
    if (e.kind === "core") core = true;
  }
  if (target === null) hot = false; // (a target can only be none when nothing is in reach)

  const boss = w.boss;
  const saving = !!boss && boss.state === "core" && !core; // shuttered: keep the barrel cool for the opening
  const ceiling = core ? HEAT_CORE : finishing ? HEAT_FINISH : saving ? HEAT_SPARE : mem.rest ? 0 : HEAT_LINE;
  const want = hot && !g.overheated && g.heat < ceiling;

  if (want !== (mem.trigger === 1) && (mem.triggerT >= TRIGGER_MIN || (!want && g.heat >= HEAT_CORE))) {
    mem.trigger = want ? 1 : 0;
    mem.triggerT = 0;
  }
  out.gatlingHeld = mem.trigger === 1;
}

let burstT = 0, burstX = 0, burstY = 0, burstZ = 0;
let tripped: Enemy | null = null;

/**
 * Where would a shell fired right now burst? Walks its straight path against
 * everything that can trip the fuse (drones, plating, rocks), exactly as
 * collision.ts will. → burstT / burstX / burstY / burstZ / tripped
 */
function shellPath(w: World, T: Tuning) {
  const s = w.ship;
  const ox = s.pos.x + HARDPOINTS.artillery.x, oy = s.pos.y + HARDPOINTS.artillery.y, oz = HARDPOINTS.artillery.z;
  aimDir(s.aim, _nose);
  const v = T.artilleryShellSpeed;
  const svx = _nose.x * v, svy = _nose.y * v, svz = _nose.z * v;
  burstT = T.artilleryShellLife;
  tripped = null;
  for (const e of w.enemies) {
    if (!e.alive) continue;
    const t = meet(e.pos.x - ox, e.pos.y - oy, e.pos.z - oz, e.vel.x - svx, e.vel.y - svy, e.vel.z - svz, e.radius + T.artilleryFuseRadius);
    if (t < burstT) { burstT = t; tripped = e; }
  }
  for (const a of w.asteroids) {
    if (!a.alive) continue;
    const t = meet(a.pos.x - ox, a.pos.y - oy, a.pos.z - oz, a.vel.x - svx, a.vel.y - svy, a.vel.z - w.speed - svz, a.radius + 0.8);
    if (t < burstT) { burstT = t; tripped = null; }
  }
  burstX = ox + svx * burstT; burstY = oy + svy * burstT; burstZ = oz + svz * burstT;
}

/** When a point at r, moving at v relative to the shell, first comes within R of it (Infinity = never). */
function meet(rx: number, ry: number, rz: number, vx: number, vy: number, vz: number, R: number): number {
  const c = rx * rx + ry * ry + rz * rz - R * R;
  if (c <= 0) return 0;
  const a = vx * vx + vy * vy + vz * vz;
  const b = rx * vx + ry * vy + rz * vz;
  if (a < 1e-9 || b >= 0) return Infinity;
  const disc = b * b - a * c;
  return disc < 0 ? Infinity : (-b - Math.sqrt(disc)) / a;
}

/**
 * The artillery goes when the burst would be worth it: several drones, a mine
 * cluster, a turret, the open core — or a rock the ship cannot get around.
 */
function shell(w: World, T: Tuning, mem: BotMemory, wanted: number) {
  if (w.weapons.artilleryReload > 0 || mem.shellWait > 0) return;
  shellPath(w, T);
  if (burstZ < SHELL_MIN_Z) return;
  const R = T.artilleryAoeRadius;
  let worth = 0, mines = 0;
  for (const e of w.enemies) {
    if (!e.alive || e.armored || e.kind === "hull") continue;
    const d = Math.hypot(e.pos.x + e.vel.x * burstT - burstX, e.pos.y + e.vel.y * burstT - burstY, e.pos.z + e.vel.z * burstT - burstZ) - e.radius;
    if (d > R) continue;
    const dmg = T.artilleryAoeDamage * (1 - ((1 - T.aoeFalloff) * Math.max(0, d)) / R) + (e === tripped ? T.artilleryDirectDamage : 0);
    const kills = dmg >= e.hp - inbound(w, T, e);
    switch (e.kind) {
      case "dart": worth += kills ? 1 : 0.3; break;
      case "mine": worth += kills ? 1 : 0; mines += kills ? 1 : 0; break;
      case "striker": worth += kills ? 2.6 : 0.8; break;
      case "gunship": worth += kills ? 3 : 1.5; break;
      case "turret": worth += kills ? 3 : 1; break;
      case "core": worth += 3; break;
    }
  }
  // rocks the blast would clear out of the ship's way
  let cleared = 0;
  if (wanted > WORRY) {
    for (const a of w.asteroids) {
      if (!a.alive || a.parentId !== null || a.radius < 3.5 || a.pos.z > 190) continue;
      const tz = a.pos.z - w.speed * burstT;
      if (Math.hypot(a.pos.x - burstX, a.pos.y - burstY, tz - burstZ) - a.radius > R) continue;
      if (Math.abs(a.pos.x - w.ship.pos.x) < a.radius + 6 && Math.abs(a.pos.y - w.ship.pos.y) < a.radius + 6) cleared += 1.4;
    }
  }
  // in the debris field the shell is kept for the mines and the rocks
  const fieldOn = w.asteroids.length > 0;
  const bar = fieldOn && mines < 3 && cleared === 0 ? SHELL_WORTH + 1.5 : SHELL_WORTH;
  if (worth + cleared < bar) return;
  out.artilleryPressed = true;
  mem.shellWait = PRESS_AGAIN;
}

/** A rocket goes the moment the lock box is solid on something worth one. */
function rocket(w: World, T: Tuning, mem: BotMemory) {
  if (!w.lock.locked || w.weapons.rockets <= 0 || mem.rocketWait > 0 || mem.lockT < ROCKET_CONFIRM) return;
  const e = findEnemy(w, w.lock.targetId);
  if (!e || e.armored || e.pos.z < 40) return;
  const left = e.hp - inbound(w, T, e);
  if (left <= 0) return; // already dealt with
  if (e.kind === "striker" && (e.state === STRIKER.arriving || e.state === STRIKER.leaving)) return; // a rocket is for one that has parked
  if (e.kind === "turret" && left < T.rocketAoeDamage * 0.5) return;
  out.rocketPressed = true;
  mem.rocketWait = PRESS_AGAIN;
}

// ── 5 · throttle ────────────────────────────────────────────────────────────

/** Open it up through a lull; onto the brakes when the way ahead is crowded, or a mine has just armed. */
function throttle(w: World, T: Tuning, mem: BotMemory, risk: number, fieldOn: boolean) {
  const ship = w.ship;
  let contacts = 0, armed = false;
  for (const e of w.enemies) {
    if (!e.alive || e.kind === "hull") continue;
    if (e.kind === "mine") {
      if (e.fuse > 0 && e.pos.z > 4) armed = true;
      if (e.pos.z < 150) contacts++;
      continue;
    }
    if (e.pos.z < 300) contacts++;
  }
  let rocks = 0;
  for (let i = 0; i < sN; i++) {
    if (sM[i] !== ROCK_ROOM && sM[i] !== MINE_ROOM) continue;
    if (sT[i] > 1.3) continue;
    if (Math.hypot(sX[i] - ship.pos.x, sY[i] - ship.pos.y) < sR[i] + 9) rocks++;
  }
  const lull = contacts === 0 && w.bolts.length === 0 && !w.boss && (!fieldOn || rocks === 0) && risk < 0.2;
  const crowded = armed || risk > 2.5 || rocks >= 7;

  const settled = mem.throttleT >= THROTTLE_MIN;
  if (mem.boost) {
    if ((!lull && settled) || ship.energy <= BOOST_UNTIL || ship.energyLocked) { mem.boost = 0; mem.throttleT = 0; }
  } else if (mem.brake) {
    if ((!crowded && settled) || ship.energy <= 0.05 || ship.energyLocked) { mem.brake = 0; mem.throttleT = 0; }
  } else if (!ship.energyLocked) {
    if (crowded && (armed || settled) && ship.energy > BRAKE_FROM) { mem.brake = 1; mem.throttleT = 0; }
    else if (lull && settled && ship.energy >= BOOST_FROM) { mem.boost = 1; mem.throttleT = 0; }
  }
  out.boost = mem.boost;
  out.brake = mem.brake;
}
