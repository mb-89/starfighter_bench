// ─────────────────────────────────────────────────────────────────────────────
// headless.ts — the text flight recorder (npm run sim).
//
// The sim is engine-free, so a whole sortie can be flown, read and compared
// without a browser. This file steps the real systems at the real 120 Hz with
// the autopilot (or nobody) at the stick and writes down what happened:
//   • a timeline of phases and notable events,
//   • a small ASCII view of the range every few seconds — a plan view of the
//     rail ahead beside a head-on view of the movement box,
//   • the debrief, with the grade taken apart.
// Over a range of seeds it prints one row per sortie instead: the balance table
// the numbers in tuning.ts were set with. tests/balance.test.ts flies the same
// recorder, so the table in a report and the test in the suite cannot disagree.
//
//   npm run sim -- --seed 7                  one sortie, in full
//   npm run sim -- --seeds 1..20             one summary row per seed
//   npm run sim -- --seed 7 --pilot idle     nobody at the stick
//   npm run sim -- --seed 7 --until 40       stop after 40 s
//   npm run sim -- --seed 7 --every 2        a view every 2 s (0 = none)
//   npm run sim -- --seeds 1..20 --set bossCoreHp=150 --set shieldMax=80
//
// It imports only world / tuning / systems: no DOM, no three.js, no audio.
// ─────────────────────────────────────────────────────────────────────────────
import { createWorld, type World, type GameEvent, type EnemyKind, type DamageSource } from "../src/world.ts";
import { TUNING, type Tuning } from "../src/tuning.ts";
import type { Input } from "../src/input.ts";
import { step } from "../src/systems/step.ts";
import { botInput, type BotMemory } from "../src/systems/bot.ts";
import { beginSortie, gradePoints } from "../src/systems/mission.ts";
import { laneAt } from "../src/systems/hazards.ts";
import { lanceCut, type LanceCut } from "../src/systems/boss.ts";

// The tool runs under vite-node; the project carries no Node typings, so the
// three things it needs from the runtime are spelled out here.
declare const process: { argv: string[]; env: Record<string, string | undefined>; exitCode?: number };

export const SIM_HZ = 120;
const DT = 1 / SIM_HZ;
/** A sortie that has not debriefed by now never will (endless mode, a broken script). */
const HARD_STOP = 400;

export type PilotName = "bot" | "idle";
type HitSource = Extract<GameEvent, { kind: "playerHit" }>["source"];
type HintId = Extract<GameEvent, { kind: "hint" }>["id"];

/** Everything the recorder knows about one flight. */
export interface FlightRecord {
  seed: number;
  pilot: PilotName;
  world: World; // as it stood when the recording stopped
  finished: boolean; // reached the debrief
  time: number; // sortie time at the debrief (or seconds flown, if it was cut short)
  rank: string;
  points: number; // the grade, 0–100
  score: number;
  accuracy: number; // gatling rounds on target, 0..1
  deaths: number;
  deathsBy: HitSource[];
  damage: number;
  hitsBy: Record<HitSource, number>;
  frigate: "destroyed" | "escaped" | "in play" | "not reached";
  fightTime: number; // seconds of fight when the frigate went (0 if it never came)
  kills: Record<EnemyKind, number>;
  killsBy: Record<DamageSource, number>;
  rounds: number;
  shells: number;
  bestShell: number; // most kills from a single shell
  rockets: number;
  deflects: number;
  nearMisses: number;
  overheats: number;
  bestCombo: number;
  hints: HintId[];
  boostSeconds: number;
  brakeSeconds: number;
  rolls: number;
  /** The timeline and the views, when asked for (see FlightOptions.report). */
  lines: string[];
}

export interface FlightOptions {
  pilot?: PilotName;
  /** Stop after this many seconds if the debrief has not come up. */
  until?: number;
  /** Write the timeline. */
  report?: boolean;
  /** Seconds between views of the range in the report (0 = none). */
  every?: number;
}

const IDLE: Input = {
  moveX: 0, moveY: 0, boost: 0, brake: 0, gatlingHeld: false,
  artilleryPressed: false, rocketPressed: false, rollLeft: false, rollRight: false,
};

