// types.ts — the mission's state: plain JSON inside the world, so the recorder can
// clone it and a replay is exact. Positions are (x, y, d): d is distance along the rail;
// what is ahead of you by r is drawn at z = −r.

/** Enemy kinds. */
export const K = { interceptor: 0, swarmer: 1, turret: 2, platform: 3, frigate: 4, emitter: 5, core: 6, rock: 7, gunship: 8, rocket: 9, hunter: 10, plate: 11, node: 12, spine: 13, pod: 14, debris: 15, cell: 16, battery: 17, flakgun: 18, /** an armoured panel on a ship's hull, and what it covers: weak.ts */ hatch: 20, vital: 21, /** a cruiser: only as a wreck; what clasps its reactor, and the reactor itself (standing.ts) */ cruiser: 19, clamp: 22, reactor: 23,
  /** from here on: what each is and does is entered in kinds.ts. The quick one of the quiet field (wasp.ts); the carrier's relays (saucerplay.ts); 30 … 39 the mine's, 40 … 49 the saucer's */ wasp: 24, relay: 25, cover: 26, /** the mine: its engine (digger.ts), the machines on its walls (mineplay.ts), and what lies at its bottom (queen.ts, deepplay.ts) */ arm: 31, limb: 32, heart: 33, brood: 34, head: 35, egg: 36, queen: 37, fold: 38, veil: 39, you: 99 } as const;
/** Shot kinds: small arms, heavy gun, and the two charged ones (polarity 0 blue, 1 violet). */
export const S = { small: 0, heavy: 1, blue: 2, violet: 3 } as const;
/** Effects. The renderer draws them as functions of their age, the sound plays once per id. */
export const F = {
  boom: 0, bigBoom: 1, spark: 2, flak: 3, shieldHit: 4, hullHit: 5, rail: 6, absorb: 7, crash: 8, breach: 9, coreDeath: 10, giant: 11, deflect: 12, launch: 13, armour: 14,
  // heard, not seen
  flick: 30, overload: 31, overheat: 32, cooled: 33, lock: 34, ping: 35, polarity: 36, noShield: 37, salvage: 38, tipOpen: 39, dead: 40, respawn: 41, roll: 42, telegraph: 43, win: 44, enemyShot: 45, attach: 49, relay: 50, railCharge: 46, empty: 47, flakWarn: 48,
} as const;

export interface Enemy {
  /** it launches from here: x, y, d, and how long until its path begins (s) */ fr?: number[];
  id: number; k: number;
  x: number; y: number; d: number; vx: number; vy: number; vd: number; px: number; py: number; pd: number;
  hp: number; max: number;
  t: number; // ticks alive
  s: number; // state (kind's own)
  par: number; mi: number; // parent id and mount, for turrets (−1: none)
  yaw: number; // which way it points: 0 along with you, π toward you
  shot?: number; // the last time it fired
  on?: number; // a turret on a cruiser's deck: which one
  pol: number; cd: number; // cooldown to the next shot; burst left in `n`
  n: number;
  hit: number; // mission tick of the last hit (flash)
  path: number; ox: number; oy: number; // which path, and where its formation slot is
  tr: number[]; // where it was: x, y, d … (the ping shows it)
  ax?: number; // for the later kinds' own use
}
export interface Shot { x: number; y: number; d: number; vx: number; vy: number; vd: number; k: number; t: number; id: number }
export interface Bolt { x: number; y: number; d: number; vx: number; vy: number; vd: number; t: number; dmg: number; g: number; hv: number;
  /** the how many-th round it is: every fifth from each barrel burns brighter */ n: number }
export interface Rocket { x: number; y: number; d: number; vx: number; vy: number; vd: number; t: number; to: number; cell: number; tr: number[] }
export interface Salvage { x: number; y: number; d: number; vx: number; vy: number; vd: number; t: number; tx: number; ty: number; td: number; back: number; pay: [number, number, number]; big: number }
/** What a killed ship leaves: where and when (tick t), its true speed (m/s along x, y, d), which way it breaks (0 something
 *  shot off, 1 in the middle, 2 blown apart), and what says how it lay (lie.ts). Only seen, never met.
 *  A turret: yaw where its head pointed, ey up or down, free 1: on something that moves about. A rock: ex its size, ox its seed. You: ex, yaw, ox your pitch, yaw, roll. */
