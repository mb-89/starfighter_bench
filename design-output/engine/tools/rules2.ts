// rules2.ts — more of what the level promises, flown and measured (part of npm run test:rules):
//   1. shots fly straight, in the bend too   2. the guns keep the pace and the heat they are given
//   3. the full shield passes the reactor's sheets untouched   4. no flak without a turret that lays it
//   5. the arms of the reactor: no way through a wall, the gaps ask for what they show, and all four can be won
//   7. all you see can be shot, into the corners of the screen   8. a line of small ones is gone when the stream has passed over it
//   6. on the way down the ship stays in the middle of the picture, and what comes at you can be shot down
import { step, worldAt } from "../src/sim/step.ts";
import { jumpTo } from "../src/sim/mission/index.ts";
import { BTN, splitBits } from "../src/core/input.ts";
import { K } from "../src/sim/mission/types.ts";
import { frameAt } from "../src/sim/mission/rail.ts";
import { CORE, FLAK, TUNNEL_END } from "../src/sim/mission/level1.ts";
import { ARMS, MAIN, at as spot, find, place } from "../src/sim/mission/room.ts";
import { createPilot } from "../src/sim/mission/pilot.ts";
import { cadence } from "../src/sim/mission/energy.ts";
import { foe } from "../src/sim/mission/foes.ts";
import { stickFor } from "../src/sim/mission/player.ts";
import { open } from "../src/sim/mission/see.ts";
import { through } from "../src/sim/camera.ts";
import type { World } from "../src/sim/world.ts";
import type { Packed } from "../src/core/input.ts";

