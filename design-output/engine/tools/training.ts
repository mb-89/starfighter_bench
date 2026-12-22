// training.ts — the training ground, flown without a picture (npm run test:training): a slow hand on the stick (a quarter
// second late, a little unsteady) flies the course of rings and the canyon, a wild one flies anywhere; the ground holds,
// levels you out, and the gate leads home.
import { step, worldAt } from "../src/sim/step.ts";
import { newTraining } from "../src/sim/mission/index.ts";
import { BALLOONS, TRAIN } from "../src/sim/mission/ground.ts";
import { balloonAt, ringAt } from "../src/sim/mission/training.ts";
import { CANYON, FLOOR, GATE, groundAt, room } from "../src/sim/mission/terrain.ts";
import { seen } from "../src/sim/mission/see.ts";
import { stickFor } from "../src/sim/mission/player.ts";
import { BTN } from "../src/core/input.ts";

let bad = 0; const check = (name: string, ok: boolean, what: string | number = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, what); };
function pilot() {
  const w = worldAt("level", 0), late: number[][] = []; newTraining(w); const m = w.m!, s = w.ship;
  const steer = (x: number, y: number, z: number) => { const P = seen(w, x, y, TRAIN.d + z), L = Math.hypot(P[0], P[2]) || 1; late.push([Math.max(-3, Math.min(3, P[2] > 0 ? P[0] / P[2] : Math.sign(P[0]) * 9)), Math.max(-1, Math.min(1, P[1] / L))]); const q = late.length > 30 ? late.shift()! : [0, 0], [X, Y] = stickFor(w, q[0] + Math.sin(w.tick / 31) * 0.05, q[1]); step(w, [Math.round(X * 127), Math.round(-Y * 127), 0, 0, 0] as never); };
  return { w, m, s, steer, z: () => m.d - TRAIN.d, stand(x: number, y: number, z: number, look: number) { s.x = s.px = x; s.y = s.py = y; m.d = m.pd = TRAIN.d + z; m.look = m.plook = look; m.gv = [-Math.sin(look) * 78, Math.cos(look) * 78]; s.vy = 0; } };
}
{ const p = pilot(); for (let i = 0; i < 120 * 100; i++) p.steer(...ringAt(p.m.ring)); check("the course of rings: a ring every five seconds", p.m.ring >= 20, `${p.m.ring} in 100 s, ${p.m.deaths} crashes`); }
{ const p = pilot(); let k = 0; p.stand(-200, FLOOR + 38, 90, 1.3); for (let i = 0; i < 120 * 90 && k < CANYON.length - 1; i++) { while (k < CANYON.length - 1 && Math.hypot(CANYON[k][0] - p.s.x, CANYON[k][1] - p.z()) < 75) k++; p.steer(CANYON[k][0], FLOOR + 38, CANYON[k][1]); } check("the canyon, end to end, without a scratch", k >= CANYON.length - 1 && !p.m.deaths, `${(p.w.tick / 120).toFixed(0)} s`); }
{
  let r = 1, X = 0, Y = 0, b = 0, inside = 0, far = 0, stuck = 0, last = 0; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, p = pilot(); p.stand(300, 60, 0, 0);
  for (let i = 0; i < 120 * 240 && p.w.scene === "level"; i++) { if (i % 90 === 0) { X = rnd() * 2 - 1; Y = rnd() * 1.6 - 0.8; b = rnd() < 0.3 ? 255 : 0; } const d0 = p.m.deaths; step(p.w, [Math.round(X * 127), Math.round(Y * 127), b, 0, 16] as never); if (p.m.mode === 6 && room(p.s.x, p.s.y, p.z()) < 0) inside++; far = Math.max(far, Math.hypot(p.s.x, p.z())); if (p.m.deaths > d0) { if (i - last < 300) stuck++; last = i; } if (![p.s.x, p.s.y, p.m.d, p.m.look].every(Number.isFinite)) throw new Error("not a number"); }
  check("wild flying: never inside anything", inside === 0, inside); check("and never far beyond the edge", far < 2280, far.toFixed(0)); check("back in the air, not into the same wall at once", stuck <= 2, `${p.m.deaths} crashes`);
}
{ const p = pilot(); p.stand(300, 60, -300, 0); let low = 1e9; for (let i = 0; i < 480; i++) { step(p.w, [0, 90, 0, 0, 0] as never); low = Math.min(low, p.s.y - groundAt(p.s.x, p.z())); } check("the nose held down over the plain: it levels out by itself", low > 2.5 && !p.m.deaths, `lowest ${low.toFixed(1)} m`); }
{ const p = pilot(), b = balloonAt(14); p.m.t = 200; p.stand(b[0], b[1], b[2] - 60, 0); for (let i = 0; i < 150; i++) step(p.w, [0, 0, 0, 0, 0] as never); check("a golden balloon is taken", p.m.gold === 1 << 14); for (let i = 0; i < BALLOONS.length; i++) { const q = balloonAt(i); if (room(...q) < 7) check(`balloon ${i} has room`, false, room(...q).toFixed(1)); } }
{ const p = pilot(); p.m.t = 900; p.stand(0, 0, GATE.z + 90, Math.PI); let n = 0; while (p.w.scene === "level" && n++ < 300) step(p.w, [0, 0, 0, 0, 0] as never); check("back through the gate: into the warp", (p.w.scene as string) === "warpin"); while (p.w.scene !== "title" && n++ < 2000) step(p.w, [0, 0, 0, 0, 0] as never); check("and home", p.w.scene === "title"); step(p.w, [0, 0, 0, 0, BTN.start | BTN.game | BTN.training] as never); while ((p.w.scene as string) !== "level" && n++ < 4000) step(p.w, [0, 0, 0, 0, 0] as never); check("from the title it comes out of the gate, clear of it", p.m !== p.w.m && p.w.m!.mode === 6 && p.w.m!.d - TRAIN.d > GATE.z + 8 && !p.w.m!.deaths, `${(p.w.m!.d - TRAIN.d - GATE.z).toFixed(0)} m past it`); }
console.log(bad ? `${bad} failed` : "all passed"); process.exit(bad ? 1 : 0);
