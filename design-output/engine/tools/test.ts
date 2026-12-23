// test.ts — the game's own test, without a picture (npm test runs it, and then the built page: test.mjs). One flight over the test
// level (src/sim/mission/range.ts) with the same hands every time, then one look at every place there is. Seconds, no luck in it,
// and nobody has to read anything: it says what failed and ends with 1.
// Something new in the game: put one on the range, and add a line here that says what has to happen.
import { step, worldAt } from "../src/sim/step.ts";
import { jumpTo, PLACES } from "../src/sim/mission/index.ts";
import { AT } from "../src/sim/mission/range.ts";
import { RANGE } from "../src/sim/mission/spurs.ts";
import { K, type Enemy } from "../src/sim/mission/types.ts";
import { lead, stickFor } from "../src/sim/mission/player.ts";
import { BTN, splitBits, type Packed } from "../src/core/input.ts";
import type { World } from "../src/sim/world.ts";

let bad = 0; const say = (ok: boolean, what: string, saw: unknown = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "BAD ", what, ok ? "" : JSON.stringify(saw)); };
type Hands = { x?: number; y?: number; boost?: number; brake?: number; b?: number };
const w = worldAt("level", 0); jumpTo(w, RANGE.at); const m = w.m!, s = w.ship, log: Packed[] = [], half = { at: 0, world: "" };
const tick = (h: Hands = {}) => { const p = [Math.round((h.x ?? 0) * 127), Math.round((h.y ?? 0) * 127), Math.round((h.boost ?? 0) * 255), Math.round((h.brake ?? 0) * 255), h.b ?? 0] as Packed; if (half.at) log.push(p); step(w, p); };
/** So many seconds with these hands; what it says at the end of each tick counts if it was ever true. */
const hold = (sec: number, h: Hands | (() => Hands), seen: () => boolean = () => true) => { let ok = false; for (let i = 0; i < sec * 120; i++) { tick(typeof h === "function" ? h() : h); ok = seen() || ok; } return ok; };
const reach = (at: number) => { while (m.d < RANGE.at + at && m.mode === 0) tick({ x: Math.abs(s.x) > 2 ? -Math.sign(s.x) * 0.6 : 0, y: Math.abs(s.y) > 2 ? Math.sign(s.y) * 0.6 : 0 }); };
const aimed = (e: Enemy | undefined, b: number): Hands => { if (!e) return {}; const L = lead(w, e), q = stickFor(w, L.x, L.y); return { x: q[0], y: -q[1], b }; };
const nearest = (...k: number[]) => m.e.filter((e) => k.includes(e.k) && e.hp > 0 && e.d > m.d + 12).sort((a, b) => a.d - b.d)[0];

// ── hands: what each control does ──
hold(1, { x: 1 }); say(s.x > 5, "stick right: to the right", s.x); hold(1.6, { x: -1 }); say(s.vx < -10, "stick left: back", s.vx);
hold(0.8, { y: -1 }); const up = s.y; hold(1.6, { y: 1 }); say(up * (s.y - up) < 0 && Math.abs(up) > 3, "stick up and down: opposite ways", [up, s.y]); hold(0.5, {});
{ const v = w.speed; say(hold(1, { boost: 1 }, () => w.speed > v * 1.3), "boost: faster", w.speed); hold(1, {}); say(hold(1, { brake: 1 }, () => w.speed < v * 0.85), "brake: slower", w.speed); hold(0.5, {}); }
say(hold(0.7, { x: 1, b: BTN.bank }, () => Math.abs(s.roll) > 1.2), "bank: on its side", s.roll); hold(0.6, {});
{ let i = 0; say(hold(0.6, () => ({ x: 1, b: i++ ? 0 : BTN.dash }), () => s.rolling), "push: a barrel roll"); hold(0.6, {}); }
{ const p = m.pol; hold(0.05, { b: BTN.shield }); hold(0.2, {}); say(m.pol !== p, "shield, tapped: the other colour"); }
for (const [i, name] of [[0, "drives"], [1, "shields"], [2, "weapons"]] as const) { hold(0.4, { b: splitBits([0, 1, 2].map((j) => +(j === i))) }); say(m.pw[i] > 0.75, `power to the ${name}`, m.pw); }
{ hold(0.4, { b: splitBits([1, 1, 1]) }); say(m.pw.every((v) => Math.abs(v - 1 / 3) < 0.02), "power even", m.pw); }

// ── weapons ──
half.at = w.tick; half.world = JSON.stringify(w); // (from here on it is flown once more, below)
reach(AT.wave + 20); { const k = m.kills, n = m.shots; hold(5, () => aimed(nearest(K.interceptor), BTN.fire)); say(m.shots > n + 50 && m.kills > k, "guns: small ones fall", [m.shots - n, m.kills - k]); }
reach(AT.turrets - 250); { const k = m.kills; hold(5, () => aimed(nearest(K.turret, K.platform), BTN.fire)); say(m.kills > k, "guns: something on the platform falls", m.kills - k); }
reach(AT.rock - 90); { let least = 9; const h = m.hull + m.shield; hold(2.4, {}, () => { least = Math.min(least, m.hull + m.shield); return true; }); say(least < h - 0.1 && m.mode === 0, "a rock: it costs you, and you live", [m.hull, m.shield]); }
reach(AT.frigate); { const e = m.e.find((q) => q.k === K.frigate); say(!!e, "the frigate is there"); hold(0.05, { b: BTN.missile });
  say(hold(2.5, () => aimed(e, BTN.missile), () => m.locks.length > 0), "missiles: the ping, and locks", m.locks); hold(0.1, {}); say(hold(1, () => ({ b: m.t % 24 < 4 ? BTN.missile : 0 }), () => m.r.length > 0), "missiles: away");
  const hp = e?.hp ?? 0; hold(1.6, () => aimed(e, BTN.shield)); hold(1.5, () => aimed(e, 0)); say(!!e && e.hp < hp, "railgun and missiles: the frigate is hurt", [hp, e?.hp]); }
reach(AT.flak - 150); { const q = JSON.parse(half.world) as World; for (const p of log) step(q, p); say(JSON.stringify(q) === JSON.stringify(w), `flown again with the same ${log.length} ticks: exactly the same`); half.at = 0; }
m.e = []; m.b = []; m.hull = 1; m.shield = 1;
hold(0.6, { b: splitBits([0, 1, 0]) }); { let flak = 0; while (m.d < RANGE.at + AT.end && m.mode === 0) { tick(); flak = Math.max(flak, m.flak); } say(flak > 0.9 && m.hull > 0.99 && m.mode === 0, "flak: the full shield holds it off", [flak, m.hull, m.mode]); }
{ m.hull = 0; say(hold(4, {}, () => m.mode === 1) && m.mode === 0 && m.deaths === 1, "shot down: a new ship", [m.mode, m.deaths]); }

// ── every place there is: two seconds, nothing breaks ──
for (const p of PLACES) { let err = ""; try { const q = worldAt("level", 0); jumpTo(q, p.d); for (let i = 0; i < 240; i++) step(q, [i % 80 < 40 ? 60 : -60, 0, 0, 0, i % 50 < 25 ? BTN.fire : 0]); const n = [q.ship.x, q.ship.y, q.m!.d, q.speed, q.m!.hull]; if (!n.every(Number.isFinite)) err = `not a number: ${n}`; } catch (e) { err = String(e); } say(!err, `${p.label}: runs`, err); }
console.log(bad ? `${bad} BAD` : "all good"); process.exit(bad ? 1 : 0);
