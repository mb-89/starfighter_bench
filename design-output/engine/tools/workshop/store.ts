// store.ts — what is kept between visits: the tracks and the drives. At once in this browser; and, on claude.ai, in the page's own
// database, so that another device has them too and the drives can be read to set the skill of the drivers that rate.
import { db } from "../../src/core/host.ts";
import type { Stretch } from "../../src/sim/mission/draft.ts";

export interface Track { id: string; name: string; way: Stretch[]; closed?: boolean; /** the control model it is built for (models.ts) */ model?: string; at: number; gone?: boolean }
/** rows: twenty times a second how far along (m), how far off the middle (0.1 m, + right), stick (−100…100), tools (1 A, 2 brake, 4 boost), speed (m/s). */
export interface Drive { id: string; track: string; name: string; at: number; sec: number; whole: boolean; hands: string; model?: string; way: string; bends: { hits: number; u: number | null; v: number | null; tier: number }[]; rows: string }
const T = "track-workshop.tracks.1", D = "track-workshop.drives.1", KEEP = 25;
const read = <X,>(k: string, or: X): X => { try { return (JSON.parse(localStorage.getItem(k) || "null") as X) ?? or; } catch { return or; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or blocked */ } };

export function createStore(changed: () => void) {
  const tracks = read<Record<string, Track>>(T, {}); let drives = read<Drive[]>(D, []); const wait = new Map<string, unknown>(); let going = false;
  const flush = async () => { if (going) return; going = true; const d = await db(); while (wait.size) { const [k, v] = [...wait][0]; wait.delete(k); if (d) try { await d.doc(k).set(v); } catch { /* it stays in this browser */ } } going = false; };
  let timer = 0; const send = (k: string, v: unknown) => { wait.set(k, JSON.parse(JSON.stringify(v))); clearTimeout(timer); timer = window.setTimeout(flush, 1200); };
  // what other devices have: the newer one counts
  void (async () => { const d = await db(); if (!d) return; try {
    const a = await d.collection("tracks").get(); let any = false; const seen = new Set<string>(); for (const s of a.docs) { const q = s.data() as Track; if (!q?.id) continue; seen.add(q.id); if (!tracks[q.id] || tracks[q.id].at < q.at) { tracks[q.id] = JSON.parse(JSON.stringify(q)); any = true; } else if (tracks[q.id].at > q.at) send(`tracks/${q.id}`, tracks[q.id]); }
    if (!a.metadata?.fromCache) for (const q of Object.values(tracks)) if (!seen.has(q.id)) send(`tracks/${q.id}`, q);
    const b = await d.collection("drives").orderBy("at", "desc").limit(KEEP).get(); for (const s of b.docs) { const q = s.data() as Drive; if (q?.id && !drives.some((o) => o.id === q.id)) { drives.push(JSON.parse(JSON.stringify(q))); any = true; } }
    drives.sort((p, q) => q.at - p.at); if (any) { write(T, tracks); changed(); }
  } catch { /* without it the page works all the same */ } })();
  return {
    tracks, get drives() { return drives; },
    save(t: Track) { t.at = Date.now(); tracks[t.id] = t; write(T, tracks); send(`tracks/${t.id}`, t); },
    drove(d: Drive) { drives = [d, ...drives].slice(0, KEEP); write(D, drives); send(`drives/${d.id}`, d); },
    last: (id?: string) => { if (id) write("track-workshop.last.2", id); return read("track-workshop.last.2", ""); },
  };
}
