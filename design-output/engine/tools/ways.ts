// ways.ts — the corridors of the training ground, flown without a picture (npm run test:ways): what the field does with a stick
// left alone, one held to the side, brakes and boost, and an ordinary player a quarter of a second late (hands.ts); the canyon run
// and the four ducts from the way in to the way out; the clock, the crash, and the same flight twice.
import { hands, gates, room, sent, ship, show, trip, type Hands } from "./hands.ts";
import { step } from "../src/sim/step.ts";
import { DOORS, GO, RUN, STOP } from "../src/sim/mission/canyon.ts";
import { DUCT, DUCTS, FRONT } from "../src/sim/mission/ducts.ts";
import { wayThere } from "../src/sim/mission/course.ts";
import { spot } from "../src/sim/mission/line.ts";
import * as P from "../src/core/params.ts";
import { FLOOR, groundAt } from "../src/sim/mission/terrain.ts";
import { TRAIN } from "../src/sim/mission/ground.ts";
import type { World } from "../src/sim/world.ts";
import { handle } from "../src/sim/mission/handling.ts"; if (process.env.HANDLING) handle(process.env.HANDLING); // jet, before: with another way to handle (docs/HANDLING.md)

let bad = 0; const check = (name: string, ok: boolean, what: string | number = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, what); };
const inRun = () => { const q = spot(RUN, 60); return ship(q.x, q.y, q.z, q.to); }, before = (i: number, late = 0) => { const p = DUCTS[i].line.at[0], w = ship(p.x, p.y, p.z - 150, 0, 60); w.m!.t += late; return w; };
const canyon = (h: Hands, sec = 100) => trip(inRun(), RUN, h, GO, STOP, sec), DEG = 57.3;

