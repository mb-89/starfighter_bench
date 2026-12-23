// flight.ts — how the ship flies when it flies freely: a simulation. A corridor is a field on top of it.
//
//   The stick moves the aim. The nose turns after it, with the torque its thrusters have (nose). What moves the ship are forces:
//     v' = thrust·cos β − drag(v) − airbrake − turning drag − g·sin γ       how fast (cruising is where thrust and drag are even)
//     χ' = lift sideways / (v·cos γ),  γ' = lift upwards / v            where to (heading and climb)
//     lift = what the ship can do · tanh(β / β₀), towards the nose;   β: the angle between the nose and the way it flies
//     what it can do = jets + wings · (v / cruise)² · how the wings lie: turning needs them on their side, so it rolls into turns
//   So it has a mass: it slides on where it was going, a turn costs speed, climbing too, diving gives it, fast it turns wide.
//   Not as in the world: the jets carry most of its weight when it is slow, letting go levels it out, close over flat ground
//   it is held up, and at the edge of the world it turns back by itself.
//   You look where it flies, a little late, so the ship goes ahead of you into a turn.
//
//   A corridor (Way) is a field on top of the same forces; it changes none of them, it adds some:
//     · the view follows the corridor, and looks into a bend before you are in it. The nose is counted from the way the corridor
//       leads where you are, so letting go flies you along it, but not round: the field gives only a part of what a bend takes
//       (way.carry), the rest is yours. Let go, you slide wide; steer in early, and you cut the corner, which is shorter
//     · a pull to its middle, soft, and softer still while you steer (way.pull)
//     · a cushion at its sides: the closer you are, the slower you may go towards them (way.cushion). It holds you off the wall, and
//       what it has to hold costs speed (way.rub): whoever leans on it is slow
//     · there is no turning round: from 40° off the corridor on the nose loses its hold, at 63° it has none, braking or not
//   All of it fades in and out with c, so that you come in and leave as through a funnel.
import type { World } from "../world.ts";
import * as P from "../../core/params.ts";
import { DT, clamp } from "./util.ts";
import { turned } from "./attitude.ts";
import { MAIN, wayAt, intoMouth } from "./room.ts";
import { CORE } from "./rail.ts";
import { CAVE } from "./mine.ts";
import { TRAIN } from "./ground.ts";
import { EDGE, FLOOR } from "./terrain.ts";
import { cushion } from "./training.ts";
import { wayThere } from "./course.ts";

