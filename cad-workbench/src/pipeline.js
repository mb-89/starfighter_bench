// pipeline.js — model → parts with meshes → export. Plain JS: the page and the
// Node tools run the same code, so what the agent renders and exports is what
// the person sees.
//
// A model file exports `model`:
//   { name, units, params: [{ id, label, group, min, max, step, def, unit?, note? }],
//     poses: [{ id, label, def }],
//     build(R, p) → { parts: [Part], sketches?: [Sketch] } }
// Part:   { id, label, shape | shapes, finish?, color?, parent?, motions?, params?, drag? }
//   finish: "paint" | "stripe" | "metal" | "dark" | "glass" | "glow"
//   glow: { pose, finish, range? }: that finish of the part glows as much as the pose says (heat, ready lights)
//   motions: [{ pose, range?, rotate: { axis, pivot, from, to } } | { pose, range?, move: [x,y,z] }
//            | { pose, scale: { pivot, from: [x,y,z], to: [x,y,z] } }]   (radians, metres)
//   drag: { x | y | z: { id, k, side? } }   dragging the part along an axis moves slider id
// Sketch: { id, label, view: "side" | "top" | "front", at?, pts: [[u, v]], closed?,
//           handles: [{ i, u?: { id, k }, v?: { id, k } }] }
//   side view (u, v) = (z, y); top (x, z); front (x, y).

export const FORMAT = "cad-workbench/mesh";

export function defaults(model) {
  return Object.fromEntries([...model.params, ...(model.poses ?? [])].map((p) => [p.id, p.def]));
}

/** Clamp and round a value to its parameter's range and step. */
export function fit(model, id, v) {
  const p = model.params.find((x) => x.id === id) ?? (model.poses ?? []).find((x) => x.id === id);
  if (!p) return v;
  const min = p.min ?? 0, max = p.max ?? 1, step = p.step ?? 0.01;
  return +Math.min(max, Math.max(min, Math.round(v / step) * step)).toFixed(6);
}

/**
 * Build the model with values p. Each part is meshed on its own; one part that
 * fails does not stop the others (its error is reported with it).
 */
export function build(R, model, p, opt = {}) {
  const t0 = now();
  const tol = opt.tolerance ?? 0.01, ang = opt.angularTolerance ?? 12;
  let out;
  try {
    out = model.build(R, p);
  } catch (e) {
    return { parts: [], sketches: [], ms: Math.round(now() - t0), errors: [{ part: "(build)", error: msg(e) }], triangles: 0 };
  }
  const tBuild = now();
  const parts = [], errors = [];
  let triangles = 0;
  const cache = opt.cache; // Map part id → { key, mesh }, kept between builds
  let reused = 0;
  for (const part of out.parts ?? []) {
    try {
      const key = part.make ? JSON.stringify((part.uses ?? Object.keys(p)).map((id) => p[id])) : null;
      const hit = key !== null && cache?.get(part.id);
      if (hit && hit.key === key) {
        const { make, uses, ...def } = part;
        parts.push({ ...def, mesh: hit.mesh });
        triangles += hit.mesh.index.length / 3;
        reused++;
        continue;
      }
      if (part.make) part.pieces = part.make();
      const list = (part.pieces ?? part.shapes ?? (part.shape ? [part.shape] : []))
        .map((q) => (q && q.shape ? q : { shape: q }))
        .map((q) => ({ shape: q.shape, finish: q.finish ?? part.finish ?? "paint" }));
      const meshes = list.map((q) => ({ ...meshOf(q.shape, tol, ang), finish: q.finish }));
      const mesh = merge(meshes);
      triangles += mesh.index.length / 3;
      const { shape, shapes: _s, pieces: _p, make: _m, uses: _u, ...def } = part;
      parts.push({ ...def, mesh });
      if (key !== null && cache) cache.set(part.id, { key, mesh });
    } catch (e) {
      errors.push({ part: part.id, error: msg(e) });
    }
  }
  return {
    parts, sketches: out.sketches ?? [], exhausts: out.exhausts ?? [], errors, triangles, reused,
    ms: Math.round(now() - t0), msModel: Math.round(tBuild - t0), msMesh: Math.round(now() - tBuild),
  };
}

function meshOf(shape, tolerance, angularTolerance) {
  const m = shape.mesh({ tolerance, angularTolerance });
  const e = shape.meshEdges({ tolerance, angularTolerance });
  return {
    position: new Float32Array(m.vertices), normal: new Float32Array(m.normals),
    index: new Uint32Array(m.triangles), edges: new Float32Array(e.lines),
  };
}

