// break.mjs — cut a fleet model into closed pieces and write what the game needs to let it fall apart.
//
//   node tools/break.mjs interceptor [--out=../engine/public/fleet]   → wrecks/interceptor.json there
//
// The CAD solids themselves are cut (OpenCascade), so every piece is closed. Each cut is a ragged surface, not a flat plane.
// Behind it the hull is hollowed out, down to its skin, and frames, pipes and a hot line stand in the hole, some reaching over
// into the other half. Then every piece is meshed on its own and written in the fleet's format, each with its cuts, volume
// and middle. `tools/breaks/<name>.js` says where to cut and how the pieces fly.
//   --ways      write only how the pieces fly (the cuts stay as they are)
//   --pattern   cut by a random pattern instead (cells round scattered points), for comparison (→ engine/tools/breakup/data)
import { writeFile, mkdir } from "node:fs/promises";
import { loadCAD } from "./occ-node.mjs";
import { defaults, poseT } from "../src/pipeline.js";
import { compact } from "./compact.mjs";
import { outline, clip } from "./slice.mjs";
import { kit } from "../public/models/fleetlib.js";

const args = process.argv.slice(2), name = args.find((a) => !a.startsWith("--")) ?? "interceptor", pattern = args.includes("--pattern");
const outDir = pattern && !args.some((a) => a.startsWith("--out=")) ? "../engine/tools/breakup/data" : (args.find((a) => a.startsWith("--out=")) ?? "--out=../engine/public/fleet/wrecks").slice(6), T0 = Date.now();
const { model } = await import(`../public/models/${name}.js`), spec = (await import(`./breaks/${name}.js`).catch(() => import("./breaks/ships.js"))).default; // (the ships you fly share one)
if (args.includes("--ways")) { // only how the pieces fly has changed
  const { readFile } = await import("node:fs/promises"), f = `${outDir}/${name}.json`, j = JSON.parse(await readFile(f, "utf8")); Object.assign(j.models[name].notes, { ways: spec.ways, life: spec.life ?? 2.2 }); await writeFile(f, JSON.stringify(j)); console.log(`${f}: ways`); process.exit(0);
}
const R = await loadCAD(), K = kit(R), rnd = K.rng(spec.seed * 7919), COARSE = spec.unit ?? 1; // how coarse this ship is: 1 for a fighter's skin, struts and rags
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

const mesh = (s) => { const m = s.mesh({ tolerance: model.game?.tolerance ?? 0.05, angularTolerance: model.game?.angular ?? 20 }); return { P: m.vertices, I: m.triangles }; };
const solidOf = (shape, finish) => { const m = mesh(shape), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < m.P.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], m.P[i]); hi[k] = Math.max(hi[k], m.P[i]); } return { shape, finish, ...m, lo, hi }; };
/** Signed volume and first moments of a closed mesh. */
const bulk = ({ P, I }) => { let v = 0; const c = [0, 0, 0]; for (let t = 0; t < I.length; t += 3) { const [a, b, d] = [0, 1, 2].map((k) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]]), w = dot(a, cross(b, d)) / 6; v += w; for (let i = 0; i < 3; i++) c[i] += (w * (a[i] + b[i] + d[i])) / 4; } return { v, c }; };
/** Open edges of a mesh: 0 when it is closed. */
const gaps = ({ P, I }) => { const E = new Map(), k = (i) => [0, 1, 2].map((j) => Math.round(P[i * 3 + j] * 1000)).join(); for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = k(I[t + e]), b = k(I[t + ((e + 1) % 3)]); if (a === b) continue; const f = a < b ? a + "|" + b : b + "|" + a; E.set(f, (E.get(f) ?? 0) + (a < b ? 1 : -1)); } return [...E.values()].filter((v) => v !== 0).length; };

