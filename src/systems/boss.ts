// boss.ts — THE WARDEN: a crystalline lattice guarding the end of the Glasswake.
//
//   phase 0  arrival     rises out of the haze, untouchable
//   phase 1  lattice     four orbiting nodes shield the core; nodes snipe, core fires rings
//   phase 2  exposed     nodes gone — core opens up: spirals, sweeping beams, needle bursts
//   phase 3  fracture    below ~45% the core panics: faster everything, calls lancers
//   phase 4  collapse    chain of detonations in slow-mo
//   phase 5  dead        mission flips to victory
import type { World, Boss, Enemy } from "../world.ts";
import { rand, randRange } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { spawnEnemy, aimed, shoot } from "./enemies.ts";
import { damagePlayer } from "./combat.ts";

const NODE_COUNT = 4;

export function spawnBoss(w: World, T: Tuning) {
  const z0 = 430;
  const core = spawnEnemy(w, T, "bossCore", "boss", { x: 0, y: 3, z: z0 });
  core.invuln = true;
  const nodeIds: number[] = [];
  for (let i = 0; i < NODE_COUNT; i++) {
    const n = spawnEnemy(w, T, "bossNode", "boss", { x: 0, y: 3, z: z0 });
    n.invuln = true;
    n.phase = (i / NODE_COUNT) * Math.PI * 2;
    nodeIds.push(n.id);
  }
  const b: Boss = {
    phase: 0, t: 0, phaseT: 0,
    x: 0, y: 3, z: z0, prevX: 0, prevY: 3, prevZ: z0,
    coreId: core.id, nodeIds, spin: 0, attackT: 3, attackIdx: 0, spiral: 0,
    beam: { state: 0, t: 0, dur: 0, vertical: false, from: 0, to: 0, fixed: 0, ex: 0, ey: 0 },
  };
  w.boss = b;
  w.events.push({ kind: "bossAppear" });
}

