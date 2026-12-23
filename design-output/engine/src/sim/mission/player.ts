// player.ts — your ship in a mission: steering and the aim point, boost, guns and heat,
// the railgun and polarity, missiles, salvage drones, and taking hits.
import { TRAIN } from "./ground.ts";
import { hands } from "./training.ts";
import { attach, race, release } from "./glide.ts";
import { room } from "./terrain.ts";
import { fly, leaning, steady, torque, within } from "./flight.ts";
import { through } from "../camera.ts";
import { astern, boresight, heavy, JOINT, JOINT_BACK, muzzle, turned, wring } from "./attitude.ts";
import type { World } from "../world.ts";
import { BTN, brake, has, mx, my, type Packed } from "../../core/input.ts";
import { MOUNTS } from "./mounts.ts";
import { type Mission, type Enemy, type Bolt, K, F, USED, WRECKS } from "./types.ts";
import { letGo, press, slide, wide } from "./deck.ts";
import { KINDS } from "./kinds.ts";
import { PING, lit, send, waves } from "./ping.ts";
import { DT, clamp, emit, rs, rnd } from "./util.ts";
import { E, cadence, over, pay, powerButton, recharge, tipped } from "./energy.ts";
import { drift, evenHere, glide, open, picX, seen } from "./see.ts";
import { lookAt } from "./rail.ts";
import { upOf } from "./foes.ts";
import { Nr, ST, standing, target, wear, standsOn, bare, cruiserOf } from "./standing.ts";
import { inSight, MAIN, solid } from "./room.ts";
import { broken, flysOn, shown, weak } from "./weak.ts";
import { dive } from "./descent.ts";
import * as params from "../../core/params.ts";
import { roomAt, paceAt, insideAt, CARGO, SOLIDS, CORE, THROAT, EXIT, QUIET, type Solid } from "./level1.ts";

const TAU = Math.PI * 2;
params.group("nose", "Nose (turns after the guns)", [
  { id: "nose.slow", label: "How quick, for small movements", min: 2, max: 20, step: 0.5, def: 6, unit: "1/s" },
  { id: "nose.fast", label: "How quick when the guns run out of joint", min: 6, max: 40, step: 1, def: 23, unit: "1/s" },
]);
params.group("thr", "Thrusters", [{ id: "thr.drag", label: "Drag they work against (0: they only start and stop it)", min: 0, max: 5, step: 0.1, def: 1.5, unit: "1/s" }]);
params.group("bank", "Bank (ship on its side)", [
  { id: "bank.lean", label: "Leans into a turn by itself", min: 0, max: 1, step: 0.02, def: 0, unit: "rad" },
  { id: "brake.fine", label: "On the brake: the aim is finer by", min: 0, max: 0.8, step: 0.05, def: 0.2 },
  { id: "brake.slow", label: "On the brake: the aim is slower by", min: 0, max: 2, step: 0.05, def: 0, unit: "×" },
  { id: "bank.side", label: "Faster to the sides", min: 1, max: 2, step: 0.05, def: 1.35, unit: "×" },
  { id: "bank.turn", label: "How quickly it turns over", min: 4, max: 24, step: 1, def: 12 },
]);
export const G = {
  aimX: 0.36, aimY: 0.27, aimTau: 0.1, aimBack: 0.24,
  boltSpeed: 660, boltLife: 1.15,
  tap: 0.2, // shield button: shorter flips the polarity
  railRate: 0.42, railMin: 0.05, // shield (absolute) put into the rail per second; least that fires
  missiles: 6, missileTime: 18, lockFade: 4,
  radius: 1.5,
};
/** How big each kind is to a bolt. */
export const SIZE: Record<number, number> = { 0: 4.4, 1: 3.2, 2: 4.6, 3: 9, 4: 11, 5: 8, 6: 51, 8: 10, 16: 7, 17: 13, 18: 7.5, 9: 2.6, 10: 9, 11: 7, 12: 5, 13: 6, 14: 5.6, 20: 3.6, 21: 3.2, 22: 14, 23: 17 };
/** Half the size of the long ones: they are hit wherever the hull is met. */
export const HULL: Record<number, { hx: number; hy: number; hz: number }> = { 4: { hx: 10, hy: 11, hz: 80 }, 8: { hx: 12, hy: 8, hz: 33 } };
/** Both carry guns of their own, which go first, and go down with them. */
export const carries = (k: number) => k === K.frigate || k === K.gunship;
/** The frigate's hull, half its size, and the flak it lays round itself. */
export const FRIGATE = { hx: 10, hy: 11, hz: 80, flak: { x: 50, y: 40, z: 150 } };
/** Where you are in a frigate's flak: under 1 is inside. */
export const inFlak = (e: { x: number; y: number; d: number }, s: { x: number; y: number }, d: number) => Math.hypot((s.x - e.x) / FRIGATE.flak.x, (s.y - e.y) / FRIGATE.flak.y, (e.d - d) / FRIGATE.flak.z);

export function hurt(m: Mission, amt: number, kind: "small" | "heavy" | "charged" | "flak" | "crash" | "ray", pol: number, at: { x: number; y: number }, s: { rolling: boolean }): "hit" | "bounced" | "absorbed" | "none" {
  if (m.mode === 1 || m.mode === 4) return "none";
  if (kind !== "flak" && m.inv > 0) return "none";
  const p = { x: at.x, y: at.y };
  if (kind === "small" && (s.rolling || over(m, 1))) { emit(m, F.deflect, p.x, p.y, m.d, { a: s.rolling ? 0 : 1 }); return "bounced"; }
  if (kind === "charged") {
    if (pol === m.pol && m.pw[1] > 0.03 && m.rail === 0) { m.shield = Math.min(1, m.shield + 0.07 / m.pw[1]); emit(m, F.absorb, p.x, p.y, m.d, { a: pol }); return "absorbed"; }
    amt *= 2;
  }
  if (kind === "ray") { if (over(m, 1)) { emit(m, F.shieldHit, p.x, p.y, m.d, { a: m.pol, s: 1.6 }); m.shake = Math.max(m.shake, 0.15); return "bounced"; } } // the big shield goes through it, nothing less
  if (kind === "flak" && over(m, 1)) { emit(m, F.shieldHit, p.x, p.y, m.d, { a: m.pol, s: 0.5 }); m.shake = Math.max(m.shake, 0.12); return "bounced"; }
  if (tipped(m) === 1) amt *= 0.1; else if (over(m, 1)) amt *= 0.45; // the big shield also takes the sting out of big shots
  m.quiet = 0;
  const have = m.shield * m.pw[1];
  if (have >= amt) { m.shield -= amt / m.pw[1]; emit(m, F.shieldHit, p.x, p.y, m.d, { a: m.pol, s: Math.min(2, amt * 12) }); m.shake = Math.max(m.shake, 0.15 + amt * 1.5); }
  else {
    if (have > 0.004) emit(m, F.noShield, p.x, p.y, m.d);
    m.shield = 0;
    const seg = Math.min(3, Math.max(1, Math.round((amt - have) / 0.06)));
    m.hull = Math.max(0, Math.round((m.hull - seg * 0.1) * 100) / 100);
    m.inv = m.red = 42; m.shake = Math.max(m.shake, 0.7);
    emit(m, F.hullHit, p.x, p.y, m.d, { s: seg });
  }
  return "hit";
}

