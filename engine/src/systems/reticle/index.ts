// reticle — the whole on-screen UI: the power triangle (a ternary plot of drives, shields
// and weapons) with the aim point cut out of its middle and the hull as a segmented ring
// round it; lock marks sit on the enemies; the score sits top right. Lines only.
//
// Reads View.level; draws on a 2D canvas over the 3D one. Variant "Placement": the
// triangle on the aim point (default) or fixed at the side of the screen.

import type { View } from "../../render/view.ts";
import { register, active } from "../../core/variants.ts";
import { CORNERS_2D, OVER, CAP, SHIELDS, WEAPONS } from "../../sim/energy/index.ts";
import { tipAxis, bossLeft, sectionAt } from "../../sim/level/index.ts";
import { lockable } from "../../sim/enemies/index.ts";
import { HUE } from "../actors/index.ts";

register("reticle", "Reticle placement", [
  { id: "aim", label: "On the aim point", note: "the triangle sits where the guns point" },
  { id: "side", label: "At the side", note: "the triangle sits bottom left; a small aim circle stays on the aim point" },
]);

export type Project = (x: number, y: number, z: number) => [number, number, boolean];
export interface Reticle { update(v: View, project: Project): void }

const AIM_AHEAD = 150; // the guns converge here
type RGB = number[];
/** Muted normally, highly saturated in overload. */
function hue(c: RGB, over: boolean, a = 1) {
  const m = over ? 1 : 0.5, grey = 0.62;
  const f = (x: number) => Math.round(255 * Math.min(1, over ? x : grey * (1 - m) + x * m));
  return `rgba(${f(c[0])},${f(c[1])},${f(c[2])},${a})`;
}

