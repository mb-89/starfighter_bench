// sim/level — a generic level system: it reads a level's data file (src/levels/*.json) and
// spawns what the data says, where the data says it. No level is code.
//
// Interface: LEVEL (the data), levelStart(), levelStep(), tipAxis(), progress(),
// landmarkPath() (where a landmark is, for the renderer), sectionAt().

import data from "../../levels/level1.json";
import type { Game } from "../game/types.ts";
import { rnd, rr } from "../game/rand.ts";
import { spawnFoe, KINDS, PART_AT } from "../enemies/index.ts";
import { DRIVES, SHIELDS, WEAPONS } from "../energy/index.ts";

export interface Wave { at: number; type: string; n: number; form: string; x: number; y: number; w: number; rel?: number; delay?: number; pol?: number }
export interface Field { from: number; to: number; every: number; size: [number, number]; spread: [number, number]; drift: number }
export interface TurretRow { from: number; to: number; every: number; xs: number[]; y: number }
export interface PathPt { at: number; x: number; y: number; yaw?: number }
export interface Landmark {
  kind: string; seed: number; stern: number; length: number; width: number; height: number; deck: number;
  path: PathPt[]; arch?: { at: number; depth: number; halfWidth: number; top: number };
}
export interface LevelData {
  id: string; name: string;
  sections: { from: number; to: number; kind: string; name: string }[];
  landmarks: Landmark[]; fields: Field[]; turrets: TurretRow[]; waves: Wave[];
  tips: { axis: string; from: number; to: number }[];
  boss: { at: number; type: string; core: number; parts: number; partHp: number };
}

export const LEVEL = data as unknown as LevelData;

const SPAWN_REL: Record<string, number> = { fighter: 430, polar: 430, dart: 520, gunboat: 480, wall: 350 };
const HORIZON = 900; // rocks and turrets appear this far ahead
const AXES: Record<string, number> = { drives: DRIVES, shields: SHIELDS, weapons: WEAPONS };
const clampX = (x: number) => Math.max(-62, Math.min(62, x));
const clampY = (y: number) => Math.max(-24, Math.min(38, y));

export function levelStart(g: Game) {
  g.wave = 0;
  g.field = LEVEL.fields.map((f) => Math.max(f.from, 70));
  g.turret = LEVEL.turrets.map((t) => t.from);
  levelStep(g);
}

function spawnWave(g: Game, w: Wave) {
  const rel = w.rel ?? SPAWN_REL[w.type] ?? 430;
  const n = w.n;
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) - 0.5 : 0;
    let x = w.x + k * w.w, y = w.y, a = g.d + rel;
    if (w.form === "vee") { y += Math.abs(k) * 14; a += Math.abs(k) * 40; }
    if (w.form === "wide") y += rr(g, -10, 10);
    if (w.type === "wall") { spawnFoe(g, "wall", 0, 0, a); continue; }
    const hold = w.type === "gunboat" ? 230 : 135 + rnd(g) * 60;
    const f = spawnFoe(g, w.type, clampX(x) + rr(g, -6, 6), y + 25, a + i * 6, { ax: clampX(x), ay: clampY(y), st: hold });
    if (w.type === "polar") f.pol = w.pol || (rnd(g) < 0.5 ? 1 : 2);
    if (w.delay) f.cd = Math.round((w.delay + i * 0.35) * 120);
    if (w.type === "dart") { f.ax = clampX(x) + rr(g, -8, 8); f.ay = clampY(y + rr(g, -8, 8)); f.y = f.ay + rr(g, -12, 12); }
  }
}