// ── flying ──────────────────────────────────────────────────────────────────

/** Fly sortie `seed` under tuning `T` and write down what happened. */
export function flySortie(seed: number, T: Tuning, opts: FlightOptions = {}): FlightRecord {
  const pilot = opts.pilot ?? "bot";
  const until = Math.min(opts.until ?? HARD_STOP, HARD_STOP);
  const every = opts.every ?? 5;
  const w = createWorld(1);
  beginSortie(w, T, seed);
  const memory: BotMemory = {};
  const rec = blankRecord(seed, pilot, w);
  const tl = opts.report ? new Timeline(rec.lines) : null;
  let nextView = every > 0 ? every : Infinity;
  let shellKills = 0; // kills since the last shell burst
  let bossSeen = false;
  let lastFight = 0;

  while (w.time < until - 1e-9 && !debriefed(w)) {
    step(w, pilot === "bot" ? botInput(w, T, memory) : IDLE, DT, T);

    if (w.ship.thrust > 0.05) rec.boostSeconds += DT;
    if (w.ship.thrust < -0.05) rec.brakeSeconds += DT;
    if (w.boss) { bossSeen = true; lastFight = w.boss.fightT; }

    for (const ev of w.events) {
      switch (ev.kind) {
        case "kill":
          rec.kills[ev.enemy] += 1;
          rec.killsBy[ev.by] += 1;
          if (ev.by === "artillery") { shellKills += 1; rec.bestShell = Math.max(rec.bestShell, shellKills); }
          break;
        case "artyLaunch": shellKills = 0; break;
        case "playerHit": rec.hitsBy[ev.source] += 1; break;
        case "playerDeath": rec.deathsBy.push(lastHit(w.events)); break;
        case "nearMiss": rec.nearMisses += 1; break;
        case "overheat": rec.overheats += 1; break;
        case "hint": rec.hints.push(ev.id); break;
        case "rollStart": rec.rolls += 1; break;
        case "bossDeath": rec.frigate = "destroyed"; rec.fightTime = lastFight; break;
        case "bossEscape": rec.frigate = "escaped"; rec.fightTime = lastFight; break;
      }
      tl?.event(ev, w, T);
    }
    w.events.length = 0;
    tl?.flush(w.time);

    if (tl && w.time >= nextView - 1e-9 && !debriefed(w)) {
      tl.flush(Infinity);
      for (const line of rangeView(w, T)) rec.lines.push(line);
      nextView += every;
    }
  }
  tl?.flush(Infinity);

  const st = w.mission.stats;
  rec.finished = debriefed(w);
  rec.time = rec.finished ? st.time : w.time;
  rec.rank = w.mission.rank || "–";
  rec.points = rec.finished ? gradePoints(w, T) : 0;
  rec.score = w.score;
  rec.accuracy = st.shots > 0 ? st.shotsHit / st.shots : 0;
  rec.deaths = st.deaths;
  rec.damage = st.damageTaken;
  rec.rounds = st.shots;
  rec.shells = st.shells;
  rec.rockets = st.rocketsFired;
  rec.deflects = st.deflects;
  rec.bestCombo = st.bestCombo;
  if (rec.frigate === "not reached" && bossSeen) { rec.frigate = "in play"; rec.fightTime = lastFight; }
  if (opts.report) for (const line of debrief(rec, T)) rec.lines.push(line);
  return rec;
}

/** Asked through a function so the compiler does not pin mission.mode to what it was before the step. */
function debriefed(w: World): boolean {
  return w.mission.mode === "results";
}

function blankRecord(seed: number, pilot: PilotName, world: World): FlightRecord {
  return {
    seed, pilot, world, finished: false, time: 0, rank: "–", points: 0, score: 0, accuracy: 0,
    deaths: 0, deathsBy: [], damage: 0,
    hitsBy: { bolt: 0, ram: 0, asteroid: 0, blast: 0, beam: 0 },
    frigate: "not reached", fightTime: 0,
    kills: { dart: 0, striker: 0, mine: 0, gunship: 0, turret: 0, core: 0, hull: 0 },
    killsBy: { gatling: 0, artillery: 0, rocket: 0, deflect: 0, blast: 0, ram: 0 },
    rounds: 0, shells: 0, bestShell: 0, rockets: 0, deflects: 0, nearMisses: 0, overheats: 0, bestCombo: 0,
    hints: [], boostSeconds: 0, brakeSeconds: 0, rolls: 0, lines: [],
  };
}

