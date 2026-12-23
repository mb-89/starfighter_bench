// pilot.ts — flies the level with the human-limited pilot, without a browser.
// Run: npm run test:level   (prints one BENCH_RESULT line per run)
import { step } from "../src/sim/step.ts";
import { newWorld } from "../src/sim/world.ts";
import { createPilot } from "../src/sim/mission/pilot.ts";
import type { Mission } from "../src/sim/mission/types.ts";
import { progress } from "../src/sim/mission/index.ts";
import { handle } from "../src/sim/mission/handling.ts"; if (process.env.HANDLING) handle(process.env.HANDLING); // jet, before: with another way to handle (docs/HANDLING.md)
const seeds = (process.argv[2] ?? "1,2,3,4,5").split(",").map(Number), log = process.argv.includes("--log");
let bad = 0;
for (const seed of seeds) {
  const w = newWorld("title", seed * 1000), pilot = createPilot(seed);
  let end: Mission | null = null, big = 0, won = false, deaths = 0, last = "";
  const where: string[] = [];
  for (let i = 0; i < 120 * 1100; i++) {
    step(w, pilot(w));
    const m = w.m;
    if (!m) { if (end) break; continue; } // the last ship was lost: back on the title
    end = m;
    if (m.deaths > deaths) { deaths = m.deaths; where.push(`${Math.round(m.d)}/${m.boss.phase}`); }
    if (log && i % 1200 === 0) { const now = JSON.stringify(w).length; big = Math.max(big, now); console.log(`  ${(m.t / 120).toFixed(0)}s d=${m.d.toFixed(0)} mode=${m.mode}/${m.boss.phase} hull=${m.hull} sh=${m.shield.toFixed(2)} pw=${m.pw.map((v) => v.toFixed(2))} kills=${m.kills} e=${m.e.length} b=${m.b.length} fx=${m.fx.length} core=${(m.e.find((e) => e.k === 6)?.hp ?? 0).toFixed(0)} json=${now}`); }
    if (m.mode === 4) { won = true; break; }
  }
  const m = end!;
  if (!won) bad++;
  console.log("BENCH_RESULT " + JSON.stringify({ kind: "run", pilot: "human-limited", seed, won, seconds: Math.round(m.t / 12) / 10, deaths: m.deaths, score: m.kills, progress: Math.round(progress(m) * 100) / 100 }));
  if (where.length) console.log("  died at " + where.join(" "));
}
process.exit(bad ? 1 : 0);
