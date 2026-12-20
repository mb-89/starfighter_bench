// sim/game — one level in play: wires the level, enemies, weapons and energy systems
// together for one tick, and does what is between them (hits on the ship, rams, kills,
// score, the end of the level). Each system stays in its own folder.

import { type Packed, BTN, has, mx, my, boost } from "../../core/input.ts";
import type { Game } from "./types.ts";
import { newEnergy, powerStep, energyStep, canBoost, takeHit, over, share, DRIVES, SHIELDS, HEAVY } from "../energy/index.ts";
import { foesStep } from "../enemies/index.ts";
import { weaponsStep, launchDrone } from "../weapons/index.ts";
import { levelStart, levelStep, driftStep, tipAxis } from "../level/index.ts";

const DT = 1 / 120;
const SHIP_R = 1.5; // the ship's hit radius
const BOOST_BIT = 256; // the boost key, kept with the buttons to find its presses

export function newGame(seed: number): Game {
  const g: Game = {
    r: seed | 0, seed, tick: 0, d: 0, pd: 0, e: newEnergy(), hull: 100, score: 0,
    foes: [], shots: [], eb: [], mis: [], drones: [], fx: [], nid: 0,
    wave: 0, field: [], turret: [], boss: 0, bossMax: 1, bossT: 0, won: false, lost: false, endT: 0,
    btn: 0, gunCd: 0, gunSide: 0, pol: 1, shHold: 0, rail: 0, misN: 6, misT: 0, locks: [], lockT: 0, ping: 0, pingFade: 0, misFired: false,
    ev: { shots: 0, kills: 0, hits: 0, rail: 0, locks: 0, launch: 0, flak: 0, overheat: 0, drone: 0, wall: 0 },
    deaths: 0,
  };
  levelStart(g);
  return g;
}

export interface Control {
  /** what the flight model gets: steering is the power point's while the power button is held */
  p: Packed;
  /** handling from the drives: lateral acceleration and top lateral speed factors */
  accel: number; top: number;
}

/** Before the flight model moves the ship: the power button, the energy, how it flies. */
export function gameControl(g: Game, p: Packed): Control {
  const e = g.e;
  if (g.lost) return { p: [0, 0, 0, 0, 0], accel: 1, top: 1 };
  const now = (p[4] & 0xf0) | (boost(p) > 0 ? BOOST_BIT : 0);
  const down = now & ~g.btn;
  const held = powerStep(e, {
    power: has(p, BTN.power),
    press: [(down & BOOST_BIT) !== 0, (down & BTN.shield) !== 0, (down & BTN.fire) !== 0],
    mx: mx(p), my: my(p), tipAxis: tipAxis(g),
  }, DT);
  const wantBoost = !held && boost(p) > 0 && canBoost(e);
  energyStep(e, wantBoost, DT);
  const sd = share(e, DRIVES);
  const accel = over(e, DRIVES) ? 1.7 : 0.7 + 0.9 * sd;
  const top = over(e, DRIVES) ? 1.4 : 0.85 + 0.45 * sd;
  const q: Packed = held ? [0, 0, 0, p[3], p[4]] : [p[0], p[1], wantBoost ? p[2] : 0, p[3], p[4]];
  return { p: q, accel, top };
}