/** Flown into something solid: the shield takes it, if there is enough of it, and then it is a push and a ripple, no more;
 *  else it is the hull. */
export function bump(m: Mission, amt: number, at: { x: number; y: number }, s: { rolling: boolean }) {
  m.inv = 0; const h = m.hull; hurt(m, amt, "crash", -1, at, s);
  const took = m.hull === h; m.inv = took ? 60 : 110; m.shake = Math.max(m.shake, took ? 0.25 : 1);
  if (!took) emit(m, F.crash, at.x, at.y, m.d + 1.5);
  return took;
}

/** Where to shoot to hit something that moves: tangents from where you look, how far ahead it is now (r), and the place
 *  itself in the picture. A shot flies straight and takes the ship's own way along. */
export function lead(w: World, e: { x: number; y: number; d: number; vx: number; vy: number; vd: number }, speed = G.boltSpeed) {
  const m = w.m!, eye = open(w), P = seen(w, e.x, e.y, e.d), V = eye.toPic(e.vx, e.vy, e.vd, e.d, [0, 0, 0]), q = drift(w), S = eye.toPic(m.arena ? q[0] : 0, m.arena ? q[1] : 0, q[2], m.d, [0, 0, 0]);
  const vx = V[0] - S[0], vy = V[1] - S[1], vz = -(V[2] - S[2]); let t = 0;
  for (let i = 0; i < 3; i++) t = clamp(Math.hypot(P[0] + vx * t, P[1] + vy * t, P[2] + vz * t) / speed, 0, 1.3);
  const X = P[0] + vx * t, Y = P[1] + vy * t, R = Math.max(4, P[2] + vz * t);
  return { x: X / R, y: Y / R, r: P[2], X: X + eye.pic, Y: Y + w.ship.y, Z: -R };
}

/** What cannot be hurt now, or not from here, is not aimed at. */
function aimable(w: World, e: Enemy, r: number) {
  const m = w.m!; if (e.hp <= 0 || r < 12) return false;
  if (weak(e)) return shown(w, e);
  if (KINDS[e.k]?.quiet || KINDS[e.k]?.hidden?.(w, e)) return false;
  if (e.k === K.core) return m.boss.phase >= 2 && m.boss.phase < 4;
  if (e.k === K.hunter || e.k === K.debris) return false; // (of the hunter, its parts are)
  return true;
}
/** The target nearest the aim line, within the help the guns give. */
function pick(w: World, wide: number): Enemy | null {
  const m = w.m!;
  let best: Enemy | null = null, bd = 1;
  for (const e of [...m.e, ...standing(m)]) {
    const L = lead(w, e), r = L.r;
    if (!aimable(w, e, r) || r > 620 || !inSight(w, e)) continue;
    if (carries(e.k) && m.e.some((q) => q.par === e.id && (!weak(q) || shown(w, q)))) continue; // its turrets first, and its weak points
    const big = e.k === K.clamp || e.k === K.reactor, a = Math.hypot(L.x - m.aim.x, L.y - m.aim.y), lim = (big ? wide * 0.4 : wide) + (SIZE[e.k] * 0.8) / r; // (a cruiser's clamps only if you point at them: they must not draw the guns off a fighter)
    const c = a / lim * (e.id === m.aim.on ? 0.75 : 1) * (e.k === K.core ? 1.3 : big ? 2.2 : e.id >= ST ? 1.5 : 1); // (what stands there waits: whoever flies comes first)
    if (c < bd) { bd = c; best = e; }
  }
  return best;
}

/** A turret: the aim moves in the picture first, and only towards its edge does the view turn with it. (−1…1) */
export const edgeTurn = (q: number) => Math.sign(q) * Math.max(0, (Math.abs(q) - 0.4) / 0.6);

/** How far the ship's camera turns with the aim: up and down it follows a turret further. (view.ts draws it so.) */
export const camUp = (m: Mission) => 4 + 26 * (m.mode === 5 ? clamp((m.shape[2] - 0.75) / 0.25, 0, 1) : m.arena ? 0.4 : 0);
/** The aim for a stick held at (x, y): in the middle small and fine, fully over it runs along the edge of the screen,
 *  corners too, so that everything you see can be hit. The second pair: the fine part alone, which the camera follows. */
export function aimFor(w: World, x: number, y: number): [number, number, number, number] {
  const m = w.m!, down = m.mode === 5, free = m.arena === 1, gun = down;
  const L = Math.hypot(x, y), r = Math.max(Math.abs(x), Math.abs(y)), k = L > 1e-6 ? Math.min(1, L) / r : 0, qx = x * k, qy = y * k; // a stick's round way, stretched to a square
  const fine = 1 - params.get("brake.fine") * m.br, cx = qx * G.aimX * fine, cy = qy * fine * (down ? (y > 0 ? 0.62 : 0.3) : gun ? 0.6 : free ? 0.4 : G.aimY);
  const D = 40 + params.get("cam.dist"), up = params.get("cam.look") - params.get("cam.height");
  const [ex, ey] = through(qx * EDGE, qy * EDGE, down ? 0 : Math.atan2(cx * 5, D), down ? Math.atan2(cy * 16, 42.5) : Math.atan2(up + cy * camUp(m), D), w.cam.fov + (down ? 0 : clamp((w.speed - 115) / 70, 0, 1) * 14));
  const far = Math.min(1, Math.max(Math.abs(qx), Math.abs(qy))) ** (free ? params.get("fly.fine") : 4);
  if (m.gl) { const c = Math.cos(m.tilt), n = Math.sin(m.tilt), Y = cy * 0.7; return [(cx * 0.6) / Math.max(0.2, c - Y * n), (Y * c + n) / Math.max(0.2, c - Y * n), cx * 0.3, 0]; } // (on the ground the stick steers; the aim goes along a little)
  const near = free ? params.get("fly.reach") : 1, X = (cx + (ex - cx) * far) * near, Y = (cy + (ey - cy) * far) * near, c = Math.cos(m.tilt), n = Math.sin(m.tilt), f = Math.max(0.2, c - Y * n); // (you may look up or down with the ship)
  return [X / f, (Y * c + n) / f, cx * near, cy * near];
}
const EDGE = 0.94;
/** The stick that aims there (for the pilot). */
export function stickFor(w: World, ax: number, ay: number): [number, number] {
  let x = 0, y = 0;
  for (let i = 0; i < 24; i++) { const q = aimFor(w, x, y), s = 0.5 / (0.3 + 4 * Math.max(Math.abs(x), Math.abs(y)) ** 3); x = clamp(x + (ax - q[0]) * s, -1, 1); y = clamp(y + (ay - q[1]) * s, -1, 1); }
  return [x, y];
}