P.group("fly", "Free flight", [
  { id: "fly.cruise", label: "Speed (the same as on the road)", min: 30, max: 250, step: 5, def: 150, unit: "m/s" },
  { id: "fly.boost", label: "Speed, boosting", min: 60, max: 400, step: 5, def: 220, unit: "m/s" },
  { id: "fly.room", label: "Speed in close quarters (the reactor, the mine, a boss); boosting twice that", min: 30, max: 160, step: 2, def: 80, unit: "m/s" },
  { id: "fly.drift", label: "On its side (A) it drifts: its way comes after the nose this quickly (0: no drift, it only turns harder)", min: 0, max: 6, step: 0.1, def: 1.35, unit: "1/s" },
  { id: "fly.swing", label: "Drifting: so far the nose swings off its way", min: 10, max: 80, step: 1, def: 45, unit: "°" },
  { id: "fly.whip", label: "Drifting: how quickly it swings out", min: 0.5, max: 6, step: 0.1, def: 2.4, unit: "rad/s" },
  { id: "fly.catch", label: "Let go: its way comes to the nose this quickly", min: 1, max: 10, step: 0.5, def: 4.5, unit: "1/s" },
  { id: "fly.tight", label: "Braking, it comes round quicker by (slower as well, so its circle is much smaller)", min: 1, max: 5, step: 0.1, def: 3, unit: "×" },
  { id: "fly.bite", label: "Braking: how hard", min: 0, max: 150, step: 5, def: 80, unit: "m/s²" },
  { id: "fly.brake", label: "Speed, braking", min: 5, max: 80, step: 1, def: 15, unit: "m/s" },
  { id: "fly.thrust", label: "Thrust: how soon it has its speed back", min: 10, max: 80, step: 1, def: 30, unit: "m/s²" },
  { id: "fly.air", label: "Airbrake", min: 0, max: 120, step: 5, def: 42, unit: "m/s²" },
  { id: "fly.jets", label: "Turning: what the jets do", min: 10, max: 150, step: 5, def: 80, unit: "m/s²" },
  { id: "fly.wing", label: "Turning: what the wings do, at cruising speed", min: 0, max: 250, step: 5, def: 45, unit: "m/s²" },
  { id: "fly.most", label: "Turning: the most it stands", min: 50, max: 400, step: 10, def: 140, unit: "m/s²" },
  { id: "fly.edge", label: "Turning, on its side (A): harder by", min: 1, max: 2, step: 0.05, def: 1.6, unit: "×" },
  { id: "fly.slip", label: "How far it slides (nose off its way, for full lift)", min: 5, max: 60, step: 1, def: 20, unit: "°" },
  { id: "fly.follow", label: "Its way goes after the nose this quickly, at any speed (0: only as the wings lie)", min: 0, max: 12, step: 0.5, def: 3, unit: "1/s" },
  { id: "fly.own", label: "It turns as far as the stick is over (1), or towards where you look and aim (0)", min: 0, max: 1, step: 0.05, def: 0.6, unit: "×" },
  { id: "fly.let", label: "Let go, it stops turning at once, and the nose comes after (0: it turns until the nose is back)", min: 0, max: 1, step: 0.05, def: 1, unit: "×" },
  { id: "fly.in", label: "The stick: taken over within", min: 0.01, max: 0.3, step: 0.01, def: 0.03, unit: "s" },
  { id: "fly.out", label: "The stick, let go: gone within", min: 0.01, max: 0.4, step: 0.01, def: 0.2, unit: "s" },
  { id: "fly.fine", label: "The stick: how much of it is fine (1: even all the way)", min: 1, max: 6, step: 0.1, def: 2.4 },
  { id: "fly.flip", label: "Pulling the stick towards you climbs, as in an aeroplane (1), or pushing it up does (0)", min: 0, max: 1, step: 1, def: 0 },
  { id: "fly.reach", label: "The stick: how far it takes the crosshair (1: to the edge of the picture; less: you aim by turning the ship)", min: 0.15, max: 1, step: 0.05, def: 0.4, unit: "×" },
  { id: "fly.steep", label: "The steepest it climbs and dives", min: 30, max: 78, step: 1, def: 60, unit: "°" },
  { id: "fly.cost", label: "What turning costs in speed", min: 0, max: 0.4, step: 0.01, def: 0.03, unit: "×" },
  { id: "fly.hard", label: "… a soft turn less, a hard one more (0: as much as it turns, 1: by its square)", min: 0, max: 1, step: 0.05, def: 1, unit: "×" },
  { id: "fly.weight", label: "Weight: climbing slows, diving speeds up", min: 0, max: 40, step: 1, def: 18, unit: "m/s²" },
  { id: "fly.sink", label: "Slow, it sinks: share of its weight", min: 0, max: 1, step: 0.05, def: 0.3, unit: "×" },
  { id: "fly.torque", label: "Nose: how hard it is turned", min: 3, max: 60, step: 1, def: 45, unit: "rad/s²" },
  { id: "fly.spin", label: "Nose: how fast at most", min: 0.5, max: 8, step: 0.1, def: 5.3, unit: "rad/s" },
  { id: "fly.off", label: "Nose: no further off the way it flies than this (the guns' joints reach a little further)", min: 15, max: 90, step: 1, def: 33, unit: "°" },
  { id: "fly.lean", label: "Rolls into a turn", min: 0, max: 80, step: 1, def: 58, unit: "°" },
  { id: "fly.rolls", label: "How quickly it rolls into it", min: 2, max: 20, step: 0.5, def: 7, unit: "1/s" },
  { id: "fly.view", label: "How soon you look where it flies", min: 1, max: 10, step: 0.1, def: 4, unit: "1/s" },
  { id: "fly.soft", label: "… and how hard at most your view is swung round (0: no limit)", min: 0, max: 30, step: 0.5, def: 5.5, unit: "rad/s²" },
  { id: "fly.steady", label: "The picture takes this long to go along with a quick hand (rolling, up and down): what is only flicked, it hardly shows", min: 0, max: 0.6, step: 0.01, def: 0.4, unit: "s" },
  { id: "fly.level", label: "Let go, it levels out", min: 0, max: 4, step: 0.1, def: 0.8, unit: "1/s" },
  { id: "fly.wait", label: "… but only after so long; until then it flies on as you left it", min: 0, max: 3, step: 0.1, def: 1.4, unit: "s" },
  { id: "fly.tilt", label: "How steeply you look up and down with it", min: 0, max: 60, step: 1, def: 54, unit: "°" },
  { id: "fly.sway", label: "The ship moves aside in the picture", min: 0, max: 5, step: 0.1, def: 1.6, unit: "m" },
  { id: "fly.horizon", label: "The horizon leans with the ship", min: 0, max: 0.6, step: 0.01, def: 0.35, unit: "×" },
  { id: "fly.far", label: "Fast you are further behind it, braking closer", min: 0, max: 3, step: 0.1, def: 1, unit: "×" },
  { id: "fly.surge", label: "Speeding up, it draws away from you", min: 0, max: 0.06, step: 0.002, def: 0.02, unit: "s²" },
  { id: "way.canyon", label: "The canyon is a corridor (1), or you fly there as anywhere (0)", min: 0, max: 1, step: 1, def: 0 },
  { id: "way.catch", label: "On the way into a duct: it takes hold of you from so far", min: 20, max: 190, step: 10, def: 110, unit: "m" },
  { id: "way.speed", label: "In a corridor: speed", min: 20, max: 100, step: 1, def: 48, unit: "m/s" },
  { id: "way.pull", label: "In a corridor: drawn to the middle", min: 0, max: 5, step: 0.1, def: 2.8, unit: "1/s" },
  { id: "way.firm", label: "In a corridor: a light hand on the stick leaves you that pull (1), or loses it at once (0); and a narrow one draws harder", min: 0, max: 1, step: 0.1, def: 1 },
  { id: "way.hold", label: "In a corridor: how hard, at most", min: 0, max: 60, step: 1, def: 24, unit: "m/s²" },
  { id: "way.cushion", label: "In a corridor: the cushion at its sides", min: 1, max: 10, step: 0.1, def: 3, unit: "1/s" },
  { id: "way.rub", label: "In a corridor: what leaning on the cushion costs", min: 0, max: 1, step: 0.05, def: 0.85, unit: "×" },
  { id: "way.carry", label: "In a corridor: how much of a bend it flies for you", min: 0, max: 1, step: 0.05, def: 0.15, unit: "×" },
  { id: "way.follow", label: "In a corridor: its way goes after the nose this quickly (0: as outside)", min: 0, max: 12, step: 0.5, def: 8, unit: "1/s" },
  { id: "way.own", label: "In a corridor: how much of looking into a bend the nose leaves to you", min: 0, max: 1, step: 0.05, def: 1, unit: "×" },
  { id: "way.view", label: "In a corridor: how soon you look into a bend", min: 1, max: 12, step: 0.5, def: 5, unit: "1/s" },
  { id: "way.near", label: "… in a narrow one sooner by", min: 1, max: 3, step: 0.1, def: 1, unit: "×" },
  { id: "way.free", label: "In a corridor: how far the view goes along with you", min: 0, max: 0.8, step: 0.05, def: 0.15, unit: "×" },
]);