export function updateBoss(w: World, dt: number, T: Tuning) {
  const b = w.boss;
  if (!b) return;
  b.prevX = b.x; b.prevY = b.y; b.prevZ = b.z;
  b.t += dt;
  b.phaseT += dt;

  const core = w.enemies.find((e) => e.id === b.coreId);
  const nodes = b.nodeIds
    .map((id) => w.enemies.find((e) => e.id === id))
    .filter((e): e is Enemy => !!e && e.alive);

  // ── movement ──
  const sway = b.phase >= 2 ? 17 : 11;
  const tz = T.bossHoldZ + (b.phase >= 3 ? Math.sin(b.t * 0.9) * 18 : 0);
  if (b.phase === 0) {
    b.z += (T.bossHoldZ - b.z) * (1 - Math.exp(-0.9 * dt));
    b.y = 3 + (1 - Math.min(1, b.phaseT / 4)) * -24;
  } else if (b.phase < 4) {
    b.z += (tz - b.z) * (1 - Math.exp(-1.2 * dt));
    b.x += (Math.sin(b.t * 0.43) * sway - b.x) * (1 - Math.exp(-2 * dt));
    b.y += (3 + Math.sin(b.t * 0.71) * 5 - b.y) * (1 - Math.exp(-2 * dt));
  } else {
    // collapsing: sink and shudder
    b.y -= 4 * dt;
    b.x += Math.sin(b.t * 40) * 0.08;
  }
  const spinRate = b.phase >= 3 ? 1.5 : b.phase === 2 ? 1.0 : 0.6;
  b.spin += spinRate * dt;

  if (core) {
    core.pos.x = b.x; core.pos.y = b.y; core.pos.z = b.z;
  }
  const R = b.phase === 0 ? 15 + (1 - Math.min(1, b.phaseT / 4)) * 20 : 15;
  for (const n of nodes) {
    const a = b.spin + n.phase;
    n.pos.x = b.x + Math.cos(a) * R;
    n.pos.y = b.y + Math.sin(a) * R * 0.72;
    n.pos.z = b.z + Math.sin(a) * 5 - 4;
  }

  // ── phase transitions ──
  if (b.phase === 0 && b.phaseT > 4.4) {
    setPhase(w, b, 1);
    for (const n of nodes) n.invuln = false;
    w.events.push({ kind: "comms", who: "LANTERN", text: "Its core is shielded by those orbiting nodes. Break the lattice first." });
  }
  if (b.phase === 1 && nodes.length === 0) {
    setPhase(w, b, 2);
    if (core) core.invuln = false;
    w.events.push({ kind: "comms", who: "VESS", text: "Lattice is down! The core's open — hit it with everything!" });
    b.attackT = 1.2;
  }
  if (b.phase === 2 && core && core.hp < core.maxHp * 0.45) {
    setPhase(w, b, 3);
    w.events.push({ kind: "comms", who: "LANTERN", text: "It's fracturing — and it's calling for help. Watch your six." });
    for (let i = 0; i < 3; i++) {
      spawnEnemy(w, T, "lancer", "lancer", { x: (i - 1) * 16, y: 8 - i * 3, z: -40 - i * 8, holdZ: 70 + i * 12 });
    }
    w.events.push({ kind: "warning", text: "CONTACTS — SIX O'CLOCK" });
  }
  if (b.phase >= 1 && b.phase <= 3 && (!core || !core.alive)) {
    setPhase(w, b, 4);
    w.slowmo = 2.4;
    w.bullets.length = 0;
    b.beam.state = 0;
    // anything still alive goes down with the Warden
    for (const e of w.enemies) if (e.alive && e.id !== b.coreId) { e.alive = false; w.events.push({ kind: "kill", x: e.pos.x, y: e.pos.y, z: e.pos.z, n: 0, s: e.radius, tag: e.kind }); }
  }
  if (b.phase === 4) {
    b.attackT -= dt;
    if (b.attackT <= 0) {
      b.attackT = randRange(w, 0.08, 0.22);
      w.events.push({
        kind: "bossBlast",
        x: b.x + randRange(w, -12, 12), y: b.y + randRange(w, -9, 9), z: b.z + randRange(w, -6, 6), s: randRange(w, 4, 9),
      });
    }
    if (b.phaseT > 3.0) {
      setPhase(w, b, 5);
      w.events.push({ kind: "bossDeath", x: b.x, y: b.y, z: b.z, s: 40 });
      w.mode = "victory";
      w.modeT = 0;
      w.success = true;
    }
    return;
  }
  if (b.phase === 5) return;

  // ── attacks ──
  if (w.mode !== "playing" || !w.ship.alive || b.phase === 0) return;
  updateBeam(w, b, dt, T);
  b.attackT -= dt * (b.phase === 3 ? 1.45 : 1);
  if (b.attackT > 0) return;

  if (b.phase === 1) {
    // rotate through living nodes: each snipes, every 4th volley the core rings
    const i = b.attackIdx++ % 4;
    if (i === 3) { ring(w, b, 14, 23); b.attackT = 1.8; }
    else {
      const n = nodes[b.attackIdx % Math.max(1, nodes.length)];
      if (n) { aimed(w, n, T, "orb", 1.1); aimed(w, n, T, "orb", 1.1, 3); aimed(w, n, T, "orb", 1.1, -3); }
      b.attackT = 1.05;
    }
    return;
  }

  // phase 2/3: rotate through a pattern table
  const pattern = b.attackIdx++ % 4;
  if (pattern === 0) { startBeam(w, b); b.attackT = 3.4; }
  else if (pattern === 1) { b.spiral = 2.2; b.attackT = 3.0; }
  else if (pattern === 2) { ring(w, b, 18, 24); ring(w, b, 18, 12, 0.5); b.attackT = 2.0; }
  else { for (let k = 0; k < 5; k++) aimed(w, { pos: { x: b.x, y: b.y, z: b.z } }, T, "needle", 1.25 + k * 0.12, (k - 2) * 2.5); b.attackT = 1.7; }
}

