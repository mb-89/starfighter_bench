// relays.ts — the five hidden relays (npm run test:relays): each can be reached and shot, nothing points at them before that, and
// five of them open the gate. Also: down onto the hangar's deck and off it, through the service way and out of it again.
import { step, worldAt } from "../src/sim/step.ts";
import { BTN, type Packed } from "../src/core/input.ts";
import { CARGO, CHECKPOINTS, CRATE, CORE, HOME, MOUTH, THROAT, TUNNEL_END } from "../src/sim/mission/level1.ts";
import { jumpTo, respawn } from "../src/sim/mission/index.ts";
import { DUCT } from "../src/sim/mission/duct.ts";
import { RELAY, covered, shot } from "../src/sim/mission/relays.ts";
import { ARMS, at, find, intoMouth, place } from "../src/sim/mission/room.ts";
import { frameAt } from "../src/sim/mission/rail.ts";
import { gateOpen } from "../src/sim/mission/saucer.ts";
import { lead, stickFor } from "../src/sim/mission/player.ts";
import { seen } from "../src/sim/mission/see.ts";
import { K, type Enemy } from "../src/sim/mission/types.ts";

void HOME; void CORE; let bad = 0; const say = (ok: boolean, what: string, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what, more); }, lim = (v: number) => Math.max(-1, Math.min(1, v));
const P = (b: number, x = 0, y = 0, boost = 0) => [Math.round(lim(x) * 127), Math.round(-lim(y) * 127), boost, 0, b] as unknown as Packed, start = (d: number, ph = 1) => { const w = worldAt("level", 0); jumpTo(w, d, ph); return w; };
type W = ReturnType<typeof start>; const safe = (w: W) => { w.m!.inv = 9; w.m!.hull = 1; w.m!.heat = 0; }, spot = (w: W) => { const m = w.m!, f = frameAt(m.d); return [f.x + w.ship.x * Math.cos(f.h), f.z - w.ship.x * Math.sin(f.h)]; };
const at0 = (w: W, i: number): Enemy | undefined => w.m!.e.find((e) => e.k === K.relay && e.mi === i), aimAt = (w: W, e: Enemy) => { const q = lead(w, e), [x, y] = stickFor(w, q.x, q.y); return P(BTN.fire, x, -y * -1); };
/** Fly to (x, y) and hold it there. */
const goTo = (w: W, x: number, y: number, b = 0, boost = 0) => P(b, (x - w.ship.x - w.ship.vx * 0.25) / 8, w.m!.on ? 0 : (y - w.ship.y - w.ship.vy * 0.25) / 8, boost);

