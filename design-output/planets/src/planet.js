// A planet is a small spec. resolve() turns it into everything the renderer
// needs: presets fill what the spec leaves out, and physics derives the rest
// (orbital periods from distances, ring gaps from moon resonances, the air's
// colour from its scattering, storm placement from the seed).

import { K, NB } from "./shader.js";

// ---------------------------------------------------------------- presets
// A type is only a preset: every field can be overridden in the spec.
export const PRESETS = {
  terran: {
    body: "rock", sea: 0.66, plates: 10, mountains: 0.75, warp: 0.5, temp: 0.55, wet: 0.55, liquid: "water",
    palette: { liquid: "#1f5a8a", low: "#557a3c", high: "#8c7b66", accent: "#c9b27f" },
    clouds: { cover: 0.45, kind: "water", speed: 1, storms: 1 },
    air: { density: 1, color: "rayleigh", height: 0.02 }, cities: 0, aurora: 0.35, day: 24, density: 5.5,
  },
  ocean: {
    body: "rock", sea: 0.94, plates: 16, mountains: 0.9, warp: 0.7, temp: 0.62, wet: 0.8, liquid: "water",
    palette: { liquid: "#16608f", low: "#4f8a3e", high: "#7b7262", accent: "#d8c79a" },
    clouds: { cover: 0.52, kind: "water", speed: 1.3, storms: 2 },
    air: { density: 1.1, color: "rayleigh", height: 0.022 }, cities: 0, aurora: 0.2, day: 18, density: 5,
  },
  desert: {
    body: "rock", sea: 0, plates: 8, mountains: 0.55, rifts: 0.7, dunes: 0.9, craters: 0.06, warp: 0.4, temp: 0.85, wet: 0.05,
    palette: { low: "#a2704a", high: "#6f4b37", accent: "#dda56c" },
    clouds: { cover: 0.12, kind: "dust", speed: 1.5, storms: 0 },
    air: { density: 0.45, color: "#e8a874", height: 0.02 }, aurora: 0, day: 25, density: 4,
  },
  ice: {
    body: "rock", sea: 0, plates: 0, mountains: 0.1, cracks: 0.85, craters: 0.12, warp: 0.3, temp: 2, wet: 0,
    palette: { low: "#e9eff2", high: "#c7d4dc", accent: "#9e5537" },
    clouds: { cover: 0 }, air: { density: 0 }, aurora: 0, day: 0, density: 3,
  },
  lava: {
    body: "rock", sea: 0.38, liquid: "lava", plates: 12, mountains: 0.9, volcanism: 0.5, warp: 0.6, temp: 2, wet: 0,
    palette: { liquid: "#ff7a2a", low: "#2c2522", high: "#41352d", accent: "#7a4026" },
    clouds: { cover: 0 }, air: { density: 0.35, color: "#c8845a", height: 0.02 }, aurora: 0, day: 30, density: 6,
  },
  volcanic: {
    body: "rock", sea: 0, plates: 0, mountains: 0.15, volcanism: 0.9, craters: 0, warp: 0.4, temp: 2, wet: 0,
    palette: { low: "#e2c45c", high: "#cfa64c", accent: "#b65a2e" },
    clouds: { cover: 0 }, air: { density: 0 }, aurora: 0, day: 0, density: 3.5,
  },
  barren: {
    body: "rock", sea: 0, plates: 0, mountains: 0.25, craters: 0.8, maria: 0.55, warp: 0.4, temp: 2, wet: 0,
    palette: { low: "#8e8a85", high: "#a6a19a", accent: "#7a756f" },
    clouds: { cover: 0 }, air: { density: 0 }, aurora: 0, day: 0, density: 3.3,
  },
  gas: {
    body: "gas", bands: 14, contrast: 0.7, turbulence: 0.7, wind: 1, pole: 0, ovals: 5,
    palette: { zone: "#ead9bd", belt: "#a2724d", pole: "#7e8090", storm: "#c4633f" },
    storms: [], air: { density: 0.25, color: "rayleigh", height: 0.012 }, aurora: 0.4, day: 10, density: 1.3,
  },
  // stars: temperature sets the colour (a black body); the rest is how active it is
  star: {
    body: "star", temp: 5800, spots: 0.5, granulation: 1, activity: 0.6, corona: 1, limb: 0.6, day: 600, density: 1.4,
  },
  icegiant: {
    body: "gas", bands: 6, contrast: 0.3, turbulence: 0.35, wind: 1.8, pole: 0, ovals: 2,
    palette: { zone: "#86c8e6", belt: "#4f93c4", pole: "#3d70a6", storm: "#22427a" },
    storms: [], air: { density: 0.45, color: "rayleigh", height: 0.015 }, aurora: 0.25, day: 16, density: 1.6,
  },
};

