// mine.ts — the mine (npm run test:mine): somebody who knows it flies the whole way from its beginning and wins; every weak point of the
// boss can be hit; nothing blocks the whole room; and hands off the stick nobody gets through.
//   VERBOSE=1: what happened where    SEEDS=n: how many flights
import { step, worldAt } from "../src/sim/step.ts";
import type { Packed } from "../src/core/input.ts";
import { jumpTo, respawn } from "../src/sim/mission/index.ts";
import { CHECKPOINTS, SOLIDS, roomAt } from "../src/sim/mission/level1.ts";
import { solidAt } from "../src/sim/mission/player.ts";
import { MINE } from "../src/sim/mission/spurs.ts";
import { K } from "../src/sim/mission/types.ts";
import { CAVE, FENCES, PLACE, SLITS, beamAt, line } from "../src/sim/mission/mine.ts";
import { DEEP, SLABS, inSlot } from "../src/sim/mission/deep.ts";
import { createMinePilot } from "./minepilot.ts";

const A = MINE.at; let bad = 0; const say = (ok: boolean, what: string, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what, more); };
const env = (globalThis as unknown as { process: { env: Record<string, string>; exit(n: number): void } }).process, loud = !!env.env.VERBOSE, N = +(env.env.SEEDS ?? 6), FROM = +(env.env.FROM ?? 0);
const start = (d: number, phase = 1) => { const w = worldAt("level", 0); jumpTo(w, d, phase); return w; };

