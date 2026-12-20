// params.ts — the few numbers we are tuning right now, as sliders in the panel.
// A system registers a group; the panel shows each group with Reset and Copy.
// Values are remembered in this browser and carried across a republish.
// Keep groups small: only what is being worked on, not every number.
//
// Scene lengths can depend on params (a longer warp), so the sim asks for them
// through sceneLength(): changing a timing slider changes the replay of a warp.

export interface Param { id: string; label: string; min: number; max: number; step: number; def: number; unit?: string; note?: string }
interface Group { label: string; params: Param[] }

const groups = new Map<string, Group>();
const values = new Map<string, number>();
const listeners = new Set<() => void>();
const LS = "sf-engine.params";

let saved: Record<string, number> = {};
try { saved = JSON.parse(localStorage.getItem(LS) || "{}"); } catch { /* no storage */ }

export function group(id: string, label: string, params: Param[]) {
  groups.set(id, { label, params });
  for (const p of params) {
    const v = saved[p.id];
    values.set(p.id, typeof v === "number" && v >= p.min && v <= p.max ? v : p.def);
  }
}

export const get = (id: string) => values.get(id) ?? NaN;
export const all = () => [...groups.entries()].map(([id, g]) => ({ id, ...g, values: g.params.map((p) => get(p.id)) }));
export const summary = () => Object.fromEntries(values);
export const onChange = (f: () => void) => listeners.add(f);

function persist() {
  try { localStorage.setItem(LS, JSON.stringify(Object.fromEntries(values))); } catch { /* ignore */ }
  for (const f of listeners) f();
}

export function set(id: string, v: number, quiet = false) {
  if (!values.has(id) || !Number.isFinite(v)) return;
  values.set(id, v);
  if (!quiet) persist();
}

export function reset(groupId: string) {
  for (const p of groups.get(groupId)?.params ?? []) values.set(p.id, p.def);
  persist();
}

export function restore(map: Record<string, number> | undefined) {
  if (!map) return;
  for (const [k, v] of Object.entries(map)) set(k, v, true);
  persist();
}

// ── scene lengths that depend on params ──
const lengths = new Map<string, (seed?: number) => number>();
/** Seconds; registered by the system that owns the scene's timeline. */
export const setSceneLength = (scene: string, f: (seed?: number) => number) => lengths.set(scene, f);
/** Ticks at 120 Hz, or Infinity for a scene with no end. */
export const sceneLength = (scene: string, seed = 0) => {
  const f = lengths.get(scene);
  return f ? Math.round(f(seed) * 120) : Infinity;
};
