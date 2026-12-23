// mine.ts — the mine (npm run test:mine): somebody who knows it flies the whole way once, from its beginning to the end, and wins; it is
// about as long as it should be; and from each of its checkpoints it begins anew.   VERBOSE=1: what happened where    SEED=n: another flight
import { step, worldAt } from "../src/sim/step.ts";
import { jumpTo, respawn } from "../src/sim/mission/index.ts";
import { CHECKPOINTS } from "../src/sim/mission/level1.ts";
import { MINE } from "../src/sim/mission/spurs.ts";
import { CAVE } from "../src/sim/mission/mine.ts";
import { createMinePilot } from "./minepilot.ts";
import { handle } from "../src/sim/mission/handling.ts"; if (process.env.HANDLING) handle(process.env.HANDLING); // jet, before: with another way to handle (docs/HANDLING.md)

const A = MINE.at, env = (globalThis as unknown as { process: { env: Record<string, string>; exit(n: number): void } }).process, loud = !!env.env.VERBOSE; let bad = 0;
const say = (ok: boolean, what: string, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what, more); }, start = (d: number) => { const w = worldAt("level", 0); jumpTo(w, d, 1); return w; };

{
  const w = start(A), p = createMinePilot(+(env.env.SEED ?? 1) * 77), deaths: number[] = []; let t = 0, end = 0, cp = 0, ph: number | undefined, out = false; const met = new Set<string>();
  for (; t < 120 * 900 && w.scene === "level"; t++) {
    step(w, p(w)); const m = w.m!, sec = (t / 120).toFixed(1); if (m.mode === 4) { end = t / 120; break; }
    if (m.arena && !(Math.hypot(w.ship.x, m.d - CAVE.d) < CAVE.r)) out = true;
    if (m.sp?.ph !== ph) { ph = m.sp?.ph; if (ph !== undefined) { const who = m.sp!.who === 2 ? "the queen" : "the engine"; met.add(`${who} ${ph}`); if (loud) console.log(`      ${sec} s: ${who}, part ${ph}`); } }
    if (loud && m.cp !== cp) console.log(`      ${sec} s: checkpoint ${m.cp}`); cp = m.cp;
    if (m.deaths > deaths.length) { deaths.push(Math.round(m.d - A)); if (loud) console.log(`      ${sec} s: a ship lost at ${deaths.at(-1)}`); if (deaths.length > 2) break; }
  }
  say(end > 0, "somebody who knows it gets through", end ? `${end.toFixed(0)} s, ${deaths.length} ships lost${deaths.length ? ` at ${deaths.join(", ")}` : ""}, ${w.m!.kills} points` : `lost at ${Math.round((w.m?.d ?? A) - A)} after ${(t / 120).toFixed(0)} s`);
  say(end > 420 && end < 720, "it is as long as the other ending, about"); say(!out, "nobody leaves the cavern through its wall"); say(["the engine 1", "the engine 2", "the queen 1", "the queen 2", "the queen 3"].every((q) => met.has(q)), "both that wait there were fought, each part", [...met].join(", "));
}
{
  let wrong = ""; for (let cp = 11; cp <= 19; cp++) { const w = start(CHECKPOINTS[cp]); w.m!.cp = cp; for (let i = 0; i < 300; i++) step(w, [0, 0, 0, 0, 0]); respawn(w); if (/null|NaN/.test(JSON.stringify(w).replace(/"ev":null/g, "")) || Math.abs(w.m!.d - CHECKPOINTS[cp]) > 1 || w.m!.arena || w.m!.route !== 1) wrong += ` ${cp}`; }
  say(!wrong, "from every checkpoint it begins anew, as plain numbers", wrong);
}
if (bad) { console.log(`${bad} failed`); env.exit(1); }
