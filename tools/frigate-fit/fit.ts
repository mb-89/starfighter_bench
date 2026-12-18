// fit.ts — fit the armour plates (frigate-layout.ts) to the bow the player SEES.
//
// The plates are spheres; the bow is flat faces and swept wedges. A straight round
// must spark ON the visible plating: not metres inside it (the spark is hidden),
// not in empty space beside it (an invisible wall), and never in front of a
// turret or the bared core. This file scores a set of plates against the depth
// map bow.ts measures off the real model — with the eye shut and with it open,
// because the lids are plating too and they move — and improves the set by annealing.
import { FRIGATE } from "../../src/frigate-layout.ts";
import { depthMap, TURRET0, LID_UP, LID_DOWN, type DepthMap } from "./bow.ts";

export interface Plate { x: number; y: number; z: number; r: number; }

const TRACER = 0.7; // collision.ts: a gatling round is this fat
const FUSE = 6; // T.artilleryFuseRadius
const EYE_W = 7.7, EYE_H = 7.4; // the aperture (render/models/frigate.ts)
const OWN = 0.85; // share of a part's radius inside which a gatling round belongs to the part…
const OWN_SHELL = 0.6; // …and a shell's fuse
const PIT = 4; // inside the open aperture nothing may spark shallower than this (the socket is a hole)

export interface Field {
  step: number; x0: number; y0: number; cols: number; rows: number;
  /** per cell: target depth (solid hull), NaN = don't care, Infinity = must stay empty */
  want: Float32Array;
  /** per empty cell: how far from the nearest solid hull (0 elsewhere) */
  out: Float32Array;
  /** per cell: front of the part (core / turret) that owns it for a gatling round, or Infinity */
  part: Float32Array;
  /** …and the depth at which that part's shell fuse trips, or Infinity */
  partFuse: Float32Array;
  /** per cell: 1 = the open aperture (a plate may not spark shallower than PIT there) */
  pit: Uint8Array;
}

function sphereFront(cx: number, cy: number, cz: number, R: number, x: number, y: number): number {
  const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
  return d2 >= R * R ? Infinity : cz - Math.sqrt(R * R - d2);
}

/** The bow as a round meets it, with the eye `shutter` open (0 = sealed … 1 = bared) and its turrets standing or shot away. */
export function field(step: number, shutter: number, turrets = true): Field {
  const F = FRIGATE;
  const lift = shutter * F.shutterTravel;
  // turret heads come off (plate what is under them); the lids are where the shutter puts them
  const m: DepthMap = depthMap(step, 60, (p) => p >= TURRET0, (p) => (p === LID_UP ? lift : p === LID_DOWN ? -lift : 0));
  const { cols, rows, x0, y0 } = m;
  const n = cols * rows;
  const want = new Float32Array(n), out = new Float32Array(n), part = new Float32Array(n).fill(Infinity), partFuse = new Float32Array(n).fill(Infinity);
  const pit = new Uint8Array(n);
  const solid = new Uint8Array(n);
  const reach = Math.max(1, Math.round(1 / step)); // a cell is solid hull if the hull is at least ~2 u across there
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    let all = m.z[j * cols + i] !== Infinity;
    for (let dj = -reach; dj <= reach && all; dj += reach) for (let di = -reach; di <= reach && all; di += reach) {
      const jj = j + dj, ii = i + di;
      if (jj < 0 || ii < 0 || jj >= rows || ii >= cols || m.z[jj * cols + ii] === Infinity) all = false;
    }
    solid[j * cols + i] = all ? 1 : 0;
  }
  // the core can be shot (and so must not be shadowed) once the shutters are open enough
  const parts = [...(shutter >= 0.5 ? [{ ...F.core, r: F.coreRadius }] : []), ...(turrets ? F.turrets.map((t) => ({ ...t, r: F.turretRadius })) : [])];
  const far = Math.ceil(8 / step);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, x = x0 + i * step, y = y0 + j * step;
    if (Math.abs(x) <= EYE_W && Math.abs(y) <= EYE_H && m.z[k] > 0.3) { want[k] = NaN; pit[k] = shutter > 0 ? 1 : 0; } // looking into the socket (sealed: only through the slit)
    else if (solid[k]) want[k] = m.z[k];
    else if (m.z[k] !== Infinity) want[k] = NaN; // a mast, a blade, an edge: too thin to matter either way
    else {
      let best = far * far + 1;
      for (let dj = -far; dj <= far; dj++) for (let di = -far; di <= far; di++) {
        const jj = j + dj, ii = i + di;
        if (jj < 0 || ii < 0 || jj >= rows || ii >= cols || !solid[jj * cols + ii]) continue;
        const d = di * di + dj * dj;
        if (d < best) best = d;
      }
      const dist = Math.sqrt(best) * step;
      if (dist <= 1.5) want[k] = NaN;
      else { want[k] = Infinity; out[k] = Math.min(8, dist); }
    }
    for (const p of parts) {
      // a part owns the shots aimed at its middle: a round grazing a turret's rim really does strike the pedestal first
      const d2 = (x - p.x) ** 2 + (y - p.y) ** 2;
      if (d2 <= (p.r * OWN) ** 2) part[k] = Math.min(part[k], sphereFront(p.x, p.y, p.z, p.r + TRACER, x, y));
      if (d2 <= (p.r * OWN_SHELL) ** 2) partFuse[k] = Math.min(partFuse[k], sphereFront(p.x, p.y, p.z, p.r + FUSE, x, y));
    }
  }
  return { step, x0, y0, cols, rows, want, out, part, partFuse, pit };
}

