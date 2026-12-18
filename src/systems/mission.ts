// ─────────────────────────────────────────────────────────────────────────────
// mission.ts — the director: what arrives, and when.
//
// A sortie is a SCRIPT: a table of beats (banner, hint, formation, mine cluster,
// strikers, the frigate) played in order by mission.cursor. It teaches by doing,
// one weapon at a time: darts for the gatling, mines in the rocks for the
// artillery, strikers for the rockets, and the frigate as the final exam.
//
// THE RANGE IS A PLACE. The script's clock (mission.clock) counts seconds AT
// CRUISE SPEED and advances with distance flown: boost through a lull and the
// next wave comes sooner, brake and you buy time. The debrief grades the real
// time, so speed is worth points. The finale is a show, and a show is timed: from
// the frigate's alarm on the clock counts plain seconds whatever the throttle. It
// stands still while the frigate is in play (boss.ts owns that fight) and the
// script is over debriefDelay after its last beat.
//
// THE DICE. Formation choice and placement come from dice(mission.seed, beat),
// not from rand(w): a seed always lays out the same range, however it is flown.
//
// Four modes:
//   title    the ATTRACT loop behind the title card — no banners, no hints
//   sortie   the SORTIE script once, then the debrief → "results"
//   results  inert: nothing new arrives
//   endless  the SORTIE script on a loop, with pressure rising every lap; no debrief
// (T.missionMode "sandbox" holds the director still: an empty range.)
// ─────────────────────────────────────────────────────────────────────────────
import type { World, GameEvent, Vec2 } from "../world.ts";
import { createWorld } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { rand, clamp } from "./rng.ts";
import {
  spawnFormation, spawnMineCluster, spawnStrikers, spawnGunship, recallHeavies, pressure,
  STRIKER, type Formation,
} from "./enemies.ts";
import { dice, laneAt, clearRocks } from "./hazards.ts";
import { spawnBoss } from "./boss.ts";

type HintId = Extract<GameEvent, { kind: "hint" }>["id"];
export type Rank = "S" | "A" | "B" | "C";

/** One line of a script. `at` is script time: seconds at cruise speed. */
export type Beat = { at: number } & (
  | { phase: string; sub: string } // banner
  | { hint: HintId } // shown at most once per sortie
  | { darts: Formation | "any"; n: number; x?: number; y?: number; late?: boolean } // x, y: fractions of the box (omit = dice); late = some shoot, some dive
  | { mines: number; lane?: boolean } // a cluster beside the debris lane — or square on it
  | { strikers: number }
  | { gunship: true }
  | { field: number } // the debris field seeds rocks for this many script seconds
  | { frigate: "warning" | "arrives" }
);

export const SORTIE: readonly Beat[] = [
  // LAUNCH — a breath of empty space
  { at: 0, phase: "LAUNCH", sub: "Range is hot. Weapons free." },

  // FIRST CONTACT — the gatling. Formations, growing denser; then a lull to open the throttle
  { at: 3, phase: "FIRST CONTACT", sub: "Drone formations inbound." },
  { at: 3, darts: "vee", n: 5, x: 0, y: 0.1 },
  { at: 3.8, hint: "gatling" },
  { at: 6.4, darts: "line", n: 5 },
  { at: 9.2, darts: "column", n: 6 },
  { at: 11.8, darts: "pincer", n: 6 },
  { at: 14.2, darts: "any", n: 7 },
  { at: 15.8, hint: "boost" },
  { at: 19, field: 22 }, // rocks gather far ahead while the last formations come through
  { at: 19.4, darts: "corkscrew", n: 8 },
  { at: 21.6, darts: "vee", n: 7 },
  { at: 22.2, darts: "line", n: 5 },

  // DEBRIS FIELD — the artillery, and the brake. Rocks, mine clusters among them, darts down the lane
  { at: 24, phase: "DEBRIS FIELD", sub: "Rock and mines. Find the gap." },
  { at: 25, mines: 5, lane: true },
  { at: 25.8, hint: "artillery" },
  { at: 28.5, darts: "thread", n: 4 },
  { at: 32, mines: 6 },
  { at: 33.2, hint: "brake" },
  { at: 35, darts: "thread", n: 5 },
  { at: 38.5, mines: 6 },
  { at: 41, darts: "thread", n: 5 },
  { at: 43.8, darts: "any", n: 6 },

  // INTERCEPTORS — the rockets, and the roll. Strikers in pairs, then a gunship behind its escort
  { at: 46, phase: "INTERCEPTORS", sub: "Strikers hold off your nose. Lock them." },
  { at: 46, strikers: 2 },
  { at: 50, darts: "line", n: 5, late: true },
  { at: 52, strikers: 2 },
  { at: 54.5, gunship: true },
  { at: 54.5, darts: "vee", n: 4, late: true },
  { at: 58.5, darts: "pincer", n: 6, late: true },
  { at: 62, darts: "corkscrew", n: 6, late: true },

  // THE FRIGATE — the final exam. The alarm sounds, the stage clears, it drops in — and the clock stops until boss.ts lets it go
  { at: 66, phase: "THE FRIGATE", sub: "Final exam. Turrets first, then the core." },
  { at: 66, frigate: "warning" },
  { at: 69, frigate: "arrives" },
];

/** Behind the title card: a little of everything, gently, for the autopilot to show off on. */
export const ATTRACT: readonly Beat[] = [
  { at: 1, darts: "vee", n: 5 },
  { at: 5, darts: "any", n: 6 },
  { at: 9, mines: 5 },
  { at: 13, darts: "any", n: 6 },
  { at: 17.5, strikers: 1 },
  { at: 23, darts: "corkscrew", n: 7 },
  { at: 27.5, darts: "any", n: 5 },
];

/** Bit order of mission.hints. */
const HINTS: HintId[] = ["gatling", "boost", "artillery", "brake", "rocket", "roll"];
/** What a beat may roll when it says "any". */
const ANY: Formation[] = ["vee", "line", "column", "pincer", "corkscrew"];
/** Where formations may be centred, as fractions of the movement box. */
const PLACE_X = 0.55;
const PLACE_Y = 0.45;
const MAX_FORMATION = 12;
/** A cluster beside the lane: the margin between its fuses and the lane's centre line, and how far above or below it may sit (fraction of the box). */
const MINE_CLEAR = 1;
const MINE_RISE = 0.3;
/** With the lane this close to the middle of the box, either side has room for a cluster. */
const MINE_SIDE_ROOM = 3;
/** The lane is checked this often (metres) along a cluster's approach. */
const MINE_SAMPLE = 15;
/** Endless: how much of the pressure also goes into the script's pace. */
const PACE_SHARE = 0.35;

const _lane: Vec2 = { x: 0, y: 0 };

/**
 * Wipe the world in place (the store keeps the same object) and start a sortie.
 * With no seed given the next range is drawn from the dice of the world being
 * wiped: restart as often as you like, the layouts keep changing.
 */
export function beginSortie(w: World, T: Tuning, seed = Math.floor(rand(w) * 0x100000000)) {
  Object.assign(w, createWorld(seed));
  w.speed = T.cruiseSpeed;
  w.ship.shield = T.shieldMax;
  w.weapons.rockets = T.rocketMax;
  w.mission.mode = T.missionMode === "endless" ? "endless" : "sortie";
  w.events.push({ kind: "sortieStart" });
}

export function updateMission(w: World, dt: number, T: Tuning) {
  const m = w.mission;
  m.t += dt;
  if (m.mode === "results") return; // the debrief card is up: the sim flies on, nothing new arrives
  if (m.mode !== "title" && T.missionMode === "sandbox") { m.fieldUntil = 0; return; } // an empty range: no script, no rocks

  const script = m.mode === "title" ? ATTRACT : SORTIE;
  if (m.cursor > script.length) m.cursor = script.length; // the table shrank under a hot reload
  const frigate = w.boss !== null;

  // The script clock: distance flown, in seconds at cruise speed. It stands still while the frigate is in play,
  // and from the alarm on it counts plain seconds: the klaxon, the jump and the debrief are timed, not placed.
  const alarmed = m.cursor > 0 && "frigate" in script[m.cursor - 1];
  const rate = frigate ? 0 : alarmed ? 1 : (w.speed / Math.max(1, T.cruiseSpeed)) * Math.max(0, T.sortiePace) * (1 + PACE_SHARE * (pressure(w, T) - 1));
  m.clock += dt * rate;
  // (fieldUntil − t) is the script time left on the debris field, so it burns down at the script's pace
  if (m.t < m.fieldUntil) m.fieldUntil += dt * (1 - rate);

  if (frigate) frigateAdds(w, T);

  while (m.cursor < script.length && script[m.cursor].at <= m.clock) {
    play(w, T, script[m.cursor], m.cursor);
    m.cursor += 1;
    if (w.boss) break; // the frigate is in: everything after it waits
  }

  const lastBeat = script.length > 0 ? script[script.length - 1].at : 0; // (a table emptied mid-edit is simply over)
  if (m.cursor >= script.length && !w.boss && m.clock >= lastBeat + T.debriefDelay) {
    if (m.mode === "sortie") debrief(w, T);
    else { m.cursor = 0; m.clock = 0; m.loop += 1; } // endless and attract: around again
  }

  if (m.mode !== "title") watchHints(w, T);
}

