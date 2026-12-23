// params.ts — the few numbers we are tuning right now, as sliders in the panel.
// A system registers a group; the panel shows each group with Reset and Copy.
// Values are remembered in this browser and carried across a republish.
// Keep groups small: only what is being worked on, not every number.
//
// Scene lengths can depend on params (a longer warp), so the sim asks for them
// through sceneLength(): changing a timing slider changes the replay of a warp.

export interface Param { id: string; label: string; min: number; max: number; step: number; def: number; unit?: string; note?: string }
interface Group { label: string; params: Param[]; scope: string; under?: string }

const groups = new Map<string, Group>();
const values = new Map<string, number>();
const listeners = new Set<(id?: string, from?: number, to?: number) => void>();
const LS = "sf-engine.params";
const LS_DEF = "sf-engine.defaults";

let saved: Record<string, number> = {};
try { saved = JSON.parse(localStorage.getItem(LS) || "{}"); } catch { /* no storage */ }
// Defaults the owner set from the panel ("Keep"): they win over the code's until the
// code catches up (they are also written to the db, doc params/defaults, to bake in).
let kept: Record<string, number> = {};
try { kept = JSON.parse(localStorage.getItem(LS_DEF) || "{}"); } catch { /* no storage */ }
const defOf = (p: Param) => (typeof kept[p.id] === "number" && kept[p.id] >= p.min && kept[p.id] <= p.max ? kept[p.id] : p.def);

/** scope: where the group shows ("game" in the panel; anything else is not shown).
 *  under: the variant system whose panel row the sliders sit in (default: a variant system
 *  with the group's own id, else a row of its own). */
export function group(id: string, label: string, params: Param[], opt: string | { scope?: string; under?: string } = "game") {
  const { scope = "game", under = undefined } = typeof opt === "string" ? { scope: opt } : opt;
  groups.set(id, { label, params, scope, under });
  for (const p of params) {
    const v = saved[p.id];
    values.set(p.id, typeof v === "number" && v >= p.min && v <= p.max ? v : defOf(p));
  }
}

export const get = (id: string) => values.get(id) ?? NaN;
export const all = (scope?: string) =>
  [...groups.entries()].filter(([, g]) => !scope || g.scope === scope).map(([id, g]) => ({ id, ...g, values: g.params.map((p) => get(p.id)) }));
export const def = (id: string) => [...groups.values()].flatMap((g) => g.params).find((p) => p.id === id);
export const summary = () => Object.fromEntries(values);
export const onChange = (f: (id?: string, from?: number, to?: number) => void) => listeners.add(f);

function persist(id?: string, from?: number, to?: number) {
  try { localStorage.setItem(LS, JSON.stringify(Object.fromEntries(values))); } catch { /* ignore */ }
  for (const f of listeners) f(id, from, to);
}

export function set(id: string, v: number, quiet = false) {
  if (!values.has(id) || !Number.isFinite(v)) return;
  const p = def(id);
  if (p) v = Math.min(p.max, Math.max(p.min, v));
  const from = values.get(id)!;
  values.set(id, v);
  if (!quiet) persist(id, from, v);
}

/** Another default from now on (another way it handles). Who had not moved it goes along; who had keeps their own. */
export function rebase(id: string, v: number) {
  const p = def(id); if (!p) return; const was = defOf(p), had = values.get(id); p.def = v; if (had === undefined || Math.abs(had - was) < p.step * 1e-3) values.set(id, defOf(p));
}

export function reset(groupId: string) {
  for (const p of groups.get(groupId)?.params ?? []) values.set(p.id, defOf(p));
  persist();
}

/** The group's current values become its defaults (Reset goes back to them). */
export function keep(groupId: string) {
  for (const p of groups.get(groupId)?.params ?? []) kept[p.id] = get(p.id);
  try { localStorage.setItem(LS_DEF, JSON.stringify(kept)); } catch { /* ignore */ }
  return { ...kept };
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
