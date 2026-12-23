// deepplay.ts — the deep shaft as it is played (numbers: deep.ts): slabs that turn, holes that lead back, skins that close the way and the
// knots that hold them, eggs, her young, and the beat that runs up the shaft. Who lies at the bottom: queen.ts, which uses all of it again.
//
// Of this in m.sp: ne, nv, ns, nw how many eggs, skins, strays, quick ones have been set down; fr which hole is the right one, fk which
//   fold that is for, fn how often you took a wrong one there, fl ticks the right one still shows, ft the tick you last went through one.
import type { World } from "../world.ts";
import { MINE } from "./spurs.ts";
import { type Mission, K, F } from "./types.ts";
import { DT, clamp, emit, rnd } from "./util.ts";
import { KINDS } from "./kinds.ts";
import { foe } from "./foes.ts";
import { bump, hurt } from "./player.ts";
import { lit } from "./ping.ts";
import { lookAt } from "./rail.ts";
import { roomAt } from "./level1.ts";
import { BEAT, DEEP, EGG, EGGS, FOLDS, HOLES, SLAB, SLABS, STRAYS, VEILS, WASPS, WAVES, inSlot } from "./deep.ts";

const A = MINE.at, soft = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };

// ── what lives here ──
/** Her young: they come for you, and burst on you. One or two rounds each; a roll throws them off. vx, vy, ax: how it moves against you. */
KINDS[K.brood] = { hp: 0.06, size: 3.4, points: 1, bang: 0.8, move: (w, e, live) => {
  const m = w.m!, s = w.ship; if (e.t > 120 * 14 || e.d < m.d - 40) return false;
  const X = s.x - e.x, Y = s.y - e.y, D = m.d - e.d, L = Math.hypot(X, Y, D) || 1, go = soft((e.t - 30) / 60), v = 30 + 62 * go, sway = Math.sin(e.t / 17 + e.id * 2.4) * 0.35 * clamp(L / 90, 0, 1), k = 1 - Math.exp(-DT * (L < 45 ? 0.5 : 2.6) * go); // (too close to turn: a dodge works)
  let a = e.ax ?? 0; e.vx += ((X / L + (D / L) * sway) * v - e.vx) * k; e.vy += ((Y / L + Math.cos(e.t / 21 + e.id) * 0.2) * v - e.vy) * k; a += ((D / L) * v - a) * k;
  for (const o of m.e) if (o.k === K.brood && o.id < e.id) { const x = e.x - o.x, y = e.y - o.y, d = e.d - o.d, l = Math.hypot(x, y, d) || 1; if (l < 11) { const p = ((11 - l) * 5 * DT) / l; e.vx += x * p; e.vy += y * p; a += d * p; } }
  e.ax = a; e.vd = w.speed + a; e.x += e.vx * DT; e.y += e.vy * DT; e.d += e.vd * DT; e.yaw = Math.atan2(-e.vx, a);
  if (live && m.mode !== 1 && L < 3.9) { hurt(m, 0.08, s.rolling ? "small" : "heavy", -1, e, s); emit(m, F.boom, e.x, e.y, e.d, { s: 0.6, a: K.brood }); return false; }
} };
/** n of them, out of a place. to: which way they come out first. */
export function hatch(m: Mission, n: number, x: number, y: number, d: number, to: [number, number] = [0, 0], most = 9) {
  n = Math.min(n, most - m.e.filter((e) => e.k === K.brood).length); for (let i = 0; i < n; i++) { const a = i * 2.4 + rnd(m) * 2; foe(m, K.brood, x, y, d, { vx: to[0] * 26 + Math.cos(a) * 16, vy: to[1] * 26 + Math.sin(a) * 16, ax: (rnd(m) - 0.4) * 14, t: -i * 8 }); } if (n > 0) emit(m, F.launch, x, y, d, { a: 1 });
}
/** An egg on the wall; pol: nothing, mi: which. Shot in time, nothing comes out of it. s: ticks since it began to open */
KINDS[K.egg] = { hp: 0.5, size: 5.4, points: 1, bang: 0.7, move: (w, e, live) => {
  const m = w.m!; if (e.d < m.d - 60) return false; if (!live || m.mode === 1) return;
  if (!e.s && e.d - m.d < EGG.near) { e.s = 1; emit(m, F.telegraph, e.x, e.y, e.d, { a: -1, s: 0.8 }); } else if (e.s) { e.s++; if (e.s === 78) { const L = Math.hypot(e.x, e.y) || 1; hatch(m, EGG.brood, e.x, e.y, e.d, [-e.x / L, -e.y / L]); e.hp = 0; emit(m, F.boom, e.x, e.y, e.d, { s: 0.5, a: K.egg }); return false; } }
} };
/** The knot that holds a skin. The skin tears when it goes. */
KINDS[K.veil] = { hp: 2.6, size: 5.6, points: 3, bang: 1, move: (w, e) => e.d > w.m!.d - 30 };

