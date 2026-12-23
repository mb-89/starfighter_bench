// routes.ts — the level's three ways (npm run test:routes): the field and its quiet part, the ping's waves, the trace, and that going
// over to another way moves nothing in the picture. What happens on the mine's and the saucer's way: tools/mine.ts, tools/saucer.ts.
import { step, worldAt } from "../src/sim/step.ts";
import type { Packed } from "../src/core/input.ts";
import { BTN } from "../src/core/input.ts";
import { CHECKPOINTS, BEND2, QUIET, SCRIPT, roomAt } from "../src/sim/mission/level1.ts";
import { jumpTo, respawn } from "../src/sim/mission/index.ts";
import { MINE, SAUCER, routeOf } from "../src/sim/mission/spurs.ts";
import { frameAt } from "../src/sim/mission/rail.ts";
import { seen } from "../src/sim/mission/see.ts";
import { PING, TRAIL, lit, litMark } from "../src/sim/mission/ping.ts";
import { RELAYS } from "../src/sim/mission/saucer.ts";
import { swept } from "../src/sim/mission/wasp.ts";
import { K } from "../src/sim/mission/types.ts";
import { stickFor } from "../src/sim/mission/player.ts";

let bad = 0; const say = (ok: boolean, what: string, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what, more); };
const none = [0, 0, 0, 0, 0] as unknown as Packed, P = (b: number, x = 0, y = 0, boost = 0) => [Math.round(x * 127), Math.round(-y * 127), boost, 0, b] as unknown as Packed, start = (d: number) => { const w = worldAt("level", 0); jumpTo(w, d, 1); return w; };
const safe = (w: ReturnType<typeof start>) => { w.m!.inv = 9; w.m!.hull = 1; };

for (const [n, s] of [["the mine's", MINE], ["the saucer's", SAUCER]] as const) { const a = { ...frameAt(s.from) }, b = frameAt(s.at); say(Math.hypot(a.x - b.x, a.z - b.z) < 0.01 && Math.abs(a.h - b.h) < 1e-6, `${n} way begins on the main one`); }
say(Math.abs(SAUCER.from - BEND2) < 1e-6, "the saucer's way begins where the way out turns off");
say(CHECKPOINTS.every((d, i) => routeOf(d) === (i >= 20 ? 2 : i >= 11 ? 1 : 0)), "every checkpoint lies on its way");
say(SCRIPT.every((q, i) => !i || q.at >= SCRIPT[i - 1].at), "the script is in order");

// a wave shows what it passes, for a while
{ const w = start(QUIET.from - 30), m = w.m!; step(w, none); m.pg = [m.t, w.ship.x, w.ship.y, m.d]; const at = (r: number) => lit(m, w.ship.x, w.ship.y, m.pg[3] + r); const t0 = m.t; let first = 0, end = 0; for (let i = 0; i < 900; i++) { m.t = t0 + i; const k = at(400); if (k > 0.08 && !first) first = i; if (k > 0.08) end = i; } say(Math.abs(first / 120 - 400 / PING.v) < 0.03 && (end - first) / 120 > 1.5 && (end - first) / 120 < 4, "a wave takes its time to get there, and what it showed fades", `${(first / 120).toFixed(2)} s, then ${((end - first) / 120).toFixed(1)} s`); }

// the quick one: comes when the field is not swept, and the ping gets a lock on it with the aim on its echo
{ const w = start(QUIET.at); let wasp = false, locks = 0, on = 0, t = 0; for (; t < 120 * 14 && locks < 1; t++) { safe(w); const m = w.m!, e = m.e.find((q) => q.k === K.wasp); if (e) wasp = true; let ax = 0, ay = 0, n = 0; if (e) for (let i = 0; i < e.tr.length; i += 3) { const q = seen(w, e.tr[i], e.tr[i + 1], e.tr[i + 2]); if (q[2] > 20 && lit(m, e.tr[i], e.tr[i + 1], e.tr[i + 2]) > 0.08) { ax += q[0] / q[2]; ay += q[1] / q[2]; n++; } } if (n) on++; const [x, y] = n ? stickFor(w, ax / n, ay / n) : [0, 0]; step(w, P(e ? BTN.missile : 0, x, y)); locks = m.locks.length; }
  say(wasp, "the quick one waits in the quiet part"); say(locks > 0, "an aim kept on its echo locks on to it", `${(t / 120).toFixed(1)} s, its echo seen for ${(on / 120).toFixed(1)} s`); }
{ const w = start(QUIET.at); let hits = 0; for (let t = 0; t < 120 * 20; t++) { safe(w); const m = w.m!, e = m.e.find((q) => q.k === K.wasp); if (!e && t > 200) { hits = 1; break; } const q = e ? seen(w, e.x, e.y, e.d) : null, [x, y] = q && q[2] > 15 ? stickFor(w, q[0] / q[2], q[1] / q[2]) : [0, 0]; step(w, P(BTN.fire, x, y)); } say(!hits, "guns alone do not get it in twenty seconds"); }

