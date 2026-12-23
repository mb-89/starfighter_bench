// reactor.ts — how the test pilot fares with the reactor: node .cache/reactor.mjs 1,2,3 [--log] [--miss]. When each shield reactor fell, each phase began, where ships were lost. --miss: no pylon takes harm on the first flight through its hall, so every one needs the second go.
import { step, worldAt } from "../src/sim/step.ts";
import { jumpTo } from "../src/sim/mission/index.ts";
import { createPilot } from "../src/sim/mission/pilot.ts";
import { K } from "../src/sim/mission/types.ts";
import { TUNNEL_END, CORE } from "../src/sim/mission/level1.ts";
const seeds = (process.argv[2] ?? "1,2,3").split(",").map(Number), log = process.argv.includes("--log"), miss = process.argv.includes("--miss");
for (const seed of seeds) {
  const w = worldAt("level", 0); for (let i = 0; i < seed * 7; i++) step(w, [0, 0, 0, 0, 0]); jumpTo(w, TUNNEL_END - 40, 1);
  const p = createPilot(seed); let i = 0, cells = 15, ph = 0, deaths = 0, arm = -1, out = ""; const been = [0, 0, 0, 0], full = new Map<number, number>();
  for (; i < 120 * 600 && w.m!.mode !== 3 && w.m!.deaths < 3; i++) {
    if (miss) for (const e of w.m!.e) if (e.k === K.cell) { if (!full.has(e.id)) full.set(e.id, e.hp); const a = e.path - 10; if (been[a] === 0 || (been[a] === 1 && w.m!.arm === a)) e.hp = full.get(e.id)!; }
    step(w, p(w)); const m = w.m!, t = Math.round(i / 120);
    if (m.arm !== arm && m.arm >= 0) { been[m.arm]++; if (miss) out += ` in${m.arm}@${t}`; }
    if (m.arm !== arm) { if (log) console.log(`  ${t}s arm ${arm} -> ${m.arm}`); arm = m.arm; }
    if (m.boss.cells !== cells) { for (let k = 0; k < 4; k++) if ((cells & ~m.boss.cells) >> k & 1) out += ` cell${k}@${t}`; cells = m.boss.cells; }
    if (m.boss.phase !== ph) { ph = m.boss.phase; out += ` ph${ph}@${t}`; }
    if (m.deaths !== deaths) { deaths = m.deaths; out += ` LOST@${t}(arm ${m.arm}, ${m.was.map((q) => Math.round(q))})`; }
    if (log && i % 240 === 0) console.log(`  ${t}s arm=${m.arm} x=${w.ship.x.toFixed(0)} y=${w.ship.y.toFixed(0)} z=${(m.d - CORE).toFixed(0)} v=${w.speed.toFixed(0)} hull=${m.hull.toFixed(2)} sh=${m.shield.toFixed(2)} pw=${m.pw.map((q) => q.toFixed(1))} core=${m.e.find((e) => e.k === 6)?.hp ?? 0} e=${m.e.length}`);
  }
  console.log(`seed ${seed}: ${w.m!.mode === 3 ? "won" : "not won"} in ${Math.round(i / 120)} s, ${deaths} lost;${out}`);
}
