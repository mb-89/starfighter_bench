// check-carrier.mjs — is the way through the carrier clear? Reads what the game loads
// (engine/public/fleet/fleet.json), so run export-fleet.mjs carrier first.
//
//   node tools/check-carrier.mjs [--list]      exit code 1 if anything stands in the way
//
// 1. The route (carrier.js ROUTE) is cut into slices 2 m long. In each slice the clear section is a
//    solid block of space; every triangle of every part is clipped against it. Clipping is exact, so
//    nothing thin slips between two samples. The hull and all the rooms are tested along the whole
//    route, repeated modules where the level lays them.
// 2. No face of the hull or the drives runs through a room (the boxes in ROOMS, the chamber).
// 3. The budgets.
import { readFile } from "node:fs/promises";
import { ROUTE, ROOMS, CHAMBER, KEEL } from "../public/models/carrier.js";

const file = new URL("../../engine/public/fleet/fleet.json", import.meta.url);
const fleet = JSON.parse(await readFile(file, "utf8")), M = fleet.models.carrier;
if (!M) { console.log("no carrier in fleet.json: node tools/export-fleet.mjs carrier"); process.exit(1); }
const buf = (s) => { const b = Buffer.from(s, "base64"); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
/** A part's triangles as [[x,y,z] × 3], with their finish. */
const cache = new Map();
function tris(m, id) {
  const key = m + "/" + id; if (cache.has(key)) return cache.get(key);
  const p = fleet.models[m].parts.find((q) => q.id === id); if (!p) throw new Error("no part " + key);
  const P = new Int16Array(buf(p.pos)), I = p.wide ? new Uint32Array(buf(p.idx)) : new Uint16Array(buf(p.idx)), out = [];
  const at = (v) => [0, 1, 2].map((k) => p.min[k] + ((P[v * 3 + k] + 32767) / 65534) * (p.max[k] - p.min[k]));
  for (const g of p.groups) for (let i = g.start; i < g.start + g.count; i += 3) out.push({ t: [at(I[i]), at(I[i + 1]), at(I[i + 2])], f: g.finish });
  cache.set(key, out); return out;
}
/** Place: turn by yaw about y, mirror x first, then move. */
const place = (list, at, yaw, mirror) => { const c = Math.cos(yaw), s = Math.sin(yaw); return list.map(({ t, f }) => ({ f, t: t.map(([x, y, z]) => { if (mirror) x = -x; return [x * c + z * s + at[0], y + at[1], -x * s + z * c + at[2]]; }) })); };

// ── the ship, put together ──
const L = Math.PI / 2, all = [];
const add = (id, at = [0, 0, 0], yaw = 0, mirror = false, m = "carrier") => all.push({ id, tris: place(tris(m, id), at, yaw, mirror) });
for (const id of ["hull", "drives", "hangar", "gate", "exitbay"]) add(id); // the plug is the door you break through
add("bend", ROUTE.bend1.from, 0); add("bend", ROUTE.bend2.from, L, true);
const HALL = [-430, -1150], K = KEEL; // the hall: six modules between its two end walls, corridor before and after
add("cargoEnd", [HALL[0] + 10, 0, K], L); add("cargoEnd", [HALL[1], 0, K], L);
for (let i = 0; i < 6; i++) add(i % 2 ? "cargoB" : "cargoA", [HALL[0] - i * 120, 0, K], L);
for (let i = 0; i < 18; i++) add(i % 2 ? "engineB" : "engineA", [-2580 - (i + 0.5) * (1120 / 18), 0, K], L);
add("bridge", [-700, 0, K], L);
for (const i of [9, 27]) { const a = (i / 36) * 2 * Math.PI, q = ROUTE.reactor; add("gate", [q.at[0] - Math.sin(a) * q.r, 0, K - Math.cos(a) * q.r], a, false, "reactor"); all[all.length - 1].id = "reactor gate"; }

// ── the clear section along the route: where, which way, half width, up, down, cut corners ──
const BAY = { w: 130, up: 62, down: 52, c: 0 }, COR = { w: 61, up: 37, down: 37, c: 17 }, HALLS = { w: 100, up: 75, down: 45, c: 0 }, GATE = { w: 30, up: 30, down: 30, c: 17.574 };
const steps = [], DS = 2;
const line = (a, b, sec, name) => { const d = [b[0] - a[0], b[2] - a[2]], len = Math.hypot(...d), n = Math.round(len / DS), dir = d.map((v) => v / len); for (let i = 0; i < n; i++) { const s = ((i + 0.5) / n) * len; steps.push({ x: a[0] + dir[0] * s, z: a[2] + dir[1] * s, dir, sec, name, half: len / n / 2 }); } };
const arc = (b, sec, name) => { const n = Math.round((b.r * Math.PI) / 2 / DS), dx = b.from[0] - b.about[0], dz = b.from[2] - b.about[2], sg = b.turn === "left" ? -1 : 1; // left = counter-clockwise seen from above
  for (let i = 0; i < n; i++) { const a = sg * ((i + 0.5) / n) * (Math.PI / 2), c = Math.cos(a), s = Math.sin(a), x = dx * c - dz * s, z = dx * s + dz * c; steps.push({ x: b.about[0] + x, z: b.about[2] + z, dir: sg > 0 ? [-z / b.r, x / b.r] : [z / b.r, -x / b.r], sec, name, half: DS / 2 }); }
  const e = steps[steps.length - 1]; if (Math.hypot(e.x - b.to[0], e.z - b.to[2]) > 3) throw new Error("the bend does not end where it should"); };
line([0, 0, 20], [0, 0, -660], BAY, "hangar");
line(ROUTE.gate, ROUTE.gateRear, GATE, "gate");
arc(ROUTE.bend1, COR, "first bend");
line(ROUTE.hall.from, [HALL[0], 0, K], COR, "corridor to the hall");
line([HALL[0], 0, K], [HALL[1], 0, K], HALLS, "cargo hall");
line([HALL[1], 0, K], [-1260, 0, K], COR, "corridor to the reactor");
line(ROUTE.engines.from, ROUTE.engines.to, COR, "machinery corridor");
arc(ROUTE.bend2, COR, "second bend");
line([-4000, 0, -1310], [-4000, 0, -2020], BAY, "exit bay");
/** The half planes of a slice, as [a, b, c, d]: inside where a·s + b·u + c·y ≤ d. s along, u to the right. */
const planes = ({ w, up, down, c }, half) => { const q = [[1, 0, 0, half], [-1, 0, 0, half], [0, 1, 0, w], [0, -1, 0, w], [0, 0, 1, up], [0, 0, -1, down]]; if (c) for (const i of [1, -1]) { q.push([0, i, 1, w + up - c], [0, i, -1, w + down - c]); } return q; };
const clip = (poly, [a, b, c, d]) => { const out = [], f = (p) => a * p[0] + b * p[1] + c * p[2] - d; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q); if (fp <= 0) out.push(p); if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) { const t = fp / (fp - fq); out.push(p.map((v, k) => v + (q[k] - v) * t)); } } return out; };
const EPS = 0.05; // 16-bit positions: the hull's grid is 0.1 m
let bad = 0, reactor = 1e9; const hits = new Map();
const hit = (k, f, p) => { bad++; const e = hits.get(k) ?? { n: 0, f: new Set(), at: p }; e.n++; e.f.add(f); hits.set(k, e); };
// triangles in a coarse grid over (x, z), so that a slice only looks at what is near
const CELL = 100, grid = new Map();
for (const part of all) for (const T of part.tris) { const xs = T.t.map((p) => p[0]), zs = T.t.map((p) => p[2]), ys = T.t.map((p) => p[1]); if (Math.min(...ys) > 75 || Math.max(...ys) < -52) continue; const e = { part: part.id, ...T };
  for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) for (let j = Math.floor(Math.min(...zs) / CELL); j <= Math.floor(Math.max(...zs) / CELL); j++) { const k = i + "," + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(e); } }
