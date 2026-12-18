// enemies.ts — behaviour. Each kind is a tiny state machine over plain data.
//
//   flyers (drone / interceptor / gunship):
//       ENTER  bezier from -> ctrl -> hold
//       HOLD   weave around the hold point and shoot
//       PASS   interceptors only: a strafing dive past you, then come around
//       EXIT   leave along the exit vector
//   CORK   drones in a corkscrew stream that flies straight through you
//   DRIFT  asteroids and mines: fixed in space, so they scroll at -speed
//   SEEK   enemy missiles
//   BOSS / POD  the Archon and the four gun pods on its ring
import type { World, Enemy, Vec3 } from "../world.ts";
import { rnd, rnds, rndRange, findEnemy } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { makeEnemy, killEnemy, damagePlayer } from "./combat.ts";

export const S_ENTER = 1, S_HOLD = 2, S_EXIT = 3, S_CORK = 4, S_DRIFT = 5, S_SEEK = 6,
  S_BOSS = 7, S_POD = 8, S_PASS = 9;

export const BOSS_RING_R = 26;
export const BOSS_RING_SQUASH = 0.72;

export function updateEnemies(w: World, dt: number, T: Tuning) {
  // difficulty creeps up by sector: later enemies shoot a little more often
  const rate = 1 + w.director.sector * 0.22;

  for (const e of w.enemies) {
    if (!e.alive) continue;
    e.age += dt;
    e.stateT += dt;
    if (e.hitFlash > 0) e.hitFlash -= dt;

    switch (e.state) {
      case S_ENTER: enter(w, e, dt, T); break;
      case S_HOLD: hold(w, e, dt, T, rate); break;
      case S_PASS: pass(w, e, dt, T); break;
      case S_EXIT: exit(w, e, dt); break;
      case S_CORK: cork(w, e, dt, T, rate); break;
      case S_DRIFT: drift(w, e, dt, T); break;
      case S_SEEK: seek(w, e, dt, T); break;
      case S_BOSS: boss(w, e, dt, T); break;
      case S_POD: pod(w, e, dt, T); break;
    }

    e.vel.x = (e.pos.x - e.prev.x) / dt;
    e.vel.y = (e.pos.y - e.prev.y) / dt;
    e.vel.z = (e.pos.z - e.prev.z) / dt;
  }

  // the dead and departed leave the list (the renderer notices the absence)
  let n = 0;
  for (const e of w.enemies) if (e.alive) w.enemies[n++] = e;
  w.enemies.length = n;
}

// ── flyers ──────────────────────────────────────────────────────────────────
function bez(a: number, b: number, c: number, t: number) {
  const u = 1 - t;
  return u * u * a + 2 * u * t * b + t * t * c;
}

function enter(w: World, e: Enemy, dt: number, T: Tuning) {
  if (e.kind === "boss") { bossEnter(w, e, dt); return; }
  const u = Math.min(1, e.stateT / e.enterDur);
  const through = e.holdDur <= 0;
  const s = through ? u : 1 - (1 - u) * (1 - u);
  e.pos.x = bez(e.from.x, e.ctrl.x, e.hold.x, s);
  e.pos.y = bez(e.from.y, e.ctrl.y, e.hold.y, s);
  e.pos.z = bez(e.from.z, e.ctrl.z, e.hold.z, s);
  const faceT = e.from.z < 0 && u < 0.7 ? -1 : 1;
  e.face += (faceT - e.face) * (1 - Math.exp(-5 * dt));

  // fly-through formations take one shot each on the way past
  if (through && e.burst === 0 && u > e.phase * 0.05 + 0.3 && e.pos.z > 50 && e.pos.z < 240) {
    e.burst = 1;
    fireAimed(w, e, T, 0.03, 0);
  }
  if (u >= 1) {
    e.stateT = 0;
    if (through) {
      e.state = S_EXIT;
      // carry on along the tangent at the end of the curve
      const k = 2 / e.enterDur;
      e.exit = { x: (e.hold.x - e.ctrl.x) * k, y: (e.hold.y - e.ctrl.y) * k, z: (e.hold.z - e.ctrl.z) * k };
    } else {
      e.state = S_HOLD;
      e.burst = 0;
    }
  }
}

