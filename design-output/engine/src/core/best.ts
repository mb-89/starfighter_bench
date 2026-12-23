// best.ts — your best times on the training ground, kept on this device: the canyon run and the four ducts (sim/mission/course.ts).
// The simulation only knows the run it has just clocked; replays must not depend on what is kept here.
import type { Mission } from "../sim/mission/types.ts";

const LS = "sf-engine.best"; let times: Record<string, number> = {}, seen = "";
try { times = JSON.parse(localStorage.getItem(LS) || "{}") || {}; } catch { /* no storage */ }
/** Counts up whenever a best time changes: who shows them, draws them anew. */
export let version = 0;
/** The last run that was a new best: which, and the tick it ended at. */
export const record = { run: -1, when: -1 };
/** Ticks (120 a second); 0: none yet. */
export const best = (run: number): number => { const t = times[run]; return typeof t === "number" && t > 0 ? t : 0; };
/** Once a frame: a run was finished. */
export function note(m: Mission): void {
  const c = m.co; if (!c || c.done < 0) { seen = ""; return; } const k = `${c.done} ${c.when} ${c.time}`; if (k === seen) return; seen = k;
  const b = best(c.done); if (c.time <= 0 || (b && b <= c.time)) return; times[c.done] = c.time; record.run = c.done; record.when = c.when; version++;
  try { localStorage.setItem(LS, JSON.stringify(times)); } catch { /* ignore */ }
}
/** As on a clock: 0:35.75 */
export const clock = (ticks: number): string => { const s = Math.floor((ticks / 120) * 100) / 100, k = Math.floor(s / 60); return `${k}:${(s - k * 60).toFixed(2).padStart(5, "0")}`; };
