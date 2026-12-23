// hud — what is drawn over the picture, as little of it as possible. Always: a small mark where you aim, and
// the state: arcs round the aim point for what fills and empties, ships left and score top left (or, as the other
// draft, all of it top left). Only while the power is being set: the triangle (a ternary plot of drives, shields, weapons), large, in
// the middle, with nothing but what the choice needs. The rest sits on the thing it is about: locks on the
// enemy, the reactor's health round the reactor. On a touch screen the whole triangle stays: it is a control there.
//
// Reading the whole triangle: the point is the split. From it a line of equal share runs to each
// side; where it lands is how much that side's bar can hold, and the bar fills up to it.
import { RELAYS } from "../../sim/mission/saucer.ts";
import { drawCourse } from "./course.ts";
import { standing, target } from "../../sim/mission/standing.ts";
import { BALLOONS, TRAIN } from "../../sim/mission/ground.ts";
import { ahead, along, APPROACH, bit, GATE_B, RIBBON } from "../../sim/mission/track.ts";
import { ringAt } from "../../sim/mission/training.ts";
import * as THREE from "three";
import type { View } from "../../render/view.ts";
import type { World } from "../../sim/world.ts";
import { nextSheet } from "../../sim/mission/boss.ts";
import { open as pose } from "../../sim/mission/see.ts";
import { ARMS, find, hole, mouth, part, place } from "../../sim/mission/room.ts";
import { mapped } from "../../render/bend.ts";
import { CORE, THROAT, FLAK } from "../../sim/mission/level1.ts";
import { USED, K, S, F, SHIPS, type Mission } from "../../sim/mission/types.ts";
import { BTN } from "../../core/input.ts";
import { settle, tipOpen, CENTRE, E } from "../../sim/mission/energy.ts";
import { found } from "../../core/ends.ts";
import { lit } from "../../sim/mission/ping.ts";
import { lead, G } from "../../sim/mission/player.ts";
import { register, active } from "../../core/variants.ts";
import { lerp, clamp } from "../../core/math.ts";

register("display", "Display", [
  { id: "ring", label: "Round the aim point", note: "hull in the middle, shield and boost left, weapons and missiles right; ships and score top left" },
  { id: "corner", label: "All top left", note: "everything in one small cluster" },
]);

type P2 = [number, number];
// muted and overload colours, one hue per system
const HUES = { d: ["#6fa586", "#2dff8a"], sB: ["#6f93bd", "#3fa2ff"], sV: ["#9682bd", "#a45cff"], w: ["#bd7a72", "#ff4a36"] } as const;
const INK = "#dfe6ea", DIM = "rgba(200,212,222,.42)", FAINT = "rgba(200,212,222,.2)";

export interface Hud { draw(v: View, w: World, cam: THREE.PerspectiveCamera, dt: number): void;
  /** On a touch screen: where there is room, and how large; null with keys. */
  touch: { k: number; inset: { l: number; r: number; t: number; b: number } } | null;
  /** Where the triangle is on screen. */
  readonly tri: { x: number; y: number; s: number };
  /** A controller is in use: its free stick sets the power, and hints say so. */
  stick: boolean;
  /** The split its free stick shows but has not taken yet. */
  choice: [number, number, number] | null;
  off: boolean; // the pause menu is open: nothing of this lies over it
  resize(w: number, h: number): void; key(f: (c: string) => string): void }