function hold(w: World, e: Enemy, dt: number, T: Tuning, rate: number) {
  const ramp = Math.min(1, e.stateT / 1.2);
  const t = e.stateT;
  const big = e.kind === "gunship";
  const ax = (big ? 6 : e.kind === "interceptor" ? 12 : 7) * ramp;
  const ay = (big ? 2.5 : 4.5) * ramp;
  const f = big ? 0.45 : 1.25;
  e.pos.x = e.hold.x + Math.sin(e.phase + t * f) * ax - Math.sin(e.phase) * ax;
  e.pos.y = e.hold.y + Math.sin(e.phase * 1.7 + t * f * 0.8) * ay - Math.sin(e.phase * 1.7) * ay;
  // formations slowly press in on you
  e.pos.z = e.hold.z - t * (big ? 2.5 : 3.5);
  e.face += (1 - e.face) * (1 - Math.exp(-5 * dt));

  const canShoot = e.pos.z > 35 && e.pos.z < 280 && w.player.alive && w.director.warpT < 0;
  e.fireCd -= dt * rate;
  if (e.kind === "drone") {
    if (e.fireCd <= 0 && canShoot) {
      fireAimed(w, e, T, 0.035, 0);
      e.fireCd = rndRange(w, 1.9, 3.8);
    }
  } else if (e.kind === "interceptor") {
    if (e.fireCd <= 0 && canShoot) {
      fireAimed(w, e, T, 0.03, 0);
      e.burst++;
      if (e.burst >= 3) { e.burst = 0; e.fireCd = rndRange(w, 1.5, 2.3); }
      else e.fireCd = 0.13;
    }
  } else if (big) {
    if (e.fireCd <= 0 && canShoot) {
      // five-bolt fan
      for (let i = -2; i <= 2; i++) fireAimed(w, e, T, 0.01, 0, i * 6.5, 0);
      e.fireCd = 2.7;
      e.burst++;
      if (e.burst % 3 === 2) {
        launchMissile(w, e, T, -1);
        launchMissile(w, e, T, 1);
      }
    }
  }

  if (e.stateT >= e.holdDur) {
    e.stateT = 0;
    e.burst = 0;
    e.state = e.kind === "interceptor" ? S_PASS : S_EXIT;
    if (e.state === S_PASS) {
      // dive to cross just beside the ship
      const side = e.pos.x >= w.ship.pos.x ? 1 : -1;
      const tx = w.ship.pos.x + side * 7, ty = w.ship.pos.y + rnds(w) * 4;
      const tt = (e.pos.z + 10) / 150;
      e.exit = { x: (tx - e.pos.x) / tt, y: (ty - e.pos.y) / tt, z: -150 };
    }
  }
}

function pass(w: World, e: Enemy, dt: number, T: Tuning) {
  const k = Math.min(1, e.stateT * 2.5 + 0.15);
  e.pos.x += e.exit.x * k * dt;
  e.pos.y += e.exit.y * k * dt;
  e.pos.z += e.exit.z * k * dt;
  e.fireCd -= dt;
  if (e.burst < 4 && e.fireCd <= 0 && e.pos.z > 45 && w.player.alive) {
    fireAimed(w, e, T, 0.03, 0);
    e.burst++;
    e.fireCd = 0.11;
  }
  if (e.pos.z < -32) {
    if (e.loops > 0) {
      e.loops--;
      comeAround(w, e, T);
    } else e.alive = false;
  }
}

/** Re-enter from behind the camera for another run. */
export function comeAround(w: World, e: Enemy, T: Tuning) {
  const side = rnd(w) < 0.5 ? -1 : 1;
  const y = rnds(w) * T.boxHalfHeight * 0.8;
  e.from = { x: side * 36, y: y + 6, z: -30 };
  e.ctrl = { x: side * 44, y: y + 10, z: 90 };
  e.hold = { x: rnds(w) * 17, y: rnds(w) * 8, z: rndRange(w, 64, 90) };
  e.pos = { ...e.from }; e.prev = { ...e.from };
  e.enterDur = 2.3;
  e.holdDur = rndRange(w, 3.2, 4.4);
  e.state = S_ENTER; e.stateT = 0; e.burst = 0; e.face = -1;
  e.fireCd = 0.6;
}