export interface Dead { id: number; k: number; x: number; y: number; d: number; vx: number; vy: number; vd: number; t: number; way: number; ex: number; ey: number; yaw: number; ox: number; free: 0 | 1 | 2; /** how much larger than usual it was drawn */ sc?: number; /** on the way down: how deep in the air (0 … 1). Its pieces are slowed and fall there */ air?: number }
/** Seconds a wreck is kept, and how many at once. */
export const WRECKS = { life: 16, long: 40, most: 40 }; // (long: a cruiser's)
export interface Fx { id: number; k: number; x: number; y: number; d: number; vx: number; vy: number; vd: number; t: number; s: number; a: number; b: number; c: number }

/** Shares of the power: drives, shields, weapons; they always add up to 1. */
export type Split = [number, number, number];

export interface Mission {
  /** Which way you are on (spurs.ts): 0 the main one, 1 the mine's, 2 the saucer's; what is left of the turn of your eyes from one to the other */
  route: number; veer: number;
  /** Of the enemies in the asteroid field: how many came, how many you have shot; and as it was at the checkpoint */
  tl: [number, number]; ktl: [number, number];
  /** The trace that leads to the mine: 0 there is none, else 1; and how well you have hold of it, 0 … 1 (ping.ts) */
  trail: number; scent: number; kscent: number[];
  /** The ping's waves under way: for each the tick it left, and from where (x, y, d) */ pg: number[];
  /** The carrier's relays you have shot, a bit each (saucer.ts) */ rl: number; /** the tick the last one went; and those at which the odd crate and the plate were shot open (relays.ts) */ rt: number; cov: number[];
  /** Sliding over the hangar's deck (deck.ts): whether, how much (0…1) */ on: number; deck: number; pdeck: number;
  /** For the mine and the saucer, theirs alone (mineplay.ts, saucerplay.ts); begun anew at every start */ sp?: Record<string, number>;
  t: number; // mission ticks (deaths included)
  d: number; pd: number;
  seed: number; ids: number;
  next: number; // next event in the level's script
  cp: number; // checkpoint reached
  mode: number; // 0 play, 1 dead, 2 the reactor, 3 escape, 4 over (you have won), 5 the way down
  /** How far you look to the left of where the rail heads (sim/mission/see.ts), and a tick ago. */
  look: number; plook: number; wy: number; // wy: how fast you turn, flying freely
  arm: number; was: number[]; // which side arm of the reactor you are in (−1: none), and where in it a tick ago (room.ts)
  arena: number; // 1: you fly freely (the reactor's chamber): x and d are plain places in the room
  gv: [number, number]; // and this is how you move there: sideways, along
  push: [number, number]; // what is left of a push: to the right, up
  side: number; // banking: which side it lies on, −1 … 1 (to the left)
  tilt: number; ptilt: number; // how steeply you look up with it (radians)
  /** What the picture goes along with, steadied (flight.ts, steady): the ship's roll, the crosshair to the side and up; each: on its way, there, and a tick ago */ eye?: number[];
  /** Drifting in the air (flight.ts): how much, 0 … 1, and how far the nose is off the way it goes (rad, to the left). On the ground: how much longer a burst of boost lasts (s) */ sl?: number; sb?: number; jet?: number;
  thr: number; surge: number; psurge: number; stun: number; calm?: number; // the drives' push now; how it speeds up (m/s²); ticks until it obeys again after a knock; how long nobody has pulled up or down (s)
  // down on the ground (glide.ts): 0 flying, 1 on the ground, 2 on the track; where on the track (m from its gate); where the body
  // points, how fast it turns; ticks off the ground; how the ground lies across you; how it leans; the gates A and B (0 shut, 1 open);
  // hug: 0 → 1 as the view goes down with it; 1: it may go through, 2: on a lap; slip: it drifts; ticks of this lap, of the last and the best one; which way round (1, −1); 1 → 0: just over the line
  gl: number; slip: number; /** the hands on the ground: the stick, leaning, boost, all power in the drives */ hand: number[]; /** thrown back from the rail: which side's (1 right), and how much longer (s) */ toss: number; /** boost a bump has just taken, fading (for the instruments) */ knock: number; hs: number; head: number; om: number; air: number; cant: number; pcant: number; lean: number; door: number; doorB: number; run: number; lapT: number; last1: number; best: number; bestB: number; way: number; beside: number; hug: number; phug: number; dirn: number; lapF: number;
  auth: number; // how far the ship is in your hands, 0…1 (training.ts, hands)
  sway: number; psway: number; // how far the ship is aside in the picture, flying freely
  train: number; leave: number; gold: number; back: number[]; // 1: on the training ground; 1: through its gate, home; the way you came there (x, y, z, look; the last seconds); gold: the golden balloons you have, a bit each
  co?: import("./course.ts").Course; // the training ground's canyon run and ducts: where in them you are, and the clock
  ring: number; ringT: number; // the training ground's next ring
  br: number; // how hard you brake, 0…1: the aim gets finer with it
  auto: number; // 1: the ship flies itself for a moment
  fired: number; // tick of the last round
  mt: number; // ticks in this mode
  pb: number; // last tick's buttons
  // aim: tangents from the ship's nose, right and up; `on` = id of the target the guns lead (−1 none)
  // gx, gy: where the guns are to point, the same way: at the target they lead, else at the aim point
  aim: { x: number; y: number; px: number; py: number; /** the stick, a little late */ sx: number; sy: number; /** how far the camera goes with it */ cx: number; cy: number; pcx: number; pcy: number; on: number; gx: number; gy: number; pgx: number; pgy: number };
  // power
  pw: Split; last: Split; hold: number; chord: number; free: number; // free: the point is being moved by steering
  /** the ship's shape follows the split, with some lag: drives, shields, weapons, rail (0…1) */
  shape: [number, number, number, number];
  /** the wings and the guns know two places only, and swing from one to the other: wings 0 closed, 1 open (drives in
   *  overload); guns 0 stowed (all in the drives or the shields: they do not fire then), 1 out */
  wings: number; arms: number;
  boost: number; shield: number; heat: number; // relative, 0…1 of their share
  dry: number; // boost ran out: needs a little charge before it lights again
  jam: number; // overheated: only a trickle until it has cooled
  quiet: number; // ticks since the shield was last hit
  // how the ship lies (yaw to the left, pitch up; the roll is ship.roll), how fast it turns, and the acceleration it
  // is given: right, up, and of yaw, pitch and roll. The thrusters show that
  nose: { yaw: number; pitch: number; pyaw: number; ppitch: number; wy: number; wp: number; wr: number }; acc: number[]; pacc: number[];
  hull: number; inv: number; red: number; // red: ticks of a hit on the hull still to be seen
  shake: number;
  gun: number; gi: number; shots: number; // part of the next round that is ready, which gun, rounds fired
  rail: number; // ticks the shield button has been held (0: up)
  pol: number; polT: number;
  mis: number; ping: number; locks: number[]; lockT: number; launchT: number; dwell: number; dwellId: number;
  e: Enemy[]; b: Shot[]; p: Bolt[]; r: Rocket[]; dr: Salvage[]; fx: Fx[]; wr?: Dead[];
  kills: number; deaths: number; kcp: number; // kcp: kills when the checkpoint was reached
  st?: number[]; // what has been hit of the fleet's guns, its patrols and the hangar: which, how much, when (standing.ts)
  rk: number[]; // rocks shot: index, hits, index, hits … (3 hits: gone)
  boss: { phase: number; t: number; a: number; pa: number; open: number; popen: number; beam: number; ray: number; pray: number; hp: number;
    cells: number; doors: number[] }; // which shield reactors still run (bits); how far each arm's way out is open
  wall: number; // flying freely: how hard the wall, or the core, turns you along it (to the left)
  out: number; // the tick at which you left the carrier (0: not yet): it dies by this clock
  /** The way down: how far, 0…1; the wave; ticks in this part; how far the view is swung; 0 leaving, 1 waves, 2 the hunter, 3 over */
  dv: { k: number; pk: number; wave: number; t: number; sw: number; phase: number;
    /** where you were (x, y, d), every few ticks: your trail; and the piece you fly round: when it came, which it will hit, on which side it passes */
    tr: number[]; ev: { t: number; id: number; to: number; side: number } | null; dg: number };
  /** The hunter: 0 it comes, 1 armour and weak points, 2 its spine lies bare, 3 it breaks; how far behind you; how much of it
   *  is left; how it presses on; its id; its arms spread */
  hn: { stage: number; t: number; r: number; pr: number; left: number; press: number; id: number; spread: number };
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
export const USED = { fire: 1, power: 2, missile: 4, rail: 8, boost: 16, polarity: 32, flickS: 64, flickD: 128, flickW: 256, bank: 512, brake: 1024 } as const;
