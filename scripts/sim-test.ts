// Headless balance run: the bot flies the whole mission in Node, no browser.
//   npm run sim            → a few seeds at a few skill levels
// Fails (exit 1) on NaNs, a stuck script, or a mission the bot can't finish.
import { createWorld, type World } from "../src/world.ts";
import { TUNING } from "../src/tuning.ts";
import { stepWorld } from "../src/sim.ts";
import { makeBot, botInput } from "../src/bot.ts";
import { sectorStart, MISSION } from "../src/mission.ts";

const DT = 1 / 120;

function run(seed: number, skill: number, startSector = 0, verbose = false) {
  let w: World = createWorld({ mode: "playing", seed, sector: startSector });
  w.director.step = sectorStart(startSector);
  const bot = makeBot();
  const log: string[] = [];
  let deaths = 0, maxEnemies = 0, maxBolts = 0;
  const sectorT: number[] = [];
  let t = 0;
  const evCount: Record<string, number> = {};
  for (let i = 0; i < 120 * 60 * 14; i++) {
    const input = botInput(w, bot, DT, TUNING, skill);
    stepWorld(w, input, DT, TUNING);
    t += DT;
    for (const ev of w.events) {
      evCount[ev.kind] = (evCount[ev.kind] ?? 0) + 1;
      if (ev.kind === "sector") { sectorT[ev.a!] = t; log.push(`${t.toFixed(1)}s sector ${ev.a}`); }
      if (ev.kind === "bossSpawn" || ev.kind === "bossPhase" || ev.kind === "bossDie" || ev.kind === "warpStart" || ev.kind === "ringPerfect")
        log.push(`${t.toFixed(1)}s ${ev.kind} ${ev.a ?? ""} hull=${w.player.hull.toFixed(0)}`);
    }
    w.events.length = 0;
    maxEnemies = Math.max(maxEnemies, w.enemies.length);
    maxBolts = Math.max(maxBolts, w.bolts.length);
    const s = w.ship;
    if (!Number.isFinite(s.pos.x + s.pos.y + w.speed + w.distance + w.player.hull)) throw new Error(`NaN at t=${t}`);
    for (const e of w.enemies) if (!Number.isFinite(e.pos.x + e.pos.y + e.pos.z)) throw new Error(`NaN enemy ${e.kind} at t=${t}`);
    if (w.mode === "dead") {
      deaths++;
      log.push(`${t.toFixed(1)}s DIED in sector ${w.director.sector} (step ${w.director.step}: ${JSON.stringify(MISSION[w.director.step])})`);
      const sec = w.director.sector, score = w.stats.score;
      w = createWorld({ mode: "playing", seed: seed + deaths * 77, sector: sec, score });
      w.director.step = sectorStart(sec);
      if (deaths > 12) break;
    }
    if (w.mode === "victory") break;
  }
  const st = w.stats;
  const acc = st.shots ? (st.hits / st.shots) * 100 : 0;
  console.log(
    `seed ${seed} skill ${skill}: ${w.mode === "victory" ? "VICTORY" : "NO-FINISH(" + w.mode + ")"} in ${t.toFixed(0)}s, deaths ${deaths}, ` +
    `score ${st.score}, kills ${st.kills}, acc ${acc.toFixed(0)}%, maxCombo ${st.maxCombo}, peak enemies ${maxEnemies}, peak bolts ${maxBolts}`,
  );
  if (verbose) { console.log("  " + log.join("\n  ")); console.log("  events:", JSON.stringify(evCount)); }
  return { ok: w.mode === "victory", deaths, t };
}

const verbose = process.argv.includes("-v");
let fail = false;
for (const [seed, skill] of [[1, 0.9], [2, 0.9], [3, 0.6], [4, 0.6], [5, 0.3]] as const) {
  const r = run(seed, skill, 0, verbose);
  if (!r.ok) fail = true;
}
if (fail) { console.error("FAIL: a run did not reach victory"); process.exit(1); }
