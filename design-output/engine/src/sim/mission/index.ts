// index.ts — one tick of the mission, and how it starts, ends and starts again.
import type { World } from "../world.ts";
import { type Packed, BTN } from "../../core/input.ts";
import { type Mission, K, F, USED, SHIPS, WRECKS } from "./types.ts";
import { DT, clamp, emit, lifeOf, rnd, rs } from "./util.ts";
import { SCRIPT, CHECKPOINTS, SOLIDS, QUIET, THROAT, HOME, TUNNEL_END, BREACH_ZONE, EXIT, BEND2, type Ev, FLAK } from "./level1.ts";
import { flyShip, bolts, drones, hurt, solidAt, rockHits, G, FRIGATE, inFlak, bump } from "./player.ts";
import { batteries, foes, shots, spawn } from "./foes.ts";
import { bossStep, startBoss, startEscape, rayNear, coreOpen } from "./boss.ts";
import { descentStep, startDescent, LEAVE, WAVES } from "./descent.ts";
import { TRAIN } from "./ground.ts";
import { again, startTraining, touchGround, trainingStep } from "./training.ts";
import { GATE_B, outside } from "./track.ts";
import { approaching, fullHere } from "./glide.ts";
import { mineBegin, mineStep } from "./mineplay.ts";
import { relayStep, saucerBegin, saucerStep, sheet } from "./saucerplay.ts";
import { RELAYS, gateOpen } from "./saucer.ts";
import { BEGIN, MINE, RANGE, SAUCER, SPUR, routeOf } from "./spurs.ts";
import { relays } from "./relays.ts";
import { HANG, atDoor, floor, letGo } from "./deck.ts";
import { DUCT } from "./duct.ts";
import { frameAt, headingAt, rail3 } from "./rail.ts";
import { trailStep } from "./ping.ts";
import { newHunter } from "./hunter.ts";
import { lookAt } from "./rail.ts";
import { CENTRE, E, closeTip, over, tipped, tipOpen } from "./energy.ts";

export function newMission(seed = 1): Mission {
  return {
    rt: 0, cov: [0, 0], on: 0, deck: 0, pdeck: 0, route: 0, veer: 0, tl: [0, 0], ktl: [0, 0], trail: 0, scent: 0, kscent: [0, 0], pg: [], rl: 0,
    t: 0, d: BEGIN - 70, pd: BEGIN - 70, seed: (seed * 7919 + 17) >>> 0, ids: 0, next: SCRIPT.findIndex((ev) => ev.at >= BEGIN), cp: 0, mode: 0, mt: 0, pb: 0,
    aim: { x: 0, y: 0, px: 0, py: 0, sx: 0, sy: 0, cx: 0, cy: 0, pcx: 0, pcy: 0, on: -1, gx: 0, gy: 0, pgx: 0, pgy: 0 },
    pw: [...CENTRE], last: [0.1, 0.1, 0.8], hold: 0, chord: 0, free: 0, shape: [0, 0, 0, 0], wings: 0, arms: 1,
    nose: { yaw: 0, pitch: 0, pyaw: 0, ppitch: 0, wy: 0, wp: 0, wr: 0 }, acc: [0, 0, 0, 0, 0], pacc: [0, 0, 0, 0, 0], boost: 1, shield: 1, heat: 0, dry: 0, jam: 0, quiet: 999, hull: 1, inv: 0, red: 0, shake: 0,
    gun: 0, gi: 0, shots: 0, rail: 0, pol: 0, polT: 999,
    mis: G.missiles, ping: 0, locks: [], lockT: 0, launchT: 0, dwell: 0, dwellId: -1,
    e: [], b: [], p: [], r: [], dr: [], fx: [], wr: [], kills: 0, deaths: 0, kcp: 0, rk: [],
    boss: { phase: 0, t: 0, a: 0, pa: 0, open: 0, popen: 0, beam: 0, ray: 0, pray: 0, hp: 1, cells: 15, doors: [0, 0, 0, 0, 0] },
    look: 0, plook: 0, wy: 0, arm: -1, was: [], arena: 0, gv: [0, 60], push: [0, 0], side: 0, tilt: 0, ptilt: 0, thr: 30, surge: 0, psurge: 0, stun: 0, gl: 0, slip: 0, hand: [0, 0, 0, 0], toss: 0, knock: 0, hs: 0, head: 0, om: 0, air: 0, cant: 0, pcant: 0, lean: 0, door: 0, doorB: 0, run: 0, lapT: 0, last1: 0, best: 0, bestB: 0, way: 1, beside: 0, hug: 0, phug: 0, dirn: 1, lapF: 0, auth: 1, sway: 0, psway: 0, train: 0, leave: 0, gold: 0, back: [], ring: 0, ringT: 0, br: 0, auto: 0, wall: 0, fired: -99, out: 0, dv: { k: 0, pk: 0, wave: 0, t: 0, sw: 0, phase: 0, tr: [], ev: null, dg: 0 }, hn: newHunter(),
    fire: -1e6, zone: -1, broke: 0, used: 0, risk: 0, riskT: 0, safeT: 0, rid: -1, hint: 0, hintT: 0, flak: 0,
  };
}
/** The training ground, instead of the level. */
export function newTraining(w: World): void { w.m = newMission(w.tick + 3); w.m.next = SCRIPT.length; startTraining(w); }
/** How long you are gone before you start again, in seconds. */
export const DEAD_FOR = 2.3;
/** The end: seconds you fly on over the ground, and when you may leave early. */
export const END = { all: 12, early: 3.5 };