const vol = (s) => Math.abs(bulk(s).v);
/** The part of a closed mesh above (+1) or below (−1) a flat plane, closed again: for a solid the CAD kernel cannot cut. */
function half(s, n, d, up) {
  const m = up > 0 ? n.map((v) => -v) : n, D = up > 0 ? -d : d, tri = []; for (const i of s.I) for (let k = 0; k < 3; k++) tri.push(s.shape ? Math.round(s.P[i * 3 + k] * 1e4) / 1e4 : s.P[i * 3 + k]); /* faces of a CAD solid meet to within a hair: snapped together */ const t = clip(tri, m, D), P = t, I = Array.from({ length: t.length / 3 }, (_, i) => i), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; t.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  return { shape: null, finish: s.finish, P, I, lo, hi };
}
/** One solid in two, above and below. The kernel sometimes gives back nothing at all and no error: what comes out must weigh what went in. */
function split(s, c, tool, list) {
  const want = vol(s);
  if (s.shape) for (let k = 0; k < 4; k++) {
    try { const t = k === 0 ? tool : above({ ...c, facets: [] , flat: k === 3 }, boxOf(list)), a = solidOf(s.shape.clone().intersect(t.clone()), s.finish), b = solidOf(s.shape.clone().cut(t.clone()), s.finish); if (Math.abs(vol(a) + vol(b) - want) < 0.02 * want + 1e-4) { if (k) retried++; if (k === 3) c.facets.push([...c.n, c.at]); if (k === 1 || k === 2) c.facets.push(...t.facets); return [a, b]; } } catch { /* the next try */ }
  }
  meshed++; c.facets.push([...c.n, c.at]); const a = half(s, c.n, c.at, 1), b = half(s, c.n, c.at, -1); if (Math.abs(vol(a) + vol(b) - want) > 0.03 * want) console.log(`WARN  a part that is not closed: ${c.name}: ${s.finish}: ${want.toFixed(2)} became ${(vol(a) + vol(b)).toFixed(2)}`); return [a, b];
}
let retried = 0, meshed = 0;
const cuts = [], errors = [];
/** Everything above a ragged plane, as one solid. */
function above(c, box) {
  const u = unit(cross(c.n, Math.abs(c.n[0]) > 0.7 ? [0, 1, 0] : [1, 0, 0])), v = cross(c.n, u), pts = [], far = 60 * Math.max(1, COARSE);
  // the ragged line runs along the longer way through this region, so the break is seen as jagged
  const span = (w) => { let a = 1e9, b = -1e9; for (let i = 0; i < 8; i++) { const p = [0, 1, 2].map((k) => ((i >> k) & 1 ? box.hi[k] : box.lo[k])), q = dot(p, w); a = Math.min(a, q); b = Math.max(b, q); } return [a - 1, b + 1]; };
  const [U, V, S] = span(u)[1] - span(u)[0] > span(v)[1] - span(v)[0] ? [u, v, span(u)] : [v, u, span(v)];
  const o = c.n.map((x) => x * c.at); c.facets = []; let q = S[0], up = rnd() < 0.5 ? 1 : -1;
  pts.push([-far, up * 0.1]); while (q < S[1]) { pts.push([q, c.flat ? 0 : up * c.rag * (0.35 + rnd() * 0.65)]); up = -up; q += spec.step * (0.5 + rnd()); } pts.push([far, up * 0.1]);
  const at = ([a, b], w) => add(add(add(o, U, a), c.n, b), V, w);
  for (let i = 1; i < pts.length; i++) { const e = add(at(pts[i], 0), at(pts[i - 1], 0), -1), n = unit(cross(e, V)); c.facets.push([...n, dot(n, at(pts[i], 0))]); }
  const ring = [...pts, [far, far], [-far, far]]; const tool = K.solid([ring.map((p) => at(p, -far)), ring.map((p) => at(p, far))]); tool.facets = c.facets; return tool;
}
/** Is this point inside one of these closed solids? (How often a line from it goes through the skin.) */
const within = (list, p) => list.some(({ P, I, lo, hi }) => { if (p.some((v, k) => v < lo[k] || v > hi[k])) return false; const d = [0.5377, 0.7341, 0.4147]; let k = false; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [0, 1, 2].map((e) => [P[I[t + e] * 3], P[I[t + e] * 3 + 1], P[I[t + e] * 3 + 2]]), e1 = add(b, a, -1), e2 = add(c, a, -1), h = cross(d, e2), D = dot(e1, h); if (Math.abs(D) < 1e-12) continue; const s = add(p, a, -1), u = dot(s, h) / D; if (u < 0 || u > 1) continue; const q = cross(s, e1), v = dot(d, q) / D; if (v < 0 || u + v > 1) continue; if (dot(e2, q) / D > 0) k = !k; } return k; });
const boxOf = (list) => ({ lo: [0, 1, 2].map((k) => Math.min(...list.map((s) => s.lo[k]))), hi: [0, 1, 2].map((k) => Math.max(...list.map((s) => s.hi[k]))) });
const reach = (s, n) => { let a = 1e9, b = -1e9; for (let i = 0; i < s.P.length; i += 3) { const d = s.P[i] * n[0] + s.P[i + 1] * n[1] + s.P[i + 2] * n[2]; a = Math.min(a, d); b = Math.max(b, d); } return [a, b]; };