/** What a corridor does at a place: c how strongly (0…1), to: where it leads (m.look), bend: how much it turns per metre (to the left);
 *  off, offy: how far you are right of and above its middle; lim, limy: how far you may be. */
export interface Way { c: number; to: number; bend: number; off: number; offy: number; lim: number; limy: number;
  /** where it leads some way ahead, for the view to look into a bend in time (left out: guessed from how it turns here) */ see?: number;
  /** how steeply it climbs here and some way ahead (left out: it is level, and the view stays level too) */ rise?: number; climb?: number;
  /** how far you may be below its middle, where that is not limy */ floor?: number;
  /** how fast it goes in it (left out: way.speed) */ speed?: number }
/** The corridor you are in: on the training ground (course.ts) or in the reactor (room.ts). */
const wayHere = (w: World): Way | null => (w.m!.train ? wayThere(w) : wayAt(w));
/** How far ahead of the bend the view looks where the corridor does not say (s of flight), and how far at most. */
const LEAD = { t: 0.5, most: 0.42 };
/** So far off its way (rad) the nose begins to lose hold in a corridor, and so far on it has none left. */
const ROUND = { from: 0.7, over: 0.4 };
/** How it leans into the bends of the corridor (rad): fly says it, leaning reads it in the same tick. */
let bent = 0;
/** How far the nose may be off the way it flies (rad). In a corridor, where the view runs ahead of the way, there is no limit. Said by fly, read in the same tick, as above. */
let swing = 9;
/** Where the nose turns to: after the aim, but no further off its way than that. */
export function within(w: World, yaw: number, pitch: number): [number, number] { const m = w.m!, chi = wrap(Math.atan2(-m.gv[0], m.gv[1]) - m.look); if (m.sl) yaw += m.sl * (chi + (m.sb ?? 0) + 0.3 * yaw - yaw); const gam = Math.asin(clamp(w.ship.vy / Math.max(8, w.speed), -0.98, 0.98)); return [clamp(yaw, chi - swing, chi + swing), clamp(pitch, gam - swing, gam + swing)]; }

