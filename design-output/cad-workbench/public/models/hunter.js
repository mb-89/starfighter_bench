// hunter.js — the pursuit ship: made to be taken apart in flight. You meet it asleep in the carrier's
// entry hangar; at the end it comes after you, nose on, from 450 m to 40 m.
//
// What it is, front to back:
//   the head   the fleet's fork, laid open and shut: an upper and a lower jaw with a throat between
//              them. Eight plates close it: four make a beak, two brows, two cheeks. Under them it is
//              all machinery, and through the open throat you look straight at the spine.
//   the spine  the one thing that joins head and body: a shaft, four struts, a ring of coolant cells
//   the body   a yoke that carries the arms, a waist the folded launchers lie against, two drives
//              one over the other
//
// Frame: nose −z, x right, y up, metres, origin in the middle. L = −x, the ship's own left (seen from
// ahead that is on the right). Everything is in this frame except armL and armR: these are in their
// hinge's frame, drawn as they are when spread. notes.arms says where the hinge is and how to fold.
import { FLEET, kit } from "./fleetlib.js";

const U = 0.85;                         // head, neck and body are drawn in units of 0.85 m; arms, pods and clamp in metres
const HINGE = [11.9, 1.7, 12.75], FOLD = 1.9; // rad about y: +FOLD folds armL, −FOLD armR
// the pods of the right side, model frame, arms spread: middle, width, height, columns and rows of tubes
const PODS = [{ at: [25.2, 15.2, 0], w: 9.2, h: 8.6, nx: 3, ny: 3 }, { at: [38.2, 0.4, 0], w: 8, h: 11, nx: 3, ny: 4 }, { at: [24.0, -14.4, 0], w: 9.2, h: 8.6, nx: 3, ny: 3 }];
const POD_FRONT = -5.6, POD_BACK = 5; // along z, from its middle
const NODE = [[6.3, 0.1, -30, 2.7], [11.4, 9.2, -16.4, 2.5]]; // right side: x, y, z, r
const DOCK = { at: [-76, 2, -336], yaw: Math.PI + 0.4, runway: [-116, 94] }; // runway: the crane's beam along that wall, x and underside

// vectors
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], X3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a), unit = (a) => mul(a, 1 / (len(a) || 1)), mix = (a, b, t) => add(mul(a, 1 - t), b, t);

// The armour of the right side: the outline of the outer face, in order, and the peak its facets run to.
const ARMOUR = {
  beakUp: { th: 1.3, pts: [[0.55, 1.2, -47.4], [2.0, -0.5, -46.0], [10.4, 1.3, -31.4], [10.9, 3.8, -28.8], [7.9, 7.3, -30.2], [0.55, 6.7, -36.6]], peak: [4.7, 3.9, -40.4] },
  beakLow: { th: 1.2, pts: [[0.55, -3.0, -42.6], [1.9, -1.8, -43.6], [10.0, -0.1, -31.0], [9.7, -4.6, -28.4], [5.6, -9.4, -28.6], [0.55, -8.0, -35.2]], peak: [4.4, -4.9, -37.6] },
  brow: { th: 1.4, pts: [[0.55, 7.5, -41.0], [6.6, 10.0, -34.0], [14.4, 14.6, -22.5], [16.2, 15.4, -5.5], [8.8, 14.6, -5.0], [0.55, 11.6, -10.5]], peak: [6.0, 13.2, -23.5] },
  cheek: { th: 1.4, pts: [[9.2, 8.4, -27.2], [11.8, 3.9, -29.0], [10.7, -5.0, -27.6], [7.8, -9.4, -24.5], [11.8, -14.2, -10.0], [13.8, -8.6, 2.2], [15.4, 2.6, 2.8], [15.9, 12.6, -5.0], [14.7, 11.6, -21.4]], peak: [16.6, -0.8, -14.0] },
};
const middle = (a) => { const c = a.pts.reduce((s, p) => add(s, p), [0, 0, 0]); return mix(mul(c, 1 / a.pts.length), a.peak, 0.5); };
const newell = (pts) => unit(pts.reduce((n, p, i) => add(n, X3(p, pts[(i + 1) % pts.length])), [0, 0, 0]));
const outward = (a) => { const n = newell(a.pts), c = middle(a); return dot(n, [c[0], c[1], -6]) < 0 ? mul(n, -1) : n; };

