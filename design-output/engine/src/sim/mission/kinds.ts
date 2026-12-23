// kinds.ts — what the later kinds of enemies are (types.ts, K from wasp up): what they take, how large they are, what they count,
// and what moves them. Each is entered here by the file it lives in; foes.ts and player.ts look here. Nothing else is imported,
// so anybody may import it.
import type { World } from "../world.ts";
import type { Enemy } from "./types.ts";
export interface Kind {
  /** what it takes */ hp: number; /** how large: hit within so many metres */ size: number;
  /** a long one: half its hull, met anywhere (player.ts, HULL) */ hull?: { hx: number; hy: number; hz: number };
  /** what it counts (else 1) */ points?: number;
  /** what it does each tick; false: it is gone, without a bang */ move?: (w: World, e: Enemy, live: boolean) => boolean | void;
  /** what really harms it of a hit: how much, by a round (small), a missile, the rail */ takes?: (w: World, e: Enemy, amt: number, by: "round" | "missile" | "rail") => number;
  /** it was shot: what comes of it, after the bang */ died?: (w: World, e: Enemy) => void;
  /** it cannot be aimed at, locked or hit now */ hidden?: (w: World, e: Enemy) => boolean;
  /** it is hit like the others, but nothing helps you to aim at it, and no lock */ quiet?: boolean;
  /** its bang, as large as this (else 1) */ bang?: number;
}
export const KINDS: Record<number, Kind> = {};