/** What landed the blow that is being reported right now: the latest playerHit in this tick's events. */
function lastHit(events: GameEvent[]): HitSource {
  let source: HitSource = "bolt";
  for (const ev of events) if (ev.kind === "playerHit") source = ev.source;
  return source;
}

// ── the timeline ────────────────────────────────────────────────────────────
// One line per thing worth knowing. Kills, deflected bolts and arrivals come in
// flurries, so they are gathered for a moment and written as one line.

const GATHER = 0.4; // seconds a flurry is collected before it is written down

interface Flurry { t: number; n: number; score: number; }

class Timeline {
  private kills = new Map<string, Flurry>();
  private arrivals = new Map<string, Flurry>();
  private deflects: Flurry | null = null;

  constructor(private out: string[]) {}

  private note(t: number, text: string) {
    this.out.push(`${t.toFixed(1).padStart(6)}  ${text}`);
  }

  /** Write down every flurry that started more than GATHER seconds before `now`. */
  flush(now: number) {
    for (const [key, f] of this.arrivals) {
      if (now - f.t < GATHER) continue;
      this.note(f.t, `contact   ${f.n} × ${key}`);
      this.arrivals.delete(key);
    }
    for (const [key, f] of this.kills) {
      if (now - f.t < GATHER) continue;
      const [enemy, by] = key.split("/");
      this.note(f.t, `kill      ${f.n} × ${enemy} (${by})  +${f.score}`);
      this.kills.delete(key);
    }
    if (this.deflects && now - this.deflects.t >= GATHER) {
      this.note(this.deflects.t, `deflect   ${this.deflects.n} bolt${this.deflects.n > 1 ? "s" : ""} batted back`);
      this.deflects = null;
    }
  }

  private gather(into: Map<string, Flurry>, key: string, t: number, score = 0) {
    const f = into.get(key);
    if (f) { f.n += 1; f.score += score; } else into.set(key, { t, n: 1, score });
  }

  event(ev: GameEvent, w: World, T: Tuning) {
    const t = w.time;
    switch (ev.kind) {
      case "phase":
        this.flush(Infinity);
        this.note(t, `══ ${ev.name} — ${ev.sub}`);
        break;
      case "hint": this.note(t, `hint      ${ev.id}`); break;
      case "enemySpawn": this.gather(this.arrivals, ev.enemy, t); break;
      case "kill": this.gather(this.kills, `${ev.enemy}/${ev.by}`, t, ev.score); break;
      case "deflect":
        if (this.deflects) this.deflects.n += 1; else this.deflects = { t, n: 1, score: 0 };
        break;
      case "artyLaunch": this.note(t, "artillery shell away"); break;
      case "rocketLaunch": this.note(t, `rocket    away (${w.weapons.rockets} left)`); break;
      case "overheat": this.note(t, "GATLING OVERHEATED — locked until cool"); break;
      case "gatlingReady": this.note(t, "gatling   cool again"); break;
      case "energyEmpty": this.note(t, "thrusters ran dry"); break;
      case "combo": if (ev.mult >= 3) this.note(t, `chain     ×${ev.mult}`); break;
      case "playerHit":
        this.note(t, `HIT       ${ev.source} −${ev.damage}  → shield ${Math.round(w.ship.shield)} / ${T.shieldMax}`);
        break;
      case "playerDeath": this.note(t, "DOWN      the ship is lost"); break;
      case "playerRespawn": this.note(t, "respawn"); break;
      case "bossWarning": this.note(t, "frigate   alarm"); break;
      case "bossArrive": this.note(t, "frigate   drops out of its jump"); break;
      case "bossPhase": this.note(t, `frigate   ${ev.state}`); break;
      case "bossCharge": this.note(t, `frigate   lance charging (${w.boss ? w.boss.sweep : "?"})`); break;
      case "bossBeam": this.note(t, "frigate   LANCE FIRING"); break;
      case "bossBeamEnd": this.note(t, "frigate   lance spent — venting"); break;
      case "bossDeath": this.note(t, "frigate   DESTROYED"); break;
      case "bossEscape": this.note(t, "frigate   pulls away, intact"); break;
      case "sortieComplete":
        this.flush(Infinity);
        this.note(t, `debrief   rank ${ev.rank}, score ${ev.score}`);
        break;
    }
  }
}