export function flyShip(w: World, p: Packed) {
  const m = w.m!, s = w.ship, alive = m.mode !== 1;
  const pow = alive ? powerButton(m, p) : { chord: false, steer: false };
  const own = hands(w), ix = pow.steer || !alive ? 0 : mx(p) * own, iy = pow.steer || !alive ? 0 : -my(p) * own * (m.arena === 1 && !m.gl && params.get("fly.flip") ? -1 : 1);

  // ── brake, boost and rail speed ──
  m.br += ((alive && !m.auto ? brake(p) : 0) - m.br) * (1 - Math.exp(-DT * 9)); if (m.br < 0.002) m.br = 0; if (m.br > 0.9) m.used |= USED.brake;
  const tip = tipped(m), surf = m.gl > 0, want = alive && (surf ? has(p, BTN.fire) : p[2] > 0) && own > 0.5 && !pow.chord && m.br < 0.3;
  if (m.dry && m.boost > 0.16) m.dry = 0;
  let boosting = want && ((tip === 0 && !m.gl) || (m.boost > 0 && !m.dry)) && tip !== 1 && tip !== 2;
  // in surface mode it comes in bursts: a press is one, held it is one after the other
  if (surf) { if (!(m.jet! > 0) && boosting) { m.jet = params.get("glide.burst"); m.shake = Math.max(m.shake, 0.12); } boosting = m.jet! > 0 && alive && m.boost > 0 && m.br < 0.3; m.jet = boosting ? m.jet! - DT : 0; }
  if (boosting && (tip !== 0 || m.gl)) {
    m.boost = Math.max(0, m.boost - (E.boostUse * DT) / Math.max(0.05, m.pw[0]) * (over(m, 0) ? 0.8 : 0.55));
    if (m.boost <= 0) { m.dry = 1; emit(m, F.empty, s.x, s.y, m.d); }
    m.used |= USED.boost;
  }
  // a turret: everything else is switched off. In the reactor the ship drifts to a stop, on the way down it flies itself
  const free = m.arena === 1, down = m.mode === 5, gunner = down;
  let v = paceAt(m.d);
  if (down || (m.mode === 4 && !m.route)) v = dive.speed(m);
  else if (gunner) v = 5;
  else if (free && !m.auto) v = w.speed; // (its forces say: flight.ts)
  else if (tip === 0) v = boosting ? 188 : 172;
  else if (boosting) v += over(m, 0) ? 88 : 50;
  if (m.on && !m.route) v = Math.max(v, boosting ? 150 : 88);
  if (!free && !down && m.mode !== 4) v *= 1 - 0.4 * m.br;
  if (m.mode === 1 && !(free && !m.auto)) v = 26;
  const ds = v - w.speed;
  w.speed += Math.sign(ds) * Math.min(Math.abs(ds), (gunner && !down ? 55 : 150) * DT);

  // ── steering: the aim point goes where you push, the ship follows it ──
  const nim = m.pw[0] < 1 / 3 ? 0.8 + 0.6 * m.pw[0] : 1 + 0.75 * (m.pw[0] - 1 / 3); // 0.8 … 1 … 1.35 (1.5 at the tip)
  const a = m.aim;
  a.px = a.x; a.py = a.y;
  // (braking: the same small push of the stick moves the aim a little less far)
  const kind = m.gl ? "glide" : free && !m.auto ? "fly" : "", taken = kind ? params.get(`${kind}.in`) : G.aimTau, gone = kind ? params.get(`${kind}.out`) : G.aimBack;
  const ka = (i: number) => 1 - Math.exp(-DT / ((i ? taken : gone) * (1 + params.get("brake.slow") * m.br)));
  a.sx += (ix - a.sx) * ka(ix); a.sy += (iy - a.sy) * ka(iy); a.pcx = a.cx; a.pcy = a.cy; [a.x, a.y, a.cx, a.cy] = aimFor(w, a.sx, a.sy);
  if (!free && !down && alive) press(w, has(p, BTN.lock), has(p, BTN.lift)); else if (m.on) letGo(m);
  const acc = 235 * nim, top = 52 * nim;
  // on its side: the wings carry it left and right, so it is faster there
  const v0x = s.vx, v0y = s.vy, n0 = { ...m.nose };
  if (!alive || down || m.gl || !has(p, BTN.bank)) m.side = 0; else if (Math.abs(ix) > (m.side ? 0.6 : 0.25)) m.side = -Math.sign(ix); // it stays on that side until you let go, or steer hard the other way
  const bank = m.side, side = bank ? params.get("bank.side") : 1;
  m.plook = m.look;
  if (m.train && alive) { if (!m.gl && has(p, BTN.lock)) attach(w); else if (m.gl && has(p, BTN.lift)) release(w); }
  if (m.gl) race(w, a.sx, has(p, BTN.bank) && Math.abs(ix) > 0.1, boosting, tip === 0, has(p, BTN.bank), p[2] / 255);
  else if (free && !m.auto) fly(w, boosting, tip === 2);
  else {
    if (!down) s.vx += ix * acc * side * DT;
    if (!gunner && !m.auto && !m.on) s.vy += iy * acc * 0.86 * DT;
    const damp = Math.exp(-5.2 * DT);
    s.vx *= damp; s.vy *= damp;
    const sp = Math.hypot(s.vx / side, s.vy);
    if (sp > top && !s.rolling) { s.vx *= top / sp; s.vy *= top / sp; }
    if (down) dive.fly(w, edgeTurn(a.sx));
    else {
      slide(w);
      s.x += (s.vx + m.push[0] * (free ? 0 : 1)) * DT; s.y += (s.vy + m.push[1]) * DT;
      if (!free) { const [hw, lo, hi] = roomAt(m.d); const W = wide(m, hw); if (W - hw > 1 || m.deck <= 0) edge(s, "x", "vx", -W, W); else { edge(s, "x", "vx", -hw, hw, 0.55); } if (!m.on) edge(s, "y", "vy", m.deck > 0 && !m.route ? lo - 24 * m.deck : lo, hi, m.deck > 0 ? 0.45 : 9); }
    }
  }
  if (!s.rolling) [s.roll, m.nose.wr] = heavy(s.roll, m.nose.wr, down ? dive.lean(w) : bank ? s.roll + Math.max(-1.8, Math.min(1.8, bank * (TAU / 4 - 0.37 * Math.min(1, (m.sl ?? 0) * 1.5)) - s.roll)) : m.gl ? m.lean - m.cant : free && !m.auto ? leaning(w) : -(s.vx / 52) * params.get("bank.lean"), bank ? params.get("bank.turn") * 1.7 : free && !m.auto ? params.get("fly.rolls") : params.get("bank.turn") * 0.8, DT);
  if (s.rollCd > 0) s.rollCd -= DT;
  // ── the push: up, down, or to a side, and then it is a barrel roll; without the stick to the side it lies on ──
  if (alive && !gunner && !m.auto && !s.rolling && s.rollCd <= 0 && !m.gl && has(p, BTN.dash)) {
    const L = Math.hypot(ix, iy), x = L > 0.25 ? ix / L : bank ? -bank : s.vx < 0 ? -1 : 1, y = L > 0.25 ? iy / L : 0, V = (free ? 84 : 50) * nim;
    m.push = [x * V, y * V]; emit(m, F.roll, s.x, s.y, m.d);
    if (Math.abs(x) >= 0.5) { s.rolling = true; s.rollT = 0; s.rollDir = x < 0 ? 1 : -1; } else s.rollCd = 0.55;
  }
  { const k = Math.exp(-DT / 0.26); m.push[0] = Math.abs(m.push[0]) < 0.3 ? 0 : m.push[0] * k; m.push[1] = Math.abs(m.push[1]) < 0.3 ? 0 : m.push[1] * k; }
  if (s.rolling) {
    // once round from however it lies now, so a roll out of a bank does not jump
    const more = Math.min(DT / 0.56, 1 - s.rollT);
    const by = s.rollDir * TAU * (turned(s.rollT + more) - turned(s.rollT));
    s.rollT += more; s.roll += by; m.nose.wr = by / DT;
    if (s.rollT > 1 - 1e-9) { s.rolling = false; s.rollT = 0; s.rollCd = 0.25; s.roll = Math.atan2(Math.sin(s.roll), Math.cos(s.roll)); }
  }

  // ── guns ──
  const target = pick(w, tip === 2 ? 0.13 : 0.075);
  a.on = target?.id ?? -1;
  {
    const L = target ? lead(w, target) : a, k = 1 - Math.exp(-DT / 0.03), N = m.nose;
    a.pgx = a.gx; a.pgy = a.gy; a.gx += (L.x - a.gx) * k; a.gy += (L.y - a.gy) * k;
    // the nose after the guns: slowly, and the sooner the less joint they have left
    const ty = down ? 0 : -Math.atan(a.gx), tp = down ? 0 : Math.atan2(a.gy, Math.hypot(1, a.gx)), far = Math.min(1.9, Math.max(Math.abs(ty - N.yaw), Math.abs(tp - N.pitch)) / JOINT), q = params.get("nose.slow") + (params.get("nose.fast") - params.get("nose.slow")) * far * far;
    N.pyaw = N.yaw; N.ppitch = N.pitch;
    if (m.gl) { const far = 1 - Math.exp(-DT * 14), y = Math.atan2(Math.sin(m.head - m.look), Math.cos(m.head - m.look)) + m.om * 0.12; N.wy = (y - N.yaw) * far / DT; N.yaw += (y - N.yaw) * far; N.wp = (m.tilt * 1.2 - N.pitch) * far / DT; N.pitch += (m.tilt * 1.2 - N.pitch) * far; }
    else if (free && !m.auto) {
      const T = params.get("fly.torque"), M = params.get("fly.spin"), [y, q] = within(w, ty, tp); [N.yaw, N.wy] = torque(N.yaw, N.wy, y, T, M); [N.pitch, N.wp] = torque(N.pitch, N.wp, q, T, M);
    }
    else { [N.yaw, N.wy] = heavy(N.yaw, N.wy, ty, q, DT); [N.pitch, N.wp] = heavy(N.pitch, N.wp, tp, q, DT); }
    s.pitch = -N.pitch; // (as the ship systems take it: down)
    // what push all this took: its acceleration, and what the drag eats while it moves; the valves take a moment
    const drag = params.get("thr.drag"), now = [(s.vx - v0x) / DT + drag * s.vx + m.push[0] * 5, (s.vy - v0y) / DT + drag * s.vy + m.push[1] * 5, (N.wy - n0.wy) / DT, (N.wp - n0.wp) / DT, (N.wr - n0.wr) / DT], kv = 1 - Math.exp(-DT / 0.03);
    m.pacc = m.acc; m.acc = m.acc.map((v, i) => v + (now[i] - v) * kv);
  }
  const fire = alive && !m.gl && m.mode !== 4 && has(p, BTN.fire) && !pow.chord && tip !== 0 && (tip !== 1 || free) && m.arms >= 1; // (only guns that are out can fire)
  const shooting = fire && !(down && !dive.armed(m));
  if (!shooting) m.gun = 1; // the first round is ready
  else {
    m.used |= USED.fire;
    const big = over(m, 2), full = tip === 2, per = (cadence(m) * 4) / 7200, eye = open(w);
    const lie = down ? astern(m.look, s.roll) : { yaw: m.nose.yaw, pitch: m.nose.pitch, roll: s.roll }, wr = wring(s.rolling, s.rollT, s.roll), gx = a.gx + wr[0], gy = a.gy + wr[1], [tx, ty] = boresight(gx, gy, lie, down ? JOINT_BACK : JOINT); // along the barrels
    const len = Math.hypot(tx, ty, 1), V = drift(w), R = target ? Math.max(40, lead(w, target).r) : 260, P = [0, 0, 0], Q = [0, 0, 0], loose = (full ? 0.003 : 0.0018) * (1 - m.br);
    for (m.gun += per; m.gun >= 1; m.gun--) {
      const shell = full && m.gi % E.shell === 0;
      const g = [0, 3, 1, 2][m.gi++ % 4], [ox, oy, oz] = muzzle(g, gx, gy, lie, down), late = ((m.gun - 1) / per) * DT * G.boltSpeed; // it left a part of a tick ago
      // the four barrels meet at the target
      const dx = (tx + rs(m) * loose - ox / R) / len, dy = (ty + rs(m) * loose - oy / R) / len, dz = -1 / len;
      eye.toRail(ox + dx * late, oy + dy * late, oz + dz * late, m.d, P); eye.toRail(dx * G.boltSpeed, dy * G.boltSpeed, dz * G.boltSpeed, m.d, Q);
      m.p.push({ x: s.x + P[0], y: s.y + P[1], d: m.d + P[2], vx: Q[0] + (free ? V[0] : 0), vy: Q[1] + (free ? V[1] : 0), vd: Q[2] + V[2], t: 0, dmg: shell ? 1.3 : full ? 0.11 : big ? 0.127 : 0.04, g, hv: shell ? 2 : big ? 1 : 0, n: m.shots });
      m.shots++; m.fired = m.t;
    }
  }

  // ── shield button: tap flips the polarity, hold loads the rail ──
  const sh = alive && !m.gl && !down && m.mode !== 4 && has(p, BTN.shield) && !pow.chord;
  if (sh) {
    m.rail++;
    if (m.rail > G.tap * 120) {
      const load = Math.min(m.shield * m.pw[1], (m.rail / 120 - G.tap) * G.railRate);
      if (m.rail === Math.floor(G.tap * 120) + 1) emit(m, F.railCharge, s.x, s.y, m.d);
      m.dwell = load; // how far the second marker has climbed the shield bar
    }
  } else if (m.rail > 0) {
    if (pow.chord) { /* the flick used the button */ }
    else if (m.rail <= G.tap * 120) { m.pol = 1 - m.pol; m.polT = 0; m.used |= USED.polarity; emit(m, F.polarity, s.x, s.y, m.d, { a: m.pol }); }
    else if (m.dwell >= G.railMin) rail(w, m.dwell, target);
    else emit(m, F.empty, s.x, s.y, m.d);
    m.rail = 0; m.dwell = 0;
  }
  if (pow.chord) { m.rail = 0; m.dwell = 0; }
  m.polT++;

  missiles(w, alive && !(down && !dive.armed(m)) && m.mode !== 4 && !m.gl && !pow.chord && has(p, BTN.missile));
  recharge(m, shooting, boosting);
  steady(w);
  if (m.inv > 0) m.inv--;
  if (m.red > 0) m.red--;
  m.shake *= Math.exp(-DT * 4.5);
  if (!free) m.d += w.speed * DT;
  if (!free && !down && m.mode !== 4) { if (m.veer) { m.veer *= Math.exp(-DT * 1.3); if (Math.abs(m.veer) < 1e-4) m.veer = 0; } m.look = lookAt(m.d) + m.veer; }
}

/** Keep the ship inside without a bounce: near the edge the outward speed fades. */
function edge(s: World["ship"], a: "x" | "y", v: "vx" | "vy", lo: number, hi: number, most = 9) {
  const zone = Math.min(9, (hi - lo) * 0.2), out = s[v] > 0 ? hi - s[a] : s[a] - lo;
  if (out < zone) s[v] *= clamp(out / zone, 0, 1);
  // the room can narrow round you: it nudges, it does not snap
  const k = 1 - Math.exp(-DT * 9);
  if (s[a] > hi) s[a] += Math.max(-most, (hi - s[a]) * k);
  if (s[a] < lo) s[a] += Math.min(most, (lo - s[a]) * k);
}

/** One hit-scan shot through everything on the line, as strong as the shield spent on it. */
function rail(w: World, spent: number, target: Enemy | null) {
  const m = w.m!, s = w.ship;
  m.shield = Math.max(0, m.shield - spent / Math.max(0.05, m.pw[1])); m.quiet = 0; m.used |= USED.rail;
  let tx = m.aim.x, ty = m.aim.y;
  if (target) { const P = seen(w, target.x, target.y, target.d); tx = P[0] / P[2]; ty = P[1] / P[2]; }
  const dmg = 10 + 150 * spent, on = (x: number, y: number, d: number, hx: number, hy = hx) => { const P = seen(w, x, y, d); return P[2] > 5 && P[2] < 700 && Math.abs(tx * P[2] - P[0]) < hx && Math.abs(ty * P[2] - P[1]) < hy; };
  emit(m, F.rail, s.x, s.y, m.d + 3, { vx: tx, vy: ty, vd: 1, s: spent, a: m.pol, b: m.look });
  m.shake = Math.max(m.shake, 0.35 + spent * 0.6);
  for (const e of [...m.e, ...standing(m)]) {
    if (!inSight(w, e)) continue;
    let hit = on(e.x, e.y, e.d, SIZE[e.k] + 1.5);
    const H = HULL[e.k]; if (H) for (let q = -H.hz; q <= H.hz && !hit; q += 10) hit = on(e.x, e.y, e.d + q, H.hx + 3, H.hy + 3); // a long one: the line may meet it anywhere along its hull
    if (hit) damage(w, e, dmg, e.x, e.y, e.d, true);
  }
  // the shots in its way are swept aside
  m.b = m.b.filter((b) => !on(b.x, b.y, b.d, 5));
}