export function createReticle(parent: HTMLElement): Reticle {
  const cv = document.createElement("canvas");
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none";
  parent.appendChild(cv);
  const cx = cv.getContext("2d")!;
  const score = document.createElement("div");
  score.style.cssText = "position:fixed;right:22px;top:14px;font:300 30px/1 Saira,system-ui,sans-serif;letter-spacing:0.08em;color:#e8ecef;text-shadow:0 1px 4px #000;pointer-events:none;font-variant-numeric:tabular-nums";
  parent.appendChild(score);
  const result = document.createElement("div");
  result.style.cssText = "position:fixed;left:0;right:0;top:38%;text-align:center;font:300 22px/1.6 Saira,system-ui,sans-serif;letter-spacing:0.3em;color:#e8ecef;text-shadow:0 1px 6px #000;pointer-events:none;opacity:0;transition:opacity 0.6s";
  parent.appendChild(result);
  let hurtFlash = 0, lastHits = 0, ptShown: [number, number] | null = null;

  return {
    update(v, project) {
      const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, W, H);
      const L = v.level;
      const inPlay = !!L && L.scene === "level";
      score.style.display = L ? "" : "none";
      if (!L) { result.style.opacity = "0"; return; }
      const g = L.g, e = g.e, d = L.d;
      score.textContent = String(g.score);
      const mins = Math.floor(g.tick / 7200), secs = Math.floor(g.tick / 120) % 60;
      if (g.won || g.lost) {
        result.innerHTML = `${g.lost ? "<small style='opacity:.6;letter-spacing:.4em'>HULL LOST</small><br>" : ""}KILLS ${g.score} &nbsp;·&nbsp; TIME ${mins}:${String(secs).padStart(2, "0")}`;
        result.style.opacity = g.endT > 60 ? "1" : "0";
      } else result.style.opacity = "0";
      if (!inPlay || g.lost) return;

      // hurt: a red edge for a moment
      if (g.ev.hits !== lastHits) { hurtFlash = 1; lastHits = g.ev.hits; }
      if (hurtFlash > 0.01) {
        const gr = cx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
        gr.addColorStop(0, "rgba(255,40,30,0)"); gr.addColorStop(1, `rgba(255,40,30,${0.35 * hurtFlash})`);
        cx.fillStyle = gr; cx.fillRect(0, 0, W, H);
        hurtFlash *= 0.9;
      }

      const sx = v.ship.pos[0], sy = v.ship.pos[1];
      // ── lock marks, trails' owners, the boss's big lock ──
      const pinging = g.ping > 0 || g.pingFade > 0;
      cx.lineWidth = 1.5;
      for (const f of g.foes) {
        const z = d - f.a;
        if (z > -15 || z < -950) continue;
        const [px, py, ok] = project(f.x, f.y, z);
        if (!ok) continue;
        const [ex] = project(f.x + f.r, f.y, z);
        const rad = Math.max(8, Math.abs(ex - px) * 1.3);
        if (f.t === "boss") {
          const left = bossLeft(g) / (g.bossMax || 1);
          cx.strokeStyle = "rgba(255,90,70,0.35)";
          cx.beginPath(); cx.arc(px, py, rad * 2.2, 0, Math.PI * 2); cx.stroke();
          cx.strokeStyle = "rgba(255,90,70,0.95)"; cx.lineWidth = 3;
          cx.beginPath(); cx.arc(px, py, rad * 2.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); cx.stroke();
          cx.lineWidth = 1.5;
          continue;
        }
        if (f.t === "part") {
          cx.strokeStyle = "rgba(255,90,70,0.8)";
          cx.beginPath(); cx.arc(px, py, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, f.hp / f.max)); cx.stroke();
        }
        const locked = g.locks.includes(f.id);
        if (locked) {
          const s = rad + 4, k = s * 0.45, sp = (g.tick % 120) / 120 * Math.PI * 0.5;
          cx.save(); cx.translate(px, py); cx.rotate(sp);
          cx.strokeStyle = "rgba(255,210,120,0.95)"; cx.lineWidth = 2;
          for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            cx.beginPath(); cx.moveTo(a * s, b * s + -b * k); cx.lineTo(a * s, b * s); cx.lineTo(a * s + -a * k, b * s); cx.stroke();
          }
          cx.restore(); cx.lineWidth = 1.5;
        } else if (pinging && lockable(f) && f.a - g.d < 900) {
          const s = rad * 0.7 + 3;
          cx.strokeStyle = "rgba(140,240,220,0.8)";
          cx.beginPath(); cx.moveTo(px, py - s); cx.lineTo(px + s, py); cx.lineTo(px, py + s); cx.lineTo(px - s, py); cx.closePath(); cx.stroke();
        }
      }

      // ── the triangle ──
      const [ax, ay, aok] = project(sx, sy, -AIM_AHEAD);
      const side = active("reticle") === "side";
      const R = Math.max(52, Math.min(W, H) * 0.1);
      const ox = side ? R * 1.6 : aok ? ax : W / 2, oy = side ? H - R * 1.4 : aok ? ay : H / 2;
      const P = (b: number[]) => {
        let x = 0, y = 0;
        for (let i = 0; i < 3; i++) { x += b[i] * CORNERS_2D[i][0]; y += b[i] * CORNERS_2D[i][1]; }
        return [ox + x * R, oy - y * R];
      };
      const over = [0, 1, 2].map((i) => e.pt[i] > OVER);
      const col = [HUE.drives, g.pol === 1 ? HUE.blue : HUE.violet, HUE.weapons];
      // outline: the triangle with its corners cut at 80 % (a tip shows its full corner)
      cx.strokeStyle = "rgba(220,228,236,0.35)";
      cx.lineWidth = 1;
      cx.beginPath();
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3, k = (i + 2) % 3;
        const a: number[] = [0, 0, 0], b: number[] = [0, 0, 0];
        if (e.tip === i) { a[i] = 1; b[i] = 1; } else { a[i] = CAP; a[k] = 1 - CAP; b[i] = CAP; b[j] = 1 - CAP; }
        const [x1, y1] = P(a), [x2, y2] = P(b);
        if (i === 0) cx.moveTo(x1, y1); else cx.lineTo(x1, y1);
        cx.lineTo(x2, y2);
      }
      cx.closePath(); cx.stroke();

      // bars on the sides: bar i runs along the side from corner (i+2)%3 (share 0) toward
      // corner i (share 1); its maximum is the share (where the line of equal share meets it)
      const out = 7;
      for (let i = 0; i < 3; i++) {
        const k = (i + 2) % 3;
        const at = (t: number) => { const b = [0, 0, 0]; b[i] = t; b[k] = 1 - t; const [x, y] = P(b); return [x, y]; };
        const [x0, y0] = at(0), [x1, y1] = at(1);
        let nx = -(y1 - y0), ny = x1 - x0; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
        // outward: away from the centre
        const [mx, my] = at(0.5); if ((mx + nx - ox) ** 2 + (my + ny - oy) ** 2 < (mx - ox) ** 2 + (my - oy) ** 2) { nx = -nx; ny = -ny; }
        const seg = (t0: number, t1: number, style: string, w: number) => {
          const [a0, b0] = at(t0), [a1, b1] = at(t1);
          cx.strokeStyle = style; cx.lineWidth = w;
          cx.beginPath(); cx.moveTo(a0 + nx * out, b0 + ny * out); cx.lineTo(a1 + nx * out, b1 + ny * out); cx.stroke();
        };
        const sh = e.pt[i];
        let fill = e.bar[i];
        if (i === WEAPONS && e.locked) fill = (g.tick >> 4) % 2 ? e.bar[i] : 0;
        seg(0, sh, hue(col[i], over[i], 0.25), 3);
        if (sh > 0) seg(0, sh * fill, hue(col[i], over[i], over[i] ? 1 : 0.9), over[i] ? 4 : 3);
        // the maximum, and the line of equal share from the point to it
        const [tx, ty] = at(sh);
        cx.strokeStyle = hue(col[i], over[i], 0.9); cx.lineWidth = 1.5;
        cx.beginPath(); cx.moveTo(tx + nx * (out - 5), ty + ny * (out - 5)); cx.lineTo(tx + nx * (out + 5), ty + ny * (out + 5)); cx.stroke();
        if (e.shown > 0) {
          const [px, py] = P(e.pt);
          cx.strokeStyle = hue(col[i], over[i], Math.min(1, e.shown / 60) * 0.5); cx.lineWidth = 1;
          cx.setLineDash([3, 3]); cx.beginPath(); cx.moveTo(px, py); cx.lineTo(tx, ty); cx.stroke(); cx.setLineDash([]);
        }
        // the railgun's charge climbs the shield bar
        if (i === SHIELDS && g.rail > 0.01) {
          const [rx, ry] = at(sh * g.rail);
          cx.strokeStyle = "#fff"; cx.lineWidth = 2;
          cx.beginPath(); cx.moveTo(rx + nx * (out - 6), ry + ny * (out - 6)); cx.lineTo(rx + nx * (out + 8), ry + ny * (out + 8)); cx.stroke();
        }
        // icons on their sides, missiles as pips beside the weapons bar
        const [ix, iy] = at(0.5);
        const icx = ix + nx * (out + 13), icy = iy + ny * (out + 13);
        cx.strokeStyle = hue(col[i], over[i], 0.85); cx.lineWidth = 1.5;
        cx.beginPath();
        if (i === 0) { for (const s of [-4, 2]) { cx.moveTo(icx + s, icy - 4); cx.lineTo(icx + s + 4, icy); cx.lineTo(icx + s, icy + 4); } }
        else if (i === 1) { cx.arc(icx, icy + 3, 6, Math.PI * 1.15, Math.PI * 1.85); }
        else { cx.moveTo(icx - 5, icy); cx.lineTo(icx + 5, icy); cx.moveTo(icx, icy - 5); cx.lineTo(icx, icy + 5); }
        cx.stroke();
        if (i === WEAPONS) {
          for (let m = 0; m < 6; m++) {
            const [qx, qy] = at(0.62 + m * 0.055);
            cx.fillStyle = m < g.misN ? "rgba(255,215,150,0.95)" : "rgba(255,215,150,0.18)";
            cx.beginPath(); cx.arc(qx + nx * (out + 9), qy + ny * (out + 9), 2, 0, Math.PI * 2); cx.fill();
          }
        }
      }

      // the point (eased a little on screen so a flick reads as a flick)
      const [ptx, pty] = P(e.pt);
      if (!ptShown) ptShown = [ptx, pty];
      ptShown[0] += (ptx - ptShown[0]) * 0.45; ptShown[1] += (pty - ptShown[1]) * 0.45;
      const big = e.shown > 0 ? 3.5 : 2.2;
      cx.fillStyle = "rgba(240,244,248,0.95)";
      cx.beginPath(); cx.arc(ptShown[0], ptShown[1], big, 0, Math.PI * 2); cx.fill();

      // the aim point, cut out of the middle, and the hull as a segmented ring round it
      const aimX = aok ? ax : W / 2, aimY = aok ? ay : H / 2;
      const ar = R * 0.13;
      cx.strokeStyle = "rgba(240,244,248,0.9)"; cx.lineWidth = 1.5;
      cx.beginPath(); cx.arc(aimX, aimY, ar, 0, Math.PI * 2); cx.stroke();
      const segs = 10, lit = Math.ceil(g.hull / 10 - 1e-6);
      cx.lineWidth = 3;
      for (let s = 0; s < segs; s++) {
        const a0 = -Math.PI / 2 + (s / segs) * Math.PI * 2 + 0.06, a1 = a0 + (Math.PI * 2) / segs - 0.12;
        cx.strokeStyle = s < lit ? (g.hull < 30 ? "rgba(255,120,90,0.9)" : "rgba(230,236,240,0.75)") : "rgba(230,236,240,0.12)";
        cx.beginPath(); cx.arc(aimX, aimY, ar + 6, a0, a1); cx.stroke();
      }

      // a small hint, only once the level needs it: which buttons give the shield's tip / flak cover
      const tip = tipAxis(g);
      const flakNow = sectionAt(g.d).name === "flak screen" && g.eb.length > 10 && !over[SHIELDS];
      if ((tip >= 0 && e.tip !== tip && g.foes.some((f) => f.t === "wall")) || (flakNow && g.d < 6500)) {
        cx.font = "500 12px Saira, system-ui, sans-serif"; cx.textAlign = "center";
        cx.fillStyle = hue(col[1], true, 0.85);
        cx.fillText("SPACE + L", ox, oy + R * 0.9 + 22);
      }
    },
  };
}