/** How fast it flies when left to itself: in the open as fast as on the road, in close quarters slower. */
export const cruise = (m: World["m"]) => P.get(m!.train ? "fly.cruise" : "fly.room");
/** All its forces grow with that speed: it turns as quickly (°/s), in a wider bend. The numbers are those for 80 m/s. */
const scale = (V0: number) => V0 / 80;
/** Drifting: how much of the angle between nose and way you look along with. */
const ALONG = 0.65;
/** The speed it goes for. */
export function pace(w: World, boosting: boolean, full: boolean): number {
  const m = w.m!, way = wayHere(w), c = way?.c ?? 0, free = cruise(m), v = free + ((way?.speed ?? P.get("way.speed")) - free) * c;
  if (boosting) return v * (m.train ? P.get("fly.boost") / free : 2);
  return v * (full ? 0.6 : 1) * (1 + (P.get("fly.brake") / free - 1) * m.br); // all power in the weapons: slower, but it flies
}

/** How quickly its way may turn at most (rad/s). */
const SPIN = 2.1, SPINS = 2.6; // (and braking)
/** Faster than any drive makes it, out of the warp: the air brakes it hard down to here. */
const RUSH = { v: 175, k: 1.5 }; // (at 80 m/s)
const G = Math.PI / 180, wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q));
/** A nose with a mass: turned towards `to` with so much torque, and stopped in time with the same. */
export function torque(q: number, rate: number, to: number, hard: number, most: number): [number, number] {
  const e = to - q, L = Math.abs(e), want = Math.sign(e) * Math.min(most, Math.sqrt(1.5 * hard * L), 14 * L), r = rate + clamp(want - rate, -hard * DT, hard * DT);
  return [q + r * DT, r];
}

