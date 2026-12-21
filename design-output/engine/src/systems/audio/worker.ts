// Renders the sounds off the page's thread, in order, and hands each over as it is done.
import { JOBS } from "./render.ts";
const post = postMessage as unknown as (m: unknown, t: Transferable[]) => void;
for (const j of JOBS) { const ch = j.run(); post({ key: j.key, ch }, ch.map((c) => c.buffer as ArrayBuffer)); }