export interface Score {
  cost: number; solid: number; good: number; holes: number; deep: number; proud: number; floaters: number; worstFloat: number;
  stolen: number; fuseStolen: number; meanErr: number;
}

/** Mirror the half-set (x ≥ 0; x = 0 stays single) into the full plate list. */
export function mirror(half: Plate[]): Plate[] {
  return half.flatMap((p) => (p.x === 0 ? [p] : [{ ...p, x: -p.x }, p]));
}

/** The shutter plates where the eye being `shutter` open puts them: the upper lid's go up, the lower lid's down. */
export function slid(shutters: Plate[], shutter: number): Plate[] {
  const lift = shutter * FRIGATE.shutterTravel;
  return shutters.map((p) => ({ ...p, y: p.y + (p.y >= 0 ? lift : -lift) }));
}

export function score(f: Field, plates: Plate[]): Score {
  const s: Score = { cost: 0, solid: 0, good: 0, holes: 0, deep: 0, proud: 0, floaters: 0, worstFloat: 0, stolen: 0, fuseStolen: 0, meanErr: 0 };
  const { cols, rows, x0, y0, step } = f;
  let errSum = 0, errN = 0;
  for (let j = 0; j < rows; j++) {
    const y = y0 + j * step;
    for (let i = 0; i < cols; i++) {
      const x = x0 + i * step, k = j * cols + i;
      let h = Infinity, hf = Infinity;
      for (let q = 0; q < plates.length; q++) {
        const p = plates[q];
        const d2 = (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y);
        const R = p.r + TRACER;
        if (d2 < R * R) { const z = p.z - Math.sqrt(R * R - d2); if (z < h) h = z; }
        const Rf = p.r + FUSE;
        if (d2 < Rf * Rf) { const z = p.z - Math.sqrt(Rf * Rf - d2); if (z < hf) hf = z; }
      }
      // never in front of a part
      if (f.part[k] !== Infinity && h < f.part[k] + 0.3) { s.cost += 200 + 40 * (f.part[k] + 0.3 - h); s.stolen++; }
      if (f.partFuse[k] !== Infinity && hf < f.partFuse[k] - 0.1) { s.cost += 20 + 10 * (f.partFuse[k] - 0.1 - hf); s.fuseStolen++; }
      // nothing sparks in the mouth of the open aperture
      if (f.pit[k] && h < PIT) { s.cost += 12 + 3 * (PIT - h); s.floaters++; }
      const want = f.want[k];
      if (want !== want) continue; // NaN: don't care
      if (want === Infinity) {
        if (h !== Infinity) { s.cost += 4 + (f.out[k] - 1.5); s.floaters++; if (f.out[k] > s.worstFloat) s.worstFloat = f.out[k]; }
        continue;
      }
      s.solid++;
      if (f.part[k] !== Infinity && f.part[k] < want + 2) { s.good++; continue; } // the part itself covers this bit of hull
      if (h === Infinity) { s.cost += 3; s.holes++; continue; }
      const e = h - want;
      errSum += Math.abs(e); errN++;
      if (e > 0) { s.cost += Math.min(3, (e / 1.5) * (e / 1.5)); if (e > 2.6) s.deep++; else s.good++; }
      else { s.cost += Math.min(6, (e / 2.5) * (e / 2.5)); if (e < -3) s.proud++; else s.good++; }
    }
  }
  s.meanErr = errN ? errSum / errN : 0;
  return s;
}

