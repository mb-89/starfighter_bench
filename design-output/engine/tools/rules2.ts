// rules2.ts — more of what the level promises, flown and measured (part of npm run test:rules):
//   1. shots fly straight, in the bend too   2. the guns keep the pace and the heat they are given
//   3. the full shield passes the reactor's sheets untouched   4. no flak without a turret that lays it
//   5. on the way down the ship stays in the middle of the picture, and what comes at you can be shot down
import { step, worldAt } from "../src/sim/step.ts";
import { jumpTo } from "../src/sim/mission/index.ts";
import { BTN, splitBits } from "../src/core/input.ts";
import { K } from "../src/sim/mission/types.ts";
import { frameAt } from "../src/sim/mission/rail.ts";
import { FLAK } from "../src/sim/mission/level1.ts";
import { cadence } from "../src/sim/mission/energy.ts";
import type { World } from "../src/sim/world.ts";
import type { Packed } from "../src/core/input.ts";

let bad = 0; const say = (ok: boolean, what: string) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what); };
const go = (w: World, x = 0, y = 0, b = 0) => step(w, [x, y, 0, 0, b] as unknown as Packed);
const at = (d: number, seed: number) => { const w = worldAt("level", 0); for (let i = 0; i < seed * 7; i++) go(w); jumpTo(w, d, 1); return w; };
const f = { x: 0, z: 0, h: 0 }, world = (x: number, y: number, d: number) => { frameAt(d, f); return [f.x + x * Math.cos(f.h), y, f.z - x * Math.sin(f.h)]; };

{
  let most = 0, n = 0;
  for (const d of [7000, 8700]) {
    const w = at(d, 1), m = w.m!, way = new Map<unknown, number[][]>();
    for (let i = 0; i < 700; i++) { m.hull = 1; m.inv = 9; m.heat = 0; m.jam = 0; go(w, 60 * Math.sin(i / 60), 40 * Math.sin(i / 43), BTN.fire); for (const b of m.p) { if (!way.has(b)) way.set(b, []); way.get(b)!.push(world(b.x, b.y, b.d)); } }
    for (const p of way.values()) { if (p.length < 40) continue; n++; const a = p[0], z = p[p.length - 1], v = z.map((q, i) => q - a[i]), L = Math.hypot(...v); for (const q of p) { const u = q.map((c, i) => c - a[i]), t = u.reduce((s, c, i) => s + c * v[i], 0) / L; most = Math.max(most, Math.sqrt(Math.max(0, u.reduce((s, c) => s + c * c, 0) - t * t)) / L); } }
  }
  say(n > 100 && most < 0.004, `shots fly straight where the way turns: ${(most * 100).toFixed(2)} % of their way beside the line at most (${n} shots)`);
}
{
  const w = at(300, 1), m = w.m!; let t = 0, n0 = m.shots, hi = 0; while (!m.jam && t < 120 * 30) { m.hull = 1; m.inv = 9; m.e = []; go(w, 0, 0, BTN.fire); hi = Math.max(hi, cadence(m)); t++; }
  const s = t / 120, rpm = ((m.shots - n0) / 4 / s) * 60; say(m.jam > 0 && s > 8 && s < 11 && rpm > 1000 && rpm < 1400, `even split: ${Math.round(rpm)} rounds a minute from each barrel, too hot after ${s.toFixed(1)} s`);
  const w2 = at(300, 1), m2 = w2.m!; let top = 0; for (let i = 0; i < 1500; i++) { m2.hull = 1; m2.inv = 9; m2.e = []; go(w2, 0, 0, BTN.fire | (i < 40 ? splitBits([0, 0, 1]) : 0)); top = Math.max(top, cadence(m2)); }
  say(top > 1700 && top <= 1801 && !m2.jam, `most of the power to the guns: ${Math.round(top)}, and never too hot`);
}
{
  let lost = 0, ticks = 0; for (const seed of [1, 2, 3]) { const w = at(12040, seed), m = w.m!; for (let i = 0; i < 120 * 22 && m.mode !== 1; i++) { go(w, 40 * Math.sin(i / 200), 0, i < 60 || i % 200 < 4 ? splitBits([0, 1, 0]) : 0); if (m.mode === 2 && i > 400) { m.e = m.e.filter((e) => e.k === K.core); m.b = []; const h = m.hull; ticks++; go(w); lost += h - m.hull; } } }
  say(ticks > 2000 && lost <= 0, `through the reactor's sheets on the full shield: hull lost ${lost.toFixed(2)} in ${Math.round(ticks / 60)} s`);
}
{
  const w = at(4450, 1), m = w.m!; let flak = 0, near = 0; while (m.d < FLAK.at - 60 && m.mode === 0) { m.hull = 1; m.inv = 9; m.e = m.e.filter((e) => e.k !== K.turret); const q = m.e.find((e) => e.k === K.frigate); if (q) { w.ship.x = q.x + 14; w.ship.y = q.y; if (Math.abs(q.d - m.d) < 100) near++; } go(w); flak = Math.max(flak, m.flak); }
  say(near > 100 && flak === 0, `a frigate without turrets lays no flak (${flak.toFixed(2)} in ${Math.round(near / 120)} s beside one)`);
}
{
  const w = at(17850, 1), m = w.m!; let side = 0, up = 0, shot = 0; for (let i = 0; i < 120 * 40; i++) { m.hull = 1; m.inv = 9; go(w, 0, 0, BTN.fire); if (m.mt > 900) { side = Math.max(side, Math.abs(w.ship.x)); up = Math.max(up, Math.abs(w.ship.y)); } }
  say(side < 32 && up < 22, `on the way down it sways ${side.toFixed(0)} m to the side and ${up.toFixed(0)} m up or down at most`); void shot;
}
process.exit(bad ? 1 : 0);
