// training.ts — the training ground, flown without a picture (npm run test:training): a slow hand on the stick (a quarter
// second late, a little unsteady) flies the course of rings and the canyon, a wild one flies anywhere; the ground holds,
// levels you out, and the gate leads home.
import { step, worldAt } from "../src/sim/step.ts";
import { newTraining } from "../src/sim/mission/index.ts";
import { BALLOONS, TRAIN } from "../src/sim/mission/ground.ts";
import { balloonAt, ringAt } from "../src/sim/mission/training.ts";
import { CANYON, FLOOR, GATE, groundAt, outward, room } from "../src/sim/mission/terrain.ts";
import { seen } from "../src/sim/mission/see.ts";
import { stickFor } from "../src/sim/mission/player.ts";
import { BTN } from "../src/core/input.ts";
import { bit, cave, GATE_B, LAP, outside, railed } from "../src/sim/mission/track.ts";

let bad = 0; const check = (name: string, ok: boolean, what: string | number = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, what); };
function pilot() {
  const w = worldAt("level", 0), late: number[][] = []; newTraining(w); const m = w.m!, s = w.ship;
  const steer = (x: number, y: number, z: number) => { const P = seen(w, x, y, TRAIN.d + z), L = Math.hypot(P[0], P[2]) || 1; late.push([Math.max(-3, Math.min(3, P[2] > 0 ? P[0] / P[2] : Math.sign(P[0]) * 9)), Math.max(-1, Math.min(1, P[1] / L))]); const q = late.length > 30 ? late.shift()! : [0, 0], [X, Y] = stickFor(w, q[0] + Math.sin(w.tick / 31) * 0.05, q[1]); step(w, [Math.round(X * 127), Math.round(-Y * 127), 0, 0, 0] as never); };
  return { w, m, s, steer, z: () => m.d - TRAIN.d, stand(x: number, y: number, z: number, look: number) { s.x = s.px = x; s.y = s.py = y; m.d = m.pd = TRAIN.d + z; m.look = m.plook = look; m.gv = [-Math.sin(look) * 78, Math.cos(look) * 78]; w.speed = 78; m.auth = 1; s.vy = 0; } };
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
// the forces: it has a mass
{
  const run = (stick: (t: number) => number[], sec: number, each: (p: ReturnType<typeof pilot>, t: number) => void) => { const p = pilot(); p.m.t = 200; p.stand(300, 420, -300, 0); for (let i = 1; i <= sec * 120; i++) { step(p.w, stick(i / 120) as never); each(p, i / 120); } return p; };
  const way = (p: ReturnType<typeof pilot>) => Math.atan2(-p.m.gv[0], p.m.gv[1]); let a = 0, b = 0, slip = 0, v = 0;
  run(() => [127, 0, 0, 0, 0], 3, (p, t) => { if (t <= 0.2) a = way(p); if (t === 2) b = way(p); if (t === 2.5) { b = Math.abs(Math.atan2(Math.sin(way(p) - b), Math.cos(way(p) - b))) * 2; slip = Math.abs(Math.atan2(Math.sin(p.m.look + p.m.nose.yaw - way(p)), Math.cos(p.m.look + p.m.nose.yaw - way(p)))); v = p.w.speed; } });
  check("stick over: at first it flies straight on, then it turns, sliding", Math.abs(a) < 0.03 && b > 0.8 && b < 1.6 && slip > 0.25 && slip < 0.8, `${b.toFixed(2)} rad/s, nose ${(slip * 57.3).toFixed(0)}° off its way`); check("a turn costs speed", v > 60 && v < 76, v.toFixed(0));
  let up = 0, down = 0, slow = 0, fast = 0; run((t) => [0, -127, 0, 0, 0], 3, (p) => { up = p.w.speed; }); run(() => [0, 127, 0, 0, 0], 2.4, (p) => { down = p.w.speed; }); check("climbing costs speed, diving gives it", up < 68 && down > 86, `${up.toFixed(0)}, ${down.toFixed(0)}`);
  run(() => [0, 0, 0, 255, 0], 2, (p) => { slow = p.w.speed; }); run(() => [0, 0, 255, 0, 0], 2.5, (p) => { fast = p.w.speed; }); check("brake and boost", slow < 36 && fast > 138, `${slow.toFixed(0)}, ${fast.toFixed(0)}`);
  let level = 9; run((t) => [0, t < 1.5 ? -127 : 0, 0, 0, 0], 6, (p) => { level = Math.asin(p.s.vy / p.w.speed) * 57.3; }); check("let go, it levels out", Math.abs(level) < 12, `${level.toFixed(0)}° after 4.5 s`);
}
// thrown at the walls of both gorges, from free places, in every direction: only the first touch counts, by the angle there
{
  let r = 5, n = 0, soft = 0, hard = 0, in_ = 0; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, lost: string[] = [], alive: string[] = [];
  for (let t = 0; t < 60000 && n < 600; t++) {
    const A = n % 2 ? [-1300, -100, -1000, 400] : [0, 1100, 1050, 1900], x = A[0] + rnd() * (A[1] - A[0]), z = A[2] + rnd() * (A[3] - A[2]), y = FLOOR + 10 + rnd() * 190, q = rnd() * 6.283, V = [32, 80, 160][n % 3], d = [-Math.sin(q), Math.cos(q)]; if (room(x, y, z) < 30) continue;
    let L = 0; while (L < 200 && room(x + d[0] * L, y, z + d[1] * L) > 3) L++; if (L >= 200 || L < 25) continue; n++;
    const p = pilot(), back = Math.min(L - 5, V * 0.5); p.m.t = 200; p.stand(x + d[0] * (L - back), y, z + d[1] * (L - back), q); p.m.gv = [d[0] * V, d[1] * V]; p.w.speed = V;
    for (let i = 0; i < 240; i++) {
      const g = [...p.m.gv], vy = p.s.vy; step(p.w, [0, 0, V > 100 ? 255 : 0, V < 50 ? 255 : 0, 0] as never); if (room(p.s.x, p.s.y, p.z()) < 0) in_++; if (!p.m.stun && p.m.mode !== 1) continue;
      const o = outward(p.s.x, p.s.y, p.z()), v = Math.hypot(g[0], vy, g[1]), deg = Math.asin(Math.max(-1, Math.min(1, -(g[0] * o[0] + vy * o[1] + g[1] * o[2]) / v))) * 57.3, dead = p.m.mode === 1;
      if (deg < 0) break; // (through the edge of a thin rib: the wall it finds now is the one behind)
      if (deg < 42) { soft++; if (dead) lost.push(`${v.toFixed(0)} m/s at ${deg.toFixed(0)}°`); } else if (deg > 70 && v > 75) { hard++; if (!dead) alive.push(`${v.toFixed(0)} m/s at ${deg.toFixed(0)}°`); } break;
    }
  }
  check("into a wall, up to 40°: knocked away at any speed", soft > 100 && lost.length === 0 && !in_, `${soft} throws; ${lost.length} lost ${lost.slice(0, 6).join(", ")}; inside ${in_}`); check("straight in, fast: lost", hard > 20 && alive.length <= hard * 0.05, `${hard} throws; ${alive.length} not ${alive.slice(0, 4).join(", ")}`);
}
// the glider and the track
{
  const wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q)), start = () => { const p = pilot(); p.m.t = 600; p.stand(560, 40, 290, -Math.PI / 2); return p; };
  const drive = (p: ReturnType<typeof pilot>, boost: boolean, btn = 0, on = 1) => { const m = p.m, q = m.gl === 2 ? bit(m.hs + 22 + p.w.speed * 0.28) : { x: p.s.x + 100, z: 290 }, e = wrap(Math.atan2(-(q.x - p.s.x), q.z - p.z()) - m.head) * on; step(p.w, [Math.round(Math.max(-1, Math.min(1, -e * 3.2)) * 127), 0, boost ? 255 : 0, Math.abs(e) > 0.6 ? 255 : 0, btn | (Math.abs(e) > 0.35 ? BTN.bank : 0)] as never); };
  const lap = (boost: boolean) => { const p = start(), m = p.m; let steps = "", off = 0, shut = 0; for (let i = 0; i < 120 * 90 && !m.last1; i++) { if (m.gl === 2 && !m.run && m.riskT > 30) m.pw = [1, 0, 0]; if (m.hint && !steps.endsWith(String(m.hint))) steps += m.hint; drive(p, boost, i === 60 ? BTN.lock : 0); const b = bit(m.hs), u = (p.s.x - b.x) * b.fz - (p.z() - b.z) * b.fx; if (m.gl === 2 && railed(m.hs) && Math.abs(u) > b.w) off++; if (m.run === 2 && m.lapT < 5 && m.door < 0.9) shut++; } return { p, steps, off, shut, t: m.last1 / 120 }; };
  const a = lap(false), b = lap(true); check("the way in: first down onto the ground, then all power into the drives", a.steps === "84", a.steps); check("a lap, never off the track, the gate open in time", a.t > 22 && a.t < 34 && !a.off && !a.shut, a.t.toFixed(1)); check("on the trigger it is quicker", b.t > 0 && b.t < a.t - 1.5 && !b.off, b.t.toFixed(1));
  { const p = start(); for (let i = 0; i < 120 * 14; i++) drive(p, true, i === 60 ? BTN.lock : 0); check("without the power it waits before the shut gate", p.m.gl === 2 && p.m.hs > LAP - 60 && p.w.speed < 3, `${(LAP - p.m.hs).toFixed(0)} m, ${p.w.speed.toFixed(0)} m/s`); step(p.w, [0, 0, 0, 0, BTN.lock] as never); check("and up again", p.m.gl === 0); }
  { const p = start(), m = p.m; let off = 0, dead = 0; for (let i = 0; i < 120 * 60; i++) { if (m.gl === 2 && !m.run) m.pw = [1, 0, 0]; if (m.gl === 2 && m.hs < 3000 && m.run === 2) step(p.w, [Math.sin(i / 70) > 0 ? 127 : -127, 0, 255, 0, 0] as never); else drive(p, true, i === 60 ? BTN.lock : 0); const b = bit(m.hs), u = (p.s.x - b.x) * b.fz - (p.z() - b.z) * b.fx; if (m.gl === 2 && railed(m.hs) && Math.abs(u) > b.w) off++; if (m.mode === 1) dead++; } check("thrown from rail to rail: never over them, never lost", !off && !dead && m.gl === 2, `${off}, ${dead}`); }
  { // the other way round: in through the second gate, out through the first; on the track it cannot be left, between the gates it can
    const p = pilot(), m = p.m, b = bit(GATE_B + 300), q0 = Math.atan2(b.fx, -b.fz); let up = 0, off = 0; m.t = 600; p.stand(b.x, b.y + 12, b.z, q0); for (let i = 0; i < 120 * 60 && !m.last1; i++) { if (m.gl === 2 && outside(m.hs)) m.pw = [1, 0, 0]; const q = bit(m.hs - 22 - p.w.speed * 0.28), e = wrap(Math.atan2(-(q.x - p.s.x), q.z - p.z()) - m.head), t = m.run === 2 && m.lapT === 600; step(p.w, [Math.round(Math.max(-1, Math.min(1, -e * 3.2)) * 127), 0, 0, 0, (i === 5 || t ? BTN.lock : 0) | (Math.abs(e) > 0.35 ? BTN.bank : 0)] as never); if (t && !m.gl) up++; const c = bit(m.hs), u = (p.s.x - c.x) * c.fz - (p.z() - c.z) * c.fx; if (m.gl === 2 && railed(m.hs) && Math.abs(u) > c.w) off++; }
    check("the other way round, too", m.bestB > 0 && !m.best && !off, (m.last1 / 120).toFixed(1)); check("on the track it stays on the ground", !up); step(p.w, [0, 0, 0, 0, BTN.lock] as never); check("outside the gates it may leave", m.gl === 0);
  }
  { const p = pilot(); p.m.t = 600; p.stand(100, FLOOR + 40, 300, 0); let high = 0; for (let i = 0; i < 120 * 5.4; i++) { step(p.w, [0, 0, 0, 0, i === 10 ? BTN.lock : 0] as never); if (i > 150) high = Math.max(high, Math.abs(p.s.y - groundAt(p.s.x, p.z()) - 3.2)); } check("over open ground it follows it", p.m.gl === 1 && high < 3 && p.w.speed > 110, `${high.toFixed(1)} m off its height at most, ${p.w.speed.toFixed(0)} m/s`); }
  { const p = start(); p.stand(0, 200, 0, 0); step(p.w, [0, 0, 0, 0, BTN.lock] as never); check("from high up it cannot be pulled down", p.m.gl === 0); let n = 0; for (let s = 0; s < LAP; s += 4) if (cave(s)) n++; check("a third of the track lies under rock", n * 4 > 900, n * 4); }
}
console.log(bad ? `${bad} failed` : "all passed"); process.exit(bad ? 1 : 0);
