// bench.ts — npm run handling: the marks for how the ship handles, as it is now (docs/HANDLING.md). SET="fly.slip=12,fly.torque=30" tries other numbers. MODE="track,open 3D": only these.
import * as P from "../../src/core/params.ts"; import { handle } from "../../src/sim/mission/handling.ts"; import { judge, level, mark, type Mode, MODES } from "./marks.ts";
if (process.env.HANDLING) handle(process.env.HANDLING); // "before": as it was
for (const q of (process.env.SET ?? "").split(",").filter(Boolean)) { const [k, v] = q.split("="); if (!P.def(k)) throw new Error(`no such number: ${k}`); P.set(k, +v, true); }
const only = (process.env.MODE ? process.env.MODE.split(",") : MODES) as Mode[], t = Date.now(), all = judge(only);
for (const m of only) { const q = all.filter((x) => x.mode === m); console.log(`\n${m.toUpperCase()}: ${mark(q).toFixed(1)} (${level(mark(q))})`); for (const x of q.sort((a, b) => b.mark - a.mark)) console.log(`  ${x.mark.toFixed(1).padStart(4)} ${level(x.mark).padEnd(5)} ${x.what.padEnd(54)} ${x.value.toFixed(2).padStart(7)} ${x.unit.padEnd(7)} wanted ${x.want.padEnd(14)} ${x.source}${x.weight !== 1 ? ` ×${x.weight}` : ""}`); }
console.log(`\n1 best … 10 worst; up to 3.5 good, up to 6.5 it is work. ${((Date.now() - t) / 1000).toFixed(0)} s`);
