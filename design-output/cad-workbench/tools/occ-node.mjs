// occ-node.mjs — start replicad on OpenCascade in Node (for the tools).
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

export async function loadCAD() {
  const R = await import("replicad");
  const oc = (await import("replicad-opencascadejs")).default;
  const wasm = await readFile(new URL("../node_modules/replicad-opencascadejs/dist/replicad_single.wasm", import.meta.url));
  const OC = await oc({
    instantiateWasm(imports, ok) { WebAssembly.instantiate(wasm, imports).then((r) => ok(r.instance, r.module)); return {}; },
  });
  R.setOC(OC);
  return R;
}
