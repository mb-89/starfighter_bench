// variants.ts — the workbench's switchboard. Each system registers one or more
// variants; the dev panel lists them and flips between them while you play.
// The choice is remembered in this browser and carried across a republish.
//
// A variant that changes the SIMULATION (not just the look) must be stored in
// the world instead, so replays stay exact. Everything registered here today is
// presentation only.

export interface VariantInfo { id: string; label: string; note?: string }

interface Sys { label: string; variants: VariantInfo[]; active: string; under?: string }

const systems = new Map<string, Sys>();
const listeners = new Set<(system: string, id: string) => void>();
const LS = "sf-engine.variants";

let saved: Record<string, string> = {};
try { saved = JSON.parse(localStorage.getItem(LS) || "{}"); } catch { /* no storage */ }

/** under: another system whose panel row this switch sits in (the warp border under the warp). */
export function register(system: string, label: string, variants: VariantInfo[], under?: string) {
  const pick = saved[system];
  const active = variants.some((v) => v.id === pick) ? pick : variants[0].id;
  systems.set(system, { label, variants, active, under });
}

export const active = (system: string) => systems.get(system)?.active ?? "";
export const all = () => [...systems.entries()].map(([id, s]) => ({ id, ...s }));
export const summary = () => Object.fromEntries([...systems.entries()].map(([k, s]) => [k, s.active]));

export function set(system: string, id: string) {
  const s = systems.get(system);
  if (!s || !s.variants.some((v) => v.id === id) || s.active === id) return;
  s.active = id;
  saved[system] = id;
  try { localStorage.setItem(LS, JSON.stringify(saved)); } catch { /* ignore */ }
  for (const f of listeners) f(system, id);
}

export function cycle(system: string, dir = 1) {
  const s = systems.get(system);
  if (!s) return;
  const i = s.variants.findIndex((v) => v.id === s.active);
  set(system, s.variants[(i + dir + s.variants.length) % s.variants.length].id);
}

export function restore(map: Record<string, string> | undefined) {
  if (!map) return;
  for (const [k, v] of Object.entries(map)) set(k, v);
}

export const onChange = (f: (system: string, id: string) => void) => listeners.add(f);