// 0: down onto the deck, by the button as on the training ground, and along the slot, through the door, round the gate
{
  const w = start(MOUTH + 45); let on = 0, jump = 0, was: number[] | null = null, hit = 0, low = 99, side = 0; for (let t = 0; t < 120 * 45 && !(w.m!.route === 0 && w.m!.d > THROAT + 200); t++) {
    safe(w); const m = w.m!, e = at0(w, 0), q = m.d - DUCT.at, aim = e && e.d - m.d > 12 && e.d - m.d < 170;
    step(w, m.route === 3 ? (aim ? aimAt(w, e!) : goTo(w, [405, 452, 660, 700, 905, 1345, 1400, 1490].reduce((o, z, i) => (z > q - 6 && z < q + 95 && o === 0 ? [-6, 5, 5, -6, 7, -5, 5, 7][i] : o), 0), 0)) : m.on ? goTo(w, 58, 0) : goTo(w, 58, -50, m.t % 40 === 0 ? BTN.lock : 0));
    if (w.m!.on && !on) on = w.m!.d; if (w.m!.route === 3) low = Math.min(low, w.speed); side = Math.max(side, w.m!.route === 3 ? Math.abs(w.ship.x) : 0); const p = spot(w); if (was) jump = Math.max(jump, Math.hypot(p[0] - was[0], p[1] - was[1])); was = p; hit = Math.max(hit, w.m!.shake);
  }
  say(on > 0, `the button takes it down onto the deck`, `${(on - MOUTH).toFixed(0)} m into the hangar`); say(shot(w.m!, 0), "relay 1, in the service way, is shot"); say(w.m!.route === 0 && w.m!.d > CARGO.at, "and it comes out in the cargo hall", `x ${w.ship.x.toFixed(0)}, y ${w.ship.y.toFixed(0)}, ${w.speed.toFixed(0)} m/s, slowest ${low.toFixed(0)}`); say(jump < 4, "without a jump in the world", `${jump.toFixed(2)} m in a tick`); say(w.m!.cp === 6, "past the gate counts as through the gate");
}
{ const w = start(MOUTH + 45); for (let t = 0; t < 120 * 8 && w.m!.d < THROAT - 100; t++) { safe(w); step(w, w.m!.on ? goTo(w, -60, 0) : P(BTN.lock, 0, -1)); if (w.m!.on && w.m!.d > THROAT - 280) break; } let y = -99; for (let t = 0; t < 120; t++) { safe(w); step(w, P(0)); y = w.ship.y; } say(!w.m!.on && w.m!.route === 0 && y > -32, "who is not at the door is lifted off in time", `y ${y.toFixed(0)}`); }
{ const w = start(MOUTH + 45); for (let t = 0; t < 20; t++) { safe(w); step(w, P(BTN.lock, 0, 1)); } say(!w.m!.on, "high over it the button does nothing"); }
{ const w = start(MOUTH + 45); for (let t = 0; t < 200; t++) { safe(w); step(w, P(w.m!.on ? 0 : BTN.lock, 0, -1)); } const on = w.m!.on; for (let t = 0; t < 60; t++) { safe(w); step(w, P(0, 0, 1)); } const still = w.m!.on; for (let t = 0; t < 60; t++) { safe(w); step(w, P(t ? 0 : BTN.lift)); } say(on === 1 && still === 1 && !w.m!.on, "the other button takes it off again, the stick does not"); }
{ const w = start(MOUTH + 45); let on = 0; for (let t = 0; t < 120 * 4; t++) { safe(w); step(w, P(0, 0, -1)); on = Math.max(on, w.m!.on); } say(!on, "the stick held down does not take it down"); }

// 1: the crate — shot open, flown through or not, the relay shot
{ const w = start(CRATE.d - 330); let opened = 0, aimed = 0; for (let t = 0; t < 120 * 9 && !shot(w.m!, 1); t++) { safe(w); const m = w.m!, c = m.e.find((e) => e.k === K.cover && e.mi === 0), e = at0(w, 1); if (c && m.aim.on === c.id) aimed++; if (e && !m.cov[0] && m.aim.on === e.id) aimed++; if (m.cov[0] && !opened) opened = m.d; step(w, c ? aimAt(w, c) : e && m.cov[0] ? aimAt(w, e) : P(0)); }
  say(opened > 0, "the odd crate can be shot open", `${(CRATE.d - opened).toFixed(0)} m before it`); say(shot(w.m!, 1), "relay 2, in it, is shot"); say(!aimed, "nothing helps to aim at it before"); }
{ const w = start(CRATE.d - 200); w.m!.cov[0] = 1; let top = 0; for (let t = 0; t < 120 * 6 && w.m!.d < CRATE.d + 40; t++) { safe(w); step(w, goTo(w, CRATE.x, CRATE.y)); if (Math.abs(w.m!.d - CRATE.d) < 17) top = Math.max(top, w.m!.shake, Math.abs(w.ship.x - CRATE.x) > 11 ? 9 : 0); } say(top < 0.2, "one can fly through it"); }
{ const w = start(CRATE.d - 200); let hit = 0; for (let t = 0; t < 120 * 6 && w.m!.d < CRATE.d + 40; t++) { w.m!.inv = 0; w.m!.hull = 1; step(w, goTo(w, CRATE.x, CRATE.y)); if (Math.abs(w.m!.d - CRATE.d) < 40) hit = Math.max(hit, w.m!.shake); if (w.m!.mode) hit = 1; } say(hit > 0.2, "shut it is as hard as the others"); }