for (const S of steps) {
  const pl = planes(S.sec, S.half).map(([a, b, c, d]) => [a, b, c, d - EPS]), R = S.sec.w + 2, seen = new Set();
  for (let i = Math.floor((S.x - R) / CELL); i <= Math.floor((S.x + R) / CELL); i++) for (let j = Math.floor((S.z - R) / CELL); j <= Math.floor((S.z + R) / CELL); j++) for (const e of grid.get(i + "," + j) ?? []) {
    if (seen.has(e)) continue; seen.add(e);
    let q = e.t.map(([x, y, z]) => { const dx = x - S.x, dz = z - S.z; return [dx * S.dir[0] + dz * S.dir[1], -dx * S.dir[1] + dz * S.dir[0], y]; });
    for (const p of pl) { q = clip(q, p); if (!q.length) break; }
    if (q.length && e.part === "reactor gate") { reactor = Math.min(reactor, ...q.map((v) => Math.abs(v[1]))); continue; } // the chamber is a model of its own and stays as it is: only say what it leaves free
    if (q.length) hit(`${S.name}: ${e.part}`, e.f, [S.x, q[0][2], S.z].map((v) => +v.toFixed(1)).concat(`u=${q[0][1].toFixed(1)}`));
  }
}
console.log(`route: ${steps.length} slices, ${all.reduce((a, p) => a + p.tris.length, 0)} triangles`);
// ── the hull keeps out of the rooms ──
for (const id of ["hull", "drives"]) for (const { t, f } of tris("carrier", id)) {
  ROOMS.forEach((r, i) => { const mouth = r[5] > -44 || r[4] < -1956, o = mouth ? 4.5 : 0.3; let q = t; for (const p of [[1, 0, 0, r[1] - o], [-1, 0, 0, -r[0] - o], [0, 1, 0, r[3] - o], [0, -1, 0, -r[2] - o], [0, 0, 1, r[5] - 0.3], [0, 0, -1, -r[4] - 0.3]]) { q = clip(q, p); if (!q.length) return; } hit(`room ${i}: ${id}`, f, q[0].map((v) => +v.toFixed(1))); });
  { const n = 36, C = CHAMBER, k = (C.r - C.r1) / (C.top - C.h), L = Math.hypot(1, k), round = Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [Math.cos(a), Math.sin(a), Math.cos(a) * C.at[0] + Math.sin(a) * C.at[2]]; }); // a drum, and a cone over and under it
    let q = t; for (const p of [[0, 1, 0, C.top - 1], [0, -1, 0, C.top - 1], ...round.flatMap(([c, z, m]) => [[c, 0, z, (C.r - 3) * Math.cos(Math.PI / n) + m], ...[1, -1].map((v) => [c / L, (v * k) / L, z / L, ((C.r - 3) * Math.cos(Math.PI / n) + k * C.h + m) / L])])]) { q = clip(q, p); if (!q.length) break; } if (q.length) hit(`chamber: ${id}`, f, q[0].map((v) => +v.toFixed(1))); }
}
for (const [k, e] of hits) console.log(`  IN THE WAY  ${k}  ${e.n}×  ${[...e.f].join("/")}  at ${e.at.join(", ")}`);
// what the corridor pieces copied from dread.js leave free (they are narrower than the clear section and stay as they are)
for (const id of ["ribA", "ribB"]) { let w = 1e9, h = 1e9; for (const { t } of tris("carrier", id)) { const a = [[0, 1, 0, 20], [0, -1, 0, 20]].reduce(clip, t), b = [[1, 0, 0, 30], [-1, 0, 0, 30]].reduce(clip, t); for (const p of a) w = Math.min(w, Math.abs(p[0])); for (const p of b) h = Math.min(h, Math.abs(p[1])); } console.log(`${id}: free ±${w.toFixed(1)} wide, ±${h.toFixed(1)} high`); }
if (reactor < 1e9) console.log(`reactor's own gate (unchanged): free ±${reactor.toFixed(1)} wide where the corridor has ±${COR.w}`);
// ── budgets ──
const MAX = { hull: 18500, hangar: 7000, exitbay: 7000, bend: 1500, cargoA: 1500, cargoB: 1500, cargoEnd: 1500, engineA: 1500, engineB: 1500, bridge: 1500, container: 1500 };
let sum = 0; for (const p of M.parts) { const n = p.groups.reduce((a, g) => a + g.count / 3, 0); sum += n; const over = n > (MAX[p.id] ?? 1e9); if (over) bad++; if (over || process.argv.includes("--list")) console.log(`${over ? "  OVER " : "  "}${p.id.padEnd(10)} ${String(n).padStart(6)} tris${MAX[p.id] ? ` of ${MAX[p.id]}` : ""}  ${p.max.map((v, i) => (v - p.min[i]).toFixed(0)).join(" × ")} m`); }
const mb = JSON.stringify(M).length / 1e6; if (mb > 1.2) bad++;
console.log(`${sum} triangles, ${mb.toFixed(2)} MB in fleet.json${mb > 1.2 ? "  OVER 1.2" : ""}`);
console.log(bad ? `FAILED (${bad})` : "clear"); process.exit(bad ? 1 : 0);
