// host.ts — what the page can reach where it runs.
//
// On claude.ai (an artifact): claude.hot carries state across a republish, db
// holds the "where is the owner right now" doc and the shot log, assets holds
// the screenshots. Locally (vite / a static server): sessionStorage stands in
// for hot, and nothing is uploaded.

/* eslint-disable @typescript-eslint/no-explicit-any */
const claude: any = (globalThis as any).claude;
const SS = "sf-engine.hot";

export const onClaude = !!claude?.use;

export function boot(start: (data: any) => void) {
  const hot = claude?.hot;
  if (hot?.ready) {
    hot.ready(start);
    return;
  }
  let data: any = hot?.data ?? null;
  if (!data) {
    try { data = JSON.parse(sessionStorage.getItem(SS) || "null"); } catch { data = null; }
  }
  start(data ?? {});
}

export function keepState(get: () => unknown) {
  claude?.hot?.snapshot?.(get);
  addEventListener("pagehide", () => {
    try { sessionStorage.setItem(SS, JSON.stringify(get())); } catch { /* full or blocked */ }
  });
}

let dbP: Promise<any> | null = null;
let assetsP: Promise<any> | null = null;
const use = (name: string) => (claude?.use ? Promise.resolve(claude.use(name)).catch(() => null) : Promise.resolve(null));
export const db = () => (dbP ??= use("db"));
export const assets = () => (assetsP ??= use("assets"));

/** Write one doc; quietly does nothing where there is no db. */
export async function put(path: string, data: unknown) {
  const d = await db();
  if (!d) return false;
  await d.doc(path).set(data);
  return true;
}