// spirals are emitted continuously while b.spiral > 0 (driven from updateBeam's tick)
function setPhase(w: World, b: Boss, p: number) {
  b.phase = p;
  b.phaseT = 0;
  w.events.push({ kind: "bossPhase", n: p });
}

function ring(w: World, b: Boss, n: number, spreadR: number, offset = 0) {
  for (let i = 0; i < n; i++) {
    const a = ((i + offset) / n) * Math.PI * 2 + b.t * 0.3;
    shoot(w, b, Math.cos(a) * spreadR, Math.sin(a) * spreadR * 0.75, -b.z, 62, "orb");
  }
}

function startBeam(w: World, b: Boss) {
  const bm = b.beam;
  bm.state = 1;
  bm.t = 0;
  bm.dur = 1.15; // telegraph
  bm.vertical = rand(w) < 0.5;
  const dir = rand(w) < 0.5 ? 1 : -1;
  if (bm.vertical) {
    // vertical: the endpoint sweeps top-to-bottom through your current X → sidestep it.
    bm.fixed = w.ship.pos.x;
    bm.from = 20 * dir; bm.to = -20 * dir;
  } else {
    // horizontal: endpoint sweeps across X at your current Y → climb or dive out of it.
    bm.fixed = w.ship.pos.y;
    bm.from = 34 * dir; bm.to = -34 * dir;
  }
  resolveBeam(bm, 0);
  w.events.push({ kind: "beamCharge", x: b.x, y: b.y, z: b.z });
  w.events.push({ kind: "warning", text: bm.vertical ? "BEAM — SIDESTEP" : "BEAM — CLIMB OR DIVE" });
}

function resolveBeam(bm: Boss["beam"], k: number) {
  const v = bm.from + (bm.to - bm.from) * k;
  if (bm.vertical) { bm.ex = bm.fixed; bm.ey = v; }
  else { bm.ex = v; bm.ey = bm.fixed; }
}

function updateBeam(w: World, b: Boss, dt: number, T: Tuning) {
  // spiral stream
  if (b.spiral > 0) {
    b.spiral -= dt;
    const before = Math.floor((b.spiral + dt) / 0.075);
    const after = Math.floor(b.spiral / 0.075);
    if (before !== after) {
      const a = b.t * 3.1;
      for (let arm = 0; arm < 3; arm++) {
        const aa = a + (arm / 3) * Math.PI * 2;
        shoot(w, b, Math.cos(aa) * 26, Math.sin(aa) * 18, -b.z, 58, "orb");
      }
    }
  }

  const bm = b.beam;
  if (bm.state === 0) return;
  bm.t += dt;
  if (bm.state === 1) {
    resolveBeam(bm, 0);
    if (bm.t >= bm.dur) { bm.state = 2; bm.t = 0; bm.dur = 1.6; w.events.push({ kind: "beamFire", x: b.x, y: b.y, z: b.z }); }
    return;
  }
  const k = Math.min(1, bm.t / bm.dur);
  resolveBeam(bm, k * k * (3 - 2 * k));
  // collision: distance from the ship to the segment core -> endpoint (at z = -10)
  const ax = b.x, ay = b.y, az = b.z;
  const bx = bm.ex, by = bm.ey, bz = -10;
  const px = w.ship.pos.x, py = w.ship.pos.y, pz = 0;
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const t = clamp(((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / (abx * abx + aby * aby + abz * abz), 0, 1);
  const cx = ax + abx * t - px, cy = ay + aby * t - py, cz = az + abz * t - pz;
  if (Math.hypot(cx, cy, cz) < 2.8) damagePlayer(w, T, T.beamDamage, { x: bm.ex, y: bm.ey, z: 0 });
  if (bm.t >= bm.dur) bm.state = 0;
}

function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }
