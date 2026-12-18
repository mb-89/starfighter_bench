// script.ts — SORTIE 01: "GLASSWAKE". A distance-keyed timeline, like a rail
// shooter level script. Boosting gets you through it faster; braking buys time.
// Each cue fires once when w.missionDist passes its `d`.
import type { World } from "../world.ts";
import { rand, randRange } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { spawnEnemy, spawnObstacle } from "./enemies.ts";
import { spawnBoss } from "./boss.ts";

type Cue = { d: number; run: (w: World, T: Tuning) => void };

const say = (who: string, text: string) => (w: World) => { w.events.push({ kind: "comms", who, text }); };
const sector = (n: number, text: string) => (w: World) => { w.sector = n; w.events.push({ kind: "sector", n, text }); };

// ── formations ───────────────────────────────────────────────────────────────
function vee(x: number, y: number, n = 5) {
  return (w: World, T: Tuning) => {
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2;
      spawnEnemy(w, T, "drone", "weave", { x: x + k * 7, y: y + Math.abs(k) * 3, z: 270 + Math.abs(k) * 14, amp: 3, phase: 0 });
    }
  };
}
function line(y: number, n = 6, gap = 8) {
  return (w: World, T: Tuning) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * gap;
      spawnEnemy(w, T, "drone", "weave", { x, y, z: 280, amp: 5, phase: i * 0.6 });
    }
  };
}
function snake(side: number, y: number, n = 7) {
  return (w: World, T: Tuning) => {
    for (let i = 0; i < n; i++) {
      spawnEnemy(w, T, "drone", "snake", { x: side * 10, y, z: 270 + i * 11, amp: 20, phase: -i * 0.42 });
    }
  };
}
function swoop(side: number, y: number, n = 4) {
  return (w: World, T: Tuning) => {
    for (let i = 0; i < n; i++) {
      const e = spawnEnemy(w, T, "drone", "swoop", { y: y + i * 2.5, z: 180 + i * 16, side });
      e.t = -i * 0.28; // stagger the entry so they peel in one after another
    }
  };
}
function gunship(x: number, y: number, holdZ = 105) {
  return (w: World, T: Tuning) => { spawnEnemy(w, T, "gunship", "hover", { x, y, z: 330, holdZ }); };
}
function lancers(n: number) {
  return (w: World, T: Tuning) => {
    w.events.push({ kind: "warning", text: "CONTACTS — SIX O'CLOCK" });
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 13;
      spawnEnemy(w, T, "lancer", "lancer", { x, y: 6 + (i % 2) * 6, z: -45 - i * 10, holdZ: 75 + i * 9 });
    }
  };
}
function mines(n: number, spreadX = 22, spreadY = 12) {
  return (w: World, T: Tuning) => {
    for (let i = 0; i < n; i++) {
      spawnEnemy(w, T, "mine", "mine", {
        x: randRange(w, -spreadX, spreadX), y: randRange(w, -spreadY, spreadY), z: 260 + i * 22,
      });
    }
  };
}
// ── terrain hazards ──
function spire(x: number, top: number, r = 3.2, z = 320) {
  return (w: World) => { spawnObstacle(w, { kind: "spire", x, top, r, z }); };
}
function gate(gapX: number, gapW = 14, z = 320) {
  // two tall spires with a gap you thread
  return (w: World) => {
    spawnObstacle(w, { kind: "spire", x: gapX - gapW / 2 - 4, top: 40, r: 4, z });
    spawnObstacle(w, { kind: "spire", x: gapX + gapW / 2 + 4, top: 40, r: 4, z });
  };
}
function beam(y: number, x = 0, half = 40, z = 320) {
  return (w: World) => { spawnObstacle(w, { kind: "beam", x, y, half, r: 1.8, z }); };
}
function forest(n: number, from: number) {
  // scattered spires both sides of the lane — scenery that bites if you drift wide
  return (w: World) => {
    for (let i = 0; i < n; i++) {
      const side = rand(w) < 0.5 ? -1 : 1;
      spawnObstacle(w, { kind: "spire", x: side * randRange(w, 16, 40), top: randRange(w, -6, 30), r: randRange(w, 2.5, 4.5), z: from + i * 38 });
    }
  };
}

const at = (d: number, ...fns: Array<(w: World, T: Tuning) => void>): Cue => ({ d, run: (w, T) => fns.forEach((f) => f(w, T)) });

export const SCRIPT: Cue[] = [
  // ── SECTOR 1: the open ice ──────────────────────────────────────────────
  at(0, sector(1, "GLASSWAKE SEA"),
    say("LANTERN", "Halcyon One, you're clear of the carrier. Shard swarm inbound low over the ice.")),
  at(420, say("VESS", "Covering your left, lead. Let's make this quick.")),
  at(760, say("LANTERN", "Reminder: gatling on {gatling}, artillery on {artillery}, rockets on {rocket} once a target locks.")),
  at(520, vee(0, 2)),
  at(1050, line(9)),
  at(1500, snake(-1, -3)),
  at(1950, snake(1, 6)),
  at(2350, say("LANTERN", "Mines on the ice line. Pop them early — they chain-detonate."), mines(9)),
  at(2900, swoop(-1, 4), swoop(1, -4)),
  at(3350, say("VESS", "Heavy contact! Gunship — hit it with artillery, then lock rockets."), gunship(0, 4)),
  at(3600, vee(-10, -6, 3), vee(10, 8, 3)),
  at(4300, line(-6, 5, 10), snake(-1, 9, 5)),
  at(4800, gunship(-14, -2, 115), gunship(14, 8, 100)),
  at(5200, swoop(1, 0, 5)),

  // ── SECTOR 2: the spire narrows ─────────────────────────────────────────
  at(5700, sector(2, "SPIRE NARROWS"),
    say("LANTERN", "Entering the narrows. Crystal spires — keep your wings clear."), forest(8, 340)),
  at(6050, gate(-8), forest(6, 380)),
  at(6300, spire(10, 2), spire(-12, 30)),
  at(6500, gate(10)),
  at(6650, lancers(3), say("VESS", "They shoot straight — barrel roll with {rollLeft} / {rollRight} and you'll bat it right back.")),
  at(6800, beam(4), forest(6, 360)),
  at(7100, beam(-6, -12, 18), beam(9, 14, 16), snake(1, 0, 6)),
  at(7450, gate(0, 12), mines(5, 12, 8)),
  at(7700, spire(-6, 0), spire(8, 30), forest(6, 380)),
  at(7900, gunship(0, 8, 120)),
  at(8150, beam(-2), say("VESS", "Low bar! Over or under — your call.")),
  at(8350, gate(-12, 12), forest(5, 380)),
  at(8600, lancers(4)),
  at(8850, beam(10, 0, 40), beam(-10, 0, 40)),
  at(9150, gate(6, 13), swoop(-1, 5, 5)),
  at(9500, forest(10, 340), vee(0, 0, 5)),

  // ── SECTOR 3: the Warden ────────────────────────────────────────────────
  at(10100, sector(3, "THE WARDEN"),
    say("LANTERN", "Massive signature dead ahead... That's no gunship. All wings — it's the Warden."),
    (w) => w.events.push({ kind: "warning", text: "WARNING — WARDEN APPROACHING" })),
  at(10500, (w, T) => spawnBoss(w, T)),
];

export function runScript(w: World, T: Tuning) {
  while (w.scriptIdx < SCRIPT.length && w.missionDist >= SCRIPT[w.scriptIdx].d) {
    SCRIPT[w.scriptIdx].run(w, T);
    w.scriptIdx += 1;
  }
}
