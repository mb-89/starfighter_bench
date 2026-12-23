// guard.ts — what the search may not trade for better marks (.claude/skills/tune-handling/SKILL.md, "What must stay"), as test:ways looks at it: left alone, the
// canyon throws you wide and is slow; steering well pays, boosting too. 0: all of it holds, with a little to spare; more: how much is missing.
import { hands, ship, trip, type Hands } from "../hands.ts"; import { GO, RUN, STOP } from "../../src/sim/mission/canyon.ts"; import { spot } from "../../src/sim/mission/line.ts";
export function guard(): number {
  const canyon = (h: Hands) => { const q = spot(RUN, 60); return trip(ship(q.x, q.y, q.z, q.to), RUN, h, GO, STOP, 60); }, miss = (v: number, want: number, unit: number) => Math.max(0, (want - v) / unit);
  const alone = canyon({ x: 0, y: 0 }), eye = canyon({}), cut = canyon({ cut: 0.6 }), fast = canyon({ boost: true }), both = canyon({ boost: true, cut: 0.6 });
  return Math.min(6, miss(alone.sec || 60, eye.sec + 0.8, 0.5) + miss(-alone.inner, 0.45, 0.1) + miss(alone.aside, 1, 0.1) + miss(eye.sec - cut.sec, 0.75, 0.3) + miss(fast.sec - both.sec, 0.06, 0.3) + miss(both.inner - fast.inner, 0.25, 0.1) + miss(eye.inner - fast.inner, 0.2, 0.1) + 3 * (alone.deaths + eye.deaths + cut.deaths + fast.deaths + both.deaths) + eye.hits + cut.hits);
}