/** One tick: the forces, and what they do. */
export function fly(w: World, boosting = false, full = false) {
  const m = w.m!, s = w.ship, a = m.aim, N = m.nose, way = wayHere(w), c = way?.c ?? 0, V0 = cruise(m), S = scale(V0), dead = m.mode === 1;
  let dr = m.sl ?? 0, db = m.sb ?? 0; const loose = P.get("fly.drift") > 0 && m.side !== 0 && c < 0.5 && !m.wall && !dead, look0 = m.look - ALONG * db; dr += ((loose ? 1 : 0) - dr) * (1 - Math.exp(-DT * (loose ? 9 : 5)));
  back(w); swing = P.get("fly.off") * G + c * 3 + Math.abs(db);
  let v = Math.max(8, Math.hypot(m.gv[0], s.vy, m.gv[1])), chi = Math.atan2(-m.gv[0], m.gv[1]), gam = Math.asin(clamp(s.vy / v, -0.98, 0.98));
  // ── lift: from the way it flies towards the nose ──
  // (in a corridor the view runs ahead of the way: the nose counts mostly from the way itself; less so in a narrow one, where you have no room to be late)
  const wide = way ? clamp((way.lim - 8) / 16, 0, 1) : 1, eyes = P.get("way.view") * (1 + (P.get("way.near") - 1) * (1 - wide));
  const see = way ? way.see ?? way.to + clamp(way.bend * v * LEAD.t, -LEAD.most, LEAD.most) : 0, askew = way ? wrap(chi - way.to) : 0, early = way ? c * wrap(see - way.to) * P.get("way.own") * (0.7 + 0.3 * wide) : 0, rise = way?.rise ?? 0, climb = way?.climb ?? rise, sooner = c * (climb - rise);
  // (fly.let: it goes after the nose, but no further than the hands still ask for: a pilot who lets go takes the lift away at once, the nose swings back by itself)
  const let_ = P.get("fly.let"), least = (q: number, to: number) => q + let_ * (clamp(q, Math.min(0, to), Math.max(0, to)) - q), yaw = least(N.yaw, -Math.atan(a.gx)), pitch = m.tilt + least(N.pitch - m.tilt, Math.atan2(a.gy, Math.hypot(1, a.gx)) - m.tilt);
  // (fly.own, for the jet: the stick alone says how fast it turns; what the view is behind by does not count)
  const calm = clamp((m.calm ?? 0) - P.get("fly.wait"), 0, 0.8) / 0.8, mine = P.get("fly.own") * (1 - c);
  const bh = (m.wall ? m.wall * 0.9 : wrap(look0 - early + yaw - chi) + mine * wrap(chi - look0 + early)) * Math.cos(gam), bv = pitch - sooner - gam + mine * (1 - calm) * (gam - m.tilt), b = Math.hypot(bh, bv) || 1e-6;
  const wing = S * P.get("fly.wing") * (v / V0) ** 2, lie = Math.sin(s.rolling ? 0 : s.roll) ** 2, jets = S * P.get("fly.jets"), most = S * P.get("fly.most"), weak = m.stun > 0 ? 0.25 : 1, tight = 1 + (P.get("fly.tight") - 1) * m.br * (1 - c), keen = tight * (P.get("fly.follow") + (P.get("way.follow") ? c * (P.get("way.follow") - P.get("fly.follow")) : 0)) * v, lift = (Math.tanh(b / (P.get("fly.slip") * G)) / b) * weak;
  /** What it does towards the nose, of all it can: as the wings give it; or, with fly.follow, whatever takes its way there in that time. */
  const pulls = (all: number) => (keen > 0 && !m.wall ? (Math.tanh((keen * b) / all) / b) * weak : lift) * all;
  const hold = way && askew * bh > 0 ? 1 - c * clamp((Math.abs(askew) - ROUND.from) / ROUND.over, 0, 1) : 1; // (nor can you turn round in one)
  const ah = bh * hold * pulls(m.wall ? 260 : Math.min(most, jets + wing * lie) * (m.side ? 1 + (P.get("fly.edge") - 1) * lie : 1)) * (1 - dr), g = m.train ? P.get("fly.weight") : 0;
  const av = bv * pulls(Math.min(most, jets + wing * (1 - lie))) - g * P.get("fly.sink") * clamp(1 - (v / (0.75 * V0)) ** 2, 0, 1);
  // ── thrust, drag, weight ──
  const drag = (v: number) => S * P.get("fly.thrust") * (v < V0 ? (v / V0) ** 2 : v / V0), to = dead ? 26 : pace(w, boosting, full), over = v > to ? Math.max(c * clamp((V0 - (way?.speed ?? P.get("way.speed"))) / 20, 0, 1), m.br, dead ? 1 : 0) : 0;
  m.thr += (drag(to) + (v < 0.9 * to ? 18 * S * (1 - Math.max(0, Math.sin(gam))) : 0) - m.thr) * (1 - Math.exp(-DT * 7)); // the drives take a moment, and push harder while there is much to make up
  const pays = Math.hypot(ah, av), along = m.thr * Math.cos(Math.min(1.4, b)) - drag(v) - S * over * (P.get("fly.air") + (P.get("fly.bite") - P.get("fly.air")) * m.br * (1 - c)) * Math.min(1, (v - to) / 12) - RUSH.k * Math.max(0, v - RUSH.v * S) - 18 * S * Math.sin(db) ** 2 - P.get("fly.cost") * pays * (1 + P.get("fly.hard") * (pays / (90 * S) - 1)) - g * Math.sin(gam);
  v = Math.max(12, v + along * DT); chi += clamp(ah / (v * Math.max(0.25, Math.cos(gam))), -SPIN - (SPINS - SPIN) * (tight > 1 ? m.br : 0), SPIN + (SPINS - SPIN) * (tight > 1 ? m.br : 0)) * DT; /* (never quicker than the view can follow, or it goes round on the spot for ever) */
  // ── the drift: the nose swings out, the way it goes comes after it slowly, and the drives push where the nose points. Let go, the way is taken to the nose ──
  let swirl = 0; { const T = (m.thr * Math.sin(db)) / v, k = tight * P.get("fly.drift"), round = loose ? clamp(k * db + T, -SPIN, SPIN) : clamp(P.get("fly.catch") * db, -SPINS, SPINS); chi += round * DT; swirl = dr * round;
    if (loose) db += clamp(6 * (-a.sx * P.get("fly.swing") * G - db), -P.get("fly.whip"), P.get("fly.whip")) * DT; else { db -= round * DT; if (Math.abs(db) < 0.004) db = 0; } m.sl = dr < 0.004 ? 0 : dr; m.sb = db; }
  const steep = Math.max(Math.abs(gam) - 0.001, Math.min(1.35, P.get("fly.steep") * G)); gam = clamp(gam + (av / v) * DT, -steep, steep);
  m.gv[0] = -Math.sin(chi) * Math.cos(gam) * v; m.gv[1] = Math.cos(chi) * Math.cos(gam) * v; s.vy = Math.sin(gam) * v; s.vx = 0;
  // ── where you look: where it flies, a little late; let go, it comes level ──
  const soon = P.get("fly.view"), own = P.get("way.free"); let turn = clamp(soon * wrap(chi + ALONG * db - m.look) + swirl, -3.5, 3.5);
  if (way) turn += c * (clamp(eyes * wrap(see + own * askew - m.look), -3, 3) - turn);
  const round = (turn - m.wy) * (1 - Math.exp(-DT * 12)), hard = P.get("fly.soft") * DT; m.wy += hard > 0 ? clamp(round, -hard, hard) : round; m.look += m.wy * DT;
  const nods = (m.tilt - m.ptilt) / DT; m.ptilt = m.tilt; const far = P.get("fly.tilt") * G; const wait = P.get("fly.wait"); m.calm = Math.max(Math.abs(a.sx), Math.abs(a.sy)) > 0.02 ? 0 : (m.calm ?? 0) + DT; // (a hand on the stick, however light, or steering to the side only: it stays as steep as you have it)
  let nod = 0.8 * soon * (gam - m.tilt) - P.get("fly.level") * m.tilt * (1 - Math.min(1, Math.abs(a.sy) * 1.5)) * (wait > 0 ? clamp((m.calm - wait) / 0.8, 0, 1) : 1);
  if (way) nod += c * (eyes * (climb + own * (gam - rise) - m.tilt) - nod);
  if (hard > 0) nod = nods + clamp(nod - nods, -hard, hard); // (up and down it is swung no harder than sideways)
  m.tilt = m.train || way?.rise !== undefined ? clamp(m.tilt + nod * DT, -far, far) : 0;
  bent = way ? c * clamp((way.bend * v * v) / 95, -0.75, 0.75) : 0; if (way) corridor(w, way);
  // ── ground and ceiling: it levels out ──
  if (m.train) { s.vy += (cushion(w, s.vy, v) - s.vy) * (1 - Math.exp(-DT * 10)) * (way?.limy && way.limy < 99 ? 1 - c : 1); const up = FLOOR + TRAIN.top - s.y; if (s.vy > 0 && up < 60) s.vy *= clamp(up / 60, 0, 1); }
  s.x += (m.gv[0] + Math.cos(m.look) * m.push[0]) * DT; m.d += (m.gv[1] + Math.sin(m.look) * m.push[0]) * DT; s.y += (s.vy + m.push[1]) * DT;
  if (!m.train && m.arm < 0) { const cave = m.route === 1, Y = cave ? CAVE.hi : MAIN.y, low = cave ? CAVE.lo : -Y, left = s.vy > 0 ? Y - s.y : s.y - low; if (left < 40) s.vy *= clamp(left / 40, 0, 1); s.y = clamp(s.y, low, Y); }
  const now = Math.hypot(m.gv[0], s.vy, m.gv[1]); m.psurge = m.surge; m.surge += (clamp((now - w.speed) / DT, -90, 130) - m.surge) * (1 - Math.exp(-DT * 5)); w.speed = now; if (m.stun > 0) m.stun--;
  m.psway = m.sway; m.sway += ((m.arm < 0 ? -m.wy / 1.4 : a.sx * 0.5) * P.get("fly.sway") - m.sway) * (1 - Math.exp(-DT * 3.5));
}
/** The field of a corridor: forces across it, on top of those of free flight. */
function corridor(w: World, way: Way) {
  const m = w.m!, s = w.ship, a = m.aim, c = way.c, R = [Math.cos(way.to), Math.sin(way.to)], r = m.gv[0] * R[0] + m.gv[1] * R[1], f = -m.gv[0] * R[1] + m.gv[1] * R[0], h = s.vy - Math.tan(way.rise ?? 0) * f;
  const pull = P.get("way.pull"), most = P.get("way.hold"), firm = P.get("way.firm"), side = P.get("way.cushion"), S = 10;
  // narrow ones hold harder: there is less room to be late in
  const tight = clamp(14 / (way.lim + 4), 0.6, 1.4), drawn = (off: number, v: number, stick: number) => clamp(4 * (-pull * tight ** firm * S * Math.tanh(off / S) - v), -most * tight, most * tight) * (1 - 0.85 * Math.min(1, 1.4 * Math.abs(stick)) ** (1 + firm));
  /** The cushion: how fast it may still go towards a side, and what is needed to keep it to that. */
  const kept = (off: number, v: number, lim: number, low = lim) => { const up = side * (lim - off), down = -side * (low + off); return clamp((v > up ? up - v : v < down ? down - v : 0) * 14, -170, 170); };
  const wall = kept(way.off, r, way.lim), floor = kept(way.offy, h, way.limy, way.floor), carry = (P.get("way.carry") * way.bend * f * Math.abs(f)) / Math.max(0.4, 1 + way.bend * way.off);
  const round = Math.sign(r) * 130 * clamp((Math.abs(Math.atan2(r, f)) - 0.95) / 0.4, 0, 1); // (thrown across it by a wall: it takes you round again)
  const ar = c * (drawn(way.off, r, a.sx) + wall - carry - round), ah = c * (drawn(way.offy, h, a.sy) + floor), V = Math.hypot(m.gv[0], m.gv[1]) || 1, rub = Math.min(V - 0.6 * (way.speed ?? P.get("way.speed")), c * P.get("way.rub") * Math.min(70, Math.hypot(wall, floor)) * DT);
  m.gv[0] += R[0] * ar * DT; m.gv[1] += R[1] * ar * DT; s.vy += ah * DT;
  if (rub > 0) { m.gv[0] -= (m.gv[0] / V) * rub; m.gv[1] -= (m.gv[1] / V) * rub; }
}
/** The picture is steadied: a low pass of two steps over the roll and over where the stick is. What is held it shows a moment later, what is only flicked hardly at all. The ship and the crosshair are as quick as ever. Once per tick, after it has moved. */
export function steady(w: World) {
  const m = w.m!, s = w.ship, T = P.get("fly.steady"), to = [s.roll - (s.rolling ? s.rollDir * turned(s.rollT) * Math.PI * 2 : 0), m.aim.cx, m.aim.cy]; if (T <= 0 || m.arena !== 1) { delete m.eye; return; }
  const k = 1 - Math.exp((-DT * 2) / T), e = (m.eye ??= to.flatMap((q) => [q, q, q])); to.forEach((q, i) => { e[3 * i] += (q - e[3 * i]) * k; e[3 * i + 2] = e[3 * i + 1]; e[3 * i + 1] += (e[3 * i] - e[3 * i + 1]) * k; });
}
/** How far it leans: as far as the nose is off, so that the wings carry it round. */
export const leaning = (w: World) => clamp(clamp(w.m!.nose.yaw / (0.55 * P.get("fly.reach")), -1, 1) * P.get("fly.lean") * G + bent, -1.2, 1.2);

/** At the edge of the world it turns back by itself, unless you are on your way into an arm. */
function back(w: World) {
  const m = w.m!, s = w.ship; if (m.arm >= 0) { m.wall = 0; return; }
  const T = m.train === 1, cave = m.route === 1, z = m.d - (T ? TRAIN.d : cave ? CAVE.d : CORE), lim = T ? EDGE : cave ? CAVE.fly : MAIN.fly, R = Math.hypot(s.x, z) || 1, ox = s.x / R, oz = z / R, out = -Math.sin(m.look) * ox + Math.cos(m.look) * oz;
  if (m.wall) { if (out < -0.35 || R < lim - 170) m.wall = 0; return; }
  const v = m.gv[0] * ox + m.gv[1] * oz; if (v <= 0 || out < 0.05 || R + v * 0.75 + 8 < lim || (!T && !cave && intoMouth(w) >= 0)) return;
  m.wall = -Math.cos(m.look) * ox - Math.sin(m.look) * oz < 0 ? 1 : -1;
}
