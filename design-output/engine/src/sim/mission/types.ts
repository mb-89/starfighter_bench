// types.ts — the mission's state: plain JSON inside the world, so the recorder can
// clone it and a replay is exact. Positions are (x, y, d): d is distance along the rail;
// what is ahead of you by r is drawn at z = −r.

/** Enemy kinds. */
export const K = { interceptor: 0, swarmer: 1, turret: 2, platform: 3, frigate: 4, emitter: 5, core: 6, rock: 7 } as const;
/** Shot kinds: small arms, heavy gun, and the two charged ones (polarity 0 blue, 1 violet). */
export const S = { small: 0, heavy: 1, blue: 2, violet: 3 } as const;
/** Effects. The renderer draws them as functions of their age, the sound plays once per id. */
export const F = {
  boom: 0, bigBoom: 1, spark: 2, flak: 3, shieldHit: 4, hullHit: 5, rail: 6, absorb: 7, crash: 8, breach: 9, coreDeath: 10, giant: 11, deflect: 12, launch: 13, armour: 14,
  // heard, not seen
  flick: 30, overload: 31, overheat: 32, cooled: 33, lock: 34, ping: 35, polarity: 36, noShield: 37, salvage: 38, tipOpen: 39, dead: 40, respawn: 41, roll: 42, telegraph: 43, win: 44, enemyShot: 45, railCharge: 46, empty: 47, flakWarn: 48,
} as const;

export interface Enemy {
  id: number; k: number;
  x: number; y: number; d: number; vx: number; vy: number; vd: number; px: number; py: number; pd: number;
  hp: number; max: number;
  t: number; // ticks alive
  s: number; // state (kind's own)
  par: number; mi: number; // parent id and mount, for turrets (−1: none)
  yaw: number; // which way it points: 0 along with you, π toward you
  shot?: number; // the last time it fired
  pol: number; cd: number; // cooldown to the next shot; burst left in `n`
  n: number;
  hit: number; // mission tick of the last hit (flash)
  path: number; ox: number; oy: number; // which path, and where its formation slot is
  tr: number[]; // where it was: x, y, d … (the ping shows it)
}
export interface Shot { x: number; y: number; d: number; vx: number; vy: number; vd: number; k: number; t: number; id: number }
export interface Bolt { x: number; y: number; d: number; vx: number; vy: number; vd: number; t: number; dmg: number; g: number; hv: number }
export interface Rocket { x: number; y: number; d: number; vx: number; vy: number; vd: number; t: number; to: number; cell: number; tr: number[] }
export interface Salvage { x: number; y: number; d: number; vx: number; vy: number; vd: number; t: number; tx: number; ty: number; td: number; back: number; pay: [number, number, number]; big: number }
export interface Fx { id: number; k: number; x: number; y: number; d: number; vx: number; vy: number; vd: number; t: number; s: number; a: number; b: number; c: number }

/** Shares of the power: drives, shields, weapons; they always add up to 1. */
export type Split = [number, number, number];

export interface Mission {
  t: number; // mission ticks (deaths included)
  d: number; pd: number;
  seed: number; ids: number;
  next: number; // next event in the level's script
  cp: number; // checkpoint reached
  mode: number; // 0 play, 1 dead, 2 boss, 3 escape, 4 won
  mt: number; // ticks in this mode
  pb: number; // last tick's buttons
  // aim: tangents from the ship's nose, right and up; `on` = id of the target the guns lead (−1 none)
  // gx, gy: where the guns are to point, the same way: at the target they lead, else at the aim point
  aim: { x: number; y: number; px: number; py: number; on: number; gx: number; gy: number; pgx: number; pgy: number };
  // power
  pw: Split; last: Split; hold: number; chord: number; free: number; // free: the point is being moved by steering
  /** the ship's shape follows the split, with some lag: drives, shields, weapons, rail (0…1) */
  shape: [number, number, number, number];
  /** the wings and the guns know two places only, and swing from one to the other: wings 0 closed, 1 open (drives in
   *  overload); guns 0 stowed (all in the drives or the shields: they do not fire then), 1 out */
  wings: number; arms: number;
  boost: number; shield: number; heat: number; // relative, 0…1 of their share
  dry: number; // boost ran out: needs a little charge before it lights again
  jam: number; // overheated: locked until cool
  quiet: number; // ticks since the shield was last hit
  // how the ship lies (yaw to the left, pitch up; the roll is ship.roll), how fast it turns, and the acceleration it
  // is given: right, up, and of yaw, pitch and roll. The thrusters show that
  nose: { yaw: number; pitch: number; pyaw: number; ppitch: number; wy: number; wp: number; wr: number }; acc: number[]; pacc: number[];
  hull: number; inv: number; red: number; // red: ticks of a hit on the hull still to be seen
  shake: number;
  gun: number; gi: number; shots: number; // ticks to the next round, which gun, rounds fired
  rail: number; // ticks the shield button has been held (0: up)
  pol: number; polT: number;
  mis: number; ping: number; locks: number[]; lockT: number; launchT: number; dwell: number; dwellId: number;
  e: Enemy[]; b: Shot[]; p: Bolt[]; r: Rocket[]; dr: Salvage[]; fx: Fx[];
  kills: number; deaths: number; kcp: number; // kcp: kills when the checkpoint was reached
  rk: number[]; // rocks shot: index, hits, index, hits … (3 hits: gone)
  boss: { phase: number; t: number; a: number; pa: number; open: number; popen: number; beam: number; ray: number; pray: number; hp: number };
  fire: number; // the escape: how far behind you the fire is
  zone: number; // which tip may be used here: −1 none, 0 drives, 1 shields, 2 weapons, 3 shields and weapons (the reactor)
  broke: number; // the throat's plate is broken (tick)
  used: number; // bitmask of what the pilot has done once (hints go away)
  /** the danger the level holds right now (0 none, 2 needs shields, 3 weapons, 4 drives), for how
   *  long, for how long your power has been right for it (0: it is not), and the ship it belongs to (−1: the level) */
  risk: number; riskT: number; safeT: number; rid: number;
  hint: number; hintT: number; // what you still have to do: the danger while it is not dealt with, else a key to learn
  flak: number; // density of the flak here, 0…1
}
/** Ships for one level. Losing the last one ends it. */
export const SHIPS = 3;
export const USED = { fire: 1, power: 2, missile: 4, rail: 8, boost: 16, polarity: 32, flickS: 64, flickD: 128, flickW: 256 } as const;
