// energy.ts — the power triangle's rules (DESIGN.md, "Energy rules"). No positions, no enemies:
// lift it and it works anywhere.
//   - power is 100 %, split between drives, shields, weapons; no axis above 80 % except at an open tip;
//   - a bar's capacity is its share. Bars store their RELATIVE charge, so a flick keeps it;
//   - recharge is a fixed ABSOLUTE rate, so a small share refills fast: flicking pays;
//   - above 70 % a system is in overload and behaves differently.
import { type Mission, type Split, F, USED } from "./types.ts";
import { BTN, has, mx, my, splitOf, type Packed } from "../../core/input.ts";
import { emit, DT } from "./util.ts";

export const E = {
  cap: 0.8, over: 0.7,
  boostRate: 0.075, boostUse: 0.17, // per second, in shares
  shieldRate: 0.042, shieldWait: 1.1,
  // the guns: rounds per barrel and minute with an even split, once they run hot; with the weapons in overload, and as a
  // turret; with next to no power; overheated
  rounds: 5000, most: 6000, low: 1700, least: 1000,
  shell: 13, // as a turret every so many-th round is a shell that bursts
  cool: 0.34, // how fast they cool when you let go (per second)
  tap: 0.2, // seconds: shorter is a tap
  freeAfter: 0.32, // held this long with nothing else: steering moves the point
};
export const CENTRE: Split = [1 / 3, 1 / 3, 1 / 3];
export const over = (m: Mission, axis: number) => m.pw[axis] >= E.over;
/** Whether the last 20 % of an axis can be had here. */
export const tipOpen = (m: Mission, axis: number) => m.zone === axis || (m.zone === 3 && axis > 0);
export const tipped = (m: Mission) => m.pw.findIndex((v, i) => v > 0.99 && tipOpen(m, i));

/** The corner of an axis: 80 % of it, or all of it where its tip is open. */
export const corner = (m: Mission, axis: number): Split => {
  const top = tipOpen(m, axis) ? 1 : E.cap, rest = (1 - top) / 2;
  return [0, 1, 2].map((i) => (i === axis ? top : rest)) as Split;
};
const same = (a: Split, b: Split) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 0.02;

function setSplit(m: Mission, to: Split, sound = true) {
  if (same(m.pw, to)) return;
  const was = [0, 1, 2].findIndex((i) => m.pw[i] >= E.over);
  m.pw = [...to];
  const now = [0, 1, 2].findIndex((i) => m.pw[i] >= E.over);
  if (sound) emit(m, now >= 0 && now !== was ? F.overload : F.flick, 0, 0, m.d, { a: Math.max(0, now) });
}

/** Shares squeezed back inside the triangle's cut corners. */
function clampSplit(s: Split): Split {
  let v = s.map((x) => Math.min(E.cap, Math.max(0.02, x)));
  for (let i = 0; i < 4; i++) { const k = 1 - (v[0] + v[1] + v[2]); v = v.map((x) => Math.min(E.cap, Math.max(0.02, x + k / 3))); }
  return v as Split;
}

/** Where a split that is asked for ends up: inside the cut corners, or in the tip that is open. */
export const settle = (m: Mission, to: Split): Split => { const z = to.findIndex((v, i) => v > 0.86 && tipOpen(m, i)); return z >= 0 ? corner(m, z) : clampSplit(to); };
/** Centre ↔ the last point. */
function toggle(m: Mission) {
  if (same(m.pw, CENTRE)) setSplit(m, m.last); else { m.last = [...m.pw]; setSplit(m, CENTRE); }
  m.used |= USED.power;
}

/**
 * The power button. Returns what it took from the other controls: the chord keys do not fire,
 * boost or raise the shield while it is held, and in free setting steering moves the point.
 *   tap: centre ↔ last point · hold + fire / boost / shield: that corner, again: back · hold longer: steer the point
 */
