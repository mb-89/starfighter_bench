// sim/enemies — what the level throws at you, and how each kind moves and fights back.
//
// Interface: spawnFoe() (the level system calls it), foesStep() (one tick of every foe:
// move, aim, fire), damageFoe(). Kills are swept up by the game (score, wrecks, drones).
// Every kind telegraphs its fire with time to react (the human-limited pilot must be
// able to win): aimed shots fly at 95–120 u/s, flak is slow and dense.

import type { Game, Foe } from "../game/types.ts";
import { rnd, rr } from "../game/rand.ts";
import { SMALL, BLUE, VIOLET } from "../energy/index.ts";

const HZ = 120;
const DT = 1 / HZ;

/** Kind → hit points, radius, score. */
export const KINDS: Record<string, { hp: number; r: number; pts: number }> = {
  rock: { hp: 2, r: 2, pts: 1 },
  fighter: { hp: 3, r: 3, pts: 1 },
  polar: { hp: 4, r: 3.2, pts: 1 },
  dart: { hp: 2, r: 2.6, pts: 1 },
  gunboat: { hp: 16, r: 6.5, pts: 2 },
  turret: { hp: 5, r: 3.5, pts: 1 },
  wall: { hp: 1e9, r: 1e9, pts: 1 },
  boss: { hp: 120, r: 13, pts: 5 },
  part: { hp: 24, r: 5, pts: 1 },
};

/** Boss parts: where they sit on the warden. */
export const PART_AT: [number, number][] = [[-22, 6], [22, 6], [-15, -10], [15, -10]];

export function spawnFoe(g: Game, t: string, x: number, y: number, a: number, o: Partial<Foe> = {}): Foe {
  const k = KINDS[t];
  const f: Foe = {
    id: ++g.nid, t, x, y, a, vx: 0, vy: 0, va: 0, hp: k.hp, max: k.hp, r: k.r,
    age: 0, cd: Math.round((1.2 + rnd(g) * 1.2) * HZ), st: 0, ph: rnd(g) * 6.283, pol: 0,
    ax: x, ay: y, pts: k.pts, host: 0, hist: [], hit: 999, ...o,
  };
  if (f.max !== k.hp && o.hp === undefined) f.hp = f.max;
  g.foes.push(f);
  return f;
}

/** One aimed round from (x, y, a) at the ship, flying `speed` relative to it. */
function fireAt(g: Game, x: number, y: number, a: number, sx: number, sy: number, shipV: number, speed: number, kind: number, ox = 0, oy = 0) {
  const dx = sx + ox - x, dy = sy + oy - y, da = g.d - a;
  const L = Math.hypot(dx, dy, da) || 1;
  g.eb.push({ x, y, a, vx: (dx / L) * speed, vy: (dy / L) * speed, va: shipV + (da / L) * speed, dmg: kind === SMALL ? 6 : 7, life: 6 * HZ, k: kind });
}

/** A cloud of slow small-arms rounds round the ship: flak. Only shields above 70 % ignore it. */
function flak(g: Game, f: Foe, sx: number, sy: number, shipV: number, n: number, spread: number) {
  for (let i = 0; i < n; i++) {
    const ang = rnd(g) * 6.283, rad = Math.sqrt(rnd(g)) * spread;
    fireAt(g, f.x, f.y, f.a, sx, sy, shipV, 92 + rnd(g) * 16, SMALL, Math.cos(ang) * rad, Math.sin(ang) * rad * 0.7);
  }
  g.ev.flak++;
}

const follow = (cur: number, to: number, rate: number) => cur + (to - cur) * (1 - Math.exp(-rate * DT));