// ── the range, as text ──────────────────────────────────────────────────────
// Left: a plan view of the rail (x across, distance up; the ship is the A at the
// bottom). Right: the movement box seen from behind the ship, with whatever is
// about to reach it.

const PLAN = { halfX: 39, cols: 39, rows: 16, rowZ: 20 }; // 2 units per column, 20 per row
const BOX = { cols: 35, rows: 11, perCol: 1.5, perRow: 3, reach: 1.1 }; // reach: seconds ahead that show up in the box

export const LEGEND =
  "A ship   d dart   s striker   m mine   G gunship   T turret   C core (c = shuttered)   = frigate bow\n" +
  "o O rock   * bolt   @ orb   ' gatling   ! shell   ^ rocket   : debris lane   + nose line   ~ lance (X = burning)";

const GLYPH: Record<EnemyKind, string> = { dart: "d", striker: "s", mine: "m", gunship: "G", turret: "T", core: "C", hull: "" };
/** What may draw over what (higher wins a contested cell). */
const RANK = " :='!^oO@*mdsGTcC~+XA";

function put(grid: string[][], row: number, col: number, glyph: string) {
  if (row < 0 || row >= grid.length || col < 0 || col >= grid[0].length || !glyph) return;
  if (RANK.indexOf(glyph) >= RANK.indexOf(grid[row][col])) grid[row][col] = glyph;
}

function blank(rows: number, cols: number): string[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => " "));
}

const _lane = { x: 0, y: 0 };
const _cut: LanceCut = { x0: 0, y0: 0, x1: 0, y1: 0 };