// the canyon as it is flown: without a field (way.canyon 0)
if (!P.get("way.canyon")) {
  const eye = canyon({ eases: true }), fast = canyon({ boost: true, eases: true }); check("the canyon flown freely: an ordinary player who brakes into the bends gets through without touching it", eye.done && !eye.hits && !eye.deaths, show(eye)); check("and boosting he comes through, too", fast.done && !fast.deaths && fast.hits < 3, show(fast));
  const w = inRun(); let held = 0; for (let i = 0; i < 600; i++) { step(w, [127, 0, 0, 255, 0] as never); if (wayThere(w)) held++; } check("nothing holds you there", held === 0, held);
}
P.set("way.canyon", 1, true); P.set("fly.cruise", 80, true); P.set("fly.boost", 160, true); // from here on: what the field does, where there is one (it was made for that speed)
// the line itself: smooth, over the ground, and with room beside it
{
  let low = 1e9, tight = 0, steep = 0, kink = 0; for (let s = 0; s < RUN.long - 2; s += 2) { const q = spot(RUN, s), n = spot(RUN, s + 2); low = Math.min(low, q.y - groundAt(q.x, q.z)); tight = Math.max(tight, Math.abs(q.bend)); steep = Math.max(steep, Math.abs(q.rise)); kink = Math.max(kink, Math.abs(n.bend - q.bend), Math.abs(n.rise - q.rise)); }
  check("the canyon's line: over ground and water, no sharp corner, no kink", low > 9 && 1 / tight > 70 && steep * DEG < 25 && kink < 0.02, `${low.toFixed(0)} m over it, bends from ${(1 / tight).toFixed(0)} m, up to ${(steep * DEG).toFixed(0)}° steep, ${DOORS.length} doorways`);
  let least = 1e9; for (let s = GO; s < STOP; s += 6) { const q = spot(RUN, s); for (const u of [-1, -0.5, 0, 0.5, 1]) least = Math.min(least, room(q.x + Math.cos(q.to) * u * q.lim, q.y, q.z + Math.sin(q.to) * u * q.lim)); } check("the field ends before the walls do", least > 2.4, least.toFixed(1));
}
// the field
{
  const alone = canyon({ x: 0, y: 0 }), eye = canyon({}), late = canyon({ late: 42, shake: 0.08 }), cut = canyon({ cut: 0.6 }), fast = canyon({ boost: true }), both = canyon({ boost: true, cut: 0.6 });
  check("an ordinary player gets through, a quarter of a second late", eye.done && !eye.hits && !eye.deaths, show(eye)); check("and a slower one", late.done && !late.hits && !late.deaths, show(late));
  check("the stick left alone: no crash, but thrown to the outside, and slower than one who steers", !alone.deaths && alone.inner < -0.4 && alone.aside > 0.9 && (!alone.done || alone.sec > eye.sec + 0.5), show(alone));
  check("cutting the corners pays", cut.done && cut.sec < eye.sec - 0.7 && !cut.hits, show(cut)); check("boost pays, and throws you wide", fast.done && fast.sec < eye.sec - 10 && fast.inner < eye.inner - 0.15 && !fast.deaths, show(fast)); check("steering well still pays with boost", both.sec < fast.sec && both.inner > fast.inner + 0.2, show(both));
  check("the ship leans into the bends", eye.lean * DEG > 20 && alone.lean * DEG > 12, `${(eye.lean * DEG).toFixed(0)}°, by itself ${(alone.lean * DEG).toFixed(0)}°`); check("the view goes round softly", Math.max(alone.jerk, eye.jerk, cut.jerk, fast.jerk) < 4, `${fast.jerk.toFixed(1)} rad/s²`);
  for (const [x, brake] of [[1, false], [-1, false], [1, true], [-1, true]] as [number, boolean][]) { const o = canyon({ x, y: 0, brake, from: 330 }, brake ? 210 : 140); check(`stick held ${x > 0 ? "right" : "left"}${brake ? ", braking hard" : ""}: held off the wall, never turned round, and slow`, o.done && !o.deaths && o.hits <= 1 && o.off * DEG < 80 && o.sec > eye.sec + 10, show(o)); }
}
// in and out: from the open plain into it, and out over the end: no jump in how it moves or looks
{
  const w = ship(0, 6, 330, 0.05, 78), m = w.m!, go = hands({}, RUN); let push = 0, turn = 0, v = [...m.gv, w.ship.vy], wy = m.wy, out = 0, C = 0, dc = 0;
  for (let i = 0; i < 120 * 60 && !out; i++) { go(w); const z = m.d - TRAIN.d, n = [...m.gv, w.ship.vy], c = wayThere(w)?.c ?? 0; if (i > 60) { push = Math.max(push, Math.hypot(n[0] - v[0], n[1] - v[1], n[2] - v[2]) * 120); turn = Math.max(turn, Math.abs(m.wy - wy) * 120); dc = Math.max(dc, Math.abs(c - C) * 120); } v = n; wy = m.wy; C = c; if (m.co!.done === 0 && c === 0) out = i; }
  check("into the canyon, through it and out: no jump", out > 0 && !m.deaths && push < 260 && turn < 6 && dc < 3, `most ${push.toFixed(0)} m/s², view ${turn.toFixed(1)} rad/s², field ${dc.toFixed(1)}/s`); check("the clock: started at the first gate, stopped at the last", m.co!.done === 0 && Math.abs(m.co!.time / 120 - 35) < 3 && m.co!.run === -1, `${(m.co!.time / 120).toFixed(2)} s`);
  for (let i = 0; i < 4; i++) { const p = DUCTS[i].line.at[0], w = ship(p.x + 14, 14, p.z - 330, 0, 78), m = w.m!, go = hands({ also: gates(i) }, DUCTS[i].line); let push = 0, wy = m.wy, turn = 0, v = [...m.gv, w.ship.vy], n = 0, was = 0, end = 0; for (let t = 0; t < 120 * 70 && !end; t++) { if ((m.co?.done ?? -1) < 0) go(w); else { step(w, [0, 0, 0, 0, 0] as never); if (++n > 240) end = 1; } const d = m.co?.duct ?? -1, g = [...m.gv, w.ship.vy]; if (d !== was || d < 0) { if (t > 60 && !m.stun && !m.deaths) { push = Math.max(push, Math.hypot(g[0] - v[0], g[1] - v[1], g[2] - v[2]) * 120); turn = Math.max(turn, Math.abs(m.wy - wy) * 120); } } was = d; v = g; wy = m.wy; }
    check(`into duct ${i + 1} from the plain, not quite straight, and out again: no jump`, end === 1 && push < 260 && turn < 8, `most ${push.toFixed(0)} m/s², view ${turn.toFixed(1)} rad/s², ${w.speed.toFixed(0)} m/s after it`); }
}
// up and out at any time
{
  const w = inRun(), m = w.m!, go = hands({}, RUN); for (let i = 0; i < 120 * 12; i++) go(w); const ran = m.co!.run === 0; let t = 0; for (; t < 120 * 12 && wayThere(w); t++) step(w, [0, -120, 255, 0, 0] as never); const y = w.ship.y; let turned = 0; for (let i = 0; i < 240; i++) { const l = m.look; step(w, [127, 0, 0, 0, 0] as never); turned += m.look - l; }
  check("up and out of the canyon: a few seconds, and it flies freely", ran && t / 120 < 4 && y > spot(RUN, m.co!.s).y + 90 && Math.abs(turned) > 1.2 && m.co!.run === -1, `${(t / 120).toFixed(1)} s, then ${(Math.abs(turned) * DEG).toFixed(0)}° round in two; ${ran}, ${y.toFixed(0)}, ${m.co!.run}, ${m.co!.far}`);
  let n = 0, held = 0; for (let x = -1900; x < 1900; x += 50) for (let z = -1900; z < 1900; z += 50) for (const y of [FLOOR + 40, 150, 300]) for (let q = 0; q < 6.2; q += 1.57) { if (room(x, y, z) < 3) continue; if (z > 340 && y < 60) continue; if (z > 550 && z < 830 && x > 330 && x < 1090 && y < 60) continue; const w2 = w; w2.ship.x = x; w2.ship.y = y; m.d = TRAIN.d + z; m.gv = [-Math.sin(q) * 80, Math.cos(q) * 80]; w2.speed = 80; n++; if (wayThere(w2)) held++; }
  check("everywhere else there is no field at all", held === 0 && n > 5000, `${held} of ${n} places`);
}
// a crash in the canyon: a little before the place, and the clock runs on
{ const w = inRun(), m = w.m!, go = hands({}, RUN); for (let i = 0; i < 120 * 14; i++) go(w); const s = m.co!.s, t = m.co!.t; m.hull = 0; let n = 0; while ((m.mode !== 6 || n < 5) && n < 600) { go(w); n++; } check("a crash in the canyon: back a little, the clock runs on", m.deaths === 1 && m.co!.run === 0 && m.co!.s < s && m.co!.s > s - 90 && m.co!.t > t + 100, `from ${s.toFixed(0)} to ${m.co!.s.toFixed(0)}`); }