export function respawn(w: World) {
  const m = w.m!, cp = m.cp, fresh = newMission(1);
  const keep = { t: m.t, seed: m.seed, ids: m.ids, cp, kills: m.kcp, kcp: m.kcp, deaths: m.deaths, used: m.used, pol: m.pol, fx: m.fx, broke: cp >= 6 ? 1 : 0, out: cp >= 9 && cp !== 11 ? m.out : 0, pw: m.pw, boss: { ...fresh.boss, phase: m.boss.phase, ray: m.boss.ray, pray: m.boss.ray, cells: m.boss.cells }, rk: m.rk, rl: m.rl, tl: [...m.ktl], ktl: m.ktl, trail: m.kscent[0], scent: m.kscent[1], kscent: m.kscent, ...(m.st ? { st: m.st } : {}) };
  Object.assign(m, fresh, keep);
  closeTip(m);
  m.d = m.pd = CHECKPOINTS[cp]; m.inv = 200; m.route = routeOf(m.d);
  m.next = SCRIPT.findIndex((ev) => ev.at >= m.d); if (m.next < 0) m.next = SCRIPT.length;
  const s = w.ship;
  Object.assign(s, { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, roll: 0, proll: 0, pitch: 0, ppitch: 0, rolling: false, rollT: 0, rollCd: 0 });
  w.speed = 60; m.look = m.plook = lookAt(m.d); { const c = w.cam; c.x = c.px = 0; }
  if (cp === 7) startBoss(w, clamp(m.boss.phase, 1, 3));
  if (cp === 8) startEscape(w);
  if (cp === 9 || cp === 10) startDescent(w, cp === 10 ? WAVES.length : 0);
  if (m.route === 1) mineBegin(w, cp);
  if (m.route === 2) saucerBegin(w, cp);
  emit(m, F.respawn, 0, 0, m.d);
}

function die(w: World) {
  const m = w.m!;
  m.mode = 1; m.mt = 0; m.deaths++; m.rail = 0; m.zone = -1; m.shake = 1.4;
  emit(m, F.dead, w.ship.x, w.ship.y, m.d);
  { const s = w.ship, N = m.nose; (m.wr ??= []).push({ id: 1e6 + m.deaths, k: K.you, x: s.x, y: s.y, d: m.d, vx: (s.x - s.px) * 18, vy: (s.y - s.py) * 18, vd: m.arena ? (m.d - m.pd) * 120 : Math.min(w.speed, 34), t: m.t, way: (m.deaths + m.seed) % 3, ex: N.pitch, ey: 0, yaw: N.yaw - (m.mode === 5 || m.out ? m.look : 0), ox: s.roll, free: 0, ...(m.mode === 5 && m.dv.k > 0 ? { air: m.dv.k } : {}) }); }
  emit(m, F.bigBoom, w.ship.x, w.ship.y, m.d, { vd: w.speed * 0.4, s: 0.9, a: 99 });
}