/** One snapshot of the world as a block of text lines. */
export function rangeView(w: World, T: Tuning): string[] {
  const plan = blank(PLAN.rows, PLAN.cols);
  const box = blank(BOX.rows, BOX.cols);
  const planCol = (x: number) => Math.round((x + PLAN.halfX) / 2);
  const planRow = (z: number) => PLAN.rows - 1 - Math.floor(z / PLAN.rowZ);
  const boxCol = (x: number) => Math.round(x / BOX.perCol + (BOX.cols - 1) / 2);
  const boxRow = (y: number) => Math.round((BOX.rows - 1) / 2 - y / BOX.perRow);
  const ship = w.ship;
  const fieldOn = w.asteroids.length > 0;

  if (fieldOn) {
    for (let r = 0; r < PLAN.rows; r++) {
      laneAt(w, T, (PLAN.rows - 1 - r) * PLAN.rowZ + PLAN.rowZ / 2, _lane);
      put(plan, r, planCol(_lane.x), ":");
    }
    laneAt(w, T, w.speed * 0.5, _lane);
    put(box, boxRow(_lane.y), boxCol(_lane.x), ":");
  }

  for (const a of w.asteroids) {
    if (!a.alive || a.parentId !== null || a.pos.z < 0) continue;
    const glyph = a.radius >= T.asteroidSplitRadius ? "O" : "o";
    put(plan, planRow(a.pos.z), planCol(a.pos.x), glyph);
    if (a.pos.z - a.radius < w.speed * BOX.reach) {
      // a rock fills every cell of the box it would block
      for (let r = 0; r < BOX.rows; r++) {
        for (let c = 0; c < BOX.cols; c++) {
          const x = (c - (BOX.cols - 1) / 2) * BOX.perCol, y = ((BOX.rows - 1) / 2 - r) * BOX.perRow;
          if (Math.hypot(x - a.pos.x, y - a.pos.y) <= a.radius) put(box, r, c, glyph);
        }
      }
    }
  }

  const boss = w.boss;
  if (boss) {
    for (let c = 0; c < PLAN.cols; c++) put(plan, planRow(boss.pos.z), c, "=");
    if (lanceCut(boss, _cut)) {
      if (boss.beamOn) put(box, boxRow(boss.beamY), boxCol(boss.beamX), "X");
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        put(box, boxRow(_cut.y0 + ((_cut.y1 - _cut.y0) * i) / steps), boxCol(_cut.x0 + ((_cut.x1 - _cut.x0) * i) / steps), "~");
      }
    }
  }

  for (const e of w.enemies) {
    if (!e.alive || e.kind === "hull" || e.pos.z < 0) continue;
    const glyph = e.kind === "core" && e.armored ? "c" : GLYPH[e.kind];
    put(plan, planRow(e.pos.z), planCol(e.pos.x), glyph);
    const closing = Math.max(1, -e.vel.z);
    if (e.pos.z / closing < BOX.reach) put(box, boxRow(e.pos.y), boxCol(e.pos.x), glyph);
  }

  for (const b of w.bolts) {
    if (b.life <= 0 || b.pos.z < 0) continue;
    const glyph = b.kind === "orb" ? "@" : "*";
    put(plan, planRow(b.pos.z), planCol(b.pos.x), glyph);
    const eta = b.vel.z < 0 ? b.pos.z / -b.vel.z : Infinity;
    if (!b.deflected && eta < BOX.reach) put(box, boxRow(b.pos.y + b.vel.y * eta), boxCol(b.pos.x + b.vel.x * eta), glyph);
  }

  for (const p of w.projectiles) {
    if (p.detonated || p.pos.z < 0) continue;
    put(plan, planRow(p.pos.z), planCol(p.pos.x), p.kind === "gatling" ? "'" : p.kind === "artillery" ? "!" : "^");
  }

  put(plan, PLAN.rows - 1, planCol(ship.pos.x), "A");
  if (ship.alive) {
    put(box, boxRow(ship.pos.y + Math.tan(ship.aim.y) * 60), boxCol(ship.pos.x + Math.tan(ship.aim.x) * 60), "+");
    put(box, boxRow(ship.pos.y), boxCol(ship.pos.x), "A");
  }

  // ── assemble ──
  const g = w.weapons;
  const heat = Math.round(g.heat * 10);
  const gun = g.overheated ? "LOCKED    " : "█".repeat(heat) + "░".repeat(10 - heat);
  const shell = g.artilleryReload > 0 ? `${g.artilleryReload.toFixed(1)} s` : "ready";
  const lock = w.lock.locked ? "LOCK" : w.lock.targetId !== null ? "lock…" : "";
  const head =
    `        ┄┄ t ${w.time.toFixed(1)} s · ${w.mission.phase || "–"} · ${Math.round(w.speed)} u/s · shield ${Math.round(ship.shield)}` +
    ` · heat ${gun} · shell ${shell} · rockets ${g.rockets} · score ${w.score} ×${w.combo.mult} ${lock}`;

  const edgeL = planCol(-T.boxHalfWidth), edgeR = planCol(T.boxHalfWidth);
  const lines: string[] = [head];
  const top = `        ${"z".padStart(4)} ${" ".repeat(PLAN.cols)}     ┌${"─".repeat(BOX.cols)}┐`;
  lines.push(top);
  for (let r = 0; r < PLAN.rows; r++) {
    const z = (PLAN.rows - 1 - r) * PLAN.rowZ;
    const row = plan[r].map((ch, c) => (ch === " " && (c === edgeL || c === edgeR) ? "┊" : ch)).join("");
    const b = r - (PLAN.rows - BOX.rows - 1);
    const side = b >= 0 && b < BOX.rows ? `     │${box[b].join("")}│` : b === BOX.rows ? `     └${"─".repeat(BOX.cols)}┘` : "";
    lines.push(`        ${String(z).padStart(4)} ${row}${side}`.replace(/\s+$/, ""));
  }
  return lines;
}