// ── the folds of the room ──
/** Everything there is, you too, so many metres along the way: nothing else changes. It is the room that is folded, and not you who is thrown. */
export function shift(w: World, by: number) {
  const m = w.m!, old = lookAt(m.d), pts = (l: number[], n: number, i0: number) => { for (let i = i0; i < l.length; i += n) l[i] += by; };
  for (const e of m.e) { e.d += by; e.pd += by; pts(e.tr, 3, 2); } for (const r of m.r) { r.d += by; pts(r.tr, 3, 2); } pts(m.pg, 4, 3);
  for (const q of [...m.b, ...m.p, ...m.dr, ...m.fx, ...(m.wr ?? [])]) q.d += by; for (const q of m.dr) q.td += by; m.d += by; m.pd += by; m.fire += by; m.veer += old - lookAt(m.d);
}
/** Where a fold that runs at you is now, for one that is at `at`. */
export const waveAt = (s: number, at: number) => s + (s - at) * BEAT.v;
/** You go through one: is the way through where you are? Else it goes through you. */
export function meet(w: World, x: number, y: number, r: number) {
  const m = w.m!, s = w.ship; if (m.inv > 0) return; if (Math.hypot(s.x - x, s.y - y) < r - 0.8) return; hurt(m, 0.2, "ray", -1, s, s); m.inv = Math.max(m.inv, 50); m.shake = Math.max(m.shake, 0.6);
}