// swept: nobody there; without the ping nothing is to be seen, with it the trace, and it takes you over
{ const w = start(QUIET.at); w.m!.tl = [65, 58]; w.m!.ktl = [65, 58]; say(!swept(w.m!), "58 of 65 are not enough"); w.m!.tl = [65, 59]; w.m!.ktl = [65, 59]; say(swept(w.m!), "59 of 65 are");
  let sawBare = 0; for (let t = 0; t < 240; t++) { safe(w); step(w, none); sawBare = Math.max(sawBare, ...TRAIL.map((q) => litMark(w.m!, q))); } say(!w.m!.e.some((e) => e.k === K.wasp) && w.m!.trail === 1 && sawBare === 0, "nobody is there, and nothing to be seen");
  let held = 0; for (let t = 0; t < 120 * 16 && w.m!.scent < 1; t++) { safe(w); const m = w.m!; let b: number[] | null = null; for (const q of TRAIL) { if (litMark(m, q) < 0.15) continue; const s = seen(w, q.x, q.y, q.d); if (s[2] > 60 && s[2] < 700 && Math.hypot(s[0], s[1]) < s[2] * 0.6 && (!b || s[2] < b[2])) b = [...s]; } const [x, y] = b ? stickFor(w, b[0] / b[2], b[1] / b[2]) : [0, 0]; step(w, P(BTN.missile, x, y)); held = t; }
  say(w.m!.scent >= 1, "the ping shows the trace, and it can be held", `${(held / 120).toFixed(1)} s`);
  let jump = 0, last: number[] | null = null; for (let t = 0; t < 120 * 40 && w.m!.route === 0 && w.m!.d < 3000; t++) { safe(w); const f = frameAt(w.m!.d), p = [f.x + w.ship.x * Math.cos(f.h), f.z - w.ship.x * Math.sin(f.h), f.h - 0 + 0]; if (last) jump = Math.max(jump, Math.hypot(p[0] - last[0], p[1] - last[1])); last = p; step(w, none); const g = frameAt(w.m!.d); if (w.m!.route) jump = Math.max(jump, Math.hypot(g.x + w.ship.x * Math.cos(g.h) - last[0], g.z - w.ship.x * Math.sin(g.h) - last[1])); }
  say(w.m!.route === 1, "and then you go after it"); say(jump < 2, "without a jump in the world", `${jump.toFixed(2)} m in a tick`); for (let t = 0; t < 5; t++) step(w, none); say(w.m!.cp === 11, "a checkpoint at its beginning");
  respawn(w); say(w.m!.route === 1 && w.m!.d === CHECKPOINTS[w.m!.cp], "lost there, you begin again there"); }
{ const w = start(QUIET.at); w.m!.tl = [65, 65]; w.m!.ktl = [65, 65]; for (let t = 0; t < 120 * 50 && w.m!.d < 2900; t++) { safe(w); step(w, none); } say(w.m!.route === 0, "without the ping you never find out, and fly on"); }

// the way out: with all relays gone straight on, else round the bend
for (const all of [false, true]) { const w = start(CHECKPOINTS[8]); w.m!.rl = all ? (1 << RELAYS) - 1 : (1 << (RELAYS - 1)) - 1; for (let t = 0; t < 120 * 30 && !w.m!.route && w.m!.d < BEND2 + 300; t++) { safe(w); step(w, P(0, 0, 0, 255)); } say(w.m!.route === (all ? 2 : 0), all ? "all relays shot: straight on through the gate" : "one relay left: round the bend"); }
say([MINE.at + 10, SAUCER.at + 10].every((d) => roomAt(d)[0] > 5), "there is room to fly at their beginnings");
console.log(bad ? `${bad} BAD` : "all good"); process.exit(bad ? 1 : 0);