function exit(w: World, e: Enemy, dt: number) {
  const k = Math.min(1.6, e.stateT * 1.2 + 0.25);
  e.pos.x += e.exit.x * k * dt;
  e.pos.y += e.exit.y * k * dt;
  e.pos.z += e.exit.z * k * dt;
  const faceT = e.exit.z > 0 ? -1 : 1;
  e.face += (faceT - e.face) * (1 - Math.exp(-4 * dt));
  if (e.pos.z < -40 || e.pos.z > 470 || Math.abs(e.pos.x) > 170 || Math.abs(e.pos.y) > 120) e.alive = false;
}

function cork(w: World, e: Enemy, dt: number, T: Tuning, rate: number) {
  // hold = axis centre, from.x = radius, exit.z = closing speed
  e.spin += dt * 1.7;
  const r = e.from.x * Math.min(1, e.stateT / 1.5 + 0.2);
  e.pos.x = e.hold.x + Math.cos(e.spin) * r;
  e.pos.y = e.hold.y + Math.sin(e.spin) * r * 0.7;
  e.pos.z += e.exit.z * dt;
  e.fireCd -= dt * rate;
  if (e.fireCd <= 0 && e.pos.z > 60 && e.pos.z < 240 && w.player.alive) {
    fireAimed(w, e, T, 0.04, 0);
    e.fireCd = rndRange(w, 2.6, 5);
  }
  if (e.pos.z < -30) e.alive = false;
}

// ── drifting hazards ────────────────────────────────────────────────────────
function drift(w: World, e: Enemy, dt: number, T: Tuning) {
  e.pos.x += e.exit.x * dt;
  e.pos.y += e.exit.y * dt;
  e.pos.z += (e.exit.z - w.speed) * dt;
  // children of a split asteroid lose their scatter speed quickly
  if (e.kind === "asteroid") {
    const d = Math.exp(-0.9 * dt);
    e.exit.x *= d; e.exit.y *= d; e.exit.z *= d;
  }
  if (e.kind === "mine") {
    if (e.fuse > 0) {
      e.fuse -= dt;
      if (e.fuse <= 0) { killEnemy(w, e, T, e.burst === 1); return; }
    } else if (w.player.alive) {
      const dx = e.pos.x - w.ship.pos.x, dy = e.pos.y - w.ship.pos.y;
      if (e.pos.z < T.mineTrigger && dx * dx + dy * dy + e.pos.z * e.pos.z < T.mineTrigger * T.mineTrigger) {
        e.fuse = T.mineFuse; e.burst = 0;
        w.events.push({ kind: "mineArm", x: e.pos.x, y: e.pos.y, z: e.pos.z });
      }
    }
  }
  if (e.pos.z < -24) e.alive = false;
}

function seek(w: World, e: Enemy, dt: number, T: Tuning) {
  // exit = current velocity; steer it toward the ship until the last moment
  const v = e.exit;
  if (e.pos.z > 16 && w.player.alive) {
    const dx = w.ship.pos.x - e.pos.x, dy = w.ship.pos.y - e.pos.y, dz = -e.pos.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    const sp = Math.min(T.missileSpeed, Math.hypot(v.x, v.y, v.z) + 90 * dt);
    const k = Math.min(1, T.missileTurn * dt * (e.age < 0.5 ? 0.25 : 1));
    v.x += ((dx / l) * sp - v.x) * k;
    v.y += ((dy / l) * sp - v.y) * k;
    v.z += ((dz / l) * sp - v.z) * k;
    const s2 = Math.hypot(v.x, v.y, v.z) || 1;
    v.x *= sp / s2; v.y *= sp / s2; v.z *= sp / s2;
  }
  e.pos.x += v.x * dt; e.pos.y += v.y * dt; e.pos.z += v.z * dt;
  if (e.pos.z < -14 || e.age > 9) e.alive = false;
}

// ── shooting ────────────────────────────────────────────────────────────────
function pushBolt(w: World, from: Vec3, tx: number, ty: number, tz: number, speed: number, dmg: number, hue: number, T: Tuning) {
  if (w.bolts.length >= T.maxBolts) return;
  const dx = tx - from.x, dy = ty - from.y, dz = tz - from.z;
  const l = Math.hypot(dx, dy, dz) || 1;
  w.bolts.push({
    id: w.nextId++,
    pos: { ...from }, prev: { ...from },
    vel: { x: (dx / l) * speed, y: (dy / l) * speed, z: (dz / l) * speed },
    life: l / speed + 0.6, damage: dmg, radius: hue ? 1.5 : 1.1, hue,
  });
}