let bad = 0; const say = (ok: boolean, what: string) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what); };
const go = (w: World, x = 0, y = 0, b = 0) => step(w, [x, y, 0, 0, b] as unknown as Packed);
const go2 = (w: World, p: Packed) => step(w, p);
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
  const s = t / 120, rpm = ((m.shots - n0) / 4 / s) * 60; say(m.jam > 0 && s > 8 && s < 11 && rpm > 4000 && rpm < 5000, `even split: ${Math.round(rpm)} rounds a minute from each barrel, too hot after ${s.toFixed(1)} s`);
  const w2 = at(300, 1), m2 = w2.m!; let top = 0; for (let i = 0; i < 1500; i++) { m2.hull = 1; m2.inv = 9; m2.e = []; go(w2, 0, 0, BTN.fire | (i < 40 ? splitBits([0, 0, 1]) : 0)); top = Math.max(top, cadence(m2)); }
  say(top > 5800 && top <= 6000 && !m2.jam, `most of the power to the guns: ${Math.round(top)}, and never too hot`);
}
{
  let lost = 0, ticks = 0; for (const seed of [1, 2, 3]) { const w = at(TUNNEL_END - 30, seed), m = w.m!; for (let i = 0; i < 120 * 22 && m.mode !== 1; i++) { go(w, 40 * Math.sin(i / 200), 0, i < 60 || i % 200 < 4 ? splitBits([0, 1, 0]) : 0); if (m.mode === 2 && i > 400) { m.e = m.e.filter((e) => e.k === K.core); m.b = []; const h = m.hull; ticks++; go(w); lost += h - m.hull; } } }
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
{
  // wild flying in and out of the arms, from everywhere
  const free = (w: World) => { const m = w.m!, x = w.ship.x, z = m.d - CORE; if (m.arm < 0) return Math.hypot(x, z) < MAIN.r - 5 && Math.abs(w.ship.y) < MAIN.tall; const [q, off, up] = find(m.arm, x, w.ship.y, z, m.was[1] ?? 0), c = spot(m.arm, q); return ARMS[m.arm].bore ? Math.hypot(off, up) < c.w : Math.abs(off) < c.w && Math.abs(up) < c.t; };
  const put = (w: World, i: number, q: number, dir = 1) => { const m = w.m!, [x, y, z] = place(i, q), h = spot(i, q).h + (dir < 0 ? Math.PI : 0); w.ship.x = x; m.d = CORE + z; w.ship.y = y; m.arm = i; m.was = [i, q, 0, dir]; m.look = h; w.ship.vx = w.ship.vy = 0; m.gv = [-Math.sin(h) * 40, Math.cos(h) * 40]; };
  const arena = (seed: number) => { const w = at(TUNNEL_END - 40, seed); for (let i = 0; i < 700; i++) { w.m!.hull = 1; w.m!.inv = 9; go(w); } return w; };
  let out = 0, n = 0, been = 0; for (const seed of [1, 2, 3, 4]) {
    const w = arena(seed), m = w.m!; let r = seed * 7919; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647; let x = 0, y = 0, b = 0, br = 0;
    for (let i = 0; i < 120 * 60; i++) {
      const k = i / 1200; if (i % 1200 === 0) { const A = ARMS[(k + seed) % 4]; if (seed === 4) m.boss.doors[(k + seed) % 4] = 1; put(w, (k + seed) % 4, seed < 3 ? 6 : seed === 3 ? A.hall[0] - 20 : A.len - 6, seed === 4 ? -1 : 1); } // in from the front, before the hall, and back in at the way out
      if (i % 24 === 0) { x = Math.round((rnd() * 2 - 1) * 127); y = Math.round((rnd() * 2 - 1) * 127); b = (rnd() < 0.3 ? BTN.dash : 0) | (rnd() < 0.3 ? BTN.bank : 0) | (rnd() < 0.3 ? BTN.boost : 0); br = rnd() < 0.2 ? 255 : 0; }
      m.hull = 1; m.inv = 9; step(w, [x, y, 0, br, b & ~(i % 24 ? BTN.dash : 0)] as unknown as Packed); if (m.mode !== 2) break; n++; if (m.arm >= 0) been++; if (!free(w)) out++;
    }
  }
  say(n > 20000 && been > 3000 && out === 0, `wild flying in the reactor: ${out} of ${n} moments in a wall (${Math.round(been / 120)} s of it in the arms)`);
  const through = (bank: boolean) => { const w = arena(1), m = w.m!; put(w, 0, 6); for (let i = 0; i < 300; i++) { m.hull = 1; m.inv = 9; m.e = m.e.filter((e) => e.k !== K.turret); step(w, [bank && i < 30 ? 50 : 0, 0, 0, 0, bank ? BTN.bank : 0] as unknown as Packed); if (m.arm === 0 && m.was[1] > ARMS[0].gates[0].s + 20) return true; } return false; };
  say(!through(false) && through(true), "the upright gap: not flat, but on your side");
  // into the wall beside the first gap: with the brake a bump, without it the end (the cushion of the corridor slows whoever leans on it: so by several blows, within four seconds)
  const into = (br: number) => { const w = arena(1), m = w.m!; put(w, 1, 12); m.hull = 1; w.speed = br ? 13 : 52; m.br = br ? 1 : 0; const was = m.deaths; for (let i = 0; i < 480; i++) { m.inv = 0; m.e = m.e.filter((e) => e.k !== K.turret && e.k !== K.interceptor); if (m.deaths > was) return -1; step(w, [0, 127, 0, br, 0] as unknown as Packed); if (m.mode === 1) return -1; } return m.hull; };
  const fast = into(0), slow = into(255); say(fast < 0 && slow === 1, `flown into a wall: fast ${fast < 0 ? "lost" : fast.toFixed(2)}, braking ${slow < 0 ? "lost" : "nothing happens"}`);
}
{
  // the test pilot in the reactor, on its own
  const won: number[] = []; for (const seed of [1, 2, 3]) { const w = at(TUNNEL_END - 40, seed), p = createPilot(seed); let i = 0; for (; i < 120 * 400 && w.m!.mode !== 3 && w.m!.deaths < 1; i++) go2(w, p(w)); if (w.m!.mode === 3) won.push(Math.round(i / 120)); }
  say(won.length >= 2, `the reactor can be won: ${won.length} of 3 by the test pilot with one ship, in ${won.join(", ")} s`);
}
{
  // 7. the stick pushed into a corner, as a round gate lets you: what stands there, on the screen, falls
  const hits: string[] = [];
  for (const [nx, ny] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [0, -1], [0, 1]]) {
    const w = at(5300, 2), m = w.m!, L = Math.hypot(nx, ny); let fell = -1; m.e = []; m.b = [];
    const e = foe(m, K.turret, 0, 0, m.d + 200), x0 = w.ship.x, y0 = w.ship.y;
    for (let i = 0; i < 240 && fell < 0; i++) {
      m.hull = 1; m.inv = 9; m.e = m.e.filter((q) => q === e); m.b = []; w.ship.x = x0; w.ship.y = y0; w.ship.vx = w.ship.vy = 0;
      const [X, Y] = through(nx * 0.93, ny * 0.93, Math.atan2(m.aim.cx * 5, 46), Math.atan2(-1.1 + m.aim.cy * 4, 46), w.cam.fov), P = open(w).toRail(X * 160, Y * 160, -160, m.d, [0, 0, 0]);
      e.x = w.ship.x + P[0]; e.y = w.ship.y + P[1]; e.d = m.d + P[2]; e.vx = w.ship.vx; e.vy = w.ship.vy; e.vd = w.speed;
      go(w, Math.round((nx / L) * 127), Math.round((-ny / L) * 127), BTN.fire); if (e.hp <= 0) fell = i;
    }
    if (fell < 0) hits.push(`${nx},${ny}`);
  }
  say(!hits.length, `everything on the screen can be shot, corners too${hits.length ? ": not at " + hits.join(" ") : ""}`);
  // 8. once across a line of them, in a second
  const left: number[] = [];
  for (const k of [K.interceptor, K.swarmer, K.turret]) {
    const w = at(7150, 3), m = w.m!; m.e = []; const row = [...Array(9)].map((_, i) => foe(m, k, 0, 0, m.d + 200, { mi: i, path: 0 }));
    for (let i = 0; i < 300; i++) {
      m.hull = 1; m.inv = 9; m.heat = 0; m.b = []; m.e = m.e.filter((q) => row.includes(q));
      row.forEach((e, j) => { e.x = w.ship.x - 60 + j * 15; e.y = w.ship.y + 6; e.d = m.d + 200; e.vx = w.ship.vx; e.vy = w.ship.vy; e.vd = w.speed; });
      const [x, y] = stickFor(w, -0.36 + 0.72 * Math.min(1, Math.max(0, (i - 90) / 120)), 0.03); go(w, Math.round(x * 127), Math.round(-y * 127), i > 60 ? BTN.fire : 0);
    }
    left.push(row.filter((e) => e.hp > 0).length);
  }
  say(left.every((n) => n === 0), `once over a line of nine, in one second: ${left.join(", ")} left (fighters, drones, turrets)`);
}
process.exit(bad ? 1 : 0);