function missiles(w: World, down: boolean) {
  const m = w.m!, was = (m.pb & BTN.missile) !== 0, s = w.ship;
  m.locks = m.locks.filter((id) => target(m, id));
  m.mis = Math.min(G.missiles, m.mis + DT / G.missileTime); waves(m);
  if (down && !was && m.locks.length) {
    // fire what is locked
    m.locks.forEach((id, i) => {
      if (m.mis < 1) return;
      m.mis -= 1;
      const side = i % 2 ? 1 : -1;
      const V = drift(w), Q = open(w).toRail(side * (20 + rnd(m) * 16), 0, -24, m.d, [0, 0, 0]);
      m.r.push({ x: s.x, y: s.y - 0.4, d: m.d, vx: Q[0] + V[0], vy: 14 + rnd(m) * 16 + s.vy, vd: Q[2] + V[2], t: -i * 7, to: id, cell: i, tr: [] });
      emit(m, F.launch, s.x, s.y, m.d, { a: i, t: m.t + i * 7 });
    });
    m.locks = []; m.ping = -1; m.used |= USED.missile;
  } else if (down && m.ping >= 0) {
    if (m.ping % PING.every === 0) send(w); // a wave, and as long as you hold it another and another
    m.ping++; m.lockT = 0;
    if (m.locks.length < Math.floor(m.mis + 1e-6)) {
      let best: Enemy | null = null, bd = 1;
      for (const e of [...m.e, ...standing(m)]) {
        if (e.k === K.hatch) continue; // (a panel is for the guns; what it covered can be locked)
        const on = e.k !== K.vital && e.par >= 0 && m.e.some((q) => q.id === e.par && carries(q.k)); // the ship, with all you have; one of its guns only if you point right at it
        const near = (x: number, y: number, d: number) => { const P = seen(w, x, y, d), q = P[2]; return q < 15 ? 9 : Math.hypot(P[0] / q - m.aim.x, P[1] / q - m.aim.y) / (0.1 + (SIZE[e.k] * 0.6) / q); };
        const P = seen(w, e.x, e.y, e.d), r = Math.hypot(...P);
        if (P[2] < 15 || r > 640 || (m.locks.includes(e.id) && e.max < 20) || !aimable(w, e, P[2]) || !inSight(w, e) || e.k === K.core ) continue;
        const now = lit(m, e.x, e.y, e.d) > 0.08; let a = now ? near(e.x, e.y, e.d) : 9; // (only what a wave has just shown)
        const H = HULL[e.k]; if (H && now) for (let q = -0.75; q <= 0.75; q += 0.25) a = Math.min(a, near(e.x, e.y, e.d + q * H.hz));
        for (let i = 0; i < e.tr.length; i += 3) if (lit(m, e.tr[i], e.tr[i + 1], e.tr[i + 2]) > 0.08) a = Math.min(a, near(e.tr[i], e.tr[i + 1], e.tr[i + 2]) * 1.25);
        if (on) { if (!now || P[1] * upOf(m, e) > 14 || Math.hypot(P[0] / P[2] - m.aim.x, P[1] / P[2] - m.aim.y) > 0.012 + (SIZE[e.k] * 0.8) / P[2]) continue; a = 0; } else if (e.id >= ST) a *= 1.4;
        if (a < bd) { bd = a; best = e; }
      }
      if (m.launchT > 0) m.launchT--; // a moment between locks
      else if (best) { m.locks.push(best.id); m.launchT = 13; emit(m, F.lock, best.x, best.y, best.d, { a: m.locks.length }); }
    }
  } else if (!down) {
    m.ping = 0;
    if (m.locks.length && ++m.lockT > G.lockFade * 120) m.locks = [];
  }
  const keep = [], even = evenHere(w);
  for (const r of m.r) {
    r.t++;
    if (r.t <= 0) { r.x = s.x; r.y = s.y - 0.4; r.d = m.d; keep.push(r); continue; }
    let e = target(m, r.to);
    if (!e) { let bd = 260; for (const q of m.e) { if (q.k === K.core || q.hp <= 0 || !inSight(w, q)) continue; const c = Math.hypot(q.x - r.x, q.y - r.y, q.d - r.d); if (c < bd) { bd = c; e = q; } } if (e) r.to = e.id; }
    const sec = r.t / 120, spd = (m.arena || m.mode === 5 ? 0 : w.speed) + 60 + Math.min(1, sec * 1.6) * 330;
    if (sec > 0.12) {
      let gx = 0, gy = 0, gd = 1;
      if (e) { const D = Math.hypot(e.x - r.x, e.y - r.y, e.d - r.d), t = D / Math.max(60, spd - 60); gx = e.x + e.vx * t - r.x; gy = e.y + e.vy * t - r.y; gd = e.d + e.vd * t - r.d; }
      const L = Math.hypot(gx, gy, gd) || 1, k = 1 - Math.exp(-DT * (3 + sec * 9));
      r.vx += ((gx / L) * spd - r.vx) * k; r.vy += ((gy / L) * spd - r.vy) * k; r.vd += ((gd / L) * spd - r.vd) * k;
    }
    glide(r, even);
    if (r.t % 5 === 0) { r.tr.push(r.x, r.y, r.d); if (r.tr.length > 54) r.tr.splice(0, 3); }
    // a frigate is hit wherever its hull is met
    if (e && (Math.hypot(e.x - r.x, e.y - r.y, e.d - r.d) < SIZE[e.k] + 3.5 || inHull(e, r.x, r.y, r.d, 2))) {
      emit(m, F.boom, r.x, r.y, r.d, { s: 0.8, a: 1 });
      for (const q of [...m.e, ...standing(m)]) { const c = Math.hypot(q.x - r.x, q.y - r.y, q.d - r.d) - SIZE[q.k]; if (q === e || c < 9) damage(w, q, q === e ? 15 : 5, r.x, r.y, r.d, false, q === e); }
      continue;
    }
    if (sec < 4.5) keep.push(r); else emit(m, F.boom, r.x, r.y, r.d, { s: 0.4, a: 1 });
  }
  m.r = keep;
}

/** Hurt an enemy. What hits a frigate's gun hits the frigate too (but not twice, for what hits both anyway);
 *  what a round does to a weak point stays there, a missile's blow is felt by both, and so is
 *  everything on the way down, where your guns are at their strongest. */
export function damage(w: World, e: Enemy, amt: number, x: number, y: number, d: number, rail = false, through = true) {
  if (e.id >= ST) { struck(w, e, amt, rail); return; }
  const by = through && !rail && (!weak(e) || amt >= 5 || w.m!.mode === 5) && e.par >= 0 && e.hp > 0 ? w.m!.e.find((q) => q.id === e.par && carries(q.k)) : null;
  wound(w, e, amt, x, y, d, rail);
  if (by) wound(w, by, amt, x, y, d, false);
}
/** Something that keeps station with the carrier (standing.ts): what it has lost is kept, and it stays gone when you start again. */
function struck(w: World, e: Enemy, amt: number, rail: boolean) {
  const m = w.m!;
  if (e.hp <= 0) return; e.hp -= amt; if (!wear(m, e.id - ST, amt)) return;
  e.hp = 0;
  if (e.k === K.clamp) { emit(m, F.boom, e.x, e.y, e.d, { s: 1.5, a: K.plate }); if (bare(m, cruiserOf(e.id - ST))) emit(m, F.armour, e.x, e.y, e.d); return; }
  if (e.k === K.reactor) { sink(m, e, rail ? 1 : (e.id + m.t) % 3); return; }
  m.kills++; m.kcp++; const gun = e.k === K.battery || e.k === K.flakgun;
  emit(m, e.k === K.battery || e.k === K.gunship ? F.bigBoom : F.boom, e.x, e.y, e.d, { vx: e.vx * 0.5, vy: e.vy * 0.5, vd: e.vd, s: e.k === K.battery ? 2.4 : e.k === K.flakgun ? 1.7 : e.k === K.gunship ? 2 : 1, a: gun ? K.turret : e.k });
  // a great gun: its head flies off, larger than a turret's; the burnt base is drawn where it stood (systems/level)
  if (gun) { leave(w, e, rail ? 1 : amt >= 5 ? 2 : e.id % 3); const q = m.wr![m.wr!.length - 1]; q.k = K.battery; q.sc = e.k === K.battery ? 9.4 : 5; q.ey = e.k === K.battery ? 0 : e.y > standsOn(e.id - ST) ? 1 : -1; }
  else { leave(w, e, rail ? 1 : amt >= 5 ? 2 : e.id % 3); const n = e.id - ST; m.wr![m.wr!.length - 1].sc = n === Nr.gunship ? 0.8 : e.k === K.interceptor ? 1.55 : 1; } // (they are drawn larger there, or smaller)
}
/** Points for a cruiser (owner); everything else counts one. */
export const CRUISER = 10;
/** A cruiser goes: with everything that stands on it. Its pieces stay in the carrier's frame (systems/wreck), so only which one it was counts. */
function sink(m: Mission, e: Enemy, way: number) {
  const c = cruiserOf(e.id - ST); m.kills += CRUISER; m.kcp += CRUISER; m.shake = Math.max(m.shake, 0.8);
  emit(m, F.bigBoom, e.x, e.y, e.d, { s: 7, a: K.cruiser });
  (m.wr ??= []).push({ id: 3e6 + c, k: K.cruiser, x: e.x, y: e.y, d: e.d, vx: 0, vy: 0, vd: 0, t: m.t, way, ex: 0, ey: 0, yaw: 0, ox: c, free: 0 });
  for (const q of m.e) if (q.on === c && q.hp > 0) { q.hp = 0; m.kills++; emit(m, F.boom, q.x, q.y, q.d, { a: K.turret, s: 0.9, t: m.t + Math.floor(rnd(m) * 90) }); }
}
/** Its wreck: a railgun breaks it in the middle, a missile blows it apart, rounds do any of the three. */
function leave(w: World, e: Enemy, way: number) {
  const m = w.m!, tur = e.k === K.turret, par = tur && e.par >= 0 ? m.e.find((q) => q.id === e.par) : null, up = !tur ? 1 : par ? (par.k === K.platform ? MOUNTS.platform : par.k === K.gunship ? MOUNTS.gunship : MOUNTS.frigate)[e.mi][3] : e.mi === 0 ? 1 : -1;
  const free = e.k === K.interceptor ? (m.arena ? 1 : 0) : m.mode === 5 ? 2 : 0, wr = (m.wr ??= []);
  wr.push({ id: e.id, k: e.k, x: e.x, y: e.y, d: e.d, vx: (e.x - e.px) * 120, vy: (e.y - e.py) * 120, vd: (e.d - e.pd) * 120, t: m.t, way, ex: e.vx, ey: e.vy, yaw: tur ? Math.atan2(-(w.ship.x - e.x) * up, -(e.d - m.d)) : e.yaw, ox: e.ox, free: tur ? (par?.k === K.gunship ? 1 : 0) : free, ...(tur ? { ey: up } : {}), ...(m.mode === 5 && m.dv.k > 0 ? { air: m.dv.k } : {}) });
  if (wr.length > WRECKS.most) wr.shift();
}
/** Whether it is one of those the asteroid field is swept of (wasp.ts). */
export const counts = (m: Mission, k: number) => m.mode === 0 && m.route === 0 && m.d < QUIET.from && (k === K.interceptor || k === K.swarmer || k === K.platform);
/** The kill, its salvage and what goes down with it. */
function wound(w: World, e: Enemy, amt: number, x: number, y: number, d: number, rail: boolean) {
  const m = w.m!;
  if (e.hp <= 0 || (e.k === K.vital && (e.s || e.shot === m.t))) return; // (what is covered cannot be hurt, nor by the shot that bares it)
  if (e.k === K.core) {
    if (m.boss.phase < 2 || m.boss.phase > 3 || rail || tipped(m) !== 2) { if (m.t - e.hit > 8) { emit(m, F.armour, x, y, d); e.hit = m.t - 5; } return; } // only the turret, with all power in the weapons
  }
  const own = KINDS[e.k]; if (own?.hidden?.(w, e)) return; if (own?.takes) { amt = own.takes(w, e, amt, rail ? "rail" : amt >= 5 ? "missile" : "round"); if (amt < 0.02 && m.t - e.hit > 6) emit(m, F.armour, x, y, d); }
  if (amt > 0 || m.t - e.hit > 6) e.hit = m.t; e.hp -= amt;
  if (e.hp > 0) return;
  e.hp = 0;
  if (own) { m.kills += own.points ?? 1; emit(m, (own.bang ?? 1) > 1.5 ? F.bigBoom : F.boom, e.x, e.y, e.d, { vx: e.vx * 0.3, vy: e.vy * 0.3, vd: e.vd, s: own.bang ?? 1, a: e.k }); m.shake = Math.max(m.shake, clamp((own.bang ?? 1) * 12 / (Math.hypot(e.x - w.ship.x, e.y - w.ship.y, e.d - m.d) + 20), 0, 0.8)); own.died?.(w, e); return; }
  if (weak(e)) { const p = broken(m, e); if (p && p.hp > 0) wound(w, p, p.hp + 9, p.x, p.y, p.d, p.k === K.frigate); return; } // the heart takes the ship with it: a frigate breaks in the middle, a gunship flies apart
  if (e.k === K.core || (e.k >= K.hunter && e.k !== K.cell)) return; // boss.ts and hunter.ts take it from here
  if (e.k === K.rocket) { emit(m, F.boom, e.x, e.y, e.d, { vx: e.vx * 0.4, vy: e.vy * 0.4, vd: e.vd, s: 0.6, a: e.k }); return; }
  const big = e.k === K.platform || carries(e.k) || e.k === K.emitter || e.k === K.cell;
  m.kills++; if (counts(m, e.k)) m.tl[1]++;
  emit(m, big ? F.bigBoom : F.boom, e.x, e.y, e.d, { vx: e.vx * 0.5, vy: e.vy * 0.5, vd: e.vd * (e.k <= 1 ? 0.75 : 1), s: e.k === K.frigate ? 2.6 : e.k === K.gunship ? 2 : e.k === K.platform ? 1.7 : e.k === K.swarmer ? 0.75 : 1, a: e.k });
  if (e.k === K.interceptor || e.k === K.swarmer || e.k === K.gunship || e.k === K.frigate || e.k === K.turret || e.k === K.platform) leave(w, e, rail ? 1 : amt >= 5 ? 2 : e.id % 3);
  const pd = Math.hypot(e.x - w.ship.x, e.y - w.ship.y, e.d - m.d);
  if (m.mode === 5) return; // nothing to fetch on the way down
  m.shake = Math.max(m.shake, clamp((big ? 60 : 16) / (pd + 20), 0, 0.8));
  if (m.dr.length < 6) m.dr.push({ x: w.ship.x, y: w.ship.y + 0.6, d: m.d, vx: rs(m) * 20, vy: 24, vd: drift(w)[2], t: 0, tx: e.x, ty: e.y, td: e.d, back: 0, pay: [...m.pw], big: big ? 1 : 0 });
  if (big) for (const q of m.e) if (q.par === e.id && q.hp > 0 && !weak(q)) { q.hp = 0; m.kills++; emit(m, F.boom, q.x, q.y, q.d, { vd: q.vd, a: q.k, s: 0.9, t: m.t + Math.floor(rnd(m) * 50) }); }
}

