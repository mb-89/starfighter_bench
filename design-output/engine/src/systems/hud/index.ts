// hud — one reticle: the power triangle (a ternary plot of drives, shields, weapons), and a
// small mark that shows where you aim. Everything else sits on the thing it is about: locks
// on the enemy, the reactor's health round the reactor. Lines only. The score, top right.
//
// Reading the triangle: the point is the split. From it a line of equal share runs to each
// side; where it lands is how much that side's bar can hold, and the bar fills up to it.
import * as THREE from "three";
import type { View } from "../../render/view.ts";
import type { World } from "../../sim/world.ts";
import { K, S, F, type Mission } from "../../sim/mission/types.ts";
import { BTN } from "../../core/input.ts";
import { lead, G } from "../../sim/mission/player.ts";
import { register, active } from "../../core/variants.ts";
import { lerp, clamp } from "../../core/math.ts";

register("hud", "Power triangle", [
  { id: "left", label: "Bottom left", note: "out of the way, nearest to where the eye rests" },
  { id: "right", label: "Bottom right" },
  { id: "ship", label: "Under the ship", note: "follows the ship" },
  { id: "centre", label: "Round the aim point", note: "the first design: everything in one place" },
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
  resize(w: number, h: number): void; key(f: (c: string) => string): void }

export function createHud(parent: HTMLElement): Hud {
  const el = document.createElement("canvas"); el.id = "hud"; parent.appendChild(el);
  const g = el.getContext("2d")!;
  let W = 1, H = 1, R = 1, name = (c: string) => c.replace("Key", ""), drew = false;
  const v3 = new THREE.Vector3();
  function resize(w: number, h: number) { W = w; H = h; R = Math.min(devicePixelRatio, 2); el.width = Math.round(w * R); el.height = Math.round(h * R); el.style.width = w + "px"; el.style.height = h + "px"; }
  /** World → screen, or null behind you. */
  const on = (cam: THREE.PerspectiveCamera, x: number, y: number, z: number): [number, number, number] | null => { v3.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); const d = -v3.z; if (d < 1) return null; v3.applyMatrix4(cam.projectionMatrix); return [(v3.x * 0.5 + 0.5) * W, (0.5 - v3.y * 0.5) * H, (H * 0.5) / Math.tan((cam.fov * Math.PI) / 360) / d]; };
  const line = (a: P2, b: P2, c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
  const ring = (x: number, y: number, r: number, c: string, w: number, a0 = 0, a1 = 6.2832) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); };
  const mix = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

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
    if (m.zone >= 0) { const i = m.zone, c = corners[i], a = mix(c, corners[(i + 1) % 3], 0.2), b = mix(c, corners[(i + 2) % 3], 0.2), q = m.pw[i] > 0.99 ? 1 : 0.45 + 0.55 * Math.abs(Math.sin(t * 6)), h = (i === 0 ? HUES.d : i === 1 ? (m.pol ? HUES.sV : HUES.sB) : HUES.w)[1]; g.globalAlpha = q; g.strokeStyle = h; g.lineWidth = lw * 2.4; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c[0], c[1]); g.lineTo(b[0], b[1]); g.stroke(); g.globalAlpha = 1; }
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
  function icon(i: number, x: number, y: number, r: number, c: string, m: Mission) {
    g.strokeStyle = c; g.lineWidth = Math.max(1.2, r * 0.2); g.beginPath();
    if (i === 0) { for (const o of [-0.45, 0.35]) { g.moveTo(x - r * 0.8, y + r * (o + 0.45)); g.lineTo(x, y + r * (o - 0.35)); g.lineTo(x + r * 0.8, y + r * (o + 0.45)); } }
    else if (i === 1) { if (m.pol) { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); } else g.arc(x, y, r * 0.86, 0, 7); }
    else { for (const o of [-0.5, 0, 0.5]) { g.moveTo(x + r * o * 1.3, y + r * 0.8); g.lineTo(x + r * o * 1.3, y - r * (o === 0 ? 0.95 : 0.5)); } }
    g.stroke();
  }
  function brackets(x: number, y: number, r: number, c: string, w: number, turn = 0) {
    g.save(); g.translate(x, y); g.rotate(turn); g.strokeStyle = c; g.lineWidth = w; const l = r * 0.42; g.beginPath();
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(a * r, b * (r - l)); g.lineTo(a * r, b * r); g.lineTo(a * (r - l), b * r); }
    g.stroke(); g.restore();
  }
  function keycap(x: number, y: number, s: string, h: number, down = false): number {
    g.font = `500 ${h * 0.52}px Saira, system-ui, sans-serif`; const w = Math.max(h, g.measureText(s).width + h * 0.7);
    g.fillStyle = "rgba(8,11,15,.62)"; g.strokeStyle = down ? "#fff" : "rgba(223,230,234,.85)"; g.lineWidth = 1.4; g.beginPath(); g.roundRect(x, y, w, h, h * 0.18); g.fill(); g.stroke();
    g.fillStyle = down ? "#fff" : INK; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, x + w / 2, y + h * 0.54); return w;
  }
  const HINT: Record<number, string[]> = { 1: ["Space"], 2: ["KeyL", "+", "KeyJ"], 3: ["KeyL", "+", "Space"], 4: ["KeyL", "+", "ShiftLeft"], 5: ["KeyJ"], 6: ["KeyJ", "…"], 7: ["KeyK"] };

  let pop = 0, lastKills = 0; const tri = { x: -999, y: 0, s: 1 };
  return {
    touch: null, tri,
    resize, key(f) { name = f; },
    draw(v, w, cam, dt) {
      const m = w.m, live = !!m && w.scene === "level";
      if (!live) { if (drew) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); drew = false; } lastKills = 0; return; }
      drew = true; g.setTransform(R, 0, 0, R, 0, 0); g.clearRect(0, 0, W, H);
      const a = v.level?.a ?? 1, t = (m.t - 1 + a) / 120, T = this.touch, u = Math.max(Math.min(H, W * 0.62) / 900, T ? 0.6 * T.k : 0), [sx, sy] = v.ship.pos;
      if (m.kills > lastKills) pop = 1; lastKills = m.kills; pop = Math.max(0, pop - dt * 4);

      if (m.mode === 4) {
        // the result: how many, how long
        const q = clamp((m.mt / 120 - 6.4) / 0.8) * (1 - clamp((m.mt / 120 - 14.2) / 0.6)); g.globalAlpha = q; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 14 * u;
        const secs = Math.round(m.used ? (m.t - m.mt) / 120 : 0), cols = [[String(m.kills), "KILLS"], [`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`, "TIME"], [String(m.deaths), "SHIPS LOST"]];
        cols.forEach(([n, l], i) => { const x = W / 2 + (i - 1) * 250 * u, y = H * 0.8; g.fillStyle = "#eef3f5"; g.font = `300 ${84 * u}px Saira, sans-serif`; g.fillText(n, x, y); g.fillStyle = "rgba(223,230,234,.7)"; g.font = `500 ${15 * u}px Saira, sans-serif`; g.fillText(l.split("").join("\u200a"), x, y + 32 * u); });
        g.shadowBlur = 0; g.globalAlpha = 1; return;
      }
      g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 8 * u; g.textAlign = "right"; g.textBaseline = "top"; g.fillStyle = INK; g.font = `300 ${(46 + 12 * pop) * u}px Saira, sans-serif`; if (T) g.textAlign = "left"; g.fillText(String(m.kills), T ? T.inset.l + 68 : W - 34 * u, T ? T.inset.t + 14 : 24 * u - 6 * pop * u); g.shadowBlur = 0;
      if (m.mode === 1) return;

      // ── on the enemies ──
      const Z = (pd: number, d: number) => (v.level?.d ?? m.d) - lerp(pd, d, a);
      for (const e of m.e) {
        const p = on(cam, lerp(e.px, e.x, a), lerp(e.py, e.y, a), Z(e.pd, e.d)); if (!p) continue;
        const size = (e.k === K.core ? 40 : e.k === K.emitter ? 13 : e.k === K.platform ? 17 : e.k === K.frigate ? 24 : 5) * p[2], big = e.k >= K.platform;
        if (m.ping > 0 && e.k !== K.core && !m.locks.includes(e.id) && e.d - m.d < m.ping * 9) brackets(p[0], p[1], Math.max(9 * u, size), "rgba(140,215,255,.55)", 1);
        if (m.locks.includes(e.id)) { const n = m.locks.filter((q) => q === e.id).length; brackets(p[0], p[1], Math.max(12 * u, size * 1.15), HUES.w[1], 2.2, 0.785); if (n > 1) { g.fillStyle = HUES.w[1]; g.font = `500 ${14 * u}px Saira`; g.textAlign = "left"; g.fillText("×" + n, p[0] + Math.max(14 * u, size), p[1] - 10 * u); } }
        if (e.k === K.core) {
          if (m.boss.phase >= 1 && m.boss.phase < 4) { // the one large lock-on, and what is left of it
            const rr = 52 * p[2]; ring(p[0], p[1], rr, FAINT, 1.2); ring(p[0], p[1], rr, m.boss.phase === 1 ? DIM : HUES.w[1], 3, -Math.PI / 2, -Math.PI / 2 + 6.2832 * m.boss.hp);
            for (let k = 0; k < 4; k++) { const q = -Math.PI / 2 + (k / 4) * 6.2832; line([p[0] + Math.cos(q) * rr * 1.03, p[1] + Math.sin(q) * rr * 1.03], [p[0] + Math.cos(q) * rr * 1.1, p[1] + Math.sin(q) * rr * 1.1], INK, 1.6); }
          }
        } else if ((big || e.max > 6) && e.hp < e.max && m.t - e.hit < 160) ring(p[0], p[1], Math.max(12 * u, size * 0.9), INK, 2, -Math.PI / 2, -Math.PI / 2 + 6.2832 * (e.hp / e.max));
      }

      // ── where you aim: a small mark that moves, and draws to what the guns will hit ──
      const tg = m.aim.on >= 0 ? m.e.find((e) => e.id === m.aim.on) : null, ax = lerp(m.aim.px, m.aim.x, a), ay = lerp(m.aim.py, m.aim.y, a);
      const far = tg ? Math.max(30, tg.d - m.d) : 260, L = tg ? lead(w, tg) : null;
      const free = on(cam, sx + ax * 260, sy + ay * 260, -260), aim = L ? on(cam, L.X, L.Y, -far) : free;
      if (free && m.zone !== 0 && m.pw[0] < 0.99) {
        if (aim) { const hot = !!tg, c = hot ? "#ffb9a8" : INK, r = (hot ? 9 : 7) * u; g.shadowColor = "#000"; g.shadowBlur = 4; ring(aim[0], aim[1], r, c, 1.8); g.fillStyle = c; g.beginPath(); g.arc(aim[0], aim[1], 1.7 * u, 0, 7); g.fill(); if (hot) { for (let k = 0; k < 4; k++) { const q = 0.785 + k * 1.5708; line([aim[0] + Math.cos(q) * r * 1.35, aim[1] + Math.sin(q) * r * 1.35], [aim[0] + Math.cos(q) * r * 1.9, aim[1] + Math.sin(q) * r * 1.9], c, 1.8); } line([free[0], free[1]], [aim[0], aim[1]], "rgba(255,185,168,.22)", 1); g.fillStyle = "rgba(223,230,234,.6)"; g.beginPath(); g.arc(free[0], free[1], 1.8 * u, 0, 7); g.fill(); } g.shadowBlur = 0; }
        if (m.jam) ring((aim ?? free)[0], (aim ?? free)[1], 15 * u, Math.sin(t * 24) > 0 ? "#fff" : HUES.w[1], 2.2, -Math.PI / 2, -Math.PI / 2 + 6.2832 * m.heat);
        else if (m.heat > 0.7) ring((aim ?? free)[0], (aim ?? free)[1], 15 * u, HUES.w[1], 1.6, -Math.PI / 2, -Math.PI / 2 + 6.2832 * m.heat);
      }

      // ── the triangle, where the variant puts it ──
      const s = 96 * u, spot = active("hud");
      let cx = 150 * u, cy = H - 124 * u, ss = s;
      if (spot === "right") cx = W - 160 * u;
      else if (spot === "ship") { const p = on(cam, sx, sy - 1.6, 0); if (p) { cx = clamp(p[0], 170 * u, W - 170 * u); cy = clamp(p[1] + 120 * u, 0, H - 110 * u); } ss = s * 0.8; }
      else if (spot === "centre" && free) { cx = free[0]; cy = free[1]; ss = s * 1.1; }
      if (T) { ss = 58 * T.k; cx = W - T.inset.r - ss * 1.5; cy = T.inset.t + ss * 1.22; }
      Object.assign(tri, { x: cx, y: cy, s: ss });
      triangle(m, cx, cy, ss, t);
      if (T && m.hint >= 2 && m.hint <= 4 && m.hintT > 20) { // touch this corner
        const i = [1, 2, 0][m.hint - 2], q = (t * 1.6) % 1, x = cx + [0, -0.866, 0.866][i] * ss, y = cy + [-1, 0.5, 0.5][i] * ss; g.globalAlpha = 1 - q; ring(x, y, ss * (0.12 + 0.42 * q), "#fff", 3); g.globalAlpha = 1; ring(x, y, ss * 0.12, "#fff", 2);
      }

      // ── the one hint: only while the level asks for something you are not doing ──
      if (!T && m.hint && m.hintT > (m.hint === 1 ? 0 : 20)) {
        const keys = HINT[m.hint], h = 34 * u, gap = 9 * u, beat = Math.sin(t * 7) > 0; g.globalAlpha = clamp((m.hintT - 20) / 25);
        g.font = `500 ${h * 0.52}px Saira`; const ws = keys.map((k) => (k.length === 1 ? 14 * u : Math.max(h, g.measureText(name(k)).width + h * 0.7))); let x = W / 2 - (ws.reduce((p, q) => p + q, 0) + gap * (keys.length - 1)) / 2; const y = H * 0.84;
        keys.forEach((k, i) => { if (k.length === 1) { g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `500 ${h * 0.55}px Saira`; g.fillText(k, x + ws[i] / 2, y + h * 0.52); } else keycap(x, y, name(k), h, beat && (i === 2 || keys.length < 3)); x += ws[i] + gap; });
        g.globalAlpha = 1;
      }
      void S; void F;
    },
  };
}