export const model = {
  name: "Fleet: hunter", units: "m",
  game: { scale: 1, tolerance: 0.12, angular: 30, wear: { panel: 3.4, windows: 0, edge: 0.2, grime: 0.6, relief: 0.55 } },
  params: [{ id: "horn", label: "Horns: length", group: "Head", min: 4, max: 16, step: 0.5, def: 10, unit: "m" }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, sidePlate, topPlate, chamfer, mx, ngon, along, greeble, rng, moved } = K;
    const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nX = [-1, 0, 0], nZ = [0, 0, -1];

    // ── solids from points: all faces flat, few triangles ──
    // Rings of equally many 3D points; the ends closed by a face, or by facets to a point. `open`: without the first
    // end, for what stands on something else: nobody sees that face.
    const skin = (rings, c0, c1, open = false) => {
      const m = rings[0].length, f = [], flat = (q) => { const n = newell(q); return q.every((v) => Math.abs(dot(n, sub(v, q[0]))) < 1e-7); };
      const face = (...q) => { q = q.filter((v, i) => len(sub(v, q[(i + 1) % q.length])) > 1e-4); if (q.length < 3) return; if (q.length > 3 && flat(q)) f.push(q); else for (let i = 2; i < q.length; i++) if (len(X3(sub(q[i - 1], q[0]), sub(q[i], q[0]))) > 1e-5) f.push([q[0], q[i - 1], q[i]]); };
      const end = (r, c) => { if (c) for (let i = 0; i < m; i++) face(c, r[i], r[(i + 1) % m]); else face(...r); };
      end([...rings[0]].reverse(), c0); const first = f.length; end(rings[rings.length - 1], c1);
      for (let k = 1; k < rings.length; k++) for (let i = 0; i < m; i++) { const j = (i + 1) % m; face(rings[k - 1][i], rings[k - 1][j], rings[k][j], rings[k][i]); }
      if (!open) return R.makeSolid(f.map((q) => R.makePolygon(q)));
      let vol = 0; for (const q of f) for (let i = 2; i < q.length; i++) vol += dot(sub(q[0], rings[0][0]), X3(sub(q[i - 1], rings[0][0]), sub(q[i], rings[0][0])));
      return R.makeCompound(f.slice(first).map((q) => R.makePolygon(vol < 0 ? [...q].reverse() : q)));
    };
    const frame = (d, up = Y) => { const w = unit(d); let u = X3(up, w); if (len(u) < 0.05) u = X3(X, w); u = unit(u); return [u, X3(w, u), w]; };
    /** A round bar between two points, n sides. */
    const rod = (a, b, r, n = 5, r2 = r) => { const [u, v] = frame(sub(b, a)); const ring = (c, q) => seq(n, (i) => { const t = ((i + 0.5) / n) * 2 * Math.PI; return add(add(c, u, Math.cos(t) * q), v, Math.sin(t) * q); }); return skin([ring(a, r), ring(b, r2)]); };
    /** A pipe through points, mitred. */
    const pipe = (pts, r, n = 5) => { const dir = pts.slice(1).map((q, i) => unit(sub(q, pts[i]))); let [u, v] = frame(dir[0]);
      let ring = seq(n, (i) => { const t = ((i + 0.5) / n) * 2 * Math.PI; return add(add(pts[0], u, Math.cos(t) * r), v, Math.sin(t) * r); }); const rings = [ring];
      for (let k = 1; k < pts.length; k++) { const d = dir[k - 1], m = k < dir.length ? unit(add(d, dir[k])) : d; ring = ring.map((q) => add(q, d, dot(sub(pts[k], q), m) / dot(d, m))); rings.push(ring); }
      return skin(rings); };
    /** A box beam between two points; w × h at one end, w2 × h2 at the other; cut corners c. */
    const beam = (a, b, w, h, w2 = w, h2 = h, c = 0, up = Y) => { const [u, v] = frame(sub(b, a), up);
      const ring = (q, W, H) => (c ? [[W - c, H], [W, H - c], [W, c - H], [W - c, -H], [c - W, -H], [-W, c - H], [-W, H - c], [c - W, H]] : [[W, H], [W, -H], [-W, -H], [-W, H]]).map(([s, t]) => add(add(q, u, s), v, t));
      return skin([ring(a, w / 2, h / 2), ring(b, w2 / 2, h2 / 2)]); };
    /** Rings along z: [[z, [[x, y], …]], …]. */
    const alongZ = (secs) => skin(secs.map(([z, pts]) => pts.map(([x, y]) => [x, y, z])));
    /** An uneven octagon: half width, from y0 to y1, corner. */
    const oct = (w, y0, y1, c, x = 0) => [[x + w - c, y1], [x + w, y1 - c], [x + w, y0 + c], [x + w - c, y0], [x - w + c, y0], [x - w, y0 + c], [x - w, y1 - c], [x - w + c, y1]];
    /** A flat ring in the plane z, from z0 to z1. */
    const hoop = (n, r, ri, z0, z1, x = 0, y = 0) => along(ngon(n, r, x, y), z0, z1).cut(along(ngon(n, ri, x, y), z0 - 1, z1 + 1));
    const ball = (r, [x, y, z], n = 12, k = 7) => skin(seq(k - 1, (i) => { const a = -Math.PI / 2 + (Math.PI * (i + 1)) / k; return seq(n, (j) => { const t = (j / n) * 2 * Math.PI; return [x + r * Math.cos(a) * Math.cos(t), y + r * Math.cos(a) * Math.sin(t), z + r * Math.sin(a)]; }); }), [x, y, z - r], [x, y, z + r]);

    /** A flat polygon (normal n) drawn in by e on every side, no further than it can take. */
    const inset = (q, n, e) => { const m = q.length, c = mul(q.reduce((a, b) => add(a, b)), 1 / m), inw = q.map((v, i) => { const t = unit(X3(n, sub(q[(i + 1) % m], v))); return dot(t, sub(c, v)) < 0 ? mul(t, -1) : t; }); e = Math.min(e, 0.4 * Math.min(...q.map((v, i) => dot(inw[i], sub(c, v)))));
      return q.map((v, i) => { const a = inw[(i + m - 1) % m], b = inw[i], s = add(a, b), k = dot(s, a); return add(v, s, e / Math.max(0.35, k)); }); };

    /** Machinery on a wall that looks ahead: blocks in two steps, slats, lamps, on a w × h patch round (x, y) at z. */
    const works = (seed, x, y, w, h, z, nx, ny) => { const q = rng(seed), o = [], cw = w / nx, ch = h / ny;
      const box = (u, v, a, b, d, fin, z0 = z + 0.05) => o.push(...P(fin, skin([[z0, 1], [z0 - d, 0.86]].map(([k, g]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [u + i * a * g / 2, v + j * b * g / 2, k])), null, null, true)));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const u = x - w / 2 + cw * (i + 0.5), v = y - h / 2 + ch * (j + 0.5), k = q(), d = 0.6 + q() * 0.8, a = cw * 0.88, b = ch * 0.86;
        if (k < 0.4) { box(u, v, a, b, d, "paint"); box(u + a * 0.1, v, a * 0.55, b * 0.5, 0.5, q() < 0.5 ? "plate" : "metal", z - d + 0.05); }
        else if (k < 0.7) for (const t of [-0.32, 0, 0.32]) box(u, v + t * b, a, b * 0.2, d, "metal");
        else { box(u, v, a, b, d * 0.7, "metal"); box(u, v, a * 0.66, b * 0.24, 0.12, "glow", z - d * 0.7 + 0.04); } }
      return o; };

    // ── armour ──
    // A plate: a faceted shell of even thickness with a bevelled rim. Each facet can carry tiles.
    const armour = (a) => {
      const { pts, peak: c, th } = a, n = outward(a), m = pts.length, bev = 0.55;
      const B = pts.map((q) => add(add(q, unit(sub(c, q)), bev), n, bev * 0.55)), I = pts.map((q) => add(mix(q, c, 0.07), n, -th)), ci = add(c, n, -th - 0.3);
      const facet = (i, inner) => { const [C, U, V] = inner ? [ci, I[i], I[(i + 1) % m]] : [c, B[i], B[(i + 1) % m]]; let fn = unit(X3(sub(U, C), sub(V, C))); if (dot(fn, n) < 0 !== !!inner) fn = mul(fn, -1); return { at: (k, s) => mix(C, mix(U, V, s), k), fn }; };
      /** A slab on facet i: from k0 to k1 of the way out from the peak, s0 to s1 across. */
      const slab = (i, k0, k1, s0, s1, h, o = {}) => { const f = facet(i, o.inner), q = [f.at(k0, s0), f.at(k1, s0), f.at(k1, s1), f.at(k0, s1)], e = o.edge ?? Math.min(0.28, h * 0.8), L = o.lift ?? 0, up = (l, d) => l.map((v) => add(v, f.fn, d)); return skin([up(q, L - 0.06), up(h < 0.3 ? q : inset(q, f.fn, e), L + h)], null, null, true); };
      return { a, n, m, c, ci, I, B, facet, slab, body: skin([I, pts, B], ci, c), backing: skin([I.map((q) => add(mix(q, ci, 0.1), n, -0.45)), I.map((q) => add(mix(q, ci, 0.05), n, 0.1))], add(ci, n, -0.5), add(ci, n, 0.1)) };
    };
    /** What every plate has: the shell, its dark back with ribs and the stubs it was bolted on with, a tile on each facet. */
    const plate = (name, look) => {
      const A = armour(ARMOUR[name]), o = [...P("plate", A.body), ...P("paint", A.backing)];
      for (let i = 0; i < A.m; i++) {
        const f = A.facet(i, true), q = f.at(0.6, 0.5);
        if (i % 3 === 1) o.push(...P("metal", A.slab(i, 0.12, 0.93, 0.4, 0.6, 0.45, { inner: true, lift: 0.45 }), rod(add(q, A.n, -0.3), add(q, A.n, -1.5), 0.45, 5)));
      }
      o.push(...look(A));
      return o;
    };
    /** Two tiles on a facet, one behind the other, the step between them dark. */
    const tiles = (A, i, k = 0.5, h = 0.34) => [...P("plate", A.slab(i, 0.16, k - 0.03, 0.08, 0.92, h * 1.5), A.slab(i, k + 0.03, 0.9, 0.05, 0.95, h))];
    const bolts = (A, i, k, n) => P("metal", ...seq(n, (j) => A.slab(i, k - 0.02, k + 0.02, (j + 0.5) / n - 0.03, (j + 0.5) / n + 0.03, 0.62)));
    /** A step along edge i that shuts the gap to the next plate, with light in it. */
    const ledge = (A, i, w, lit = true, s0 = 0.04, s1 = 0.96) => { const q0 = A.a.pts[i], q1 = A.a.pts[(i + 1) % A.m], a = mix(q0, q1, s0), b = mix(q0, q1, s1), out = unit(sub(mix(q0, q1, 0.5), A.c)), t = unit(sub(b, a)), o = unit(add(out, t, -dot(out, t))), n = unit(X3(t, o)), N = dot(n, A.n) < 0 ? mul(n, -1) : n;
      const strip = (u0, u1, h0, h1) => skin([[a, b].flatMap((q, j) => (j ? [add(add(q, o, u1), N, h0), add(add(q, o, u0), N, h0)] : [add(add(q, o, u0), N, h0), add(add(q, o, u1), N, h0)])), [a, b].flatMap((q, j) => (j ? [add(add(q, o, u1), N, h1), add(add(q, o, u0), N, h1)] : [add(add(q, o, u0), N, h1), add(add(q, o, u1), N, h1)]))]);
      return [...P("dark", strip(-0.8, w, -1.25, -0.75)), ...(lit ? P("glow", strip(w * 0.38, w * 0.62, -0.8, -0.6)) : [])]; };

    const beakUp = (left) => plate("beakUp", (A) => [
      ...tiles(A, 2, 0.5), ...tiles(A, 3, 0.55), ...tiles(A, 4, 0.5), ...P("plate", A.slab(5, 0.2, 0.9, 0.06, 0.94, 0.4), A.slab(1, 0.2, 0.62, 0.05, 0.95, 0.5), A.slab(1, 0.68, 0.92, 0.05, 0.95, 0.35)),
      ...P("stripe", A.slab(4, 0.56, 0.86, left ? 0.12 : 0.4, 0.88, 0.42)), ...bolts(A, 2, 0.98, 3),
      // the cutting edge: bare metal along the beak
      ...P("metal", beam(add(A.a.pts[1], [0, 0.35, -0.1]), add(A.a.pts[2], [0, 0.35, -0.1]), 0.5, 1.0, 0.4, 0.8), beam(add(A.a.pts[0], [0.3, 0.1, -0.35]), add(A.a.pts[1], [0, 0.2, -0.35]), 0.7, 0.9)),
      ...ledge(A, 5, 0.4, false),
    ]);
    const beakLow = (left) => plate("beakLow", (A) => [
      ...tiles(A, 2, 0.5), ...tiles(A, 3, 0.55), ...tiles(A, 4, 0.5), ...P("plate", A.slab(5, 0.2, 0.9, 0.06, 0.94, 0.4), A.slab(1, 0.2, 0.9, 0.05, 0.95, 0.42)),
      ...(left ? P("stripe", ...[0.3, 0.42, 0.54, 0.66].map((s) => A.slab(1, 0.5, 0.82, s, s + 0.06, 0.56))) : []), // four kills
      ...P("metal", beam(add(A.a.pts[0], [0.2, 0.1, -0.2]), add(A.a.pts[1], [0, 0.1, -0.2]), 0.6, 0.8)),
      ...ledge(A, 1, 1.5), ...ledge(A, 5, 0.4, false),
    ]);
    const brow = (left) => plate("brow", (A) => {
      const o = [...tiles(A, 0, 0.5, 0.42), ...tiles(A, 1, 0.52, 0.42), ...tiles(A, 2, 0.55), ...tiles(A, 3, 0.5), ...tiles(A, 4, 0.5), ...P("plate", A.slab(5, 0.2, 0.92, 0.05, 0.4, 0.36), A.slab(5, 0.2, 0.92, 0.46, 0.95, 0.36)), ...ledge(A, 1, 3.8, true, 0.26, 0.97), ...ledge(A, 2, 2.0, false, 0.02, 0.9), ...ledge(A, 5, 0.4, false)];
      // the horn: a blade that grows out of the ridge, swept back. The left one was shot off long ago
      const L = left ? p.horn * 0.42 : p.horn, a = [9.2, 12.4, -26], b = [13.2, 14.4, -7], t = [14.0 + L * 0.34, 14.0 + L * 0.46, -8 + L * 0.95];
      const s = 0.75, flat = [a, mix(a, t, 0.55), t, b].map((q, i) => (i === 1 ? add(q, [0.2, 1.0, 0]) : q));
      const cut = left ? [a, add(mix(a, t, 0.7), [0.2, 1.2, 0]), add(t, [0, 0.2, -1.6]), add(t, [0.3, -1.4, -0.2]), b] : [flat[0], flat[1], flat[2], add(flat[2], [0, -0.5, -0.4]), flat[3]], nrm = newell(cut), mid = mul(cut.reduce((a, b) => add(a, b)), 1 / cut.length);
      o.push(...P("paint", skin([cut.map((q) => add(q, nrm, s)), cut.map((q) => add(q, nrm, -s))])), ...P("plate", skin([cut.map((q) => add(mix(q, mid, 0.24), nrm, s + 0.35)), cut.map((q) => add(mix(q, mid, 0.24), nrm, -s - 0.35))])));
      if (!left) o.push(...P("stripe", skin([[0.15, 0.27, 0.27, 0.15].map((k, i) => add(add(mix(cut[4], cut[2], k + 0.1), [0, i > 1 ? 3.4 - k * 5 : 0.2, i > 1 ? -4.6 + k * 4 : 0]), nrm, s + 0.55)), [0.15, 0.27, 0.27, 0.15].map((k, i) => add(add(mix(cut[4], cut[2], k + 0.1), [0, i > 1 ? 3.4 - k * 5 : 0.2, i > 1 ? -4.6 + k * 4 : 0]), nrm, -s - 0.55))])));
      else o.push(...P("dark", ...seq(3, (i) => rod(add(cut[2], [-0.2 + i * 0.2, -0.5 - i * 0.4, -0.6 + i * 0.4]), add(cut[2], [-0.2 + i * 0.25, -0.4 - i * 0.35, 0.8 + i * 0.5]), 0.2, 5))));
      return o;
    });
    const cheek = (left) => plate("cheek", (A) => [
      ...seq(9, (i) => (i === 1 || i === 6 ? [...P("plate", A.slab(i, 0.2, 0.44, 0.06, 0.94, 0.5), A.slab(i, 0.7, 0.92, 0.04, 0.96, 0.36)), ...P("dark", A.slab(i, 0.45, 0.69, 0.08, 0.92, 0.1)), ...P("metal", ...[0.2, 0.4, 0.6, 0.8].map((s) => A.slab(i, 0.46, 0.68, s - 0.04, s + 0.04, 0.42)))] : tiles(A, i, i % 2 ? 0.46 : 0.6))).flat(),
      ...P("stripe", A.slab(7, 0.64, 0.88, 0.1, left ? 0.9 : 0.45, 0.5)), ...bolts(A, 4, 0.985, 3),
      ...P("glow", A.slab(2, 0.575, 0.6, 0.1, 0.9, 0.2)),
    ]);
    const sided = (f, left) => (left ? mx(f(true)) : f(false));

    // ── the head without its armour ──
    const [N1, N3] = NODE;
    const coolant = (pts, r) => { const o = P("glow", pipe(pts, r * 0.62, 5)); for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], L = len(sub(b, a)), n = Math.max(1, Math.round(L / 4)); for (let i = 0; i < n; i++) { const c = mix(a, b, (i + 0.5) / n), d = mul(unit(sub(b, a)), 0.42); o.push(...P("metal", rod(sub(c, d), add(c, d), r * 1.1, 4))); } } return o; };
    /** The ragged hole a neck tore out of a bulkhead. */
    const rag = (seed) => { const q = rng(seed); return seq(13, (i) => { const a = ((i + q() * 0.5) / 13) * 2 * Math.PI, d = i % 2 ? 5.5 + q() * 0.6 : 6.7 + q() * 0.6; return [Math.cos(a) * d, Math.sin(a) * d]; }); };
    /** Torn sheet round that hole, and what ran through it, broken off, along s: inside the spine's cuff until that goes. */
    const torn = (z, s, seed) => { const q = rng(seed + 50), o = [];
      for (let i = 0; i < 9; i++) { const a = ((i + q() * 0.6) / 9) * 2 * Math.PI, w = 0.17 + q() * 0.16, L = 1.6 + q() * 1.9, r0 = 6.5, at = (t, d, k) => [Math.cos(t) * d, Math.sin(t) * d, z + s * k], b = (q() - 0.75) * 1.6, tw = (q() - 0.5) * 0.2;
        const ring = (W, d, k, th, e = 0) => [at(a - W + e, d, k), at(a + W + e, d, k), at(a + W + e, d - th, k), at(a - W + e, d - th, k)];
        o.push(...P(i % 3 ? "metal" : "paint", skin([ring(w, r0, -1.2, 0.35), ring(w * 0.8, r0 + b * 0.15, L * 0.5, 0.3, tw), ring(w * 0.2, r0 - 0.4 + Math.min(0, b), L, 0.12, tw * 2.4)], null, null, true)));
        if (i % 3 === 1) o.push(...P("hot", skin([ring(w * 0.6, r0 - 0.36, -0.6, 0.14), ring(w * 0.5, r0 - 0.4 + b * 0.15, L * 0.5, 0.12, tw)]))); }
      for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28 + q(), d = 4.4 + q() * 1.2, L = 1.2 + q() * 2.3, c = [Math.cos(a) * d, Math.sin(a) * d], k = 0.8 + q() * 0.26, e = [c[0] * k, c[1] * k, z + s * L], big = i < 3; o.push(...P(i % 3 ? "metal" : "paint", rod([c[0], c[1], z - s * 2.4], e, big ? 0.62 : 0.3, 5, big ? 0.5 : 0.3)), ...(i % 2 === 0 ? P("glow", rod(e, add(e, [0, 0, s * 0.14]), big ? 0.34 : 0.22, 5)) : [])); }
      return o; };
    const front = () => {
      const o = [];
      // the jaws: two beams, upper and lower, the throat between them
      const up = [[-35, oct(2.2, 4.9, 6.2, 0.6)], [-26, oct(3.6, 5.0, 7.7, 1.0)], [-14, oct(4.8, 5.4, 9.2, 1.5)], [-6, oct(5.4, 5.8, 10.4, 2)]], low = [[-33, oct(2.1, -6.6, -5.2, 0.6)], [-25, oct(3.6, -9.4, -5.2, 1.2)], [-12, oct(5.0, -11.8, -5.6, 1.8)], [-6, oct(5.6, -11.6, -6, 2)]];
      o.push(...P("paint", alongZ(up), alongZ(low)));
      // bulkheads: a wall with the throat's bore and machinery on its face; behind it open frames
      const wall = (z, r, w, y0, y1, t) => alongZ([[z, oct(w, y0, y1, 3)], [z + t, oct(w, y0, y1, 3)]]).cut(along(ngon(8, r * 1.03), z - 1, z + t + 1));
      o.push(...P("paint", wall(-26, 3.7, 8.8, -8.6, 8, 1.6), wall(-17.2, 4.4, 10.2, -10.4, 9.4, 1.3), alongZ([[-8, oct(9.6, -10.8, 10.4, 3)], [-5, oct(9.6, -10.8, 10.4, 3)]]).cut(along(rag(7), -9, -4))));
      o.push(...P("metal", hoop(8, 4.5, 3.6, -27, -26.02), hoop(8, 5.2, 4.3, -17.9, -17.22)));
      o.push(...P("glow", hoop(8, 4.4, 3.95, -17.95, -17.55)));
      // the throat's rails, which lead the eye to the spine
      for (const a of [45, 135, 225, 315]) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); o.push(...P("metal", rod([c * 4.0, s * 4.0, -35.5], [c * 5.0, s * 5.0, -8], 0.5, 6)), ...P("dark", rod([c * 3.7, s * 3.7, -36.6], [c * 4.02, s * 4.02, -34], 0.85, 6))); }
      const side = [];
      // machinery on the first wall, left and right of the nodes, and on the second
      side.push(...works(211, 6.3, 5.4, 4.8, 4.6, -26, 2, 2), ...works(212, 6.3, -5.7, 4.8, 5, -26, 2, 2), ...P("metal", block(2.4, 5, 1, 8.6, -5, -17.6), block(2.6, 3.4, 1.2, 8.8, 5.6, -17.6)));
      // the longerons that join the walls, and their braces
      for (const [y, y2] of [[6.6, 8.6], [-7.2, -9.2]]) { side.push(...P("paint", beam([7.6, y, -27], [8.8, y2, -5.5], 1.5, 1.5, 1.7, 1.7)), ...P("metal", rod([8.4, y, -25], [9.4, y2 * 0.1, -16.8], 0.34), rod([9.2, y2 * 0.12, -16.2], [9.0, y2, -7.2], 0.36))); }
      // the crown of the jaws ahead of the wall: prongs the beak's plates sit on
      side.push(...P("paint", beam([6.9, 5.4, -26], [3.6, 3.9, -36.8], 1.4, 1.6, 0.9, 1.1), beam([6.6, -5.6, -26], [3.4, -4.4, -34.2], 1.4, 1.6, 0.9, 1.1)), ...P("metal", rod([3.6, 3.9, -36.4], [3.4, -4.4, -34], 0.4), rod([6.9, 5.4, -27], [9.1, 2.6, -29.2], 0.4), rod([6.6, -5.6, -27], [8.6, -3.4, -28.6], 0.4)));
      // node 1's seat: a cup on the wall
      side.push(...P("dark", rod([N1[0], N1[1], -26.2], [N1[0], N1[1], -28.0], 2.5, 10, 2.1)), ...P("metal", rod([N1[0], N1[1], -26.1], [N1[0], N1[1], -27.2], 3.1, 10, 2.9)));
      // coolant from it, over the wall's edge, back to the spine; dark pipes beside it
      side.push(...coolant([[9.4, 1.2, -26.6], [10.3, 1.4, -24.6], [10.6, 1.9, -12], [8.2, 1.9, -8.2]], 0.62), ...coolant([[9.0, -2.0, -26.6], [10.0, -2.3, -24.6], [10.3, -3.2, -12], [8.0, -3.2, -8.2]], 0.52));
      side.push(...P("metal", pipe([[8.6, 3.4, -26.4], [9.7, 3.8, -24.4], [10.9, 4.8, -10], [9.3, 5.2, -6]], 0.42), pipe([[8.9, -4.6, -26], [10.4, -5.4, -23], [10.6, -6.4, -10], [8.6, -6.6, -6.2]], 0.5)), ...P("dark", rod([9.4, -0.6, -25], [9.4, -0.8, -7.4], 0.5)));
      // tanks low between the walls
      side.push(...P("plate", rod([7.2, -4.2, -23.6], [7.2, -4.2, -18.6], 1.8, 10)), ...P("stripe", rod([7.2, -4.2, -21.6], [7.2, -4.2, -20.8], 1.86, 10)), ...P("metal", rod([7.0, 3.2, -23.4], [7.0, 3.2, -18.4], 1.5, 8), ...seq(4, (i) => block(3.4, 5.6, 0.45, 8.4, -2.4, -14.6 + i * 1.5))));
      // node 3's seat on the shoulder, held by a strut from each wall
      side.push(...P("dark", rod([N3[0], N3[1], N3[2] + 1.4], [N3[0], N3[1], N3[2] + 3.2], 2.0, 10, 2.3)), ...P("metal", rod([N3[0], N3[1], N3[2] + 2.0], [N3[0], N3[1], N3[2] + 3.6], 2.8, 10)), ...P("paint", beam([8, 7.4, -10], [N3[0] + 0.4, N3[1], N3[2] + 4.2], 2.2, 2.4, 1.8, 1.8), beam([9.2, 5.2, -16.6], [N3[0], N3[1] - 2.4, N3[2] + 2.8], 1.2, 1.3)));
      side.push(...coolant([[N3[0] - 0.4, N3[1] - 2.2, N3[2] + 2.4], [11.6, 4.0, -11], [10.6, 1.6, -9.4], [8.6, 0.6, -8.2]], 0.5));
      // the stubs the plates were bolted to
      side.push(...P("metal", rod([8.6, -8, -17], [12.4, -8.0, -13], 0.45, 5), rod([9.4, 4, -16.8], [13.6, 3.2, -13], 0.45, 5), rod([9.4, 3, -6.4], [13.2, 3, -4], 0.45, 5), rod([3.6, 8.4, -18], [5.2, 11.4, -21], 0.45, 5)));
      // mandibles: two blades under the chin, reaching ahead
      const fang = (a, b, c, w) => { const q = [a[0], add(mix(a[0], b, 0.55), [0.5, 0.4, 0]), b, add(mix(a[1], b, 0.5), [0.7, -0.9, 0]), a[1]], n0 = newell(q), n = n0[0] < 0 ? mul(n0, -1) : n0, mid = mul(q.reduce((a, b) => add(a, b)), 0.2); return [...P("paint", skin([q.map((v) => add(v, n, w)), q.map((v) => add(v, n, -w))])), ...P("plate", skin([q.map((v) => add(mix(v, mid, 0.2), n, w + 0.25)), q.map((v) => add(mix(v, mid, 0.2), n, -w - 0.25))])), ...P("glow", skin([[mix(q[0], q[1], 0.3), mix(q[1], q[2], 0.8), add(mix(q[1], q[2], 0.8), [0, -0.3, 0]), add(mix(q[0], q[1], 0.3), [0, -0.3, 0])].map((v) => add(v, [-w - 0.06, 0.05, 0])), [mix(q[0], q[1], 0.3), mix(q[1], q[2], 0.8), add(mix(q[1], q[2], 0.8), [0, -0.3, 0]), add(mix(q[0], q[1], 0.3), [0, -0.3, 0])].map((v) => add(v, [-w + 0.1, 0.05, 0]))]))]; };
      side.push(...fang([[6.2, -9.6, -22], [7.2, -13.2, -13]], [3.4, -14.4, -44.5], 0, 0.55), ...P("paint", beam([4.2, -10, -17], [6.6, -11.8, -17], 3, 7, 1.8, 6)), ...P("metal", rod([4.0, -9.6, -22], [5.9, -11.4, -25], 0.4)));
      // broken pipework at the neck's end
      side.push(...P("dark", block(1.2, 6, 0.8, 8.7, 4.4, -4.8), block(1.2, 5, 0.6, 8.7, -5, -4.8)), ...P("metal", block(0.9, 2.4, 1.2, 8.9, 0, -4.6)));
      o.push(...side, ...mx(side));
      // the eyes, under the brows, rising outwards: one long slit on the left, a cluster of three on the right
      const e0 = [1.5, 7.0, -36.0], e1 = [8.4, 9.2, -29.4], ahead = [0.68, -0.1, -0.73], E = (t, k = 1) => add(mix(e0, e1, t), ahead, k);
      const socket = [...P("dark", beam(e0, e1, 1.6, 1.3, 1.6, 2.6)), ...P("metal", beam(add(E(0, 0.9), [0, -0.75, 0]), add(E(1, 0.9), [0, -1.2, 0]), 0.9, 0.34)), ...P("paint", beam([3.4, 6.4, -26.4], mix(e0, e1, 0.45), 1.3, 1.3))];
      o.push(...socket, ...mx(socket));
      o.push(...mx(P("glow", beam(E(0.06), E(0.99), 0.5, 0.45, 0.5, 1.7))));
      for (const [t, q] of [[0.22, 0.48], [0.5, 0.72], [0.86, 1.0]]) { const c = E(t, 0.7); o.push(...P("metal", rod(add(c, ahead, -0.4), add(c, ahead, 0.5), q * 1.25, 6)), ...P("glow", rod(add(c, ahead, 0.3), add(c, ahead, 0.75), q, 6, q * 0.8))); }
      // the crown and the chin: machinery on the beams, a cannon under the chin on the left
      o.push(...greeble(215, 7, 11, { at: [0, 9.2, -11], u: X, v: Z, n: Y, size: 4, height: 1.0, density: 0.9, lights: 0.2 }), ...P("metal", rod([1.2, 7.2, -30], [1.2, 9.3, -15], 0.4), rod([-1.2, 7.2, -30], [-1.2, 9.3, -15], 0.4), rod([0, 6.0, -36], [0, 5.4, -30], 0.8, 8)));
      o.push(...P("metal", K.tube(0.75, 0.42, 26, [-1.6, -12.6, -12], nZ), rod([-1.6, -12.6, -12], [-1.6, -12.6, -24], 1.25, 8)), ...P("dark", ...seq(4, (i) => rod([-1.6, -12.6, -25 - i * 1.5], [-1.6, -12.6, -25.7 - i * 1.5], 1.05, 8))), ...P("paint", block(3.4, 3, 9, -1.6, -11.9, -13.5, 0.5)), ...P("plate", block(3, 2.2, 6, 2.4, -11.8, -13, 0.4)), ...P("hot", rod([-1.6, -12.6, -36.6], [-1.6, -12.6, -36.4], 0.44, 8)));
      o.push(...torn(-5, 1, 7));
      return o;
    };

    // ── the four weak points: a cell in a cage ──
    const node = ([x, y, z, r], left) => { const c = [x, y, z], o = [...P("glow", ball(r * 0.9, c, 9, 6))];
      // the cage: two hoops, one standing, one lying, and a cap in front where they cross
      const n = 8, ring = (u, w) => seq(n / 2, (k) => { const at = (i, q, h) => { const t = ((i + 0.5) / n) * 2 * Math.PI; return add(add(add(c, u, Math.cos(t) * q), nZ, Math.sin(t) * q), w, h); }; return skin([k * 2, k * 2 + 1].map((i) => [at(i, r * 0.82, -0.24), at(i, r * 1.05, -0.24), at(i, r * 1.05, 0.24), at(i, r * 0.82, 0.24)])); });
      o.push(...P("metal", ...ring(X, Y), ...ring(Y, X)), ...P("stripe", rod([x, y, z - r * 0.8], [x, y, z - r * 1.12], 0.66, 5)));
      return left ? mx(o) : o; };

    // ── the spine ──
    const spine = () => { const o = [], cuff = (z, s) => alongZ([[z - s * 1.2, ngon(8, 5.8)], [z + s * 0.05, ngon(8, 5.8)], [z + s * 0.06, ngon(8, 8.3)], [z + s * 1.2, ngon(8, 8.3)], [z + s * 3.9, ngon(8, 7.0)]].map(([q, r]) => [q, r]));
      o.push(...P("paint", cuff(-5, 1), cuff(8, -1)), ...P("metal", rod([0, 0, -9.4], [0, 0, 8], 2.1, 12), hoop(8, 5.6, 4.2, -9.2, -7.9)), ...P("paint", alongZ([[-9, ngon(8, 5.55)], [-6, ngon(8, 5.75)]])));
      // seen down the throat: the coupling, white hot
      o.push(...P("glow", rod([0, 0, -9.7], [0, 0, -9.3], 1.8, 12), hoop(8, 3.6, 3.0, -9.3, -8.9)), ...P("metal", block(8, 0.6, 0.7, 0, 0, -9.7), block(0.6, 8, 0.7, 0, 0, -9.7)));
      // bolts round the flanges, struts, the ring of coolant cells in the middle
      for (let i = 0; i < 5; i++) { const a = ((i + 0.25) / 5) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); for (const z of [-3.75, 6.75]) o.push(...P(i ? "metal" : "stripe", rod([c * 7.2, s * 7.2, z - 0.3], [c * 7.2, s * 7.2, z + 0.3], 0.8, 4))); }
      for (let i = 0; i < 4; i++) { const a = ((i + 0.5) / 4) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); o.push(...P("plate", beam([c * 5.4, s * 5.4, -2], [c * 5.0, s * 5.0, 5], 1.3, 1.3, 1.3, 1.3, 0.3)), ...P("metal", rod([c * 5.2, s * 5.2, -0.6], [c * 5.1, s * 5.1, 3.6], 0.95, 6))); }
      o.push(...P("paint", hoop(8, 3.9, 2.0, 0.4, 2.6)), ...P("glow", ...seq(6, (i) => { const a = (i / 6) * 2 * Math.PI; return rod([Math.cos(a) * 3.1, Math.sin(a) * 3.1, -0.6], [Math.cos(a) * 3.1, Math.sin(a) * 3.1, 3.6], 0.74, 5); })));
      return o; };

    // ── the body ──
    const DY = 7.4, DZ = 41; // the drives: above and below the middle by DY; where their bells end
    const rear = () => { const o = [];
      o.push(...P("paint", alongZ([[8, oct(8.4, -9, 9.4, 3)], [11, oct(10.2, -10.6, 11.4, 3.4)], [20, oct(10, -10.4, 11.4, 3.4)], [23, oct(7.2, -10, 10.6, 2.6)], [31, oct(6.6, -11, 11.4, 2.4)]]).cut(along(rag(19), 7, 10.4))));
      o.push(...P("dark", rod([0, 0, 10.2], [0, 0, 10.6], 7.6, 8)), ...torn(8, -1, 19));
      const side = [], [hx, hy, hz] = HINGE.map((v) => v / U);
      // the clevis for the arm: two lugs, armour over the upper one
      const lug = [[8.6, hz - 5.4], [hx + 1, hz - 3.6], [hx + 3.4, hz - 1.2], [hx + 3.4, hz + 1.2], [hx + 1, hz + 3.6], [8.6, hz + 5.4]];
      for (const s of [-1, 1]) side.push(...P("paint", topPlate(lug, 2.2, hy + s * 6.2)), ...P("metal", rod([hx, hy + s * 4.96, hz], [hx, hy + s * 7.8, hz], 1.7, 8)));
      side.push(...P("plate", skin([[[8.6, 9.6, hz - 6.4], [hx + 2.4, 9.5, hz - 4.2], [hx + 4.4, 9.4, hz], [hx + 2.4, 9.5, hz + 4.6], [8.6, 9.6, hz + 6.2]], [[7.4, 12.8, hz - 5.2], [hx + 1.2, 11.8, hz - 3], [hx + 2.6, 11.2, hz], [hx + 1.2, 11.8, hz + 3.6], [7.4, 12.8, hz + 5]]])));
      side.push(...P("plate", beam([9.9, -6.4, hz], [11.2, -6.4, hz], 9, 6, 7.6, 4.8), beam([6.4, 0, 27], [7.8, 0, 27], 8, 7, 6.8, 5.6)), ...P("stripe", beam([7.6, 0, 29], [8.0, 0, 29], 1.4, 5.4)));
      // the face of the yoke beside the neck, the waist's pipes, fins and coolant
      side.push(...works(221, 9.0, 0.2, 2.2, 14, 9.4, 1, 5));
      side.push(...P("metal", pipe([[9.6, 6.4, 19.6], [8.0, 6.6, 23.4], [7.2, 6.8, 32]], 0.6, 5), pipe([[9.6, -5.4, 19.6], [8.0, -6, 23.4], [7.2, -6.4, 32]], 0.7, 5), ...seq(4, (i) => block(2.4, 3, 0.6, 7.0, 8.4, 24.4 + i * 1.8)), ...seq(2, (i) => block(2.2, 3, 1.4, 6.9, -8.4, 24.6 + i * 3.2))), ...coolant([[9.6, 4.6, 19.8], [7.6, 4.8, 23], [7.2, 4.8, 31]], 0.5));
      o.push(...side, ...mx(side));
      // two drives, one over the other, and a small one each side between them
      for (const s of [1, -1]) { const y = s * DY;
        o.push(...P("paint", alongZ([[28, ngon(10, 4.6, 0, y)], [31, ngon(10, 7.0, 0, y)], [33, ngon(10, 7.0, 0, y)]])), ...P("metal", K.loft([{ z: 32.5, pts: ngon(10, 5.3, 0, y) }, { z: DZ, pts: ngon(10, 6.7, 0, y) }]).cut(K.loft([{ z: DZ - 6, pts: ngon(10, 3.6, 0, y) }, { z: DZ + 0.01, pts: ngon(10, 5.9, 0, y) }]))));
        o.push(...P("plate", ...seq(5, (i) => { const a = ((i + 0.5) / 5) * Math.PI * s, c = Math.cos(a), q = Math.sin(a); return beam([c * 6.0, y + q * 6.0, 33.6], [c * 6.6, y + q * 6.6, 39.4], 2.7, 1.2, 2.0, 0.9, 0, [c, q, 0]); })));
        o.push(...P("metal", K.loft([{ z: 30, pts: ngon(8, 2.2, s * 5.8, 0) }, { z: 37, pts: ngon(8, 2.7, s * 5.8, 0) }]).cut(K.loft([{ z: 34, pts: ngon(8, 1.4, s * 5.8, 0) }, { z: 37.01, pts: ngon(8, 2.2, s * 5.8, 0) }]))));
      }
      // fins: one above, a keel below
      const slab = (pts, t) => skin([-t / 2, t / 2].map((x) => pts.map(([z, y]) => [x, y, z])));
      o.push(...P("paint", slab([[12, 11], [19, 15.4], [31, 16.2], [28, 12], [24, 10]], 1.5), slab([[14, -10], [28, -11], [31, -15.2], [23, -14.4]], 1.5)), ...P("plate", slab([[15.5, 12.4], [19.6, 14.8], [28.6, 15.5], [26.5, 12.4]], 2.1), slab([[17, -11], [26.6, -11.6], [28.8, -14.3], [23, -13.7]], 2.1)), ...P("stripe", slab([[21.4, 12.5], [23.4, 12.6], [24.8, 15.0], [22.8, 14.8]], 2.4)));
      return o; };
    const drive = () => [...[1, -1].flatMap((s) => [...P("hot", rod([0, s * DY, DZ - 5.95], [0, s * DY, DZ - 5.5], 3.7, 10)), ...P("glow", rod([0, s * DY, DZ - 5.6], [0, s * DY, DZ - 2.4], 2.2, 10, 0.5)), ...P("glow", rod([s * 5.8, 0, 34.05], [s * 5.8, 0, 34.5], 1.6, 8))])];

    // ── an arm: a boom to a hub, from it two claws, up and down, that close round the head; each holds a pod in its
    // crook, a third pod hangs on the outside. Built for the right side in the model's frame, then put into the hinge's ──
    /** A curved beam in a plane that faces the nose: [[point, width, depth], …], corners cut. */
    const sweep = (path, k = 0.24, f = [0, 0, 0]) => skin(path.map(([q, w, d], i) => { const a = path[Math.max(0, i - 1)][0], b = path[Math.min(path.length - 1, i + 1)][0], t = unit(sub(b, a)), u = unit(X3(t, Z)), v = X3(u, t), c = Math.min(w, d) * k; w /= 2; d /= 2;
      return [[w - c, d], [w, d - c], [w, c - d], [w - c, -d], [c - w, -d], [-w, c - d], [-w, d - c], [c - w, d]].map(([s, h]) => add(add(add(q, f), u, s), v, h)); }));
    /** A slab along such a beam, on the side that looks ahead, its face narrower than its foot. */
    const scaleOn = (path) => skin(path.map(([q, w, h], i) => { const t = unit(sub(path[Math.min(path.length - 1, i + 1)][0], path[Math.max(0, i - 1)][0])), u = unit(X3(t, Z)), v = X3(u, t); return [[w / 2, 0], [-w / 2, 0], [-w * 0.38, -h], [w * 0.38, -h]].map(([s, k]) => add(add(q, u, s), v, k)); }));
    const HUB = [21.4, 0.6, 7.4];
    const CLAW = [
      [[[20.6, 1.4, 7.4], 6.6, 5.6], [[27.6, 5.6, 7.0], 5.6, 5.0], [[32.2, 11.6, 6.4], 4.6, 4.4], [[31.4, 18.6, 5.0], 3.7, 3.6], [[25.6, 23.6, 1.4], 2.5, 2.6], [[16.6, 26.4, -7.5], 0.35, 0.35]],
      [[[20.6, -0.2, 7.4], 6.6, 5.6], [[26.8, -4.8, 7.0], 5.4, 5.0], [[30.8, -10.8, 6.4], 4.4, 4.4], [[29.8, -17.6, 5.0], 3.5, 3.6], [[24.2, -22.0, 1.4], 2.3, 2.6], [[15.4, -24.6, -7.5], 0.35, 0.35]],
    ];
    /** A place on a claw: t from 0 (hub) to 5 (tip). */
    const on = (C, t) => { const i = Math.min(4, Math.floor(t)), k = t - i; return [mix(C[i][0], C[i + 1][0], k), C[i][1] * (1 - k) + C[i + 1][1] * k, C[i][2] * (1 - k) + C[i + 1][2] * k]; };
    const arm = (left) => { const o = [], [hx, hy, hz] = HINGE;
      o.push(...P("metal", rod([hx, hy - 4.2, hz], [hx, hy + 4.2, hz], 2.2, 10)), ...P("paint", rod([hx, hy - 3, hz], [hx, hy + 3, hz], 2.8, 10)));
      // the boom, armour on its face, a ram under it
      o.push(...P("paint", beam([hx + 0.6, hy, hz - 0.6], HUB, 5, 5.2, 5.4, 7)), ...P("plate", beam([hx + 2.6, hy + 0.2, hz - 4.0], [HUB[0] - 3.4, HUB[1], HUB[2] - 3.0], 1.6, 3.6, 1.8, 5.0)), ...P("metal", rod([hx + 1.6, hy - 3.4, hz - 1.4], [HUB[0] - 1, HUB[1] - 4.0, HUB[2]], 0.6, 6), rod([hx + 1.6, hy + 3.4, hz - 1.4], [HUB[0] - 1, HUB[1] + 4.2, HUB[2]], 0.45, 6)));
      // the hub: a drum that faces the nose
      o.push(...P("metal", rod([HUB[0], HUB[1], 3.4], [HUB[0], HUB[1], 11], 3.5, 10)), ...P("plate", rod([HUB[0], HUB[1], 2.6], [HUB[0], HUB[1], 3.8], 2.6, 10, 3.2)), ...P("dark", rod([HUB[0], HUB[1], 2.4], [HUB[0], HUB[1], 3], 1.5, 8)), ...P("glow", rod([HUB[0], HUB[1], 2.2], [HUB[0], HUB[1], 2.6], 0.9, 8)));
      CLAW.forEach((C, ci) => {
        o.push(...P("paint", sweep(C)));
        // armour scales on the face that looks ahead, a light in the crook, a ram across the elbow
        const scale = (t0, t1, fin, g = 0.8, lift = 0) => { const a = on(C, t0), b = on(C, t1), m = on(C, (t0 + t1) / 2); return P(fin, scaleOn([a, m, b].map(([q, w, d]) => [add(q, [0, 0, -1], d / 2 - 0.45), w * g, 1.1 + lift]))); };
        o.push(...scale(0.45, 1.25, "plate"), ...scale(1.32, 2.2, "plate"), ...scale(2.27, 3.1, left && ci === 0 ? "stripe" : "plate"), ...scale(3.2, 4.1, "plate", 0.75), ...scale(1.5, 1.7, "stripe", 0.84, 0.12));
        // the same outside, for whoever sees it from the side
        const out = (t0, t1) => { const [a, w, d] = on(C, t0), [b, w2, d2] = on(C, t1), n = unit(X3(sub(b, a), Z)), s = dot(n, sub(a, HUB)) < 0 ? -1 : 1; return P("plate", beam(add(a, n, s * (w / 2 + 0.1)), add(b, n, s * (w2 / 2 + 0.1)), d * 0.66, 0.8, d2 * 0.66, 0.7, 0, n)); };
        o.push(...out(1.1, 1.95), ...out(2.05, 2.9));
        { const [a, w, d] = on(C, 0.9), [b, w2] = on(C, 2.0), [c2, w3] = on(C, 2.9), n = (p0, p1) => { const q = unit(X3(sub(p1, p0), Z)); return dot(q, sub(PODS[ci * 2].at, p0)) < 0 ? mul(q, -1) : q; }; void d;
          o.push(...P("glow", beam(add(a, n(a, b), w / 2 + 0.05), add(b, n(a, b), w2 / 2 + 0.05), 1.2, 0.3, 1.2, 0.3, 0, n(a, b)), beam(add(b, n(b, c2), w2 / 2 + 0.05), add(c2, n(b, c2), w3 / 2 + 0.05), 1.2, 0.3, 1.2, 0.3, 0, n(b, c2)))); }
        o.push(...P("metal", rod(add(on(C, 0.7)[0], [0, 0, 3.0]), add(on(C, 2.2)[0], [0, 0, 2.6]), 0.55, 6), rod(add(on(C, 0.7)[0], [0, 0, 3.0]), add(on(C, 1.5)[0], [0, 0, 2.9]), 0.95, 6)));
      });
      // what holds each pod: an arm to a flange behind it. When the pod is gone it stands there torn
      PODS.forEach((q, i) => { const c = add(q.at, [0, 0, POD_BACK]), from = i === 1 ? add(HUB, [2.4, 0, 0]) : on(CLAW[i / 2], 2.35)[0], r = rng(300 + i);
        o.push(...P("paint", beam(add(from, [0, 0, 0.6]), add(c, [i === 1 ? -1 : 0.4, 0, 2.0]), 3.0, 3.0, 2.6, 2.6), alongZ([[c[2] + 0.05, oct(3.1, c[1] - 3, c[1] + 3, 1, c[0])], [c[2] + 2.6, oct(2.3, c[1] - 2.2, c[1] + 2.2, 0.8, c[0])]])), ...P("dark", block(4.4, 4.2, 0.4, c[0], c[1], c[2])));
        for (let k = 0; k < 7; k++) { const a = ((k + r() * 0.5) / 7) * 2 * Math.PI, L = 0.8 + r() * 2.2, e = [Math.cos(a), Math.sin(a)], w = 0.5 + r() * 0.5, at = (d, s, z) => [c[0] + e[0] * d - e[1] * s, c[1] + e[1] * d + e[0] * s, c[2] - z], g = 2.5 + (r() - 0.6) * 1.2;
          o.push(...P(k % 3 ? "metal" : "paint", skin([[at(2.7, w, -0.3), at(2.7, -w, -0.3), at(2.35, -w, -0.3), at(2.35, w, -0.3)], [at(g, w * 0.3, L), at(g, -w * 0.3, L), at(g - 0.15, -w * 0.3, L), at(g - 0.15, w * 0.3, L)]], null, null, true))); }
        for (let k = 0; k < 3; k++) { const a = r() * 6.28, d = 0.5 + r() * 1.1, b = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d, c[2]], e = add(b, [(r() - 0.5) * 1.4, (r() - 0.5) * 1.4, -1.2 - r() * 1.4]); o.push(...P("metal", rod(b, e, 0.3, 5)), ...(k ? [] : P("glow", rod(e, add(e, [0, 0, -0.2]), 0.34, 5)))); } });
      // the two arms are not twins: aerials on the left hub, a long gun over the right one
      if (left) o.push(...P("metal", rod([HUB[0] - 1, HUB[1] + 3, 8], [HUB[0] - 2.4, HUB[1] + 12, 11], 0.14, 4, 0.06), rod([HUB[0] + 0.4, HUB[1] + 3, 9], [HUB[0], HUB[1] + 9, 11.4], 0.12, 4, 0.06)));
      else o.push(...P("metal", K.tube(0.6, 0.34, 15, [HUB[0] - 3.4, HUB[1] - 4.6, 6], nZ), rod([HUB[0] - 3.4, HUB[1] - 4.6, 9], [HUB[0] - 3.4, HUB[1] - 4.6, 0], 0.95, 6)), ...P("paint", block(2.2, 2.6, 5, HUB[0] - 3.2, HUB[1] - 3.8, 6)));
      const own = moved(o, -hx, -hy, -hz);
      return left ? mx(own) : own; };

    // ── a pod: rows of tubes that look ahead, a rocket's head in each, a hood of armour round them ──
    const podTubes = (q) => seq(q.nx * q.ny, (i) => [q.at[0] + ((i % q.nx) - (q.nx - 1) / 2) * ((q.w - 1.5) / q.nx), q.at[1] + (Math.floor(i / q.nx) - (q.ny - 1) / 2) * ((q.h - 1.5) / q.ny)]);
    const pod = (q, left, n) => { const o = [], [x, y, z] = q.at, w = q.w / 2, h = q.h / 2, f = z + POD_FRONT, b = z + POD_BACK, bore = Math.min((q.w - 1.5) / q.nx, (q.h - 1.5) / q.ny) / 2 - 0.2, cell = [(q.w - 1.5) / q.nx / 2 - 0.2, (q.h - 1.5) / q.ny / 2 - 0.2];
      const box = alongZ([[f + 0.7, oct(w - 0.5, y - h + 0.5, y + h - 0.5, 0.6, x)], [b - 2.6, oct(w - 0.5, y - h + 0.5, y + h - 0.5, 0.6, x)], [b, oct(w - 1.5, y - h + 1.5, y + h - 1.5, 0.6, x)]]);
      const T = podTubes(q); o.push(...P("paint", K.cutAll(box, T.map(([u, v]) => along([[u - cell[0], v - cell[1]], [u + cell[0], v - cell[1]], [u + cell[0], v + cell[1]], [u - cell[0], v + cell[1]]], f, f + 3)))));
      o.push(...P("hot", ...T.map(([u, v]) => skin([seq(6, (i) => { const a = ((i + 0.5) / 6) * 2 * Math.PI; return [u + Math.cos(a) * bore * 0.94, v + Math.sin(a) * bore * 0.94, f + 2.95]; })], null, [u, v, f + 0.7], true)))); 
      // the hood: four slabs that stand out ahead of the tubes and draw in behind
      const hood = (a, c, W, t, up) => { const mid = mix(a, c, 0.62); void mid; return beam(a, c, W, t, W * 0.78, t * 0.8, 0, up); };
      o.push(...P("plate", hood([x, y + h - 0.2, f - 0.5], [x, y + h - 0.5, b - 1.6], q.w - 0.2, 1.0, Y), hood([x, y - h + 0.2, f], [x, y - h + 0.5, b - 1.6], q.w - 0.2, 0.9, Y)), ...P("plate", ...[-1, 1].map((s) => hood([x + s * (w - 0.2), y, f + 0.3], [x + s * (w - 0.5), y, b - 1.6], q.h - 1.9, 0.9, X))));
      o.push(...P("stripe", block(q.w - 0.8, 0.3, 1.2, x, y + h + 0.2, z - 1.4), block(q.w - 0.8, 0.3, 1.2, x, y - h - 0.2, z - 1.4)), ...P("glow", ...[-1, 1].map((s) => block(0.34, q.h * 0.42, 0.6, x + s * (w + 0.2), y, z - 3.6))), ...P("metal", block(q.w * 0.5, 1.0, 3.4, x, y + h + 0.1, z + 1.6)));
      if (n % 2) o.push(...P("metal", rod([x - w * 0.5, y + h, z + 1], [x - w * 0.5, y + h + 2.4, z + 1.6], 0.12, 4)));
      const own = moved(o, -HINGE[0], -HINGE[1], -HINGE[2]);
      return left ? mx(own) : own; };

    // ── the dock clamp ──
    // Two rails over the ship with claws at the neck and on the waist, a mast up to a trolley on the crane's runway.
    const cradle = () => { const o = [], top = DOCK.runway[1] - DOCK.at[1], y0 = 19;
      const side = [...P("paint", beam([4.8, y0, -8], [4.8, y0, 32], 2.4, 3.2, 2.4, 3.2, 0.6)), ...P("stripe", ...[-5, 26].map((z) => block(2.7, 1.0, 1.6, 4.8, y0 + 1.25, z))), ...P("glow", block(1.0, 0.4, 20, 4.8, y0 - 1.8, 12))];
      const claw = (z, x, y1, w) => [...P("paint", beam([4.8, y0 - 1, z], [x + 1.6, y1 + 5, z], 2.4, 2.4, 2.0, 2.0), beam([x + 1.6, y1 + 5.4, z], [x + 1.0, y1, z], 2.0, 2.0, 1.4, 1.4)), ...P("metal", rod([4.8, y0 - 1.8, z], [x + 1.4, y1 + 6.4, z], 0.6, 5), rod([x + 1.6, y1 + 5.1, z - 1.3], [x + 1.6, y1 + 5.1, z + 1.3], 1.4, 6)), ...P("dark", block(1.2, 3.6, w, x + 0.5, y1 + 0.6, z))];
      side.push(...claw(5.0, 6.2, 1.0, 1.3), ...claw(23, 6.0, 7.6, 4));
      side.push(...P("metal", pipe([[4.0, y0 - 1.4, 15], [4.0, y0 - 4, 15.6], [3.0, y0 - 6.4, 15.4], [2.8, 9.4, 14.6]], 0.45, 5)), ...P("dark", pipe([[4.0, y0 - 1.4, 11.6], [4.4, y0 - 4.6, 11], [3.8, y0 - 6.8, 11.8], [3.4, 9.2, 12]], 0.6, 5)));
      o.push(...side, ...mx(side), ...P("paint", ...[-5, 5, 15, 27].map((z) => block(10, 1.8, 2, 0, y0 + 0.4, z))));
      const yT = top - 9, q = [[4.6, 5], [4.6, 15], [-4.6, 15], [-4.6, 5]], n = 4, h = (yT - y0) / n;
      o.push(...P("paint", ...q.map(([x, z]) => beam([x, y0, z], [x, yT, z], 1.5, 1.5, 1.5, 1.5, 0, Z))));
      for (let i = 0; i < n; i++) q.forEach(([x, z], j) => { const [u, w] = q[(j + 1) % 4], a = y0 + 1.5 + i * h, f = i % 2 !== j % 2; o.push(...P("metal", rod([f ? x : u, a, f ? z : w], [f ? u : x, a + h - 1, f ? w : z], 0.42, 4), ...(j % 2 === 0 || i === n - 1 ? [rod([x, a + h - 1.2, z], [u, a + h - 1.2, w], 0.42, 4)] : []))); });
      const disc = (r, y, t) => skin([y - t / 2, y + t / 2].map((k) => ngon(12, r, 0, 10).map(([a, b]) => [a, k, b])));
      o.push(...P("metal", disc(8.4, yT + 1, 2.4)), ...P("stripe", disc(8.6, yT + 1, 0.8)));
      // from the mast's head an arm to the runway beside the lane, and the trolley on it, square to the runway
      const cy = Math.cos(DOCK.yaw), sy = Math.sin(DOCK.yaw), here = (x, y, z) => [x * cy - z * sy, y, x * sy + z * cy + 10], reach = DOCK.runway[0] - (DOCK.at[0] + 10 * sy); // here(): the hangar's directions, from the mast
      o.push(...P("paint", beam(here(-Math.sign(reach) * 9, top - 5, 0), here(reach, top - 4, 0), 7, 4, 6, 4.6), beam(here(0, yT - 12, 0), here(reach * 0.72, top - 6, 0), 3, 3)), ...P("stripe", beam(here(reach * 0.3, top - 4.6, 0), here(reach * 0.42, top - 4.5, 0), 7.2, 4.8)), ...P("glow", beam(here(reach * 0.1, top - 7.2, 0), here(reach * 0.66, top - 6.8, 0), 1.2, 0.5)));
      o.push(...P("paint", beam(here(reach, top - 6.4, 0), here(reach, top - 1.4, 0), 15, 22, 13, 20, 0, here(0, 0, 1).map((v, i) => v - (i === 2 ? 10 : 0)))), ...P("plate", ...[-1, 1].map((k) => beam(here(reach + k * 6.8, top - 3, 0), here(reach + k * 6.4, top + 6, 0), 2.6, 18, 2.0, 15, 0, here(0, 0, 1).map((v, i) => v - (i === 2 ? 10 : 0))))), ...P("metal", ...[-1, 1].flatMap((k) => [-6, 6].map((z) => rod(here(reach + k * 5.1, top + 3.5, z), here(reach + k * 8.4, top + 3.5, z), 1.7, 6)))));
      return o; };

    // ── what the game needs ──
    const f2 = (v) => v.map((q) => +q.toFixed(2)), flip = (v, l) => [l ? -v[0] : v[0], v[1], v[2]], sc = (ps) => ps.map((q) => ({ ...q, shape: q.shape.clone().scale(U, [0, 0, 0]) })), m = (v) => f2(mul(v, U));
    const PL = [["beakUp", 1, [0]], ["beakUp", 0, [1]], ["beakLow", 1, [0]], ["beakLow", 0, [1]], ["brow", 1, [2]], ["brow", 0, [3]], ["cheek", 1, [2]], ["cheek", 0, [3]]], RAD = { beakUp: 5.4, beakLow: 5.2, brow: 7.5, cheek: 9 };
    const MAKE = { beakUp, beakLow, brow, cheek };
    const NODES = [[N1, 1], [N1, 0], [N3, 1], [N3, 0]], POD6 = [1, 0].flatMap((l) => PODS.map((q) => [q, l]));
    return {
      notes: {
        frame: "nose -z, metres; L = -x. All parts in the model's frame, except armL/armR and the pods on them: in their hinge's frame, drawn spread",
        plates: PL.map(([n, l, covers], i) => ({ id: `plate${i}`, at: m(flip(middle(ARMOUR[n]), l)), r: RAD[n], n: f2(flip(outward(ARMOUR[n]), l)), covers })),
        nodes: NODES.map(([q, l], i) => ({ id: `node${i}`, at: m(flip(q, l)), r: +(q[3] * U).toFixed(2) })),
        spine: { at: m([0, 0, 1.5]), r: 5, seen: m([0, 0, -9.7]) },
        pods: POD6.map(([q, l], i) => ({ id: `pod${i}`, at: f2(flip(q.at, l)), r: +(Math.max(q.w, q.h) / 2 + 0.4).toFixed(2), side: l ? -1 : 1, arm: l ? "armL" : "armR", size: [q.w, q.h, POD_BACK - POD_FRONT], front: +(q.at[2] + POD_FRONT).toFixed(2), tubes: podTubes(q).map(([x, y]) => f2([l ? -x : x, y])) })),
        half: { spread: [42.5, 26.6, 41], folded: [30.7, 26.6, 47.5] }, // from the middle; the ship's own box is nose -41 … tail +34.8 (folded pods reach +47.5), y -24.8 … 26.6
        wear: model.game.wear, gun: { at: m([-1.6, -12.6, -38.2]), dir: [0, 0, -1] },
        drives: [1, -1].map((s) => ({ at: m([0, s * DY, DZ]), r: +(5.9 * U).toFixed(2) })).concat([1, -1].map((s) => ({ at: m([s * 5.8, 0, 37]), r: +(2.2 * U).toFixed(2) }))),
        arms: [1, 0].map((l) => ({ id: l ? "armL" : "armR", hinge: flip(HINGE, l), axis: [0, 1, 0], folded: l ? FOLD : -FOLD, spread: 0 })),
        dock: { at: DOCK.at, yaw: +DOCK.yaw.toFixed(4), room: { z: [-280, -400], xMin: -42 }, lamp: [-46, 34, -258] },
      },
      parts: [
        { id: "front", label: "Head, bare", make: () => sc(front()) }, { id: "rear", label: "Body", make: () => sc(rear()) }, { id: "spine", label: "Spine", make: () => sc(spine()) },
        ...PL.map(([n, l], i) => ({ id: `plate${i}`, label: `Armour ${n} ${l ? "L" : "R"}`, make: () => sc(sided(MAKE[n], !!l)) })),
        ...NODES.map(([q, l], i) => ({ id: `node${i}`, label: `Weak point ${i}`, make: () => sc(node(q, !!l)) })),
        { id: "armL", label: "Arm L", make: () => arm(true) }, { id: "armR", label: "Arm R", make: () => arm(false) },
        ...POD6.map(([q, l], i) => ({ id: `pod${i}`, label: `Rocket pod ${i}`, parent: l ? "armL" : "armR", make: () => pod(q, !!l, i) })),
        { id: "drive", label: "Drives' fire", make: () => sc(drive()) }, { id: "cradle", label: "Dock clamp", make: cradle },
      ],
    };
  },
};