/** One mesh from several; `groups` lists [first index, index count, finish] per piece, same finishes joined. */
function merge(list) {
  const n = (k) => list.reduce((a, m) => a + m[k].length, 0);
  const out = { position: new Float32Array(n("position")), normal: new Float32Array(n("normal")), index: new Uint32Array(n("index")), edges: new Float32Array(n("edges")) };
  let pv = 0, pi = 0, pe = 0;
  for (const m of list) {
    out.position.set(m.position, pv);
    out.normal.set(m.normal, pv);
    const base = pv / 3;
    for (let i = 0; i < m.index.length; i++) out.index[pi + i] = m.index[i] + base;
    out.edges.set(m.edges, pe);
    pv += m.position.length; pi += m.index.length; pe += m.edges.length;
  }
  // regroup the triangles by finish, so a part draws with one call per finish
  const byFinish = new Map();
  let at = 0;
  for (const m of list) {
    const tri = out.index.subarray(at, at + m.index.length);
    at += m.index.length;
    if (!byFinish.has(m.finish)) byFinish.set(m.finish, []);
    byFinish.get(m.finish).push(tri);
  }
  const index = new Uint32Array(out.index.length), groups = [];
  let k = 0;
  for (const [finish, tris] of byFinish) {
    const start = k;
    for (const t of tris) { index.set(t, k); k += t.length; }
    groups.push({ start, count: k - start, finish });
  }
  out.index = index;
  out.groups = groups;
  return out;
}

// ── motions: plain 4×4 matrices, column-major (three.js Matrix4.fromArray order) ──

const I4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
const T = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const S = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
function Rot(axis, a) {
  const l = Math.hypot(...axis) || 1, [x, y, z] = axis.map((v) => v / l), c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0, 0, 0, 0, 1];
}
const lerp = (a, b, t) => a + (b - a) * t;

/** A part's own transform for pose values q (its parent's comes on top). */
/** How far along a motion (or a glow) is: its pose's value, or, with `range: [a, b]`, that value
 *  read from a to b, so one pose can run several motions one after another. */
export function poseT(m, q) {
  const v = q[m.pose] ?? 0, [a, b] = m.range ?? [0, 1];
  return Math.min(1, Math.max(0, (v - a) / (b - a || 1)));
}

export function motionMatrix(motions, q) {
  let M = I4();
  for (const m of motions ?? []) {
    const t = poseT(m, q);
    let X;
    if (m.rotate) {
      const p = m.rotate.pivot ?? [0, 0, 0];
      X = mul(T(...p), mul(Rot(m.rotate.axis, lerp(m.rotate.from ?? 0, m.rotate.to ?? 0, t)), T(-p[0], -p[1], -p[2])));
    } else if (m.move) X = T(m.move[0] * t, m.move[1] * t, m.move[2] * t);
    else if (m.scale) {
      const p = m.scale.pivot ?? [0, 0, 0], f = m.scale.from ?? [1, 1, 1], to = m.scale.to ?? [1, 1, 1];
      X = mul(T(...p), mul(S(lerp(f[0], to[0], t), lerp(f[1], to[1], t), lerp(f[2], to[2], t)), T(-p[0], -p[1], -p[2])));
    } else continue;
    M = mul(X, M);
  }
  return M;
}

// ── export: one JSON file per model, meshes as base64 ──

export function exportJSON(model, file, built, values) {
  return {
    format: FORMAT, v: 1,
    model: file, name: model.name, units: model.units ?? "m", at: Date.now(),
    params: Object.fromEntries(model.params.map((p) => [p.id, values[p.id]])),
    poses: (model.poses ?? []).map((p) => ({ id: p.id, label: p.label, def: p.def, value: values[p.id] })),
    modes: model.modes ?? [],
    exhausts: built.exhausts ?? [], // nozzles: { id, kind, at, dir, r, open?, rank? } (model units)
    palette: model.palette ? model.palette(values) : null, // finish → { h, s, l } (0…1)
    parts: built.parts.map((p) => ({
      id: p.id, label: p.label, parent: p.parent ?? null, finish: p.finish ?? "paint", color: p.color ?? null,
      motions: p.motions ?? [], glow: p.glow ?? null,
      position: b64(p.mesh.position), normal: b64(p.mesh.normal), index: b64(p.mesh.index),
      edges: b64(p.mesh.edges), groups: p.mesh.groups,
    })),
  };
}

export function b64(a) {
  const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  if (typeof Buffer !== "undefined") return Buffer.from(u).toString("base64");
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
const msg = (e) => String(e?.message ?? e).slice(0, 400);