export function createHud(parent: HTMLElement): Hud {
  const el = document.createElement("canvas"); el.id = "hud"; parent.appendChild(el);
  const g = el.getContext("2d")!;
  let W = 1, H = 1, R = 1, name = (c: string) => c.replace("Key", ""), drew = false;
  const v3 = new THREE.Vector3();
  function resize(w: number, h: number) { W = w; H = h; R = Math.min(devicePixelRatio, 2); el.width = Math.round(w * R); el.height = Math.round(h * R); el.style.width = w + "px"; el.style.height = h + "px"; }
  /** World → screen, or null behind you. */
  const on = (cam: THREE.PerspectiveCamera, x: number, y: number, z: number, flat = false): [number, number, number, number] | null => { const w = flat ? [x, y, z] : mapped(x, y, z); v3.set(w[0], w[1], w[2]).applyMatrix4(cam.matrixWorldInverse); const d = -v3.z; if (d < 1) return null; v3.applyMatrix4(cam.projectionMatrix); return [(v3.x * 0.5 + 0.5) * W, (0.5 - v3.y * 0.5) * H, (H * 0.5) / Math.tan((cam.fov * Math.PI) / 360) / d, d]; };
  const line = (a: P2, b: P2, c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
  const ring = (x: number, y: number, r: number, c: string, w: number, a0 = 0, a1 = 6.2832) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); };
  const mix = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  /** to: a split that is only being looked at. All is drawn as it would be there, with the way from here. */
  function triangle(m: Mission, cx: number, cy: number, s: number, t: number) {
    // corners: drives up, shields lower left, weapons lower right
    const D: P2 = [cx, cy - s], Sh: P2 = [cx - s * 0.866, cy + s * 0.5], We: P2 = [cx + s * 0.866, cy + s * 0.5];
    const at = (p: number[]): P2 => [D[0] * p[0] + Sh[0] * p[1] + We[0] * p[2], D[1] * p[0] + Sh[1] * p[1] + We[1] * p[2]];
    const hue = (i: number) => (i === 0 ? HUES.d : i === 1 ? (m.pol ? HUES.sV : HUES.sB) : HUES.w)[m.pw[i] >= 0.7 ? 1 : 0];
    const lw = Math.max(1, s * 0.012), corners = [D, Sh, We];
    g.lineCap = "butt";
    g.shadowColor = "rgba(0,0,0,.85)"; g.shadowBlur = s * 0.05;
    // the outline, corners cut where the cap is
    g.strokeStyle = DIM; g.lineWidth = lw; g.beginPath();
    [[0, 1], [1, 2], [2, 0]].forEach(([i, j], n) => { const a = mix(corners[i], corners[j], 0.2), b = mix(corners[i], corners[j], 0.8); if (n) g.lineTo(a[0], a[1]); else g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }); g.closePath(); g.stroke();
    // a tip that is open now: it draws itself, and calls
    for (const i of [0, 1, 2]) if (tipOpen(m, i)) { const c = corners[i], a = mix(c, corners[(i + 1) % 3], 0.2), b = mix(c, corners[(i + 2) % 3], 0.2), q = m.pw[i] > 0.99 ? 1 : 0.45 + 0.55 * Math.abs(Math.sin(t * 6)), h = (i === 0 ? HUES.d : i === 1 ? (m.pol ? HUES.sV : HUES.sB) : HUES.w)[1]; g.globalAlpha = q; g.strokeStyle = h; g.lineWidth = lw * 2.4; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c[0], c[1]); g.lineTo(b[0], b[1]); g.stroke(); g.globalAlpha = 1; }
    // the point and its three lines of equal share. Side of a system: it grows toward its own corner
    const p = at(m.pw), side: [P2, P2][] = [[Sh, D], [We, Sh], [D, We]];
    const lvl = [m.boost, m.shield, m.heat];
    const showing = m.hold > 0 || m.free > 0 || (m.pb & BTN.split) !== 0;
    for (let i = 0; i < 3; i++) {
      const [a, b] = side[i], land = mix(a, b, m.pw[i]), h = hue(i), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = dy / L, ny = -dx / L, off = s * 0.085, wd = s * 0.07;
      line(p, land, showing ? INK : FAINT, lw);
      // the bar: the room it has, and what is in it
      const q = (t2: number, o: number): P2 => { const c = mix(a, b, t2); return [c[0] + nx * -o * sg, c[1] + ny * -o * sg]; }, sg = (nx * (cx - a[0]) + ny * (cy - a[1])) > 0 ? 1 : -1;
      const strip = (t0: number, t1: number, c: string) => { if (t1 <= t0) return; const A = q(t0, off), B = q(t1, off), C = q(t1, off + wd), E = q(t0, off + wd); g.fillStyle = c; g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.lineTo(...C); g.lineTo(...E); g.closePath(); g.fill(); };
      g.globalAlpha = 0.5; line(q(0, off + wd / 2), q(Math.max(m.pw[i], 0.8), off + wd / 2), FAINT, lw); g.globalAlpha = 1;
      strip(0, m.pw[i] * lvl[i], i === 2 && m.jam ? (Math.sin(t * 26) > 0 ? "#fff" : h) : h);
      line(q(m.pw[i], off - s * 0.02), q(m.pw[i], off + wd + s * 0.02), h, lw * 1.8);
      if (i === 0 && m.dry) strip(0, m.pw[i] * Math.max(lvl[i], 0.04), "rgba(255,255,255,.75)");
      // what the rail has taken climbs the shield's bar
      if (i === 1 && m.dwell > 0) { const top = m.pw[1] * m.shield; strip(Math.max(0, top - m.dwell), top, "#fff"); }
      // icons
      const ic = q(0.5, off + wd + s * 0.17); icon(i, ic[0], ic[1], s * 0.085, h, m);
      if (i === 2) for (let k = 0; k < G.missiles; k++) { const c = q(0.13 + k * 0.145, off + wd + s * (k === 2 || k === 3 ? 0.055 : 0.055)), full = m.mis >= k + 1 - 1e-6, f = clamp(m.mis - k); g.save(); g.translate(c[0], c[1]); g.rotate(Math.atan2(dy, dx)); g.fillStyle = full ? (k < m.locks.length ? HUES.w[1] : INK) : FAINT; g.fillRect(-s * 0.04, -s * 0.016, s * 0.08, s * 0.032); if (!full && f > 0) { g.fillStyle = "rgba(223,230,234,.6)"; g.fillRect(-s * 0.04, -s * 0.016, s * 0.08 * f, s * 0.032); } g.restore(); }
    }
    // the hull: ten segments round the middle
    const hr = s * 0.17, n = Math.round(m.hull * 10);
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k / 10) * 6.2832; ring(cx, cy, hr, k < n ? (n <= 3 ? (Math.sin(t * 9) > 0 ? "#ff5a42" : "#a3392b") : INK) : FAINT, s * (k < n ? 0.03 : 0.012), a + 0.06, a + 0.57); }
    // the point
    g.fillStyle = INK; g.beginPath(); g.arc(p[0], p[1], s * 0.036, 0, 7); g.fill();
    if (showing) ring(p[0], p[1], s * 0.075, INK, lw * 1.4);
    g.shadowBlur = 0;
  }
  /**
   * The triangle for choosing, and nothing else: its grid, where you are and where you would go with lines to
   * the three percentages, the corners where a system goes into overload and behaves differently, and the
   * tips: grey while they are switched off, in their colour while they are open.
   */
  function chooser(m: Mission, cx: number, cy: number, s: number, t: number, to: Mission["pw"] | null, al: number) {
    const C: P2[] = [[cx, cy - s], [cx - s * 0.866, cy + s * 0.5], [cx + s * 0.866, cy + s * 0.5]], p = to ?? m.pw, lw = Math.max(1.2, s * 0.009);
    const at = (q: number[]): P2 => [0, 1].map((k) => C[0][k] * q[0] + C[1][k] * q[1] + C[2][k] * q[2]) as P2;
    const path = (...q: P2[]) => { g.beginPath(); q.forEach((c, i) => (i ? g.lineTo(c[0], c[1]) : g.moveTo(c[0], c[1]))); g.closePath(); };
    // on the edge from corner j to corner i, at this share of i
    const e = (i: number, j: number, share: number) => mix(C[j], C[i], share), hue = (i: number) => (i === 0 ? HUES.d : i === 1 ? (m.pol ? HUES.sV : HUES.sB) : HUES.w);
    g.lineCap = "butt"; g.globalAlpha = al; path(...C); g.fillStyle = "rgba(5,8,11,.5)"; g.fill();
    for (let i = 0; i < 3; i++) for (let k = 1; k < 10; k++) line(e(i, (i + 1) % 3, k / 10), e(i, (i + 2) % 3, k / 10), k % 2 ? "rgba(200,212,222,.07)" : "rgba(200,212,222,.17)", 1);
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3, k = (i + 2) % 3, open = tipOpen(m, i), there = p[i] >= E.over, [mild, full] = hue(i), tip = [e(i, j, E.cap), C[i], e(i, k, E.cap)];
      path(e(i, j, E.over), tip[0], tip[2], e(i, k, E.over)); g.globalAlpha = al * (there ? 0.55 : 0.2); g.fillStyle = there ? full : mild; g.fill();
      if (open) { path(...tip); g.globalAlpha = al * (p[i] > 0.99 ? 0.8 : 0.25 + 0.4 * Math.abs(Math.sin(t * 6))); g.fillStyle = full; g.fill(); }
      g.globalAlpha = al; line(e(i, j, E.over), e(i, k, E.over), there ? full : mild, lw * 1.4);
      line(tip[0], tip[2], open ? full : DIM, lw); line(tip[0], C[i], open ? full : FAINT, open ? lw * 2 : lw); line(C[i], tip[2], open ? full : FAINT, open ? lw * 2 : lw);
      line(tip[0], e(i, j, 1 - E.cap), DIM, lw); // the edge between two tips
      icon(i, cx + (C[i][0] - cx) * 1.13, cy + (C[i][1] - cy) * 1.13, s * 0.075, there || open ? full : mild, m);
    }
    const a = at(m.pw), b = at(p);
    if (to) { line(a, b, DIM, lw); g.fillStyle = DIM; g.beginPath(); g.arc(a[0], a[1], s * 0.026, 0, 7); g.fill(); }
    // along the grid to each system's own edge; how much that is stands still, under the middle, a line each
    g.font = `500 ${Math.max(12, s * 0.09)}px Saira, system-ui, sans-serif`; g.textBaseline = "middle"; g.textAlign = "right";
    for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
      const c = hue(i)[p[i] >= E.over ? 1 : 0], y = cy + s * (0.17 + 0.115 * i); if (p[i] >= 0.005) line(b, e(i, j, p[i]), c, lw * 1.3);
      g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 5; icon(i, cx - s * 0.115, y, s * 0.036, c, m); g.fillStyle = c; g.fillText(String(Math.round(p[i] * 100)), cx + s * 0.12, y); g.shadowBlur = 0;
    }
    g.fillStyle = INK; g.beginPath(); g.arc(b[0], b[1], s * 0.03, 0, 7); g.fill(); ring(b[0], b[1], s * 0.06, INK, lw * 1.4); g.globalAlpha = 1;
  }

  /** All the state in one small place, top left: hull, the three bars, missiles, kills. */
  function cluster(m: Mission, x: number, y: number, u: number, t: number, pop: number) {
    const L = 168 * u, h = 5.5 * u, x0 = x + 24 * u, lvl = [m.boost, m.shield, m.heat], box = (a: number, b: number, yy: number, hh: number, c: string) => { if (b > a) { g.fillStyle = c; g.fillRect(x0 + a * L, yy, (b - a) * L, hh); } };
    g.lineCap = "butt"; g.shadowColor = "rgba(0,0,0,.85)"; g.shadowBlur = 4 * u;
    // everything in steps of a fifth
    const cut = (a: number, b: number, yy: number, hh: number, c: string) => { for (let k = 0; k < 5; k++) box(Math.max(a, k * 0.2), Math.min(b, k * 0.2 + 0.187), yy, hh, c); };
    cut(0, 1, y + h * 0.36, h * 0.28, FAINT); cut(0, m.hull, y, h, m.hull < 0.31 ? (Math.sin(t * 9) > 0 ? "#ff5a42" : "#a3392b") : INK);
    // a bar's whole length is all the power there is. The upright mark is its share now: it fills only up to there.
    for (let i = 0; i < 3; i++) {
      const yy = y + (17 + 15 * i) * u, on = m.pw[i], c = (i === 0 ? HUES.d : i === 1 ? (m.pol ? HUES.sV : HUES.sB) : HUES.w)[on >= E.over ? 1 : 0], full = on * lvl[i];
      cut(0, tipOpen(m, i) ? 1 : E.cap, yy + h * 0.36, h * 0.28, FAINT);
      box(E.over - 0.004, E.over + 0.004, yy, h, DIM); // from here on it is in overload
      cut(0, full, yy, h, i === 2 && m.jam ? (Math.sin(t * 26) > 0 ? "#fff" : c) : c);
      if (i === 0 && m.dry) cut(0, Math.max(full, on * 0.04), yy, h, "rgba(255,255,255,.75)");
      if (i === 1 && m.dwell > 0) cut(Math.max(0, full - m.dwell), full, yy, h, "#fff"); // what the rail has taken
      box(on - 0.007, on + 0.007, yy - 2.5 * u, h + 5 * u, c);
      icon(i, x + 7 * u, yy + h / 2, 5.6 * u, c, m);
    }
    const yy = y + 62 * u; icon(4, x + 7 * u, yy + h / 2, 5.6 * u, INK, m);
    for (let k = 0; k < G.missiles; k++) { const a = k * 0.0925, w = 0.07, f = clamp(m.mis - k); box(a, a + w, yy, h, FAINT); box(a, a + w * f, yy, h, f < 1 ? "rgba(223,230,234,.55)" : k < m.locks.length ? HUES.w[1] : INK); }
    icon(3, x + 7 * u, y + h / 2, 6.5 * u, INK, m);
    if (m.train) { balloon(x0 + L + 14 * u, y + h / 2, 7 * u); tally(gold(m), x0 + L + 26 * u, y + h / 2, 14 * u); } else tally("×" + ships(m), x0 + L + 7 * u, y + h / 2, 14 * u); icon(5, x + 7 * u, y + 81 * u, 6 * u, INK, m); tally(String(m.kills), x0, y + 81 * u, (15 + 5 * pop) * u); g.shadowBlur = 0;
  }
  /** Golden balloons, on the training ground, in place of ships left. */
  const gold = (m: Mission) => { let n = 0; for (let i = 0; i < BALLOONS.length; i++) n += (m.gold >> i) & 1; return `${n}/${BALLOONS.length}`; };
  const balloon = (x: number, y: number, r: number) => { g.fillStyle = "#ffc93c"; g.beginPath(); g.ellipse(x, y - r * 0.2, r * 0.72, r * 0.85, 0, 0, 6.2832); g.moveTo(x, y + r * 0.6); g.lineTo(x - r * 0.24, y + r); g.lineTo(x + r * 0.24, y + r); g.fill(); };
  const ships = (m: Mission) => Math.max(0, SHIPS - m.deaths);
  const tally = (s: string, x: number, y: number, h: number) => { g.fillStyle = INK; g.textAlign = "left"; g.textBaseline = "middle"; g.font = `500 ${h}px Saira, sans-serif`; g.fillText(s, x, y + h * 0.06); };
  /** What does not change by the second: ships left and score. */
  function counts(m: Mission, x: number, y: number, u: number, pop: number) {
    g.shadowColor = "rgba(0,0,0,.85)"; g.shadowBlur = 4 * u;
    if (m.train) { balloon(x + 9 * u, y + 9 * u, 9 * u); tally(gold(m), x + 26 * u, y + 9 * u, 19 * u); } else { icon(3, x + 9 * u, y + 9 * u, 9 * u, INK, m); tally("×" + ships(m), x + 26 * u, y + 9 * u, 19 * u); }
    icon(5, x + 9 * u, y + 35 * u, 8 * u, INK, m); tally(String(m.kills), x + 26 * u, y + 35 * u, (19 + 6 * pop) * u); g.shadowBlur = 0;
  }

  /**
   * The state round the aim point. In the middle the hull, a full circle. Then, small, the boost
   * (left) and the missiles (right); outside and large what you keep an eye on: the shield (left) and the guns (right). Arcs that fill from the bottom, in steps of a fifth, each with its button
   * where it starts and its icon where it ends.
   */
  function reticle(m: Mission, x: number, y: number, u: number, t: number, al: number) {
    const span = 1.05, inner = 107 * u, outer = 151 * u, thick = 15.5 * u, thin = 6.5 * u, lvl = [m.boost, m.shield, m.heat], hue = (i: number) => (i === 0 ? HUES.d : i === 1 ? (m.pol ? HUES.sV : HUES.sB) : HUES.w)[m.pw[i] >= E.over ? 1 : 0];
    // side −1 left, 1 right; 0 is the arc's lower end, 1 its upper one
    const ang = (side: number, v: number) => (side > 0 ? span - 2 * span * v : Math.PI - span + 2 * span * v);
    const arc = (side: number, r: number, a: number, b: number, c: string, w: number) => { if (b <= a) return; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, ang(side, a), ang(side, b), side > 0); g.stroke(); };
    const cut = (side: number, r: number, a: number, b: number, c: string, w: number) => { const gap = (1.1 * u) / (2 * span * r); for (let k = 0; k < 5; k++) arc(side, r, Math.max(a, k * 0.2 + gap), Math.min(b, (k + 1) * 0.2 - gap), c, w); };
    const end = (side: number, r: number, v: number): P2 => [x + Math.cos(ang(side, v)) * r, y + Math.sin(ang(side, v)) * r];
    g.globalAlpha = al; g.lineCap = "butt"; g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 3 * u;
    const low = m.hull < 0.31, hull = low ? (Math.sin(t * 9) > 0 ? "#ff5a42" : "#a3392b") : INK, R0 = 74 * u, gap = (1.1 * u) / R0, fifth = (Math.PI * 2) / 5;
    for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * fifth + gap, L = fifth - 2 * gap, f = clamp(m.hull * 5 - k); ring(x, y, R0, FAINT, 3 * u, a, a + L); if (f > 0.01) ring(x, y, R0, hull, 8.5 * u, a, a + L * f); }
    g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, Math.max(1.2, 1.5 * u), 0, 7); g.fill(); // where you aim: a point, no more
    for (const [i, side, r, key] of [[1, -1, outer, "KeyJ"], [0, -1, inner, "ShiftLeft"], [2, 1, outer, "Space"], [4, 1, inner, "KeyK"]] as const) {
      if (m.mode === 5 && i < 2) continue; // a turret has neither
      const lw = r === outer ? thick : thin;
      if (i === 4) for (let k = 0; k < G.missiles; k++) { const w = 1 / G.missiles, a = k * w + 0.012, L = w - 0.024, f = clamp(m.mis - k); arc(side, r, a, a + L, FAINT, lw * 0.4); arc(side, r, a, a + L * f, f < 1 ? "rgba(223,230,234,.55)" : k < m.locks.length ? HUES.w[1] : INK, lw); }
      else {
        const on = m.pw[i], c = hue(i), full = on * lvl[i];
        cut(side, r, 0, tipOpen(m, i) ? 1 : E.cap, FAINT, lw * 0.4);
        arc(side, r, E.over - 0.005, E.over + 0.005, DIM, lw); // from here on it is in overload
        cut(side, r, 0, full, i === 2 && m.jam ? (Math.sin(t * 26) > 0 ? "#fff" : c) : c, lw);
        if (i === 0 && m.dry) cut(side, r, 0, Math.max(full, on * 0.04), "rgba(255,255,255,.75)", lw);
        if (i === 1 && m.dwell > 0) cut(side, r, Math.max(0, full - m.dwell), full, "#fff", lw); // what the rail has taken
        arc(side, r, on - 0.01, on + 0.01, c, lw + 6 * u); // its share: it fills only up to here
      }
      const p = end(side, r, 1 + (15 * u) / (2 * span * r)), q = end(side, r, (-17 * u) / (2 * span * r)), n = name(key), s = SHORT[n] ?? n, h = (r === outer ? 13.5 : 10.5) * u, F = (r === outer ? 16 : 13) * u;
      icon(i, p[0], p[1], (r === outer ? 10.5 : 7.5) * u, i === 4 ? INK : hue(i), m);
      g.fillStyle = "rgba(5,8,11,.55)"; g.beginPath(); g.arc(q[0], q[1], h, 0, 7); g.fill(); ring(q[0], q[1], h, "rgba(223,230,234,.75)", Math.max(1, u));
      g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `600 ${F}px Saira, system-ui, sans-serif`;
      const w = g.measureText(s).width; if (w > h * 1.6) g.font = `600 ${(F * h * 1.6) / w}px Saira, system-ui, sans-serif`;
      g.fillText(s, q[0], q[1] + u); g.globalAlpha = al;
    }
    g.shadowBlur = 0; g.globalAlpha = 1;
  }

  /** Something that hangs at a place in the world, r metres large, and always faces you: where it is on the screen, how
   *  large there, how strong. It grows as you come closer, thins out just before you reach it, and once you are past it
   *  is gone. Nothing is ever pushed to the edge of the screen. */
  function hang(cam: THREE.PerspectiveCamera, at: [number, number, number], r: number, d: number): { x: number; y: number; s: number; al: number } | null {
    const p = on(cam, at[0], at[1], d - at[2]), al = p ? clamp((p[3] / r - 2) / 1.4) : 0;
    return p && al > 0 ? { x: p[0], y: p[1], s: r * p[2], al } : null;
  }
  /** Where the hazard's sign hangs, and how large it is there. */
  function sign(w: World, m: Mission, a: number, d: number): { at: [number, number, number]; r: number } | null {
    const e = m.rid >= 0 && m.e.find((q) => q.id === m.rid); if (e) return { at: [e.x, e.y + 36, lerp(e.pd, e.d, a)], r: 32 }; // over the frigate, and with it
    if (m.mode === 2 && m.risk === 2) { const n = nextSheet(w); return n && { at: n.at, r: 11 }; } // on the sheet, where you will meet it
    if (m.mode === 5) return null; // (below: before you, wherever you look)
    if (m.train) { const q = ahead(m.hs, m.way), b = bit(q.gate < 0 ? GATE_B : 0); return { at: [b.x, b.y + 62, TRAIN.d + b.z], r: 30 }; } // over the straight, over the gate you go for
    if (m.risk === 4) return { at: [0, 0, Math.ceil((d + 60) / 320) * 320], r: 15 }; // the fire is behind you: signs along the way out
    if (m.mode === 2) return { at: [0, 0, CORE], r: 18 };
    if (m.zone === 1) return { at: [0, 52, THROAT], r: 31 }; // over the gate, clear of the reticle that points at it
    const D = [FLAK.at, (FLAK.at + FLAK.to) / 2].find((q) => q > d + 90); return D ? { at: [0, 0, D], r: 34 } : null; // where the field begins, and in the middle of it
  }
  /**
   * Something is about to kill you, and what saves you: a warning triangle projected onto the danger, as on the
   * glass of a fighter: light only, dim, with the lines of the projector in it. It stands like the power triangle,
   * with the remedy as a pill at the corner it has there, so it says where to push the stick. It is large and thin:
   * when you fly straight at the danger, the reticle stands inside it. In the middle the !, under it what to use: the stick, or the key for the power.
   */
  function warning(m: Mission, x: number, y: number, s: number, t: number, al: number, by: "stick" | "key" | null) {
    const ok = m.safeT > 0, k = m.risk, board = k === 4 || (m.mode !== 2 && m.zone === 1), i = [1, 2, 0, 1][k - 2], C: P2[] = [[x, y - s], [x - s * 0.95, y + s * 0.66], [x + s * 0.95, y + s * 0.66]];
    const pol = m.pol, c = i === 0 ? HUES.d[1] : i === 2 ? HUES.w[1] : (pol ? HUES.sV : HUES.sB)[1], p = C[i], h = s * 0.3, w = h * 2.75; // the system, and that it takes all of it: MAX
    // red and blinking while it can hurt you; yellow and still as soon as your power is right for it
    const red = ok || m.train ? "#ffc93c" /* (no danger there: a thing to do) */ : k === 4 ? "#ffc4b4" : "#ff4a34"; // on the way out everything is red already
    const shape = () => { g.beginPath(); C.forEach((q, n) => (n ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); }, pill = () => { g.beginPath(); g.roundRect(p[0] - w / 2, p[1] - h / 2, w, h, h / 2); };
    g.save(); g.lineJoin = "round"; al *= board && !ok ? 1 : ok ? 0.82 + 0.18 * Math.exp(-m.safeT / 40) : 0.62 + 0.38 * Math.exp(-Math.max(0, m.riskT - 30) / 45); g.globalAlpha = al; // it lights up, then stays as quiet as an instrument
    shape(); if (board) { g.fillStyle = "rgba(0,0,0,.72)" /* in front of fire or a bright door it needs a dark board */; g.fill(); }
    g.strokeStyle = board ? "rgba(0,0,0,.75)" : "rgba(0,0,0,.4)"; g.lineWidth = s * 0.05; g.stroke(); // so that it holds against bright fire
    g.shadowColor = red; g.shadowBlur = s * 0.12; g.strokeStyle = red; g.lineWidth = s * 0.02; g.stroke();
    g.lineCap = "round";
    if (ok || (m.riskT / 120) * 2.4 % 1 < 0.6) { line([x, y - s * 0.5], [x, y - s * 0.19], red, s * 0.055); g.fillStyle = red; g.beginPath(); g.arc(x, y - s * 0.06, s * 0.034, 0, 7); g.fill(); } // on and off, without a sound
    g.lineCap = "butt";
    // the remedy, in its overload colour; for the wrong shield: the other one, and the button that turns it
    g.globalCompositeOperation = "destination-out"; g.shadowBlur = 0; g.globalAlpha = 1; pill(); g.fillStyle = "#000"; g.fill(); g.globalCompositeOperation = "source-over"; g.globalAlpha = al * 0.5; g.fill(); g.globalAlpha = Math.min(1, al * 1.2);
    g.shadowColor = c; g.shadowBlur = s * 0.1; pill(); g.globalAlpha *= 0.16; g.fillStyle = c; g.fill(); g.globalAlpha = Math.min(1, al * 1.2); g.strokeStyle = c; g.lineWidth = s * 0.018; g.stroke();
    icon(i, p[0] - h * 0.86, p[1], h * 0.3, c, { pol } as Mission);
    g.fillStyle = c; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `600 ${h * 0.58}px Saira, system-ui, sans-serif`; g.fillText("MAX", p[0] + h * 0.34, p[1] + h * 0.04);
    if (!ok && by) {
      // what to do it with: the stick, pushed that way (or the key that opens the power, with the way)
      const X = x, Y = y + s * 0.34, R = s * 0.15, dx = [0, -0.866, 0.866][i], dy = [-1, 0.5, 0.5][i], k = R * (0.25 + 0.5 * (0.5 - 0.5 * Math.cos(t * 5)));
      g.globalCompositeOperation = "destination-out"; g.shadowBlur = 0; g.globalAlpha = 1; g.beginPath(); g.arc(X, Y, R * 1.25, 0, 7); g.fillStyle = "#000"; g.fill(); g.globalCompositeOperation = "source-over"; g.globalAlpha = al * 0.55; g.fill(); g.globalAlpha = Math.min(1, al * 1.2);
      const kx = by === "stick" ? X + dx * k : X, ky = by === "stick" ? Y + dy * k : Y, q = R * 0.62;
      if (by === "stick") { ring(X, Y, R, INK, s * 0.016); ring(kx, ky, q, INK, s * 0.022); } else { g.beginPath(); g.roundRect(X - q, Y - q, q * 2, q * 2, q * 0.35); g.strokeStyle = INK; g.lineWidth = s * 0.02; g.stroke(); }
      const a = Math.atan2(dy, dx), tip = R * 1.62; g.fillStyle = c; g.beginPath(); for (const [v, w] of [[0, tip], [0.3, tip * 0.8], [-0.3, tip * 0.8]]) g.lineTo(X + Math.cos(a + v) * w, Y + Math.sin(a + v) * w); g.closePath(); g.fill();
      const n = by === "stick" ? name("Stick")[0].toUpperCase() : SHORT[name("KeyL")] ?? name("KeyL"); g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `600 ${q * (n.length > 1 ? 0.7 : 1.25)}px Saira, system-ui, sans-serif`; g.fillText(n, kx, ky + q * 0.08);
    }
    // the projector's lines, slowly running
    g.globalCompositeOperation = "destination-out"; g.shadowBlur = 0; g.globalAlpha = 0.3; g.fillStyle = "#000"; const step = Math.max(3, s * 0.024), y0 = y - s * 1.3, run = (t * step * 2) % step;
    for (let q = y0 + run; q < y + s * 1.3; q += step) g.fillRect(x - s * 1.7, q, s * 3.4, step * 0.4);
    g.restore();
  }
  /** Before the track: down onto the ground. The cross of the pad with its lower arm lit (or the key), and arrows that run down to the ground. */
  function downHere(x: number, y: number, s: number, t: number, al: number, up = false) {
    const n = name(up ? "Lift" : "Lock"), pad = /^(↓|↑)$/.test(n), c = "#ffc93c", r = s * 0.42; g.save(); g.globalAlpha = al; g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = s * 0.12; g.lineJoin = "round"; g.lineCap = "round";
    if (pad) {
      const a = r * 0.36; g.beginPath(); for (const [k, [p, q]] of [[-a, -r], [a, -r], [a, -a], [r, -a], [r, a], [a, a], [a, r], [-a, r], [-a, a], [-r, a], [-r, -a], [-a, -a]].entries()) { if (k) g.lineTo(x + p, y + q); else g.moveTo(x + p, y + q); } g.closePath();
      g.fillStyle = "rgba(5,8,11,.62)"; g.fill(); g.strokeStyle = INK; g.lineWidth = s * 0.03; g.stroke(); g.fillStyle = c; g.globalAlpha = al * (0.55 + 0.45 * Math.cos(t * 7)); g.fillRect(x - a * 0.72, up ? y - r + a * 0.3 : y + a * 0.5, a * 1.44, r - a * 0.8); g.globalAlpha = al;
    } else { const w = Math.max(r * 1.5, n.length * r * 0.62); g.beginPath(); g.roundRect(x - w / 2, y - r * 0.75, w, r * 1.5, r * 0.3); g.fillStyle = "rgba(5,8,11,.62)"; g.fill(); g.strokeStyle = INK; g.lineWidth = s * 0.03; g.stroke(); g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `600 ${r * 0.95}px Saira, system-ui, sans-serif`; g.fillText(n, x, y + r * 0.06); }
    for (let k = 0; k < 3; k++) { const q = (t * 0.9 + k / 3) % 1, w = s * (0.5 - 0.1 * q), o = up ? -1 : 1, yy = y + o * s * (0.68 + 0.72 * q); g.globalAlpha = al * Math.sin(q * Math.PI); line([x - w, yy - o * w * 0.32], [x, yy], c, s * 0.055); line([x, yy], [x + w, yy - o * w * 0.32], c, s * 0.055); }
    g.restore();
  }
  const clock = (n: number) => { const s = n / 120, k = Math.floor(s / 60); return `${k}:${(s - k * 60).toFixed(2).padStart(5, "0")}`; };
  /** On the ground: how fast, and on the track the clock. */
  function dash(w: World, m: Mission, u: number, T: boolean) {
    const x = W / 2 + (T ? 150 : 330) * u, y = H - (T ? 22 : 40) * u, l = 95 * u; g.save(); g.shadowColor = "rgba(0,0,0,.85)"; g.shadowBlur = 5 * u; g.textBaseline = "alphabetic"; g.textAlign = "center";
    g.fillStyle = INK; g.font = `500 ${44 * u}px Saira, system-ui, sans-serif`; g.fillText(String(Math.round(w.speed * 3.6)), x, y - 12 * u); g.fillStyle = DIM; g.font = `500 ${13 * u}px Saira, system-ui, sans-serif`; g.fillText("km/h", x + 62 * u, y - 12 * u);
    // the boost that is left; white: what a bump has just taken; dim: none until it has a little again
    line([x - l, y], [x + l, y], FAINT, 3 * u); if (m.knock) line([x - l + 2 * l * m.boost, y], [x - l + 2 * l * Math.min(1, m.boost + m.knock), y], "#fff", 9 * u); if (m.boost > 0.005) line([x - l, y], [x - l + 2 * l * m.boost, y], m.dry ? DIM : m.pw[0] >= 0.99 ? HUES.d[1] : INK, 7 * u);
    if (m.gl === 2 && (m.run === 2 || (m.last1 && m.run < 2))) { // (on the practice roads: no clock)
      const done = m.run !== 2, best = m.dirn > 0 ? m.best : m.bestB;
      const X = W - (T ? 200 : 40) * u, Y = T ? 40 * u : 56 + 34 * u, hot = done && m.lapF > 0; g.textAlign = "right"; g.fillStyle = hot && m.last1 === best ? "#ffc93c" : INK; g.font = `500 ${34 * u}px Saira, system-ui, sans-serif`; g.fillText(clock(done ? m.last1 : m.lapT), X, Y);
      if (best) { g.fillStyle = "rgba(223,230,234,.75)"; g.font = `500 ${17 * u}px Saira, system-ui, sans-serif`; g.fillText(`best ${clock(best)}`, X, Y + 24 * u); }
    }
    g.restore();
  }
  /** Key names that would not fit in a small circle. */
  const SHORT: Record<string, string> = { Space: "␣", Shift: "⇧", "R Shift": "⇧", Enter: "↵", Tab: "⇥" };
  function icon(i: number, x: number, y: number, r: number, c: string, m: Mission) {
    g.strokeStyle = c; g.lineWidth = Math.max(1.2, r * 0.2); g.beginPath();
    if (i === 0) { for (const o of [-0.45, 0.35]) { g.moveTo(x - r * 0.8, y + r * (o + 0.45)); g.lineTo(x, y + r * (o - 0.35)); g.lineTo(x + r * 0.8, y + r * (o + 0.45)); } }
    else if (i === 1) { if (m.pol) { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); } else g.arc(x, y, r * 0.86, 0, 7); }
    else if (i === 3) { for (const [k, [a, b]] of [[0, -1], [0.25, -0.1], [1, 0.55], [1, 0.8], [0.25, 0.6], [0.2, 0.95], [-0.2, 0.95], [-0.25, 0.6], [-1, 0.8], [-1, 0.55], [-0.25, -0.1]].entries()) { if (k) g.lineTo(x + r * a, y + r * b); else g.moveTo(x + r * a, y + r * b); } g.closePath(); g.fillStyle = c; g.fill(); return; } // the ship from above
    else if (i === 4) { for (const [k, [a, b]] of [[0, -1.1], [0.3, -0.6], [0.3, 0.4], [0.75, 1], [0.25, 0.8], [-0.25, 0.8], [-0.75, 1], [-0.3, 0.4], [-0.3, -0.6]].entries()) { if (k) g.lineTo(x + r * a, y + r * b); else g.moveTo(x + r * a, y + r * b); } g.closePath(); g.fillStyle = c; g.fill(); return; } // a missile
    else if (i === 5) { for (let k = 0; k < 8; k++) { const q = (k * Math.PI) / 4, o = k % 2 ? 0.75 : 1; g.moveTo(x + Math.cos(q) * r * 0.4, y + Math.sin(q) * r * 0.4); g.lineTo(x + Math.cos(q) * r * o, y + Math.sin(q) * r * o); } } // something blown up
    else { for (const o of [-0.5, 0, 0.5]) { g.moveTo(x + r * o * 1.3, y + r * 0.8); g.lineTo(x + r * o * 1.3, y - r * (o === 0 ? 0.95 : 0.5)); } }
    g.stroke();
  }
  function brackets(x: number, y: number, r: number, c: string, w: number, turn = 0) {
    g.save(); g.translate(x, y); g.rotate(turn); g.strokeStyle = c; g.lineWidth = w; const l = r * 0.42; g.beginPath();
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(a * r, b * (r - l)); g.lineTo(a * r, b * r); g.lineTo(a * (r - l), b * r); }
    g.stroke(); g.restore();
  }

  /** The level's ways, as a line that parts: the one you took is drawn as you flew it, those you have not found end in a question. */
  function ways(m: Mission, u: number, k: number) {
    const L = 620 * u, x0 = W / 2 - L / 2, y0 = H * 0.6, up = 46 * u, P: [number, number][][] = [[[0, 0], [1, 0]], [[0, 0], [0.22, 0], [0.34, -1], [0.72, -1]], [[0, 0], [0.7, 0], [0.8, 1], [1, 1]]], names = ["PLANET", "MINE", "HYPERSPACE"];
    const draw = (p: [number, number][], part: number) => { let left = part * p.slice(1).reduce((s, q, i) => s + Math.hypot((q[0] - p[i][0]) * L, (q[1] - p[i][1]) * up), 0); g.beginPath(); g.moveTo(x0 + p[0][0] * L, y0 + p[0][1] * up); let x = x0 + p[0][0] * L, y = y0 + p[0][1] * up;
      for (const [a, b] of p.slice(1)) { const X = x0 + a * L, Y = y0 + b * up, l = Math.hypot(X - x, Y - y), t = Math.min(1, left / (l || 1)); x += (X - x) * t; y += (Y - y) * t; g.lineTo(x, y); left -= l; if (left <= 0) break; } g.stroke(); return [x, y]; };
    g.lineCap = "round"; g.lineJoin = "round"; g.font = `500 ${13 * u}px Saira, sans-serif`; g.textBaseline = "middle"; g.textAlign = "left";
    for (const i of [0, 1, 2]) { const on = i === m.route, has = found(i) || on, e = P[i][P[i].length - 1], X = x0 + e[0] * L, Y = y0 + e[1] * up; if (on) continue;
      g.strokeStyle = has ? "rgba(223,230,234,.55)" : "rgba(223,230,234,.26)"; g.lineWidth = 1.6 * u; g.setLineDash(has ? [] : [2 * u, 7 * u]); draw(P[i], 1); g.setLineDash([]); g.beginPath(); g.arc(X, Y, 4 * u, 0, 7); g.stroke(); g.fillStyle = has ? "rgba(223,230,234,.7)" : "rgba(223,230,234,.45)"; g.fillText((has ? names[i] : "?").split("").join("\u200a"), X + 14 * u, Y); }
    g.strokeStyle = "#ffb347"; g.lineWidth = 3 * u; const [x, y] = draw(P[m.route], k); g.beginPath(); g.arc(x, y, 5.5 * u, 0, 7); g.fillStyle = "#ffd9a0"; g.fill(); if (k >= 1) { g.fillStyle = "#ffd9a0"; g.fillText(names[m.route].split("").join("\u200a"), x + 14 * u, y); }
    g.textBaseline = "alphabetic";
  }
  let pop = 0, lastKills = 0, up = 0, stay = 0, was: number[] = [...CENTRE]; const tri = { x: -999, y: 0, s: 1 };
  return {
    touch: null, stick: false, choice: null, off: false, tri,
    resize, key(f) { name = f; },
    draw(v, w, cam, dt) {
      const m = w.m, live = !!m && w.scene === "level";
      if (live && this.off) { if (drew) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); drew = false; } return; }
      if (!live) { if (drew) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); drew = false; } lastKills = 0; return; }
      drew = true; g.setTransform(R, 0, 0, R, 0, 0); g.clearRect(0, 0, W, H);
      const a = v.level?.a ?? 1, t = (m.t - 1 + a) / 120, T = this.touch, u = Math.max(Math.min(H, W * 0.62) / 900, T ? 0.6 * T.k : 0), [sx, sy] = v.ship.pos;
      if (m.kills > lastKills) pop = 1; lastKills = m.kills; pop = Math.max(0, pop - dt * 4);

      if (m.mode === 4) {
        // the result: how many, how long
        const q = clamp((m.mt / 120 - 2.6) / 0.8) * (1 - clamp((m.mt / 120 - 10.6) / 0.6)); g.globalAlpha = q; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 14 * u;
        const secs = Math.round(m.used ? (m.t - m.mt) / 120 : 0), cols = [[String(m.kills), "KILLS"], [`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`, "TIME"], [String(m.deaths), "SHIPS LOST"]];
        cols.forEach(([n, l], i) => { const x = W / 2 + (i - 1) * 250 * u, y = H * 0.8; g.fillStyle = "#eef3f5"; g.font = `300 ${84 * u}px Saira, sans-serif`; g.fillText(n, x, y); g.fillStyle = "rgba(223,230,234,.7)"; g.font = `500 ${15 * u}px Saira, sans-serif`; g.fillText(l.split("").join("\u200a"), x, y + 32 * u); });
        ways(m, u, clamp((m.mt / 120 - 3.4) / 1.6));
        g.shadowBlur = 0; g.globalAlpha = 1; return;
      }
      const round = !T && active("display") === "ring";
      if (T) counts(m, T.inset.l + 66, T.inset.t + 12, Math.max(u, 0.8), pop);
      else if (round) counts(m, 26 * u, 24 * u, u, pop);
      else cluster(m, 26 * u, 26 * u, u, t, pop);
      if (m.mode === 1) return;

      // ── the hazard's sign, where the hazard is; first, so that everything else lies over it ──
      if (m.risk >= 2) {
        const ok = m.safeT > 0, D = v.level?.d ?? m.d, show = clamp(m.riskT / 12) * (ok && (m.risk === 4 || m.risk === 3) ? 1 - clamp((m.safeT - 60) / 60) : 1), w0 = sign(w, m, a, D), q = m.mode === 5 ? { x: W / 2, y: H * 0.5, s: 190 * u, al: 1 } : w0 && hang(cam, w0.at, w0.r, D);
        if (q) warning(m, q.x, q.y, q.s, t, q.al * show * (1 - 0.75 * up), T ? null : this.stick ? "stick" : "key");
      }

      // ── on the enemies ──
      const Z = (pd: number, d: number) => (v.level?.d ?? m.d) - lerp(pd, d, a);
      for (const e of [...m.e, ...standing(m)]) {
        if (e.hp <= 0 || e.k === K.hunter || (e.k >= K.node && e.s) || e.k === K.hatch) continue;
        const p = on(cam, lerp(e.px, e.x, a), lerp(e.py, e.y, a), Z(e.pd, e.d)); if (!p) continue;
        const size = (e.k === K.core ? 40 : e.k === K.platform ? 17 : e.k === K.frigate || e.k === K.gunship ? 24 : e.k === K.battery || e.k === K.reactor ? 16 : e.k === K.clamp ? 15 : e.k === K.flakgun ? 8 : e.k === K.plate || e.k === K.node || e.k === K.spine || e.k === K.vital ? 8 : 5) * p[2], big = e.k >= K.platform && e.k !== K.rocket;
        if (m.pg.length && e.k !== K.core && !m.locks.includes(e.id)) { const k = lit(m, e.x, e.y, e.d, a); if (k > 0.08) brackets(p[0], p[1], Math.max(9 * u, size), `rgba(140,215,255,${(0.7 * k).toFixed(2)})`, 1); }
        if (m.locks.includes(e.id)) { const n = m.locks.filter((q) => q === e.id).length; brackets(p[0], p[1], Math.max(12 * u, size * 1.15), HUES.w[1], 2.2, 0.785); if (n > 1) { g.fillStyle = HUES.w[1]; g.font = `500 ${14 * u}px Saira`; g.textAlign = "left"; g.fillText("×" + n, p[0] + Math.max(14 * u, size), p[1] - 10 * u); } }
        if (e.k === K.core) {
          if (m.boss.phase >= 1 && m.boss.phase < 4) { // the one large lock-on, and what is left of it
            const rr = 52 * p[2]; if (m.boss.phase > 1) { ring(p[0], p[1], rr, FAINT, 1.2); ring(p[0], p[1], rr, HUES.w[1], 3, -Math.PI / 2, -Math.PI / 2 + 6.2832 * m.boss.hp); }
            else for (let k = 0; k < 4; k++) { const q = -Math.PI / 2 + (k / 4) * 6.2832, on = (m.boss.cells >> k) & 1; ring(p[0], p[1], rr, on ? HUES.sB[1] : FAINT, on ? 3 : 1.2, q + 0.09, q + 1.48); } // its shield: a quarter for each reactor
            for (let k = 0; k < 4; k++) { const q = -Math.PI / 2 + (k / 4) * 6.2832; line([p[0] + Math.cos(q) * rr * 1.03, p[1] + Math.sin(q) * rr * 1.03], [p[0] + Math.cos(q) * rr * 1.1, p[1] + Math.sin(q) * rr * 1.1], INK, 1.6); }
          }
        } else if ((big || e.max > 6) && e.hp < e.max && m.t - e.hit < 160) ring(p[0], p[1], Math.max(12 * u, size * 0.9), INK, 2, -Math.PI / 2, -Math.PI / 2 + 6.2832 * (e.hp / e.max));
      }

      // ── the glider: the way down onto the track, and its instruments ──
      if (m.hint === 8) { const D = v.level?.d ?? m.d, r = APPROACH, o = r.id * RIBBON, b = bit(o + clamp(along(w.ship.x, D - TRAIN.d, undefined, r).s - o + 170, 0, r.length)), p = on(cam, b.x, b.y + 58, D - (TRAIN.d + b.z)); if (p) downHere(p[0], clamp(p[1] / H, 0.12, 0.17) * H, 84 * u, t, clamp(m.hintT / 14)); }
      if (m.hint === 9) downHere(W * 0.5, H * 0.24, 50 * u, t, 0.85 * clamp(m.hintT / 14), true); // a lap is done: this takes you off the ground again
      if (m.gl) dash(w, m, u, !!T);
      if (m.train) drawCourse(w, { g, W, H, u, touch: !!T, t, name, on: (x, y, d) => on(cam, x, y, (v.level?.d ?? m.d) - d) });

      // ── flying freely: where the next thing is that you want, when it is not in the picture ──
      if (m.arena && m.mode !== 1 && m.arm < 0 && !m.gl && !(m.co && m.co.run >= 0)) {
        const D = v.level?.d ?? m.d, at: [number, number, number][] = m.train ? [((q) => [q[0], q[1], TRAIN.d + q[2]] as [number, number, number])(ringAt(m.ring))] : m.boss.phase === 1 ? [0, 1, 2, 3].filter((i) => (m.boss.cells >> i) & 1).map((i) => mouth(i, m.boss.doors[i] > 0.95)) : m.route === 1 ? m.e.filter((e) => (e.k === K.arm || e.k === K.heart) && e.hp > 0).slice(0, 1).map((e) => [e.x, e.y, e.d] as [number, number, number]) : [[0, 0, CORE]];
        for (const [x, y, d] of at) {
          const w3 = mapped(x, y, D - d); v3.set(w3[0], w3[1], w3[2]).applyMatrix4(cam.matrixWorldInverse); const t0 = Math.tan((cam.fov * Math.PI) / 360), nx = v3.x / (t0 * cam.aspect), ny = v3.y / t0, z = -v3.z;
          if (z > 0 && Math.abs(nx) < z * 0.96 && Math.abs(ny) < z * 0.94) continue;
          const l = Math.max(Math.abs(nx), Math.abs(ny) , 1e-6), ex = W / 2 + (nx / l) * (W / 2 - 34 * u), ey = H / 2 - (ny / l) * (H / 2 - 34 * u), q = Math.atan2(-ny * H, nx * W), k = 11 * u; g.save(); g.globalAlpha = 0.8; g.translate(ex, ey); g.rotate(q); g.strokeStyle = m.train ? "#7dffc8" : HUES.sB[1]; g.lineWidth = 2.6 * u; g.beginPath(); g.moveTo(-k * 0.6, -k); g.lineTo(k * 0.5, 0); g.lineTo(-k * 0.6, k); g.stroke(); g.restore();
        }
        g.globalAlpha = 1;
      }

      // ── the ways to the shield reactors that still run; and at the first gates, the button that gets you through ──
      if (m.mode === 2 && m.boss.phase === 1) {
        if (m.arm < 0) for (let i = 0; i < 4; i++) if ((m.boss.cells >> i) & 1) {
          const o = mouth(i, m.boss.doors[i] > 0.95), p = on(cam, o[0], o[1], (v.level?.d ?? m.d) - o[2]); if (!p) continue;
          const r = Math.max(13 * u, 15 * p[2]) * (1 + 0.06 * Math.sin(t * 4)); g.globalAlpha = 0.85; g.strokeStyle = HUES.sB[1]; g.lineWidth = 2.2; g.beginPath(); for (let k = 0; k < 4; k++) { const q = k * 1.5708; g.moveTo(p[0] + Math.cos(q - 0.28) * r, p[1] + Math.sin(q - 0.28) * r); g.lineTo(p[0] + Math.cos(q) * r * 1.22, p[1] + Math.sin(q) * r * 1.22); g.lineTo(p[0] + Math.cos(q + 0.28) * r, p[1] + Math.sin(q + 0.28) * r); } g.stroke(); g.globalAlpha = 1;
        }
        if (m.arm >= 0 && !T) {
          const i = m.arm, D = v.level?.d ?? m.d, S = find(i, v.level?.x ?? w.ship.x, w.ship.y, D - CORE, m.was[1] ?? 0)[0], next = part(i, S) === 0 ? ARMS[i].gates.find((q) => q.s > S + 2 && q.s < S + 110) : null, b = next && (next.kind === "slot" && !(m.used & USED.bank) ? "Bank" : next.kind === "shutter" && !(m.used & USED.brake) ? "Brake" : null);
          if (next && b) {
            const h = hole(i, next, m.t), [x, y1, z] = place(i, next.s - next.len / 2, h.u, h.y), q = on(cam, x, y1, D - CORE - z);
            if (q) { const s = clamp(2.2 * q[2], 15 * u, 60 * u), n = name(b), y = q[1] + s * 1.5, turn = b === "Bank" ? Math.min(1, (t * 0.9) % 1.6) * 1.5708 : 0; g.globalAlpha = 0.9;
              if (b === "Bank") { g.save(); g.translate(q[0], q[1] - s * 0.5); g.rotate(turn); line([-s, 0], [s, 0], "#fff", 3 * u); line([0, 0], [0, -s * 0.36], "#fff", 3 * u); g.restore(); }
              g.fillStyle = "rgba(5,8,11,.7)"; g.beginPath(); g.arc(q[0], y, s * 0.62, 0, 7); g.fill(); ring(q[0], y, s * 0.62, INK, 1.6 * u); g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `600 ${s * (n.length > 1 ? 0.52 : 0.8)}px Saira, system-ui, sans-serif`; g.fillText(n, q[0], y + u); g.globalAlpha = 1; }
          }
        }
      }

      // ── a relay is gone: how many of them there are, and how many are left. No word about what they are for ──
      { const T = (m.t - 1 + a - m.rt) / 120; if (m.rt && T >= 0 && T < 3.4) {
        const f = clamp(T * 5) * clamp((3.4 - T) * 2), gap = 26 * u, y = H * 0.24; g.save(); g.globalAlpha = f; for (let i = 0, on = RELAYS - ((n) => { let c = 0; for (; n; n &= n - 1) c++; return c; })(m.rl); i < RELAYS; i++) {
          const x = W / 2 + (i - (RELAYS - 1) / 2) * gap, going = i === on, k = i < on ? 1 : going ? (T < 0.9 ? (Math.sin(T * 52) > -0.2 ? 1 : 0.15) * (1 - T / 1.1) : 0) : 0; g.beginPath(); g.moveTo(x, y - 9 * u); g.lineTo(x + 6 * u, y); g.lineTo(x, y + 9 * u); g.lineTo(x - 6 * u, y); g.closePath();
          g.fillStyle = `rgba(255,62,110,${0.9 * k})`; g.fill(); g.strokeStyle = k > 0.2 ? "#ffb0c4" : "rgba(223,230,234,.6)"; g.lineWidth = 1.5 * u; g.stroke(); if (going && T < 0.7) { g.globalAlpha = f * (1 - T / 0.7); ring(x, y, (8 + 34 * T) * u, "#ff5c86", 1.6 * u); g.globalAlpha = f; }
        } g.restore(); } }

      // ── where you aim: a small mark that moves, and draws to what the guns will hit ──
      const tg = m.aim.on >= 0 ? target(m, m.aim.on) : null, ax = lerp(m.aim.px, m.aim.x, a), ay = lerp(m.aim.py, m.aim.y, a);
      const L = tg ? lead(w, tg) : null; if (m) pose(w);
      const free = on(cam, sx + ax * 260, sy + ay * 260, -260, true), aim = L ? on(cam, L.X, L.Y, L.Z, true) : free;
      if (free && m.zone !== 0 && m.pw[0] < 0.99) {
        if (aim && (tg || !round)) { const hot = !!tg, c = hot ? "#ffb9a8" : INK, r = (hot ? 9 : 7) * u; g.shadowColor = "#000"; g.shadowBlur = 4; ring(aim[0], aim[1], r, c, 1.8); g.fillStyle = c; g.beginPath(); g.arc(aim[0], aim[1], 1.5 * u, 0, 7); g.fill(); if (hot) { for (let k = 0; k < 4; k++) { const q = 0.785 + k * 1.5708; line([aim[0] + Math.cos(q) * r * 1.35, aim[1] + Math.sin(q) * r * 1.35], [aim[0] + Math.cos(q) * r * 1.9, aim[1] + Math.sin(q) * r * 1.9], c, 1.8); } line([free[0], free[1]], [aim[0], aim[1]], "rgba(255,185,168,.22)", 1); g.fillStyle = "rgba(223,230,234,.6)"; g.beginPath(); g.arc(free[0], free[1], 1.8 * u, 0, 7); if (!round) g.fill(); } g.shadowBlur = 0; }
        if (round) { /* the ring shows the heat */ } else if (m.jam) ring((aim ?? free)[0], (aim ?? free)[1], 15 * u, Math.sin(t * 24) > 0 ? "#fff" : HUES.w[1], 2.2, -Math.PI / 2, -Math.PI / 2 + 6.2832 * m.heat);
        else if (m.heat > 0.7) ring((aim ?? free)[0], (aim ?? free)[1], 15 * u, HUES.w[1], 1.6, -Math.PI / 2, -Math.PI / 2 + 6.2832 * m.heat);
      }

      // ── the triangle: on a touch screen a control that stays; else large in the middle while the power is
      // being set, and a moment longer to show where it went ──
      let cx = W / 2, cy = H * 0.5, ss = 280 * u;
      if (T) { ss = 58 * T.k; cx = W - T.inset.r - ss * 1.5; cy = T.inset.t + ss * 1.22; triangle(m, cx, cy, ss, t); }
      else {
        if (m.pw.some((q, i) => Math.abs(q - was[i]) > 1e-4)) stay = 0.6; else stay -= dt; was = [...m.pw];
        up = clamp(up + (this.choice || stay > 0 || m.hold > 0 ? dt / 0.07 : -dt / 0.18)); ss *= 0.9 + 0.1 * up;
        if (round && !(m.gl && m.pw[0] >= 0.99)) reticle(m, free ? free[0] : cx, free ? free[1] : cy, u, t, (1 - 0.8 * up) * (m.gl ? 0.5 : 1)); // (on the track nothing shoots: there you want to see the road, the screens over it, and your boost: see dash)
        if (up > 0) chooser(m, cx, cy, ss, t, this.choice && settle(m, this.choice), up);
      }
      Object.assign(tri, { x: cx, y: cy, s: ss });
      if (T && m.hint >= 2 && m.hint <= 4 && m.hintT > 20) { // this corner
        const i = [1, 2, 0][m.hint - 2], q = (t * 1.6) % 1, x = cx + [0, -0.866, 0.866][i] * ss, y = cy + [-1, 0.5, 0.5][i] * ss; g.globalAlpha = 1 - q; ring(x, y, ss * (0.12 + 0.42 * q), "#fff", 3); g.globalAlpha = 1; ring(x, y, ss * 0.12, "#fff", 2);
      }

      void S; void F;
    },
  };
}
