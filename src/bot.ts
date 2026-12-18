// ─────────────────────────────────────────────────────────────────────────────
// bot.ts — an autopilot that produces the same Input snapshot a human does.
// It flies the title-screen demo, and it is the test pilot for the headless
// balance run (scripts/sim-test.ts). It only reads the world; it cannot cheat.
// ─────────────────────────────────────────────────────────────────────────────
import type { World, Enemy } from "./world.ts";
import { findEnemy } from "./world.ts";
import type { Input } from "./input.ts";
import { neutralInput } from "./input.ts";
import type { Tuning } from "./tuning.ts";

export interface BotState {
  targetId: number;
  retarget: number;
  rollCd: number;
  wanderT: number;
  artyHold: boolean;
  rocketHold: boolean;
}

export function makeBot(): BotState {
  return { targetId: 0, retarget: 0, rollCd: 0, wanderT: 0, artyHold: false, rocketHold: false };
}

/** skill 0..1: how sharp the reactions are (the demo pilot is deliberately human). */
export function botInput(w: World, b: BotState, dt: number, T: Tuning, skill = 0.8): Input {
  const out = neutralInput();
  const ship = w.ship;
  if (!w.player.alive) return out;
  b.retarget -= dt; b.rollCd -= dt; b.wanderT += dt;

  // ── pick something to shoot ──
  let tgt: Enemy | undefined = findEnemy(w, b.targetId);
  if (!tgt || !tgt.alive || tgt.pos.z < 22 || tgt.shielded || b.retarget <= 0) {
    let best = 1e9;
    tgt = undefined;
    for (const e of w.enemies) {
      if (!e.alive || e.shielded || e.pos.z < 28 || e.pos.z > 270) continue;
      if (e.kind === "asteroid" && (e.pos.z > 120 || Math.hypot(e.pos.x - ship.pos.x, e.pos.y - ship.pos.y) > 9)) continue;
      if (e.kind === "mine" && e.pos.z < 60) continue;
      if (Math.abs(e.pos.x) > T.boxHalfWidth + 12 || Math.abs(e.pos.y) > T.boxHalfHeight + 10) continue;
      const lateral = Math.hypot(e.pos.x - ship.pos.x, e.pos.y - ship.pos.y);
      let cost = lateral * 1.6 + e.pos.z * 0.25;
      if (e.kind === "missile") cost -= 60;
      if (e.kind === "bossPod") cost -= 20;
      if (e.id === b.targetId) cost -= 12;
      if (cost < best) { best = cost; tgt = e; }
    }
    b.targetId = tgt ? tgt.id : 0;
    b.retarget = 0.5;
  }

  // ── where do we want the ship? under the target, or wandering ──
  let wantX = Math.sin(b.wanderT * 0.5) * 10, wantY = Math.sin(b.wanderT * 0.37) * 5;
  if (tgt) {
    // the nose swings with the stick, so sit a little off-axis and aim in
    wantX = tgt.pos.x * 0.92; wantY = tgt.pos.y * 0.92;
  }
  // nearest uncollected ring wins while a ring run is on
  let ringZ = 1e9;
  for (const p of w.pickups) {
    if (p.kind === "ring" && p.pos.z > 2 && p.pos.z < 150 && p.pos.z < ringZ) {
      ringZ = p.pos.z; wantX = p.pos.x; wantY = p.pos.y;
    } else if (p.kind !== "ring" && p.pos.z < 60 && !tgt) { wantX = p.pos.x; wantY = p.pos.y; }
  }
  wantX = clamp(wantX, -T.boxHalfWidth + 1, T.boxHalfWidth - 1);
  wantY = clamp(wantY, -T.boxHalfHeight + 1, T.boxHalfHeight - 1);

  // ── threats: push away from anything about to arrive where we are ──
  let ax = 0, ay = 0, danger = 0;
  const look = 0.55 + skill * 0.5; // seconds of foresight
  for (const bo of w.bolts) {
    if (bo.vel.z >= 0) continue;
    const t = -bo.pos.z / bo.vel.z;
    if (t < 0 || t > look) continue;
    const px = bo.pos.x + bo.vel.x * t - (ship.pos.x + ship.vel.x * t * 0.5);
    const py = bo.pos.y + bo.vel.y * t - (ship.pos.y + ship.vel.y * t * 0.5);
    const d = Math.hypot(px, py);
    if (d < 6.5) {
      const k = (1 - d / 6.5) * (1 - t / look + 0.3);
      ax -= (px / (d || 1)) * k * 2.2; ay -= (py / (d || 1)) * k * 2.2;
      if (d < 3.2 && t < 0.22) danger = Math.max(danger, 1);
    }
  }
  for (const e of w.enemies) {
    if (!e.alive || e.pos.z > 75 || e.pos.z < -4) continue;
    const vz = e.vel.z < -5 ? e.vel.z : -w.speed;
    const t = -e.pos.z / vz;
    if (t > look * 1.5) continue;
    const px = e.pos.x + e.vel.x * t - ship.pos.x, py = e.pos.y + e.vel.y * t - ship.pos.y;
    const d = Math.hypot(px, py);
    const r = e.radius + (e.kind === "mine" ? T.mineBlastRadius * 0.8 : 4.5);
    if (d < r) {
      const k = (1 - d / r) * 3.2;
      ax -= (px / (d || 1)) * k; ay -= (py / (d || 1)) * k;
      if (e.kind === "missile" && t < 0.25) danger = 1;
    }
  }
  if (w.boss.beam > 0) {
    const px = w.boss.beamX - ship.pos.x, py = w.boss.beamY - ship.pos.y;
    const d = Math.hypot(px, py);
    if (d < 9) {
      // run along whichever axis has more room
      const sx = px === 0 ? 1 : -Math.sign(px), sy = py === 0 ? 1 : -Math.sign(py);
      const roomX = T.boxHalfWidth - Math.abs(ship.pos.x + sx * 8);
      ax += (roomX > 2 ? sx : -sx) * 3; ay += sy * 1.2;
    }
  }

  // ── steer ──
  let mx = clamp((wantX - ship.pos.x) / 5, -1, 1) + ax * skill;
  let my = clamp((wantY - ship.pos.y) / 4, -1, 1) + ay * skill;
  mx = clamp(mx, -1, 1); my = clamp(my, -1, 1);
  out.moveX = mx;
  out.moveY = -my;

  // ── roll out of trouble ──
  if (danger > 0 && b.rollCd <= 0 && !ship.rolling && skill > 0.3) {
    if ((ship.pos.x > 0 ? -1 : 1) < 0) out.rollLeft = true; else out.rollRight = true;
    b.rollCd = 1.1 - skill * 0.5;
  }

  // ── shoot ──
  const wp = w.weapons;
  if (tgt && w.lock.aimId !== 0 && !wp.overheated && wp.heat < 0.86) out.gatlingHeld = true;
  // not while resting the gun: let it breathe below ~35% once it gets hot
  if (wp.heat > 0.86) b.artyHold = true;
  if (b.artyHold) { out.gatlingHeld = false; if (wp.heat < 0.3) b.artyHold = false; }

  if (tgt && wp.artilleryReload <= 0 && w.lock.aimId !== 0) {
    const a = findEnemy(w, w.lock.aimId);
    if (a && a.pos.z > 55 && (a.kind !== "asteroid" && a.kind !== "drone" || crowd(w, a) >= 2)) out.artilleryPressed = true;
  }
  let locked = 0;
  for (const l of w.lock.locks) if (l.locked) locked++;
  if (locked > 0 && (locked >= Math.min(2, wp.rockets) || wp.rockets === T.rocketMax)) {
    out.rocketPressed = !b.rocketHold;
    b.rocketHold = true;
  } else b.rocketHold = false;

  // a little throttle play so the demo shows it off
  if (w.mode === "attract") {
    const c = Math.sin(b.wanderT * 0.31);
    if (c > 0.72 && w.player.energy > 0.3) out.boost = 1;
  } else if (ringZ < 1e8 && w.player.energy > 0.5) out.boost = 1;

  return out;
}

function crowd(w: World, a: Enemy): number {
  let n = 0;
  for (const e of w.enemies) {
    if (!e.alive || e === a) continue;
    if (Math.hypot(e.pos.x - a.pos.x, e.pos.y - a.pos.y, e.pos.z - a.pos.z) < 20) n++;
  }
  return n;
}

function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }
