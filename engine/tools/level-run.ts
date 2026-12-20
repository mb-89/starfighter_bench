// level-run.ts — the whole level, headless, flown by the human-limited pilot (sim/pilot):
// title → warp out → level → result → warp in, once per seed. Prints one BENCH_RESULT
// line per run and fails unless the pilot wins most runs.
// Run: npm run test:level [-- seeds=5]
import { step } from "../src/sim/step.ts";
import { newWorld } from "../src/sim/world.ts";
import { BTN, type Packed } from "../src/core/input.ts";
import { Pilot, observe } from "../src/sim/pilot/index.ts";
import { progress } from "../src/sim/level/index.ts";

const arg = (k: string, d: number) => +(process.argv.find((a) => a.startsWith(k + "="))?.split("=")[1] ?? d);
const N = arg("seeds", 5), FIRST = arg("first", 1), REACT = arg("react", 250), AIM = arg("aim", 0.03);
let wins = 0;
for (let seed = FIRST; seed < FIRST + N; seed++) {
  const w = newWorld("title");
  w.seed = seed;
  const pilot = new Pilot(seed, { reactMs: REACT, aim: AIM });
  let res: Record<string, unknown> | null = null;
  let low = 100;
  for (let i = 0; i < 120 * 600; i++) {
    let p: Packed = [0, 0, 0, 0, 0];
    if (w.scene === "title" && i === 60) p = [0, 0, 0, 0, BTN.start];
    if (w.scene === "level") p = pilot.act(observe(w));
    const g = w.game;
    step(w, p);
    if (g && w.scene === "level") low = Math.min(low, g.hull);
    if (g && w.scene === "warpin" && !res) {
      res = { kind: "run", pilot: REACT === 250 && AIM === 0.03 ? "human-limited" : `react ${REACT} ms, aim ${AIM * 100} %`, seed, won: g.won, seconds: Math.round(g.tick / 120), deaths: g.deaths, score: g.score, hull: Math.round(g.hull), lowestHull: Math.round(low), boss: Math.round(g.bossT / 120), hits: g.ev.hits, shots: g.ev.shots, launch: g.ev.launch, rail: g.ev.rail, wall: g.ev.wall, progress: Math.round(progress(g) * 100) / 100 };
    }
    if (w.scene === "title" && res) break;
  }
  if (!res) res = { kind: "run", pilot: "human-limited", seed, won: false, seconds: null, deaths: 0, score: w.game?.score ?? 0, note: "did not finish in 10 minutes" };
  if (res.won) wins++;
  console.log("BENCH_RESULT " + JSON.stringify(res));
}
console.log(`pilot (reaction ${REACT} ms, aim error ${AIM * 100} %): won ${wins} of ${N}`);
process.exit(wins * 2 > N ? 0 : 1);
