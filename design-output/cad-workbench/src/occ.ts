// occ.ts — load real CAD: replicad (from jsdelivr) on OpenCascade (WebAssembly).
// The 23 MB WebAssembly is this page's own file (occ/), because a page on
// claude.ai may not fetch it from the CDN; elsewhere the CDN copy is the fallback.

import * as replicad from "replicad";

const OCJS = "https://cdn.jsdelivr.net/npm/replicad-opencascadejs@1.2.1/dist/replicad_single.js";
const WASM = ["./occ/replicad_single.wasm", "https://cdn.jsdelivr.net/npm/replicad-opencascadejs@1.2.1/dist/replicad_single.wasm"];

export type Replicad = typeof replicad;

export async function loadCAD(say: (s: string) => void): Promise<Replicad> {
  say("Loading OpenCascade (23 MB, once)…");
  const loader = import(/* @vite-ignore */ OCJS);
  let bytes: ArrayBuffer | null = null, err = "";
  for (const url of WASM) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      bytes = await r.arrayBuffer();
      break;
    } catch (e) { err += `${url}: ${(e as Error).message}; `; }
  }
  if (!bytes) throw new Error(`could not load the WebAssembly (${err})`);
  say("Starting OpenCascade…");
  const oc = await loader;
  const b = bytes;
  const OC = await oc.default({
    instantiateWasm(imports: WebAssembly.Imports, ok: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) {
      WebAssembly.instantiate(b, imports).then((r) => ok(r.instance, r.module));
      return {};
    },
  });
  replicad.setOC(OC);
  return replicad;
}