// ── nothing blocks the whole room ──
{
  let worst = "", ok = true; const sees = new Set<number>(); for (const q of SOLIDS) if (q.d > A && q.d < A + MINE.len) sees.add(Math.round(q.d));
  for (const d of sees) { let open = 0; const at = SOLIDS.filter((q) => Math.abs(q.d - d) < (q.t === "rock" ? q.r! : q.hd) + 1), [hw, lo, hi] = roomAt(d); for (let t = 0; t < 1200 && !open; t += 40) for (let x = -hw; x <= hw && !open; x += 1) for (let y = lo; y <= hi; y += 1.5) { if (at.every((q) => { if (q.t === "rock") return Math.hypot(x - q.x, y - q.y, d - q.d) > q.r! * 0.9 + 1.5; const c = solidAt(q, { t }); return Math.abs(x - c.x) > q.hw + (q.mine === "slit" ? 0.5 : 1.2) || Math.abs(y - c.y) > q.hh + 0.9; })) { open = 1; break; } } if (!open) { ok = false; worst += ` ${d - A}`; } }
  say(ok, "there is a way past everything that stands there", worst);
  let free = true; for (const q of SOLIDS) if (q.t === "rock" && q.d > A && q.d < A + 1900) { const [x, y] = line(q.d - A); if (Math.hypot(x - q.x, y - q.y) < q.r! * 0.9 + 6) free = false; } say(free, "one line through the rocks is free");
  // each beam of a fence leaves a place to be, at every moment
  let no = 0; for (const F of FENCES) for (let j = 0; j < F.n; j++) for (let t = 0; t < 1500; t += 30) { const [hw, lo, hi] = roomAt(A + F.s + j * F.step), [x0, y0, x1, y1] = beamAt(F, j, t), dx = x1 - x0, dy = y1 - y0; let o = 0; for (const x of [-hw * 0.8, 0, hw * 0.8]) for (const y of [lo * 0.8, 0, hi * 0.8]) { const k = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))); if (Math.hypot(x0 + dx * k - x, y0 + dy * k - y) > 5) o++; } if (o < 3) no++; } say(!no, "every fence leaves room to pass");
  { let no = 0; for (const L of SLABS) for (let t = 0; t < 1900; t += 25) { const [hw, lo, hi] = roomAt(A + L.s); let o = 0; for (let x = -hw; x <= hw; x += 3) for (let y = lo; y <= hi; y += 3) if (inSlot(L, x, y, t) < -2) o++; if (o < 6) no++; } say(!no, "every slab leaves room to pass, however it stands"); }
  say(SLITS.every((q) => q.half > 1 && q.half < 2.4), "the slits are for a ship on its side");
}
// ── hands off ──
{ const w = start(A); let t = 0; for (; t < 120 * 150 && w.scene === "level" && w.m!.cp < 14 && !(w.m!.mode === 1 && w.m!.deaths >= 2); t++) step(w, [0, 0, 0, 0, 0]); say(w.m!.cp < 14, "with nobody at the stick it does not get to the boss", `${Math.round(w.m!.d - A)} m, ${w.m!.deaths} ships`); }
// ── every weak point ──
for (const [at, name, ph, kinds, want] of [[PLACE.neck, "the engine", 1, [K.arm], 4], [PLACE.neck, "the engine", 2, [K.heart], 1], [DEEP.nest + 60, "the queen", 1, [K.limb], 3], [DEEP.nest + 60, "the queen", 2, [K.queen], 1], [DEEP.nest + 60, "the queen", 3, [K.queen], 1]] as [number, string, number, number[], number][]) {
  const hit = new Set<string>(); const w = start(A + at, ph), p = createMinePilot(3 + ph); for (let t = 0; t < 120 * 150 && w.scene === "level"; t++) { const m = w.m!; m.hull = 1; step(w, p(w)); for (const e of m.e) if (kinds.includes(e.k as never) && e.hp < e.max * 0.8) hit.add(`${e.k}.${e.mi}`); if (hit.size >= want) break; } say(hit.size >= want, `${name}, part ${ph}: what is weak there can be hit`, [...hit].join(" "));
}
// ── whole flights ──
{
  let won = 0; const all: string[] = [];
  for (let i = 1; i <= N; i++) {
    const w = start(A + FROM), p = createMinePilot(i * 77); let t = 0, was = 0, cp = 0, log = "", hull = 1, ph = -1; const deaths: number[] = [], T0 = w.m!.t; let end = 0;
    for (; t < 120 * 900 && w.scene === "level"; t++) {
      step(w, p(w)); const m = w.m!; if (!m) break; if (m.t - T0 < 5) { w.m!.shield = 1; }
      if (loud && m.hull < hull - 0.01) log += `\n      ${(t / 120).toFixed(1)} s at ${Math.round(m.d - A)}: hull ${m.hull.toFixed(1)}${m.sp?.at ? ` (attack ${m.sp.at})` : ""}`; hull = m.hull;
      if (loud && m.sp?.ph !== undefined && m.sp.ph !== ph) { ph = m.sp.ph; log += `\n      ${(t / 120).toFixed(1)} s: ${m.sp.who === 2 ? "the queen" : "the engine"}, part ${ph}`; }
      if (loud && m.cp !== cp) { cp = m.cp; log += `\n      ${(t / 120).toFixed(1)} s: checkpoint ${cp}`; }
      if (m.deaths > was) { was = m.deaths; deaths.push(Math.round(m.d - A)); if (was >= 3) break; }
      if (m.mode === 4) { end = t; break; }
      if (m.arena && (Math.hypot(w.ship.x, m.d - CAVE.d) > CAVE.r || !Number.isFinite(w.ship.x))) { log += " OUT OF THE CAVERN"; bad++; break; }
    }
    if (end) won++; all.push(`${end ? `won in ${(end / 120).toFixed(0)} s` : `lost at ${Math.round(w.m!.d - A)}, ${(t / 120).toFixed(0)} s`}, ${w.m!.deaths} ships lost${deaths.length ? ` (at ${deaths.join(", ")})` : ""}, ${w.m!.kills} points${log}`);
  }
  for (const q of all) console.log("     ", q); say(won >= Math.ceil(N * 0.6), "somebody who knows it gets through", `${won} of ${N}`);
}
// ── starting again ──
{ let ok = true; for (let cp = 11; cp <= 19; cp++) { const w = start(CHECKPOINTS[cp]); w.m!.cp = cp; for (let i = 0; i < 300; i++) step(w, [0, 0, 0, 0, 0]); respawn(w); const j = JSON.stringify(w); if (/null|NaN/.test(j.replace(/"ev":null/g, "")) || Math.abs(w.m!.d - CHECKPOINTS[cp]) > 1 || w.m!.arena || w.m!.route !== 1) { ok = false; console.log("      ", cp, w.m!.d, w.m!.arena, (j.match(/"[a-z0-9]+":null/i) ?? [])[0]); } const p = createMinePilot(1); for (let i = 0; i < 240; i++) step(w, p(w)); } say(ok, "from every checkpoint it begins anew, as plain numbers"); }
// ── the same again ──
{ const run = () => { const w = start(A + 2900), p = createMinePilot(5); for (let t = 0; t < 120 * 40; t++) step(w, p(w)); return JSON.stringify(w); }; say(run() === run(), "the same flight twice is the same"); }
if (bad) { console.log(`${bad} failed`); env.exit(1); }
