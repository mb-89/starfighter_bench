// weak.ts — the weak points, tried (npm run test:weak):
//   1. how long each looks at you, near enough to be hit, on the ways you really meet the ships
//   2. with the guns alone a hand with human limits takes off a panel, then the heart, and the ship is gone; how long it takes
//   3. the old way still works: rounds on the hull, and what is covered cannot be hurt
import { BEGIN } from "../src/sim/mission/spurs.ts";
import { step, worldAt } from "../src/sim/step.ts";
import { jumpTo } from "../src/sim/mission/index.ts";
import { BTN, splitBits } from "../src/core/input.ts";
import { K, type Enemy } from "../src/sim/mission/types.ts";
import { damage, lead, stickFor } from "../src/sim/mission/player.ts";
import { DIVE, fit, shown, TOUGH, weak } from "../src/sim/mission/weak.ts";
import { foe } from "../src/sim/mission/foes.ts";
import { HOME } from "../src/sim/mission/rail.ts";
import type { World } from "../src/sim/world.ts";
import type { Packed } from "../src/core/input.ts";

let bad = 0; const say = (ok: boolean, s: string) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", s); }, info = (s: string) => console.log("     " + s);
const names: Record<number, string> = { [K.gunship]: "gunship", [K.frigate]: "frigate", [K.platform]: "platform" };
const EVEN = 0, GUNS = splitBits([0, 0, 1]);
const start = (d: number, seed: number) => { const w = worldAt("level", 0); for (let i = 0; i < seed * 7; i++) step(w, [0, 0, 0, 0, 0] as unknown as Packed); jumpTo(w, d, 1); return w; };
/** Fly and shoot at the weak points of ships of kind k: 250 ms late, up to 3 % off, the stick has to travel. */
function duel(d: number, k: number, seed: number, o: { shoot: boolean; split?: number; down?: boolean; secs?: number }) {
  const w = start(d, seed), m = w.m!, late: Packed[] = [], sight = new Map<string, number>(); let sx = 0, sy = 0, ex = 0, ey = 0, a = seed * 977, first = -1, panel = -1, done = -1, id = -1, fired = 0, on = 0; const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < (o.secs ?? 40) * 120; i++) {
    m.hull = 1; m.inv = 9; if (m.mode !== 0 && m.mode !== 5) break; m.b = [];
    if (i % 60 === 0) { ex = rnd() * 0.03; ey = rnd() * 0.03; }
    const ships = m.e.filter((e) => e.k === k && e.hp > 0 && e.t >= 0), ship = ships.find((e) => e.id === id) ?? ships[0]; let btn = i < 40 && o.split !== undefined ? o.split : 0, x = 0, y = 0;
    if (id >= 0 && !m.e.some((e) => e.id === id && e.hp > 0)) { const seen = (m.wr ?? []).some((q) => q.id === id) || (k === K.platform && first >= 0 && panel >= 0); if (seen) done = i; break; }
    let best: Enemy | null = null, bs = 9;
    if (ship) for (const e of m.e) if (weak(e) && e.par === ship.id && shown(w, e)) { const L = lead(w, e); if (L.r < 12 || L.r > 620) continue; const key = `${e.k === K.vital ? "heart" : "panel"} ${e.mi}`; if (Math.abs(L.x) < 0.9 && Math.abs(L.y) < 0.55) sight.set(key, (sight.get(key) ?? 0) + 1 / 120); const s = Math.hypot(L.x, L.y) + (e.k === K.vital ? -5 : 0) - e.hit * 1e-4 * 0; if (s < bs) { bs = s; best = e; } }
    if (o.shoot && best) { id = best.par; const L = lead(w, best); [x, y] = stickFor(w, L.x + ex, L.y + ey); if (Math.hypot(L.x - m.aim.x, L.y - m.aim.y) < 0.1) { btn |= BTN.fire; fired++; if (first < 0) first = i; } if (best.k === K.vital && panel < 0) panel = i; on++; }
    if (i < 40 && o.split !== undefined) btn = o.split;
    sx += Math.max(-0.06, Math.min(0.06, x - sx)); sy += Math.max(-0.06, Math.min(0.06, y - sy)); late.push([Math.round(sx * 127), Math.round(-sy * 127), 0, 0, btn] as unknown as Packed);
    step(w, late.length > 30 ? late.shift()! : ([0, 0, 0, 0, i < 40 ? btn : 0] as unknown as Packed));
  }
  return { w, sight, first, panel, done, ship: m.e.find((e) => e.id === id) };
}
const PLACES: [string, number, number, { split?: number; down?: boolean; secs?: number }][] = [
  ["platform at 1080", BEGIN + 300, K.platform, { secs: 16 }], ["gunship at 3480", 3300, K.gunship, { secs: 22 }], ["frigates", 4450, K.frigate, { secs: 30 }], ["gunship at 6920", 6900, K.gunship, { secs: 20 }],
];
for (const [n, d, k, o] of PLACES) { const q = duel(d, k, 1, { ...o, shoot: false }); info(`${n}: in sight and in reach ${[...q.sight].map(([a, s]) => `${a} ${s.toFixed(1)} s`).join(", ") || "never"}`); }
for (const [n, d, k, o] of PLACES) for (const [how, split] of [["power even", undefined], ["power in the guns", GUNS]] as const) {
  const t: string[] = []; let won = 0; for (const seed of [1, 2, 3]) { const q = duel(d, k, seed, { ...o, split, shoot: true }); if (q.done >= 0) { won++; t.push(`${((q.panel - q.first) / 120).toFixed(1)} + ${((q.done - q.panel) / 120).toFixed(1)} s`); } else t.push(q.panel >= 0 ? "panel only" : q.first >= 0 ? "not in time" : "no shot"); }
  say(won > 0 || split !== undefined, `${n}, guns alone, ${how}: ${won}/3 (panel + heart: ${t.join(", ")})`);
}
// on the way down: the third wave brings one gunship, nose on behind you
{
  const t: string[] = []; let won = 0; for (const seed of [1, 2, 3]) {
    const w = start(HOME + 900, seed), m = w.m!; for (let i = 0; i < 300; i++) step(w, [0, 0, 0, 0, 0] as unknown as Packed);
    m.e = []; const s = foe(m, K.gunship, 20, 20, m.d - 300, { vd: w.speed, ox: seed, oy: 0 }); s.hp = s.max = 70; fit(m, s, DIVE); m.dv.ev = null;
    let first = -1, panel = -1, done = -1, seen = 0; const late: Packed[] = [];
    for (let i = 0; i < 25 * 120; i++) {
      m.hull = 1; m.inv = 9; m.b = []; if (s.hp <= 0) { done = i; break; }
      const e = m.e.find((q) => q.k === K.vital && shown(w, q)) ?? m.e.find((q) => q.k === K.hatch && shown(w, q)); let x = 0, y = 0, b = 0;
      if (e) { seen++; const L = lead(w, e); [x, y] = stickFor(w, L.x + 0.01, L.y - 0.01); if (Math.hypot(L.x - m.aim.x, L.y - m.aim.y) < 0.12) { b = BTN.fire; if (first < 0) first = i; } if (e.k === K.vital && panel < 0) panel = i; }
      late.push([Math.round(x * 127), Math.round(-y * 127), 0, 0, b] as unknown as Packed); step(w, late.length > 30 ? late.shift()! : ([0, 0, 0, 0, 0] as unknown as Packed));
    }
    if (done >= 0) { won++; t.push(`${((panel - first) / 120).toFixed(1)} + ${((done - panel) / 120).toFixed(1)} s`); } else t.push(`no (in sight ${(seen / 120).toFixed(1)} s)`);
  }
  say(won === 3, `gunship after you on the way down, as a turret: ${won}/3 (${t.join(", ")})`);
}
// the old way
{
  const hull: Record<number, number> = { [K.platform]: 46, [K.gunship]: 60, [K.frigate]: 140 }; say(Object.entries(TOUGH).every(([k, q]) => q[0] + q[1] < hull[+k]), "the weak points take less than the hull does");
  const w = start(4450, 1), m = w.m!; let ship: Enemy | undefined; for (let i = 0; i < 1200 && !ship; i++) { m.hull = 1; m.inv = 9; step(w, [0, 0, 0, 0, 0] as unknown as Packed); ship = m.e.find((e) => e.k === K.frigate); }
  const v = m.e.find((e) => e.k === K.vital && e.par === ship!.id)!, was = v.hp; damage(w, v, 50, v.x, v.y, v.d, true); say(v.hp === was && ship!.hp > 0, "a covered heart cannot be hurt");
  const hp = ship!.hp; damage(w, ship!, hp - 1, ship!.x, ship!.y, ship!.d, true); say(ship!.hp > 0, "the hull stands what it stood"); damage(w, ship!, 2, ship!.x, ship!.y, ship!.d, true); step(w, [0, 0, 0, 0, 0] as unknown as Packed);
  say(!m.e.some((e) => e.id === ship!.id || (weak(e) && e.par === ship!.id)) && m.wr!.some((q) => q.id === ship!.id && q.way === 1), "a frigate shot down through its hull takes its weak points along and leaves a wreck broken in the middle");
}
process.exit(bad ? 1 : 0);