/** Everything solid you can fly into. */
function crash(w: World) {
  const m = w.m!, s = w.ship;
  if (m.mode === 1 || m.mode === 4) return;
  if (m.train) { touchGround(w, (v) => { if (m.t % 5 === 0) emit(m, F.crash, s.x, s.y, m.d + 1.5); m.shake = Math.max(m.shake, 0.2 + v * 0.02); }); return; }
  for (let i = 0; i < SOLIDS.length && !(m.route && m.arena); i++) {
    const q = SOLIDS[i], r = q.d - m.d;
    if (r > q.hd + 2.5 + (q.odd ? 28 : 0)) { if (r > 200) break; continue; }
    if (r < -q.hd - 1.5 || q.mine === "slit") continue; // (a slit: mineplay.ts)
    let nx = 0, ny = 0, hit = false;
    if (q.t === "rock") {
      if (rockHits(m, i) >= 3) continue;
      const D = Math.hypot(s.x - q.x, s.y - q.y, r); hit = D < q.r! * 0.9 + G.radius; nx = s.x - q.x; ny = s.y - q.y;
    } else {
      if (q.odd && r > q.hd + 2.5 && !m.cov[0]) continue;
      if (q.odd && m.cov[0]) { if (r < q.hd + 30 && Math.hypot(s.x - q.x, s.y - q.y) < 13) { s.x += (q.x - s.x) * DT * 2; s.y += (q.y - s.y) * DT * 2; } if (Math.abs(s.x - q.x) < q.hw - 2.4 && Math.abs(s.y - q.y) < q.hh - 1.6 || r > q.hd + 2.5) continue; } // (through the odd one: relays.ts)
      const c = solidAt(q, m), px = Math.abs(s.x - c.x) - q.hw, py = Math.abs(s.y - c.y) - q.hh;
      hit = px < G.radius * 0.8 && py < G.radius * 0.6;
      if (px > py) nx = Math.sign(s.x - c.x); else ny = Math.sign(s.y - c.y);
    }
    if (!hit || m.inv > 40) continue;
    const L = Math.hypot(nx, ny) || 1;
    const took = bump(m, q.t === "rock" ? 0.22 : 0.27, s, s), k = took ? 0.6 : 1;
    s.vx = (nx / L) * 62 * k; s.vy = (ny / L) * 52 * k; w.speed *= took ? 0.88 : 0.72;
    return;
  }
  // the armoured gate: the big shield goes through it, nothing else does
  if (!m.broke && !m.route && m.d > THROAT - 2) {
    if (over(m, 1)) { m.broke = m.t; m.shake = 1.5; m.shield *= 0.35; mark(m, 6); emit(m, F.breach, 0, 0, THROAT + 4, { vd: w.speed * 0.9, s: 2 }); }
    else { m.d = THROAT - 3; m.hull = 0; }
  }
}

/** A frigate lays its flak out of its turrets: no turret, no flak. */
const armed = (m: Mission, id: number) => m.e.some((q) => q.par === id && q.k === K.turret && q.hp > 0);

