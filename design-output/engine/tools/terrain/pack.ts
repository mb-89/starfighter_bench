// pack.ts — the last cuts (the base's plain, its flame trench, the bay under the gate's mountain) and then all of it into
// src/sim/mission/data.ts, packed (src/sim/mission/pack.ts).
import { readFileSync, writeFileSync } from "node:fs";
import { bay, beside, CELL, FLOOR, HALF, lane, launch, MOUNT, N, noise, ROOF, smooth, trench } from "../../src/sim/mission/shape.ts";
import { type Waters, waters } from "../../src/sim/mission/water.ts";
import { Coder, patches, surface } from "../../src/sim/mission/pack.ts";

const S = N + 1, b = readFileSync(".cache/water/wet.bin"), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), h = f.subarray(0, S * S), loose = f.subarray(S * S, 2 * S * S), X = (i: number) => i * CELL - HALF, text = (c: Coder) => Buffer.from(c.done()).toString("base64");
// the mountain over the gate, before its bay is cut: its upper side
const top = new Int32Array(ROOF.nx * ROOF.nz); for (let j = 0; j < ROOF.nz; j++) for (let i = 0; i < ROOF.nx; i++) top[j * ROOF.nx + i] = Math.round((h[((ROOF.z + j * CELL + HALF) / CELL) * S + (ROOF.x + i * CELL + HALF) / CELL] + 200) * 16);
for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
  const x = X(i), z = X(j), k = j * S + i;
  if (beside(x, z) === 0 || lane(x, z) === 0 && z > MOUNT.back) { h[k] = FLOOR; loose[k] = 0; }
  else if (bay(x, z)) { const side = Math.max(0, Math.abs(x) - 114 - 7 * noise(x / 25, z / 25)), y = FLOOR + (z < MOUNT.foot - 8 ? 0 : side * 0.75 + 2 * noise(x / 9, z / 9) * smooth(0, 12, side)); if (y < h[k]) { h[k] = y; loose[k] = side > 0 ? 5 : 0; } }
  h[k] -= trench(x, z) + (z > MOUNT.back && z < -600 ? launch(x, z) : 0);
}
const H = Int32Array.from(h, (v) => Math.round((v + 200) * 16)), c = new Coder(null); for (const _ of surface(c, H, S)); const ground = text(c);
const c1 = new Coder(null); for (const _ of surface(c1, top, ROOF.nx)); const roof = text(c1);
const M = N / 2 + 1, l = new Uint8Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) l[j * M + i] = Math.min(15, Math.round(loose[j * 2 * S + i * 2] * 2)); const c2 = new Coder(null); patches(c2, l, M); const scree = text(c2);
// the water: lakes too small to be seen are left out
const w = JSON.parse(readFileSync(".cache/water/wet.json", "utf8")) as { reaches: Waters["reaches"]; falls: Waters["falls"]; lakes: { level: number; cells: number[] }[] }, id = new Uint8Array(S * S), level: number[] = [];
for (const l of w.lakes) { if (l.cells.length < 20 || level.length > 253) continue; level.push(l.level); for (const k of l.cells) id[k] = level.length; }
const c3 = new Coder(null); waters(c3, { id, level, reaches: w.reaches, falls: w.falls }); const water = text(c3);
writeFileSync("src/sim/mission/data.ts", `// data.ts — written by tools/terrain (erode.ts, rivers.ts, pack.ts; how: docs/TRAINING.md): the worn ground, packed (pack.ts). Do not edit.\nexport const GROUND = "${ground}";\nexport const ROOFTOP = "${roof}";\nexport const SCREE = "${scree}";\nexport const WATERS = "${water}";\n`);
console.log("ground", ground.length, "roof", roof.length, "scree", scree.length, "water", water.length, "lakes", level.length);