/** One tick of every foe. sx, sy: the ship; shipV: its speed along the track. */
export function foesStep(g: Game, sx: number, sy: number, shipV: number) {
  const boss = g.foes.find((f) => f.t === "boss");
  for (const f of g.foes) {
    f.age++;
    f.hit++;
    const rel = f.a - g.d; // how far ahead
    const t = f.age / HZ;
    if (f.age % 15 === 0) {
      f.hist.push(Math.round(f.x * 10) / 10, Math.round(f.y * 10) / 10, Math.round(f.a));
      if (f.hist.length > 24) f.hist.splice(0, 3);
    }
    switch (f.t) {
      case "rock":
        f.va = 0;
        break;
      case "turret":
        f.va = 0;
        if (rel > 90 && rel < 420 && --f.cd <= 0) {
          fireAt(g, f.x, f.y + 1.5, f.a, sx, sy, shipV, 120, SMALL);
          f.cd = Math.round((1.9 + rnd(g) * 0.8) * HZ);
        }
        break;
      case "wall":
        f.va = 0;
        break;
      case "dart": {
        f.va = shipV - 210;
        f.x = follow(f.x, f.ax, 1.2);
        f.y = follow(f.y, f.ay, 1.2);
        if (f.st === 0 && rel < 270 && rel > 60) {
          fireAt(g, f.x, f.y, f.a, sx, sy, shipV, 140, SMALL);
          f.st = 1;
        }
        break;
      }
      case "fighter":
      case "polar":
      case "gunboat": {
        const hold = f.st || 160;
        const leaving = t > (f.t === "gunboat" ? 17 : 12);
        if (leaving) f.va = shipV + 90;
        else if (rel > hold) f.va = shipV - (f.t === "gunboat" ? 80 : 115);
        else f.va = shipV + (hold - rel) * 1.5;
        const amp = f.t === "gunboat" ? 8 : 16;
        f.x = follow(f.x, f.ax + Math.sin(t * 0.8 + f.ph) * amp, 2);
        f.y = follow(f.y, f.ay + Math.sin(t * 0.55 + f.ph * 1.7) * amp * 0.45, 2);
        if (!leaving && rel < 430 && rel > 50 && --f.cd <= 0) {
          if (f.t === "gunboat") {
            flak(g, f, sx, sy, shipV, 14, 15);
            f.cd = Math.round((3.4 + rnd(g)) * HZ);
          } else {
            fireAt(g, f.x, f.y, f.a, sx, sy, shipV, f.t === "polar" ? 110 : 125, f.t === "polar" ? f.pol : SMALL);
            f.cd = Math.round((f.t === "polar" ? 1.9 : 1.4 + rnd(g) * 1.0) * HZ);
          }
        }
        break;
      }
      case "boss": {
        const hold = 140;
        f.va = rel > hold ? shipV - 90 : shipV + (hold - rel) * 1.5;
        f.x = follow(f.x, Math.sin(t * 0.45) * 28, 1.5);
        f.y = follow(f.y, 12 + Math.sin(t * 0.31) * 9, 1.5);
        if (rel > 260) break;
        const parts = g.foes.filter((p) => p.host === f.id && p.hp > 0).length;
        // flak bursts; once half its guns are gone, fans of charged rounds; darts now and then
        if (--f.cd <= 0) {
          flak(g, f, sx, sy, shipV, 16, 16);
          f.cd = Math.round((parts > 2 ? 6 : 5) * HZ);
        }
        if (parts <= 2 && f.age % Math.round(3.2 * HZ) === 0) {
          f.pol = f.pol === BLUE ? VIOLET : BLUE;
          for (let i = -2; i <= 2; i++) fireAt(g, f.x, f.y, f.a, sx, sy, shipV, 92, f.pol, i * 7, 0);
        }
        if (f.age % Math.round(13 * HZ) === Math.round(6 * HZ)) {
          for (const s of [-1, 1]) spawnFoe(g, "dart", f.x + s * 6, f.y, f.a - 10, { ax: sx + s * 14, ay: sy });
        }
        break;
      }
      case "part": {
        const h = boss && boss.id === f.host ? boss : null;
        if (!h) { f.hp = 0; break; }
        const [ox, oy] = PART_AT[f.st];
        f.x = h.x + ox; f.y = h.y + oy; f.a = h.a - 2; f.va = h.va;
        if (f.a - g.d < 260 && --f.cd <= 0) {
          fireAt(g, f.x, f.y, f.a, sx, sy, shipV, 120, SMALL);
          f.cd = Math.round((1.6 + rnd(g) * 0.6) * HZ);
        }
        break;
      }
    }
    f.a += f.va * DT;
  }
  // gone: behind the camera, or flown away ahead
  g.foes = g.foes.filter((f) => {
    const rel = f.a - g.d;
    return f.hp > 0 ? rel > -40 && rel < 800 : true;
  });
}

/** Damage a foe (the game sweeps up the dead). The warden's core is armoured while its guns live. */
export function damageFoe(g: Game, f: Foe, dmg: number) {
  if (f.t === "wall" || f.hp <= 0) return;
  let k = 1;
  if (f.t === "boss" && g.foes.some((p) => p.host === f.id && p.hp > 0)) k = 0.5;
  f.hp -= dmg * k;
  f.hit = 0;
}

/** Things the missiles can lock (not rocks, not the barrier). */
export const lockable = (f: Foe) => f.hp > 0 && f.t !== "rock" && f.t !== "wall";
export { rr };