// ── the debrief ─────────────────────────────────────────────────────────────

function pct(v: number): string {
  return `${Math.round(v * 100)} %`;
}

function tally(counts: Record<string, number>): string {
  const parts: string[] = [];
  for (const k in counts) if (counts[k] > 0) parts.push(`${counts[k]} ${k}`);
  return parts.length ? parts.join(", ") : "none";
}

/** The grade, taken apart the way systems/mission.ts adds it up. */
function gradeLines(rec: FlightRecord, T: Tuning): string[] {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const parts: [string, number, number][] = [
    ["score", 40 * clamp01(rec.score / Math.max(1, T.rankParScore)), 40],
    ["accuracy", 15 * clamp01(rec.accuracy / 0.6), 15],
    ["frigate", rec.frigate === "destroyed" ? 20 : 0, 20],
    ["damage", 15 * (1 - clamp01(rec.damage / (2 * Math.max(1, T.shieldMax)))), 15],
    ["time", 10 * clamp01((T.rankParTime * 1.2 - rec.time) / Math.max(1, T.rankParTime * 0.2)), 10],
  ];
  const out = parts.map(([name, got, of]) => `    ${name.padEnd(9)} ${got.toFixed(1).padStart(5)} / ${of}`);
  if (rec.deaths > 0) out.push(`    deaths    ${(-15 * rec.deaths).toFixed(1).padStart(5)}`);
  return out;
}

function debrief(rec: FlightRecord, T: Tuning): string[] {
  const out: string[] = [""];
  if (!rec.finished) {
    out.push(`  recording stopped at ${rec.time.toFixed(1)} s — no debrief (phase ${rec.world.mission.phase || "–"}, frigate ${rec.frigate})`);
  } else {
    out.push(`  DEBRIEF — seed ${rec.seed}, pilot ${rec.pilot}`);
    out.push(`    rank ${rec.rank}   ${rec.points.toFixed(1)} points   (S ${T.rankS} · A ${T.rankA} · B ${T.rankB})`);
    for (const line of gradeLines(rec, T)) out.push(line);
  }
  out.push(`  time      ${rec.time.toFixed(1)} s   (boost ${rec.boostSeconds.toFixed(1)} s, brake ${rec.brakeSeconds.toFixed(1)} s)`);
  out.push(`  score     ${rec.score}   best chain ${rec.bestCombo}`);
  out.push(`  frigate   ${rec.frigate}${rec.fightTime > 0 ? ` after ${rec.fightTime.toFixed(1)} s of fight (timeout ${T.bossTimeout} s)` : ""}`);
  out.push(`  kills     ${tally(rec.kills)}`);
  out.push(`  by        ${tally(rec.killsBy)}`);
  out.push(`  gatling   ${rec.rounds} rounds, ${pct(rec.accuracy)} on target, ${rec.overheats} overheat${rec.overheats === 1 ? "" : "s"}`);
  out.push(`  artillery ${rec.shells} shell${rec.shells === 1 ? "" : "s"}, best burst ${rec.bestShell} kill${rec.bestShell === 1 ? "" : "s"}`);
  out.push(`  rockets   ${rec.rockets} fired`);
  out.push(`  defence   ${rec.rolls} rolls, ${rec.deflects} bolts deflected, ${rec.nearMisses} near misses`);
  out.push(`  damage    ${rec.damage} taken (${tally(rec.hitsBy)}), ${rec.deaths} death${rec.deaths === 1 ? "" : "s"}${rec.deaths ? ` (${rec.deathsBy.join(", ")})` : ""}`);
  out.push(`  hints     ${rec.hints.length ? rec.hints.join(", ") : "none"}`);
  return out;
}

// ── the balance table ───────────────────────────────────────────────────────

const HEADER = "seed    time  rank   pts   score   acc  deaths   dmg  frigate          kills  g / a / r   shells  rkts  rolls  defl  hot  hints";