/** The debrief grade, 0–100, from the six things a test pilot is judged on. */
export function gradePoints(w: World, T: Tuning): number {
  const st = w.mission.stats;
  const accuracy = st.shots > 0 ? st.shotsHit / st.shots : 0;
  return (
    40 * clamp(w.score / Math.max(1, T.rankParScore), 0, 1) + // score
    15 * clamp(accuracy / 0.6, 0, 1) + // gatling accuracy: 60 % is full marks
    20 * (st.bossKilled ? 1 : 0) + // the frigate
    15 * (1 - clamp(st.damageTaken / (2 * Math.max(1, T.shieldMax)), 0, 1)) + // damage taken: two shields' worth is zero
    10 * clamp((T.rankParTime * 1.2 - st.time) / Math.max(1, T.rankParTime * 0.2), 0, 1) - // time: par is full marks, 20 % over is zero
    15 * st.deaths
  );
}

export function rankOf(w: World, T: Tuning): Rank {
  const points = gradePoints(w, T);
  return points >= T.rankS ? "S" : points >= T.rankA ? "A" : points >= T.rankB ? "B" : "C";
}

// ── playing a beat ──────────────────────────────────────────────────────────
function play(w: World, T: Tuning, beat: Beat, index: number) {
  const m = w.mission;
  const key = index + m.loop * 211; // every lap rolls fresh dice
  const push = pressure(w, T);

  if ("phase" in beat) {
    // an endless run launches once: from its second lap on, the opening banner counts the loops instead (the HUD's word for them)
    if (m.loop > 0 && beat.at <= 0) banner(w, `LOOP ${m.loop + 1}`, "Range reset. Pressure up.");
    else banner(w, beat.phase, beat.sub);
  } else if ("hint" in beat) {
    hint(w, beat.hint);
  } else if ("darts" in beat) {
    const shape = beat.darts === "any" ? ANY[Math.floor(dice(m.seed, key, 0) * ANY.length)] : beat.darts;
    const count = clamp(Math.round(beat.n * T.waveSize * push), 1, MAX_FORMATION);
    let x = (beat.x ?? (dice(m.seed, key, 1) * 2 - 1) * PLACE_X) * T.boxHalfWidth;
    const y = (beat.y ?? (dice(m.seed, key, 2) * 2 - 1) * PLACE_Y) * T.boxHalfHeight;
    if (shape === "pincer") x *= 0.3; // a pincer closes on the middle of the box
    const late = beat.late || (m.mode === "endless" && m.loop > 0) ? 1 : 0; // after the first lap of an endless run, every formation bites (the attract loop stays gentle)
    spawnFormation(
      w, shape, count, x, y, T.enemySpawnZ, T, dice(m.seed, key, 3),
      late * Math.round(T.lateShooters * push), late * Math.round(T.lateDivers * push),
    );
  } else if ("mines" in beat) {
    const z = T.enemySpawnZ;
    laneAt(w, T, z, _lane);
    let x = _lane.x, y = _lane.y;
    if (!beat.lane) {
      // Beside the lane, on the roomier side of the box. The corridor's centre line stays
      // just clear of every fuse all the way past (at any throttle): the gap is there
      // for a pilot who keeps to the far wall.
      const side = Math.abs(x) > MINE_SIDE_ROOM ? -Math.sign(x) : dice(m.seed, key, 1) < 0.5 ? -1 : 1;
      const approach = T.boostSpeed * T.mineFuseTime + T.mineTriggerRadius + T.mineSpacing;
      let lean = 0; // how far the lane swings toward the cluster on the way in
      for (let dz = -approach; dz <= T.mineSpacing; dz += MINE_SAMPLE) lean = Math.max(lean, side * (laneAt(w, T, z + dz, _lane).x - x));
      x += side * (T.mineSpacing + T.mineTriggerRadius + MINE_CLEAR + lean);
      y += (dice(m.seed, key, 2) * 2 - 1) * MINE_RISE * T.boxHalfHeight;
    }
    clearRocks(w, x, y, z, T.mineSpacing * 1.6);
    spawnMineCluster(w, clamp(Math.round(beat.mines * T.waveSize), 1, 9), x, y, z, T, dice(m.seed, key, 0));
  } else if ("strikers" in beat) {
    spawnStrikers(w, clamp(Math.round(beat.strikers * push), 1, 4), T, dice(m.seed, key, 0));
  } else if ("gunship" in beat) {
    spawnGunship(w, T, dice(m.seed, key, 0));
  } else if ("field" in beat) {
    m.fieldUntil = m.t + beat.field;
  } else if (beat.frigate === "warning") {
    w.events.push({ kind: "bossWarning" });
    recallHeavies(w); // the stage is cleared for it
  } else {
    spawnBoss(w, T);
    w.lastSpawnDistance = w.distance;
  }
}