function zones(w: World) {
  const m = w.m!; batteries(w);
  let z = -1;
  if (m.mode === 0 && !m.broke && m.d > BREACH_ZONE[0] && m.d < BREACH_ZONE[1]) z = 1;
  else if (m.mode === 0 && m.broke && m.zone === 1 && m.d < BREACH_ZONE[1]) z = 1;
  else if (m.mode === 2 && m.boss.phase < 4 && m.arm < 0) z = 3; // the reactor: both, and you change between them; in its arms you fly
  else if (m.route === 1 && m.sp?.full && m.mode === 0) z = 3; // and the last part of the mine's two
  else if (m.mode === 3 || (m.train && fullHere(m))) z = 0;
  else if (m.mode === 5) z = 2;
  if (z !== m.zone) {
    m.zone = z;
    if (z < 0) closeTip(m); else { emit(m, F.tipOpen, 0, 0, m.d, { a: z }); const c = m.pw.findIndex((v, i) => v >= E.cap - 0.01 && tipOpen(m, i)); if (c >= 0) { m.last = [...CENTRE]; m.pw = [0, 1, 2].map((i) => (i === c ? 1 : 0)) as Mission["pw"]; } }
  }
  if (m.zone >= 0) for (let i = 0; i < 3; i++) if (!tipOpen(m, i) && m.pw[i] > E.cap + 0.01) closeTip(m);
  m.flak = 0;
  for (const ev of SCRIPT) if ("flakAt" in ev && m.d > ev.flakAt && m.d < ev.to) m.flak = ev.k * clamp((m.d - ev.flakAt) / 60, 0, 1) * clamp((ev.to - m.d) / 60, 0, 1);
  // heard from afar, before you are in it (what is seen of it: systems/fx/flak.ts)
  if (m.mode === 0 && m.d > FLAK.seen + 60 && m.d < FLAK.at && m.t % 24 === 0) emit(m, F.flak, rs(m) * 90, rs(m) * 50, FLAK.at + rnd(m) * 120, { s: 1.4 });
  const s = w.ship;
  if (m.flak > 0 && m.mode === 0 && m.t % 7 === 0) emit(m, F.flak, s.x + rs(m) * 46, s.y + rs(m) * 28, m.d + 18 + rnd(m) * 210, { s: 0.7 + rnd(m) * 0.8 });
  // every frigate lays its own round itself, and takes it along
  if (m.mode === 0) for (const e of m.e) {
    if (e.k !== K.frigate || e.hp <= 0 || !armed(m, e.id)) continue;
    m.flak = Math.max(m.flak, clamp((1 - inFlak(e, s, m.d)) * 5, 0, 1));
    if ((m.t + e.id * 5) % 16 === 0 && Math.abs(e.d - m.d) < 500) emit(m, F.flak, e.x + rs(m) * FRIGATE.flak.x, e.y + rs(m) * FRIGATE.flak.y, e.d + rs(m) * FRIGATE.flak.z, { s: 0.7 });
  }
  if (m.flak > 0.5 && m.mode === 0 && m.t % 26 === 0) { hurt(m, 0.062, "flak", -1, { x: s.x + rs(m) * 4, y: s.y + rs(m) * 3 }, s); emit(m, F.flak, s.x + rs(m) * 7, s.y + rs(m) * 5, m.d + 6 + rnd(m) * 8, { s: 0.6 }); }
}

/** The danger ahead, if there is one: what it needs, whether you are set for it, whose it is. */
function danger(w: World): [number, boolean, number] {
  const m = w.m!, s = w.ship;
  if (m.mode === 1 || m.mode === 4) return [0, false, -1];
  if (m.zone === 1 && !m.broke) return [2, over(m, 1), -1];
  if (m.train) return m.zone === 0 && !m.run && outside(m.hs) ? [4, m.pw[0] >= 0.99, -1] : [0, false, -1];
  if (m.zone === 0) return [4, m.pw[0] >= 0.99, -1];
  if (m.mode === 2) return rayNear(w) ? [2, over(m, 1), -1] : coreOpen(w) ? [3, tipped(m) === 2, -1] : [0, false, -1]; // a sheet comes: shield; else the core is before you: weapons
  if (m.mode === 5) return m.mt > LEAVE.turned * 120 && m.dv.phase < 2 ? [3, tipped(m) === 2, -1] : [0, false, -1];
  if (m.route === 2) return sheet(m) ? [2, over(m, 1), -1] : [0, false, -1];
  if (m.d > FLAK.at - FLAK.warn && m.d < FLAK.to - 60) return [2, over(m, 1), -1];
  // a frigate's flak, if you are about to fly into it: steering clear of it is an answer too
  let id = -1, near = 1e9;
  for (const e of m.e) {
    if (e.k !== K.frigate || e.hp <= 0 || !armed(m, e.id)) continue;
    const q = e.d - m.d, edge = q - FRIGATE.flak.z, side = Math.hypot((s.x - e.x) / FRIGATE.flak.x, (s.y - e.y) / FRIGATE.flak.y);
    if (q < -FRIGATE.flak.z * 0.8 || edge > (w.speed - e.vd) * 6 || side > (e.id === m.rid ? 1.25 : 1.05) || edge > near) continue;
    near = edge; id = e.id;
  }
  return id >= 0 ? [2, over(m, 1), id] : [0, false, -1];
}

/** Keeps what you have to do: the danger while your power is not right for it, or the key of something never used. */
function hints(w: World) {
  const m = w.m!, [risk, safe, id] = danger(w);
  if (risk !== m.risk || id !== m.rid) { m.risk = risk; m.rid = id; m.riskT = 0; m.safeT = 0; } else m.riskT++;
  m.safeT = risk && safe ? m.safeT + 1 : 0;
  let h = 0;
  if (m.mode === 1 || m.mode === 4) h = 0;
  else if (risk && !safe) h = risk;
  else if (approaching(w)) h = 8;
  else if (m.gl && m.last1 && m.hs >= GATE_B && m.hs < GATE_B + 260 && m.dirn > 0) h = 9; // a lap is done: up and away, or on
  else if (m.gl) h = 0;
  else if (!risk && !(m.used & USED.fire) && m.t > 260) h = 1;
  if (h !== m.hint) { m.hint = h; m.hintT = 0; } else m.hintT++;
}

