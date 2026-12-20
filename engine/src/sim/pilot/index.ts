// sim/pilot — a pilot with human limits, for the headless level run and the ?bot demo.
//
//   • reaction time 250 ms: it acts on what it saw 30 ticks ago (it extrapolates what it
//     saw moving, as a person does, but never sees the present);
//   • aim error: a random offset inside a disc of 3 % of the screen width at the target's
//     depth, new every 0.5 s;
//   • digital input only: keys on or off;
//   • no hidden state: it reads only what the screen shows (positions, the triangle's
//     bars and point, the hint, the lock marks), never hit points or timers.

import { type Packed, BTN } from "../../core/input.ts";
import type { World } from "../world.ts";
import { tipAxis } from "../level/index.ts";
import { lockable } from "../enemies/index.ts";
import { SMALL, SHIELDS, WEAPONS, OVER } from "../energy/index.ts";
import { T } from "../tuning.ts";
import { rng } from "../../core/math.ts";

const DELAY = 30; // ticks (250 ms): the brief's pilot; a clumsier one can be asked for
const SCREEN_W_PER_DEPTH = 2 * Math.tan((T.fovBase * Math.PI) / 360) * (16 / 9); // screen width / depth
const AIM_ERR = 0.03;

interface Seen {
  x: number; y: number; vx: number; vy: number; speed: number;
  pt: number[]; bar: number[]; locked: boolean; hint: boolean; misN: number; locks: number; pol: number;
  foes: { id: number; x: number; y: number; rel: number; vrel: number; r: number; t: string; lock: boolean }[];
  rounds: { x: number; y: number; rel: number; vx: number; vy: number; vrel: number; k: number }[];
}

/** What a player sees on screen this tick. */
export function observe(w: World): Seen | null {
  const g = w.game;
  if (!g || w.scene !== "level") return null;
  const s = w.ship;
  return {
    x: s.x, y: s.y, vx: s.vx, vy: s.vy, speed: w.speed,
    pt: [...g.e.pt], bar: [...g.e.bar], locked: g.e.locked, hint: tipAxis(g) >= 0, misN: g.misN, locks: g.locks.length, pol: g.pol,
    foes: g.foes.filter((f) => f.a - g.d > -5 && f.a - g.d < 700).map((f) => ({
      id: f.id, x: f.x, y: f.y, rel: f.a - g.d, vrel: f.va - w.speed, r: f.r, t: f.t, lock: lockable(f),
    })),
    rounds: g.eb.map((b) => ({ x: b.x, y: b.y, rel: b.a - g.d, vx: b.vx, vy: b.vy, vrel: b.va - w.speed, k: b.k })),
  };
}

export class Pilot {
  private seen: (Seen | null)[] = [];
  private r: () => number;
  private err: [number, number] = [0, 0];
  private errT = 0;
  private macro: number[] = []; // button bits per tick, queued
  private macroT = 0;
  private mode = "centre";
  private modeT = 0;
  private misT = 0;
  private polT = 0;
  private railT = 0;
  private tick = 0;

  private delay: number;
  private aimErr: number;
  /** opts: reaction time in ms and aim error as a share of the screen width (defaults: the brief's 250 ms, 3 %). */
  constructor(seed: number, opts: { reactMs?: number; aim?: number } = {}) {
    this.r = rng(seed * 7919 + 13);
    this.delay = Math.round(((opts.reactMs ?? 250) / 1000) * 120);
    this.aimErr = opts.aim ?? AIM_ERR;
  }

