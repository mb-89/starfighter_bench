// export-fleet.mjs — build the enemy fleet and the carrier's kit in Node and write
// one compact file the game loads: ../engine/public/fleet/fleet.json.
//
//   node tools/export-fleet.mjs [name …]      only these (the others keep what the file has)
//   Name the ones you changed: some older models (turret, frigate, wreck …) come out coarser today than they lie in the file.
//
// Compact: positions are 16-bit (scaled to each part's box), no normals (the shader's flat
// shading computes them), no edge lines. What the game needs for worn edges is one byte per
// triangle: which of its three sides are real edges of the solid (a crease of > 20°, not a
// seam the mesher left inside a flat or round face).
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadCAD } from "./occ-node.mjs";
import { build, defaults } from "../src/pipeline.js";
import { compact } from "./compact.mjs";

const ALL = ["interceptor", "swarmer", "turret", "platform", "frigate", "wreck", "carrier", "reactor", "gunship", "cruiser", "pod", "hunter", "vital", "wasp", "saucer", "dock"];
const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith("--"));
const names = only.length ? only : ALL;
const out = resolve("../engine/public/fleet"), file = resolve(out, "fleet.json");
await mkdir(out, { recursive: true });
let fleet = { format: "starfighter/fleet", v: 1, models: {} };
try { fleet = JSON.parse(await readFile(file, "utf8")); } catch { /* first time */ }

const R = await loadCAD();
for (const name of names) {
  const url = pathToFileURL(resolve("public/models", name + ".js")).href;
  let model;
  try { ({ model } = await import(url)); } catch (e) { console.log(`${name}: ${e.message}`); if (only.length) process.exit(1); continue; }
  const values = defaults(model);
  const extra = model.build(R, values); // mounts and other notes for the game
  const b = build(R, model, values, { tolerance: model.game?.tolerance ?? 0.05, angularTolerance: model.game?.angular ?? 20 });
  for (const e of b.errors) console.log("ERROR", name, e.part, e.error);
  fleet.models[name] = {
    name: model.name, scale: model.game?.scale ?? 1, wear: model.game?.wear ?? {}, palette: model.palette(values), mounts: extra.mounts ?? [], notes: extra.notes ?? {},
    parts: b.parts.map((p) => ({ id: p.id, parent: p.parent ?? null, ...compact(p.mesh) })),
  };
  const size = b.parts.reduce((a, p) => { const m = p.mesh.position; for (let i = 0; i < m.length; i++) { a[0][i % 3] = Math.min(a[0][i % 3], m[i]); a[1][i % 3] = Math.max(a[1][i % 3], m[i]); } return a; }, [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]);
  console.log(`${name.padEnd(12)} ${String(b.triangles).padStart(6)} tris  ${b.ms} ms  ${size[1].map((v, i) => (v - size[0][i]).toFixed(0)).join(" × ")} m  ${b.parts.map((p) => p.id).join(",")}`);
}
const text = JSON.stringify(fleet);
await writeFile(file, text);
console.log(`wrote engine/public/fleet/fleet.json (${(text.length / 1024).toFixed(0)} KB)`);
