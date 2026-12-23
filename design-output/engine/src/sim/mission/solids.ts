// solids.ts — what one can fly into, and how the doors and rocks among it are made. The level's own ones: level1.ts, mine.ts, saucer.ts.
/** Things you can hit. `mv`: slides along x or y by amp·sin(w·t + ph), t in seconds of the mission. */
export interface Solid { t: "box" | "beam" | "door" | "rock" | "bow" | "stern" | /** drawn by whoever put it there */ "own"; d: number; hd: number; x: number; y: number; hw: number; hh: number; /** a door that stands far open once all the relays are gone (saucer.ts) */ gives?: number;  r?: number; rot?: number; mv?: { ax: "x" | "y"; amp: number; w: number; ph: number }; /** this one is no container (relays.ts): shot open, one can fly through */ odd?: boolean; seed?: number;
  /** in the mine (mine.ts): what it is there; systems/level/mineway.ts draws it. A slit is met in mineplay.ts */ mine?: "jaw" | "skip" | "strut" | "slit" | "fallen" | "gate" }

export function rngOf(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A pair of blast door halves leaving a gap (centre g, half height h), across x or y. */
export function doors(d: number, g: number, h: number, across: "x" | "y", mv?: Solid["mv"]): Solid[] {
  const half = 37, far = g + h + half, low = g - h - half;
  return across === "y"
    ? [{ t: "door", d, hd: 5, x: 0, y: far, hw: 61, hh: half, rot: 2, mv }, { t: "door", d, hd: 5, x: 0, y: low, hw: 61, hh: half, rot: 0, mv }]
    : [{ t: "door", d, hd: 5, x: far, y: 0, hw: half, hh: 61, rot: 1, mv }, { t: "door", d, hd: 5, x: low, y: 0, hw: half, hh: 61, rot: 3, mv }];
}