/** One bolt at where the ship will be (partial lead, a little scatter). */
function fireAimed(w: World, e: Enemy, T: Tuning, scatter: number, hue: number, offX = 0, offY = 0) {
  const from = { x: e.pos.x, y: e.pos.y, z: e.pos.z - e.radius * 0.6 };
  const tt = from.z / T.boltSpeed;
  const lead = 0.55;
  const tx = w.ship.pos.x + w.ship.vel.x * tt * lead + offX + rnds(w) * scatter * from.z;
  const ty = w.ship.pos.y + w.ship.vel.y * tt * lead + offY + rnds(w) * scatter * from.z;
  pushBolt(w, from, tx, ty, 0, T.boltSpeed, T.boltDamage, hue, T);
  w.events.push({ kind: "enemyFire", x: from.x, y: from.y, z: from.z, a: hue });
}

function launchMissile(w: World, e: Enemy, T: Tuning, side: number, up = 0) {
  const m = makeEnemy(w, "missile", { x: e.pos.x + side * e.radius * 0.7, y: e.pos.y + up * e.radius * 0.7, z: e.pos.z - 2 });
  m.state = S_SEEK;
  m.exit = { x: side * 34, y: up * 30 + 12, z: -16 };
  w.enemies.push(m);
  w.events.push({ kind: "missileLaunch", x: m.pos.x, y: m.pos.y, z: m.pos.z });
}

// ── THE ARCHON ──────────────────────────────────────────────────────────────
// Phase 1: four gun pods on a turning ring; the core is shielded.
// Phase 2: armour opens. Sweeps, the beam, missiles, line volleys.
// Phase 3: below 45% it stops being polite.
export function spawnBoss(w: World) {
  const core = makeEnemy(w, "boss", { x: 0, y: 70, z: 620 });
  core.from = { ...core.pos };
  core.ctrl = { x: 0, y: 30, z: 180 };
  core.hold = { x: 0, y: 1.5, z: 118 };
  core.enterDur = 7;
  core.state = S_ENTER;
  core.shielded = true;
  core.wave = true;
  w.enemies.push(core);
  for (let i = 0; i < 4; i++) {
    const p = makeEnemy(w, "bossPod", core.pos);
    p.parent = core.id; p.slot = i; p.state = S_POD; p.wave = true;
    p.fireCd = 2 + i * 0.6;
    w.enemies.push(p);
  }
  const B = w.boss;
  B.id = core.id; B.phase = 1; B.t = 0; B.attack = 0; B.attackT = -2; B.cycle = 0;
  B.beam = 0; B.open = 0; B.dyingT = 0;
  w.events.push({ kind: "bossSpawn" });
}

function bossEnter(w: World, e: Enemy, dt: number) {
  const u = Math.min(1, e.stateT / e.enterDur);
  const s = 1 - Math.pow(1 - u, 3);
  e.pos.x = bez(e.from.x, e.ctrl.x, e.hold.x, s);
  e.pos.y = bez(e.from.y, e.ctrl.y, e.hold.y, s);
  e.pos.z = bez(e.from.z, e.ctrl.z, e.hold.z, s);
  e.spin += dt * 0.45;
  w.boss.t += dt;
  if (u >= 1) { e.state = S_BOSS; e.stateT = 0; w.boss.attackT = -1.5; }
}