/** A character map of the fit: letters = plate struck (upper case = too deep), o = hole, ! = floater, C/T = part, ^ = proud, : = the open socket. */
export function picture(f: Field, plates: Plate[], every = 2): string {
  const { cols, rows, x0, y0, step } = f;
  const lines: string[] = [];
  const skip = Math.max(1, Math.round(every / step));
  for (let j = rows - 1; j >= 0; j -= skip) {
    const y = y0 + j * step;
    if (y > 24 || y < -24) continue;
    let row = "";
    for (let i = 0; i < cols; i += skip) {
      const x = x0 + i * step, k = j * cols + i;
      let h = Infinity, who = -1;
      for (let q = 0; q < plates.length; q++) {
        const p = plates[q];
        const z = sphereFront(p.x, p.y, p.z, p.r + TRACER, x, y);
        if (z < h) { h = z; who = q; }
      }
      const want = f.want[k];
      let ch = f.pit[k] ? ":" : ".";
      if (f.part[k] !== Infinity && f.part[k] <= h) ch = Math.hypot(x, y) < 7 ? "C" : "T";
      else if (who >= 0 && !(f.pit[k] && h >= PIT)) {
        ch = "abcdefghijklmnopqrstuvwxyz"[who % 26];
        if (want === Infinity || f.pit[k]) ch = "!";
        else if (want === want) { const e = h - want; if (e > 2.6) ch = ch.toUpperCase(); else if (e < -3) ch = "^"; }
      } else if (want === want && want !== Infinity) ch = "o";
      row += ch;
    }
    lines.push(`${String(y).padStart(4)} ${row}`);
  }
  return lines.join("\n");
}

export function describe(name: string, f: Field, plates: Plate[]): string {
  const s = score(f, plates);
  const pct = (v: number) => `${((v / Math.max(1, s.solid)) * 100).toFixed(1)}%`;
  return `${name}: ${plates.length} plates · cost ${s.cost.toFixed(0)} · on the surface ${pct(s.good)} · holes ${pct(s.holes)} · too deep ${pct(s.deep)} · proud ${pct(s.proud)} · ` +
    `sparks in empty space ${s.floaters} cells (worst ${s.worstFloat.toFixed(1)} u out) · shots stolen from a part ${s.stolen} · shells ${s.fuseStolen} · mean |error| ${s.meanErr.toFixed(2)} u`;
}

/** The two states the plating is judged in: sealed and bared. */
export interface Fields { shut: Field; open: Field; }
export function fields(step: number): Fields {
  return { shut: field(step, 0), open: field(step, 1) };
}

export function cost(f: Fields, half: Plate[], shutters: Plate[]): number {
  const fixed = mirror(half);
  return score(f.shut, fixed.concat(slid(shutters, 0))).cost + score(f.open, fixed.concat(slid(shutters, 1))).cost;
}

// ── annealing ───────────────────────────────────────────────────────────────

/** mulberry32: the fit must be repeatable. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function anneal(f: Fields, start: Plate[], shutters: Plate[], iterations: number, seed = 1, heat = 1.5): Plate[] {
  const rand = rng(seed);
  const gauss = () => (rand() + rand() + rand() + rand() - 2) * 0.87;
  const cur = start.map((p) => ({ ...p }));
  let curCost = cost(f, cur, shutters);
  let best = cur.map((p) => ({ ...p })), bestCost = curCost;
  for (let it = 0; it < iterations; it++) {
    const t = 1 - it / iterations;
    const temp = heat * t * t + 0.01;
    const sigma = 0.15 + 1.6 * t;
    const q = Math.floor(rand() * cur.length);
    const old = cur[q];
    const p = { ...old };
    const what = Math.floor(rand() * 5);
    if (what === 0 || what === 4) { if (old.x !== 0) p.x = Math.max(1, p.x + gauss() * sigma); }
    if (what === 1 || what === 4) p.y += gauss() * sigma;
    if (what === 2 || what === 4) p.z += gauss() * sigma;
    if (what === 3 || what === 4) p.r = Math.min(16, Math.max(2, p.r + gauss() * sigma * 0.6));
    cur[q] = p;
    const c = cost(f, cur, shutters);
    if (c <= curCost || rand() < Math.exp((curCost - c) / temp)) {
      curCost = c;
      if (c < bestCost) { bestCost = c; best = cur.map((v) => ({ ...v })); }
    } else cur[q] = old;
  }
  return best;
}

export const round1 = (ps: Plate[]): Plate[] => ps.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, z: Math.round(p.z * 10) / 10, r: Math.round(p.r * 10) / 10 }));