/** One sortie as one row. */
export function summaryRow(rec: FlightRecord): string {
  const frigate = rec.frigate === "destroyed" ? `killed ${rec.fightTime.toFixed(1).padStart(4)} s` : rec.frigate;
  const kills = rec.kills.dart + rec.kills.striker + rec.kills.mine + rec.kills.gunship + rec.kills.turret + rec.kills.core;
  return [
    String(rec.seed).padStart(4),
    rec.time.toFixed(1).padStart(7),
    rec.rank.padStart(5),
    rec.points.toFixed(1).padStart(6),
    String(rec.score).padStart(7),
    pct(rec.accuracy).padStart(6),
    String(rec.deaths).padStart(6),
    String(Math.round(rec.damage)).padStart(6),
    `  ${frigate.padEnd(15)}`,
    String(kills).padStart(5),
    `  ${`${rec.killsBy.gatling}/${rec.killsBy.artillery}/${rec.killsBy.rocket}`.padEnd(10)}`,
    String(rec.shells).padStart(6),
    String(rec.rockets).padStart(5),
    String(rec.rolls).padStart(6),
    String(rec.deflects).padStart(5),
    String(rec.overheats).padStart(4),
    `  ${rec.hints.length}`,
  ].join(" ");
}

/** What the table adds up to: the numbers the balance pass is judged on. */
export function summaryFooter(recs: FlightRecord[]): string[] {
  const n = Math.max(1, recs.length);
  const mean = (f: (r: FlightRecord) => number) => recs.reduce((s, r) => s + f(r), 0) / n;
  const times = recs.map((r) => r.time);
  const killed = recs.filter((r) => r.frigate === "destroyed").length;
  const ranks: Record<string, number> = {};
  for (const r of recs) ranks[r.rank] = (ranks[r.rank] ?? 0) + 1;
  const deaths: Record<string, number> = {};
  for (const r of recs) deaths[r.deaths] = (deaths[r.deaths] ?? 0) + 1;
  const spread = (c: Record<string, number>, order: string[]) => order.filter((k) => c[k]).map((k) => `${k} × ${c[k]}`).join(", ");
  return [
    `  ${recs.length} sorties · pilot ${recs[0]?.pilot ?? "–"}`,
    `  time      ${Math.min(...times).toFixed(1)} – ${Math.max(...times).toFixed(1)} s, mean ${mean((r) => r.time).toFixed(1)} s`,
    `  frigate   destroyed in ${killed} of ${recs.length} (${pct(killed / n)})`,
    `  deaths    ${spread(deaths, Object.keys(deaths).sort((a, b) => Number(a) - Number(b)))}   (as deaths × sorties; mean ${mean((r) => r.deaths).toFixed(2)})`,
    `  ranks     ${spread(ranks, ["S", "A", "B", "C", "–"])}   mean ${mean((r) => r.points).toFixed(1)} points`,
    `  score     mean ${Math.round(mean((r) => r.score))}, accuracy ${pct(mean((r) => r.accuracy))}, damage taken ${Math.round(mean((r) => r.damage))}`,
    `  weapons   kills per sortie: gatling ${mean((r) => r.killsBy.gatling).toFixed(1)}, artillery ${mean((r) => r.killsBy.artillery).toFixed(1)}, rockets ${mean((r) => r.killsBy.rocket).toFixed(1)}` +
      ` · shells ${mean((r) => r.shells).toFixed(1)}, rockets ${mean((r) => r.rockets).toFixed(1)}, overheats ${mean((r) => r.overheats).toFixed(2)}`,
    `  hints     all six shown in ${recs.filter((r) => r.hints.length === 6).length} of ${recs.length}`,
  ];
}

// ── the command line ────────────────────────────────────────────────────────

interface Options {
  seeds: number[];
  table: boolean;
  pilot: PilotName;
  until: number | undefined;
  every: number;
  tuning: Tuning;
  overrides: string[];
}

const USAGE = [
  "usage: npm run sim -- [--seed N | --seeds A..B] [--pilot bot|idle] [--until S] [--every S] [--set key=value]…",
  "  --seed N          fly sortie N and print its timeline, views and debrief (default 7)",
  "  --seeds A..B      fly sorties A to B: one summary row each, then the totals",
  "  --pilot bot|idle  who flies: the autopilot (default) or nobody",
  "  --until S         stop after S seconds",
  "  --every S         seconds between views of the range (default 5, 0 = none)",
  "  --set key=value   override a number in tuning.ts (repeatable)",
].join("\n");