/** A checkpoint: from here you start again, with what you have now. */
export function mark(m: Mission, cp: number) { m.cp = cp; m.kcp = m.kills; m.ktl = [...m.tl]; m.kscent = [m.trail, m.scent]; }
/** The level is over, on whichever way. */
function win(w: World) { const m = w.m!; if (m.mode === 4 || m.mode === 1) return; m.mode = 4; m.mt = 0; emit(m, F.win, 0, 0, m.d); }
/** Something counted along one way, counted along another from now on: it stays where it is in the world, and flies on as it does. near: about where. */
const F1 = { x: 0, z: 0, h: 0 };
function carry(q: { x: number; d: number; px?: number; pd?: number; vx?: number; vd?: number }, by: number) {
  const at = (x: number, d: number) => { frameAt(d, F1); return rail3(F1.x + x * Math.cos(F1.h), F1.z - x * Math.sin(F1.h), d + by); }, h = headingAt(q.d), [x, d] = at(q.x, q.d);
  if (q.pd !== undefined) { if (q.px !== undefined) [q.px, q.pd] = at(q.px, q.pd); else q.pd += by; }
  if (q.vx !== undefined && q.vd !== undefined) { const t = h - headingAt(d), c = Math.cos(t), n = Math.sin(t), vx = q.vx, vd = q.vd; q.vx = vx * c - vd * n; q.vd = vx * n + vd * c; }
  q.x = x; q.d = d;
}
/** Everything that is about, and you: to where the ways meet. x: how far the new one lies to the right of the old one there. */
function cross(w: World, route: number, by: number, x: number) {
  const m = w.m!, s = w.ship, c = w.cam, old = lookAt(m.d); m.route = route;
  const pts = (l: number[], n: number, i0: number) => { for (let i = i0; i + n <= l.length + 1 && i + 2 < l.length; i += n) { const q = { x: l[i], d: l[i + 2] }; carry(q, by); l[i] = q.x; l[i + 2] = q.d; } };
  for (const e of m.e) { if (e.fr) e.fr[2] += by; pts(e.tr, 3, 0); } for (const r of m.r) pts(r.tr, 3, 0); pts(m.pg, 4, 1);
  for (const q of [...m.e, ...m.b, ...m.p, ...m.r, ...m.dr, ...m.fx, ...(m.wr ?? [])]) carry(q, by);
  for (const q of m.dr) { const t = { x: q.tx, d: q.td }; carry(t, by); q.tx = t.x; q.td = t.d; }
  m.d += by; m.pd += by; m.fire += by; s.x -= x; s.px -= x; c.x -= x; c.px -= x; m.veer += old - lookAt(m.d);
}
/** Onto another way: it leaves this one here, and heads as this one does, so only what is counted changes. */
export function take(w: World, route: 1 | 2 | 3) {
  const m = w.m!, s = SPUR[route]!; cross(w, route, s.at - (route === 2 ? BEND2 : s.from), s.x0 ?? 0);
  m.next = SCRIPT.findIndex((ev) => ev.at >= m.d - 5); if (m.next < 0) m.next = SCRIPT.length;
  if (route === 1) mineBegin(w, 11); else if (route === 2) saucerBegin(w, 20);
}
/** Out of the service way: onto the cargo hall's deck, beside the main way. You have been round the gate. */
function back(w: World) {
  const m = w.m!; m.e = []; m.b = []; cross(w, 0, DUCT.to - DUCT.at - DUCT.len, -DUCT.x1); letGo(m); m.broke ||= m.t; mark(m, 6);
  const late = DUCT.to - 460; m.next = SCRIPT.findIndex((ev) => ev.at >= late); while ("cp" in SCRIPT[m.next]) m.next++;
}

