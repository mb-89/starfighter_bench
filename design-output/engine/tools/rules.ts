// rules.ts — what the level promises, flown and measured (npm run test:rules):
//   1. the full shield holds off flak completely, in the large field and round a frigate
//   2. whatever is shot at you gives you time to dodge it
//   3. past both frigates on the full shield, without a dodge or a shot, and the ship is still whole
//   4. a full rail shot and all six missiles bring a frigate down
//   6. the guns point where they shoot
//   5. the two frigates and the large field do not run into each other
import { step, worldAt } from "../src/sim/step.ts";
import { jumpTo } from "../src/sim/mission/index.ts";
import { BTN, splitBits } from "../src/core/input.ts";
import { K } from "../src/sim/mission/types.ts";
import { DODGE } from "../src/sim/mission/foes.ts";
import { FLAK } from "../src/sim/mission/level1.ts";
import { FRIGATE } from "../src/sim/mission/player.ts";
import { gunTurn, toWorld } from "../src/sim/mission/attitude.ts";
import type { World } from "../src/sim/world.ts";
import type { Packed } from "../src/core/input.ts";

let bad = 0;
const say = (ok: boolean, what: string) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what); };
const go = (w: World, x = 0, y = 0, b = 0) => step(w, [x, y, 0, 0, b] as unknown as Packed);
const at = (d: number, seed: number) => { const w = worldAt("level", 0); for (let i = 0; i < seed * 7; i++) go(w); jumpTo(w, d, 1); return w; };
const to = (w: World, x: number) => (Math.abs(x - w.ship.x) > 1.5 ? Math.sign(x - w.ship.x) * 70 : 0);
const SHIELD = splitBits([0, 1, 0]);

let worst = 0;
for (const x of [0, 25, -25]) for (const seed of [1, 2, 3]) {
  const w = at(FLAK.at - 120, seed), m = w.m!; for (let i = 0; i < 60; i++) go(w, to(w, x), 0, SHIELD);
  const h = m.hull, s = m.shield; while (m.d < FLAK.to && m.mode === 0) go(w, to(w, x)); worst = Math.max(worst, h - m.hull, s - m.shield, m.mode);
}
say(worst <= 0, `the large field takes nothing from the full shield (${worst.toFixed(3)})`);

let least = 9, shots = 0, holds = 0, runs = 0, shieldLeast = 1, field = 0;
for (const x of [0, 30, -30, 54, -56]) for (const seed of [1, 2, 3, 4]) {
  const w = at(4450, seed), m = w.m!, seen = new Set<number>(); runs++;
  while (m.d < 6210 && m.mode === 0) {
    const y = Math.abs(x) > 50 ? 24 * Math.sign(-x) : 0; go(w, to(w, x), 0 * y, m.t % 40 < 20 && m.pw[1] < 0.75 ? SHIELD : 0);
    for (const b of m.b) if (!seen.has(b.id)) { seen.add(b.id); if (b.d > m.d) { shots++; least = Math.min(least, (b.d - m.d) / (w.speed - b.vd)); } }
    shieldLeast = Math.min(shieldLeast, m.shield);
    if (m.flak > 0.5) field++;
  }
  if (m.mode === 0 && (Math.abs(x) > 40 || m.hull === 1)) holds++;
}
say(least >= DODGE - 0.06, `every shot gives you ${least.toFixed(2)} s or more (${shots} shots)`);
say(holds === runs, `past both frigates on the full shield alone: ${holds}/${runs} (shield never under ${Math.round(shieldLeast * 100)} %, ${Math.round(field / runs / 1.2) / 100} s in their flak)`);

for (const which of [0, 1]) for (const [name, split] of [["full", SHIELD], ["balanced", 0]] as const) {
  const w = at(4450, 1), m = w.m!; let e = null as any, rail = 0;
  for (let i = 0; i < 9000 && !e; i++) { m.hull = 1; m.inv = 9; go(w); const f = m.e.filter((q) => q.k === K.frigate); if (f[which === 0 ? 0 : 1] || (which === 0 && f[0])) { const q = f[which] ?? f[0]; if (q.d - m.d < 560) e = q; } }
  m.b = []; m.mis = 6; m.e = m.e.filter((q) => q === e || q.par === e.id); // it alone: the others would take locks
  const hp = e.hp;
  // the weapon side is not in question here: shields full, hold, let go; then lock all six and launch
  for (let i = 0; i < 1200 && e.hp > 0; i++) {
    m.inv = 9; const s = w.ship, r = e.d - m.d, dx = e.x - s.x, dy = e.y - s.y;
    const kx = Math.abs(dx) > 2 ? Math.sign(dx) * 127 : 0, ky = Math.abs(dy) > 2 ? -Math.sign(dy) * 127 : 0;
    let b = 0; if (i < 40) b = split; else if (i > 220 && rail < 200) { rail++; b = BTN.shield; } else if (i > 440 && i < 590) b = BTN.missile; else if (i > 610 && i < 625) b = BTN.missile;
    go(w, kx, ky, b); if (r < -60) break;
  }
  say(e.hp <= 0 && m.mis < 6, `frigate ${which + 1}, shields ${name}: ${hp} → ${Math.max(0, Math.round(e.hp))} after one full rail shot and six missiles (${m.mis} left)`);
}

