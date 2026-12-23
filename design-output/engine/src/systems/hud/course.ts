// course.ts — what the screen shows in the canyon run and in the test stand's ducts: the clock, at the end the time (gold: your
// best so far), and before a gate that asks for something you have not done here yet, the button for it, as in the reactor.
import type { World } from "../../sim/world.ts";
import { TRAIN } from "../../sim/mission/ground.ts";
import { asGate, gateAhead } from "../../sim/mission/course.ts";
import { DUCTS } from "../../sim/mission/ducts.ts";
import { hole, THICK } from "../../sim/mission/room.ts";
import { spot } from "../../sim/mission/line.ts";
import { best, clock, record } from "../../core/best.ts";

const INK = "#dfe6ea", clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export interface Pen { g: CanvasRenderingContext2D; W: number; H: number; /** one unit: 1 on a usual screen */ u: number; touch: boolean; t: number; name(c: string): string; /** a place in the level on the screen: x, y, pixels per metre there */ on(x: number, y: number, d: number): ArrayLike<number> | null }
export function drawCourse(w: World, p: Pen): void {
  const m = w.m!, co = m.co; if (!co || m.gl) return; const { g, W, u, touch: T, t } = p, since = m.t - co.when, done = co.run < 0 && co.done >= 0 && since < 120 * 6;
  if (co.run >= 0 || done) {
    const run = done ? co.done : co.run, b = best(run), hot = done && record.run === run && record.when === co.when, X = W - (T ? 200 : 40) * u, Y = T ? 40 * u : 90 * u; g.globalAlpha = done ? clamp((6 - since / 120) * 2) : 1; g.textAlign = "right"; g.textBaseline = "alphabetic";
    const s = hot ? 1 + 0.25 * Math.max(0, 1 - since / 40) : 1; g.fillStyle = hot ? "#ffc93c" : INK; g.font = `500 ${34 * u * s}px Saira, system-ui, sans-serif`; g.fillText(clock(done ? co.time : co.t), X, Y);
    if (b) { g.fillStyle = "rgba(223,230,234,.75)"; g.font = `500 ${17 * u}px Saira, system-ui, sans-serif`; g.fillText(`best ${clock(b)}`, X, Y + 24 * u); } g.globalAlpha = 1;
  }
  const n = gateAhead(m); if (!n || !n.ask) return;
  const h = hole(asGate(n.gate), m.t), a = spot(DUCTS[n.duct].line, n.gate.s - THICK), q = p.on(a.x + Math.cos(a.to) * h.u, a.y + h.y, TRAIN.d + a.z + Math.sin(a.to) * h.u); if (!q) return;
  const s = Math.max(15 * u, Math.min(60 * u, 2.2 * q[2])), y = q[1] + s * 1.5, stroke = (x0: number, y0: number, x1: number, y1: number) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }; g.globalAlpha = 0.9; g.strokeStyle = "#fff"; g.lineWidth = 3 * u;
  if (n.ask === "Bank") { g.save(); g.translate(q[0], q[1] - s * 0.5); g.rotate(Math.min(1, (t * 0.9) % 1.6) * 1.5708); stroke(-s, 0, s, 0); stroke(0, 0, 0, -s * 0.36); g.restore(); }
  if (!T) { const c = p.name(n.ask); g.fillStyle = "rgba(5,8,11,.7)"; g.beginPath(); g.arc(q[0], y, s * 0.62, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6 * u; g.stroke(); g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `600 ${s * (c.length > 1 ? 0.52 : 0.8)}px Saira, system-ui, sans-serif`; g.fillText(c, q[0], y + u); } // (with fingers the button on the screen lights up: touch.ts)
  g.globalAlpha = 1; g.textBaseline = "alphabetic";
}
