// director.ts — walks the mission script (src/mission.ts) and turns each line
// into enemies, fields, radio chatter, gates and the boss. Also owns the
// slipgate jump and the hazard fields that spawn by distance flown.
import type { World, Enemy } from "../world.ts";
import { rnd, rnds, rndRange } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { SCRIPTS, type Step, type Formation } from "../mission.ts";
import { makeEnemy, setAsteroidSize } from "./combat.ts";
import { S_ENTER, S_CORK, S_DRIFT, spawnBoss, comeAround } from "./enemies.ts";

const SPAWN_Z = 380;
const GATE_START_Z = 760;

export function updateDirector(w: World, dt: number, T: Tuning) {
  const d = w.director;

  // ── scheduled spawns ──
  if (d.pending.length) {
    let n = 0;
    for (const p of d.pending) {
      if (p.at <= w.time) w.enemies.push(p.e);
      else d.pending[n++] = p;
    }
    d.pending.length = n;
  }

  // ── hazard fields, by distance flown ──
  const moved = w.speed * dt;
  if (d.warpT < 0 && d.gateZ <= 0) {
    if (d.astSpacing > 0) {
      d.astAcc += moved;
      while (d.astAcc >= d.astSpacing) { d.astAcc -= d.astSpacing; spawnAsteroid(w, T); }
    }
    if (d.mineSpacing > 0) {
      d.mineAcc += moved;
      while (d.mineAcc >= d.mineSpacing) { d.mineAcc -= d.mineSpacing; spawnMineCluster(w, T); }
    }
  }

  // ── slipgate approach + jump ──
  if (d.gateZ > 0) {
    d.gateZ -= moved;
    if (d.gateZ <= 0) {
      d.gateZ = 0;
      d.warpT = 0;
      // nothing follows you through
      w.enemies.length = 0; w.bolts.length = 0; w.pickups.length = 0; d.pending.length = 0;
      w.lock.locks.length = 0;
      w.events.push({ kind: "warpStart" });
    }
  }
  if (d.warpT >= 0) {
    const before = d.warpT;
    d.warpT += dt;
    const mid = T.warpDuration * 0.5;
    if (before < mid && d.warpT >= mid) w.events.push({ kind: "warpMid", a: d.sector + 1 });
    if (d.warpT >= T.warpDuration) {
      d.warpT = -1;
      w.events.push({ kind: "warpEnd" });
    }
  }

  // ── after the boss ──
  if (w.boss.phase === 5 && w.mode === "playing") {
    d.endT += dt;
    if (d.endT > 5.5) {
      w.mode = "victory";
      w.events.push({ kind: "victory" });
    }
  }

  if (w.mode !== "playing" && w.mode !== "attract") return;

  // ── script ──
  const script = SCRIPTS[d.script];
  for (let guard = 0; guard < 32; guard++) {
    const s = script[d.step];
    if (!s) return;
    if (!runStep(w, s, dt, T)) return;
    d.step++;
    d.started = false;
  }
}

/** Returns true when the step is finished and the script may advance. */
function runStep(w: World, s: Step, dt: number, T: Tuning): boolean {
  const d = w.director;
  const first = !d.started;
  d.started = true;
  switch (s.op) {
    case "sector":
      d.sector = s.id;
      w.events.push({ kind: "sector", a: s.id });
      return true;
    case "say":
      w.events.push({ kind: "say", s: s.who, s2: s.text });
      return true;
    case "wait":
      if (first) d.wait = s.t;
      d.wait -= dt;
      return d.wait <= 0;
    case "clear": {
      if (first) d.wait = s.timeout;
      d.wait -= dt;
      if (d.wait <= 0) return true;
      if (d.pending.length) return false;
      for (const e of w.enemies) if (e.alive && e.wave) return false;
      return true;
    }
    case "field":
      if (s.ast !== undefined) d.astSpacing = s.ast;
      if (s.mine !== undefined) d.mineSpacing = s.mine;
      return true;
    case "wave":
      spawnWave(w, s.f, s.n ?? 5, s.y ?? 0, T);
      return true;
    case "rings":
      spawnRings(w, s.n, T);
      return true;
    case "gate":
      if (first) {
        d.gateZ = GATE_START_Z;
        d.astSpacing = 0; d.mineSpacing = 0;
        w.events.push({ kind: "gateSpawn", z: GATE_START_Z });
      }
      // finished once we've come out the far side
      return d.gateZ <= 0 && d.warpT < 0;
    case "boss":
      spawnBoss(w);
      return true;
    case "bossWait":
      return false; // the end of the script; victory is driven by the boss dying
    case "loop":
      d.step = -1;
      return true;
  }
}

// ── formations ──────────────────────────────────────────────────────────────
function later(w: World, delay: number, e: Enemy) {
  e.wave = true;
  if (delay <= 0) w.enemies.push(e);
  else w.director.pending.push({ at: w.time + delay, e });
}

function flyer(w: World, kind: "drone" | "interceptor" | "gunship", from: [number, number, number], ctrl: [number, number, number], hold: [number, number, number], enterDur: number, holdDur: number, exit: [number, number, number]): Enemy {
  const e = makeEnemy(w, kind, { x: from[0], y: from[1], z: from[2] });
  e.ctrl = { x: ctrl[0], y: ctrl[1], z: ctrl[2] };
  e.hold = { x: hold[0], y: hold[1], z: hold[2] };
  e.exit = { x: exit[0], y: exit[1], z: exit[2] };
  e.enterDur = enterDur; e.holdDur = holdDur;
  e.state = S_ENTER;
  return e;
}