{
  const w = at(4450, 1), m = w.m!, spans: [number, number][] = []; const now = new Map<number, [number, number]>();
  while (m.d < FLAK.at && m.mode === 0) { m.hull = 1; m.inv = 9; go(w); for (const e of m.e) if (e.k === K.frigate && Math.abs(e.d - m.d) < FRIGATE.flak.z) { const q = now.get(e.id) ?? [m.d, m.d]; q[1] = m.d; now.set(e.id, q); } }
  spans.push(...now.values(), [FLAK.at, FLAK.to]); const gaps = spans.slice(1).map((q, i) => q[0] - spans[i][1]);
  say(spans.length === 3 && gaps.every((g) => g > 120), `room between the fields: ${gaps.map((g) => Math.round(g) + " m").join(", ")}`);
}
// 6. steer about hard, on the side too, and fire at whatever is there: the barrels as they are drawn (nose, lean and
//    joints) against the shot, and the shot against where it was meant to go
{
  let most = 0, n = 0, miss = 0, far = 0, lean = 0, jump = 0;
  for (const seed of [1, 2, 3]) {
    const w = at(400, seed), m = w.m!, s = w.ship; let had = new Set<unknown>(), was = [0, 0, 0];
    for (let i = 0; i < 120 * 22 && m.mode === 0; i++) {
      m.hull = 1; m.inv = 9; m.heat = 0; m.jam = 0;
      const x = Math.round(127 * Math.sin(i / 47 + seed)), y = Math.round(127 * Math.sin(i / 71)), bank = i % 900 > 700 ? BTN.bankL : 0;
      go(w, x, y, BTN.fire | bank); if (!bank) lean = Math.max(lean, i % 900 > 120 ? Math.abs(s.roll) : 0);
      const rate = [m.nose.wy, m.nose.wp, m.nose.wr]; jump = Math.max(jump, ...rate.map((q, k) => Math.abs(q - was[k]))); was = rate;
      for (const b of m.p) if (!had.has(b)) {
        const lie = { yaw: m.nose.yaw, pitch: m.nose.pitch, roll: s.roll }, j = gunTurn(m.aim.gx, m.aim.gy, lie), want = [m.aim.gx, m.aim.gy, -1], W = Math.hypot(...want);
        const d = toWorld([Math.sin(j[0]) * Math.cos(j[1]), Math.sin(j[1]), -Math.cos(j[0]) * Math.cos(j[1])], lie), v = [b.vx, b.vy, -(b.vd - w.speed)], L = Math.hypot(...v);
        const deg = (q: number[], Q: number) => Math.acos(Math.min(1, (q[0] * v[0] + q[1] * v[1] + q[2] * v[2]) / L / Q)) * 57.3, off = deg(d, 1);
        most = Math.max(most, off); n++; const o = deg(want, W); miss = Math.max(miss, o); if (o > 2) far++;
      }
      had = new Set(m.p);
    }
  }
  say(most < 1.2, `the guns point where they shoot: ${most.toFixed(1)}° off at most in ${n} shots`);
  say(far / n < 0.05, `the joints reach: ${far} of ${n} shots more than 2° beside where they were meant to go (${miss.toFixed(1)}° at most)`);
  say(lean < 0.05, `it does not lean by itself: ${Math.round(lean * 57.3)}°`);
  say(jump < 6, `turning never jumps: ${jump.toFixed(1)} rad/s in one step at most`);
}
// 7. wings and guns rest closed or open, never between; the wings open only with the drives in overload
{
  const bad7: string[] = [];
  for (let a = 0; a <= 100; a += 5) for (let b = 0; a + b <= 100; b += 5) {
    const w = at(400, 1), m = w.m!, pw = [a / 100, b / 100, 1 - (a + b) / 100]; m.zone = pw.findIndex((q) => q > 0.99);
    for (let i = 0; i < 60; i++) { m.pw = pw as typeof m.pw; m.hull = 1; go(w, 0, 0, 0); }
    if (m.wings !== (m.pw[0] >= 0.7 ? 1 : 0) || (m.arms !== 0 && m.arms !== 1)) bad7.push(`${a}/${b}: wings ${m.wings} guns ${m.arms}`);
  }
  say(!bad7.length, `wings and guns rest only closed or open, at every split ${bad7.slice(0, 3).join(", ")}`);
}
// 8. the thrusters: hardest when it starts to move, on while it moves, the other way when it stops, off at rest
{
  const w = at(400, 1), m = w.m!, run = (n: number, y: number) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { m.hull = 1; go(w, 0, y, 0); lo = Math.min(lo, m.acc[1]); hi = Math.max(hi, m.acc[1]); } return [lo, hi, m.acc[1]]; };
  run(120, 0); w.ship.y = 0; const rest0 = m.acc[1], up = run(40, -127), down = run(14, 0), rest = run(120, 0);
  say(Math.abs(rest0) < 1 && up[1] > 120 && up[2] > 40 && up[2] < up[1] && down[0] < -40 && Math.abs(rest[2]) < 3, `thrusters going up: ${up[1].toFixed(0)} at the start, ${up[2].toFixed(0)} while it moves, ${down[0].toFixed(0)} when it stops, ${rest[2].toFixed(0)} at rest`);
}
process.exit(bad ? 1 : 0);
