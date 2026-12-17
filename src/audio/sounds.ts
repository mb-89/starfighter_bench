// ─────────────────────────────────────────────────────────────────────────────
// sounds.ts — every one-shot in the game, in one table.
//
// SOUNDS is the cue list AND the mix desk: one row per sound says which recipe
// makes it, how many variants to keep, which group of voices it plays on, and
// how loud it sits. Rebalancing the game is editing the `gain` column.
//
// Nothing in here touches Web Audio: the table and renderSound() run the same
// on the main thread, in the bank's worker, and in Node.
// ─────────────────────────────────────────────────────────────────────────────
import { type Kit, normalize, fade, type Recipe, type Sound } from "./dsp.ts";
import * as weapons from "./sounds-weapons.ts";
import * as world from "./sounds-world.ts";
import * as frigate from "./sounds-frigate.ts";
import * as panel from "./sounds-ui.ts";

/** Every buffer is rendered at this rate; the browser resamples on playback if its own differs. */
export const RENDER_RATE = 48000;
const PEAK = 0.89; // every sound is normalised to this, so `gain` alone decides how loud it plays

/** Voices are limited per group: a group is a set of sounds that may cut each other off. */
export type Group =
  | "gatling" | "weapon" | "ping" | "blast" | "kill" | "hit" | "hostile" | "ship" | "cockpit" | "frigate" | "ui" | "drums";

/** How many voices each group may hold at once (the oldest is cut when a new one needs the seat). */
export const SEATS: Record<Group, number> = {
  gatling: 5, weapon: 4, ping: 2, blast: 5, kill: 4, hit: 5, hostile: 5, ship: 5, cockpit: 4, frigate: 4, ui: 3, drums: 6,
};

export interface SoundDef {
  make: Recipe;
  group: Group;
  /** Playback level. */
  gain: number;
  /** How many different renderings to keep and alternate between. */
  variants: number;
  /** Random pitch spread per play, in cents either way. */
  spread: number;
  /** Shortest time between two plays, in seconds: a burst of events must not stack into a wall. */
  gap: number;
  /** How far it carries: 1 = ordinary, 3 = heard clear across the range. */
  reach: number;
  /** How hard it pushes the score down, 0..1. */
  duck: number;
}

function sound(make: Recipe, group: Group, gain: number, more: Partial<SoundDef> = {}): SoundDef {
  return { make, group, gain, variants: 1, spread: 0, gap: 0, reach: 1, duck: 0, ...more };
}

