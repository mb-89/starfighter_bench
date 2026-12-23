// saucer.ts — the third way out (npm run test:saucer): the pilot flies it from the escape, with all relays shot, to the jump, on several
// seeds; every gun can be hit; the sheet can be dodged and is stopped by the big shield; the gate stays shut while one relay is left.
//   node .cache/saucer.mjs [seeds] [v]       v: what happens on the way, second by second
import { step, worldAt } from "../src/sim/step.ts";
import { type Packed, BTN } from "../src/core/input.ts";
import { CHECKPOINTS, BEND2, EXIT } from "../src/sim/mission/level1.ts";
import { jumpTo, respawn } from "../src/sim/mission/index.ts";
import { SHIPS } from "../src/sim/mission/types.ts";
import { SAUCER } from "../src/sim/mission/spurs.ts";
import { DOCK, FALLS, FALL, OPENS, RELAYS } from "../src/sim/mission/saucer.ts";
import { GUNS, PH, SHEET, TURRET, faces, offPlane, sheet } from "../src/sim/mission/saucerplay.ts";
import { createPilot } from "../src/sim/mission/pilot.ts";
import { lead, stickFor } from "../src/sim/mission/player.ts";
import type { World } from "../src/sim/world.ts";
import { handle } from "../src/sim/mission/handling.ts"; if (process.env.HANDLING) handle(process.env.HANDLING); // jet, before: with another way to handle (docs/HANDLING.md)

let bad = 0; const say = (ok: boolean, what: string, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what, more); };
const args = process.argv.slice(2), seeds = +(args.find((q) => /^\d+$/.test(q)) ?? 6), talk = args.includes("v"), A = SAUCER.at, NAMES = ["dock", "fight", "flee", "gone"];
const P = (b: number, x = 0, y = 0, boost = 0) => [Math.round(x * 127), Math.round(-y * 127), boost, 0, b] as unknown as Packed;
const start = (d: number, tick = 0) => { const w = worldAt("level", tick); jumpTo(w, d, 1); return w; }, sec = (t: number) => (t / 120).toFixed(1);
const safe = (w: World) => { w.m!.inv = 9; w.m!.hull = 1; };

