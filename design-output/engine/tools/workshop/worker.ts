// worker.ts — one background thread of the track workshop: it drives, so that the page never waits.
import { known, lap, LINES, SKILL, solo } from "../../src/sim/mission/driver.ts";
import type { Draft, Stretch } from "../../src/sim/mission/draft.ts";
import { course, type Free, type Made, order, type Wish } from "../../src/sim/mission/maker.ts";
import { use } from "../../src/sim/mission/models.ts";
import { colour, least } from "../../src/sim/mission/metric.ts";

export type Who = keyof typeof SKILL;
export type Job = { kind: "known"; q: Stretch; tier: number; before: number; after: number } | { kind: "order"; q: Stretch; tool: number; hard: number; free: Free } | { kind: "course"; wish: Wish } | { kind: "colour"; q: Stretch } | { kind: "solo"; q: Stretch; tier: number; who: Who; n: number } | { kind: "lap"; d: Draft; tier: number[]; who: Who; seed: number };
export type Done = { tool: number; stick: number } | { made: Made | null } | { way: Stretch[] } | { tier: number; late: number; window: number } | { miss: number } | { hit: boolean[] };
self.onmessage = (e: MessageEvent<{ id: number; job: Job; model: string }>) => {
  const { id, job: j } = e.data; let out: Done; use(e.data.model);
  if (j.kind === "colour") { const c = colour(j.q); out = { tier: c.tier, late: c.late, window: least(c) }; }
  else if (j.kind === "order") out = { made: order(j.q, j.tool, j.hard, j.free) };
  else if (j.kind === "course") out = { way: course(j.wish) };
  else if (j.kind === "known") out = known(j.q, j.tier, j.before, j.after);
  else if (j.kind === "solo") { let c = 0; for (let i = 0; i < j.n; i++) c += +solo(j.q, j.tier, SKILL[j.who], i + 1, [0.3, 0.6][i % 2]); out = { miss: c / j.n }; }
  else out = { hit: lap(j.d, j.tier, j.who, j.seed, j.who === "machine" ? LINES[(j.seed - 1) % 4] : [0.3, 0.6][j.seed % 2]).hit };
  (self as unknown as Worker).postMessage({ id, out });
};
