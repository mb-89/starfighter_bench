// wrecks-find.ts — where a wreck can be seen: flies as `jump` in main.ts does and lists kills near and before you (for wrecks.mjs).
import { step, worldAt } from "../src/sim/step.ts";
import { createPilot } from "../src/sim/mission/pilot.ts";
import { jumpTo } from "../src/sim/mission/index.ts";
const places = process.argv[2].split(",").map(Number), each = +(process.argv[3] ?? 1), ticks = +(process.argv[4] ?? 9000), n: Record<number, number> = {}, out: object[] = [], far: Record<number, number> = { 0: 130, 1: 110, 8: 420, 4: 900, 2: 160, 3: 300, 7: 90 };
for (const at of places) { const w = worldAt("level", 0), pilot = createPilot(4), had = new Set<number>(); jumpTo(w, at, 1); let last = -999;
  for (let i = 1; i <= ticks; i++) { step(w, pilot(w)); const m = w.m; if (!m || m.mode === 1) break; for (const q of m.wr ?? []) { if (had.has(q.id)) continue; had.add(q.id); const z = q.d - m.d; if (i - last < 200 || (n[q.k] ?? 0) >= each || z < (q.k === 7 || q.k === 2 ? 25 : 45) || far[q.k] === undefined || z > far[q.k] || Math.abs(q.x) > z * 0.5) continue; n[q.k] = (n[q.k] ?? 0) + 1; last = i; out.push({ at, t: i, k: q.k, way: q.way, z: Math.round(z) }); } } }
// what the pilot never kills near you: a moment where one stands before you, for wrecks.mjs to break it itself
for (const k of [8, 4]) if (!n[k]) search: for (const at of places) { const w = worldAt("level", 0), pilot = createPilot(4); jumpTo(w, at, 1); for (let i = 1; i <= ticks; i++) { step(w, pilot(w)); const m = w.m; if (!m || m.mode) break; const e = m.e.find((q) => q.k === k && q.d - m.d > 60 && q.d - m.d < (k === 4 ? 330 : 170) && Math.abs(q.x) < 90); if (e) { out.push({ at, t: i, k, way: 1, z: Math.round(e.d - m.d), force: e.id }); break search; } } }
console.log(JSON.stringify(out));