// 2: the drain
{ const w = start(TUNNEL_END - 40), m0 = w.m!; for (let t = 0; t < 420; t++) { safe(w); step(w, P(0)); } const [x, y, z] = place(4, 0, 0, 0), h = at(4, 0).h, s = w.ship; const m = w.m!; void m0;
  s.x = s.px = x + Math.sin(h) * 260; m.d = m.pd = CORE + z - Math.cos(h) * 260; s.y = s.py = y + 6; m.look = h; m.nose.yaw = 0; m.gv = [-Math.sin(h) * 60, Math.cos(h) * 60]; let in_ = false, back = false, near = 9e9, marks = 0;
  for (let t = 0; t < 120 * 45 && !back; t++) { safe(w); if (process.env.LOG && t % 60 === 0) console.log(t, s.x.toFixed(0), s.y.toFixed(0), (m.d - CORE).toFixed(0), m.look.toFixed(2), m.arm, m.was[1]?.toFixed(0)); const e = at0(w, 2); if (m.arm < 0 && m.aim.on >= 0 && m.aim.on === e?.id) marks++; if (m.arm === 4) in_ = true; else if (in_) back = true; if (e) near = Math.min(near, Math.hypot(e.x - s.x, e.y - s.y, e.d - m.d)); let q = P(0); if (m.arm < 0 && !in_) { const p = seen(w, x, y, CORE + z); q = P(0, ...stickFor(w, p[0] / p[2], p[1] / p[2])); } if (m.arm === 4 && e) { const p = seen(w, e.x, e.y, e.d); if (p[2] > 14 && p[2] < 120 && Math.abs(p[0]) < p[2]) q = aimAt(w, e); else { const S = m.was[1] ?? 0, g = ARMS[4].gates.find((k) => k.s > S && k.s < S + 60); q = P(0, 0, g ? 0 : 0); } } step(w, q); }
  say(in_, "the drain lets you in"); say(shot(w.m!, 2), "relay 3, in it, is shot", `nearest ${near.toFixed(0)} m`); say(back, "and it leads back into the chamber", `s ${find(4, s.x, s.y, m.d - CORE, m.was[1] ?? 0)[0].toFixed(0)}`); say(!marks, "nothing helps to aim at it from outside"); void intoMouth; }

// 3: behind the plate
{ const w = start(RELAY[3][2] - 300); let aimed = 0, off = 0; for (let t = 0; t < 120 * 8 && !shot(w.m!, 3) && w.m!.d < RELAY[3][2]; t++) { safe(w); const m = w.m!, c = m.e.find((e) => e.k === K.cover && e.mi === 1), e = at0(w, 3); if ((c && m.aim.on === c.id) || (e && !m.cov[1] && m.aim.on === e.id)) aimed++; if (m.cov[1] && !off) off = m.d; step(w, c ? aimAt(w, c) : e ? aimAt(w, e) : P(0)); }
  say(off > 0, "the loose plate can be shot off", `${(RELAY[3][2] - off).toFixed(0)} m before it`); say(shot(w.m!, 3), "relay 4, behind it, is shot"); say(!aimed, "nothing helps to aim at it before"); }

// 4: the door's pocket: whenever you come, there is a moment for it, if you are slow or patient enough
{ let got = 0, wrong = 0; for (let k = 0; k < 8; k++) { const w = start(TUNNEL_END - 330); w.m!.t += k * 118; for (let t = 0; t < 120 * 9 && !shot(w.m!, 4) && w.m!.d < RELAY[4][2] - 4; t++) { safe(w); const m = w.m!, e = at0(w, 4), c = covered(m, 4); if (e && c && m.aim.on === e.id) wrong++; const q = e && !c ? aimAt(w, e) : P(BTN.fire, -0.2); (q as unknown as number[])[3] = 127; step(w, q); } if (shot(w.m!, 4)) got++; }
  say(got >= 4, "relay 5, behind the sliding door, is shot while it stands open", `from ${got} of 8 moments`); say(!wrong, "nothing helps to aim at it while the leaf is over it"); }

// kept; and the gate
{ const w = start(CARGO.at + 60); w.m!.rl = 5; w.m!.mode = 1; respawn(w); say(w.m!.rl === 5, "what is shot stays shot when you start again"); w.m!.rl = 31; say(gateOpen(w.m!), "five open the gate"); w.m!.rl = 30; say(!gateOpen(w.m!), "four do not"); } void CHECKPOINTS;
console.log(bad ? `${bad} BAD` : "all good"); process.exit(bad ? 1 : 0);