// ---------------------------------------------------------------- helpers
const lin = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.pow(c / 255, 2.2));
};
const deg = Math.PI / 180;
// a small seeded random stream (mulberry32): the same spec gives the same world
export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function merge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && base[k] && typeof base[k] === "object" ? merge(base[k], v) : v;
  }
  return out;
}
// colour of a star from its temperature (same fit as the shader), linear, brightest channel 1
export function starColor(T) {
  T = Math.min(Math.max(T, 1000), 40000) / 100;
  const c = (x) => Math.min(Math.max(x, 0), 255) / 255;
  const r = T <= 66 ? 1 : c(329.7 * Math.pow(T - 60, -0.1332));
  const g = T <= 66 ? c(99.47 * Math.log(T) - 161.1) : c(288.1 * Math.pow(T - 60, -0.0755));
  const b = T >= 66 ? 1 : T <= 19 ? 0 : c(138.5 * Math.log(T - 10) - 305);
  const v = [r, g, b].map((x) => Math.pow(x, 2.2));
  const m = Math.max(...v);
  return v.map((x) => x / m);
}

// ---------------------------------------------------------------- resolve
// Body: a planet or a moon, as a full parameter set.
function resolveBody(spec, isMoon) {
  const type = spec.type || "terran";
  const pre = PRESETS[type];
  if (!pre) throw new Error(`unknown type "${type}" (one of ${Object.keys(PRESETS).join(", ")})`);
  const b = merge(pre, spec);
  b.type = type;
  b.seed = (spec.seed ?? 1) | 0;
  if (isMoon && spec.air === undefined) b.air = { density: 0 };
  if (isMoon && spec.clouds === undefined) b.clouds = { cover: 0 };
  return b;
}

export function resolve(spec) {
  const planet = resolveBody(spec, false);
  const star = planet.body === "star"
    ? { temp: planet.temp, size: 0.02, system: true }
    : { temp: spec.star?.temp ?? 5600, size: spec.star?.size ?? 0.008 };
  // a body's own day sets the moons' speeds only through its density: P = P0·d^1.5
  const P0 = 3.3 / Math.sqrt(planet.density); // hours, for a distance in planet radii
  const moons = (spec.moons || []).slice(0, NB - 1).map((m, i) => {
    const mb = resolveBody(m, true);
    const r = rng(mb.seed * 31 + i);
    return {
      ...mb,
      size: m.size ?? 0.2,
      dist: m.dist ?? 3,
      incl: (m.incl ?? (r() - 0.5) * 6) * deg,
      phase: (m.phase ?? r() * 360) * deg,
      period: P0 * Math.pow(m.dist ?? 3, 1.5),
      bite: m.bite || null,
    };
  });
  // the ring's structure: gaps where moons orbit inside it, and at the
  // resonances of moons outside it (the Cassini division is Mimas' 2:1)
  let ring = null;
  if (spec.rings) {
    const R = merge({ inner: 1.3, outer: 2.2, opacity: 0.9, color: "#d8c6a2", seed: planet.seed + 7, spokes: 0.4 }, spec.rings);
    const gaps = [];
    for (const m of moons) {
      if (m.dist > R.inner && m.dist < R.outer) gaps.push([m.dist, 0.006 + m.size * 1.6, 1, 0]);
      for (const [ratio, k] of [[2, 1], [1.5, 0.45], [3, 0.35]]) {
        const rr = m.dist * Math.pow(1 / ratio, 2 / 3);
        if (rr > R.inner && rr < R.outer) gaps.push([rr, (0.004 + m.size * 0.9) * k, 0.92, 0]);
      }
    }
    for (const g of R.gaps || []) gaps.push([g[0], g[1], g[2] ?? 1, 0]);
    gaps.sort((a, b) => b[1] - a[1]);
    ring = { ...R, gaps: gaps.slice(0, 6), rgb: lin(R.color) };
  }
  // storms: explicit ones from the spec, the rest placed by the seed
  const rs = rng(planet.seed * 17 + 3);
  const storms = [];
  if (planet.body === "gas") {
    for (const s of planet.storms || []) {
      storms.push({ lat: s.lat * deg, lon: (s.lon ?? rs() * 360) * deg, size: (s.size ?? 6) * deg, spin: s.spin ?? (s.lat < 0 ? 1 : -1), rgb: lin(s.color || planet.palette.storm), kind: 1 });
    }
    // a string of small white ovals along one band
    const ovLat = (rs() < 0.5 ? -1 : 1) * (28 + rs() * 14);
    for (let i = 0; i < (planet.ovals || 0) && storms.length < 8; i++) {
      storms.push({ lat: (ovLat + (rs() - 0.5) * 3) * deg, lon: (i * 360 / planet.ovals + rs() * 20) * deg, size: (1.3 + rs() * 1.3) * deg, spin: ovLat < 0 ? 1 : -1, rgb: lin(planet.palette.zone).map((c) => c * 1.12), kind: 1 });
    }
  } else if (planet.clouds?.cover > 0) {
    for (let i = 0; i < (planet.clouds.storms || 0); i++) {
      const lat = (rs() < 0.5 ? -1 : 1) * (12 + rs() * 16);
      storms.push({ lat: lat * deg, lon: rs() * 360 * deg, size: (6 + rs() * 5) * deg, spin: lat > 0 ? 1 : -1, rgb: [1, 1, 1], kind: 0 });
    }
  }
  // belts: a ring of rocks, or the debris of a broken moon along its orbit
  const belts = [];
  if (spec.belt) belts.push({ ...merge({ inner: 2.4, outer: 3.4, count: 1500, thick: 0.05, size: 0.012, seed: 5 }, spec.belt) });
  moons.forEach((m, i) => {
    if (m.bite?.debris) belts.push({ arc: m, count: m.bite.debris, size: m.size * 0.022, seed: m.seed + 100 + i });
  });
  const tilt = (spec.tilt ?? 0) * deg;
  return { spec, planet, moons, ring, storms, belts, star, P0, tilt, view: merge({ dist: 3.4, yaw: 30, pitch: 12, fov: 34, sun: [70, 10], target: [0, 0, 0], exposure: planet.body === "star" ? 0.75 : 1.4 }, spec.view) };
}

