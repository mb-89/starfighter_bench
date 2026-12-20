// host.ts — what the page can reach where it runs.
//
// On claude.ai (an artifact): claude.hot keeps the state across an update, db
// holds what the person did (so the agent can read it), assets holds exports
// and screenshots. Locally: sessionStorage stands in for hot; nothing is saved.

/* eslint-disable @typescript-eslint/no-explicit-any */
const claude: any = (globalThis as any).claude;
const SS = "cad-workbench.hot";

export const onClaude = !!claude?.use;

export function boot(start: (data: any) => void) {
  const hot = claude?.hot;
  if (hot?.ready) { hot.ready(start); return; }
  let data: any = hot?.data ?? null;
  if (!data) { try { data = JSON.parse(sessionStorage.getItem(SS) || "null"); } catch { data = null; } }
  start(data ?? {});
}

export function keepState(get: () => unknown) {
  claude?.hot?.snapshot?.(get);
  addEventListener("pagehide", () => { try { sessionStorage.setItem(SS, JSON.stringify(get())); } catch { /* full */ } });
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

/** Read one doc, or null. */
export async function get(path: string): Promise<any> {
  const d = await db();
  if (!d) return null;
  try { const s = await d.doc(path).get(); return s.exists ? { ...s.data() } : null; } catch { return null; }
}

/** Upload a blob to the artifact's assets: { id, url } or null. */
export async function upload(blob: Blob): Promise<{ id: string; url: string } | null> {
  const a = await assets();
  if (!a) return null;
  return a.upload(blob);
}
