// check.ts — the wreck's motion without a picture: the middle of all pieces keeps the ship's way, no piece jumps when a
// body comes apart, the same age gives the same place; how long a frame's sums take; and what cutting the mesh in flight
// would cost instead (one plane through the whole ship, outlines closed with triangles). npm run test:breakup runs it.
import { readFileSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { piece, plan, pose, lasts, type Notes, type V3, type Q4 } from "../../src/systems/wreck/motion.ts";
let bad = 0; const say = (ok: boolean, t: string) => { if (!ok) bad++; console.log(ok ? "ok  " : "BAD ", t); };
for (const name of ["interceptor", "swarmer", "gunship", "frigate", "cruiser", "platform", "turret", "draftc", "heron", "bulwark2"]) {
const f = JSON.parse(readFileSync(`public/fleet/wrecks/${name}.json`, "utf8")).models[name] ?? Object.values(JSON.parse(readFileSync(`public/fleet/wrecks/${name}.json`, "utf8")).models)[0], N = f.notes as Notes, S = f.scale as number, X: V3 = [0, 0, 0], Q: Q4 = [0, 0, 0, 1];
console.log(name);
const at = (p: ReturnType<typeof plan>, i: number, t: number, c: V3): V3 => { pose(p, i, t, X, Q); const [x, y, z, w] = Q, [a, b, d] = c.map((v) => v * S), u = [2 * (y * d - z * b), 2 * (z * a - x * d), 2 * (x * b - y * a)]; return [a + w * u[0] + y * u[2] - z * u[1] + X[0], b + w * u[1] + z * u[0] - x * u[2] + X[1], d + w * u[2] + x * u[1] - y * u[0] + X[2]]; };
let off = 0, jump = 0, long = 0, short = 99, far = 0; const v: V3 = [12, -3, -80], M = N.pieces.reduce((a, p) => a + p.mass, 0);
for (const way of N.ways) for (let seed = 1; seed <= 40; seed++) {
  const p = plan(N, way, seed, S, v, [0.3, 0.1, 1.2]), mid = (t: number) => N.pieces.reduce((a, q, i) => { const x = at(p, i, t, q.mid); return a.map((k, j) => k + (x[j] * q.mass) / M) as V3; }, [0, 0, 0] as V3), m0 = mid(0);
  for (const t of [0.5, 1.7, 3, 6]) { const m = mid(t); off = Math.max(off, Math.hypot(...m.map((k, j) => k - m0[j] - v[j] * t))); }
  for (const b of p.breaks) if (b.t > 0) N.pieces.forEach((q, i) => { const a = at(p, i, b.t - 1e-5, q.mid), c = at(p, i, b.t + 1e-5, q.mid); jump = Math.max(jump, Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2])); });
  N.pieces.forEach((q, i) => { const a = at(p, i, 1, q.mid); far = Math.max(far, Math.hypot(...a.map((k, j) => k - m0[j] - v[j]))); });
  long = Math.max(long, lasts(p)); short = Math.min(short, Math.min(...p.ends));
}
const bolted = JSON.stringify(N.ways).includes("hold"); let slip = 0, lean = 0; for (const way of N.ways) for (let seed = 1; seed <= 20; seed++) { const p = plan(N, way, seed, S, v, [0.3, 0.1, 1.2]); for (const b of p.breaks) lean = Math.max(lean, Math.hypot(...[0, 1, 2].map((k) => b.out.reduce((a, o) => a + o.dir[k] * o.speed * o.share, 0))));
  N.pieces.forEach((q, i) => { const t = 0.61, h = 1e-4, a = piece(p, i, t), m = at(p, i, t, q.mid), c = at(p, i, t + h, q.mid); slip = Math.max(slip, Math.hypot(...a.at.map((k, j) => k - m[j])), Math.hypot(...a.v.map((k, j) => k - (c[j] - m[j]) / h)) * 0.01); }); }
