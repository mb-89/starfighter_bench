// ratemap.ts — which kind a bend is, from its radius and its angle: every one of a grid laid out alone and driven straight in through the middle (rate.ts).
// MAP=<first radius>,<step>,<last>
import { drive, type Bend } from "./rate.ts"; import { LINES } from "./ladder.ts"; import { ribbon, RIBBON, SPLITS, trace } from "../src/sim/mission/track.ts";
const [a, d, z] = process.env.MAP!.split(",").map(Number), R0 = SPLITS[0].ribbon, W = +(process.env.WIDE ?? 16), NAME = ["stick", "A", "brake", "both", "-"];
for (let R = a; R <= z; R += d) { let row = `${String(R).padStart(4)} m `; for (const deg of [30, 45, 60, 75, 90, 120, 150]) { const marks: number[] = [], r = ribbon(1, "x", trace(5000, 0, 0, [500, [R, deg], 500], undefined, marks, true), false, () => -300, () => W, () => 1); R0.bits.length = 0; R0.bits.push(...r.bits); (R0 as { length: number }).length = r.length;
  const from = RIBBON + marks[1] + (R < 150 ? 28 : 0), q: Bend = { from, to: from + (R * deg * Math.PI) / 180, turn: deg, R, ask: "steer" }; let k = 0; for (; k < 4; k++) if ([() => 0, ...LINES.slice(0, 3)].some((l) => drive(q, k, l, from - 200))) break; row += NAME[k].padStart(7); } console.log(row); }
