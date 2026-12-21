// models.ts — loads public/fleet/fleet.json (written by cad-workbench/tools/export-fleet.mjs)
// and turns each part into a geometry the hull material can draw. No scene here.
import * as THREE from "three";

interface PartFile { id: string; parent: string | null; min: number[]; max: number[]; pos: string; idx: string; wide: boolean; flags: string; groups: { start: number; count: number; finish: string }[] }
interface ModelFile { name: string; scale: number; wear: { panel?: number; windows?: number; edge?: number; grime?: number; relief?: number }; palette: Record<string, { h: number; s: number; l: number }>; mounts: { at: number[]; up: number[]; id?: string }[]; notes: Record<string, unknown>; parts: PartFile[] }
export interface FleetFile { format: string; models: Record<string, ModelFile> }
export interface FleetPart { id: string; parent: string | null; geo: THREE.BufferGeometry }
export interface FleetModel { name: string; scale: number; wear: ModelFile["wear"]; mounts: ModelFile["mounts"]; notes: Record<string, unknown>; parts: FleetPart[] }

// finish → metalness, roughness, glow
const FINISH: Record<string, [number, number, number]> = {
  paint: [0.25, 0.6, 0], plate: [0.12, 0.58, 0], stripe: [0.1, 0.55, 0], metal: [0.85, 0.4, 0], dark: [0.6, 0.85, 0], glow: [0, 1, 1], hot: [0, 1, 1.5], heat: [0, 1, 1],
};
const bytes = (b64: string) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
const FAR = 1e4;

function geometry(p: PartFile, palette: ModelFile["palette"]): THREE.BufferGeometry {
  const q = new Int16Array(bytes(p.pos)), I = p.wide ? new Uint32Array(bytes(p.idx)) : new Uint16Array(bytes(p.idx)), F = new Uint8Array(bytes(p.flags));
  const n = I.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), surf = new Float32Array(n * 4), edge = new Float32Array(n * 3);
  const at = (v: number, k: number) => p.min[k] + ((q[v * 3 + k] + 32767) / 65534) * (p.max[k] - p.min[k]);
  const c = new THREE.Color();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  for (const g of p.groups) {
    const h = palette[g.finish] ?? { h: 0, s: 0, l: 0.4 }, s = FINISH[g.finish] ?? [0.2, 0.6, 0];
    c.setHSL(h.h, h.s, h.l);
    for (let i = g.start; i < g.start + g.count; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; surf[i * 4] = 0; surf[i * 4 + 1] = s[0]; surf[i * 4 + 2] = s[1]; surf[i * 4 + 3] = s[2]; }
  }
  for (let t = 0; t < n / 3; t++) {
    const [i0, i1, i2] = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
    a.set(at(i0, 0), at(i0, 1), at(i0, 2)); b.set(at(i1, 0), at(i1, 1), at(i1, 2)); d.set(at(i2, 0), at(i2, 1), at(i2, 2));
    u.subVectors(b, a); v.subVectors(d, a); u.cross(v);
    const area2 = u.length() || 1e-9; u.divideScalar(area2);
    [a, b, d].forEach((w, k) => { const j = (t * 3 + k) * 3; pos[j] = w.x; pos[j + 1] = w.y; pos[j + 2] = w.z; nor[j] = u.x; nor[j + 1] = u.y; nor[j + 2] = u.z; });
    // side e runs corner e → e+1; the corner across from it is e+2: that corner's height over the side
    const f = F[t], len = [a.distanceTo(b), b.distanceTo(d), d.distanceTo(a)];
    for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) edge[(t * 3 + k) * 3 + e] = f & (1 << e) ? (k === (e + 2) % 3 ? area2 / (len[e] || 1e-9) : 0) : FAR;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("surf", new THREE.BufferAttribute(surf, 4));
  g.setAttribute("edge3", new THREE.BufferAttribute(edge, 3));
  g.computeBoundingSphere();
  return g;
}

export type Fleet = Record<string, FleetModel>;
export async function loadFleet(url = "./fleet/fleet.json"): Promise<Fleet> {
  const j = (await fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); })) as FleetFile;
  const out: Fleet = {};
  for (const [id, m] of Object.entries(j.models)) out[id] = { name: m.name, scale: m.scale, wear: m.wear, mounts: m.mounts, notes: m.notes, parts: m.parts.map((p) => ({ id: p.id, parent: p.parent, geo: geometry(p, m.palette) })) };
  return out;
}