/** Every tick between the cavern and the hall. at: metres along the mine, was: a tick ago. */
export function deepStep(w: World, at: number, was: number) {
  const m = w.m!, q = m.sp!, s = w.ship, live = m.mode === 0;
  // what is there is set down as soon as it could be seen
  const past = (l: number[]) => { const i = l.findIndex((v) => v > at); return i < 0 ? l.length : i; };
  q.ne ??= past(EGGS.map((v) => v[0])); while (q.ne < EGGS.length && EGGS[q.ne][0] < at + 620) { const [S, a] = EGGS[q.ne], [hw, lo, hi] = roomAt(A + S); foe(m, K.egg, Math.cos(a) * (hw + 4), (lo + hi) / 2 + Math.sin(a) * ((hi - lo) / 2 + 4), A + S, { mi: q.ne }); q.ne++; }
  q.nv ??= past(VEILS.map((v) => v[0])); while (q.nv < VEILS.length && VEILS[q.nv][0] < at + 700) { const [S, x, y] = VEILS[q.nv]; foe(m, K.veil, x, y, A + S, { mi: q.nv }); q.nv++; }
  if (!live) return;
  q.ns ??= past(STRAYS.map((v) => v[0])); while (q.ns < STRAYS.length && STRAYS[q.ns][0] < at) { const [hw, lo, hi] = roomAt(m.d + 330), a = rnd(m) * 6.28; hatch(m, STRAYS[q.ns][1], Math.cos(a) * hw * 0.9, (lo + hi) / 2 + (Math.sin(a) * (hi - lo) * 0.9) / 2, m.d + 330, [-Math.cos(a), -Math.sin(a)]); q.ns++; }
  q.nw ??= past(WASPS); while (q.nw < WASPS.length && WASPS[q.nw] < at) { foe(m, K.wasp, rnd(m) < 0.5 ? -30 : 30, 10, m.d + 480, { vd: w.speed, cd: 200 }); q.nw++; }
  // the slabs: through the slot, or against the rock
  for (const L of SLABS) {
    const near = L.s - at; if (near > SLAB.thick + 2 || near < -SLAB.thick) continue; const out = inSlot(L, s.x, s.y, m.t) + 1.4; if (out <= 0) continue;
    const a = L.ph + (L.w * m.t) / 120, side = Math.sign((s.y - SLAB.cy) * Math.cos(a) - s.x * Math.sin(a) - L.off) || 1, nx = Math.sin(a) * side, ny = -Math.cos(a) * side; if (m.inv <= 40) { bump(m, 0.27, s, s); w.speed *= 0.7; } s.x += nx * out * 0.3; s.y += ny * out * 0.3; s.vx = nx * 40; s.vy = ny * 40;
  }
  // the skins: a knot that still holds; it tears on you
  for (const e of m.e) if (e.k === K.veil && e.hp > 0 && m.pd < e.d && m.d >= e.d) { e.hp = 0; w.speed *= 0.5; m.inv = Math.min(m.inv, 0); hurt(m, 0.26, "crash", -1, s, s); m.inv = Math.max(m.inv, 60); m.shake = Math.max(m.shake, 0.8); emit(m, F.boom, e.x, e.y, e.d, { s: 0.7, a: K.veil }); }
  // the beat
  for (const v of WAVES) { if (was < v.s && at >= v.s) meet(w, v.x, v.y, v.r); if (v.s - at < BEAT.see && v.s - was >= BEAT.see) emit(m, F.telegraph, v.x, v.y, A + waveAt(v.s, at), { a: -1, s: 1.6 }); }
  holes(w, at, was);
}
/** Three holes, and one of them goes on. The right one has a light in it, far off, as the point one flies to in the warp; who pings sees its edge. */
function holes(w: World, at: number, was: number) {
  const m = w.m!, q = m.sp!, s = w.ship, i = FOLDS.findIndex((f) => at < f.s + 4 && at > f.s - f.back - 60); if (i < 0) return; const f = FOLDS[i];
  if (q.fk !== i) { q.fk = i; q.fn = 0; q.fr = Math.floor(rnd(m) * 3); q.fl = 0; }
  if (q.fl > 0) q.fl--; if (lit(m, HOLES.x[q.fr], HOLES.y[q.fr], A + f.s) > 0.1 || q.fn >= 2) q.fl = 420;
  // before the wall you are drawn to the nearest one: there is rock between them
  const near = f.s - at; if (near < 0 || near > 40 + 1e-9) { if (!(was < f.s && at >= f.s)) return; }
  let k = 0; for (let j = 1; j < 3; j++) if (Math.hypot(s.x - HOLES.x[j], s.y - HOLES.y[j]) < Math.hypot(s.x - HOLES.x[k], s.y - HOLES.y[k])) k = j;
  const dx = HOLES.x[k] - s.x, dy = HOLES.y[k] - s.y, L = Math.hypot(dx, dy), pull = clamp((40 - near) / 25, 0, 1); if (L > HOLES.r * 0.5) { s.x += dx * DT * 4.5 * pull; s.y += dy * DT * 4.5 * pull; }
  if (was >= f.s || at < f.s) return;
  if (L > HOLES.r) { bump(m, 0.2, s, s); s.x += dx * 0.6; s.y += dy * 0.6; }
  q.ft = m.t; m.shake = Math.max(m.shake, 0.4); emit(m, F.tipOpen, s.x, s.y, m.d, { a: 1 }); m.inv = Math.max(m.inv, 50); m.b = [];
  if (k !== q.fr) { q.fn++; let r = Math.floor(rnd(m) * 2); if (r >= k) r++; q.fr = q.fn >= 2 ? q.fr : r; m.e = m.e.filter((e) => e.k === K.wasp); shift(w, -f.back); }
}
export const inDeep = (at: number) => at > DEEP.at - 40 && at < DEEP.nest;