/** Hollow both sides out behind the cut, and put something in the hole. */
function insides(c, lo, hi, mid) {
  const u = unit(cross(c.n, Math.abs(c.n[0]) > 0.7 ? [0, 1, 0] : [1, 0, 0])), v = cross(c.n, u), o = c.n.map((x) => x * c.at), area = (q) => Math.abs(q.reduce((a, p, i) => { const r = q[(i + 1) % q.length]; return a + p[0] * r[1] - p[1] * r[0]; }, 0) / 2);
  // the largest outlines of the hull's own solids at the cut
  const loops = mid.filter((s) => s.finish === "paint").flatMap((s) => outline(s.P, s.I, c.n, c.at)).map((l) => l.map((p) => [dot(add(p, o, -1), u), dot(add(p, o, -1), v)])).filter((l) => area(l) > 2.5 * COARSE * COARSE).sort((a, b) => area(b) - area(a)).slice(0, 2);
  const got = { lo: [], hi: [] };
  for (const raw of loops) {
    const l = raw.filter((p, i) => { const a = raw[(i + raw.length - 1) % raw.length], b = raw[(i + 1) % raw.length]; return Math.hypot(p[0] - a[0], p[1] - a[1]) > 0.02 * COARSE && Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-3; });
    if (l.length < 3) continue;
    // moved inwards by the skin's thickness (each side in parallel; a side that turns round drops the hole)
    const ccw = l.reduce((a, p, i) => { const r = l[(i + 1) % l.length]; return a + p[0] * r[1] - p[1] * r[0]; }, 0) > 0 ? 1 : -1;
    const sides = l.map((p, i) => { const q = l[(i + 1) % l.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [(-(q[1] - p[1]) / L) * ccw, ((q[0] - p[0]) / L) * ccw]; return { m, d: p[0] * m[0] + p[1] * m[1] + spec.skin }; });
    const inn = sides.map((b, i) => { const a = sides[(i + sides.length - 1) % sides.length], D = a.m[0] * b.m[1] - a.m[1] * b.m[0]; return [(a.d * b.m[1] - b.d * a.m[1]) / D, (a.m[0] * b.d - b.m[0] * a.d) / D]; });
    const turned = inn.some((p, i) => { const q = inn[(i + 1) % inn.length], a = l[i], b = l[(i + 1) % l.length]; return (q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1]) <= 0; });
    if (turned) continue;
    const place = (p, h) => add(add(add(o, u, p[0]), v, p[1]), c.n, h), deep = Math.min(1.6 * COARSE, Math.sqrt(area(inn)) * 0.9);
    const prism = (q, a, b) => K.solid([q.map((p) => place(p, a)), q.map((p) => place(p, b))]);
    const hole = prism(inn, -deep, deep);
    const inside = (x, y) => { let k = false; for (let i = 0, j = inn.length - 1; i < inn.length; j = i++) { const a = inn[i], b = inn[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) k = !k; } return k; };
    for (const [side, list, sg] of [["lo", lo, -1], ["hi", hi, 1]]) {
      for (let i = 0; i < list.length; i++) { const s = list[i], r = reach(s, c.n); if (sg < 0 ? r[1] < c.at - deep : r[0] > c.at + deep) continue; if (!s.shape) continue; try { const q = solidOf(s.shape.clone().cut(hole.clone()), s.finish), was = vol(s), most = vol(solidOf(hole.clone(), s.finish)); if (vol(q) < was - most * 1.02 - 1e-3 || vol(q) > was * 1.01 + 1e-3) continue; if (q.I.length && vol(q) > 1e-6) list[i] = q; else if (was <= most * 1.02) list.splice(i--, 1); } catch (e) { errors.push(`${c.name}: hole: ${e.message ?? e}`); } }
      const X = inn.map((p) => p[0]), Y = inn.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
      const rods = Math.max(3, Math.min(5, Math.round((area(inn) / COARSE / COARSE) * 0.6)));
      for (let k = 0, tries = 0; k < rods && tries < 300; tries++) {
        const big = k === 0, w = (big ? 0.32 : 0.09 + rnd() * 0.1) * COARSE, h = big ? 0.22 * COARSE : w * (0.8 + rnd()), x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), q = [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]];
        if (!q.every((p) => inside(...p))) continue;
        const tip = big ? 0.15 * COARSE : rnd() * 0.95 * deep, a = -deep - 0.05; let b = tip; // from the floor of its own hole to beyond the break,
        while (b > -deep * 0.7 && !q.every((p) => within(mid, place(p, (sg < 0 ? 1 : -1) * (b + 0.05 * COARSE))))) b -= 0.15 * COARSE; // but never out into the open
        if (b <= -deep * 0.7) continue;
        got[side].push(solidOf(prism(q, sg < 0 ? a : -b, sg < 0 ? b : -a), k % 4 === 2 ? "live" : k % 2 ? "frame" : "duct")); k++;
      }
      // a rib across the hole, a hand's breadth behind the break
      const at0 = sg * deep * 0.55, wide = x1 - x0 > y1 - y0, m = wide ? (x0 + x1) / 2 : (y0 + y1) / 2, rib = wide ? [[m - 0.12 * COARSE, y0], [m + 0.12 * COARSE, y0], [m + 0.12 * COARSE, y1], [m - 0.12 * COARSE, y1]] : [[x0, m - 0.12 * COARSE], [x1, m - 0.12 * COARSE], [x1, m + 0.12 * COARSE], [x0, m + 0.12 * COARSE]];
      try { const s = solidOf(prism(rib, at0 - 0.1 * COARSE, at0 + 0.1 * COARSE).intersect(hole.clone()), "frame"); if (s.I.length) got[side].push(s); } catch (e) { errors.push(`${c.name}: rib: ${e.message ?? e}`); }
    }
  }
  lo.push(...got.lo); hi.push(...got.hi);
}

