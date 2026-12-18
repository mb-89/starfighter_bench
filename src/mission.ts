// ─────────────────────────────────────────────────────────────────────────────
// mission.ts — the mission, as data. The director (systems/director.ts) walks
// this list top to bottom. Edit a line, save, and the next run plays your edit.
//
//   sector   start a sector (also the checkpoint you respawn at)
//   say      radio line
//   wave     spawn a formation (see FORMATIONS in director.ts)
//   clear    wait until the wave is dead or gone (or the timeout passes)
//   wait     wait N seconds
//   field    asteroid / mine density, in metres between spawns (0 = off)
//   rings    a run of slip-rings to thread for bonus + boost energy
//   gate     a slipgate arrives; flying through it jumps to the next sector
//   boss     the Archon
//   loop     jump back to step 0 (attract mode only)
// ─────────────────────────────────────────────────────────────────────────────

export type Formation =
  | "sweepL" | "sweepR" | "vee" | "wall" | "cork" | "pincer"
  | "behind" | "gunship" | "gunships" | "escort";

export type Step =
  | { op: "sector"; id: number }
  | { op: "say"; who: string; text: string }
  | { op: "wave"; f: Formation; n?: number; y?: number }
  | { op: "clear"; timeout: number }
  | { op: "wait"; t: number }
  | { op: "field"; ast?: number; mine?: number }
  | { op: "rings"; n: number }
  | { op: "gate" }
  | { op: "boss" }
  | { op: "bossWait" }
  | { op: "loop" };

export interface SectorDef {
  name: string;
  sub: string;
}

export const SECTORS: SectorDef[] = [
  { name: "SHATTER BELT", sub: "SECTOR 01 — OUTER PICKETS" },
  { name: "THE BONEYARD", sub: "SECTOR 02 — FLEET GRAVE" },
  { name: "EMBER GATE", sub: "SECTOR 03 — THE ARCHON" },
];

const TOWER = "TOWER";
const WING = "KESTREL 2";