// ---------------------------------------------------------------- packing
// K vec4 per body; the layout the shader reads with P(b, k)
export function packBody(b, out, o, seaT) {
  const set = (k, a, bb, c, d) => { out.set([a, bb, c, d], o + k * 4); };
  const pal = b.palette;
  if (b.body === "star") {
    set(0, 2, b.seed, b.temp, b.spots);
    set(1, b.granulation, b.activity, b.corona, b.limb);
    return;
  }
  if (b.body === "gas") {
    const air = b.air || {};
    set(0, 1, b.seed, 0, 0);
    set(4, air.height || 0.012, air.density || 0, 0, 0);
    set(5, ...lin(pal.zone), 0);
    set(6, ...lin(pal.belt), 0);
    set(7, ...lin(pal.pole), b.aurora || 0);
    set(8, ...lin(pal.storm), 0);
    set(9, b.bands, b.contrast, b.turbulence, b.wind);
    set(10, ...airBeta(air), b.pole || 0);
    return;
  }
  const liquid = b.sea > 0 ? (b.liquid === "lava" ? 1 : 0) : 2;
  const plates = b.plates > 0 ? Math.sqrt(b.plates / 7.5) : 0;
  const air = b.air || {};
  const cl = b.clouds || {};
  set(0, 0, b.seed, seaT, plates);
  set(1, b.mountains || 0, b.warp ?? 0.5, b.craters || 0, b.cracks || 0);
  set(2, b.temp ?? 0.5, b.wet ?? 0.5, b.dunes || 0, b.volcanism || 0);
  set(3, cl.cover || 0, cl.kind === "dust" ? 1 : 0, cl.speed ?? 1, b.cities || 0);
  set(4, air.height || 0.02, air.density || 0, b.rifts || 0, b.locked ? 1 : 0);
  set(5, ...lin(pal.liquid || "#1f5a8a"), liquid);
  set(6, ...lin(pal.low), b.maria || 0);
  set(7, ...lin(pal.high), b.aurora || 0);
  set(8, ...lin(pal.accent), Math.min(Math.max(1.05 - (b.sea || 0), 0.05), 0.95));
  set(9, 0, 0, 0, 0);
  set(10, ...airBeta(air), 0);
  if (b.bite) {
    const d = b.bite.dir || [1, 0.25, 0.1];
    const l = Math.hypot(...d);
    set(11, d[0] / l, d[1] / l, d[2] / l, b.bite.radius ?? 0.6);
  } else set(11, 0, 0, 0, 0);
}
// how the air scatters: Rayleigh (blue, by 1/λ⁴) or a haze of a given colour
function airBeta(air) {
  if (!air || !air.density) return [0, 0, 0];
  if (!air.color || air.color === "rayleigh") return [0.175, 0.41, 1];
  const c = lin(air.color);
  const m = Math.max(...c);
  return c.map((x) => x / m);
}

// world -> planet frame (y = spin axis), column-major for uniformMatrix3fv
export function tiltMatrix(tilt, node = 0.5) {
  const ct = Math.cos(tilt), st = Math.sin(tilt), cn = Math.cos(node), sn = Math.sin(node);
  // planet axes in world coordinates: tip the spin axis by `tilt` toward the node direction
  const Y = [st * cn, ct, st * sn];
  let X = [cn * ct, -st, sn * ct];
  const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
  X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]];
  const n = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const [x, y, z] = [n(X), n(Y), n(Z)];
  // rows are the planet axes; column-major array
  return new Float32Array([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]);
}
export const mulT = (m, v) => [ // transpose(m) * v: planet frame -> world
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];

// where everything is at hour t
export function stateAt(sys, t) {
  const M = tiltMatrix(sys.tilt);
  const pos = [[0, 0, 0, 1]];
  const spin = [sys.planet.day ? (t / sys.planet.day) * Math.PI * 2 : 0];
  for (const m of sys.moons) {
    const th = m.phase + (t / m.period) * Math.PI * 2;
    const loc = [m.dist * Math.cos(th), m.dist * Math.sin(th) * Math.sin(m.incl), m.dist * Math.sin(th) * Math.cos(m.incl)];
    const w = mulT(M, loc);
    pos.push([w[0], w[1], w[2], m.size]);
    spin.push(m.day ? (t / m.day) * Math.PI * 2 : th + Math.PI); // tidally locked: one face to the planet
  }
  return { M, pos, spin };
}

export { K, NB };
