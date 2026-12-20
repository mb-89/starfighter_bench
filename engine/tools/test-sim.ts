// test-sim.ts — the recorder rebuilds exactly what was played.
// Run: npm run test:sim
import { step, worldAt } from "../src/sim/step.ts";
import { newWorld, type World } from "../src/sim/world.ts";
import { Recorder, KEEP } from "../src/core/recorder.ts";
import { BTN, type Packed } from "../src/core/input.ts";
import { rng } from "../src/core/math.ts";
import { sceneLength } from "../src/core/params.ts";
import { Pilot, observe } from "../src/sim/pilot/index.ts";

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.log("FAIL", m); } };
const J = (w: World) => JSON.stringify(w);

const r = rng(42);
let w = newWorld("title");
const rec = new Recorder<World>(step, w);
const seen = new Map<number, string>();
for (let i = 0; i < 9000; i++) {
  let b = 0;
  if (i === 10) b |= BTN.start;
  if (r() < 0.01) b |= BTN.rollL;
  if (r() < 0.01) b |= BTN.rollR;
  if (i === 4000) b |= BTN.back;
  if (i === 4800) b |= BTN.start; // the warp in takes ~5 s (it folds up first)
  // held buttons in runs, so the power button, guns, railgun and missiles all get used
  if (i % 97 < 40) b |= BTN.fire;
  if (i % 300 < 50) b |= BTN.power;
  if (i % 211 < 30) b |= BTN.shield;
  if (i % 413 < 90) b |= BTN.missile;
  const p: Packed = [Math.round((r() * 2 - 1) * 127), Math.round((r() * 2 - 1) * 127), r() < 0.3 ? 255 : 0, r() < 0.1 ? 255 : 0, b];
  rec.record(w, p);
  step(w, p);
  if (i % 37 === 0) seen.set(w.tick, J(w));
}
ok(w.scene === "level", "back in the level after warp in + relaunch: " + w.scene);
ok(rec.head - rec.oldest <= KEEP + 120 && rec.head - rec.oldest >= KEEP, `keeps about a minute: ${(rec.head - rec.oldest) / 120}s`);
let checked = 0;
for (const [tick, s] of seen) {
  if (tick < rec.oldest) continue;
  ok(J(rec.seek(tick)) === s, `seek ${tick} rebuilds the same world`);
  checked++;
}
// step forward through the recording from an old tick, compare with the live run
const startT = rec.oldest + 500;
let x = rec.seek(startT);
for (let i = 0; i < 2000; i++) x = rec.forward(x)!;
ok(J(x) === J(rec.seek(startT + 2000)), "forward steps = seek");
// a jump: cut in a new world, step back across it and forward again
rec.seek(rec.head);
const before = J(rec.seek(rec.head));
const j = worldAt("warpout", 17);
rec.cut(j);
ok(j.scene === "warpout" && j.sceneTick === 17, "goto warpout 17");
const back = rec.seek(rec.cursor - 1);
ok(J(back) === before, "one back from a jump is where you were");
const fwd = rec.forward(back)!;
ok(fwd.scene === "warpout" && fwd.sceneTick === 17, "one forward lands on the jump again");
// truncate on take-over
rec.seek(rec.cursor - 300 < rec.oldest ? rec.oldest : rec.cursor - 300);
rec.truncate();
ok(rec.live, "take-over makes the cursor live");
// a fresh warp out ends in training at its last tick
const len = sceneLength("warpout", worldAt("warpout", 0).tear.seed);
const wo = worldAt("warpout", len);
ok(wo.scene === "level" && wo.sceneTick === 0, `warp out hands over to the level at ${len}: ` + wo.scene + " " + wo.sceneTick);
// the approach lands on the orbit: L falls to ~0 and stays there
const tr = worldAt("warpout", len + 0);
for (let i = 0; i < 240; i++) step(tr, [0, 0, 0, 0, 0]);
ok(Math.abs(tr.ap.L) < 1e-3, "planet approach settles into orbit: L=" + tr.ap.L);
const t0 = worldAt("warpout", 1);
ok(t0.tear.r === 0, "nothing open before the hold ends");
// the opening is all of space when the drop comes
const pre = worldAt("warpout", len - 1);
ok(pre.tear.r === Math.PI, "real space fully open by the end of warp out: r=" + pre.tear.r);
// warp in: the same opening, the void's, and it ends on the title
const wi = worldAt("warpin", 0);
const inLen = sceneLength("warpin", wi.tear.seed);
for (let i = 0; i < inLen - 1; i++) step(wi, [0, 0, 0, 0, 0]);
ok(wi.scene === "warpin" && wi.tear.r === Math.PI, "void fully open before warp in ends: r=" + wi.tear.r);
step(wi, [0, 0, 0, 0, 0]);
ok(wi.scene === "title", "warp in hands over to the title: " + wi.scene);
// each warp varies a little
ok(sceneLength("warpout", 1) !== sceneLength("warpout", 2) || sceneLength("warpout", 3) !== sceneLength("warpout", 4), "warps vary by seed");
// a minute of the level, flown by the human-limited pilot: the recorder replays it exactly
{
  const lw = newWorld("title");
  lw.seed = 3;
  const lrec = new Recorder<World>(step, lw);
  const pilot = new Pilot(3);
  const marks = new Map<number, string>();
  for (let i = 0; i < 120 * 100; i++) {
    const p: Packed = lw.scene === "title" ? (i === 5 ? [0, 0, 0, 0, BTN.start] : [0, 0, 0, 0, 0]) : lw.scene === "level" ? pilot.act(observe(lw)) : [0, 0, 0, 0, 0];
    lrec.record(lw, p);
    step(lw, p);
    if (i % 53 === 0) marks.set(lw.tick, J(lw));
  }
  ok(lw.scene === "level" && (lw.game?.foes.length ?? 0) > 0 && (lw.game?.score ?? 0) > 0, "the pilot is fighting in the level: score " + lw.game?.score);
  let n = 0;
  for (const [tick, js] of marks) {
    if (tick < lrec.oldest) continue;
    ok(J(lrec.seek(tick)) === js, `level: seek ${tick} rebuilds the same world`);
    n++;
  }
  ok(n >= 100, "a minute of the level checked: " + n + " seeks");
  checked += n;
}
console.log(`checked ${checked} seeks; ${fails ? fails + " FAILED" : "all passed"}`);
process.exit(fails ? 1 : 0);