const pieces = {};
function divide(list, node, mine) {
  if (typeof node === "string") { pieces[node] = { list, mine }; return; }
  const l = Math.hypot(...node.n), c = { id: cuts.length, name: node.name, n: node.n.map((v) => v / l), at: node.at / l, flat: node.flat, rag: node.rag ?? spec.rag }; cuts.push(c);
  const lo = [], hi = [], mid = list.filter((s) => { const r = reach(s, c.n); return r[0] < c.at + c.rag && r[1] > c.at - c.rag; });
  const tool = above(c, mid.length ? boxOf(mid) : boxOf(list));
  for (const s of list) {
    if (!mid.includes(s)) { (reach(s, c.n)[0] > c.at ? hi : lo).push(s); continue; }
    const [a, b] = split(s, c, tool, mid); if (a.I.length) hi.push(a); if (b.I.length) lo.push(b);
  }
  if (!node.flat) insides(c, lo, hi, mid);
  divide(lo, node.lo, [...mine, c]); divide(hi, node.hi, [...mine, c]);
}

/** Every solid where it is in battle: a part's own motions, then its parent's. */
function standing() {
  const q = defaults(model), all = model.build(R, q).parts, by = new Map(all.map((p) => [p.id, p])), like = { glass: "dark", barrel: "metal", heat: model.game ? "heat" : "metal", ready: "hot", port: "hot", charge: "metal", shield: "metal" };
  for (const m of model.modes ?? []) if (m.id === "battle") for (const st of m.steps ?? [m.pose]) Object.assign(q, st); Object.assign(q, spec.pose ?? {});
  const put = (shape, p) => { let s = shape; for (let at = p; at; at = by.get(at.parent)) for (const m of at.motions ?? []) { const t = poseT(m, q); if (m.rotate) { const a = (m.rotate.from ?? 0) + ((m.rotate.to ?? 0) - (m.rotate.from ?? 0)) * t; if (Math.abs(a) > 1e-6) s = s.clone().rotate((a * 180) / Math.PI, m.rotate.pivot ?? [0, 0, 0], m.rotate.axis); } else if (m.move && t) s = s.clone().translate(...m.move.map((v) => v * t)); } return s; };
  return all.flatMap((p) => (p.pieces ?? p.make?.() ?? p.shapes ?? [p.shape]).map((q) => (q.shape ? q : { shape: q })).map((q) => { const f = q.finish ?? p.finish ?? "paint"; return solidOf(put(q.shape, p), model.palette && !["paint", "plate", "stripe", "metal", "dark", "glow", "hot"].includes(f) ? like[f] ?? f : f); }))
    .filter((q) => q.I.length && Math.hypot(...q.hi.map((v, k) => v - q.lo[k])) > (spec.least ?? 0)); // what is too small to be seen on a wreck is left out
}
const whole = standing(), before = whole.reduce((a, s) => a + s.I.length / 3, 0);
let spare = null;
if (!pattern) divide(whole, spec.cuts, []);
else { // cells round scattered points: each point's cell is what is nearer to it than to any other
  const seeds = [], n = 11; for (let i = 0; i < 4000 && seeds.length < n; i++) { const s = whole[Math.floor(rnd() * whole.length)], v = Math.floor((rnd() * s.P.length) / 3) * 3, p = [s.P[v], s.P[v + 1], s.P[v + 2]].map((x) => x + (rnd() - 0.5) * 3); if (seeds.every((q) => Math.hypot(...add(p, q, -1)) > 5.4)) seeds.push(p); }
  seeds.forEach((p, i) => { let list = whole; const mine = []; seeds.forEach((q, j) => { if (i === j || !list.length) return; const n = unit(add(q, p, -1)), c = { id: Math.min(i, j) * n.length * 100 + Math.max(i, j), n, at: dot(n, p.map((v, k) => (v + q[k]) / 2)), flat: true, rag: 0, name: "cell" }, box = boxOf(whole), far = above(c, box); list = list.flatMap((s) => { const r = reach(s, n); if (r[1] < c.at) return [s]; if (r[0] > c.at) return []; try { const a = solidOf(s.shape.clone().cut(far.clone()), s.finish); return a.I.length ? [a] : []; } catch (e) { errors.push(String(e)); return [s]; } }); mine.push(c); }); if (list.length) pieces[`cell${i}`] = { list, mine }; });
  spare = [{ id: "burst", label: "Blown apart", all: { then: { t: 0, from: [0, 0, 3], push: 8, spin: 2.2, into: "each" } } }];
}