  act(now: Seen | null): Packed {
    this.tick++;
    this.seen.push(now);
    if (this.seen.length > this.delay + 1) this.seen.shift();
    const o = this.seen.length > this.delay ? this.seen[0] : null;
    if (!o) return [0, 0, 0, 0, 0];
    const lag = this.delay / 120;
    // where I am now, as far as I can tell: what I saw, carried on by how I was moving
    const px = o.x + o.vx * lag * 0.6, py = o.y + o.vy * lag * 0.6;

    // ── aim error: a new offset every 0.5 s ──
    if (this.tick >= this.errT) {
      const a = this.r() * Math.PI * 2, m = Math.sqrt(this.r());
      this.err = [Math.cos(a) * m, Math.sin(a) * m];
      this.errT = this.tick + 60;
    }

    // ── threats: rounds and rams that will cross my plane close to me soon ──
    const immune = o.pt[SHIELDS] > OVER;
    let ex = 0, ey = 0, threats = 0, dense = 0, charged = 0;
    for (const b of o.rounds) {
      if (b.vrel >= 0 || b.rel < -1) continue;
      const tc = b.rel / -b.vrel - lag; // time left, from what I saw
      if (tc < -0.1 || tc > 2.2) continue;
      const bx = b.x + b.vx * (tc + lag), by = b.y + b.vy * (tc + lag);
      const dx = px - bx, dy = py - by, dd = Math.hypot(dx, dy);
      if (dd < 9 && tc < 2.2) dense++;
      if (b.k && dd < 6 && tc < 1.6 && !charged) charged = b.k; // a charged round coming my way: its colour
      if (immune && b.k === SMALL) continue;
      if (tc < 1.1 && dd < 3.6) { const k = 1 / Math.max(0.15, tc); ex += (dx / (dd || 1)) * k; ey += (dy / (dd || 1)) * k; threats++; }
    }
    for (const f of o.foes) {
      if (f.vrel >= 0 || f.t === "wall" || f.t === "boss" || f.t === "part") continue;
      const tc = f.rel / -f.vrel - lag;
      if (tc < -0.1 || tc > 1.4) continue;
      const dx = px - f.x, dy = py - f.y, dd = Math.hypot(dx, dy);
      if (dd < f.r + 3.2) { const k = 1.5 / Math.max(0.15, tc); ex += (dx / (dd || 1)) * k; ey += (dy / (dd || 1)) * k; threats++; }
    }

    // ── target: the boss's guns first, then whatever is nearest ahead ──
    let tgt: Seen["foes"][number] | null = null, best = Infinity;
    for (const f of o.foes) {
      if (!f.lock && f.t !== "rock") continue;
      if (f.rel < 25 || f.rel > 420) continue;
      const score = f.rel + 2.2 * Math.hypot(f.x - px, f.y - py) + (f.t === "rock" ? 120 : 0) + (f.t === "part" ? -200 : f.t === "boss" ? -120 : 0);
      if (score < best) { best = score; tgt = f; }
    }
    let gx = 0, gy = 6;
    let fire = false;
    if (tgt) {
      const depth = tgt.rel + 12, e = this.aimErr * SCREEN_W_PER_DEPTH * depth;
      gx = tgt.x + this.err[0] * e;
      gy = tgt.y + this.err[1] * e;
      fire = Math.hypot(gx - px, gy - py) < Math.max(4, tgt.r * 2) && !o.locked && o.bar[WEAPONS] < 0.93;
    }

    // ── steering: away from threats first, else onto the aim point (keys on or off) ──
    let dx: number, dy: number;
    if (threats) { dx = ex * 10; dy = ey * 10; } else { dx = gx - px; dy = gy - py; }
    const DB = 1.2;
    const kx = dx > DB ? 1 : dx < -DB ? -1 : 0, ky = dy > DB ? -1 : dy < -DB ? 1 : 0; // packed y: +1 = down

    // ── the power triangle: shields for flak and the barrier, weapons for the warden ──
    const wall = o.foes.find((f) => f.t === "wall" && f.rel < 420);
    const boss = o.foes.some((f) => f.t === "boss");
    let want = "centre";
    if (o.hint && wall) want = "tip";
    else if (dense >= 5) want = "shields";
    else if (boss) want = "weapons";
    let bits = 0;
    if (this.macroT < this.macro.length) bits = this.macro[this.macroT++];
    else {
      this.modeT--;
      const at = this.corner(o);
      if (want !== this.mode || at !== want) {
        if (this.modeT <= 0 || want === "tip") {
          this.queue(want, at);
          this.mode = want;
          this.modeT = 150;
        }
      }
      // polarity: match the colour of a charged round coming at me (tap L)
      if (this.macroT >= this.macro.length && charged && charged !== o.pol && this.tick > this.polT) {
        this.macro = [BTN.shield, BTN.shield, BTN.shield, BTN.shield, 0]; this.macroT = 0;
        this.polT = this.tick + 40;
      }
      // railgun: a full shield and a big target ahead, nothing coming: hold L for a second, release
      if (this.macroT >= this.macro.length && !threats && dense === 0 && o.bar[SHIELDS] > 0.95 && tgt && (tgt.t === "gunboat" || tgt.t === "part" || tgt.t === "boss") && this.tick > this.railT) {
        const m: number[] = [];
        for (let i = 0; i < 130; i++) m.push(BTN.shield);
        m.push(0);
        this.macro = m; this.macroT = 0;
        this.railT = this.tick + 900;
      }
      // missiles: ping with two or more things ahead, sweep, release, press again
      if (this.macroT >= this.macro.length && o.misN >= 2 && this.tick > this.misT) {
        const ahead = o.foes.filter((f) => f.lock && f.rel > 30 && f.rel < 500).length;
        if (ahead >= 2 || boss) {
          const m: number[] = [];
          for (let i = 0; i < 70; i++) m.push(BTN.missile);
          for (let i = 0; i < 12; i++) m.push(0);
          for (let i = 0; i < 4; i++) m.push(BTN.missile);
          m.push(0);
          this.macro = m; this.macroT = 0;
          this.misT = this.tick + 600;
        }
      }
    }
    if (fire && !(bits & BTN.power)) bits |= BTN.fire;
    if (bits & BTN.power) return [0, 0, 0, 0, bits];
    return [kx * 127, ky * 127, 0, 0, bits];
  }

  private corner(o: Seen): string {
    const p = o.pt;
    if (p[SHIELDS] >= 0.99) return "tip";
    if (p[SHIELDS] >= 0.79) return "shields";
    if (p[WEAPONS] >= 0.79) return "weapons";
    if (Math.abs(p[0] - 1 / 3) + Math.abs(p[1] - 1 / 3) < 0.05) return "centre";
    return "other";
  }

  /** Key sequences for the power button (see sim/energy: tap, hold + corner). */
  private queue(want: string, at: string) {
    const m: number[] = [];
    const hold = (b: number) => { for (let i = 0; i < 8; i++) m.push(BTN.power); for (let i = 0; i < 4; i++) m.push(BTN.power | b); for (let i = 0; i < 3; i++) m.push(0); };
    if (want === "centre") { if (at !== "centre") { for (let i = 0; i < 6; i++) m.push(BTN.power); m.push(0, 0); } }
    else if (want === "shields" || want === "tip") hold(BTN.shield);
    else if (want === "weapons") hold(BTN.fire);
    this.macro = m;
    this.macroT = 0;
  }
}