// the ducts
DUCTS.forEach((d, i) => {
  const l = d.line, p = l.at[0], free = (s: number, u = 0, v = 0) => { const q = spot(l, s); return room(q.x + Math.cos(q.to) * u, q.y + v, q.z + Math.sin(q.to) * u); };
  let least = 1e9, wall = -1e9, ground = 1e9; for (let s = -120; s < l.long - 20; s += 3) { least = Math.min(least, free(s)); if (s > 20) for (const [u, v] of [[8.8, 0], [-8.8, 0], [0, 7.8], [0, -7.8]]) wall = Math.max(wall, free(s, u, v)); const q = spot(l, Math.max(0, s)); ground = Math.min(ground, q.y - DUCT.h - groundAt(q.x, q.z)); }
  check(`duct ${i + 1}: free along its middle, walls all round, over the ground`, least > 5 && wall < 0 && ground > 0, `${l.long} m, ${d.gates.length} gates, ${ground.toFixed(0)} m over it`);
  const w = before(i); let first = -1; const o = trip(w, l, { x: 0, y: 0 }, 0, l.long - 4, 24, (w, s) => { if (first < 0 && w.m!.deaths) first = s; }); check("  the stick left alone does not do it, but does not crash before the first gate", !o.done && first > d.gates[0].s - 12, `at ${first.toFixed(0)} m`);
  let done = 0, lost = 0, once = 0, sec = ""; for (let n = 0; n < 6; n++) { const w = before(i, n * 83), o = trip(w, l, { also: gates(i) }, 0, l.long - 3, 60); if (o.done) done++; lost += o.deaths; if (!o.deaths) once++; sec += o.sec.toFixed(1) + " "; } check("  an ordinary player gets through", done === 6 && once >= 4, `${once} of 6 at once, ${lost} crashes, ${sec}s`);
  { const w = before(i), m = w.m!, go = hands({ also: gates(i) }, l); for (let t = 0; t < 120 * 6; t++) go(w); const within = m.co!.duct === i; m.hull = 0; for (let n = 0; n < 600 && (m.mode !== 6 || n < 5); n++) go(w); const z = m.d - TRAIN.d; check("  a crash puts you before the way in, the clock at nothing", within && m.deaths === 1 && m.co!.duct === -1 && m.co!.run === -1 && Math.abs(w.ship.x - p.x) < 1 && z < FRONT.z - 100, `z ${z.toFixed(0)}`); }
  for (const x of [1, -1]) { const w = before(i), g = d.gates.splice(0), o = trip(w, l, { x, y: 0, brake: true, from: 20 }, 0, l.long - 4, 60); d.gates.push(...g); check(`  braking hard, stick ${x > 0 ? "right" : "left"}: it does not turn round`, o.done && !o.deaths && o.off * DEG < 60, show(o)); }
});
// the same flight twice, and once more from a copy taken on the way
{
  const all = (w: World) => JSON.stringify([w.ship, w.m, w.speed]); for (const [name, make, line, h] of [["canyon", inRun, RUN, { boost: true }], ["duct 4", () => before(3), DUCTS[3].line, { also: gates(3) }]] as [string, () => World, typeof RUN, Hands][]) {
    const inputs: number[][] = [], w = make(); let copy: World | null = null; const go = hands(h, line); { const n = 120 * 10; for (let i = 0; i < n; i++) { if (i === n / 2) copy = JSON.parse(JSON.stringify(w)); go(w); inputs.push([...sent]); } }
    const b = make(); inputs.forEach((q) => step(b, q as never)); for (const q of inputs.slice(inputs.length / 2)) step(copy!, q as never); check(`the same flight again, tick for tick (${name})`, all(b) === all(w) && all(copy!) === all(w));
  }
}
console.log(bad ? `${bad} failed` : "all passed"); process.exit(bad ? 1 : 0);