const parts = [], info = []; let open = 0;
const S = spec.scale ?? model.game?.scale ?? 1;
for (const [id, { list, mine }] of Object.entries(pieces)) {
  const P = [], groups = new Map(), hot = new Map(); let vol = 0; const c = [0, 0, 0];
  for (const s of list) {
    const base = P.length / 3, b = bulk(s); open += gaps(s); vol += Math.abs(b.v); for (let k = 0; k < 3; k++) c[k] += b.c[k] * Math.sign(b.v); for (const v of s.P) P.push(v);
    for (let t = 0; t < s.I.length; t += 3) {
      const [a, d, e] = [0, 1, 2].map((k) => [s.P[s.I[t + k] * 3], s.P[s.I[t + k] * 3 + 1], s.P[s.I[t + k] * 3 + 2]]), n = cross(add(d, a, -1), add(e, a, -1)); if (Math.hypot(...n) < 1e-9) continue; const u = unit(n), m = a.map((v, k) => (v + d[k] + e[k]) / 3);
      const on = mine.find((q) => q.facets.some((f) => Math.abs(dot(f, u)) > 0.9995 && Math.abs(dot(f, m) - f[3]) < 2e-3)), fin = on ? "torn" : s.finish;
      if (on) hot.set(on.id, on); if (!groups.has(fin)) groups.set(fin, []); groups.get(fin).push(s.I[t] + base, s.I[t + 1] + base, s.I[t + 2] + base);
    }
  }
  const index = [], G = []; for (const [finish, I] of groups) { G.push({ start: index.length, count: I.length, finish }); for (const v of I) index.push(v); }
  const at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], onCut = (p) => mine.some((q) => q.facets.some((f) => Math.abs(dot(f, p) - f[3]) < 3e-3 && Math.abs(dot(q.n, p) - q.at) < q.rag + 0.01));
  const plain = (t, e) => { const a = at(index[t * 3 + e]), b = at(index[t * 3 + ((e + 1) % 3)]); return onCut(a) && onCut(b); };
  const mid = c.map((v) => v / vol);
  parts.push({ id, parent: null, ...compact({ position: P, index: Uint32Array.from(index), groups: G }, plain) });
  info.push({ id, mid: mid.map((v) => +v.toFixed(3)), mass: +vol.toFixed(2), cuts: [...hot.values()].map((q) => ({ id: q.id, n: q.n.map((v) => +v.toFixed(4)), at: +q.at.toFixed(3) })) });
  console.log(`${id.padEnd(8)} ${String(index.length / 3).padStart(5)} tris  volume ${vol.toFixed(1).padStart(6)}  middle ${mid.map((v) => v.toFixed(1)).join(", ")}  cuts ${info.at(-1).cuts.map((q) => q.id).join(",")}`);
}
const P0 = model.palette(defaults(model)), palette = { ...P0, torn: { h: 0.07, s: 0.08, l: 0.2 }, frame: { h: 0.12, s: 0.12, l: 0.34 }, duct: { h: 0.55, s: 0.1, l: 0.12 }, live: { h: 0.06, s: 0.75, l: 0.42 } };
const file = { format: "starfighter/fleet", v: 1, models: { [name]: { name: model.name, scale: S, wear: model.game?.wear ?? {}, palette, mounts: [], notes: { unit: COARSE, life: spec.life ?? 2.2, pieces: info, cuts: cuts.map((c) => c.name), ways: spare ?? spec.ways }, parts } } }, text = JSON.stringify(file);
await mkdir(outDir, { recursive: true }); const f = `${outDir}/${pattern ? "cells" : name}.json`; await writeFile(f, text);
const tris = info.reduce((a, p, i) => a + parts[i].groups.reduce((q, g) => q + g.count, 0) / 3, 0);
console.log(`${name}: ${before} triangles whole → ${tris} in ${parts.length} pieces, ${(text.length / 1024).toFixed(0)} KB, open edges ${open}, ${retried} cuts tried again, ${meshed} made on the triangles, ${Date.now() - T0} ms`); for (const e of new Set(errors)) console.log("ERROR", e);
console.log(f);
if (errors.length) process.exitCode = 1;
