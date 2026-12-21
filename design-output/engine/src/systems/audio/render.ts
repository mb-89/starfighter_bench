// render.ts — one list of everything there is to compute, for the worker, the page and Node.
import { KIT, room } from "./kit.ts";
import { SCORE } from "./music.ts";
import type { Buf } from "./dsp.ts";
export interface Job { key: string; run: () => Buf[] }
// the order they are made in: what the first seconds of a mission need comes first
const LATE = ["breach", "coreDeath", "giant", "win", "m.boss", "m.escape"], late = (k: string) => LATE.findIndex((l) => k.startsWith(l));
const ALL: Job[] = [
  ...KIT.flatMap((r) => Array.from({ length: r.variants ?? 1 }, (_, v) => ({ key: `${r.id}.${v}`, run: () => r.make(v) }))),
  { key: "room.metal", run: () => room("metal") }, { key: "room.open", run: () => room("open") },
  ...SCORE.map((l) => ({ key: `m.${l.id}`, run: l.make })),
];
export const JOBS = ALL.map((j, i) => ({ j, i })).sort((a, b) => late(a.j.key) - late(b.j.key) || a.i - b.i).map((q) => q.j);