/** After the flight model: everything else, one tick. sx, sy: the ship; speed: along the track. */
export function gameStep(g: Game, p: Packed, sx: number, sy: number, speed: number) {
  const e = g.e;
  g.tick++;
  g.pd = g.d;
  g.d += speed * DT;
  const now = g.lost ? 0 : (p[4] & 0xf0) | (boost(p) > 0 ? BOOST_BIT : 0);
  const down = now & ~g.btn, up = g.btn & ~now;
  const powerHeld = (now & BTN.power) !== 0;

  levelStep(g);
  driftStep(g, DT);
  foesStep(g, sx, sy, speed);
  weaponsStep(g, {
    sx, sy, speed, powerHeld,
    fire: (now & BTN.fire) !== 0,
    shield: (now & BTN.shield) !== 0, shieldUp: (up & BTN.shield) !== 0,
    missile: (now & BTN.missile) !== 0, missileDown: (down & BTN.missile) !== 0, missileUp: (up & BTN.missile) !== 0,
  });
  g.btn = now;

  // enemy rounds: fly, and hit the ship when they cross it
  for (const b of g.eb) {
    const r0 = b.a - g.pd;
    b.x += b.vx * DT; b.y += b.vy * DT; b.a += b.va * DT; b.life--;
    const r1 = b.a - g.d;
    if (!g.lost && r0 >= -0.6 && r1 <= 0.6 && Math.hypot(b.x - sx, b.y - sy) < SHIP_R) {
      hurt(g, b.dmg, b.k, sx, sy);
      b.life = 0;
    }
    if (r1 < -30) b.life = 0;
  }
  g.eb = g.eb.filter((b) => b.life > 0);

  // rams: anything solid crossing the ship's plane where the ship is
  for (const f of g.foes) {
    if (f.hp <= 0 || g.lost) continue;
    const r1 = f.a - g.d, r0 = r1 - (f.va - speed) * DT;
    if (Math.min(r0, r1) > 0.5 || Math.max(r0, r1) < -0.5) continue;
    if (f.t === "wall") {
      // the barrier in the arch: only a full shield (the tip) gets through unharmed
      if (e.tip !== SHIELDS) { g.hull -= 38; g.ev.hits++; g.fx.push({ k: "hurt", x: sx, y: sy, a: g.d, t: 0, s: 2 }); }
      f.hp = 0;
      g.ev.wall++;
      continue;
    }
    if (f.t === "boss" || f.t === "part") continue; // it keeps its distance
    if (Math.hypot(f.x - sx, f.y - sy) < f.r + SHIP_R) {
      hurt(g, f.t === "rock" ? 4 + f.r * 3 : 12, HEAVY, sx, sy);
      f.hp = 0;
    }
  }

  // the dead: score, a wreck, a drone
  for (const f of g.foes) {
    if (f.hp > 0) continue;
    g.score += f.pts;
    g.ev.kills++;
    g.fx.push({ k: f.t === "wall" ? "shatter" : "boom", x: f.x, y: f.y, a: f.a, t: 0, s: f.t === "boss" ? 6 : f.t === "gunboat" ? 3 : Math.max(1, f.r * 0.6) });
    if (f.t !== "wall") launchDrone(g, sx, sy, f.x, f.y, f.a);
    if (f.id === g.boss) {
      g.boss = -1;
      g.won = true;
      for (const p2 of g.foes) if (p2.host === f.id && p2.hp > 0) { p2.hp = 0; g.score += p2.pts; g.fx.push({ k: "boom", x: p2.x, y: p2.y, a: p2.a, t: 0, s: 2 }); }
      g.eb = [];
    }
  }
  g.foes = g.foes.filter((f) => f.hp > 0);
  if (g.boss > 0) g.bossT++;

  for (const x of g.fx) x.t++;
  g.fx = g.fx.filter((x) => x.t < (x.k === "boom" ? 90 + x.s * 10 : x.k === "rail" ? 24 : x.k === "shatter" ? 120 : 20));

  if (g.hull <= 0 && !g.lost) {
    g.hull = 0;
    g.lost = true;
    g.deaths++;
    g.fx.push({ k: "boom", x: sx, y: sy, a: g.d, t: 0, s: 4 });
  }
  if (g.won || g.lost) g.endT++;
}

function hurt(g: Game, dmg: number, kind: number, sx: number, sy: number) {
  const through = takeHit(g.e, dmg, kind, g.pol);
  g.hull = Math.max(0, g.hull - through);
  g.ev.hits++;
  if (through > 0) g.fx.push({ k: "hurt", x: sx, y: sy, a: g.d, t: 0, s: through / 10 });
}

/** Seconds the result stays before the warp. */
export const END_WON = 6, END_LOST = 4;
export const ended = (g: Game) => (g.won && g.endT > END_WON * 120) || (g.lost && g.endT > END_LOST * 120);