function parse(argv: string[]): Options {
  const o: Options = { seeds: [7], table: false, pilot: "bot", until: undefined, every: 5, tuning: { ...TUNING }, overrides: [] };
  const tune = o.tuning as unknown as Record<string, number | boolean | string>;
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--help" || flag === "-h") throw new Error(USAGE);
    const value = argv[++i];
    if (value === undefined) throw new Error(`${flag} needs a value\n${USAGE}`);
    switch (flag) {
      case "--seed":
        o.seeds = [whole(flag, value)];
        o.table = false;
        break;
      case "--seeds": {
        const m = /^(\d+)\.\.(\d+)$/.exec(value);
        if (!m || Number(m[2]) < Number(m[1])) throw new Error(`--seeds wants a range like 1..20, got "${value}"`);
        o.seeds = [];
        for (let s = Number(m[1]); s <= Number(m[2]); s++) o.seeds.push(s);
        o.table = true;
        break;
      }
      case "--pilot":
        if (value !== "bot" && value !== "idle") throw new Error(`--pilot is bot or idle, got "${value}"`);
        o.pilot = value;
        break;
      case "--until": o.until = positive(flag, value); break;
      case "--every": o.every = Math.max(0, number(flag, value)); break;
      case "--set": {
        const eq = value.indexOf("=");
        const key = eq > 0 ? value.slice(0, eq) : "";
        const raw = value.slice(eq + 1);
        if (!(key in tune)) throw new Error(`--set ${value}: tuning.ts has no "${key}"`);
        const was = tune[key];
        if (typeof was === "number") tune[key] = number(`--set ${key}`, raw);
        else if (typeof was === "boolean") {
          if (raw !== "true" && raw !== "false") throw new Error(`--set ${key} is true or false, got "${raw}"`);
          tune[key] = raw === "true";
        } else tune[key] = raw;
        o.overrides.push(`${key} = ${String(tune[key])} (file: ${String(was)})`);
        break;
      }
      default:
        throw new Error(`unknown flag ${flag}\n${USAGE}`);
    }
  }
  return o;
}

function number(flag: string, value: string): number {
  const n = Number(value);
  if (value.trim() === "" || !Number.isFinite(n)) throw new Error(`${flag} wants a number, got "${value}"`);
  return n;
}

function positive(flag: string, value: string): number {
  const n = number(flag, value);
  if (n <= 0) throw new Error(`${flag} wants a positive number, got "${value}"`);
  return n;
}

function whole(flag: string, value: string): number {
  const n = number(flag, value);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${flag} wants a whole number, got "${value}"`);
  return n;
}

function main(argv: string[]) {
  let o: Options;
  try {
    o = parse(argv);
  } catch (e) {
    console.log((e as Error).message);
    process.exitCode = argv.includes("--help") || argv.includes("-h") ? 0 : 1;
    return;
  }
  const flight = { pilot: o.pilot, until: o.until, every: o.every };
  for (const line of o.overrides) console.log(`tuning override: ${line}`);

  if (o.table) {
    console.log(HEADER);
    const recs: FlightRecord[] = [];
    for (const seed of o.seeds) {
      const rec = flySortie(seed, o.tuning, flight);
      recs.push(rec);
      console.log(summaryRow(rec));
    }
    console.log("");
    for (const line of summaryFooter(recs)) console.log(line);
    return;
  }

  const seed = o.seeds[0];
  console.log(`STARFIGHTER flight recorder — sortie ${seed}, pilot ${o.pilot}, ${SIM_HZ} Hz`);
  if (o.every > 0) console.log(LEGEND);
  console.log("");
  const rec = flySortie(seed, o.tuning, { ...flight, report: true });
  for (const line of rec.lines) console.log(line);
}

// A test that imports the recorder is not asking for a flight.
if (!process.env.VITEST) main(process.argv.slice(2));