function boss(w: World, e: Enemy, dt: number, T: Tuning) {
  const B = w.boss;
  B.t += dt;
  const rage = B.phase === 3 ? 1.3 : 1;

  if (B.phase === 4) { bossDying(w, e, dt); return; }

  // sway
  const ax = B.phase === 1 ? 9 : 14;
  const tx = e.hold.x + Math.sin(B.t * 0.42 * rage) * ax;
  const ty = e.hold.y + Math.sin(B.t * 0.31 * rage + 1) * 4.5;
  const tz = e.hold.z + Math.sin(B.t * 0.23) * 8;
  const k = 1 - Math.exp(-1.8 * dt);
  e.pos.x += (tx - e.pos.x) * k; e.pos.y += (ty - e.pos.y) * k; e.pos.z += (tz - e.pos.z) * k;
  e.spin += dt * (B.phase === 1 ? 0.5 : 0.95 * rage);
  B.open += ((B.phase >= 2 ? 1 : 0) - B.open) * (1 - Math.exp(-2.2 * dt));

  if (B.phase === 2 && e.hp < e.maxHp * 0.45) {
    B.phase = 3; B.attack = 0; B.attackT = -1.6; B.beam = 0;
    w.events.push({ kind: "bossPhase", a: 3 });
  }
  if (!w.player.alive) { B.beam = 0; return; }

  B.attackT += dt;
  if (B.attackT < 0) return;
  const t = B.attackT, pt = t - dt;
  const every = (period: number, until: number) => t <= until && Math.floor(t / period) !== Math.floor(pt / period);
  const next = (gap: number) => { B.attack++; B.attackT = -gap / rage; B.cycle++; B.beam = 0; };
  const sx = w.ship.pos.x, sy = w.ship.pos.y;
  const muzzle = { x: e.pos.x, y: e.pos.y, z: e.pos.z - e.radius };
  const BS = T.boltSpeed * 0.92;

  if (B.phase === 1) {
    // the pods do the shooting; the core adds a line volley now and then
    if (every(0.9, 1.0)) lineVolley(w, muzzle, sx, sy, (B.cycle & 1) === 0, BS, T);
    if (t > 5.2) next(0);
    return;
  }

  const cycle = B.phase === 2 ? [0, 1, 2, 3] : [4, 1, 2, 3, 0];
  const atk = cycle[B.attack % cycle.length];
  switch (atk) {
    case 0: { // sweep: a curtain of bolts drawn across the box
      const dur = 2.2;
      if (every(B.phase === 3 ? 0.09 : 0.13, dur)) {
        const dir = (B.cycle & 1) ? 1 : -1;
        const u = (t / dur) * 2 - 1;
        pushBolt(w, muzzle, dir * u * 26, sy + Math.sin(t * 9) * 3.5, 0, BS, T.boltDamage, 1, T);
        w.events.push({ kind: "enemyFire", x: muzzle.x, y: muzzle.y, z: muzzle.z, a: 1 });
      }
      if (t > dur + 0.4) next(1.1);
      break;
    }
    case 1: { // the beam: it finds you, commits, then drags after you
      const charge = 1.5, fire = B.phase === 3 ? 2.4 : 1.9;
      if (B.beam === 0) {
        B.beam = 1; B.beamT = 0; B.beamX = sx; B.beamY = sy;
        w.events.push({ kind: "bossCharge", a: charge });
      }
      B.beamT += dt;
      if (B.beam === 1) {
        // track tightly while charging, freeze for the last beat
        if (t < charge - 0.4) {
          const kk = 1 - Math.exp(-5 * dt);
          B.beamX += (sx - B.beamX) * kk; B.beamY += (sy - B.beamY) * kk;
        }
        if (t >= charge) { B.beam = 2; B.beamT = 0; w.events.push({ kind: "bossBeam", a: fire }); }
      } else {
        const dx = sx - B.beamX, dy = sy - B.beamY;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(d / dt, (B.phase === 3 ? 10.5 : 8) );
        B.beamX += (dx / d) * sp * dt; B.beamY += (dy / d) * sp * dt;
        if (d < 3.3) damagePlayer(w, 11, T, B.beamX, B.beamY);
        if (t >= charge + fire) { w.events.push({ kind: "bossBeamEnd" }); next(1.2); }
      }
      break;
    }
    case 2: { // missiles, launched outward so you see them coming around
      const n = B.phase === 3 ? 6 : 4;
      if (every(0.22, n * 0.22 - 0.01)) {
        const i = Math.floor(t / 0.22);
        const a = (i / n) * Math.PI * 2 + B.t;
        launchMissile(w, e, T, Math.cos(a), Math.sin(a));
      }
      if (B.phase === 3 && every(1.0, 1.01)) bossAdds(w, T);
      if (t > 2.6) next(0.9);
      break;
    }
    case 3: { // line volleys: a row, then a column, then a row…
      const n = B.phase === 3 ? 5 : 3;
      if (every(0.75, n * 0.75 - 0.01)) lineVolley(w, muzzle, sx, sy, (Math.floor(t / 0.75) & 1) === 0, BS, T);
      if (t > n * 0.75 + 0.5) next(1.1);
      break;
    }
    case 4: { // spiral: a breathing ring of bolts wound around you
      const dur = 3.4;
      if (every(0.07, dur)) {
        const a = t * 7.5;
        const r = 7.5 + 6.5 * Math.sin(t * 2.3);
        pushBolt(w, muzzle, sx + Math.cos(a) * r, sy + Math.sin(a) * r * 0.8, 0, BS, T.boltDamage, 1, T);
        if (Math.floor(t / 0.07) % 3 === 0) w.events.push({ kind: "enemyFire", x: muzzle.x, y: muzzle.y, z: muzzle.z, a: 1 });
      }
      if (t > dur + 0.3) next(1.0);
      break;
    }
  }
}