/** One tick. `live` is false while you drop out of the warp: they fly, nobody shoots. */
export function missionStep(w: World, p: Packed, live = true) {
  const m = w.m!;
  m.pd = m.d; m.mt++;
  if (live) m.t++;
  if (!live) { m.d += 60 * DT; w.speed = 60; }
  else flyShip(w, m.mode === 4 ? [p[0], p[1], 0, 0, 0] : p);

  // the ship's shape: open drives, hunkered down, guns out; full only at a tip
  const goal = (i: number) => clamp((m.pw[i] - 0.4) / 0.4, 0, 1) * 0.75 + (m.pw[i] > 0.99 ? 0.25 : 0);
  for (let i = 0; i < 3; i++) m.shape[i] += (goal(i) - m.shape[i]) * (1 - Math.exp(-DT * 9));
  const swing = (q: number, open: boolean, s: number) => clamp(q + (open ? DT : -DT) / s, 0, 1), tip = tipped(m);
  m.wings = swing(m.wings, over(m, 0), 0.28); m.arms = swing(m.arms, tip !== 0 && (tip !== 1 || m.arena === 1), 0.35);
  m.shape[3] += ((m.dwell > 0 ? 1 : 0) - m.shape[3]) * (1 - Math.exp(-DT * (m.dwell > 0 ? 10 : 5)));

  while (m.mode === 0 && m.next < SCRIPT.length && SCRIPT[m.next].at <= m.d) {
    const ev: Ev = SCRIPT[m.next++];
    if ("cp" in ev) { if (ev.cp > m.cp) mark(m, ev.cp); } else spawn(w, ev);
  }
  if (live) zones(w);
  foes(w, live && m.mode !== 4);
  if (m.mode === 2 || (m.mode === 1 && m.arena && !m.train && !m.route)) bossStep(w);
  if (m.mode === 5) descentStep(w);
  if (m.mode === 6) trainingStep(w);
  if (live && !m.train) {
    if (m.route === 1) mineStep(w, () => win(w)); else if (m.route === 2) saucerStep(w, () => win(w)); else { if (!m.route) { trailStep(w); relayStep(w); } relays(w); }
  }
  bolts(w);
  shots(w);
  drones(w);
  if (live) crash(w);

  // where the ways part
  if (m.route === 0 && m.mode === 0 && m.scent >= 1 && m.pd < MINE.from && m.d >= MINE.from) take(w, 1);
  if (m.route === 0 && m.mode === 3 && gateOpen(m) && m.pd < BEND2 && m.d >= BEND2) take(w, 2);
  if (m.route === 0 && atDoor(m, w.ship.x) && m.pd < DUCT.from && m.d >= DUCT.from) take(w, 3);
  if (m.route === 3 && m.d >= DUCT.at + DUCT.len) back(w);
  if (m.route === 4 && m.d >= RANGE.at + RANGE.len) respawn(w); // the test level: round again
  if (!m.route && m.mode === 0 && m.d > TUNNEL_END - 30) { mark(m, 7); startBoss(w, 1); }
  if (m.mode === 3) {
    // the fire keeps close, and it is a little faster than anything but the tip
    m.fire = Math.max(m.fire + (112 + Math.min(26, m.mt / 60)) * DT, m.d - 430);
    m.shake = Math.max(m.shake, 0.12 + 0.4 * clamp(1 - (m.d - m.fire) / 260, 0, 1));
    if (m.fire > m.d - 9) m.hull = 0;
    if (!m.route && m.d > EXIT + 40) { m.kills++; startDescent(w); emit(m, F.bigBoom, 0, 0, EXIT - 40, { s: 11 }); m.shake = 1.3; } // the fire you rode comes out behind you
  } else if (m.mode === 4 && m.mt === 1 && !m.route) { m.zone = -1; m.pw = [...CENTRE]; m.b = []; m.e = []; m.inv = 1e6; m.look = m.plook = 0; }
  if (m.hull <= 0 && m.mode !== 1 && m.mode !== 4) die(w);
  if (m.mode === 1 && m.train) { if (m.mt > 1.5 * 120) again(w); }
  else if (m.mode === 1 && m.mt > DEAD_FOR * 120 && m.deaths < SHIPS) respawn(w);
  hints(w);
  m.fx = m.fx.filter((f) => m.t - f.t < lifeOf(f.k) * 120);
  if (m.wr?.length) m.wr = m.wr.filter((q) => m.t - q.t < (q.k === K.cruiser ? WRECKS.long : WRECKS.life) * 120);
  m.pb = (p[4] & (BTN.fire | BTN.shield | BTN.missile | BTN.power | BTN.split)) | (p[2] > 0 ? BTN.wasBoost : 0);
}
/** The last ship is gone, and the picture is dark. */
export const lost = (m: Mission) => m.mode === 1 && !m.train && m.deaths >= SHIPS && m.mt > DEAD_FOR * 120;
export const progress = (m: Mission) => clamp(m.mode === 4 || m.route === 2 ? 1 : m.route === 3 ? 0.8 : m.route ? 0.5 + (m.d - MINE.at) / MINE.len / 2 : (m.d - BEGIN) / (EXIT - BEGIN), 0, 1);
void K; void rs;

