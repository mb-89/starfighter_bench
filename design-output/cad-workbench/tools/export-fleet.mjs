// export-fleet.mjs — build the enemy fleet and the carrier's kit in Node and write
// one compact file the game loads: ../engine/public/fleet/fleet.json.
//
//   node tools/export-fleet.mjs [name …]      only these (the others keep what the file has)
//
// Compact: positions are 16-bit (scaled to each part's box), no normals (the shader's flat
// shading computes them), no edge lines. What the game needs for worn edges is one byte per
// triangle: which of its three sides are real edges of the solid (a crease of > 20°, not a
// seam the mesher left inside a flat or round face).
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadCAD } from "./occ-node.mjs";
import { build, defaults, b64 } from "../src/pipeline.js";

const ALL = ["interceptor", "swarmer", "turret", "platform", "frigate", "wreck", "carrier", "reactor", "gunship", "cruiser", "pod", "hunter"];
const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith("--"));
const names = only.length ? only : ALL;
const out = resolve("../engine/public/fleet"), file = resolve(out, "fleet.json");
await mkdir(out, { recursive: true });
let fleet = { format: "starfighter/fleet", v: 1, models: {} };
try { fleet = JSON.parse(await readFile(file, "utf8")); } catch { /* first time */ }

function compact(mesh) {
  const { position: P, index: I, groups } = mesh, n = I.length / 3;
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i + k]); mx[k] = Math.max(mx[k], P[i + k]); }
  // weld by position to find each edge's two triangles, then compare their normals
  const key = (i) => `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`;
  const ids = new Map(), w = new Uint32Array(P.length / 3);
  for (let i = 0; i < w.length; i++) { const k = key(i); if (!ids.has(k)) ids.set(k, ids.size); w[i] = ids.get(k); }
  const N = new Float32Array(n * 3), edges = new Map();
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]].map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
    const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]);
    const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x) || 1;
    N.set(x.map((q) => q / l), t * 3);
    for (let e = 0; e < 3; e++) { const p = w[I[t * 3 + e]], q = w[I[t * 3 + ((e + 1) % 3)]], k = p < q ? `${p}_${q}` : `${q}_${p}`; if (!edges.has(k)) edges.set(k, []); edges.get(k).push(t); }
  }
  const flags = new Uint8Array(n);
  for (let t = 0; t < n; t++) for (let e = 0; e < 3; e++) {
    const p = w[I[t * 3 + e]], q = w[I[t * 3 + ((e + 1) % 3)]], k = p < q ? `${p}_${q}` : `${q}_${p}`;
    const others = edges.get(k).filter((x) => x !== t);
    const crease = !others.length || others.every((o) => N[o * 3] * N[t * 3] + N[o * 3 + 1] * N[t * 3 + 1] + N[o * 3 + 2] * N[t * 3 + 2] < 0.94);
    if (crease) flags[t] |= 1 << e;
  }
  const q = new Int16Array(P.length);
  for (let i = 0; i < P.length; i++) { const k = i % 3; q[i] = Math.round(((P[i] - mn[k]) / (mx[k] - mn[k] || 1)) * 65534 - 32767); }
  // one copy of each place: the game makes its own corners and normals from the triangles, so a box needs 8 points, not 24
  const seen = new Map(), J = new Uint32Array(I.length), Q = [];
  for (let i = 0; i < I.length; i++) { const a = I[i] * 3, k = `${q[a]},${q[a + 1]},${q[a + 2]}`; let j = seen.get(k); if (j === undefined) { j = Q.length / 3; seen.set(k, j); Q.push(q[a], q[a + 1], q[a + 2]); } J[i] = j; }
  const small = Q.length / 3 < 65536;
  return { min: mn.map((v) => +v.toFixed(4)), max: mx.map((v) => +v.toFixed(4)), pos: b64(new Int16Array(Q)), idx: b64(small ? new Uint16Array(J) : J), wide: !small, flags: b64(flags), groups };
}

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