// the whole way, with a pilot who has a human's limits
const fights: number[] = []; let won = 0, lost = 0; const where: Record<string, number> = {};
for (let k = 0; k < seeds; k++) {
  const w = start(CHECKPOINTS[8] + 1, k * 977), fly = createPilot(11 + k * 7), m = () => w.m!; let was = "", t = 0, fight = 0, from = 0, log = "", dead = 0;
  for (; t < 120 * 420 && m() && m().mode !== 4 && w.scene === "level"; t++) {
    step(w, fly(w)); if (!w.m) break; const q = m(), ph = q.route === 2 ? NAMES[q.sp!.ph] : "ship"; if (ph === "fight" && q.mode === 0) fight++;
    if (ph !== was) { log += ` ${ph}@${sec(t)}`; was = ph; if (ph === "fight" && !from) from = t; }
    if (q.deaths > dead) { dead = q.deaths; const at = q.route === 2 ? `${ph}${q.sp!.edge ? "/sheet" : ""}` : "ship"; where[at] = (where[at] ?? 0) + 1; log += ` lost(${at}, d ${Math.round(q.route ? q.d - A : q.d)}, guns ${q.e.filter((e) => e.k === TURRET).length})`; }
    if (talk && t % 120 === 0 && q.route === 2) console.log(sec(t), ph, "d", Math.round(q.d - A), "saucer", Math.round(q.sp!.x), Math.round(q.sp!.y), "+" + Math.round(q.sp!.d - q.d), "p", q.sp!.p.toFixed(2), "r", q.sp!.r.toFixed(2), "guns", q.e.filter((e) => e.k === TURRET).length, "seen", q.e.filter((e) => e.k === TURRET && faces(w, e)).length, "hull", q.hull.toFixed(2), "sh", q.shield.toFixed(2), "fire", Math.round(q.d - q.fire), "v", Math.round(w.speed), "others", q.e.length);
  }
  const ok = w.m?.mode === 4; if (ok) { won++; fights.push(fight / 120); } lost += w.m?.deaths ?? 0;
  console.log(ok ? "won " : "lost", `seed ${k}: ${sec(t)} s, ${w.m?.deaths} ships, fight ${sec(fight)} s, kills ${w.m?.kills};${log}`);
}
say(won >= Math.ceil(seeds * 0.6), "the pilot gets through, more often than not", `${won} of ${seeds}, ${lost} ships lost ${JSON.stringify(where)} (${SHIPS} each)`);
say(fights.every((s) => s > 35 && s < 170), "the fight has its length", fights.map((s) => s.toFixed(0)).join(" ") + " s");
if (!talk) {
  // every gun by itself: aimed at whenever it can be, it goes
  { const down: number[] = []; for (const [i] of GUNS.entries()) { const w = start(CHECKPOINTS[21]), m = w.m!; let t = 0, seenFor = 0; for (; t < 120 * 60; t++) { safe(w); m.heat = 0; const e = m.e.find((q) => q.k === TURRET && q.mi === i); if (!e) break; let x = 0, y = 0, b = 0; if (faces(w, e)) { seenFor++; const L = lead(w, e); [x, y] = stickFor(w, L.x, L.y); b = BTN.fire; } step(w, P(b, x, y)); } if (!m.e.some((q) => q.k === TURRET && q.mi === i)) down.push(+sec(seenFor)); else console.log("    gun", i, "stands"); } say(down.length === GUNS.length, "every gun can be seen, hit and shot", `in view for ${down.join(" ")} s`); }
  // the sheet: whoever stays where he is gets hit; the big shield stops it; a step aside, out of its plane, is enough
  { const run = (how: "stay" | "shield" | "dodge") => { const w = start(CHECKPOINTS[21]), m = w.m!; let hits = 0, n = 0, on = false; for (let t = 0; t < 120 * 50 && n < 4; t++) { m.inv = 0; m.b = []; m.hull = 1; m.shield = 1; m.e = m.e.filter((q) => q.k === TURRET); m.pw = how === "shield" ? [0.1, 0.8, 0.1] : [1 / 3, 1 / 3, 1 / 3]; const s = sheet(m); let x = 0, y = 0; if (how === "dodge" && s && m.sp!.t / 120 > SHEET.aim) { const q = offPlane(w), nx = -Math.sin(m.sp!.r), ny = Math.cos(m.sp!.r), k = q >= 0 ? 1 : -1; x = nx * k; y = ny * k; } step(w, P(0, x, y)); if (on && !s) { n++; if (m.sp!.hit && how !== "shield") hits++; else if (how === "shield" && m.hull < 1) hits++; } on = !!s; } return hits; }; const a = run("stay"), b = run("shield"), c = run("dodge"); say(a >= 2 && b === 0 && c === 0, "the sheet: hits who stays, not the big shield, and not who steps aside", `${a}, ${b}, ${c} of 4`); }
  // the hangar: the bridges are where they stay before you are there; the ship is always ahead; whoever flies on straight can get through
  { const w = start(CHECKPOINTS[8] + 1), m = w.m!; let near = 1e9, late = 1e9; for (let t = 0; t < 120 * 40 && !(m.route === 2 && m.d > A + DOCK.to + 50); t++) { safe(w); step(w, P(0, 0, 0, m.mode === 3 ? 255 : 0)); if (m.route === 2) { near = Math.min(near, m.sp!.d - m.d); for (const [i, f] of FALLS.entries()) if (m.sp![`f${i}`] && m.t - m.sp![`f${i}`] === Math.round(FALL * 120)) late = Math.min(late, (A + f.s - m.d) / w.speed); } } say(m.route === 2 && near > 110, "the ship keeps ahead of you", `never nearer than ${near.toFixed(0)} m`); say(late > 1, "the bridges have jammed before you reach them", `${late.toFixed(1)} s`); }
  // one relay left: shut, and the way out is the old one, to its end
  { const w = start(CHECKPOINTS[8]), m = w.m!; m.rl = (1 << (RELAYS - 1)) - 1; let gate = 0; for (let t = 0; t < 120 * 60 && m.mode === 3; t++) { safe(w); m.fire = m.d - 300; step(w, P(0, 0, 0, 255)); gate = Math.max(gate, m.sp?.gate ?? 0); } say(!gate && m.route === 0 && m.mode === 5 && m.d > EXIT, "with one relay left the gate stays shut, and you come out where you always did"); }
  { const w = start(CHECKPOINTS[8] + 1), m = w.m!; for (let t = 0; t < 120 * 40 && !(m.route === 2 && m.d > SAUCER.at + DOCK.gate - 20); t++) { safe(w); step(w, P(0, 0, 0, 255)); } const sec = (m.t - (m.sp?.gate ?? m.t)) / 120; say(m.route === 2 && sec > OPENS.bolts + OPENS.leaves + 0.4 && sec < 8, "with all gone it opens before your eyes, and in time", `begun ${sec.toFixed(1)} s before, takes ${(OPENS.bolts + OPENS.leaves).toFixed(1)} s`); }
  // lost anywhere, you begin again with everything in its place; and the same keys give the same flight
  for (const cp of [20, 21, 22]) { const w = start(CHECKPOINTS[cp]), m = w.m!; for (let t = 0; t < 300; t++) step(w, P(BTN.fire)); m.cp = cp; m.deaths = 1; respawn(w); say(m.route === 2 && m.d === CHECKPOINTS[cp] && m.e.filter((e) => e.k === TURRET).length === (cp === 22 ? 5 : 10) && m.sp!.ph === (cp === 20 ? PH.dock : PH.fight) && (cp !== 20 || m.mode === 3), `again from ${cp}`); for (let t = 0; t < 600; t++) { safe(w); step(w, P(0, 0, 0, cp === 20 ? 255 : 0)); } say(m.mode !== 1, `and it can be flown from ${cp}`); }
  { const run = () => { const w = start(CHECKPOINTS[20], 77), fly = createPilot(5); for (let t = 0; t < 120 * 40; t++) step(w, fly(w)); return JSON.stringify(w.m); }; say(run() === run(), "the same keys, the same flight"); const w = start(CHECKPOINTS[21]); for (let t = 0; t < 900; t++) step(w, P(0)); say(JSON.stringify(JSON.parse(JSON.stringify(w.m))) === JSON.stringify(w.m) && Object.values(w.m!.sp!).every((q) => Number.isFinite(q)), "its state is plain numbers"); }
}
console.log(bad ? `${bad} BAD` : "all good"); process.exit(bad ? 1 : 0);
