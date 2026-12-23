// table.ts — runs the explosions' fluid simulation in node and writes its moments side by side as a picture (soot grey,
// heat red to yellow, dust brown), to judge the simulation before anything is drawn with it.
import { build, NR, NZ, NT, CASES } from "../../src/systems/blast/fluid.ts";
import { writeFileSync } from "node:fs";
const g = build(); let r = g.next(); while (!r.done) r = g.next(); const T = r.value;
console.log("ms", T.ms.map(Math.round).join(" "));
const show = [1, 4, 8, 12, 16, 20, 24, 28, 32, 36, 39], W = show.length * NR * 2 , H = NZ * CASES, px = Buffer.alloc(W * H * 3);
for (let c = 0; c < CASES; c++) { console.log("case", c, show.map((k) => { const e = (c * NT + k) * 8, q = T.reach; return `t${q[e + 7].toFixed(2)} r${q[e].toFixed(1)} z${q[e + 1].toFixed(1)}…${q[e + 2].toFixed(1)} L${q[e + 3].toFixed(2)}`; }).join(" | "));
  show.forEach((k, s) => { for (let y = 0; y < NZ; y++) for (let x = 0; x < NR * 2; x++) { const i = x < NR ? NR - 1 - x : x - NR, o = (((c * NT + k) * NZ + y) * NR + i) * 4, S = T.a[o] / 255, Q = T.a[o + 1] / 255, D = T.a[o + 2] / 255, at = ((H - 1 - ((CASES - 1 - c) * NZ + y)) * W + s * NR * 2 + x) * 3; px[at] = Math.min(255, 30 + S * 70 + Q * 400 + D * 130); px[at + 1] = Math.min(255, 30 + S * 70 + Q * Q * 300 + D * 90); px[at + 2] = Math.min(255, 40 + S * 70 + D * 40); } }); }
writeFileSync(process.argv[2] ?? ".cache/blast/table.ppm", Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), px]));