/** Places worth warping to (the workbench's buttons). */
export const PLACES = [
  { label: "Training ground", note: "the desert: free flight, rings, targets", d: TRAIN.d },
  { label: "Asteroids", note: "the start: into the asteroid field", d: BEGIN },
  { label: "Quiet field", note: "one quick enemy, only to be had with the ping", d: QUIET.at },
  { label: "Trace", note: "the same, empty: the trace to the mine", d: QUIET.at + 1 },
  { label: "Mine", note: "the second way out: the station in the asteroid", d: MINE.at },
  { label: "Mine, its engine", note: "who guards the deep shaft", d: CHECKPOINTS[14] },
  { label: "Mine, the deep", note: "past the plug", d: CHECKPOINTS[15] },
  { label: "Mine, its bottom", note: "what they dug out", d: CHECKPOINTS[18] },
  { label: "Carrier", note: "out of the asteroids: the fleet, and the carrier ahead", d: CHECKPOINTS[2] },
  { label: "Flank", note: "along the carrier's side to the hangar's mouth", d: CHECKPOINTS[4] },
  { label: "Reactor", note: "the first boss", d: CHECKPOINTS[7] },
  { label: "Escape", note: "out of the burning carrier", d: CHECKPOINTS[8] },
  { label: "Escape, gate open", note: "the same with all the relays shot: the third way out", d: CHECKPOINTS[8] + 1 },
  { label: "Saucer", note: "after the great saucer", d: SAUCER.at },
  { label: "Chase", note: "guns turned round, towards the planet", d: CHECKPOINTS[9] },
  { label: "Test level", note: "one of everything, a minute long: what npm test flies", d: RANGE.at },
  { label: "Planet", note: "over the clouds, with the hunter behind you", d: CHECKPOINTS[10] },
];
/** Stand somewhere in the level (for looking at it): distance, and the boss's phase if it is there. */
export function jumpTo(w: World, d: number, phase = 1) {
  if (d === TRAIN.d) { newTraining(w); return; }
  const route = routeOf(d); let cp = route ? 0 : 0; CHECKPOINTS.forEach((c, i) => { if (routeOf(c) === route && d >= c - 1) cp = i; });
  if (!route) { if (d < TUNNEL_END - 60) cp = Math.min(cp, 6); if (d < HOME) cp = Math.min(cp, 8); }
  w.m = newMission(w.tick + 3); w.m.cp = cp; w.m.boss.phase = phase; w.m.boss.cells = phase > 1 ? 0 : 15; w.m.t = 1200;
  respawn(w); w.m.fx = []; w.m.wr = []; w.m.inv = 0;
  if (cp === 9 || cp === 10) w.m.out = w.m.t - 40 * 120;
  if (cp < 7 || route) { w.m.d = w.m.pd = d; const n = SCRIPT.findIndex((ev) => ev.at >= (route ? Math.max(d - 500, CHECKPOINTS[cp]) : d - 500)); w.m.next = n < 0 ? SCRIPT.length : n; }
  if (route === 3) { w.m.route = 3; w.m.cp = 5; w.m.on = 1; w.m.deck = w.m.pdeck = 1; w.ship.y = w.ship.py = floor(w.m) + HANG; }
  if (d === QUIET.at + 1) { w.m.tl = [100, 100]; w.m.ktl = [100, 100]; }
  if (cp === 8 && d === CHECKPOINTS[8] + 1) w.m.rl = (1 << RELAYS) - 1;
  if (cp === 8) { w.m.d = w.m.pd = d; w.m.fire = d - 300; w.m.zone = 0; w.m.pw = [1, 0, 0]; w.speed = 172; }
}