export const MISSION: Step[] = [
  // ── SECTOR 01 — learn the ship while things are still polite ──
  { op: "sector", id: 0 },
  { op: "wait", t: 2.2 },
  { op: "say", who: TOWER, text: "Kestrel One, you are clear of the carrier. Picket drones ahead. Weapons free." },
  { op: "field", ast: 46 },
  { op: "wait", t: 2.5 },
  { op: "wave", f: "sweepL", n: 5, y: 3 },
  { op: "clear", timeout: 9 },
  { op: "wave", f: "sweepR", n: 5, y: -3 },
  { op: "clear", timeout: 9 },
  { op: "say", who: WING, text: "Watch your heat. Feather the trigger and the gatling never locks." },
  { op: "wave", f: "vee", n: 5 },
  { op: "clear", timeout: 14 },
  { op: "field", ast: 26 },
  { op: "say", who: TOWER, text: "Rocks thickening. Sweep your nose across targets to paint them, then loose rockets." },
  { op: "wave", f: "wall", n: 6 },
  { op: "clear", timeout: 15 },
  { op: "wave", f: "sweepL", n: 4, y: -5 },
  { op: "wave", f: "sweepR", n: 4, y: 6 },
  { op: "clear", timeout: 10 },
  { op: "say", who: WING, text: "Bandits coming up behind us. They'll overshoot. Punish it." },
  { op: "wave", f: "behind", n: 2 },
  { op: "wait", t: 3 },
  { op: "wave", f: "vee", n: 4 },
  { op: "clear", timeout: 20 },
  { op: "say", who: TOWER, text: "That shell in your belly bay takes five seconds to load. Make each one count." },
  { op: "wave", f: "pincer", n: 6 },
  { op: "clear", timeout: 14 },
  { op: "wave", f: "cork", n: 7 },
  { op: "wave", f: "behind", n: 1 },
  { op: "clear", timeout: 16 },
  { op: "wave", f: "wall", n: 6, y: 2 },
  { op: "wave", f: "sweepL", n: 4, y: 8 },
  { op: "clear", timeout: 15 },
  { op: "field", ast: 0 },
  { op: "say", who: TOWER, text: "Slipgate is live. Thread the rings and carry the speed through." },
  { op: "rings", n: 6 },
  { op: "wait", t: 6.5 },
  { op: "gate" },

  // ── SECTOR 02 — mines, heavies, and less room ──
  { op: "sector", id: 1 },
  { op: "wait", t: 1.5 },
  { op: "say", who: TOWER, text: "This is where the Ninth Fleet died. The mines are still awake." },
  { op: "field", mine: 150, ast: 70 },
  { op: "wait", t: 3 },
  { op: "say", who: WING, text: "Clustered mines. One heavy shell in the middle and the whole field goes." },
  { op: "wave", f: "pincer", n: 6 },
  { op: "clear", timeout: 15 },
  { op: "wave", f: "gunship" },
  { op: "wave", f: "sweepL", n: 4, y: 7 },
  { op: "clear", timeout: 18 },
  { op: "field", mine: 110, ast: 60 },
  { op: "wave", f: "behind", n: 3 },
  { op: "wait", t: 4 },
  { op: "wave", f: "cork", n: 9 },
  { op: "clear", timeout: 18 },
  { op: "wave", f: "wall", n: 7 },
  { op: "wave", f: "sweepR", n: 5, y: -7 },
  { op: "clear", timeout: 15 },
  { op: "say", who: TOWER, text: "Two gunships with escort. Roll through their fire and it goes back where it came from." },
  { op: "wave", f: "gunships" },
  { op: "wave", f: "escort", n: 4 },
  { op: "clear", timeout: 24 },
  { op: "field", mine: 90, ast: 50 },
  { op: "wave", f: "cork", n: 8 },
  { op: "wave", f: "behind", n: 2 },
  { op: "clear", timeout: 16 },
  { op: "wave", f: "vee", n: 5, y: 2 },
  { op: "wave", f: "pincer", n: 4 },
  { op: "wait", t: 5 },
  { op: "wave", f: "behind", n: 3 },
  { op: "clear", timeout: 18 },
  { op: "field", mine: 0, ast: 0 },
  { op: "say", who: WING, text: "Second gate ahead. Whatever killed the Ninth is on the other side." },
  { op: "rings", n: 7 },
  { op: "wait", t: 7 },
  { op: "gate" },

  // ── SECTOR 03 — the Archon ──
  { op: "sector", id: 2 },
  { op: "wait", t: 2.5 },
  { op: "say", who: TOWER, text: "Massive signature on the far side of that screen. Break through it." },
  { op: "wave", f: "vee", n: 5 },
  { op: "wave", f: "sweepL", n: 4, y: 8 },
  { op: "clear", timeout: 12 },
  { op: "wave", f: "gunship", y: 2 },
  { op: "wave", f: "escort", n: 4 },
  { op: "wave", f: "behind", n: 2 },
  { op: "clear", timeout: 22 },
  { op: "say", who: TOWER, text: "Kestrel One, that is the Archon. It is turning toward you." },
  { op: "wait", t: 2 },
  { op: "boss" },
  { op: "wait", t: 5 },
  { op: "say", who: WING, text: "Core is shielded. Kill the four pods on the ring first." },
  { op: "bossWait" },
];

// The title-screen demo: an endless, gentle loop for the bot to show off in.
export const ATTRACT: Step[] = [
  { op: "sector", id: 0 },
  { op: "field", ast: 30 },
  { op: "wait", t: 1.5 },
  { op: "wave", f: "vee", n: 5 },
  { op: "clear", timeout: 12 },
  { op: "wave", f: "sweepL", n: 5, y: 2 },
  { op: "wave", f: "behind", n: 2 },
  { op: "clear", timeout: 12 },
  { op: "wave", f: "wall", n: 6 },
  { op: "clear", timeout: 12 },
  { op: "wave", f: "cork", n: 8 },
  { op: "wave", f: "sweepR", n: 5, y: -2 },
  { op: "clear", timeout: 12 },
  { op: "wave", f: "gunship" },
  { op: "wave", f: "escort", n: 4 },
  { op: "clear", timeout: 16 },
  { op: "loop" },
];

export const SCRIPTS: Step[][] = [MISSION, ATTRACT];

/** Step index where a sector begins (the respawn point). */
export function sectorStart(sector: number): number {
  const i = MISSION.findIndex((s) => s.op === "sector" && s.id === sector);
  return i < 0 ? 0 : i;
}