function lineVolley(w: World, from: Vec3, sx: number, sy: number, horizontal: boolean, speed: number, T: Tuning) {
  for (let i = -3; i <= 3; i++) {
    const tx = horizontal ? sx + i * 6 : sx;
    const ty = horizontal ? sy : sy + i * 4.6;
    pushBolt(w, from, tx, ty, 0, speed, T.boltDamage, 1, T);
  }
  w.events.push({ kind: "enemyFire", x: from.x, y: from.y, z: from.z, a: 1 });
}

function bossAdds(w: World, T: Tuning) {
  for (const side of [-1, 1]) {
    const d = makeEnemy(w, "drone", { x: side * 70, y: 30, z: 260 });
    d.from = { ...d.pos };
    d.ctrl = { x: side * 40, y: 20, z: 150 };
    d.hold = { x: side * rndRange(w, 8, 18), y: rnds(w) * 8, z: 72 };
    d.enterDur = 2.2; d.holdDur = 9;
    d.exit = { x: side * 30, y: 12, z: -110 };
    w.enemies.push(d);
  }
}

function bossDying(w: World, e: Enemy, dt: number) {
  const B = w.boss;
  const pt = B.dyingT;
  B.dyingT += dt;
  B.beam = 0;
  e.pos.y -= 2.2 * dt;
  e.pos.x += Math.sin(B.dyingT * 31) * 6 * dt;
  e.spin += dt * (0.9 + B.dyingT * 0.8);
  e.hitFlash = 0.05;
  if (Math.floor(B.dyingT / 0.2) !== Math.floor(pt / 0.2)) {
    w.events.push({
      kind: "bossBoom",
      x: e.pos.x + rnds(w) * 18, y: e.pos.y + rnds(w) * 14, z: e.pos.z - 6 + rnds(w) * 6,
      a: 1 + rnd(w) * 1.6,
    });
  }
  if (B.dyingT >= 3.4) {
    e.alive = false;
    B.phase = 5;
    w.stats.kills++;
    const pts = 20000 * Math.max(1, w.stats.mult);
    w.stats.score += pts;
    w.hitstop = 0.14;
    w.slowmo = 2.6;
    w.events.push({ kind: "bossDie", x: e.pos.x, y: e.pos.y, z: e.pos.z, a: pts });
    w.events.push({ kind: "score", x: e.pos.x, y: e.pos.y, z: e.pos.z, a: pts, b: w.stats.mult });
  }
}

function pod(w: World, e: Enemy, dt: number, T: Tuning) {
  const core = findEnemy(w, e.parent);
  if (!core || !core.alive) { e.alive = false; return; }
  const a = core.spin + e.slot * (Math.PI / 2);
  e.pos.x = core.pos.x + Math.cos(a) * BOSS_RING_R;
  e.pos.y = core.pos.y + Math.sin(a) * BOSS_RING_R * BOSS_RING_SQUASH;
  e.pos.z = core.pos.z - 3;
  e.spin = a;
  if (core.state !== S_BOSS || !w.player.alive) return;
  e.fireCd -= dt;
  if (e.fireCd <= 0) {
    fireAimed(w, e, T, 0.02, 0);
    e.burst++;
    if (e.burst >= 2) { e.burst = 0; e.fireCd = rndRange(w, 1.7, 2.6); }
    else e.fireCd = 0.16;
  }
}