export function powerButton(m: Mission, p: Packed): { chord: boolean; steer: boolean } {
  if (has(p, BTN.toggle)) { toggle(m); return { chord: false, steer: false }; }
  if (has(p, BTN.split)) { // a finger on the triangle, or the stick's choice: the point goes there, quickly; an open tip pulls it in
    if (!(m.pb & BTN.split)) m.last = [...m.pw];
    const to = splitOf(p), z = to.findIndex((v, i) => v > 0.86 && tipOpen(m, i)), c = settle(m, to);
    if (z >= 0) { if (m.pw[z] < 0.99) setSplit(m, c); }
    else { const k = 1 - Math.exp(-DT / 0.045), was = m.pw.findIndex((v) => v >= E.over); m.pw = m.pw.map((v, i) => v + (c[i] - v) * k) as Split; if (m.pw.every((v, i) => Math.abs(v - c[i]) < 0.004)) m.pw = c; const now = m.pw.findIndex((v) => v >= E.over); if (now >= 0 && now !== was) emit(m, F.overload, 0, 0, m.d, { a: now }); }
    m.used |= USED.power;
    return { chord: false, steer: false };
  }
  const down = has(p, BTN.power), was = (m.pb & BTN.power) !== 0;
  if (down) {
    m.hold++;
    const axis = has(p, BTN.fire) && !(m.pb & BTN.fire) ? 2 : has(p, BTN.shield) && !(m.pb & BTN.shield) ? 1 : p[2] > 0 && !(m.pb & BTN.wasBoost) ? 0 : -1;
    // fire already held when power goes down does not count: you must press it for the flick
    if (axis >= 0) {
      const to = corner(m, axis);
      if (same(m.pw, to)) setSplit(m, same(m.last, to) ? CENTRE : m.last);
      else { m.last = [...m.pw]; setSplit(m, to); }
      m.chord = 1; m.used |= USED.power | [USED.flickD, USED.flickS, USED.flickW][axis];
    }
    if (!m.chord && m.hold > E.freeAfter * 120) {
      m.free = 1;
      // screen axes to shares: up = drives' corner, lower left = shields, lower right = weapons (as the triangle is drawn)
      const x = mx(p) * DT * 1.1, y = -my(p) * DT * 1.1;
      if (x || y) {
        const v: Split = [m.pw[0] + y * 0.667, m.pw[1] - x * 0.577 - y * 0.333, m.pw[2] + x * 0.577 - y * 0.333];
        m.pw = clampSplit(v); m.used |= USED.power;
      }
    }
  } else if (was) {
    if (!m.chord && !m.free && m.hold < E.tap * 120 * 1.7) toggle(m);
    m.hold = 0; m.chord = 0; m.free = 0;
  }
  return { chord: down, steer: m.free === 1 };
}

/** Leaving a tip's place: it closes, the split falls back to the 80 % corner. */
export function closeTip(m: Mission) {
  for (let i = 0; i < 3; i++) if (m.pw[i] > E.cap + 0.01) { const rest = (1 - E.cap) / 2; m.pw = [0, 1, 2].map((j) => (j === i ? E.cap : rest)) as Split; }
  for (let i = 0; i < 3; i++) if (m.last[i] > E.cap + 0.01) m.last = [...CENTRE];
}

/** How fast the guns fire now: rounds per barrel and minute. The hotter the faster. */
export function cadence(m: Mission): number {
  if (tipped(m) === 2) return E.most;
  if (m.jam) return E.least;
  const w = m.pw[2], base = w >= E.over ? E.most : w >= 1 / 3 ? E.rounds + (E.most - E.rounds) * ((w - 1 / 3) / (E.over - 1 / 3)) : E.low + (E.rounds - E.low) * (w * 3);
  return Math.min(E.most, base * (0.8 + 0.2 * Math.min(1, m.heat / 0.55)));
}
/** What a tick of fire heats them. With an even split you can hold on for some nine seconds; let go for a quarter of the
 *  time and it stays where it is. In overload it never gets there. */
function warm(m: Mission) {
  const w = m.pw[2];
  if (tipped(m) === 2) { m.heat += (0.5 - m.heat) * DT; return; }
  if (m.jam) { m.heat -= 0.1 * DT; return; }
  if (w >= E.over) { m.heat += (0.84 - m.heat) * 0.9 * DT; return; }
  m.heat += (w >= 1 / 3 ? 0.11 - 0.09 * ((w - 1 / 3) / (E.over - 1 / 3)) : 0.11 + 0.24 * (1 - w * 3)) * DT;
  if (m.heat >= 1) { m.heat = 1; m.jam = 1; emit(m, F.overheat, 0, 0, m.d); }
}

/** One tick of recharge and cooling: absolute rates over the shares. */
export function recharge(m: Mission, firing: boolean, boosting: boolean) {
  const cap = (i: number) => Math.max(0.02, m.pw[i]);
  if (!boosting) m.boost = Math.min(1, m.boost + (E.boostRate * DT) / cap(0));
  m.quiet++;
  if (m.quiet > E.shieldWait * 120 && m.rail === 0) m.shield = Math.min(1, m.shield + (E.shieldRate * DT) / cap(1));
  if (firing) warm(m); else m.heat = Math.max(0, m.heat - E.cool * DT);
  if (m.jam && m.heat < 0.5) { m.jam = 0; emit(m, F.cooled, 0, 0, m.d); }
}
/** Pay energy into the bars (salvage, absorbed shots): absolute amounts for drives, shields, weapons (cools). */
export function pay(m: Mission, a: Split) {
  m.boost = Math.min(1, m.boost + a[0] / Math.max(0.05, m.pw[0]));
  m.shield = Math.min(1, m.shield + a[1] / Math.max(0.05, m.pw[1]));
  m.heat = Math.max(0, m.heat - a[2] / Math.max(0.05, m.pw[2]));
}