/** The drones fetch what is left of a kill and pay it out by the split you had when they left. */
export function drones(w: World) {
  const m = w.m!, s = w.ship;
  m.dr = m.dr.filter((q) => {
    q.t++;
    const back = q.back === 1, gx = back ? s.x : q.tx, gy = back ? s.y + 0.3 : q.ty, gd = back ? m.d - 1 : q.td;
    const dx = gx - q.x, dy = gy - q.y, dd = gd - q.d, L = Math.hypot(dx, dy, dd) || 1, v = Math.min(330, 40 + L * 5);
    const k = 1 - Math.exp(-DT * 7);
    q.vx += ((dx / L) * v - q.vx) * k; q.vy += ((dy / L) * v - q.vy) * k; q.vd += ((dd / L) * v + (back ? drift(w)[2] : 0) - q.vd) * k;
    q.x += q.vx * DT; q.y += q.vy * DT; q.d += q.vd * DT;
    if (!back && (L < 6 || (!m.arena && q.d < m.d - 12) || q.t > 420)) q.back = 1;
    if (back && (L < 3.2 || q.t > 900)) {
      const k2 = q.big ? 0.16 : 0.055;
      pay(m, [q.pay[0] * k2, q.pay[1] * k2, q.pay[2] * k2]); emit(m, F.salvage, s.x, s.y, m.d, { a: q.pay[0] > q.pay[1] && q.pay[0] > q.pay[2] ? 0 : q.pay[1] > q.pay[2] ? 1 : 2 });
      return false;
    }
    return true;
  });
}

/** Where a solid is now (some slide). */
export function solidAt(q: Solid, m: { t: number; rl?: number }): { x: number; y: number } {
  if (!q.mv) return q.gives && m.rl === 31 ? { x: q.x, y: q.y + q.gives } : q;
  const o = q.mv.amp * Math.sin((q.mv.w * m.t) / 120 + q.mv.ph);
  return q.mv.ax === "x" ? { x: q.x + o, y: q.y } : { x: q.x, y: q.y + o };
}
export const rockHits = (m: Mission, i: number) => { for (let k = 0; k < m.rk.length; k += 2) if (m.rk[k] === i) return m.rk[k + 1]; return 0; };
const SMALL_ROCK = 14; // up to this size a rock falls to a short burst (some 25 rounds); the larger ones stand

const inHull = (e: Enemy, x: number, y: number, d: number, more = 0) => { const H = HULL[e.k]; return !!H && Math.abs(x - e.x) < H.hx + more && Math.abs(y - e.y) < H.hy + more && Math.abs(d - e.d) < H.hz + more; };
/** How near a round came to something on its way through this tick. */
function pass(b: Bolt, x0: number, y0: number, d0: number, e: { x: number; y: number; d: number }) {
  const ux = b.x - x0, uy = b.y - y0, ud = b.d - d0, t = clamp(((e.x - x0) * ux + (e.y - y0) * uy + (e.d - d0) * ud) / (ux * ux + uy * uy + ud * ud || 1), 0, 1);
  return Math.hypot(x0 + ux * t - e.x, y0 + uy * t - e.y, d0 + ud * t - e.d);
}
/** Whether a round in the box round a ship is on its way to one of its turrets, over the deck that carries it: then the
 *  turret is what it meets. (The box is far wider than the hull is in most places.) */
