// fleetlib.js — the enemy fleet's kit: the small parts every hull shares, so ten
// models read as one navy. Same conventions as lib.js (metres; x right, y up,
// nose to −z). Every piece is { shape, finish }; nothing is fused, overlapping
// solids are fine for the game and build a hundred times faster.
//
// The fleet's design language (ours): the TUNING FORK. Every hull is split into
// two tall prongs with something bright held between them; surfaces are dark
// iron with bone-white armour laid on top, and amber light only comes out of gaps.
import { helpers } from "./lib.js";

export const FLEET = {
  paint: { h: 0.47, s: 0.09, l: 0.2 }, // dark iron, a little green
  plate: { h: 0.115, s: 0.17, l: 0.6 }, // bone armour laid over it
  stripe: { h: 0.115, s: 0.85, l: 0.42 }, // squadron ochre
  metal: { h: 0.58, s: 0.05, l: 0.3 },
  dark: { h: 0.55, s: 0.1, l: 0.045 },
  glow: { h: 0.09, s: 1, l: 0.62 }, // amber: windows, slits, eyes
  hot: { h: 0.045, s: 1, l: 0.56 }, // engines, muzzles
  heat: { h: 0.02, s: 1, l: 0.5 },
};

export function kit(R) {
  const H = helpers(R);
  const { box, poly, along, ngon, loft, chamfer } = H;
  /** Seeded numbers: the same model file always gives the same ship. */
  const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const P = (finish, ...shapes) => shapes.flat().filter(Boolean).map((shape) => ({ shape, finish }));
  /** A box from its centre, chamfered (box() in lib.js sits on y). */
  const block = (w, h, d, x = 0, y = 0, z = 0, c = 0) => { const s = R.makeBaseBox(w, h, d).translate(x, y, z - d / 2); return c > 0 ? chamfer(s, c) : s; };
  const cyl = (r, len, at, dir) => R.makeCylinder(r, len, at, dir);
  /** A tube with a bore: barrels, nozzles, pipes with an open end. */
  const tube = (r, ri, len, at, dir) => { const a = cyl(r, len, at, dir), k = 0.6; const n = Math.hypot(...dir), d = dir.map((v) => v / n); const deep = Math.min(len * k, r * 4); return a.cut(cyl(ri, deep + 0.01, at.map((v, i) => v + d[i] * (len - deep)), dir)); };
  /** Mirror pieces to the other side (x) or upside down (y). */
  const mx = (ps) => ps.map((q) => ({ ...q, shape: q.shape.clone().mirror("YZ") }));
  const my = (ps) => ps.map((q) => ({ ...q, shape: q.shape.clone().mirror("XZ") }));
  const moved = (ps, x, y, z) => ps.map((q) => ({ ...q, shape: q.shape.clone().translate(x, y, z) }));
  const turned = (ps, deg, at, axis) => ps.map((q) => ({ ...q, shape: q.shape.clone().rotate(deg, at, axis) }));

  /** An engine: a bell with a lip, a dark throat, a hot disc deep inside and spokes across it. Opens to +z. */
  const engine = (x, y, z, r, len, n = 8) => {
    const bell = loft([{ z: z - len, pts: ngon(n, r * 0.82, x, y) }, { z: z - len * 0.35, pts: ngon(n, r, x, y) }, { z, pts: ngon(n, r * 0.9, x, y) }]);
    const bore = loft([{ z: z - len * 0.6, pts: ngon(n, r * 0.5, x, y) }, { z: z + 0.01, pts: ngon(n, r * 0.74, x, y) }]);
    return [
      ...P("metal", bell.cut(bore)),
      ...P("hot", along(ngon(n, r * 0.5, x, y), z - len * 0.6 - 0.02, z - len * 0.55)),
      ...P("dark", block(r * 1.3, r * 0.1, r * 0.12, x, y, z - len * 0.3), block(r * 0.1, r * 1.3, r * 0.12, x, y, z - len * 0.3)),
      ...P("paint", along(ngon(n, r * 1.08, x, y), z - len * 0.75, z - len * 0.62)),
    ];
  };

  /**
   * Machinery laid on a rectangle: boxes, tanks, pipes, vents in rows with gaps, dense
   * near the middle line. `map(u, v, h)` turns the patch's coordinates (metres, height
   * outward) into [x, y, z]; `axes` says which way u, v and the height point.
   */
  const greeble = (seed, W, D, o) => {
    const r = rng(seed), out = [], { at, u, v, n, size = 3, height = 1.4, density = 0.7, lights = 0.12 } = o;
    // a solid at patch coordinates: size (su, sv) and height h, on the surface
    const put = (cu, cv, su, sv, h, finish, lift = 0) => {
      const c = [0, 1, 2].map((i) => at[i] + u[i] * cu + v[i] * cv + n[i] * (h / 2 + lift));
      const dim = [0, 1, 2].map((i) => Math.abs(u[i]) * su + Math.abs(v[i]) * sv + Math.abs(n[i]) * h);
      out.push({ shape: R.makeBaseBox(dim[0], dim[1], dim[2]).translate(c[0], c[1], c[2] - dim[2] / 2), finish });
    };
    for (let cv = -D / 2; cv < D / 2 - size * 0.4;) {
      const sv = size * (0.5 + r() * 0.9);
      for (let cu = -W / 2; cu < W / 2 - size * 0.4;) {
        const su = Math.min(size * (0.5 + r() * 1.3), W / 2 - cu), k = r();
        if (r() < density) {
          const h = height * (0.35 + r() * 0.9), mu = cu + su / 2, mv = cv + sv / 2, a = su * 0.86, b = sv * 0.84;
          if (k < 0.38) { put(mu, mv, a, b, h * 0.55, "paint"); put(mu, mv, a * 0.62, b * 0.6, h * 0.3, r() < 0.5 ? "metal" : "plate", h * 0.55); }
          else if (k < 0.56) for (let i = 0; i < 4; i++) put(cu + su * (0.14 + 0.24 * i), mv, su * 0.1, b, h * 0.8, "metal"); // fins
          else if (k < 0.72) { put(mu, mv, a, b * 0.3, h * 0.42, "dark"); put(mu, mv + b * 0.36, a, b * 0.16, h * 0.62, "metal"); put(mu, mv - b * 0.36, a, b * 0.16, h * 0.62, "metal"); }
          else if (k < 0.88) { put(mu, mv, a, b, h * 0.4, "plate"); if (r() < 0.6) put(mu + a * 0.2, mv, a * 0.25, b * 0.4, h * 0.9, "metal", h * 0.2); }
          else put(mu, mv, a * 0.4, b * 0.4, h * 1.7, "metal");
          if (r() < lights) put(mu, mv, a * 0.5, b * 0.12, h * 0.12, "glow", h * 0.86);
        }
        cu += su;
      }
      cv += sv;
    }
    return out;
  };
  /**
   * A solid through sections of 3D points, every face flat: a loft would give curved patches, which
   * mesh into thousands of triangles. Sections have the same number of points, in the same order.
   */
  const solid = (secs) => {
    const m = secs[0].length, f = [], sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const face = (...q) => { q = q.filter((v, i) => Math.hypot(...sub(v, q[(i + 1) % q.length])) > 1e-4); if (q.length > 2) f.push(R.makePolygon(q)); };
    const cap = (q) => { const n = cross(sub(q[1], q[0]), sub(q[2], q[0])); if (q.length > 3 && q.some((v) => Math.abs(dot(n, sub(v, q[0]))) > 1e-6 * Math.hypot(...n))) for (let i = 1; i < q.length - 1; i++) face(q[0], q[i], q[i + 1]); else face(...q); };
    cap(secs[0]); cap(secs[secs.length - 1]);
    for (let k = 1; k < secs.length; k++) for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, a = secs[k - 1][i], b = secs[k - 1][j], c = secs[k][j], d = secs[k][i], n = cross(sub(b, a), sub(c, a));
      if (Math.abs(dot(n, sub(d, a))) < 1e-6 * Math.hypot(...n)) face(a, b, c, d); else { face(a, b, c); face(a, c, d); }
    }
    return R.makeSolid(f);
  };
  /** The same for cross-sections along z, as loft() takes them: [{ z, pts: [[x, y], …] }, …]. */
  const hull = (secs) => solid(secs.map((s) => s.pts.map(([x, y]) => [x, y, s.z])));
  /** The four corners of face i (from point i to i + 1) of such a hull between sections k and k + 1: u runs round the hull, v along z. */
  const faceOf = (secs, k, i) => { const j = (i + 1) % secs[k].pts.length, at = (s, n) => [...secs[s].pts[n], secs[s].z]; return [at(k, i), at(k, j), at(k + 1, j), at(k + 1, i)]; };
  /**
   * A plate laid on a face [a, b, c, d]: `h` proud of it on the side away from `from`, its outline either
   * [u0, u1, v0, v1] or a list of [u, v] (0…1 each: a → b is u, a → d is v), its rim bevelled by `bev`.
   */
  const slab = (q, uv, h, { from = [0, 0, 0], bev = 0, sink = h } = {}) => {
    const pts = Array.isArray(uv[0]) ? uv : [[uv[0], uv[2]], [uv[1], uv[2]], [uv[1], uv[3]], [uv[0], uv[3]]];
    const mix = (u, v) => [0, 1, 2].map((i) => (q[0][i] * (1 - u) + q[1][i] * u) * (1 - v) + (q[3][i] * (1 - u) + q[2][i] * u) * v);
    const B = pts.map(([u, v]) => mix(u, v)), mid = [0, 1, 2].map((i) => B.reduce((a, p) => a + p[i], 0) / B.length);
    const d1 = q[2].map((v, i) => v - q[0][i]), d2 = q[3].map((v, i) => v - q[1][i]);
    let n = [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]]; const l = Math.hypot(...n), side = n.reduce((a, v, i) => a + v * (mid[i] - from[i]), 0) < 0 ? -1 : 1; n = n.map((v) => (v / l) * side);
    const lift = (P0, t) => P0.map((p) => p.map((v, i) => v + n[i] * t));
    const inset = B.map((p) => { const d = p.map((v, i) => mid[i] - v), r = Math.hypot(...d) || 1; return p.map((v, i) => v + (d[i] / r) * bev * 1.4); });
    return solid(bev > 0 ? [lift(B, -sink), lift(B, h - bev), lift(inset, h)] : [lift(B, -sink), lift(B, h)]);
  };
  return { ...H, rng, P, block, cyl, tube, mx, my, moved, turned, engine, greeble, solid, hull, faceOf, slab };
}
