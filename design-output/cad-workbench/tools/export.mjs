// export.mjs — build a model in Node and write its mesh file (what the game loads).
//
//   node tools/export.mjs drafta [--p=podX:10,gunLen:16] [--out=out] [--game]
//
// --game also writes ../engine/public/ships/ship.mesh.json: the ship the game flies.
//
// Prints build time, triangles, errors and each part's size, so a change can
// be checked without a browser.
import { writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadCAD } from "./occ-node.mjs";
import { build, defaults, exportJSON } from "../src/pipeline.js";

const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const file = args.find((a) => !a.startsWith("--")) ?? "drafta";
const { model } = await import(pathToFileURL(resolve("public/models", file + ".js")).href);
const values = defaults(model);
for (const kv of (opt.p ?? "").split(",").filter(Boolean)) { const [k, v] = kv.split(":"); values[k] = +v; }

const t0 = Date.now();
const R = await loadCAD();
console.log(`CAD ready in ${Date.now() - t0} ms`);
const b = build(R, model, values);
console.log(`built in ${b.ms} ms (model ${b.msModel}, mesh ${b.msMesh}); ${b.triangles} triangles; ${b.parts.length} parts`);
for (const e of b.errors) console.log("ERROR", e.part, e.error);
for (const p of b.parts) {
  const a = p.mesh.position, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], a[i + k]); mx[k] = Math.max(mx[k], a[i + k]); }
  console.log(`  ${p.id.padEnd(16)} ${String(p.mesh.index.length / 3).padStart(6)} tris  x ${mn[0].toFixed(1)}…${mx[0].toFixed(1)}  y ${mn[1].toFixed(1)}…${mx[1].toFixed(1)}  z ${mn[2].toFixed(1)}…${mx[2].toFixed(1)}  ${p.mesh.groups.map((g) => g.finish).join(",")}`);
}
const out = resolve(opt.out ?? "out");
await mkdir(out, { recursive: true });
const text = JSON.stringify(exportJSON(model, file, b, values));
await writeFile(resolve(out, `${file}.mesh.json`), text);
console.log(`wrote out/${file}.mesh.json (${(text.length / 1024).toFixed(0)} KB)`);
// --game: also the game's ship (no edge lines: the game does not draw them)
if ("game" in opt) {
  const j = exportJSON(model, file, b, values);
  for (const p of j.parts) delete p.edges;
  const dir = resolve("../engine/public/ships");
  await mkdir(dir, { recursive: true });
  const g = JSON.stringify(j);
  await writeFile(resolve(dir, "ship.mesh.json"), g);
  // the game checks this every few seconds and swaps the ship in when `at` changes
  await writeFile(resolve(dir, "index.json"), JSON.stringify({ file: "ship.mesh.json", model: file, name: model.name, at: j.at }, null, 2) + "\n");
  console.log(`wrote engine/public/ships/ship.mesh.json (${(g.length / 1024).toFixed(0)} KB): the game flies this`);
}