function banner(w: World, name: string, sub: string) {
  w.mission.phase = name;
  w.events.push({ kind: "phase", name, sub });
}

function hint(w: World, id: HintId) {
  const m = w.mission;
  const bit = 1 << HINTS.indexOf(id);
  if (m.hints & bit) return;
  m.hints |= bit;
  m.hintT = m.t;
  w.events.push({ kind: "hint", id });
}

/**
 * The two hints that wait for the moment itself: a striker parked off the nose,
 * the first bolts in the air. One lesson at a time: neither steps on a hint
 * that has not had T.hintSpacing seconds to itself — the first striker opens
 * fire a second after it parks, and "lock it" has to be read before "roll".
 */
function watchHints(w: World, T: Tuning) {
  const m = w.mission;
  if (m.hints !== 0 && m.t - m.hintT < T.hintSpacing) return;
  if (!(m.hints & (1 << HINTS.indexOf("rocket")))) {
    for (const e of w.enemies) {
      if (e.alive && e.kind === "striker" && e.brain !== "static" && e.state === STRIKER.holding) { hint(w, "rocket"); return; }
    }
  }
  if (!(m.hints & (1 << HINTS.indexOf("roll")))) {
    for (const b of w.bolts) {
      if (!b.deflected && b.life > 0) { hint(w, "roll"); break; }
    }
  }
}

/**
 * While the frigate fights, a light pincer of darts comes off its bow quarters
 * now and then: something for the gatling while the core is shuttered, and a way
 * to keep a kill chain alive. Paced by distance, like everything else on the range.
 */
function frigateAdds(w: World, T: Tuning) {
  const boss = w.boss;
  if (!boss) return;
  const fighting = boss.state === "turrets" || boss.state === "core";
  if (!fighting || T.bossAddsEvery <= 0) { w.lastSpawnDistance = w.distance; return; }
  const gap = T.bossAddsEvery * T.cruiseSpeed;
  if (w.distance - w.lastSpawnDistance < gap) return;
  w.lastSpawnDistance = w.distance;
  const key = 5000 + Math.floor(w.distance / Math.max(1, gap));
  const y = (dice(w.mission.seed, key, 1) * 2 - 1) * PLACE_Y * T.boxHalfHeight;
  spawnFormation(w, "pincer", 4, 0, y, Math.min(T.enemySpawnZ, boss.pos.z + 40), T, dice(w.mission.seed, key, 0));
}

function debrief(w: World, T: Tuning) {
  const m = w.mission;
  banner(w, "DEBRIEF", m.stats.bossKilled ? "Frigate destroyed. Range is cold." : "Range is cold.");
  m.stats.time = m.t;
  m.rank = rankOf(w, T);
  m.complete = true;
  m.mode = "results";
  m.t = 0;
  m.fieldUntil = 0;
  w.events.push({ kind: "sortieComplete", rank: m.rank, score: w.score });
}