// Listed in the order they are rendered: what the first seconds of a sortie need comes first.
export const SOUNDS = {
  sortieStart: sound(panel.sortieStart, "ui", 0.5),
  gatling: sound(weapons.gatling, "gatling", 0.46, { variants: 4, spread: 30 }),
  gatlingTail: sound(weapons.gatlingTail, "weapon", 0.3, { variants: 2, spread: 40 }),
  boostKick: sound(world.boostKick, "ship", 0.5),
  boostOff: sound(world.boostOff, "ship", 0.3),
  retroBurst: sound(world.retroBurst, "ship", 0.35),
  roll: sound(world.roll, "ship", 0.5, { variants: 2, spread: 60 }),
  hitTick: sound(world.hitTick, "hit", 0.3, { variants: 4, spread: 80, gap: 0.028 }),
  killSmall: sound(world.killSmall, "kill", 0.6, { variants: 3, spread: 120, reach: 1.6, duck: 0.15 }),
  lockTick: sound(weapons.lockTick, "cockpit", 0.16),
  lockAcquired: sound(weapons.lockAcquired, "cockpit", 0.3, { gap: 0.12 }),
  lockLost: sound(weapons.lockLost, "cockpit", 0.14, { gap: 0.2 }),
  artyLaunch: sound(weapons.artyLaunch, "weapon", 1.0, { variants: 2, spread: 20, duck: 0.8 }),
  ping: sound(weapons.ping, "ping", 0.46, { variants: 3 }),
  artyImpact: sound(weapons.artyImpact, "blast", 1.0, { variants: 3, spread: 60, reach: 3, duck: 1 }),
  artyReady: sound(weapons.artyReady, "weapon", 0.42),
  artyDenied: sound(weapons.artyDenied, "cockpit", 0.3, { gap: 0.06 }),
  phaseSting: sound(panel.phaseSting, "ui", 0.45),
  hint: sound(panel.hint, "ui", 0.2),
  combo: sound(panel.combo, "cockpit", 0.26, { variants: 7 }),
  comboLost: sound(panel.comboLost, "cockpit", 0.2),
  boltZap: sound(world.boltZap, "hostile", 0.34, { variants: 3, spread: 90, gap: 0.035, reach: 2.2 }),
  nearMiss: sound(world.nearMiss, "hostile", 0.5, { variants: 3, spread: 150, gap: 0.05 }),
  shieldHit: sound(world.shieldHit, "ship", 0.85, { variants: 2, spread: 50, duck: 0.7 }),
  shieldLow: sound(world.shieldLow, "cockpit", 0.24),
  shieldWarn: sound(world.shieldWarn, "cockpit", 0.14),
  deflect: sound(world.deflect, "ship", 0.5, { variants: 2, spread: 60 }),
  rocketLaunch: sound(weapons.rocketLaunch, "weapon", 0.75, { variants: 2, spread: 40, duck: 0.4 }),
  rocketImpact: sound(weapons.rocketImpact, "blast", 0.85, { variants: 2, spread: 70, reach: 2.6, duck: 0.8 }),
  rocketRegen: sound(weapons.rocketRegen, "cockpit", 0.3),
  deniedNoLock: sound(weapons.deniedNoLock, "cockpit", 0.24, { gap: 0.1 }),
  deniedEmpty: sound(weapons.deniedEmpty, "cockpit", 0.3, { gap: 0.1 }),
  overheat: sound(weapons.overheat, "weapon", 0.6, { duck: 0.3 }),
  gatlingReady: sound(weapons.gatlingReady, "cockpit", 0.3),
  gatlingDry: sound(weapons.gatlingDry, "cockpit", 0.3, { gap: 0.08 }),
  coolTick: sound(weapons.coolTick, "hit", 0.1, { variants: 3, spread: 200 }),
  energyEmpty: sound(world.energyEmpty, "ship", 0.35),
  pauseBlip: sound(panel.pauseBlip, "ui", 0.3, { variants: 2 }),
  killMedium: sound(world.killMedium, "kill", 0.75, { variants: 2, spread: 90, reach: 1.9, duck: 0.3 }),
  ricochet: sound(world.ricochet, "hit", 0.3, { variants: 3, spread: 120, gap: 0.045, reach: 1.6 }),
  rockHit: sound(world.rockHit, "hit", 0.3, { variants: 3, spread: 150, gap: 0.03 }),
  rockBreak: sound(world.rockBreak, "kill", 0.6, { variants: 2, spread: 100, reach: 1.6 }),
  killMine: sound(world.killMine, "kill", 0.4, { reach: 1.6 }),
  blast: sound(world.blast, "blast", 0.8, { variants: 2, spread: 80, reach: 2.2, duck: 0.6 }),
  orbThrum: sound(world.orbThrum, "hostile", 0.45, { variants: 2, spread: 60, gap: 0.05, reach: 2.2 }),
  killLarge: sound(world.killLarge, "kill", 0.9, { variants: 2, spread: 60, reach: 2.4, duck: 0.7 }),
  playerDeath: sound(world.playerDeath, "ship", 1.0, { duck: 1 }),
  respawn: sound(world.respawn, "ship", 0.5),
  kick: sound(panel.kick, "drums", 0.5),
  hat: sound(panel.hat, "drums", 0.12),
  rim: sound(panel.rim, "drums", 0.16),
  tom: sound(panel.tom, "drums", 0.45),
  klaxon: sound(frigate.klaxon, "frigate", 0.5),
  frigateArrive: sound(frigate.frigateArrive, "frigate", 1.0, { duck: 1 }),
  lanceCharge: sound(frigate.lanceCharge, "frigate", 0.5, { reach: 3 }),
  lanceFire: sound(frigate.lanceFire, "frigate", 0.9, { reach: 3, duck: 0.8 }),
  lanceEnd: sound(frigate.lanceEnd, "frigate", 0.5, { reach: 3 }),
  vent: sound(frigate.vent, "frigate", 0.6, { reach: 3 }),
  coreExposed: sound(frigate.coreExposed, "cockpit", 0.22),
  shutterShut: sound(frigate.shutterShut, "frigate", 0.5, { reach: 3 }),
  frigateBreakup: sound(frigate.frigateBreakup, "frigate", 0.8, { reach: 4, duck: 1 }),
  frigateDeath: sound(frigate.frigateDeath, "frigate", 1.0, { reach: 4, duck: 1 }),
  frigateEscape: sound(frigate.frigateEscape, "frigate", 0.8, { reach: 4, duck: 0.6 }),
  debrief: sound(panel.debrief, "ui", 0.45, { variants: 4 }),
} satisfies Record<string, SoundDef>;

export type SoundName = keyof typeof SOUNDS;
export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];

/** One rendering job: [which sound, which variant]. */
export type Job = [SoundName, number];

/** Every job, in rendering order: each sound's first variant before anybody's second, so nothing stays silent for long. */
export function renderOrder(): Job[] {
  const jobs: Job[] = [];
  const most = Math.max(...SOUND_NAMES.map((n) => SOUNDS[n].variants));
  for (let v = 0; v < most; v++) for (const name of SOUND_NAMES) if (v < SOUNDS[name].variants) jobs.push([name, v]);
  return jobs;
}

function seedOf(name: string, variant: number): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return (h + variant * 7919) >>> 0;
}

/** Compute one variant of one sound. The same name and variant always give the same samples. */
export function renderSound(kit: Kit, name: SoundName, variant: number): Sound {
  const s = SOUNDS[name].make(kit.reseed(seedOf(name, variant)), variant);
  return fade(normalize(s, PEAK), RENDER_RATE, 0, 0.004);
}