function spawnWave(w: World, f: Formation, n: number, y: number, T: Tuning) {
  const W = T.boxHalfWidth, H = T.boxHalfHeight;
  switch (f) {
    case "sweepL":
    case "sweepR": {
      // a line astern that swoops across the whole view and out the other side
      const s = f === "sweepL" ? -1 : 1;
      for (let i = 0; i < n; i++) {
        const e = flyer(w, "drone", [s * 95, y + 16, 240], [s * 5, y - 10, 74], [-s * 78, y + 6, 30], 4.4, 0, [0, 0, 0]);
        e.phase = i;
        later(w, i * 0.3, e);
      }
      break;
    }
    case "vee": {
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        const e = flyer(w, "drone", [k * 6, 46, 400], [k * 14, 30, 200], [k * 8.5, 5 - Math.abs(k) * 3.2 + y, 76 + Math.abs(k) * 6], 2.8, 7.5,
          [k === 0 ? 14 : Math.sign(k) * 30, 10, -120]);
        later(w, Math.abs(k) * 0.16, e);
      }
      break;
    }
    case "wall": {
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        const top = i % 2 === 0;
        const e = flyer(w, "drone", [k * 8, top ? 60 : -50, 260], [k * 9, top ? 30 : -26, 150], [k * (W * 1.6 / n), (top ? 4 : -4) + y, 82], 2.4, 8.5,
          [k * 5, top ? 30 : -30, -100]);
        later(w, i * 0.12, e);
      }
      break;
    }
    case "pincer": {
      for (let i = 0; i < n; i++) {
        const s = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        const e = flyer(w, "drone", [s * 110, 30 - row * 8, 220], [s * 60, 20, 120], [s * (8 + row * 5.5), H * 0.6 - row * 6.5, 72 + row * 6], 2.6, 8,
          [-s * 34, -6, -115]);
        later(w, row * 0.22, e);
      }
      break;
    }
    case "cork": {
      const cx = rnds(w) * 6, cy = rnds(w) * 3;
      for (let i = 0; i < n; i++) {
        const e = makeEnemy(w, "drone", { x: cx, y: cy, z: SPAWN_Z });
        e.state = S_CORK;
        e.hold = { x: cx, y: cy, z: 0 };
        e.from.x = 15;
        e.exit = { x: 0, y: 0, z: -62 };
        e.spin = i * 0.75;
        later(w, i * 0.36, e);
      }
      break;
    }
    case "behind": {
      for (let i = 0; i < n; i++) {
        const e = makeEnemy(w, "interceptor", { x: 0, y: 0, z: -30 });
        comeAround(w, e, T);
        e.loops = 1;
        later(w, i * 0.7, e);
      }
      break;
    }
    case "escort": {
      for (let i = 0; i < n; i++) {
        const s = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        const e = flyer(w, "drone", [s * 30, 50, 420], [s * 26, 24, 240], [s * (13 + row * 7), 9 - row * 13, 84], 3.4, 11,
          [s * 26, 14, -110]);
        later(w, 0.4 + row * 0.25, e);
      }
      break;
    }
    case "gunship": {
      const e = flyer(w, "gunship", [0, 30, 470], [0, 14, 300], [0, 3 + y, 94], 4.5, 20, [0, 46, 30]);
      later(w, 0, e);
      break;
    }
    case "gunships": {
      for (const s of [-1, 1]) {
        const e = flyer(w, "gunship", [s * 60, 30, 470], [s * 30, 14, 300], [s * 16, 2 - s * 3, 98], 4.8, 22, [s * 30, 40, 30]);
        later(w, s < 0 ? 0 : 0.8, e);
      }
      break;
    }
  }
}

// ── hazards ─────────────────────────────────────────────────────────────────
function spawnAsteroid(w: World, T: Tuning) {
  const x = rnds(w) * (T.boxHalfWidth + 12);
  const y = rnds(w) * (T.boxHalfHeight + 9);
  const e = makeEnemy(w, "asteroid", { x, y, z: SPAWN_Z + rnd(w) * 20 });
  const r = rnd(w);
  e.size = r < 0.55 ? 1 : r < 0.88 ? 2 : 3;
  setAsteroidSize(e);
  e.state = S_DRIFT;
  e.exit = { x: rnds(w) * 2.2, y: rnds(w) * 1.6, z: rnds(w) * 4 };
  w.enemies.push(e);
}

function spawnMineCluster(w: World, T: Tuning) {
  const cx = rnds(w) * (T.boxHalfWidth - 4);
  const cy = rnds(w) * (T.boxHalfHeight - 3);
  const n = 4 + Math.floor(rnd(w) * 4);
  for (let i = 0; i < n; i++) {
    const a = rnd(w) * 6.283, r = 3 + rnd(w) * 9;
    const e = makeEnemy(w, "mine", {
      x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.7, z: SPAWN_Z + rnds(w) * 9,
    });
    e.state = S_DRIFT;
    e.exit = { x: 0, y: 0, z: 0 };
    w.enemies.push(e);
  }
}

function spawnRings(w: World, n: number, T: Tuning) {
  const d = w.director;
  d.ringRun++;
  d.ringHits = 0;
  d.ringTotal = n;
  const ph = rnd(w) * 6.283;
  for (let i = 0; i < n; i++) {
    const x = Math.sin(ph + i * 0.95) * (T.boxHalfWidth - 8);
    const y = Math.cos(ph * 1.3 + i * 0.7) * (T.boxHalfHeight - 5);
    w.pickups.push({
      id: w.nextId++, kind: "ring",
      pos: { x, y, z: SPAWN_Z + i * 78 }, prev: { x, y, z: SPAWN_Z + i * 78 },
      vel: { x: 0, y: 0, z: 0 }, life: 60, chain: i,
    });
  }
}
