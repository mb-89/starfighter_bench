// worker.ts — one background thread of the track workshop: it drives, so that the page never waits.
import { lap, LINES, measure, SKILL, solo } from "../../src/sim/mission/driver.ts";
import type { Draft, Stretch } from "../../src/sim/mission/draft.ts";

export type Who = keyof typeof SKILL;
export type Job = { kind: "measure"; q: Stretch } | { kind: "solo"; q: Stretch; tier: number; who: Who; n: number } | { kind: "lap"; d: Draft; tier: number[]; who: Who; seed: number };
export type Done = { tier: number; late: number } | { miss: number } | { hit: boolean[] };
self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job: j } = e.data; let out: Done;
  if (j.kind === "measure") out = measure(j.q);
  else if (j.kind === "solo") { let c = 0; for (let i = 0; i < j.n; i++) c += +solo(j.q, j.tier, SKILL[j.who], i + 1, [0.3, 0.6][i % 2]); out = { miss: c / j.n }; }
  else out = { hit: lap(j.d, j.tier, j.who, j.seed, j.who === "machine" ? LINES[(j.seed - 1) % 4] : [0.3, 0.6][j.seed % 2]).hit };
  (self as unknown as Worker).postMessage({ id, out });
};