function passes(m: Mission, b: Bolt, ship: Enemy): boolean {
  const V = Math.hypot(b.vx, b.vy, b.vd - ship.vd) || 1, ux = b.vx / V, uy = b.vy / V, ud = (b.vd - ship.vd) / V;
  for (const e of m.e) {
    if (e.k !== K.turret || e.par !== ship.id || e.hp <= 0) continue; const x = e.x - b.x, y = e.y - b.y, d = e.d - b.d, l = x * ux + y * uy + d * ud, up = upOf(m, e); if (l < 0 || (b.y - ship.y) * up < 2) continue;
    if (Math.hypot(x - ux * l, y - uy * l, d - ud * l) < SIZE[e.k]) return true;
  }
  return false;
}
/** The turret's shells burst by themselves next to anything: ships, rockets, and the shots that come at you. */
function burst(w: World, b: Bolt, hit: Enemy | null) {
  const m = w.m!; emit(m, F.flak, b.x, b.y, b.d, { s: 0.75, a: 9, vd: m.arena ? 0 : w.speed * 0.6 });
  for (const e of [...m.e]) if (e.hp > 0 && (e === hit || Math.hypot(e.x - b.x, e.y - b.y, e.d - b.d) < 8 + SIZE[e.k] * 0.7) && !(e.k === K.hunter)) damage(w, e, e === hit ? b.dmg : b.dmg * 0.6, b.x, b.y, b.d, false, e === hit);
  m.b = m.b.filter((q) => { if (Math.hypot(q.x - b.x, q.y - b.y, q.d - b.d) > 13) return true; emit(m, F.boom, q.x, q.y, q.d, { s: 0.35, vd: q.vd * 0.8, a: 1 }); return false; });
}

/** The cargo hall is far wider than the way through it: as far as its racks. */
const HALL = [91, -36, 76];
/** Bolts fly straight, hit enemies, chip rocks, and stop at walls. */
export function bolts(w: World) {
  const m = w.m!, near: number[] = [], even = evenHere(w), sparks = m.t % 3 === 0;
  if (!m.arena) for (let i = 0; i < SOLIDS.length; i++) { const q = SOLIDS[i]; if (q.d > m.d - 40 && q.d < m.d + 760) near.push(i); }
  const out: Bolt[] = [], all = m.p, foes = [...m.e, ...standing(m)]; m.p = [];
  for (const b of all) {
    b.t++;
    const x0 = b.x, y0 = b.y, d0 = b.d;
    glide(b, even);
    if (b.t > G.boltLife * 120) { if (b.hv === 2 && b.g === 0) burst(w, b, null); continue; }
    let gone = false;
    for (const e of foes) {
      if (e.hp <= 0 || Math.abs(e.d - b.d) > 100) continue;
      if ((weak(e) && !shown(w, e)) || KINDS[e.k]?.hidden?.(w, e)) continue;
      if (HULL[e.k]) { if (!inHull(e, b.x, b.y, b.d, 1) || (carries(e.k) && passes(m, b, e)) || flysOn(m, e, b, SIZE[K.hatch])) continue; }
      else if (pass(b, x0, y0, d0, e) > SIZE[e.k] + (b.hv === 2 && e.k !== K.core ? 3 : 0) || (e.k === K.platform && flysOn(m, e, b, SIZE[K.hatch]))) continue;
      if (b.hv === 2) burst(w, b, e);
      else {
        const fresh = m.t - e.hit > 3; damage(w, e, b.dmg, b.x, b.y, b.d); // (many rounds hit in a tick: not every one throws sparks)
        if (fresh) { const k = HULL[e.k] ? 0 : 0.4; emit(m, F.spark, b.x + (e.x - b.x) * k, b.y + (e.y - b.y) * k, d0 + (e.d - d0) * k, { vx: e.vx, vy: e.vy, vd: e.vd, s: b.hv ? 1.5 : 1 }); }
      }
      gone = true; break;
    }
    if (!gone && b.hv === 2) for (const q of m.b) if (pass(b, x0, y0, d0, q) < 8) { burst(w, b, null); gone = true; break; }
    if (!gone) for (const i of near) {
      const q = SOLIDS[i];
      if (b.d + 1 < q.d - q.hd || d0 > q.d + q.hd) continue;
      if (q.t === "rock") {
        if (Math.hypot(b.x - q.x, b.y - q.y) > q.r! * 0.95 || rockHits(m, i) >= 3) continue;
        if (sparks) emit(m, F.spark, b.x, b.y, q.d - q.r! * 0.7, { a: 1 });
        if (q.r! < SMALL_ROCK && rnd(m) < b.dmg * 3.2) { let k = m.rk.indexOf(i); while (k >= 0 && k % 2) k = m.rk.indexOf(i, k + 1); if (k < 0) m.rk.push(i, 1); else if (++m.rk[k + 1] === 3) { emit(m, F.boom, q.x, q.y, q.d, { a: K.rock, s: 0.5 + q.r! * 0.1 }); (m.wr ??= []).push({ id: 2e6 + i, k: K.rock, x: q.x, y: q.y, d: q.d, vx: 0, vy: 0, vd: 0, t: m.t, way: 2, ex: q.r!, ey: 0, yaw: 0, ox: q.seed!, free: 0 }); } }
        gone = true; break;
      }
      const c = solidAt(q, m);
      if (Math.abs(b.x - c.x) < q.hw && Math.abs(b.y - c.y) < q.hh && !(q.odd && m.cov[0] && Math.abs(b.x - c.x) < q.hw - 1.2 && Math.abs(b.y - c.y) < q.hh - 1)) { if (sparks) emit(m, F.spark, b.x, b.y, q.d - q.hd - 0.3, { a: 1 }); gone = true; break; }
    }
    // the walls: of the chamber, and of the ways through the ship, which turn while a round does not
    if (!gone && m.train && room(b.x, b.y, b.d - TRAIN.d) < 0) { if (sparks) emit(m, F.spark, x0, y0, d0, { a: 1, s: 1.6 }); gone = true; }
    if (!gone && m.arena && !m.train && solid(m, b.x, b.y, b.d - CORE)) { if (sparks) emit(m, F.spark, x0, y0, d0, { a: 1 }); gone = true; }
    if (!gone && !m.arena && (m.route ? insideAt(b.d) > 0.6 : b.d > THROAT && b.d < EXIT)) { const [hw, lo, hi] = b.d > CARGO.at && b.d < CARGO.at + CARGO.n * 120 - 9 ? HALL : roomAt(b.d); if (Math.abs(b.x) > hw + 14 || b.y < lo - 14 || b.y > hi + 14) { if (sparks) emit(m, F.spark, clamp(b.x, -hw - 13, hw + 13), clamp(b.y, lo - 13, hi + 13), b.d, { a: 1 }); gone = true; } }
    if (!gone) out.push(b);
  }
  m.p = out;
}