say(slip < 1e-3 && (lean < 1e-6 || bolted), `what is told to an explosion agrees with what is drawn: ${slip.toExponential(1)}; the pushes add up to nothing: ${lean.toExponential(1)}`);
{ const b = plan(N, N.ways[2], 1, S).breaks[0]; console.log(`     blown apart: size ${b.size.toFixed(1)} m, energy ${b.energy.toFixed(0)}, pieces gain ${Math.min(...b.out.map((o) => o.speed)).toFixed(0)} to ${Math.max(...b.out.map((o) => o.speed)).toFixed(0)} m/s`); }
if (!bolted) say(off < 1e-3, `middle of all pieces stays on the ship's way: ${off.toExponential(1)} m off at most`); say(jump < 0.02, `no piece jumps when a body breaks: ${jump.toExponential(1)} m`);
console.log(`     pieces last ${short.toFixed(1)} to ${long.toFixed(1)} s; after one second the farthest is ${far.toFixed(1)} m from the middle`);
const many = Array.from({ length: 20 }, (_, i) => plan(N, N.ways[i % 3], i, S)); let t0 = performance.now(), n = 0; for (; performance.now() - t0 < 200; n++) for (const p of many) for (let i = 0; i < N.pieces.length; i++) pose(p, i, 1 + (n % 100) / 50, X, Q); console.log(`     20 wrecks, all pieces placed: ${((performance.now() - t0) / n * 1000).toFixed(0)} µs a picture`);
t0 = performance.now(); for (n = 0; performance.now() - t0 < 300; n++) plan(N, N.ways[n % 3], n, S); console.log(`     working out one new wreck: ${((performance.now() - t0) / n * 1000).toFixed(0)} µs`);
}
// cutting in flight: the game's own small mesh, one plane, both sides closed
const g = JSON.parse(readFileSync("public/fleet/fleet.json", "utf8")).models.interceptor.parts[0], buf = (b: string) => { const u = Buffer.from(b, "base64"); return u.buffer.slice(u.byteOffset, u.byteOffset + u.length); }, q = new Int16Array(buf(g.pos)), I = new Uint16Array(buf(g.idx)), P = Float32Array.from(q, (k, i) => g.min[i % 3] + ((k + 32767) / 65534) * (g.max[i % 3] - g.min[i % 3]));
const cut = (d: number) => { // z = d
  const side: number[][] = [[], []], next = new Map<string, number[]>(), key = (a: number[]) => a.map((k) => Math.round(k * 2000)).join(); let loose = 0;
  for (let t = 0; t < I.length; t += 3) { const T = [0, 1, 2].map((k) => { const i = I[t + k] * 3; return [P[i], P[i + 1], P[i + 2]]; }), up = T.map((p) => p[2] > d + 1e-6); if (up[0] === up[1] && up[1] === up[2]) { side[+up[0]].push(...T.flat()); continue; }
    const poly: number[][][] = [[], []], c: { up: boolean; p: number[] }[] = []; for (let e = 0; e < 3; e++) { const a = T[e], b = T[(e + 1) % 3]; poly[+up[e]].push(a); if (up[e] !== up[(e + 1) % 3]) { const k = (d - a[2]) / (b[2] - a[2]), p = a.map((x, j) => x + (b[j] - x) * k); poly[0].push(p); poly[1].push(p); c.push({ up: up[(e + 1) % 3], p }); } } for (const s of [0, 1]) for (let i = 2; i < poly[s].length; i++) side[s].push(...poly[s][0], ...poly[s][i - 1], ...poly[s][i]); const [x, y] = c[0].up ? c : [c[1], c[0]]; next.set(key(x.p), y.p); }
  while (next.size) { const first = next.keys().next().value!, l: number[][] = []; let k = first; while (next.has(k)) { const p = next.get(k)!; next.delete(k); l.push(p); k = key(p); } if (k !== first) { loose++; continue; } for (const t of ShapeUtils.triangulateShape(l.map((p) => new Vector2(p[0], p[1])), [])) for (const s of side) for (const i of t) s.push(...l[i]); }
  return { tris: (side[0].length + side[1].length) / 9, loose }; };
let t0 = performance.now(); let c = cut(1.2); const cold = performance.now() - t0, a: number[] = []; for (let i = 0; i < 60; i++) { t0 = performance.now(); c = cut(-6 + i * 0.2); a.push(performance.now() - t0); } a.sort((x, y) => x - y);
console.log(`     cutting the mesh in flight, one plane: ${cold.toFixed(1)} ms the first time, ${a[30].toFixed(1)} ms after (${(a[30] * 20 * 10).toFixed(0)} ms for 20 ships and 10 cuts each); ${c.loose} outlines that do not close; no ragged edge, no insides`);
process.exit(bad ? 1 : 0);