export function levelStep(g: Game) {
  while (g.wave < LEVEL.waves.length && LEVEL.waves[g.wave].at <= g.d) spawnWave(g, LEVEL.waves[g.wave++]);
  LEVEL.fields.forEach((f, i) => {
    while (g.field[i] < Math.min(f.to, g.d + HORIZON)) {
      const s = f.size[0] + (f.size[1] - f.size[0]) * rnd(g) ** 2;
      spawnFoe(g, "rock", rr(g, -f.spread[0], f.spread[0]), 7 + rr(g, -f.spread[1], f.spread[1]), g.field[i], {
        r: s, hp: Math.ceil(s * 1.2), max: Math.ceil(s * 1.2), vx: rr(g, -1, 1) * f.drift, vy: rr(g, -1, 1) * f.drift * 0.5,
      });
      g.field[i] += f.every * (0.55 + 0.9 * rnd(g));
    }
  });
  LEVEL.turrets.forEach((t, i) => {
    while (g.turret[i] < Math.min(t.to, g.d + HORIZON)) {
      for (const x of t.xs) spawnFoe(g, "turret", x, t.y, g.turret[i], { cd: Math.round(rr(g, 0.5, 2.2) * 120) });
      g.turret[i] += t.every;
    }
  });
  const b = LEVEL.boss;
  if (g.boss === 0 && g.d >= b.at) {
    const boss = spawnFoe(g, "boss", 0, 30, g.d + 520, { hp: b.core, max: b.core, cd: 4 * 120 });
    for (let i = 0; i < b.parts; i++) spawnFoe(g, "part", PART_AT[i][0], 30 + PART_AT[i][1], g.d + 518, { host: boss.id, st: i, hp: b.partHp, max: b.partHp, cd: Math.round((2 + i * 0.5) * 120) });
    g.boss = boss.id;
    g.bossMax = b.core + b.parts * b.partHp;
  }
}

/** Rocks drift (a tiny ODE: they keep their speed). */
export function driftStep(g: Game, dt: number) {
  for (const f of g.foes) if (f.t === "rock") { f.x += f.vx * dt; f.y += f.vy * dt; }
}

/** The axis that may go to 100 % here (−1: none). */
export function tipAxis(g: Game): number {
  for (const t of LEVEL.tips) if (g.d >= t.from && g.d < t.to) return AXES[t.axis] ?? -1;
  return -1;
}

/** Boss hit points left (core and parts). */
export function bossLeft(g: Game): number {
  if (g.boss <= 0) return g.boss < 0 ? 0 : g.bossMax;
  let s = 0;
  for (const f of g.foes) if ((f.id === g.boss || f.host === g.boss) && f.hp > 0) s += f.hp;
  return s;
}

/** 0…1: how far through the level (the boss counts for the last 15 %). */
export function progress(g: Game): number {
  if (g.won) return 1;
  const p = Math.min(1, g.d / LEVEL.boss.at) * 0.85;
  return g.boss === 0 ? p : 0.85 + 0.15 * (1 - bossLeft(g) / (g.bossMax || 1));
}

export const sectionAt = (d: number) => LEVEL.sections.find((s) => d >= s.from && d < s.to) ?? LEVEL.sections[LEVEL.sections.length - 1];

/** Where a landmark sits sideways at track distance d (the track bends toward it). */
export function landmarkPath(l: Landmark, d: number): { x: number; y: number; yaw: number } {
  const p = l.path;
  if (d <= p[0].at) return { x: p[0].x, y: p[0].y, yaw: p[0].yaw ?? 0 };
  for (let i = 1; i < p.length; i++) {
    if (d < p[i].at) {
      const k = (d - p[i - 1].at) / (p[i].at - p[i - 1].at), s = k * k * (3 - 2 * k);
      const y0 = p[i - 1].yaw ?? 0, y1 = p[i].yaw ?? 0;
      return { x: p[i - 1].x + (p[i].x - p[i - 1].x) * s, y: p[i - 1].y + (p[i].y - p[i - 1].y) * s, yaw: y0 + (y1 - y0) * s };
    }
  }
  return { x: p[p.length - 1].x, y: p[p.length - 1].y, yaw: p[p.length - 1].yaw ?? 0 };
}

export { KINDS };
